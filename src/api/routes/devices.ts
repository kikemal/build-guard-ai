import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { startOfDay } from "date-fns";

import { notifyViolationRecipients } from "@/alerts/notify.js";
import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";

/**
 * Authenticates a device via x-device-api-key header.
 * @param request - Fastify request
 * @param deviceId - Device id from path
 * @returns Device row
 */
async function requireDevice(request: FastifyRequest, deviceId: string) {
  const apiKey = request.headers["x-device-api-key"];
  if (typeof apiKey !== "string" || apiKey.length === 0) {
    throw new AppError("device_unauthorized", "Missing device API key", 401);
  }
  const device = await prisma.device.findFirst({
    where: { id: deviceId, apiKey },
  });
  if (!device) {
    throw new AppError("device_unauthorized", "Invalid device credentials", 401);
  }
  return device;
}

/**
 * Registers device management and sync routes.
 * @param app - Fastify instance
 */
export async function registerDeviceRoutes(app: FastifyInstance): Promise<void> {
  app.post("/devices/register", async (request, reply) => {
    const body = z
      .object({
        projectId: z.string().min(1),
        label: z.string().min(1),
      })
      .parse(request.body);

    const project = await prisma.project.findFirst({
      where: { id: body.projectId, deletedAt: null },
    });
    if (!project) {
      throw new AppError("project_not_found", "Project not found", 404);
    }

    const apiKey = createHash("sha256")
      .update(randomBytes(32))
      .digest("hex");

    const device = await prisma.device.create({
      data: {
        projectId: body.projectId,
        label: body.label,
        apiKey,
      },
    });

    return reply.status(201).send({
      deviceId: device.id,
      apiKey: device.apiKey,
      projectId: device.projectId,
      label: device.label,
    });
  });

  app.get("/devices/:deviceId/config", async (request, reply) => {
    const { deviceId } = z
      .object({ deviceId: z.string().min(1) })
      .parse(request.params);
    const device = await requireDevice(request, deviceId);

    await prisma.device.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });

    const day = startOfDay(new Date());
    const [cameras, hotZones] = await Promise.all([
      prisma.camera.findMany({
        where: { projectId: device.projectId, isActive: true },
        select: { id: true, rtspUrl: true, zoneId: true, label: true },
      }),
      prisma.hotZone.findMany({
        where: {
          date: day,
          zone: { projectId: device.projectId },
        },
        select: { zoneId: true, isActive: true },
      }),
    ]);

    return reply.send({
      cameras,
      hotZones,
      modelChecksum: process.env.MODEL_CHECKSUM_SHA256 ?? null,
    });
  });

  app.post("/devices/:deviceId/sync", async (request, reply) => {
    const { deviceId } = z
      .object({ deviceId: z.string().min(1) })
      .parse(request.params);
    const device = await requireDevice(request, deviceId);
    const body = z
      .object({
        violations: z.array(z.record(z.unknown())),
      })
      .parse(request.body);

    let accepted = 0;
    let rejected = 0;

    for (const item of body.violations) {
      try {
        const cameraId = String(item.cameraId ?? "");
        const description = String(
          item.description ??
            `Edge sync detection camera=${cameraId} zone=${String(item.zoneId ?? "")}`
        );
        const capturedAt = item.capturedAt
          ? new Date(String(item.capturedAt))
          : new Date();

        const camera = await prisma.camera.findFirst({
          where: { id: cameraId, projectId: device.projectId },
          include: { zone: true },
        });
        if (!camera) {
          rejected += 1;
          continue;
        }

        const frame = await prisma.capturedFrame.create({
          data: {
            cameraId: camera.id,
            storagePath: String(item.frameStoragePath ?? "edge://offline"),
            capturedAt,
          },
        });

        const violation = await prisma.violation.create({
          data: {
            projectId: device.projectId,
            frameId: frame.id,
            description,
            severity:
              item.zoneIsHot === false || item.severity === "CRITICAL"
                ? "CRITICAL"
                : "WARNING",
          },
        });

        await notifyViolationRecipients(
          prisma,
          device.projectId,
          violation,
          camera.zone,
          frame
        );
        accepted += 1;
      } catch {
        rejected += 1;
      }
    }

    await prisma.device.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });

    return reply.send({ accepted, rejected });
  });
}
