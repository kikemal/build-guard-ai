import type { PrismaClient } from "@prisma/client";
import { startOfDay } from "date-fns";

import { clearCooldowns } from "@/alerts/cooldown.js";
import { AppError } from "@/lib/errors.js";
import { analyzeMedia, copyDemoFixture } from "@/media/media-service.js";
import { computeHotZones } from "@/scheduler/hot-zone-engine.js";
import { getHotZoneSummary } from "@/scheduler/schedule-service.js";

/**
 * Resets demo project media/violations and restores Addis Tower Demo task states.
 * @param projectId - Project id
 * @param db - Prisma
 */
export async function resetDemoProject(
  projectId: string,
  db: PrismaClient
): Promise<void> {
  const project = await db.project.findFirst({
    where: { id: projectId, deletedAt: null },
  });
  if (!project) {
    throw new AppError("project_not_found", "Project not found", 404);
  }

  await db.detection.deleteMany({
    where: { media: { projectId } },
  });
  await db.violation.deleteMany({ where: { projectId } });
  await db.media.deleteMany({ where: { projectId } });
  await db.capturedFrame.deleteMany({
    where: { camera: { projectId } },
  });

  const tasks = await db.task.findMany({ where: { projectId } });
  for (const task of tasks) {
    const name = task.name.toLowerCase();
    let status: "COMPLETED" | "READY" | "BLOCKED" | "PENDING" = "PENDING";
    if (name.includes("electrical rough") || name.includes("plumbing rough")) {
      status = "COMPLETED";
    } else if (name.includes("inspection")) {
      status = "READY";
    } else if (name.includes("drywall") || name.includes("painting")) {
      status = "BLOCKED";
    }
    await db.task.update({ where: { id: task.id }, data: { status } });
  }

  clearCooldowns();
  await computeHotZones(projectId, startOfDay(new Date()), db);
}

/**
 * Runs the deterministic Addis Tower Demo (drywall before inspection).
 * Uses DemoVisionAdapter — not claimed as live YOLO output.
 * @param projectId - Project id
 * @param db - Prisma
 */
export async function runProjectDemo(
  projectId: string,
  db: PrismaClient
): Promise<Record<string, unknown>> {
  await resetDemoProject(projectId, db);

  const project = await db.project.findFirst({
    where: { id: projectId },
    include: { zones: true },
  });
  if (!project) {
    throw new AppError("project_not_found", "Project not found", 404);
  }

  if (!project.floorPlanUrl) {
    await db.project.update({
      where: { id: projectId },
      data: { floorPlanUrl: "/demo/floor-plan.png" },
    });
  }

  const zoneB3 =
    project.zones.find((z) => z.name.toUpperCase().includes("B3")) ??
    project.zones.find((z) => z.name.toLowerCase().includes("east")) ??
    project.zones[0];
  if (!zoneB3) {
    throw new AppError("zone_required", "Project has no zones", 400);
  }

  const hot = await getHotZoneSummary(projectId, new Date(), db);
  const stored = await copyDemoFixture(projectId, "violation-drywall.jpg");
  const media = await db.media.create({
    data: {
      projectId,
      zoneId: zoneB3.id,
      taskId: hot.current_task?.id ?? null,
      filePath: stored.filePath,
      mediaType: stored.mediaType,
      capturedAt: new Date(),
      processingStatus: "UPLOADED",
    },
  });

  const analysis = await analyzeMedia(media.id, db, "violation-drywall");

  return {
    projectId,
    projectName: project.name,
    hotZone: {
      zone_id: hot.zone_id,
      zone_name: hot.zone_name,
      floor: hot.floor,
      current_task: hot.current_task,
      allowed_work: hot.allowed_work,
      blocked_work: hot.blocked_work,
    },
    mediaId: media.id,
    detectionSource: analysis.source,
    sequence: analysis.sequence,
    violationId: analysis.violationId,
    message:
      analysis.sequence.decision === "VIOLATION"
        ? "Potential Sequence Violation created — review evidence on the dashboard."
        : "Demo completed without violation.",
  };
}
