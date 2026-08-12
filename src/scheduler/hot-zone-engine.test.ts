import { beforeEach, describe, expect, it, vi } from "vitest";

import { computeHotZones } from "@/scheduler/hot-zone-engine.js";

describe("computeHotZones", () => {
  const zoneFindMany = vi.fn();
  const taskFindMany = vi.fn();
  const hotZoneUpsert = vi.fn();

  const db = {
    zone: { findMany: zoneFindMany },
    task: { findMany: taskFindMany },
    hotZone: { upsert: hotZoneUpsert },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    hotZoneUpsert.mockResolvedValue({});
  });

  it("flags zones with unblocked in-window tasks as hot", async () => {
    zoneFindMany.mockResolvedValue([
      { id: "z1", name: "East" },
      { id: "z2", name: "West" },
    ]);

    taskFindMany.mockResolvedValue([
      {
        id: "t1",
        externalId: "T005",
        name: "Ground Floor Slab",
        status: "IN_PROGRESS",
        scheduledStart: new Date("2026-08-10T00:00:00.000Z"),
        scheduledEnd: new Date("2026-08-12T00:00:00.000Z"),
        zoneId: "z1",
        zone: { id: "z1", name: "East" },
        predecessors: [
          { predecessor: { externalId: "T004", status: "COMPLETED" } },
        ],
      },
      {
        id: "t2",
        externalId: "T007",
        name: "Plumbing",
        status: "PENDING",
        scheduledStart: new Date("2026-08-20T00:00:00.000Z"),
        scheduledEnd: new Date("2026-08-25T00:00:00.000Z"),
        zoneId: "z2",
        zone: { id: "z2", name: "West" },
        predecessors: [
          { predecessor: { externalId: "T005", status: "IN_PROGRESS" } },
        ],
      },
    ]);

    const result = await computeHotZones(
      "proj1",
      new Date("2026-08-11T00:00:00.000Z"),
      db as never
    );

    expect(result.zoneIds).toEqual(["z1"]);
    expect(result.zones.find((z) => z.zoneId === "z1")?.isHot).toBe(true);
    expect(result.zones.find((z) => z.zoneId === "z2")?.isHot).toBe(false);
    expect(hotZoneUpsert).toHaveBeenCalledTimes(2);
  });
});
