import type { FastifyInstance } from "fastify";

import { prisma } from "@/lib/prisma.js";

const startedAt = Date.now();
export const APP_VERSION = "4.0.0";

/**
 * Registers expanded health and Prometheus metrics endpoints.
 * @param app - Fastify instance
 */
export async function registerMonitoringRoutes(
  app: FastifyInstance
): Promise<void> {
  app.get("/", async (_request, reply) => {
    return reply.send({
      name: "construction-enforcement",
      version: APP_VERSION,
      message: "API is running. Open the dashboard at http://localhost:3001",
      links: {
        health: "/health",
        metrics: "/metrics",
        projects: "/projects",
        dashboard: "http://localhost:3001",
      },
    });
  });

  app.get("/health", async (_request, reply) => {
    let dbStatus: "ok" | "error" = "ok";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = "error";
    }

    const [totalCameras, onlineCameras, lastViolation] = await Promise.all([
      prisma.camera.count(),
      prisma.camera.count({ where: { isActive: true } }),
      prisma.violation.findFirst({
        orderBy: { detectedAt: "desc" },
        select: { detectedAt: true },
      }),
    ]);

    const status =
      dbStatus === "error"
        ? "down"
        : onlineCameras === 0 && totalCameras > 0
          ? "degraded"
          : "ok";

    return reply.send({
      status,
      version: APP_VERSION,
      uptime: Math.floor((Date.now() - startedAt) / 1000),
      db: dbStatus,
      cameras: {
        total: totalCameras,
        online: onlineCameras,
        offline: totalCameras - onlineCameras,
      },
      lastViolationAt: lastViolation?.detectedAt ?? null,
      memoryUsage: process.memoryUsage(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/metrics", async (_request, reply) => {
    const projects = await prisma.project.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true },
    });

    const lines: string[] = [
      "# HELP construction_violations_total Total violations by severity",
      "# TYPE construction_violations_total counter",
      "# HELP construction_cameras_online Active cameras",
      "# TYPE construction_cameras_online gauge",
      "# HELP construction_hotzone_active Active hot zones",
      "# TYPE construction_hotzone_active gauge",
    ];

    for (const project of projects) {
      const label = project.name.replace(/"/g, "");
      const [critical, warning, camerasOnline, hotZones] = await Promise.all([
        prisma.violation.count({
          where: { projectId: project.id, severity: "CRITICAL" },
        }),
        prisma.violation.count({
          where: { projectId: project.id, severity: "WARNING" },
        }),
        prisma.camera.count({
          where: { projectId: project.id, isActive: true },
        }),
        prisma.hotZone.count({
          where: { isActive: true, zone: { projectId: project.id } },
        }),
      ]);

      lines.push(
        `construction_violations_total{project="${label}",severity="CRITICAL"} ${critical}`
      );
      lines.push(
        `construction_violations_total{project="${label}",severity="WARNING"} ${warning}`
      );
      lines.push(
        `construction_cameras_online{project="${label}"} ${camerasOnline}`
      );
      lines.push(
        `construction_hotzone_active{project="${label}"} ${hotZones}`
      );
    }

    return reply.type("text/plain; version=0.0.4").send(lines.join("\n") + "\n");
  });
}
