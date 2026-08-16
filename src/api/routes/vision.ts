import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { extractFrame } from "@/camera/frame-extractor.js";
import { storeFrame } from "@/camera/frame-storage.js";
import { runCameraTest } from "@/api/routes/cameras.js";
import { loadModel, runInference, annotateImage } from "@/vision/inference.js";
import {
  checkViolations,
  processViolations,
} from "@/vision/violation-engine.js";
import * as camerasRepo from "@/cameras/repository.js";

let cachedSession: Awaited<ReturnType<typeof loadModel>> | null = null;

/**
 * Lazily loads the ONNX model session.
 * @returns Inference session
 */
async function getSession(): Promise<Awaited<ReturnType<typeof loadModel>>> {
  if (cachedSession) return cachedSession;
  const modelPath = resolve(process.env.MODEL_PATH ?? "./src/vision/model/yolov8n.onnx");
  cachedSession = await loadModel(modelPath);
  return cachedSession;
}

/**
 * Registers Phase 2 camera vision routes.
 * @param app - Fastify instance
 */
export async function registerVisionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/projects/:id/cameras/:cameraId/latest-frame", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), cameraId: z.string().min(1) })
      .parse(request.params);

    await camerasRepo.getProjectCamera(params.id, params.cameraId);

    const frame = await prisma.capturedFrame.findFirst({
      where: { cameraId: params.cameraId },
      orderBy: { capturedAt: "desc" },
    });
    if (!frame) {
      // DEMO cameras can still preview the fixture without a prior capture
      const camera = await camerasRepo.getProjectCamera(
        params.id,
        params.cameraId
      );
      if (camera.sourceType === "DEMO") {
        const { loadDemoFrame } = await import("@/camera/frame-extractor.js");
        const bytes = await loadDemoFrame(camera.rtspUrl);
        return reply.type("image/jpeg").send(bytes);
      }
      throw new AppError("frame_not_found", "No captured frames yet", 404);
    }

    if (frame.storagePath.startsWith("http")) {
      return reply.send({ url: frame.storagePath, frameId: frame.id });
    }

    try {
      const bytes = await readFile(frame.storagePath);
      return reply.type("image/jpeg").send(bytes);
    } catch {
      return reply.send({ path: frame.storagePath, frameId: frame.id });
    }
  });

  app.post(
    "/projects/:id/cameras/:cameraId/test-connection",
    async (request, reply) => {
      const params = z
        .object({ id: z.string().min(1), cameraId: z.string().min(1) })
        .parse(request.params);
      await camerasRepo.getProjectCamera(params.id, params.cameraId);
      const result = await runCameraTest(params.cameraId);
      return reply.send({
        ok: result.connected,
        ...result,
      });
    }
  );

  app.post(
    "/projects/:id/cameras/:cameraId/trigger-capture",
    async (request, reply) => {
      const params = z
        .object({ id: z.string().min(1), cameraId: z.string().min(1) })
        .parse(request.params);
      const camera = await camerasRepo.getProjectCamera(
        params.id,
        params.cameraId
      );

      const capturedAt = new Date();
      const frameBuffer = await extractFrame(
        camera.rtspUrl,
        camera.sourceType
      );
      const frameStoragePath = await storeFrame(
        camera.projectId,
        camera.id,
        frameBuffer
      );
      const session = await getSession();
      const detections = await runInference(session, frameBuffer);
      const annotated = await annotateImage(frameBuffer, detections);
      const frame = await prisma.capturedFrame.create({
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
        annotatedFrameBuffer: annotated,
        frameId: frame.id,
      };
      const result = await checkViolations(check, prisma);
      if (result.hasViolation) {
        await processViolations(result, check, prisma);
      }

      return reply.status(201).send({
        frame,
        detections,
        violations: result,
      });
    }
  );
}
