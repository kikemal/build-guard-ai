import { z } from "zod";
import type { FastifyInstance } from "fastify";

import * as zonesRepo from "@/zones/repository.js";

const createSchema = z.object({
  name: z.string().min(1),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().positive().max(100),
  height: z.number().positive().max(100),
  floor: z.number().int().positive().optional(),
});

const updateSchema = createSchema.partial();

/**
 * Registers zone CRUD routes.
 * @param app - Fastify instance
 */
export async function registerZoneRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects/:id/zones", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = createSchema.parse(request.body);
    const zone = await zonesRepo.createZone({ projectId: id, ...body });
    return reply.status(201).send(zone);
  });

  app.get("/projects/:id/zones", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const zones = await zonesRepo.listZones(id);
    return reply.send({ items: zones });
  });

  app.patch("/projects/:id/zones/:zoneId", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), zoneId: z.string().min(1) })
      .parse(request.params);
    const body = updateSchema.parse(request.body);
    const zone = await zonesRepo.updateZone(params.id, params.zoneId, body);
    return reply.send(zone);
  });

  app.delete("/projects/:id/zones/:zoneId", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), zoneId: z.string().min(1) })
      .parse(request.params);
    await zonesRepo.deleteZone(params.id, params.zoneId);
    return reply.status(204).send();
  });
}
