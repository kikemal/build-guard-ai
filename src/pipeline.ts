import type { Camera, PrismaClient } from "@prisma/client";
import type * as ort from "onnxruntime-node";

import { extractFrame } from "@/camera/frame-extractor.js";
import { storeFrame } from "@/camera/frame-storage.js";
import {
  createVisionDetectionService,
  toInferenceDetections,
} from "@/vision/vision-detection-service.js";
import { annotateImage, runInference } from "@/vision/inference.js";
import {
  checkViolations,
  processViolations,
} from "@/vision/violation-engine.js";

/**
 * Runs the full capture → infer → violate → alert pipeline for one camera.
 * DEMO cameras use fixture frames + demo adapter; LIVE cameras use RTSP + YOLO.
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
  const frameBuffer = await extractFrame(camera.rtspUrl, camera.sourceType);
  const frameStoragePath = await storeFrame(
    camera.projectId,
    camera.id,
    frameBuffer
  );

  const detections =
    camera.sourceType === "DEMO"
      ? toInferenceDetections(
          (
            await createVisionDetectionService().detect(
              frameBuffer,
              camera.rtspUrl
            )
          ).detections
        )
      : await runInference(session, frameBuffer);

  const annotatedFrameBuffer = await annotateImage(frameBuffer, detections);

  const frame = await db.capturedFrame.create({
    data: {
      cameraId: camera.id,
      storagePath: frameStoragePath,
      capturedAt,
    },
  });

  await db.camera.update({
    where: { id: camera.id },
    data: {
      status: "ONLINE",
      lastSeenAt: capturedAt,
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
