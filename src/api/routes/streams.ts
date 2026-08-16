import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import type { FastifyInstance } from "fastify";

const HLS_ROOT = resolve(process.cwd(), "data/hls");

const CONTENT_TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".m4s": "video/iso.segment",
  ".mp4": "video/mp4",
};

/**
 * Serves FFmpeg-generated HLS playlists/segments for DEMO continuous video.
 * Mounted at /streams/:path/*
 * @param app - Fastify instance
 */
export async function registerStreamRoutes(app: FastifyInstance): Promise<void> {
  app.get("/streams/:streamPath/*", async (request, reply) => {
    const params = request.params as { streamPath: string; "*": string };
    const streamPath = params.streamPath.replace(/[^a-zA-Z0-9_-]/g, "");
    const rel = (params["*"] ?? "index.m3u8").replace(/^\/+/, "");
    if (rel.includes("..")) {
      return reply.status(400).send({ code: "invalid_path", message: "Invalid path" });
    }

    const filePath = normalize(join(HLS_ROOT, streamPath, rel));
    if (!filePath.startsWith(HLS_ROOT) || !existsSync(filePath)) {
      return reply.status(404).send({
        code: "stream_not_found",
        message: "Stream segment not found — is npm run stream:demo running?",
      });
    }

    const ext = extname(filePath).toLowerCase();
    const type = CONTENT_TYPES[ext] ?? "application/octet-stream";
    const size = statSync(filePath).size;
    reply.header("Content-Type", type);
    reply.header("Content-Length", size);
    reply.header("Cache-Control", "no-cache, no-store, must-revalidate");
    reply.header("Access-Control-Allow-Origin", "*");
    return reply.send(createReadStream(filePath));
  });

  app.get("/streams/:streamPath", async (request, reply) => {
    const { streamPath } = request.params as { streamPath: string };
    return reply.redirect(`/streams/${streamPath}/index.m3u8`);
  });
}
