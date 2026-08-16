import { z } from "zod";
import type { FastifyInstance } from "fastify";

import * as violationsRepo from "@/violations/repository.js";

const violationStatus = z.enum([
  "OPEN",
  "REVIEWING",
  "ACKNOWLEDGED",
  "DISMISSED",
  "RESOLVED",
]);

/**
 * Registers violation list/update routes.
 * @param app - Fastify instance
 */
export async function registerViolationRoutes(app: FastifyInstance): Promise<void> {
  app.get("/projects/:id/violations", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const query = z
      .object({
        cursor: z.string().optional(),
        limit: z.coerce.number().int().positive().optional(),
        status: violationStatus.optional(),
        severity: z.enum(["WARNING", "CRITICAL"]).optional(),
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
      })
      .parse(request.query);

    const page = await violationsRepo.listViolations(id, query);
    return reply.send(page);
  });

  app.patch("/projects/:id/violations/:vId", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), vId: z.string().min(1) })
      .parse(request.params);
    const body = z
      .object({
        status: violationStatus.optional(),
        swoPath: z.string().nullable().optional(),
        resolvedAt: z.coerce.date().nullable().optional(),
      })
      .parse(request.body);

    const violation = await violationsRepo.updateViolation(
      params.id,
      params.vId,
      body
    );
    return reply.send(violation);
  });
}
