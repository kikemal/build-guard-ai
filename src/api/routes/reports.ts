import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { getProjectById } from "@/projects/repository.js";
import { resolveOrgId } from "@/lib/org.js";
import { generateWeeklyReport } from "@/reports/weekly-report-generator.js";

/**
 * Registers weekly report routes.
 * @param app - Fastify instance
 */
export async function registerReportRoutes(app: FastifyInstance): Promise<void> {
  app.get("/projects/:id/reports", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const orgId = await resolveOrgId(request);
    await getProjectById(id, orgId);
    const items = await prisma.report.findMany({
      where: { projectId: id },
      orderBy: { weekStart: "desc" },
    });
    return reply.send({ items });
  });

  app.post("/projects/:id/reports/generate", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        weekStart: z.coerce.date().optional(),
      })
      .parse(request.body ?? {});
    const orgId = await resolveOrgId(request);
    await getProjectById(id, orgId);
    const url = await generateWeeklyReport(
      id,
      body.weekStart ?? new Date(),
      prisma
    );
    const report = await prisma.report.findFirst({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
    });
    return reply.status(201).send({ url, report });
  });

  app.get("/projects/:id/reports/:reportId/download", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), reportId: z.string().min(1) })
      .parse(request.params);
    const orgId = await resolveOrgId(request);
    await getProjectById(params.id, orgId);
    const report = await prisma.report.findFirst({
      where: { id: params.reportId, projectId: params.id },
    });
    if (!report) {
      throw new AppError("report_not_found", "Report not found", 404);
    }
    if (report.storagePath.startsWith("http")) {
      return reply.redirect(report.storagePath);
    }
    const bytes = await readFile(report.storagePath);
    return reply.type("application/pdf").send(bytes);
  });
}
