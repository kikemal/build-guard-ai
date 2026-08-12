import { z } from "zod";
import { parse } from "csv-parse/sync";

import { AppError } from "@/lib/errors.js";
import type { ParsedSchedule, RawTask } from "@/scheduler/types.js";

const rowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  trade: z.string().min(1),
  start: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "start must be YYYY-MM-DD"),
  end: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "end must be YYYY-MM-DD"),
  predecessors: z.string().optional().default(""),
});

/**
 * Parses a Gantt CSV schedule into a normalized ParsedSchedule.
 * Expected columns: id, name, trade, start, end, predecessors
 * @param csvText - Raw CSV string
 * @param projectName - Optional project name override
 * @returns Normalized schedule
 * @throws AppError when CSV is invalid
 */
export function parseGanttCsv(
  csvText: string,
  projectName = "Imported Schedule"
): ParsedSchedule {
  let records: unknown[];
  try {
    records = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false,
    }) as unknown[];
  } catch (err) {
    throw new AppError("invalid_csv", "Failed to parse Gantt CSV", 400, {
      cause: err instanceof Error ? err.message : String(err),
    });
  }

  if (records.length === 0) {
    throw new AppError("invalid_csv", "CSV contains no task rows", 400);
  }

  const tasks: RawTask[] = records.map((raw, index) => {
    const parsed = rowSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError("invalid_csv_row", "CSV row failed validation", 400, {
        row: index + 1,
        issues: parsed.error.issues,
      });
    }

    const start = new Date(`${parsed.data.start}T00:00:00.000Z`);
    const end = new Date(`${parsed.data.end}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new AppError("invalid_csv_dates", "Invalid date values in CSV", 400, {
        row: index + 1,
      });
    }
    if (end < start) {
      throw new AppError(
        "invalid_csv_dates",
        "Task end date must be on or after start date",
        400,
        { row: index + 1, id: parsed.data.id }
      );
    }

    const predecessorIds = parsed.data.predecessors
      .split(";")
      .map((id) => id.trim())
      .filter((id) => id.length > 0);

    return {
      externalId: parsed.data.id,
      name: parsed.data.name,
      tradeType: parsed.data.trade.toUpperCase(),
      scheduledStart: start,
      scheduledEnd: end,
      predecessorIds,
    };
  });

  const starts = tasks.map((t) => t.scheduledStart.getTime());
  const ends = tasks.map((t) => t.scheduledEnd.getTime());

  return {
    tasks,
    projectName,
    startDate: new Date(Math.min(...starts)),
    endDate: new Date(Math.max(...ends)),
  };
}
