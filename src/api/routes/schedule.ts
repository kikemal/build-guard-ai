import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { AppError } from "@/lib/errors.js";
import { parseGanttCsv } from "@/scheduler/parsers/gantt-csv-parser.js";
import { parseMsProjectXml } from "@/scheduler/parsers/ms-project-xml-parser.js";
import { parseScheduleJson } from "@/scheduler/parsers/json-parser.js";
import type { ParsedSchedule } from "@/scheduler/types.js";
import * as tasksRepo from "@/tasks/repository.js";

/**
 * Registers schedule upload/list routes.
 * @param app - Fastify instance
 */
export async function registerScheduleRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects/:id/schedule", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);

    const contentType = request.headers["content-type"] ?? "";
    let schedule: ParsedSchedule;

    if (contentType.includes("multipart/form-data")) {
      const file = await request.file();
      if (!file) {
        throw new AppError("missing_file", "Schedule file is required", 400);
      }
      const buffer = await file.toBuffer();
      const text = buffer.toString("utf8");
      const filename = file.filename.toLowerCase();

      if (filename.endsWith(".csv") || file.mimetype.includes("csv")) {
        schedule = parseGanttCsv(text);
      } else if (filename.endsWith(".xml") || file.mimetype.includes("xml")) {
        schedule = parseMsProjectXml(text);
      } else if (filename.endsWith(".json") || file.mimetype.includes("json")) {
        schedule = parseScheduleJson(text);
      } else {
        throw new AppError(
          "unsupported_schedule_format",
          "Supported formats: CSV, XML, JSON",
          400,
          { filename: file.filename, mimetype: file.mimetype }
        );
      }
    } else if (contentType.includes("application/json")) {
      schedule = parseScheduleJson(request.body);
    } else if (contentType.includes("text/csv") || contentType.includes("application/csv")) {
      const text =
        typeof request.body === "string"
          ? request.body
          : Buffer.isBuffer(request.body)
            ? request.body.toString("utf8")
            : String(request.body ?? "");
      schedule = parseGanttCsv(text);
    } else if (contentType.includes("xml")) {
      const text =
        typeof request.body === "string"
          ? request.body
          : Buffer.isBuffer(request.body)
            ? request.body.toString("utf8")
            : String(request.body ?? "");
      schedule = parseMsProjectXml(text);
    } else {
      throw new AppError(
        "unsupported_content_type",
        "Send multipart file, application/json, text/csv, or XML",
        415,
        { contentType }
      );
    }

    const tasks = await tasksRepo.replaceProjectSchedule(id, schedule);
    const withDeps = await tasksRepo.listTasksWithDependencies(id);
    return reply.status(201).send({
      taskCount: tasks.length,
      tasks: withDeps,
    });
  });

  app.get("/projects/:id/schedule", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const tasks = await tasksRepo.listTasksWithDependencies(id);
    const raw = await tasksRepo.getRawTasksForProject(id);
    return reply.send({
      tasks,
      dependencyMap: raw.map((t) => ({
        externalId: t.externalId,
        predecessorIds: t.predecessorIds,
      })),
    });
  });
}
