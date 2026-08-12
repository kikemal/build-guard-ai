import "dotenv/config";

import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { ZodError } from "zod";

import { registerAuthHook } from "@/api/auth.js";
import { registerCameraRoutes } from "@/api/routes/cameras.js";
import { registerHotZoneRoutes } from "@/api/routes/hot-zones.js";
import { registerProjectRoutes } from "@/api/routes/projects.js";
import { registerScheduleRoutes } from "@/api/routes/schedule.js";
import { registerViolationRoutes } from "@/api/routes/violations.js";
import { registerZoneRoutes } from "@/api/routes/zones.js";
import { formatError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";

const VERSION = "1.0.0";

/**
 * Builds and configures the Fastify application.
 * @returns Configured Fastify instance
 */
export async function buildApp(): Promise<ReturnType<typeof Fastify>> {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? "info",
    },
  });

  await app.register(cors, { origin: true });
  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? "dev-jwt-secret-change-me",
  });
  await app.register(multipart, {
    limits: { fileSize: 20 * 1024 * 1024 },
  });

  registerAuthHook(app);

  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({
        code: "validation_error",
        message: "Request validation failed",
        context: { issues: err.issues },
      });
    }

    const formatted = formatError(err);
    const statusCode =
      "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : formatted.statusCode;

    if (statusCode >= 500) {
      app.log.error(err);
    }

    return reply.status(statusCode).send({
      code: formatted.code,
      message: formatted.message,
      ...(formatted.context !== undefined ? { context: formatted.context } : {}),
    });
  });

  app.get("/health", async () => ({
    status: "ok",
    version: VERSION,
    timestamp: new Date().toISOString(),
  }));

  await registerProjectRoutes(app);
  await registerScheduleRoutes(app);
  await registerZoneRoutes(app);
  await registerHotZoneRoutes(app);
  await registerCameraRoutes(app);
  await registerViolationRoutes(app);

  return app;
}

/**
 * Starts the HTTP server when this module is the process entrypoint.
 */
async function main(): Promise<void> {
  const app = await buildApp();
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "0.0.0.0";

  const shutdown = async (): Promise<void> => {
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });

  await app.listen({ port, host });
}

const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("server.ts") || process.argv[1].endsWith("server.js"));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
