import { z } from "zod";

import { AppError } from "@/lib/errors.js";
import type { ParsedSchedule } from "@/scheduler/types.js";

const rawTaskSchema = z.object({
  externalId: z.string().min(1),
  name: z.string().min(1),
  tradeType: z.string().min(1),
  scheduledStart: z.coerce.date(),
  scheduledEnd: z.coerce.date(),
  predecessorIds: z.array(z.string()).default([]),
});

const scheduleSchema = z.object({
  tasks: z.array(rawTaskSchema).min(1),
  projectName: z.string().min(1),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
});

/**
 * Parses a normalized ParsedSchedule JSON payload.
 * @param input - Object or JSON string
 * @returns Validated ParsedSchedule
 * @throws AppError on validation failure
 */
export function parseScheduleJson(input: unknown): ParsedSchedule {
  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input);
    } catch (err) {
      throw new AppError("invalid_json", "Failed to parse schedule JSON", 400, {
        cause: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const parsed = scheduleSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError("invalid_json_schedule", "Schedule JSON failed validation", 400, {
      issues: parsed.error.issues,
    });
  }

  return {
    ...parsed.data,
    tasks: parsed.data.tasks.map((t) => ({
      ...t,
      tradeType: t.tradeType.toUpperCase(),
    })),
  };
}
