import type { FastifyInstance } from "fastify";
import { Server } from "socket.io";
import cron from "node-cron";

import { prisma } from "@/lib/prisma.js";

let io: Server | null = null;

export interface ViolationNewPayload {
  violation: unknown;
  zone: unknown;
  frame: unknown;
}

/**
 * Returns the Socket.io server instance if initialized.
 * @returns Socket.io server or null
 */
export function getIO(): Server | null {
  return io;
}

/**
 * Emits an event to all clients subscribed to a project room.
 * @param projectId - Project id
 * @param event - Event name
 * @param payload - Event payload
 */
export function emitToProject(
  projectId: string,
  event: string,
  payload: unknown
): void {
  io?.to(`project:${projectId}`).emit(event, payload);
}

/**
 * Initializes Socket.io on the Fastify HTTP server.
 * @param fastify - Fastify instance (must be ready)
 */
export function initWebSocket(fastify: FastifyInstance): void {
  io = new Server(fastify.server, {
    cors: { origin: true },
    path: "/socket.io",
  });

  io.on("connection", (socket) => {
    socket.on("subscribe:project", (payload: { projectId?: string }) => {
      if (!payload?.projectId) return;
      void socket.join(`project:${payload.projectId}`);
    });

    socket.on(
      "violation:ack",
      (payload: { violationId?: string; projectId?: string }) => {
        const violationId = payload?.violationId;
        const projectId = payload?.projectId;
        if (!violationId || !projectId) return;
        void (async () => {
          const violation = await prisma.violation.update({
            where: { id: violationId },
            data: { status: "ACKNOWLEDGED" },
          });
          emitToProject(projectId, "violation:ack", { violation });
        })();
      }
    );
  });

  cron.schedule("*/60 * * * * *", () => {
    void broadcastStats();
  });

  fastify.log.info("WebSocket server initialized");
}

/**
 * Broadcasts stats:update for all non-deleted projects.
 */
async function broadcastStats(): Promise<void> {
  if (!io) return;
  const projects = await prisma.project.findMany({
    where: { deletedAt: null },
    select: { id: true },
  });

  await Promise.all(
    projects.map(async (project) => {
      const [totalViolations, openViolations, camerasOnline, hotZoneCount] =
        await Promise.all([
          prisma.violation.count({ where: { projectId: project.id } }),
          prisma.violation.count({
            where: { projectId: project.id, status: "OPEN" },
          }),
          prisma.camera.count({
            where: { projectId: project.id, isActive: true },
          }),
          prisma.hotZone.count({
            where: {
              isActive: true,
              zone: { projectId: project.id },
            },
          }),
        ]);

      emitToProject(project.id, "stats:update", {
        stats: {
          totalViolations,
          openViolations,
          camerasOnline,
          hotZoneCount,
        },
      });
    })
  );
}
