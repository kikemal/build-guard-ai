import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { getProjectById } from "@/projects/repository.js";
import {
  analyzeMedia,
  storeMediaFile,
} from "@/media/media-service.js";

/**
 * Registers media upload/analyze routes (MVP image inspection path).
 * @param app - Fastify instance
 */
export async function registerMediaRoutes(app: FastifyInstance): Promise<void> {
  app.post("/media/upload", async (request, reply) => {
    const file = await request.file();
    if (!file) {
      throw new AppError("invalid_file", "Multipart file required", 400);
    }

    const fields = file.fields as Record<
      string,
      { value?: string } | undefined
    >;
    const projectId = fields.projectId?.value;
    if (!projectId) {
      throw new AppError("project_id_required", "projectId field required", 400);
    }
    await getProjectById(projectId);

    const zoneId = fields.zoneId?.value;
    const taskId = fields.taskId?.value;
    const buffer = await file.toBuffer();
    const stored = await storeMediaFile(projectId, file.filename, buffer);

    const media = await prisma.media.create({
      data: {
        projectId,
        zoneId: zoneId || null,
        taskId: taskId || null,
        filePath: stored.filePath,
        mediaType: stored.mediaType,
        capturedAt: new Date(),
        processingStatus: "UPLOADED",
      },
    });

    return reply.status(201).send({
      id: media.id,
      projectId: media.projectId,
      zoneId: media.zoneId,
      taskId: media.taskId,
      processingStatus: media.processingStatus,
      mediaType: media.mediaType,
    });
  });

  app.post("/media/:mediaId/analyze", async (request, reply) => {
    const { mediaId } = z
      .object({ mediaId: z.string().min(1) })
      .parse(request.params);
    const body = z
      .object({ hint: z.string().optional() })
      .parse(request.body ?? {});
    const result = await analyzeMedia(mediaId, prisma, body.hint);
    return reply.send(result);
  });

  app.get("/media/:mediaId/detections", async (request, reply) => {
    const { mediaId } = z
      .object({ mediaId: z.string().min(1) })
      .parse(request.params);
    const detections = await prisma.detection.findMany({
      where: { mediaId },
      orderBy: { createdAt: "asc" },
    });
    return reply.send({
      items: detections.map((d) => ({
        id: d.id,
        class_name: d.className,
        confidence: d.confidence,
        bbox: [d.x1, d.y1, d.x2, d.y2],
      })),
    });
  });
}
