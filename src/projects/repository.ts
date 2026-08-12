import type { Prisma, Project, ProjectUser, UserRole } from "@prisma/client";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import {
  normalizeCursorParams,
  toCursorPage,
  type CursorPageParams,
  type CursorPageResult,
} from "@/lib/pagination.js";

export interface CreateProjectInput {
  orgId: string;
  name: string;
  siteAddress: string;
  startDate: Date;
  endDate: Date;
  floorPlanUrl?: string | undefined;
}

export interface UpdateProjectInput {
  name?: string | undefined;
  siteAddress?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  floorPlanUrl?: string | null | undefined;
}

/**
 * Creates a new project.
 * @param input - Project fields
 * @returns Created project
 */
export async function createProject(input: CreateProjectInput): Promise<Project> {
  return prisma.project.create({
    data: {
      orgId: input.orgId,
      name: input.name,
      siteAddress: input.siteAddress,
      startDate: input.startDate,
      endDate: input.endDate,
      ...(input.floorPlanUrl !== undefined
        ? { floorPlanUrl: input.floorPlanUrl }
        : {}),
    },
  });
}

/**
 * Lists non-deleted projects with cursor pagination.
 * @param params - Cursor page params
 * @param orgId - Optional organisation scope
 * @returns Page of projects
 */
export async function listProjects(
  params: CursorPageParams,
  orgId?: string
): Promise<CursorPageResult<Project>> {
  const { cursor, limit } = normalizeCursorParams(params);
  const rows = await prisma.project.findMany({
    where: {
      deletedAt: null,
      ...(orgId !== undefined ? { orgId } : {}),
    },
    orderBy: { id: "asc" },
    take: limit + 1,
    ...(cursor !== undefined ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  return toCursorPage(rows, limit, (p) => p.id);
}

/**
 * Gets a project with tasks, zones, and cameras.
 * @param id - Project id
 * @param orgId - Optional organisation scope (403 if mismatch)
 * @returns Project with relations
 * @throws AppError if not found or wrong org
 */
export async function getProjectById(
  id: string,
  orgId?: string
): Promise<
  Prisma.ProjectGetPayload<{
    include: { tasks: true; zones: true; cameras: true; users: true };
  }>
> {
  const project = await prisma.project.findFirst({
    where: {
      id,
      deletedAt: null,
      ...(orgId !== undefined ? { orgId } : {}),
    },
    include: {
      tasks: { orderBy: { scheduledStart: "asc" } },
      zones: true,
      cameras: true,
      users: true,
    },
  });
  if (!project) {
    throw new AppError("project_not_found", "Project not found", 404, { id });
  }
  return project;
}

/**
 * Updates project fields.
 * @param id - Project id
 * @param input - Partial fields
 * @returns Updated project
 */
export async function updateProject(
  id: string,
  input: UpdateProjectInput
): Promise<Project> {
  await getProjectById(id);
  return prisma.project.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.siteAddress !== undefined ? { siteAddress: input.siteAddress } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
      ...(input.floorPlanUrl !== undefined
        ? { floorPlanUrl: input.floorPlanUrl }
        : {}),
    },
  });
}

/**
 * Soft-deletes a project by setting deletedAt.
 * @param id - Project id
 * @returns Soft-deleted project
 */
export async function softDeleteProject(id: string): Promise<Project> {
  await getProjectById(id);
  return prisma.project.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

/**
 * Adds or updates a project user membership.
 * @param projectId - Project id
 * @param clerkId - Clerk user id
 * @param role - Membership role
 * @returns ProjectUser row
 */
export async function upsertProjectUser(
  projectId: string,
  clerkId: string,
  role: UserRole
): Promise<ProjectUser> {
  await getProjectById(projectId);
  return prisma.projectUser.upsert({
    where: {
      projectId_clerkId: { projectId, clerkId },
    },
    create: { projectId, clerkId, role },
    update: { role },
  });
}

/**
 * Lists users for a project.
 * @param projectId - Project id
 * @returns Project users
 */
export async function listProjectUsers(projectId: string): Promise<ProjectUser[]> {
  await getProjectById(projectId);
  return prisma.projectUser.findMany({ where: { projectId } });
}
