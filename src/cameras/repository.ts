import type { Camera } from "@prisma/client";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { getProjectById } from "@/projects/repository.js";
import { getZone } from "@/zones/repository.js";

export interface CreateCameraInput {
  projectId: string;
  zoneId: string;
  rtspUrl: string;
  label: string;
  isActive?: boolean | undefined;
}

/**
 * Registers a camera on a project zone.
 * @param input - Camera fields
 * @returns Created camera
 */
export async function createCamera(input: CreateCameraInput): Promise<Camera> {
  await getProjectById(input.projectId);
  await getZone(input.projectId, input.zoneId);
  return prisma.camera.create({
    data: {
      projectId: input.projectId,
      zoneId: input.zoneId,
      rtspUrl: input.rtspUrl,
      label: input.label,
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
}

/**
 * Lists cameras for a project.
 * @param projectId - Project id
 * @returns Cameras
 */
export async function listCameras(projectId: string): Promise<Camera[]> {
  await getProjectById(projectId);
  return prisma.camera.findMany({
    where: { projectId },
    orderBy: { label: "asc" },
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
  const camera = await prisma.camera.findFirst({
    where: { id: cameraId, projectId },
  });
  if (!camera) {
    throw new AppError("camera_not_found", "Camera not found", 404, {
      projectId,
      cameraId,
    });
  }
  await prisma.camera.delete({ where: { id: cameraId } });
}
