import { readFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import { constants } from "node:fs";

import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import ffmpeg from "fluent-ffmpeg";

import {
  isDemoSourceUrl,
  redactRtspUrl,
} from "@/cameras/rtsp-validation.js";
import { AppError } from "@/lib/errors.js";

ffmpeg.setFfmpegPath(ffmpegPath.path);

export interface ConnectionTestResult {
  connected: boolean;
  resolution: string | null;
  fps: number | null;
  latencyMs: number | null;
  error: string | null;
  sourceType: "LIVE" | "DEMO";
}

/**
 * Resolves a demo:// or fixture:// URL to a local filesystem path.
 * @param url - Demo source URL
 * @returns Absolute file path
 */
export function resolveDemoSourcePath(url: string): string {
  const trimmed = url.trim();
  const withoutScheme = trimmed.replace(/^(demo|fixture|file):\/\//i, "");
  if (withoutScheme.startsWith("/") || /^[A-Za-z]:[\\/]/.test(withoutScheme)) {
    return withoutScheme;
  }
  return resolve(process.cwd(), withoutScheme);
}

/**
 * Default demo fixture used when DEMO cameras lack a readable file source.
 * @returns Absolute path to demo JPEG
 */
export function defaultDemoFixturePath(): string {
  return resolve(process.cwd(), "fixtures/demo/violation-drywall.jpg");
}

/**
 * Loads JPEG bytes for a DEMO camera source.
 * @param rtspUrl - Demo or RTSP URL (demo only)
 * @returns JPEG buffer
 */
export async function loadDemoFrame(rtspUrl: string): Promise<Buffer> {
  const candidates = [
    isDemoSourceUrl(rtspUrl) ? resolveDemoSourcePath(rtspUrl) : null,
    defaultDemoFixturePath(),
    resolve(process.cwd(), "fixtures/demo/electrical-early.jpg"),
    resolve(process.cwd(), "src/dashboard/public/demo/electrical-early.jpg"),
  ].filter((p): p is string => !!p);

  for (const path of candidates) {
    try {
      await access(path, constants.R_OK);
      return await readFile(path);
    } catch {
      // try next
    }
  }

  throw new AppError(
    "demo_frame_missing",
    "Demo camera fixture image is not available",
    502
  );
}

/**
 * Extracts a single JPEG frame from an RTSP stream or DEMO fixture.
 * @param rtspUrl - Camera RTSP / demo URL
 * @param sourceType - Optional source type hint
 * @returns JPEG buffer
 */
export async function extractFrame(
  rtspUrl: string,
  sourceType?: "LIVE" | "DEMO"
): Promise<Buffer> {
  if (sourceType === "DEMO" || isDemoSourceUrl(rtspUrl)) {
    return loadDemoFrame(rtspUrl);
  }

  return new Promise((resolveBuffer, reject) => {
    const chunks: Buffer[] = [];
    const command = ffmpeg(rtspUrl)
      .inputOptions(["-rtsp_transport", "tcp", "-stimeout", "5000000"])
      .outputOptions(["-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg"])
      .on("error", (err: Error) => {
        reject(
          new AppError(
            "frame_extract_failed",
            "Failed to extract camera frame",
            502,
            {
              cause: err.message,
              rtspUrl: redactRtspUrl(rtspUrl),
            }
          )
        );
      });

    const stream = command.pipe();
    stream.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    stream.on("end", () => {
      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) {
        reject(
          new AppError(
            "frame_extract_empty",
            "Camera returned an empty frame",
            502,
            { rtspUrl: redactRtspUrl(rtspUrl) }
          )
        );
        return;
      }
      resolveBuffer(buffer);
    });
    stream.on("error", (err: Error) => {
      reject(
        new AppError(
          "frame_extract_failed",
          "Failed to read frame stream",
          502,
          {
            cause: err.message,
            rtspUrl: redactRtspUrl(rtspUrl),
          }
        )
      );
    });
  });
}

/**
 * Tests whether a camera source is reachable and reports probe metrics.
 * Never includes credentials in the result.
 * @param rtspUrl - Camera RTSP / demo URL
 * @param sourceType - Optional source type hint
 * @returns Connection test result
 */
export async function probeConnection(
  rtspUrl: string,
  sourceType?: "LIVE" | "DEMO"
): Promise<ConnectionTestResult> {
  const started = Date.now();
  const isDemo = sourceType === "DEMO" || isDemoSourceUrl(rtspUrl);

  if (isDemo) {
    try {
      const buffer = await loadDemoFrame(rtspUrl);
      const latencyMs = Date.now() - started;
      return {
        connected: true,
        resolution: estimateJpegResolution(buffer),
        fps: Number(process.env.AI_FRAME_SAMPLE_FPS ?? 1),
        latencyMs,
        error: null,
        sourceType: "DEMO",
      };
    } catch (err) {
      return {
        connected: false,
        resolution: null,
        fps: null,
        latencyMs: Date.now() - started,
        error:
          err instanceof Error ? err.message : "Demo source unavailable",
        sourceType: "DEMO",
      };
    }
  }

  return new Promise((resolveResult) => {
    let settled = false;
    let resolution: string | null = null;
    let fps: number | null = null;

    const finish = (result: ConnectionTestResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveResult(result);
    };

    const timer = setTimeout(() => {
      finish({
        connected: false,
        resolution: null,
        fps: null,
        latencyMs: Date.now() - started,
        error: "Connection timed out",
        sourceType: "LIVE",
      });
    }, 5000);

    const command = ffmpeg(rtspUrl)
      .inputOptions(["-rtsp_transport", "tcp", "-stimeout", "5000000"])
      .outputOptions(["-frames:v", "1", "-f", "null"])
      .on("stderr", (line: string) => {
        const resMatch = line.match(/(\d{2,5})x(\d{2,5})/);
        if (resMatch) {
          resolution = `${resMatch[1]}x${resMatch[2]}`;
        }
        const fpsMatch = line.match(/([\d.]+)\s*fps/i);
        if (fpsMatch) {
          fps = Number(fpsMatch[1]);
        }
      })
      .on("end", () => {
        finish({
          connected: true,
          resolution,
          fps,
          latencyMs: Date.now() - started,
          error: null,
          sourceType: "LIVE",
        });
      })
      .on("error", (err: Error) => {
        const message = sanitizeProbeError(err.message);
        finish({
          connected: false,
          resolution,
          fps,
          latencyMs: Date.now() - started,
          error: message,
          sourceType: "LIVE",
        });
      });

    command.save("pipe:1");
  });
}

/**
 * Tests whether an RTSP URL is reachable within 5 seconds.
 * @param rtspUrl - Camera RTSP URL
 * @returns true if a frame can be probed
 */
export async function testConnection(rtspUrl: string): Promise<boolean> {
  const result = await probeConnection(rtspUrl);
  return result.connected;
}

function sanitizeProbeError(message: string): string {
  return message
    .replace(/rtsp:\/\/[^\s'"]+/gi, "rtsp://***")
    .replace(/:\/\/[^:]+:[^@]+@/g, "://***:***@")
    .slice(0, 240);
}

function estimateJpegResolution(buffer: Buffer): string | null {
  // SOF0 marker scan for baseline JPEG
  for (let i = 0; i < buffer.length - 9; i++) {
    if (buffer[i] === 0xff && buffer[i + 1] === 0xc0) {
      const height = (buffer[i + 5]! << 8) | buffer[i + 6]!;
      const width = (buffer[i + 7]! << 8) | buffer[i + 8]!;
      if (width > 0 && height > 0) {
        return `${width}x${height}`;
      }
    }
  }
  return null;
}
