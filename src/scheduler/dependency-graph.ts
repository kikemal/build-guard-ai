import { AppError } from "@/lib/errors.js";
import type { RawTask } from "@/scheduler/types.js";

/**
 * Detects cycles in the task dependency graph.
 * @param tasks - Tasks with predecessorIds referencing externalIds
 * @returns true if a cycle exists
 */
export function detectCycles(tasks: RawTask[]): boolean {
  const ids = new Set(tasks.map((t) => t.externalId));
  const adj = new Map<string, string[]>();
  for (const task of tasks) {
    adj.set(task.externalId, []);
  }
  for (const task of tasks) {
    for (const pred of task.predecessorIds) {
      if (!ids.has(pred)) continue;
      const list = adj.get(pred);
      if (list) list.push(task.externalId);
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();

  function dfs(node: string): boolean {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of adj.get(node) ?? []) {
      if (dfs(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  }

  for (const id of ids) {
    if (dfs(id)) return true;
  }
  return false;
}

/**
 * Returns tasks in topological execution order.
 * @param tasks - Tasks forming a DAG
 * @returns Ordered RawTask list
 * @throws AppError if a cycle is detected
 */
export function topologicalSort(tasks: RawTask[]): RawTask[] {
  if (detectCycles(tasks)) {
    throw new AppError(
      "cyclic_dependencies",
      "Schedule contains circular dependencies",
      400
    );
  }

  const byId = new Map(tasks.map((t) => [t.externalId, t]));
  const indegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const task of tasks) {
    indegree.set(task.externalId, 0);
    adj.set(task.externalId, []);
  }

  for (const task of tasks) {
    for (const pred of task.predecessorIds) {
      if (!byId.has(pred)) continue;
      adj.get(pred)?.push(task.externalId);
      indegree.set(task.externalId, (indegree.get(task.externalId) ?? 0) + 1);
    }
  }

  const queue = [...indegree.entries()]
    .filter(([, deg]) => deg === 0)
    .map(([id]) => id);
  const ordered: RawTask[] = [];

  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined) break;
    const task = byId.get(id);
    if (task) ordered.push(task);
    for (const next of adj.get(id) ?? []) {
      const nextDeg = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  return ordered;
}

/**
 * Returns tasks whose scheduled window includes the given date.
 * @param tasks - All tasks
 * @param date - Target date
 * @returns Tasks active on that date
 */
export function getHotZoneTasks(tasks: RawTask[], date: Date): RawTask[] {
  const day = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return tasks.filter((task) => {
    const start = Date.UTC(
      task.scheduledStart.getUTCFullYear(),
      task.scheduledStart.getUTCMonth(),
      task.scheduledStart.getUTCDate()
    );
    const end = Date.UTC(
      task.scheduledEnd.getUTCFullYear(),
      task.scheduledEnd.getUTCMonth(),
      task.scheduledEnd.getUTCDate()
    );
    return start <= day && day <= end;
  });
}

/**
 * Returns externalIds of tasks blocked by incomplete predecessors.
 * @param tasks - All tasks
 * @param completedIds - External IDs marked complete
 * @returns Blocked task externalIds
 */
export function getBlockedTasks(
  tasks: RawTask[],
  completedIds: string[]
): string[] {
  const completed = new Set(completedIds);
  return tasks
    .filter((task) =>
      task.predecessorIds.some((pred) => !completed.has(pred))
    )
    .map((task) => task.externalId);
}
