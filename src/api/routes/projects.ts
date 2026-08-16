import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { sanitizeCameraForClient } from "@/cameras/camera-dto.js";
import { resolveOrgId } from "@/lib/org.js";
import * as projectsRepo from "@/projects/repository.js";
import { prisma } from "@/lib/prisma.js";

const createSchema = z.object({
  name: z.string().min(1),
  siteAddress: z.string().min(1),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  floorPlanUrl: z.string().url().optional(),
  orgId: z.string().min(1).optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  siteAddress: z.string().min(1).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  floorPlanUrl: z.string().url().nullable().optional(),
});

/**
 * Registers project CRUD routes with organisation scoping.
 * @param app - Fastify instance
 */
export async function registerProjectRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects", async (request, reply) => {
    const body = createSchema.parse(request.body);
    const orgId = body.orgId ?? (await resolveOrgId(request));
    const project = await projectsRepo.createProject({ ...body, orgId });
    return reply.status(201).send(project);
  });

  app.get("/projects", async (request, reply) => {
    const query = z
      .object({
        cursor: z.string().optional(),
        limit: z.coerce.number().int().positive().optional(),
      })
      .parse(request.query);
    const orgId = await resolveOrgId(request);
    const page = await projectsRepo.listProjects(query, orgId);
    return reply.send(page);
  });

  app.get("/projects/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const orgId = await resolveOrgId(request);
    const project = await projectsRepo.getProjectById(id, orgId);
    const cameras = await prisma.camera.findMany({
      where: { projectId: id },
      include: { zone: { select: { id: true, name: true, floor: true } } },
      orderBy: { label: "asc" },
    });
    const { cameras: _rawCameras, ...rest } = project;
    return reply.send({
      ...rest,
      cameras: cameras.map(sanitizeCameraForClient),
    });
  });

  app.patch("/projects/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = updateSchema.parse(request.body);
    const orgId = await resolveOrgId(request);
    await projectsRepo.getProjectById(id, orgId);
    const project = await projectsRepo.updateProject(id, body);
    return reply.send(project);
  });

  app.delete("/projects/:id", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const orgId = await resolveOrgId(request);
    await projectsRepo.getProjectById(id, orgId);
    const project = await projectsRepo.softDeleteProject(id);
    return reply.send(project);
  });
}
