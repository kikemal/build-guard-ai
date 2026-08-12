import type { Camera, PrismaClient } from "@prisma/client";
import type * as ort from "onnxruntime-node";

import { extractFrame } from "@/camera/frame-extractor.js";
import { storeFrame } from "@/camera/frame-storage.js";
import { annotateImage, runInference } from "@/vision/inference.js";
import {
  checkViolations,
  processViolations,
} from "@/vision/violation-engine.js";

/**
 * Runs the full capture → infer → violate → alert pipeline for one camera.
 * @param camera - Active camera row
 * @param session - Loaded ONNX session
 * @param db - Prisma client
 */
export async function runPipeline(
  camera: Camera,
  session: ort.InferenceSession,
  db: PrismaClient
): Promise<void> {
  const capturedAt = new Date();
  const frameBuffer = await extractFrame(camera.rtspUrl);
  const frameStoragePath = await storeFrame(
    camera.projectId,
    camera.id,
    frameBuffer
  );
  const detections = await runInference(session, frameBuffer);
  const annotatedFrameBuffer = await annotateImage(frameBuffer, detections);

  const frame = await db.capturedFrame.create({
    data: {
      cameraId: camera.id,
      storagePath: frameStoragePath,
      capturedAt,
    },
  });

  const check = {
    cameraId: camera.id,
    zoneId: camera.zoneId,
    projectId: camera.projectId,
    detections,
    frameStoragePath,
    capturedAt,
    annotatedFrameBuffer,
    frameId: frame.id,
  };

  const result = await checkViolations(check, db);
  if (result.hasViolation) {
    await processViolations(result, check, db);
  }
}
