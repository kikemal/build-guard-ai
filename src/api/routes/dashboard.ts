import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { prisma } from "@/lib/prisma.js";
import { getProjectDashboard } from "@/projects/dashboard-service.js";

/**
 * Registers Control Room dashboard aggregation route.
 * @param app - Fastify instance
 */
export async function registerDashboardRoutes(
  app: FastifyInstance
): Promise<void> {
  app.get("/projects/:id/dashboard", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const payload = await getProjectDashboard(id, prisma);
    return reply.send(payload);
  });
}
