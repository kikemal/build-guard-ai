import type { Task, TaskDependency, TaskStatus } from "@prisma/client";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { detectCycles } from "@/scheduler/dependency-graph.js";
import type { ParsedSchedule, RawTask } from "@/scheduler/types.js";
import { getProjectById } from "@/projects/repository.js";

export interface CreateTaskInput {
  projectId: string;
  externalId: string;
  name: string;
  tradeType: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  status?: TaskStatus;
  zoneId?: string | null;
}

/**
 * Creates a single task.
 * @param input - Task fields
 * @returns Created task
 */
export async function createTask(input: CreateTaskInput): Promise<Task> {
  await getProjectById(input.projectId);
  return prisma.task.create({
    data: {
      projectId: input.projectId,
      externalId: input.externalId,
      name: input.name,
      tradeType: input.tradeType,
      scheduledStart: input.scheduledStart,
      scheduledEnd: input.scheduledEnd,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.zoneId !== undefined ? { zoneId: input.zoneId } : {}),
    },
  });
}

/**
 * Lists tasks for a project including dependency edges.
 * @param projectId - Project id
 * @returns Tasks with predecessor/successor links
 */
export async function listTasksWithDependencies(projectId: string): Promise<
  Array<
    Task & {
      predecessors: TaskDependency[];
      successors: TaskDependency[];
    }
  >
> {
  await getProjectById(projectId);
  return prisma.task.findMany({
    where: { projectId },
    include: {
      predecessors: true,
      successors: true,
    },
    orderBy: { scheduledStart: "asc" },
  });
}

/**
 * Replaces a project's schedule from a parsed schedule payload.
 * @param projectId - Project id
 * @param schedule - Normalized schedule
 * @returns Created tasks
 */
export async function replaceProjectSchedule(
  projectId: string,
  schedule: ParsedSchedule
): Promise<Task[]> {
  await getProjectById(projectId);

  if (detectCycles(schedule.tasks)) {
    throw new AppError(
      "cyclic_dependencies",
      "Schedule contains circular dependencies",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.taskDependency.deleteMany({
      where: {
        OR: [
          { predecessor: { projectId } },
          { successor: { projectId } },
        ],
      },
    });
    await tx.task.deleteMany({ where: { projectId } });

    const created: Task[] = [];
    const idByExternal = new Map<string, string>();

    for (const raw of schedule.tasks) {
      const task = await tx.task.create({
        data: {
          projectId,
          externalId: raw.externalId,
          name: raw.name,
          tradeType: raw.tradeType,
          scheduledStart: raw.scheduledStart,
          scheduledEnd: raw.scheduledEnd,
        },
      });
      created.push(task);
      idByExternal.set(raw.externalId, task.id);
    }

    const depRows: Array<{ predecessorId: string; successorId: string }> = [];
    for (const raw of schedule.tasks) {
      const successorId = idByExternal.get(raw.externalId);
      if (!successorId) continue;
      for (const predExternal of raw.predecessorIds) {
        const predecessorId = idByExternal.get(predExternal);
        if (!predecessorId) {
          throw new AppError(
            "unknown_predecessor",
            `Unknown predecessor ${predExternal} for task ${raw.externalId}`,
            400
          );
        }
        depRows.push({ predecessorId, successorId });
      }
    }

    if (depRows.length > 0) {
      await tx.taskDependency.createMany({ data: depRows });
    }

    await tx.project.update({
      where: { id: projectId },
      data: {
        startDate: schedule.startDate,
        endDate: schedule.endDate,
      },
    });

    return created;
  });
}

/**
 * Updates task status.
 * @param taskId - Task id
 * @param status - New status
 * @returns Updated task
 */
export async function updateTaskStatus(
  taskId: string,
  status: TaskStatus
): Promise<Task> {
  const existing = await prisma.task.findUnique({ where: { id: taskId } });
  if (!existing) {
    throw new AppError("task_not_found", "Task not found", 404, { taskId });
  }
  return prisma.task.update({
    where: { id: taskId },
    data: { status },
  });
}

/**
 * Assigns a task to a zone.
 * @param taskId - Task id
 * @param zoneId - Zone id or null
 * @returns Updated task
 */
export async function assignTaskZone(
  taskId: string,
  zoneId: string | null
): Promise<Task> {
  const existing = await prisma.task.findUnique({ where: { id: taskId } });
  if (!existing) {
    throw new AppError("task_not_found", "Task not found", 404, { taskId });
  }
  return prisma.task.update({
    where: { id: taskId },
    data: { zoneId },
  });
}

/**
 * Converts DB tasks into RawTask shape for graph helpers.
 * @param projectId - Project id
 * @returns RawTask array
 */
export async function getRawTasksForProject(projectId: string): Promise<RawTask[]> {
  const tasks = await listTasksWithDependencies(projectId);
  const externalById = new Map(tasks.map((t) => [t.id, t.externalId]));
  return tasks.map((t) => ({
    externalId: t.externalId,
    name: t.name,
    tradeType: t.tradeType,
    scheduledStart: t.scheduledStart,
    scheduledEnd: t.scheduledEnd,
    predecessorIds: t.predecessors
      .map((d) => externalById.get(d.predecessorId))
      .filter((id): id is string => id !== undefined),
  }));
}
