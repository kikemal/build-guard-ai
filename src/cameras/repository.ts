import type {
  Camera,
  CameraSourceType,
  CameraStatus,
  Prisma,
} from "@prisma/client";

import { toCameraPublicDto, type CameraPublicDto } from "@/cameras/camera-dto.js";
import {
  isDemoSourceUrl,
  validateCameraSourceUrl,
} from "@/cameras/rtsp-validation.js";
import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { getProjectById } from "@/projects/repository.js";
import { getZone } from "@/zones/repository.js";

export interface CreateCameraInput {
  projectId: string;
  zoneId: string;
  rtspUrl: string;
  label: string;
  location?: string | null;
  floor?: number | null;
  streamPath?: string | null;
  isActive?: boolean | undefined;
  sourceType?: CameraSourceType | undefined;
}

export interface UpdateCameraInput {
  zoneId?: string;
  rtspUrl?: string;
  label?: string;
  location?: string | null;
  floor?: number | null;
  streamPath?: string | null;
  isActive?: boolean;
  sourceType?: CameraSourceType;
  status?: CameraStatus;
  lastSeenAt?: Date | null;
}

export type CameraWithZone = Prisma.CameraGetPayload<{
  include: { zone: { select: { id: true; name: true; floor: true } } };
}>;

const zoneInclude = {
  zone: { select: { id: true, name: true, floor: true } },
} as const;

/**
 * Registers a camera on a project zone.
 * @param input - Camera fields
 * @returns Created camera with zone
 */
