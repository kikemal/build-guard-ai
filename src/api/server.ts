import "dotenv/config";

import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { resolve } from "node:path";
import { ZodError } from "zod";

import { registerAuthHook } from "@/api/auth.js";
import { registerCameraRoutes } from "@/api/routes/cameras.js";
import { registerDashboardRoutes } from "@/api/routes/dashboard.js";
import { registerDemoRoutes } from "@/api/routes/demo.js";
import { registerDeviceRoutes } from "@/api/routes/devices.js";
import { registerHotZoneRoutes } from "@/api/routes/hot-zones.js";
import { registerMediaRoutes } from "@/api/routes/media.js";
import { registerMonitoringRoutes } from "@/api/routes/monitoring.js";
import { registerProjectRoutes } from "@/api/routes/projects.js";
import { registerReportRoutes } from "@/api/routes/reports.js";
import { registerScheduleRoutes } from "@/api/routes/schedule.js";
import { registerStatsAndSwoRoutes } from "@/api/routes/stats.js";
import { registerStreamRoutes } from "@/api/routes/streams.js";
import { registerUserRoutes } from "@/api/routes/users.js";
import { registerViolationRoutes } from "@/api/routes/violations.js";
import { registerVisionRoutes } from "@/api/routes/vision.js";
import { registerZoneRoutes } from "@/api/routes/zones.js";
import { initWebSocket } from "@/api/websocket.js";
import { startCameraScheduler } from "@/camera/camera-scheduler.js";
import { formatError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { startReportScheduler } from "@/reports/report-scheduler.js";
import { loadModel } from "@/vision/inference.js";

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
  const rateLimitMax = Number.parseInt(
    process.env.RATE_LIMIT_MAX ??
      (process.env.AUTH_DISABLED === "true" ? "2000" : "300"),
    10
  );

  await app.register(rateLimit, {
    max: Number.isFinite(rateLimitMax) && rateLimitMax > 0 ? rateLimitMax : 300,
    timeWindow: "1 minute",
    skipOnError: true,
    // HLS playlists/segments and static media are high-frequency and must not
    // share the JSON API budget (was causing dashboard 429s during live view).
    allowList: (request) => {
      const url = request.url.split("?")[0] ?? request.url;
      return (
        url === "/" ||
        url === "/health" ||
        url === "/metrics" ||
        url.startsWith("/streams/") ||
        url.startsWith("/media/")
      );
    },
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

  await registerMonitoringRoutes(app);
  await registerDemoRoutes(app);
  await registerMediaRoutes(app);
  await registerDashboardRoutes(app);
  await registerProjectRoutes(app);
  await registerScheduleRoutes(app);
  await registerZoneRoutes(app);
  await registerHotZoneRoutes(app);
  await registerCameraRoutes(app);
  await registerStreamRoutes(app);
  await registerViolationRoutes(app);
  await registerVisionRoutes(app);
  await registerStatsAndSwoRoutes(app);
  await registerUserRoutes(app);
  await registerDeviceRoutes(app);
  await registerReportRoutes(app);

  return app;
}

/**
 * Starts the HTTP server, WebSocket, report cron, and optional camera scheduler.
 */
async function main(): Promise<void> {
  const app = await buildApp();
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "0.0.0.0";

  await app.ready();
  initWebSocket(app);
  const reportTask = startReportScheduler();

  let scheduler: ReturnType<typeof startCameraScheduler> | undefined;

  if (process.env.ENABLE_CAMERA_SCHEDULER === "true") {
    try {
      const modelPath = resolve(
        process.env.MODEL_PATH ?? "./src/vision/model/yolov8n.onnx"
      );
      const session = await loadModel(modelPath);
      scheduler = startCameraScheduler(prisma, session);
      app.log.info("Camera scheduler started");
    } catch (err) {
      app.log.warn({ err }, "Camera scheduler not started (model missing?)");
    }
  }

  const shutdown = async (): Promise<void> => {
    reportTask.stop();
    scheduler?.stop();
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
