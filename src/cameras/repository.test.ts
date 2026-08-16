import { describe, expect, it, vi, beforeEach } from "vitest";

import { toCameraPublicDto } from "@/cameras/camera-dto.js";

vi.mock("@/lib/prisma.js", () => ({
  prisma: {
    camera: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@/projects/repository.js", () => ({
  getProjectById: vi.fn(async () => ({ id: "proj1" })),
}));

vi.mock("@/zones/repository.js", () => ({
  getZone: vi.fn(async () => ({ id: "zone1", floor: 4, name: "B3" })),
}));

import { prisma } from "@/lib/prisma.js";
import * as camerasRepo from "@/cameras/repository.js";

const baseCamera = {
  id: "cam1",
  projectId: "proj1",
  zoneId: "zone1",
  rtspUrl: "rtsp://admin:password@192.168.1.50:554/stream",
  label: "Camera 01",
  location: "Floor 4",
  floor: 4,
  streamPath: "cam-b3",
  status: "ONLINE" as const,
  isActive: true,
  sourceType: "DEMO" as const,
  lastSeenAt: new Date("2026-08-12T12:00:00Z"),
  createdAt: new Date("2026-08-12T10:00:00Z"),
  updatedAt: new Date("2026-08-12T12:00:00Z"),
  zone: { id: "zone1", name: "B3", floor: 4 },
};

describe("camera DTO sanitization", () => {
  it("never exposes RTSP credentials to the client", () => {
    const dto = toCameraPublicDto(baseCamera);
    expect(dto).not.toHaveProperty("rtspUrl");
    expect(JSON.stringify(dto)).not.toContain("password");
    expect(JSON.stringify(dto)).not.toContain("192.168.1.50");
    expect(dto.name).toBe("Camera 01");
    expect(dto.sourceType).toBe("DEMO");
    expect(dto.zoneName).toBe("B3");
    expect(dto.previewHint).toBe("demo");
  });
});

describe("camera repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects duplicate camera names within a project", async () => {
    vi.mocked(prisma.camera.findFirst).mockResolvedValueOnce(baseCamera as never);
    await expect(
      camerasRepo.createCamera({
        projectId: "proj1",
        zoneId: "zone1",
        label: "Camera 01",
        rtspUrl: "demo://fixtures/demo/violation-drywall.jpg",
        sourceType: "DEMO",
      })
    ).rejects.toMatchObject({ code: "duplicate_camera_name" });
  });

  it("creates DEMO cameras without requiring live RTSP", async () => {
    vi.mocked(prisma.camera.findFirst).mockResolvedValueOnce(null);
    vi.mocked(prisma.camera.create).mockResolvedValueOnce(baseCamera as never);

    const created = await camerasRepo.createCamera({
      projectId: "proj1",
      zoneId: "zone1",
      label: "Camera 03",
      rtspUrl: "demo://fixtures/demo/violation-drywall.jpg",
      sourceType: "DEMO",
    });

    expect(prisma.camera.create).toHaveBeenCalled();
    expect(created.sourceType).toBe("DEMO");
  });

  it("loads camera by id with zone relation", async () => {
    vi.mocked(prisma.camera.findUnique).mockResolvedValueOnce(baseCamera as never);
    const camera = await camerasRepo.getCameraById("cam1");
    expect(camera.zone?.name).toBe("B3");
    expect(camera.rtspUrl).toContain("rtsp://");
  });
});
