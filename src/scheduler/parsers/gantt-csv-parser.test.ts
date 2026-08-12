import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors.js";
import { parseGanttCsv } from "@/scheduler/parsers/gantt-csv-parser.js";

const VALID_CSV = `id,name,trade,start,end,predecessors
T001,Site Clearance,CIVIL,2026-01-01,2026-01-03,
T002,Foundation,CONCRETE,2026-01-04,2026-01-08,T001
T003,Electrical,ELECTRICAL,2026-01-09,2026-01-12,T002
`;

describe("parseGanttCsv", () => {
  it("parses a valid CSV into tasks and project window", () => {
    const schedule = parseGanttCsv(VALID_CSV, "Demo");
    expect(schedule.projectName).toBe("Demo");
    expect(schedule.tasks).toHaveLength(3);
    expect(schedule.tasks[1]?.predecessorIds).toEqual(["T001"]);
    expect(schedule.tasks[0]?.tradeType).toBe("CIVIL");
    expect(schedule.startDate.toISOString().startsWith("2026-01-01")).toBe(true);
    expect(schedule.endDate.toISOString().startsWith("2026-01-12")).toBe(true);
  });

  it("rejects rows with missing required columns", () => {
    const bad = `id,name,trade,start,end,predecessors
T001,,CIVIL,2026-01-01,2026-01-02,
`;
    expect(() => parseGanttCsv(bad)).toThrow(AppError);
    try {
      parseGanttCsv(bad);
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).code).toBe("invalid_csv_row");
    }
  });

  it("rejects bad date formats", () => {
    const bad = `id,name,trade,start,end,predecessors
T001,Clear,CIVIL,01/01/2026,2026-01-02,
`;
    expect(() => parseGanttCsv(bad)).toThrow(AppError);
    try {
      parseGanttCsv(bad);
    } catch (err) {
      expect((err as AppError).code).toBe("invalid_csv_row");
    }
  });
});
