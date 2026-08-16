import { describe, expect, it, vi } from "vitest";

vi.mock("node:fs/promises", () => ({
  readFile: vi.fn(async () => {
    // Minimal JPEG with SOF0 640x480
    const buf = Buffer.alloc(32, 0);
    buf[0] = 0xff;
    buf[1] = 0xd8;
    buf[2] = 0xff;
    buf[3] = 0xc0;
    buf[5] = 0x00;
    buf[6] = 0xf0; // height 240
    buf[7] = 0x01;
    buf[8] = 0x40; // width 320
    return buf;
  }),
  access: vi.fn(async () => undefined),
}));

vi.mock("@ffmpeg-installer/ffmpeg", () => ({
  default: { path: "/usr/bin/ffmpeg" },
}));

vi.mock("fluent-ffmpeg", () => {
  const factory = () => {
    throw new Error("ffmpeg should not run for DEMO probes");
  };
  factory.setFfmpegPath = vi.fn();
  return { default: factory };
});

import { probeConnection } from "@/camera/frame-extractor.js";

describe("connection test", () => {
  it("returns connected DEMO probe without credentials", async () => {
    const result = await probeConnection(
      "demo://fixtures/demo/violation-drywall.jpg",
      "DEMO"
    );
    expect(result.connected).toBe(true);
    expect(result.sourceType).toBe("DEMO");
    expect(result.error).toBeNull();
    expect(JSON.stringify(result)).not.toMatch(/password|rtsp:\/\//i);
  });
});
