import type { PrismaClient, Violation, ViolationSeverity } from "@prisma/client";
import { startOfDay } from "date-fns";

import { sendViolationPush } from "@/alerts/push.js";
import { sendViolationSMS } from "@/alerts/sms.js";
import { isOnCooldown, startCooldown } from "@/alerts/cooldown.js";
import { generateSWO } from "@/alerts/swo-generator.js";
import { emitToProject } from "@/api/websocket.js";
import { CLASS_TO_TRADE } from "@/vision/model/classes.js";
import type { Detection } from "@/vision/inference.js";

export interface ViolationCheck {
  cameraId: string;
  zoneId: string;
  projectId: string;
  detections: Detection[];
  frameStoragePath: string;
  capturedAt: Date;
  annotatedFrameBuffer?: Buffer;
  frameId?: string;
}

export interface PendingViolation {
  description: string;
  severity: ViolationSeverity;
  detectedTrade: string;
  expectedTrades: string[];
}

export interface ViolationResult {
  hasViolation: boolean;
  violations: PendingViolation[];
}

/**
 * Checks detections against today's hot-zone approved trades.
 * @param check - Camera detections + zone context
 * @param db - Prisma client
 * @returns Violation result
 */
export async function checkViolations(
  check: ViolationCheck,
  db: PrismaClient
): Promise<ViolationResult> {
  const day = startOfDay(check.capturedAt);

  const hotZone = await db.hotZone.findUnique({
    where: {
      zoneId_date: {
        zoneId: check.zoneId,
        date: day,
      },
    },
  });

  const tasks = await db.task.findMany({
    where: {
      zoneId: check.zoneId,
      scheduledStart: { lte: day },
      scheduledEnd: { gte: day },
      status: { in: ["PENDING", "IN_PROGRESS"] },
    },
    select: {
      tradeType: true,
      status: true,
      predecessors: {
        include: { predecessor: { select: { status: true, tradeType: true } } },
      },
    },
  });

  const expectedTrades = [
    ...new Set(
      tasks
        .filter((t) =>
          t.predecessors.every((p) => p.predecessor.status === "COMPLETED")
        )
        .map((t) => t.tradeType.toUpperCase())
    ),
  ];

  // If zone is not hot and we still see trade materials, treat as unexpected
  const zoneIsHot = hotZone?.isActive === true;
  const pending: PendingViolation[] = [];

  for (const detection of check.detections) {
    const trade = CLASS_TO_TRADE[detection.className];
    if (!trade) continue;

    const approved = expectedTrades.includes(trade) && zoneIsHot;
    if (approved) continue;

    const conflictsEarlierPhase = tasks.some((t) =>
      t.predecessors.some(
        (p) =>
          p.predecessor.status !== "COMPLETED" &&
          p.predecessor.tradeType.toUpperCase() !== trade
      )
    );

    pending.push({
      detectedTrade: trade,
      expectedTrades,
      severity: conflictsEarlierPhase || !zoneIsHot ? "CRITICAL" : "WARNING",
      description: `${trade} work detected in zone (class=${detection.className}, conf=${detection.confidence.toFixed(2)}). Approved today: ${expectedTrades.join(", ") || "none"}.`,
    });
  }

  return {
    hasViolation: pending.length > 0,
    violations: pending,
  };
}

/**
 * Persists violations, generates SWO for CRITICAL, and sends alerts.
 * @param result - Violation check result
 * @param check - Original check context
 * @param db - Prisma client
 */
export async function processViolations(
  result: ViolationResult,
  check: ViolationCheck,
  db: PrismaClient
): Promise<void> {
  if (!result.hasViolation) return;
  if (isOnCooldown(check.zoneId)) return;

  let frameId = check.frameId;
  if (!frameId) {
    const frame = await db.capturedFrame.create({
      data: {
        cameraId: check.cameraId,
        storagePath: check.frameStoragePath,
        capturedAt: check.capturedAt,
      },
    });
    frameId = frame.id;
  }

  const created: Violation[] = [];
  for (const pending of result.violations) {
    const violation = await db.violation.create({
      data: {
        projectId: check.projectId,
        frameId,
        description: pending.description,
        severity: pending.severity,
      },
    });
    created.push(violation);

    if (pending.severity === "CRITICAL" && check.annotatedFrameBuffer) {
      await generateSWO(violation, check.annotatedFrameBuffer, db);
    }
  }

  const users = await db.projectUser.findMany({
    where: {
      projectId: check.projectId,
      role: { in: ["FOREMAN", "OWNER"] },
    },
  });
  const phones = users.map((u) => u.phone).filter((p): p is string => !!p);
  const tokens = users.map((u) => u.fcmToken).filter((t): t is string => !!t);

  for (const violation of created) {
    const frame = await db.capturedFrame.findUnique({
      where: { id: violation.frameId },
      include: { camera: { include: { zone: true } } },
    });

    emitToProject(check.projectId, "violation:new", {
      violation,
      zone: frame?.camera.zone ?? null,
      frame: frame
        ? {
            id: frame.id,
            storagePath: frame.storagePath,
            capturedAt: frame.capturedAt,
            cameraId: frame.cameraId,
          }
        : null,
    });

    if (phones.length > 0) {
      await sendViolationSMS(violation, phones);
    }
    if (tokens.length > 0) {
      await sendViolationPush(violation, tokens);
    }
  }

  startCooldown(check.zoneId);
}
