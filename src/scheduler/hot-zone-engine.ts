import type { PrismaClient, TaskStatus } from "@prisma/client";
import { startOfDay } from "date-fns";

import type { HotZoneComputation, HotZoneReason } from "@/scheduler/types.js";

interface TaskWithDeps {
  id: string;
  externalId: string;
  name: string;
  status: TaskStatus;
  scheduledStart: Date;
  scheduledEnd: Date;
  zoneId: string | null;
  zone: { id: string; name: string } | null;
  predecessors: Array<{ predecessor: { externalId: string; status: TaskStatus } }>;
}

function isDateInWindow(date: Date, start: Date, end: Date): boolean {
  const day = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const s = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const e = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return s <= day && day <= e;
}

function predecessorsComplete(task: TaskWithDeps): boolean {
  return task.predecessors.every(
    (link) => link.predecessor.status === "COMPLETED"
  );
}

/**
 * Computes and persists hot zones for a project on a given date.
 * @param projectId - Project cuid
 * @param date - Date to evaluate
 * @param db - Prisma client
 * @returns HotZoneComputation with zone reasoning
 */
export async function computeHotZones(
  projectId: string,
  date: Date,
  db: PrismaClient
): Promise<HotZoneComputation> {
  const day = startOfDay(date);

  const [zones, tasks] = await Promise.all([
    db.zone.findMany({
      where: { projectId },
      select: { id: true, name: true },
    }),
    db.task.findMany({
      where: { projectId },
      include: {
        zone: { select: { id: true, name: true } },
        predecessors: {
          include: {
            predecessor: { select: { externalId: true, status: true } },
          },
        },
      },
    }),
  ]);

  const typedTasks = tasks as TaskWithDeps[];
  const reasons: HotZoneReason[] = [];
  const hotZoneIds: string[] = [];

  for (const zone of zones) {
    const zoneTasks = typedTasks.filter((t) => t.zoneId === zone.id);
    const activeTasks = zoneTasks.filter(
      (t) =>
        isDateInWindow(day, t.scheduledStart, t.scheduledEnd) &&
        t.status !== "COMPLETED" &&
        predecessorsComplete(t)
    );

    const isHot = activeTasks.length > 0;
    if (isHot) hotZoneIds.push(zone.id);

    reasons.push({
      zoneId: zone.id,
      zoneName: zone.name,
      isHot,
      reasoning: isHot
        ? `Approved work today: ${activeTasks.map((t) => t.name).join(", ")}`
        : zoneTasks.length === 0
          ? "No tasks assigned to this zone"
          : "No unblocked in-window tasks for this date",
      taskExternalIds: activeTasks.map((t) => t.externalId),
    });

    await db.hotZone.upsert({
      where: {
        zoneId_date: {
          zoneId: zone.id,
          date: day,
        },
      },
      create: {
        zoneId: zone.id,
        date: day,
        isActive: isHot,
        computedAt: new Date(),
      },
      update: {
        isActive: isHot,
        computedAt: new Date(),
      },
    });
  }

  return {
    projectId,
    date: day,
    zoneIds: hotZoneIds,
    zones: reasons,
  };
}
