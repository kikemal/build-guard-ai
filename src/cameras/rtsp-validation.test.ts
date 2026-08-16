import { describe, expect, it } from "vitest";

import {
  isDemoSourceUrl,
  redactRtspUrl,
  validateCameraSourceUrl,
} from "@/cameras/rtsp-validation.js";
import { AppError } from "@/lib/errors.js";
import { buildPlayUrls } from "@/cameras/stream-service.js";

describe("rtsp-validation", () => {
  it("accepts rtsp and demo URLs", () => {
    expect(() =>
      validateCameraSourceUrl("rtsp://192.168.1.10:554/stream1")
    ).not.toThrow();
    expect(() =>
      validateCameraSourceUrl("demo://fixtures/demo/violation-drywall.jpg")
    ).not.toThrow();
    expect(isDemoSourceUrl("demo://fixtures/demo/x.jpg")).toBe(true);
    expect(isDemoSourceUrl("rtsp://cam.local/x")).toBe(false);
  });

  it("rejects invalid schemes", () => {
    expect(() => validateCameraSourceUrl("http://example.com/video")).toThrow(
      AppError
    );
  });

  it("redacts credentials from RTSP URLs", () => {
    const redacted = redactRtspUrl("rtsp://admin:secret@192.168.1.5:554/h264");
    expect(redacted).not.toContain("secret");
    expect(redacted).toContain("***");
  });
});

describe("stream-service", () => {
  it("builds MediaMTX play URLs without RTSP", () => {
    process.env.MEDIAMTX_HOST = "localhost";
    process.env.MEDIAMTX_WEBRTC_PORT = "8889";
    process.env.MEDIAMTX_HLS_PORT = "8888";
    process.env.NEXT_PUBLIC_API_URL = "http://localhost:3000";
    process.env.CAMERA_MODE = "LIVE";
    delete process.env.NEXT_PUBLIC_MEDIAMTX_HOST;
    delete process.env.STREAM_PREFER_LOCAL_HLS;
    delete process.env.STREAM_HLS_BASE_URL;
    const urls = buildPlayUrls("cam-b3");
    expect(urls.webrtcUrl).toBe("http://localhost:8889/cam-b3/");
    expect(urls.whepUrl).toBe("http://localhost:8889/cam-b3/whep");
    expect(urls.hlsUrl).toBe("http://localhost:8888/cam-b3/index.m3u8");
    expect(urls.webrtcUrl).not.toMatch(/rtsp/i);
  });

  it("uses local HLS in DEMO mode", () => {
    process.env.CAMERA_MODE = "DEMO";
    process.env.NEXT_PUBLIC_API_URL = "http://localhost:3000";
    delete process.env.STREAM_PREFER_LOCAL_HLS;
    const urls = buildPlayUrls("cam-b3");
    expect(urls.hlsUrl).toBe("http://localhost:3000/streams/cam-b3/index.m3u8");
    expect(urls.whepUrl).toBe("http://localhost:8889/cam-b3/whep");
  });

  it("returns nulls when stream path missing", () => {
    const urls = buildPlayUrls(null);
    expect(urls.webrtcUrl).toBeNull();
    expect(urls.hlsUrl).toBeNull();
  });
});
