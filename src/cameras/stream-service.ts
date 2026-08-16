/**
 * Builds browser-safe MediaMTX / local HLS playback URLs for a camera stream path.
 * Never includes RTSP credentials.
 */

export interface StreamPlayUrls {
  streamPath: string | null;
  webrtcUrl: string | null;
  whepUrl: string | null;
  hlsUrl: string | null;
  mediamtxAvailable: boolean;
}

/**
 * Resolves MediaMTX host/ports from environment.
 * @returns Host and port configuration
 */
export function getMediaMtxConfig(): {
  host: string;
  webrtcPort: number;
  hlsPort: number;
  publicHost: string;
} {
  return {
    host: process.env.MEDIAMTX_HOST ?? "localhost",
    publicHost:
      process.env.NEXT_PUBLIC_MEDIAMTX_HOST ??
      process.env.MEDIAMTX_PUBLIC_HOST ??
      process.env.MEDIAMTX_HOST ??
      "localhost",
    webrtcPort: Number(
      process.env.NEXT_PUBLIC_MEDIAMTX_WEBRTC_PORT ??
        process.env.MEDIAMTX_WEBRTC_PORT ??
        8889
    ),
    hlsPort: Number(
      process.env.NEXT_PUBLIC_MEDIAMTX_HLS_PORT ??
        process.env.MEDIAMTX_HLS_PORT ??
        8888
    ),
  };
}

/**
 * Local HLS base served by the API (`/streams`) when FFmpeg publishes without MediaMTX.
 * @returns Base URL
 */
export function getLocalHlsBaseUrl(): string {
  const configured = process.env.STREAM_HLS_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const api =
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
    `http://localhost:${process.env.PORT ?? 3000}`;
  return `${api}/streams`;
}

/**
 * Builds WebRTC (WHEP) and HLS play URLs for a stream path.
 * Player tries WHEP first, then HLS.
 * @param streamPath - Path (e.g. cam-b3)
 * @returns Playback URLs or nulls when path missing
 */
export function buildPlayUrls(
  streamPath: string | null | undefined
): StreamPlayUrls {
  if (!streamPath || streamPath.trim() === "") {
    return {
      streamPath: null,
      webrtcUrl: null,
      whepUrl: null,
      hlsUrl: null,
      mediamtxAvailable: false,
    };
  }

  const path = streamPath.replace(/^\/+/, "");
  const { publicHost, webrtcPort, hlsPort } = getMediaMtxConfig();
  const scheme =
    process.env.MEDIAMTX_TLS === "true" || process.env.MEDIAMTX_TLS === "1"
      ? "https"
      : "http";

  const webrtcBase = `${scheme}://${publicHost}:${webrtcPort}/${path}`;
  const mtxHls = `${scheme}://${publicHost}:${hlsPort}/${path}/index.m3u8`;
  const localHls = `${getLocalHlsBaseUrl()}/${path}/index.m3u8`;

  // DEMO: prefer classic API HLS (.ts) for browser reliability.
  // LIVE/MediaMTX: use MediaMTX HLS; player still tries WHEP first.
  const preferLocal =
    process.env.STREAM_PREFER_LOCAL_HLS === "true" ||
    process.env.STREAM_PREFER_LOCAL_HLS === "1" ||
    (process.env.CAMERA_MODE ?? "DEMO").toUpperCase() === "DEMO";

  return {
    streamPath: path,
    webrtcUrl: `${webrtcBase}/`,
    whepUrl: `${webrtcBase}/whep`,
    hlsUrl: preferLocal ? localHls : mtxHls,
    mediamtxAvailable: true,
  };
}
