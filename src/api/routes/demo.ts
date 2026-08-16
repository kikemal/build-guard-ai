import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";

import { resetDemoProject, runProjectDemo } from "@/demo/run-demo.js";
import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { getProjectById } from "@/projects/repository.js";

/**
 * Registers deterministic demo routes.
 * @param app - Fastify instance
 */
export async function registerDemoRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects/:id/demo/run", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    await getProjectById(id);
    const result = await runProjectDemo(id, prisma);
    return reply.status(201).send(result);
  });

  app.post("/projects/:id/demo/reset", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    await getProjectById(id);
    await resetDemoProject(id, prisma);
    return reply.send({ ok: true });
  });

  app.post("/demo/run", async (request, reply) => {
    const project =
      (await prisma.project.findFirst({
        where: { name: { contains: "Addis Tower" }, deletedAt: null },
        orderBy: { createdAt: "asc" },
      })) ??
      (await prisma.project.findFirst({
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
      }));
    if (!project) {
      throw new AppError("project_not_found", "No demo project — run db:seed", 404);
    }
    const result = await runProjectDemo(project.id, prisma);
    return reply.status(201).send(result);
  });

  app.post("/demo/reset", async (_request, reply) => {
    const project = await prisma.project.findFirst({
      where: { name: { contains: "Addis Tower" }, deletedAt: null },
    });
    if (!project) {
      throw new AppError("project_not_found", "No demo project — run db:seed", 404);
    }
    await resetDemoProject(project.id, prisma);
    return reply.send({ ok: true, projectId: project.id });
  });

  app.get("/projects/:id/violations/:vId/evidence", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), vId: z.string().min(1) })
      .parse(request.params);

    const violation = await prisma.violation.findFirst({
      where: { id: params.vId, projectId: params.id },
      include: { frame: true },
    });
    if (!violation) {
      throw new AppError("violation_not_found", "Violation not found", 404);
    }

    const path = violation.evidencePath ?? violation.frame.storagePath;
    if (path.startsWith("http")) {
      return reply.redirect(path);
    }

    const bytes = await readFile(path);
    return reply.type("image/jpeg").send(bytes);
  });
}
