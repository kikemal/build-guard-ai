import { AppError } from "@/lib/errors.js";

const DEMO_PREFIXES = ["demo://", "file://", "fixture://"] as const;

/**
 * Returns true when the URL is a demo/fixture source (not a live RTSP camera).
 * @param url - Camera source URL
 * @returns Whether the source is demo-mode
 */
export function isDemoSourceUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return DEMO_PREFIXES.some((p) => lower.startsWith(p));
}

/**
 * Validates an RTSP or demo source URL without echoing credentials.
 * @param url - Candidate URL
 * @throws AppError when invalid
 */
export function validateCameraSourceUrl(url: string): void {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new AppError("invalid_rtsp_url", "Camera source URL is required", 400);
  }

  if (isDemoSourceUrl(trimmed)) {
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(
      "invalid_rtsp_url",
      "Camera source must be a valid RTSP URL",
      400
    );
  }

  if (parsed.protocol !== "rtsp:" && parsed.protocol !== "rtsps:") {
    throw new AppError(
      "invalid_rtsp_url",
      "Camera source must use rtsp:// or rtsps://",
      400
    );
  }

  if (!parsed.hostname) {
    throw new AppError(
      "invalid_rtsp_url",
      "Camera source URL is missing a host",
      400
    );
  }
}

/**
 * Redacts credentials from an RTSP URL for safe logging/errors.
 * @param url - Raw URL that may contain userinfo
 * @returns Redacted URL string
 */
export function redactRtspUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) {
      parsed.username = "***";
      parsed.password = "***";
    }
    return parsed.toString();
  } catch {
    return "[invalid-url]";
  }
}
