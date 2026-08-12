import { describe, expect, it } from "vitest";

import {
  isCameraOffline,
  recordCameraFailure,
  recordCameraSuccess,
  resetCameraHealth,
} from "@/camera/camera-health.js";

describe("camera-health", () => {
  it("marks offline after three failures and recovers on success", () => {
    resetCameraHealth();
    expect(recordCameraFailure("cam1")).toBe(false);
    expect(recordCameraFailure("cam1")).toBe(false);
    expect(recordCameraFailure("cam1")).toBe(true);
    expect(isCameraOffline("cam1")).toBe(true);
    recordCameraSuccess("cam1");
    expect(isCameraOffline("cam1")).toBe(false);
  });
});
