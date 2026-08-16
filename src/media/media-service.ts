import { mkdir, writeFile, readFile, copyFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { PrismaClient } from "@prisma/client";

import { AppError } from "@/lib/errors.js";
import { getHotZoneSummary } from "@/scheduler/schedule-service.js";
import { evaluateSequence } from "@/scheduler/sequence-engine.js";
import {
  createVisionDetectionService,
  toInferenceDetections,
} from "@/vision/vision-detection-service.js";
import { annotateImage } from "@/vision/inference.js";
import { clearCooldowns } from "@/alerts/cooldown.js";
import { notifyViolationRecipients } from "@/alerts/notify.js";

const ALLOWED = new Set([".jpg", ".jpeg", ".png", ".mp4"]);
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Builds an annotated evidence JPEG with BuildGuard overlay labels.
 * @param imageBuffer - Source image
 * @param meta - Overlay metadata
 * @param detections - Inference detections
 * @returns Evidence JPEG
 */
export async function buildEvidenceImage(
  imageBuffer: Buffer,
  meta: {
    projectName: string;
    floor: string;
    zoneName: string;
    detected: string;
    expected: string;
    confidence: number;
  },
  detections: ReturnType<typeof toInferenceDetections>
): Promise<Buffer> {
  const annotated = await annotateImage(imageBuffer, detections);
  const image = sharp(annotated);
  const { width = 1280, height = 720 } = await image.metadata();
  const banner = `
    <svg width="${width}" height="${height}">
      <rect x="0" y="0" width="${width}" height="110" fill="rgba(0,0,0,0.72)"/>
      <text x="24" y="36" fill="#f59e0b" font-size="22" font-family="sans-serif" font-weight="700">BUILDGUARD AI</text>
      <text x="24" y="62" fill="#f1f5f9" font-size="16" font-family="sans-serif">PROJECT: ${escapeXml(meta.projectName)} · FLOOR: ${escapeXml(meta.floor)} · ZONE: ${escapeXml(meta.zoneName)}</text>
      <text x="24" y="88" fill="#ef4444" font-size="16" font-family="sans-serif" font-weight="700">POTENTIAL SEQUENCE VIOLATION · DETECTED ${escapeXml(meta.detected)} ${(meta.confidence * 100).toFixed(0)}% · EXPECTED ${escapeXml(meta.expected)}</text>
    </svg>
  `;
  return image
    .composite([{ input: Buffer.from(banner), top: 0, left: 0 }])
    .jpeg({ quality: 88 })
    .toBuffer();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Stores uploaded media bytes under data/media.
 * @param projectId - Project id
 * @param originalName - Original filename
 * @param buffer - File bytes
 * @returns Relative storage path
 */
export async function storeMediaFile(
  projectId: string,
  originalName: string,
  buffer: Buffer
): Promise<{ filePath: string; mediaType: string }> {
  const ext = extname(originalName).toLowerCase() || ".jpg";
  if (!ALLOWED.has(ext)) {
    throw new AppError("invalid_file", "Only JPG, JPEG, PNG, MP4 allowed", 400);
  }
  if (buffer.length > MAX_BYTES) {
    throw new AppError("file_too_large", "File exceeds 20MB limit", 400);
  }
  const mediaType =
    ext === ".mp4" ? "video/mp4" : ext === ".png" ? "image/png" : "image/jpeg";
  const filePath = join(
    "data",
    "media",
    projectId,
    `${Date.now()}-${randomUUID()}${ext}`
  ).replace(/\\/g, "/");
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, buffer);
  return { filePath, mediaType };
}

/**
 * Analyzes media: vision detect → sequence engine → optional violation + evidence.
 * @param mediaId - Media id
 * @param db - Prisma
 * @param hint - Demo adapter hint
 */
export async function analyzeMedia(
  mediaId: string,
  db: PrismaClient,
  hint?: string
): Promise<{
  mediaId: string;
  source: string;
  detections: unknown[];
  sequence: ReturnType<typeof evaluateSequence>;
  violationId: string | null;
}> {
  const media = await db.media.findUnique({
    where: { id: mediaId },
    include: { project: true, zone: true, task: true },
  });
  if (!media) {
    throw new AppError("media_not_found", "Media not found", 404);
  }

  await db.media.update({
    where: { id: mediaId },
    data: { processingStatus: "PROCESSING" },
  });

  try {
    const buffer = await readFile(media.filePath);
    const vision = createVisionDetectionService();
    const result = await vision.detect(
      buffer,
      hint ?? media.filePath.split("/").pop() ?? "auto"
    );

    await db.detection.deleteMany({ where: { mediaId } });
    await db.detection.createMany({
      data: result.detections.map((d) => ({
        mediaId,
        className: d.class_name,
        confidence: d.confidence,
        x1: d.bbox[0],
        y1: d.bbox[1],
        x2: d.bbox[2],
        y2: d.bbox[3],
      })),
    });

    const hot = await getHotZoneSummary(media.projectId, new Date(), db);
    const zoneState =
      hot.zones.find((z) => z.zoneId === media.zoneId) ??
      hot.zones.find((z) => z.zoneId === hot.zone_id) ??
      hot.zones[0];

    const sequence = evaluateSequence({
      zoneName: zoneState?.zoneName ?? media.zone?.name ?? "Unknown",
      allowedWork: zoneState?.allowedWork ?? hot.allowed_work,
      blockedWork: zoneState?.blockedWork ?? hot.blocked_work,
      currentTaskName: zoneState?.currentTask?.name ?? hot.current_task?.name ?? null,
      detections: result.detections,
    });

    let violationId: string | null = null;

    if (sequence.decision === "VIOLATION") {
      clearCooldowns();
      const camera =
        (await db.camera.findFirst({
          where: {
            projectId: media.projectId,
            ...(media.zoneId ? { zoneId: media.zoneId } : {}),
          },
        })) ??
        (await db.camera.findFirst({ where: { projectId: media.projectId } }));

      if (!camera) {
        throw new AppError(
          "camera_required",
          "Project needs a camera record to attach evidence frames",
          400
        );
      }

      const inferenceDetections = toInferenceDetections(result.detections);
      const evidence = await buildEvidenceImage(
        buffer,
        {
          projectName: media.project.name,
          floor: String(zoneState?.floor ?? media.zone?.floor ?? ""),
          zoneName: zoneState?.zoneName ?? media.zone?.name ?? "",
          detected: sequence.detected.join(", "),
          expected: sequence.expected.join(", ") || "scheduled work",
          confidence: sequence.confidence,
        },
        inferenceDetections
      );

      const evidencePath = join(
        "data",
        "evidence",
        media.projectId,
        `${mediaId}.jpg`
      ).replace(/\\/g, "/");
      await mkdir(dirname(evidencePath), { recursive: true });
      await writeFile(evidencePath, evidence);

      const frame = await db.capturedFrame.create({
        data: {
          cameraId: camera.id,
          storagePath: evidencePath,
          capturedAt: media.capturedAt ?? new Date(),
        },
      });

      const violation = await db.violation.create({
        data: {
          projectId: media.projectId,
          frameId: frame.id,
          mediaId: media.id,
          zoneId: media.zoneId ?? zoneState?.zoneId ?? null,
          taskId: media.taskId ?? zoneState?.currentTask?.id ?? null,
          description: sequence.reason,
          expectedWork: sequence.expected.join(", "),
          detectedWork: sequence.detected.join(", "),
          reason: sequence.reason,
          confidence: sequence.confidence,
          violationType: sequence.violationType,
          severity: "CRITICAL",
          status: "OPEN",
          evidencePath,
        },
      });

      await notifyViolationRecipients(
        db,
        media.projectId,
        violation,
        media.zone,
        frame
      );
      violationId = violation.id;
    }

    await db.media.update({
      where: { id: mediaId },
      data: { processingStatus: "COMPLETED" },
    });

    return {
      mediaId,
      source: result.source,
      detections: result.detections,
      sequence,
      violationId,
    };
  } catch (err) {
    await db.media.update({
      where: { id: mediaId },
      data: { processingStatus: "FAILED" },
    });
    throw err;
  }
}

/**
 * Copies a fixture into media storage for demo runs.
 * @param projectId - Project id
 * @param fixtureName - File under fixtures/demo
 */
export async function copyDemoFixture(
  projectId: string,
  fixtureName: string
): Promise<{ filePath: string; mediaType: string }> {
  const src = resolve("fixtures/demo", fixtureName);
  const dest = join(
    "data",
    "media",
    projectId,
    `${Date.now()}-${fixtureName}`
  ).replace(/\\/g, "/");
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(src, dest);
  return { filePath: dest, mediaType: "image/jpeg" };
}
