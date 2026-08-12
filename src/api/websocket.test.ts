import { afterEach, describe, expect, it, vi } from "vitest";

const toMock = vi.fn();
const emitMock = vi.fn();

vi.mock("socket.io", () => ({
  Server: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
    to: toMock.mockReturnValue({ emit: emitMock }),
  })),
}));

vi.mock("node-cron", () => ({
  default: {
    schedule: vi.fn(),
  },
}));

vi.mock("@/lib/prisma.js", () => ({
  prisma: {
    project: { findMany: vi.fn().mockResolvedValue([]) },
    violation: { count: vi.fn(), update: vi.fn() },
    camera: { count: vi.fn() },
    hotZone: { count: vi.fn() },
  },
}));

describe("websocket emitToProject", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("emits to the project room after init", async () => {
    const { initWebSocket, emitToProject } = await import("@/api/websocket.js");
    initWebSocket({
      server: {},
      log: { info: vi.fn() },
    } as never);

    emitToProject("proj_1", "violation:new", { ok: true });
    expect(toMock).toHaveBeenCalledWith("project:proj_1");
    expect(emitMock).toHaveBeenCalledWith("violation:new", { ok: true });
  });
});
