import type {
  CapturedFrame,
  Violation,
  ViolationSeverity,
  ViolationStatus,
} from "@prisma/client";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import {
  normalizeCursorParams,
  toCursorPage,
  type CursorPageParams,
  type CursorPageResult,
} from "@/lib/pagination.js";
import { getProjectById } from "@/projects/repository.js";

export type ViolationWithFrame = Violation & {
  frame: CapturedFrame;
};

export interface ListViolationsFilter extends CursorPageParams {
  status?: ViolationStatus | undefined;
  severity?: ViolationSeverity | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
}

export interface UpdateViolationInput {
  status?: ViolationStatus | undefined;
  swoPath?: string | null | undefined;
  resolvedAt?: Date | null | undefined;
  notes?: string | undefined;
}

/**
 * Lists violations for a project with optional filters.
 * @param projectId - Project id
 * @param filter - Status/severity/date filters + cursor
 * @returns Paginated violations
 */
export async function listViolations(
  projectId: string,
  filter: ListViolationsFilter
): Promise<CursorPageResult<ViolationWithFrame>> {
  await getProjectById(projectId);
  const { cursor, limit } = normalizeCursorParams(filter);

  const rows = await prisma.violation.findMany({
    where: {
      projectId,
      ...(filter.status !== undefined ? { status: filter.status } : {}),
      ...(filter.severity !== undefined ? { severity: filter.severity } : {}),
      ...(filter.from !== undefined || filter.to !== undefined
        ? {
            detectedAt: {
              ...(filter.from !== undefined ? { gte: filter.from } : {}),
              ...(filter.to !== undefined ? { lte: filter.to } : {}),
            },
          }
        : {}),
    },
    include: { frame: true },
    orderBy: { detectedAt: "desc" },
    take: limit + 1,
    ...(cursor !== undefined ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  return toCursorPage(rows, limit, (v) => v.id);
}

/**
 * Updates a violation's status / SWO path.
 * @param projectId - Project id
 * @param violationId - Violation id
 * @param input - Update fields
 * @returns Updated violation
 */
export async function updateViolation(
  projectId: string,
  violationId: string,
  input: UpdateViolationInput
): Promise<Violation> {
  const existing = await prisma.violation.findFirst({
    where: { id: violationId, projectId },
  });
  if (!existing) {
    throw new AppError("violation_not_found", "Violation not found", 404, {
      projectId,
      violationId,
    });
  }

  const status = input.status;
  const resolvedAt =
    input.resolvedAt !== undefined
      ? input.resolvedAt
      : status === "RESOLVED"
        ? new Date()
        : undefined;

  return prisma.violation.update({
    where: { id: violationId },
    data: {
      ...(status !== undefined ? { status } : {}),
      ...(input.swoPath !== undefined ? { swoPath: input.swoPath } : {}),
      ...(resolvedAt !== undefined ? { resolvedAt } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}

/**
 * Creates a violation (used by later phases / tests).
 * @param data - Violation create data
 * @returns Created violation
 */
export async function createViolation(data: {
  projectId: string;
  frameId: string;
  description: string;
  taskId?: string;
  severity?: ViolationSeverity;
}): Promise<Violation> {
  return prisma.violation.create({
    data: {
      projectId: data.projectId,
      frameId: data.frameId,
      description: data.description,
      ...(data.taskId !== undefined ? { taskId: data.taskId } : {}),
      ...(data.severity !== undefined ? { severity: data.severity } : {}),
    },
  });
}
