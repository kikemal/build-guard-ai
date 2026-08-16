import type {
  Camera,
  CameraSourceType,
  CameraStatus,
  Zone,
} from "@prisma/client";

import { buildPlayUrls } from "@/cameras/stream-service.js";

export interface CameraPublicDto {
  id: string;
  projectId: string;
  zoneId: string;
  name: string;
  label: string;
  location: string | null;
  floor: number | null;
  zoneName: string | null;
  streamPath: string | null;
  status: CameraStatus;
  enabled: boolean;
  isActive: boolean;
  sourceType: CameraSourceType;
  lastSeenAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  webrtcUrl: string | null;
  whepUrl: string | null;
  hlsUrl: string | null;
  previewHint: "demo" | "live" | "offline";
}

type CameraWithZone = Camera & { zone?: Pick<Zone, "name" | "floor"> | null };

/**
 * Maps a Camera row to a browser-safe DTO (no RTSP URL or credentials).
 * @param camera - Prisma camera (optionally with zone)
 * @returns Public camera DTO
 */
export function toCameraPublicDto(camera: CameraWithZone): CameraPublicDto {
  const play = buildPlayUrls(camera.streamPath);
  const zoneFloor = camera.zone?.floor ?? null;
  const floor = camera.floor ?? zoneFloor;
  const isDemo = camera.sourceType === "DEMO";

  let previewHint: CameraPublicDto["previewHint"] = "live";
  if (isDemo) previewHint = "demo";
  if (camera.status === "OFFLINE" || camera.status === "ERROR") {
    previewHint = "offline";
  }

  return {
    id: camera.id,
    projectId: camera.projectId,
    zoneId: camera.zoneId,
    name: camera.label,
    label: camera.label,
    location: camera.location,
    floor,
    zoneName: camera.zone?.name ?? null,
    streamPath: play.streamPath,
    status: camera.status,
    enabled: camera.isActive,
    isActive: camera.isActive,
    sourceType: camera.sourceType,
    lastSeenAt: camera.lastSeenAt ? camera.lastSeenAt.toISOString() : null,
    createdAt: camera.createdAt ? camera.createdAt.toISOString() : null,
    updatedAt: camera.updatedAt ? camera.updatedAt.toISOString() : null,
    webrtcUrl: play.webrtcUrl,
    whepUrl: play.whepUrl,
    hlsUrl: play.hlsUrl,
    previewHint,
  };
}

/**
 * Strips RTSP from a raw camera-like object (e.g. project include).
 * @param camera - Camera row
 * @returns Public DTO
 */
export function sanitizeCameraForClient(camera: CameraWithZone): CameraPublicDto {
  return toCameraPublicDto(camera);
}
