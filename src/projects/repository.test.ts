import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma.js", () => {
  return {
    prisma: {
      project: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      projectUser: {
        upsert: vi.fn(),
        findMany: vi.fn(),
      },
    },
  };
});

import { prisma } from "@/lib/prisma.js";
import * as projectsRepo from "@/projects/repository.js";

describe("projects repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createProject persists via prisma", async () => {
    const created = {
      id: "p1",
      orgId: "org1",
      name: "Demo",
      siteAddress: "Addr",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-06-01"),
      floorPlanUrl: null,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    vi.mocked(prisma.project.create).mockResolvedValue(created);

    const result = await projectsRepo.createProject({
      orgId: "org1",
      name: "Demo",
      siteAddress: "Addr",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-06-01"),
    });

    expect(result.id).toBe("p1");
    expect(prisma.project.create).toHaveBeenCalledOnce();
  });

  it("softDeleteProject sets deletedAt", async () => {
    const existing = {
      id: "p1",
      orgId: "org1",
      name: "Demo",
      siteAddress: "Addr",
      startDate: new Date(),
      endDate: new Date(),
      floorPlanUrl: null,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      tasks: [],
      zones: [],
      cameras: [],
      users: [],
    };
    vi.mocked(prisma.project.findFirst).mockResolvedValue(existing);
    vi.mocked(prisma.project.update).mockResolvedValue({
      ...existing,
      deletedAt: new Date(),
    });

    const result = await projectsRepo.softDeleteProject("p1");
    expect(result.deletedAt).not.toBeNull();
    expect(prisma.project.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "p1" },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      })
    );
  });
});
