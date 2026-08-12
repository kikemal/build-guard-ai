import { describe, expect, it } from "vitest";
import type { Violation } from "@prisma/client";

import { buildViolationSmsBody } from "@/alerts/sms.js";
import { buildViolationPushPayload } from "@/alerts/push.js";
import { buildPdfBuffer } from "@/alerts/swo-generator.js";

const sampleViolation = {
  id: "vio_1",
  projectId: "proj_1",
  frameId: "frame_1",
  taskId: null,
  description: "PLUMBING work detected in zone",
  notes: null,
  severity: "CRITICAL",
  status: "OPEN",
  swoPath: null,
  detectedAt: new Date("2026-08-11T12:00:00.000Z"),
  resolvedAt: null,
} as Violation;

describe("alert message builders", () => {
  it("formats SMS content", () => {
    const body = buildViolationSmsBody(
      sampleViolation,
      "Addis Tower",
      "GF East",
      "https://example.com/frame.jpg"
    );
    expect(body).toContain("VIOLATION at Addis Tower Zone GF East");
    expect(body).toContain("CRITICAL");
    expect(body).toContain("https://example.com/frame.jpg");
  });

  it("formats push payload", () => {
    const payload = buildViolationPushPayload(sampleViolation);
    expect(payload.title).toBe("Sequence Violation Detected");
    expect(payload.data.violationId).toBe("vio_1");
    expect(payload.data.severity).toBe("CRITICAL");
  });
});

describe("swo-generator", () => {
  it("builds a PDF buffer with SWO sections", async () => {
    const sharp = (await import("sharp")).default;
    const jpeg = await sharp({
      create: {
        width: 64,
        height: 64,
        channels: 3,
        background: { r: 200, g: 40, b: 40 },
      },
    })
      .jpeg()
      .toBuffer();

    const pdf = await buildPdfBuffer({
      swoNumber: "SWO-TEST0001",
      projectName: "Addis Tower — Block C",
      detectedAt: new Date("2026-08-11T12:00:00.000Z"),
      description: "PLUMBING work detected out of sequence",
      severity: "CRITICAL",
      zoneName: "Ground Floor East",
      approvedTasks: ["T006: Electrical Conduit — GF (ELECTRICAL)"],
      annotatedFrameBuffer: jpeg,
    });

    expect(pdf.length).toBeGreaterThan(100);
    expect(pdf.subarray(0, 4).toString("utf8")).toBe("%PDF");
  });
});
