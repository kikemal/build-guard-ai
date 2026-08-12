import { z } from "zod";
import type { FastifyInstance } from "fastify";

import * as camerasRepo from "@/cameras/repository.js";

const createSchema = z.object({
  zoneId: z.string().min(1),
  rtspUrl: z.string().url().or(z.string().startsWith("rtsp://")),
  label: z.string().min(1),
  isActive: z.boolean().optional(),
});

/**
 * Registers camera routes.
 * @param app - Fastify instance
 */
export async function registerCameraRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects/:id/cameras", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = createSchema.parse(request.body);
    const camera = await camerasRepo.createCamera({
      projectId: id,
      ...body,
    });
    return reply.status(201).send(camera);
  });

  app.get("/projects/:id/cameras", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const cameras = await camerasRepo.listCameras(id);
    return reply.send({ items: cameras });
  });

  app.delete("/projects/:id/cameras/:cameraId", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), cameraId: z.string().min(1) })
      .parse(request.params);
    await camerasRepo.deleteCamera(params.id, params.cameraId);
    return reply.status(204).send();
  });
}