export async function createCamera(
  input: CreateCameraInput
): Promise<CameraWithZone> {
  await getProjectById(input.projectId);
  const zone = await getZone(input.projectId, input.zoneId);
  validateCameraSourceUrl(input.rtspUrl);

  const duplicate = await prisma.camera.findFirst({
    where: { projectId: input.projectId, label: input.label },
  });
  if (duplicate) {
    throw new AppError(
      "duplicate_camera_name",
      "A camera with this name already exists on the project",
      409,
      { label: input.label }
    );
  }

  const sourceType =
    input.sourceType ??
    (isDemoSourceUrl(input.rtspUrl) ? "DEMO" : "LIVE");

  const streamPath =
    input.streamPath?.trim() ||
    slugifyStreamPath(input.label);

  return prisma.camera.create({
    data: {
      projectId: input.projectId,
      zoneId: input.zoneId,
      rtspUrl: input.rtspUrl.trim(),
      label: input.label.trim(),
      location: input.location ?? null,
      floor: input.floor ?? zone.floor,
      streamPath,
      sourceType,
      status: sourceType === "DEMO" ? "ONLINE" : "UNKNOWN",
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: zoneInclude,
  });
}

/**
 * Lists cameras for a project (with zone).
 * @param projectId - Project id
 * @returns Cameras
 */
export async function listCameras(projectId: string): Promise<CameraWithZone[]> {
  await getProjectById(projectId);
  return prisma.camera.findMany({
    where: { projectId },
    include: zoneInclude,
    orderBy: { label: "asc" },
  });
}

/**
 * Lists public camera DTOs for a project.
 * @param projectId - Project id
 * @returns Browser-safe camera list
 */
export async function listCameraDtos(
  projectId: string
): Promise<CameraPublicDto[]> {
  const cameras = await listCameras(projectId);
  return cameras.map(toCameraPublicDto);
}

/**
 * Gets a camera by id (any project).
 * @param cameraId - Camera id
 * @returns Camera with zone
 */
export async function getCameraById(cameraId: string): Promise<CameraWithZone> {
  const camera = await prisma.camera.findUnique({
    where: { id: cameraId },
    include: zoneInclude,
  });
  if (!camera) {
    throw new AppError("camera_not_found", "Camera not found", 404, {
      cameraId,
    });
  }
  return camera;
}

/**
 * Gets a camera belonging to a project.
 * @param projectId - Project id
 * @param cameraId - Camera id
 * @returns Camera with zone
 */
export async function getProjectCamera(
  projectId: string,
  cameraId: string
): Promise<CameraWithZone> {
  const camera = await prisma.camera.findFirst({
    where: { id: cameraId, projectId },
    include: zoneInclude,
  });
  if (!camera) {
    throw new AppError("camera_not_found", "Camera not found", 404, {
      projectId,
      cameraId,
    });
  }
  return camera;
}

/**
 * Updates a camera.
 * @param cameraId - Camera id
 * @param input - Patch fields
 * @returns Updated camera
 */
export async function updateCamera(
  cameraId: string,
  input: UpdateCameraInput
): Promise<CameraWithZone> {
  const existing = await getCameraById(cameraId);

  if (input.rtspUrl !== undefined) {
    validateCameraSourceUrl(input.rtspUrl);
  }

  if (input.label !== undefined && input.label !== existing.label) {
    const duplicate = await prisma.camera.findFirst({
      where: {
        projectId: existing.projectId,
        label: input.label,
        NOT: { id: cameraId },
      },
    });
    if (duplicate) {
      throw new AppError(
        "duplicate_camera_name",
        "A camera with this name already exists on the project",
        409,
        { label: input.label }
      );
    }
  }

  if (input.zoneId !== undefined) {
    await getZone(existing.projectId, input.zoneId);
  }

  const sourceType =
    input.sourceType ??
    (input.rtspUrl !== undefined && isDemoSourceUrl(input.rtspUrl)
      ? "DEMO"
      : undefined);

  return prisma.camera.update({
    where: { id: cameraId },
    data: {
      ...(input.zoneId !== undefined ? { zoneId: input.zoneId } : {}),
      ...(input.rtspUrl !== undefined ? { rtspUrl: input.rtspUrl.trim() } : {}),
      ...(input.label !== undefined ? { label: input.label.trim() } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.floor !== undefined ? { floor: input.floor } : {}),
      ...(input.streamPath !== undefined
        ? { streamPath: input.streamPath }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(sourceType !== undefined ? { sourceType } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.lastSeenAt !== undefined
        ? { lastSeenAt: input.lastSeenAt }
        : {}),
    },
    include: zoneInclude,
  });
}

/**
 * Deletes a camera belonging to a project.
 * @param projectId - Project id
 * @param cameraId - Camera id
 */
export async function deleteCamera(
  projectId: string,
  cameraId: string
): Promise<void> {
  await getProjectCamera(projectId, cameraId);
  await prisma.camera.delete({ where: { id: cameraId } });
}

/**
 * Deletes a camera by id.
 * @param cameraId - Camera id
 */
export async function deleteCameraById(cameraId: string): Promise<void> {
  await getCameraById(cameraId);
  await prisma.camera.delete({ where: { id: cameraId } });
}

/**
 * Persists online/offline status after a connection probe.
 * @param cameraId - Camera id
 * @param connected - Whether probe succeeded
 * @param errorStatus - Optional error status when failed
 * @returns Updated camera
 */
export async function markCameraProbeResult(
  cameraId: string,
  connected: boolean,
  errorStatus: CameraStatus = "OFFLINE"
): Promise<CameraWithZone> {
  const patch: UpdateCameraInput = {
    status: connected ? "ONLINE" : errorStatus,
  };
  if (connected) {
    patch.lastSeenAt = new Date();
  }
  return updateCamera(cameraId, patch);
}

/**
 * Returns raw Camera for internal pipelines (includes rtspUrl).
 * @param cameraId - Camera id
 * @returns Camera
 */
export async function getCameraRaw(cameraId: string): Promise<Camera> {
  const camera = await prisma.camera.findUnique({ where: { id: cameraId } });
  if (!camera) {
    throw new AppError("camera_not_found", "Camera not found", 404, {
      cameraId,
    });
  }
  return camera;
}

function slugifyStreamPath(label: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return base || `cam-${Date.now().toString(36)}`;
}
