import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { prisma } from "@/lib/prisma.js";
import { computeHotZones } from "@/scheduler/hot-zone-engine.js";
import { getHotZoneSummary } from "@/scheduler/schedule-service.js";
import * as zonesRepo from "@/zones/repository.js";

/**
 * Registers hot-zone compute/list routes.
 * @param app - Fastify instance
 */
export async function registerHotZoneRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects/:id/hot-zones/compute", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        date: z.coerce.date().optional(),
      })
      .parse(request.body ?? {});
    const date = body.date ?? new Date();
    const result = await computeHotZones(id, date, prisma);
    return reply.send(result);
  });

  app.get("/projects/:id/hot-zones", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const query = z
      .object({
        date: z.coerce.date().optional(),
      })
      .parse(request.query);
    const date = query.date ?? new Date();
    const items = await zonesRepo.listHotZones(id, date);
    return reply.send({ date, items });
  });

  /** MVP Hot Zone summary: current task + allowed/blocked work */
  app.get("/projects/:id/hot-zone", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const summary = await getHotZoneSummary(id, new Date(), prisma);
    return reply.send(summary);
  });
}
