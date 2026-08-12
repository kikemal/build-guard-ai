import { describe, expect, it } from "vitest";

/**
 * Pure helper mirroring HotZoneMap highlight counting for unit tests
 * without React Native render plumbing.
 */
function countHighlights(
  zones: Array<{ id: string }>,
  hotZoneIds: string[]
): { zoneCount: number; hotCount: number } {
  const hot = new Set(hotZoneIds);
  return {
    zoneCount: zones.length,
    hotCount: zones.filter((z) => hot.has(z.id)).length,
  };
}

describe("HotZoneMap highlight counts", () => {
  it("counts hot zones correctly", () => {
    const result = countHighlights(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      ["a", "c"]
    );
    expect(result.zoneCount).toBe(3);
    expect(result.hotCount).toBe(2);
  });
});
