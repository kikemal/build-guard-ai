import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors.js";
import {
  detectCycles,
  getBlockedTasks,
  getHotZoneTasks,
  topologicalSort,
} from "@/scheduler/dependency-graph.js";
import type { RawTask } from "@/scheduler/types.js";

function task(
  id: string,
  preds: string[] = [],
  start = "2026-01-01",
  end = "2026-01-05"
): RawTask {
  return {
    externalId: id,
    name: id,
    tradeType: "GENERAL",
    scheduledStart: new Date(`${start}T00:00:00.000Z`),
    scheduledEnd: new Date(`${end}T00:00:00.000Z`),
    predecessorIds: preds,
  };
}

describe("dependency-graph", () => {
  it("topologically sorts a DAG", () => {
    const tasks = [task("C", ["A", "B"]), task("A"), task("B", ["A"])];
    const ordered = topologicalSort(tasks).map((t) => t.externalId);
    expect(ordered.indexOf("A")).toBeLessThan(ordered.indexOf("B"));
    expect(ordered.indexOf("B")).toBeLessThan(ordered.indexOf("C"));
  });

  it("detects cycles and throws on topologicalSort", () => {
    const tasks = [task("A", ["B"]), task("B", ["A"])];
    expect(detectCycles(tasks)).toBe(true);
    expect(() => topologicalSort(tasks)).toThrow(AppError);
  });

  it("returns blocked tasks when predecessors incomplete", () => {
    const tasks = [task("A"), task("B", ["A"]), task("C", ["B"])];
    expect(getBlockedTasks(tasks, [])).toEqual(["B", "C"]);
    expect(getBlockedTasks(tasks, ["A"])).toEqual(["C"]);
    expect(getBlockedTasks(tasks, ["A", "B"])).toEqual([]);
  });

  it("filters hot-zone tasks by date window", () => {
    const tasks = [
      task("A", [], "2026-01-01", "2026-01-03"),
      task("B", [], "2026-01-04", "2026-01-06"),
    ];
    const hot = getHotZoneTasks(tasks, new Date("2026-01-05T12:00:00.000Z"));
    expect(hot.map((t) => t.externalId)).toEqual(["B"]);
  });
});
