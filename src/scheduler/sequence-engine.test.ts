import { describe, expect, it } from "vitest";

import { evaluateSequence, tradeForClass } from "@/scheduler/sequence-engine.js";
import { DemoVisionAdapter } from "@/vision/vision-detection-service.js";

describe("sequence engine", () => {
  it("maps drywall class to DRYWALL trade", () => {
    expect(tradeForClass("drywall")).toBe("DRYWALL");
    expect(tradeForClass("electrical")).toBe("ELECTRICAL");
  });

  it("creates OUT_OF_SEQUENCE when drywall detected and electrical expected", () => {
    const result = evaluateSequence({
      zoneName: "B3",
      allowedWork: ["ELECTRICAL"],
      blockedWork: ["DRYWALL", "PAINTING"],
      currentTaskName: "Electrical Inspection",
      detections: [{ class_name: "drywall", confidence: 0.91 }],
    });
    expect(result.decision).toBe("VIOLATION");
    expect(result.violationType).toBe("BLOCKED_TASK");
    expect(result.detected).toContain("DRYWALL");
    expect(result.expected).toContain("ELECTRICAL");
    expect(result.reason.toLowerCase()).toContain("potential sequence violation");
  });

  it("returns VALID when electrical matches allowed work", () => {
    const result = evaluateSequence({
      zoneName: "B3",
      allowedWork: ["ELECTRICAL"],
      blockedWork: ["DRYWALL"],
      currentTaskName: "Electrical Inspection",
      detections: [{ class_name: "electrical", confidence: 0.94 }],
    });
    expect(result.decision).toBe("VALID");
  });

  it("integrates DEMO camera detection into sequence violation for Hot Zone B3", async () => {
    const adapter = new DemoVisionAdapter();
    const vision = await adapter.detect(
      Buffer.from("frame"),
      "demo://fixtures/demo/violation-drywall.jpg"
    );
    const result = evaluateSequence({
      zoneName: "B3",
      allowedWork: ["ELECTRICAL"],
      blockedWork: ["DRYWALL"],
      currentTaskName: "Electrical Inspection",
      detections: vision.detections,
    });
    expect(vision.source).toBe("demo_adapter");
    expect(result.decision).toBe("VIOLATION");
    expect(result.detected).toContain("DRYWALL");
  });
});

describe("demo vision adapter", () => {
  it("returns deterministic drywall detection for violation assets", async () => {
    const adapter = new DemoVisionAdapter();
    const first = await adapter.detect(Buffer.from("x"), "violation-drywall");
    const second = await adapter.detect(Buffer.from("y"), "violation-drywall");
    expect(first.source).toBe("demo_adapter");
    expect(first.detections[0]?.class_name).toBe("drywall");
    expect(second.detections[0]?.confidence).toBe(first.detections[0]?.confidence);
  });
});
