import { beforeEach, describe, expect, it, vi } from "vitest";

import { checkViolations } from "@/vision/violation-engine.js";

describe("checkViolations", () => {
  const hotZoneFindUnique = vi.fn();
  const taskFindMany = vi.fn();
  const db = {
    hotZone: { findUnique: hotZoneFindUnique },
    task: { findMany: taskFindMany },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("flags plumbing when only electrical is approved", async () => {
    hotZoneFindUnique.mockResolvedValue({ isActive: true });
    taskFindMany.mockResolvedValue([
      {
        tradeType: "ELECTRICAL",
        status: "IN_PROGRESS",
        predecessors: [],
      },
    ]);

    const result = await checkViolations(
      {
        cameraId: "c1",
        zoneId: "z1",
        projectId: "p1",
        frameStoragePath: "path.jpg",
        capturedAt: new Date("2026-08-11T12:00:00.000Z"),
        detections: [
          {
            classId: 83,
            className: "plumbing_pipe",
            confidence: 0.91,
            bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
          },
        ],
      },
      db as never
    );

    expect(result.hasViolation).toBe(true);
    expect(result.violations[0]?.detectedTrade).toBe("PLUMBING");
    expect(result.violations[0]?.expectedTrades).toContain("ELECTRICAL");
  });

  it("does not violate when detected trade is approved", async () => {
    hotZoneFindUnique.mockResolvedValue({ isActive: true });
    taskFindMany.mockResolvedValue([
      {
        tradeType: "ELECTRICAL",
        status: "IN_PROGRESS",
        predecessors: [],
      },
    ]);

    const result = await checkViolations(
      {
        cameraId: "c1",
        zoneId: "z1",
        projectId: "p1",
        frameStoragePath: "path.jpg",
        capturedAt: new Date("2026-08-11T12:00:00.000Z"),
        detections: [
          {
            classId: 82,
            className: "electrical_conduit",
            confidence: 0.88,
            bbox: { x: 0.2, y: 0.2, width: 0.1, height: 0.1 },
          },
        ],
      },
      db as never
    );

    expect(result.hasViolation).toBe(false);
  });
});
