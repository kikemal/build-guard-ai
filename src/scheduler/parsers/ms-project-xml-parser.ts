import { XMLParser } from "fast-xml-parser";

import { AppError } from "@/lib/errors.js";
import type { ParsedSchedule, RawTask } from "@/scheduler/types.js";

interface MsTask {
  UID?: string | number;
  Name?: string;
  Start?: string;
  Finish?: string;
  OutlineLevel?: string | number;
}

interface MsPredecessorLink {
  PredecessorUID?: string | number;
}

interface MsProjectXml {
  Project?: {
    Name?: string;
    StartDate?: string;
    FinishDate?: string;
    Tasks?: {
      Task?: MsTask | MsTask[];
    };
  };
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function parseMsDate(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Parses MS Project XML into a normalized ParsedSchedule.
 * @param xmlText - Raw MS Project XML
 * @returns Normalized schedule
 * @throws AppError when XML is invalid
 */
export function parseMsProjectXml(xmlText: string): ParsedSchedule {
  const parser = new XMLParser({
    ignoreAttributes: false,
    trimValues: true,
  });

  let parsed: MsProjectXml;
  try {
    parsed = parser.parse(xmlText) as MsProjectXml;
  } catch (err) {
    throw new AppError("invalid_xml", "Failed to parse MS Project XML", 400, {
      cause: err instanceof Error ? err.message : String(err),
    });
  }

  const project = parsed.Project;
  if (!project) {
    throw new AppError("invalid_xml", "Missing Project root element", 400);
  }

  const rawTasks = asArray(project.Tasks?.Task).filter((t) => {
    const uid = String(t.UID ?? "");
    // Skip summary/project root task with UID 0 when present
    return uid !== "" && uid !== "0";
  });

  if (rawTasks.length === 0) {
    throw new AppError("invalid_xml", "XML contains no tasks", 400);
  }

  const tasks: RawTask[] = [];
  const predecessorMap = new Map<string, string[]>();

  for (const task of rawTasks) {
    const externalId = String(task.UID ?? "");
    const name = task.Name?.trim() ?? "";
    const start = parseMsDate(task.Start);
    const end = parseMsDate(task.Finish);

    if (!externalId || !name || !start || !end) {
      throw new AppError(
        "invalid_xml_task",
        "Task missing required UID/Name/Start/Finish",
        400,
        { uid: externalId }
      );
    }

    // Predecessor links may be nested under each Task in MS Project XML
    const links = asArray(
      (task as MsTask & { PredecessorLink?: MsPredecessorLink | MsPredecessorLink[] })
        .PredecessorLink
    );
    const preds = links
      .map((l) => String(l.PredecessorUID ?? ""))
      .filter((id) => id.length > 0 && id !== "0");
    predecessorMap.set(externalId, preds);

    tasks.push({
      externalId,
      name,
      tradeType: "GENERAL",
      scheduledStart: start,
      scheduledEnd: end,
      predecessorIds: preds,
    });
  }

  const starts = tasks.map((t) => t.scheduledStart.getTime());
  const ends = tasks.map((t) => t.scheduledEnd.getTime());
  const projectStart =
    parseMsDate(project.StartDate) ?? new Date(Math.min(...starts));
  const projectEnd =
    parseMsDate(project.FinishDate) ?? new Date(Math.max(...ends));

  return {
    tasks: tasks.map((t) => ({
      ...t,
      predecessorIds: predecessorMap.get(t.externalId) ?? t.predecessorIds,
    })),
    projectName: project.Name?.trim() || "MS Project Import",
    startDate: projectStart,
    endDate: projectEnd,
  };
}
