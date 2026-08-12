import type { HotZone, Zone } from "@prisma/client";
import { startOfDay } from "date-fns";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";
import { getProjectById } from "@/projects/repository.js";

export interface CreateZoneInput {
  projectId: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floor?: number | undefined;
}

export interface UpdateZoneInput {
  name?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  floor?: number | undefined;
}

/**
 * Creates a floor-plan zone.
 * @param input - Zone geometry and metadata
 * @returns Created zone
 */
export async function createZone(input: CreateZoneInput): Promise<Zone> {
  await getProjectById(input.projectId);
  return prisma.zone.create({
    data: {
      projectId: input.projectId,
      name: input.name,
      x: input.x,
      y: input.y,
      width: input.width,
      height: input.height,
      ...(input.floor !== undefined ? { floor: input.floor } : {}),
    },
  });
}

/**
 * Lists zones for a project.
 * @param projectId - Project id
 * @returns Zones
 */
export async function listZones(projectId: string): Promise<Zone[]> {
  await getProjectById(projectId);
  return prisma.zone.findMany({
    where: { projectId },
    orderBy: [{ floor: "asc" }, { name: "asc" }],
  });
}

/**
 * Gets a zone belonging to a project.
 * @param projectId - Project id
 * @param zoneId - Zone id
 * @returns Zone
 */
export async function getZone(
  projectId: string,
  zoneId: string
): Promise<Zone> {
  const zone = await prisma.zone.findFirst({
    where: { id: zoneId, projectId },
  });
  if (!zone) {
    throw new AppError("zone_not_found", "Zone not found", 404, {
      projectId,
      zoneId,
    });
  }
  return zone;
}

/**
 * Updates a zone.
 * @param projectId - Project id
 * @param zoneId - Zone id
 * @param input - Partial fields
 * @returns Updated zone
 */
export async function updateZone(
  projectId: string,
  zoneId: string,
  input: UpdateZoneInput
): Promise<Zone> {
  await getZone(projectId, zoneId);
  return prisma.zone.update({
    where: { id: zoneId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.x !== undefined ? { x: input.x } : {}),
      ...(input.y !== undefined ? { y: input.y } : {}),
      ...(input.width !== undefined ? { width: input.width } : {}),
      ...(input.height !== undefined ? { height: input.height } : {}),
      ...(input.floor !== undefined ? { floor: input.floor } : {}),
    },
  });
}

/**
 * Deletes a zone.
 * @param projectId - Project id
 * @param zoneId - Zone id
 */
export async function deleteZone(
  projectId: string,
  zoneId: string
): Promise<void> {
  await getZone(projectId, zoneId);
  await prisma.zone.delete({ where: { id: zoneId } });
}

/**
 * Lists hot zones for a project on a date.
 * @param projectId - Project id
 * @param date - Target date
 * @returns HotZone rows with zone relation
 */
export async function listHotZones(
  projectId: string,
  date: Date
): Promise<Array<HotZone & { zone: Zone }>> {
  await getProjectById(projectId);
  const day = startOfDay(date);
  return prisma.hotZone.findMany({
    where: {
      date: day,
      zone: { projectId },
    },
    include: { zone: true },
    orderBy: { zoneId: "asc" },
  });
}
