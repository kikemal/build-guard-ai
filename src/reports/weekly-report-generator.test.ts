import { describe, expect, it } from "vitest";

import { buildWeeklyPdf } from "@/reports/weekly-report-generator.js";

describe("weekly-report-generator", () => {
  it("builds a multi-section weekly PDF", async () => {
    const pdf = await buildWeeklyPdf({
      projectName: "Addis Tower — Block C",
      weekStart: new Date("2026-08-03"),
      weekEnd: new Date("2026-08-09"),
      total: 3,
      lastWeek: 1,
      trendArrow: "↑",
      critical: 1,
      warning: 2,
      mostViolatedZone: "Ground Floor East",
      mostOffendingTrade: "PLUMBING",
      uptimePct: 100,
      violations: [
        {
          date: "2026-08-05",
          zone: "Ground Floor East",
          trade: "PLUMBING",
          severity: "CRITICAL",
          status: "OPEN",
        },
      ],
      zoneBars: [["Ground Floor East", 3]],
      tradeSlices: [["PLUMBING", 3]],
      recommendations: ["Brief the PLUMBING crew."],
    });

    expect(pdf.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(pdf.length).toBeGreaterThan(500);
  });
});
