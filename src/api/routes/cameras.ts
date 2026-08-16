import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { toCameraPublicDto } from "@/cameras/camera-dto.js";
import * as camerasRepo from "@/cameras/repository.js";
import { probeConnection } from "@/camera/frame-extractor.js";
import { isCameraOffline } from "@/camera/camera-health.js";

const createSchema = z.object({
  zoneId: z.string().min(1),
  rtspUrl: z.string().min(1),
  label: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  location: z.string().optional().nullable(),
  floor: z.coerce.number().int().optional().nullable(),
  streamPath: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  enabled: z.boolean().optional(),
  sourceType: z.enum(["LIVE", "DEMO"]).optional(),
});

const updateSchema = z.object({
  zoneId: z.string().min(1).optional(),
  rtspUrl: z.string().min(1).optional(),
  label: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  location: z.string().optional().nullable(),
  floor: z.coerce.number().int().optional().nullable(),
  streamPath: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  enabled: z.boolean().optional(),
  sourceType: z.enum(["LIVE", "DEMO"]).optional(),
  status: z.enum(["ONLINE", "OFFLINE", "UNKNOWN", "ERROR"]).optional(),
});

/**
 * Registers camera monitoring routes (CRUD, test, status).
 * Browser responses never include RTSP URLs or credentials.
 * @param app - Fastify instance
 */
export async function registerCameraRoutes(app: FastifyInstance): Promise<void> {
  app.post("/projects/:id/cameras", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = createSchema.parse(request.body);
    const label = body.name ?? body.label;
    if (!label) {
      return reply.status(400).send({
        code: "validation_error",
        message: "Camera name is required",
      });
    }

    const camera = await camerasRepo.createCamera({
      projectId: id,
      zoneId: body.zoneId,
      rtspUrl: body.rtspUrl,
      label,
      location: body.location ?? null,
      floor: body.floor ?? null,
      streamPath: body.streamPath ?? null,
      isActive: body.enabled ?? body.isActive,
      sourceType: body.sourceType,
    });
    return reply.status(201).send(toCameraPublicDto(camera));
  });

  app.get("/projects/:id/cameras", async (request, reply) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const items = await camerasRepo.listCameraDtos(id);
    return reply.send({ items });
  });

  app.delete("/projects/:id/cameras/:cameraId", async (request, reply) => {
    const params = z
      .object({ id: z.string().min(1), cameraId: z.string().min(1) })
      .parse(request.params);
    await camerasRepo.deleteCamera(params.id, params.cameraId);
    return reply.status(204).send();
  });

  app.get("/cameras/:cameraId", async (request, reply) => {
    const { cameraId } = z
      .object({ cameraId: z.string().min(1) })
      .parse(request.params);
    const camera = await camerasRepo.getCameraById(cameraId);
    return reply.send(toCameraPublicDto(camera));
  });

  app.patch("/cameras/:cameraId", async (request, reply) => {
    const { cameraId } = z
      .object({ cameraId: z.string().min(1) })
      .parse(request.params);
    const body = updateSchema.parse(request.body);
    const label = body.name ?? body.label;
    const patch: camerasRepo.UpdateCameraInput = {};
    if (body.zoneId !== undefined) patch.zoneId = body.zoneId;
    if (body.rtspUrl !== undefined) patch.rtspUrl = body.rtspUrl;
    if (label !== undefined) patch.label = label;
    if (body.location !== undefined) patch.location = body.location;
    if (body.floor !== undefined) patch.floor = body.floor;
    if (body.streamPath !== undefined) patch.streamPath = body.streamPath;
    if (body.enabled !== undefined) patch.isActive = body.enabled;
    else if (body.isActive !== undefined) patch.isActive = body.isActive;
    if (body.sourceType !== undefined) patch.sourceType = body.sourceType;
    if (body.status !== undefined) patch.status = body.status;
    const camera = await camerasRepo.updateCamera(cameraId, patch);
    return reply.send(toCameraPublicDto(camera));
  });

  app.delete("/cameras/:cameraId", async (request, reply) => {
    const { cameraId } = z
      .object({ cameraId: z.string().min(1) })
      .parse(request.params);
    await camerasRepo.deleteCameraById(cameraId);
    return reply.status(204).send();
  });

  app.post("/cameras/probe", async (request, reply) => {
    const body = z
      .object({
        rtspUrl: z.string().min(1),
        sourceType: z.enum(["LIVE", "DEMO"]).optional(),
      })
      .parse(request.body);
    const { validateCameraSourceUrl } = await import(
      "@/cameras/rtsp-validation.js"
    );
    validateCameraSourceUrl(body.rtspUrl);
    const probe = await probeConnection(body.rtspUrl, body.sourceType);
    return reply.send({
      connected: probe.connected,
      resolution: probe.resolution,
      fps: probe.fps,
      latencyMs: probe.latencyMs,
      error: probe.error,
      sourceType: probe.sourceType,
    });
  });

  app.post("/cameras/:cameraId/test", async (request, reply) => {
    const { cameraId } = z
      .object({ cameraId: z.string().min(1) })
      .parse(request.params);
    const result = await runCameraTest(cameraId);
    return reply.send(result);
  });

  app.get("/cameras/:cameraId/status", async (request, reply) => {
    const { cameraId } = z
      .object({ cameraId: z.string().min(1) })
      .parse(request.params);
    const camera = await camerasRepo.getCameraById(cameraId);
    const dto = toCameraPublicDto(camera);
    return reply.send({
      cameraId: camera.id,
      status: camera.status,
      enabled: camera.isActive,
      sourceType: camera.sourceType,
      lastSeenAt: dto.lastSeenAt,
      offlineMemory: isCameraOffline(camera.id),
      webrtcUrl: dto.webrtcUrl,
      whepUrl: dto.whepUrl,
      hlsUrl: dto.hlsUrl,
      zoneName: dto.zoneName,
      floor: dto.floor,
    });
  });
}

/**
 * Probes a camera and persists status. Shared by nested alias routes.
 * @param cameraId - Camera id
 * @returns Test payload without credentials
 */
export async function runCameraTest(cameraId: string): Promise<{
  cameraId: string;
  connected: boolean;
  resolution: string | null;
  fps: number | null;
  latencyMs: number | null;
  error: string | null;
  sourceType: "LIVE" | "DEMO";
  status: string;
}> {
  const camera = await camerasRepo.getCameraById(cameraId);
  const probe = await probeConnection(camera.rtspUrl, camera.sourceType);
  const updated = await camerasRepo.markCameraProbeResult(
    cameraId,
    probe.connected,
    probe.error?.toLowerCase().includes("auth") ? "ERROR" : "OFFLINE"
  );

  return {
    cameraId,
    connected: probe.connected,
    resolution: probe.resolution,
    fps: probe.fps,
    latencyMs: probe.latencyMs,
    error: probe.error,
    sourceType: probe.sourceType,
    status: updated.status,
  };
}
