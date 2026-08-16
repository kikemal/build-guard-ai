import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { startOfWeek } from "date-fns";
import { readFile } from "node:fs/promises";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import * as violationsRepo from "@/violations/repository.js";
import { getProjectById } from "@/projects/repository.js";

/**
 * Registers Phase 2 violation extensions and project stats.
 * @param app - Fastify instance
 */
export async function registerStatsAndSwoRoutes(
  app: FastifyInstance
): Promise<void> {
  app.get("/projects/:id/violations/:vId/swo", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), vId: z.string().min(1) })
      .parse(request.params);
    const violation = await prisma.violation.findFirst({
      where: { id: params.vId, projectId: params.id },
    });
    if (!violation?.swoPath) {
      throw new AppError("swo_not_found", "SWO PDF not found for violation", 404);
    }
    if (violation.swoPath.startsWith("http")) {
      return reply.redirect(violation.swoPath);
    }
    const bytes = await readFile(violation.swoPath);
    return reply.type("application/pdf").send(bytes);
  });

  app.post(
    "/projects/:id/violations/:vId/acknowledge",
    async (request, reply) => {
      const params = z
        .object({ id: z.string().min(1), vId: z.string().min(1) })
        .parse(request.params);
      const body = z
        .object({
          notes: z.string().min(1).optional(),
        })
        .parse(request.body ?? {});

      const violation = await violationsRepo.updateViolation(params.id, params.vId, {
        status: "ACKNOWLEDGED",
        notes: body.notes,
      });
      return reply.send(violation);
    }
  );

  app.post(
    "/projects/:id/violations/:vId/confirm",
    async (request, reply) => {
      const params = z
        .object({ id: z.string().min(1), vId: z.string().min(1) })
        .parse(request.params);
      const violation = await prisma.violation.updateMany({
        where: { id: params.vId, projectId: params.id },
        data: { status: "ACKNOWLEDGED", reviewedAt: new Date() },
      });
      if (violation.count === 0) {
        throw new AppError("violation_not_found", "Violation not found", 404);
      }
      const updated = await prisma.violation.findUniqueOrThrow({
        where: { id: params.vId },
      });
      return reply.send({
        ...updated,
        displayStatus: "CONFIRMED",
      });
    }
  );

  app.post(
    "/projects/:id/violations/:vId/dismiss",
    async (request, reply) => {
      const params = z
        .object({ id: z.string().min(1), vId: z.string().min(1) })
        .parse(request.params);
      const body = z
        .object({ notes: z.string().optional() })
        .parse(request.body ?? {});
      const result = await prisma.violation.updateMany({
        where: { id: params.vId, projectId: params.id },
        data: {
          status: "DISMISSED",
          reviewedAt: new Date(),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });
      if (result.count === 0) {
        throw new AppError("violation_not_found", "Violation not found", 404);
      }
      return reply.send(
        await prisma.violation.findUniqueOrThrow({ where: { id: params.vId } })
      );
    }
  );

  app.get("/projects/:id/stats", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    await getProjectById(id);

    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const [
      totalViolations,
      openViolations,
      violationsThisWeek,
      camerasOnline,
      hotZoneCount,
      byTradeRows,
    ] = await Promise.all([
      prisma.violation.count({ where: { projectId: id } }),
      prisma.violation.count({ where: { projectId: id, status: "OPEN" } }),
      prisma.violation.count({
        where: { projectId: id, detectedAt: { gte: weekStart } },
      }),
      prisma.camera.count({ where: { projectId: id, isActive: true } }),
      prisma.hotZone.count({
        where: {
          isActive: true,
          zone: { projectId: id },
          date: new Date(new Date().toISOString().slice(0, 10)),
        },
      }),
      prisma.violation.findMany({
        where: { projectId: id },
        select: { description: true },
      }),
    ]);

    const violationsByTrade: Record<string, number> = {};
    for (const row of byTradeRows) {
      const match = row.description.match(/^([A-Z_]+) work detected/);
      const trade = match?.[1] ?? "UNKNOWN";
      violationsByTrade[trade] = (violationsByTrade[trade] ?? 0) + 1;
    }

    return reply.send({
      totalViolations,
      openViolations,
      violationsByTrade,
      violationsThisWeek,
      camerasOnline,
      hotZoneCount,
    });
  });
}
