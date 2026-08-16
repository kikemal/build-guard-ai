import type { PrismaClient, TaskStatus } from "@prisma/client";
import { startOfDay } from "date-fns";

export interface ZoneScheduleState {
  zoneId: string;
  zoneName: string;
  floor: number;
  currentTask: {
    id: string;
    name: string;
    trade: string;
    status: TaskStatus;
  } | null;
  readyTasks: Array<{ id: string; name: string; trade: string; status: TaskStatus }>;
  blockedTasks: Array<{ id: string; name: string; trade: string; status: TaskStatus }>;
  allowedWork: string[];
  blockedWork: string[];
}

function predecessorsComplete(
  predecessors: Array<{ predecessor: { status: TaskStatus } }>
): boolean {
  return predecessors.every((p) => p.predecessor.status === "COMPLETED");
}

function isToday(date: Date, start: Date, end: Date): boolean {
  const day = startOfDay(date).getTime();
  const s = startOfDay(start).getTime();
  const e = startOfDay(end).getTime();
  return s <= day && day <= e;
}

/**
 * Resolves READY vs BLOCKED task status for a project on a date.
 * @param projectId - Project id
 * @param date - Evaluation date
 * @param db - Prisma client
 * @returns Per-zone schedule state
 */
export async function getProjectScheduleState(
  projectId: string,
  date: Date,
  db: PrismaClient
): Promise<ZoneScheduleState[]> {
  const day = startOfDay(date);
  const [zones, tasks] = await Promise.all([
    db.zone.findMany({ where: { projectId } }),
    db.task.findMany({
      where: { projectId },
      include: {
        predecessors: {
          include: { predecessor: { select: { status: true, tradeType: true } } },
        },
      },
    }),
  ]);

  return zones.map((zone) => {
    const zoneTasks = tasks.filter((t) => t.zoneId === zone.id);
    const readyTasks = zoneTasks
      .filter(
        (t) =>
          t.status !== "COMPLETED" &&
          predecessorsComplete(t.predecessors) &&
          (t.status === "READY" ||
            t.status === "IN_PROGRESS" ||
            t.status === "PENDING" ||
            t.status === "NOT_STARTED" ||
            isToday(day, t.scheduledStart, t.scheduledEnd))
      )
      .filter((t) => predecessorsComplete(t.predecessors))
      .map((t) => ({
        id: t.id,
        name: t.name,
        trade: t.tradeType.toUpperCase(),
        status: t.status === "PENDING" || t.status === "NOT_STARTED" ? ("READY" as TaskStatus) : t.status,
      }));

    const blockedTasks = zoneTasks
      .filter(
        (t) =>
          t.status !== "COMPLETED" &&
          !predecessorsComplete(t.predecessors)
      )
      .map((t) => ({
        id: t.id,
        name: t.name,
        trade: t.tradeType.toUpperCase(),
        status: "BLOCKED" as TaskStatus,
      }));

    const currentTask = readyTasks[0] ?? null;
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      floor: zone.floor,
      currentTask,
      readyTasks,
      blockedTasks,
      allowedWork: [...new Set(readyTasks.map((t) => t.trade))],
      blockedWork: [...new Set(blockedTasks.map((t) => t.trade))],
    };
  });
}

/**
 * Returns the primary Hot Zone summary for a project (MVP API shape).
 * @param projectId - Project id
 * @param date - Evaluation date
 * @param db - Prisma client
 */
export async function getHotZoneSummary(
  projectId: string,
  date: Date,
  db: PrismaClient
): Promise<{
  zone_id: string | null;
  zone_name: string | null;
  floor: string | null;
  current_task: {
    id: string;
    name: string;
    trade: string;
    status: string;
  } | null;
  allowed_work: string[];
  blocked_work: string[];
  zones: ZoneScheduleState[];
}> {
  const states = await getProjectScheduleState(projectId, date, db);
  const hot =
    states.find((z) => z.currentTask !== null) ??
    states.find((z) => z.allowedWork.length > 0) ??
    null;

  return {
    zone_id: hot?.zoneId ?? null,
    zone_name: hot?.zoneName ?? null,
    floor: hot ? String(hot.floor) : null,
    current_task: hot?.currentTask
      ? {
          id: hot.currentTask.id,
          name: hot.currentTask.name,
          trade: hot.currentTask.trade,
          status: hot.currentTask.status,
        }
      : null,
    allowed_work: hot?.allowedWork ?? [],
    blocked_work: hot?.blockedWork ?? [],
    zones: states,
  };
}
