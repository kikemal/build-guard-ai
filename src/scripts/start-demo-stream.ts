import "dotenv/config";

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const toolsDir = resolve(root, "tools/mediamtx");
const mtxExe = resolve(toolsDir, "mediamtx.exe");
const mtxYml = resolve(root, "deploy/mediamtx/mediamtx.yml");
const demoMp4 = resolve(root, "fixtures/demo/site-loop.mp4");
const hlsRoot = resolve(root, "data/hls");
const pathB3 = process.env.DEMO_STREAM_PATH ?? "cam-b3";
const pathC2 = process.env.DEMO_STREAM_PATH_2 ?? "cam-c2";

/**
 * Starts continuous DEMO video publishers.
 * Always publishes local HLS under data/hls (API /streams).
 * Also publishes to MediaMTX when mediamtx.exe is available (WebRTC + HLS).
 */
async function main(): Promise<void> {
  process.env.CAMERA_MODE = process.env.CAMERA_MODE ?? "DEMO";

  if (!existsSync(demoMp4)) {
    console.info("DEMO MP4 missing — running prepare-demo-stream…");
    const prep = spawn("npx", ["tsx", "src/scripts/prepare-demo-stream.ts"], {
      cwd: root,
      stdio: "inherit",
      shell: true,
    });
    await waitExit(prep);
  }

  const children: ChildProcess[] = [];
  const useMtx = existsSync(mtxExe);

  // Always provide local HLS so browser has a reliable fallback
  mkdirSync(resolve(hlsRoot, pathB3), { recursive: true });
  mkdirSync(resolve(hlsRoot, pathC2), { recursive: true });
  children.push(publishHls(pathB3));
  children.push(publishHls(pathC2));
  console.info(`Local HLS: http://localhost:3000/streams/${pathB3}/index.m3u8`);

  if (useMtx) {
    console.info("Starting MediaMTX…");
    children.push(
      spawn(mtxExe, [mtxYml], {
        cwd: toolsDir,
        stdio: "inherit",
        windowsHide: true,
      })
    );
    await sleep(1500);
    children.push(publishRtsp(pathB3));
    children.push(publishRtsp(pathC2));
    console.info(`WebRTC WHEP: http://localhost:8889/${pathB3}/whep`);
    console.info(`MediaMTX HLS: http://localhost:8888/${pathB3}/index.m3u8`);
  } else {
    console.warn(
      "MediaMTX binary missing at tools/mediamtx/mediamtx.exe — using local HLS only."
    );
  }

  console.info("\nDEMO continuous streams ready (CAMERA_MODE=DEMO).");
  console.info("Open Control Room / Cameras — video should play continuously.");
  console.info("Press Ctrl+C to stop.\n");

  const shutdown = (): void => {
    for (const child of children) {
      try {
        child.kill();
      } catch {
        // ignore
      }
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // Keep process alive even if one publisher exits; respawn HLS if needed
  for (const child of children) {
    child.on("exit", (code, signal) => {
      console.warn(`child exited code=${code} signal=${signal}`);
    });
  }

  await new Promise(() => {
    // run forever until signal
  });
}

function publishRtsp(streamPath: string): ChildProcess {
  console.info(`Publishing DEMO video → rtsp://127.0.0.1:8554/${streamPath}`);
  return spawn(
    ffmpegInstaller.path,
    [
      "-hide_banner",
      "-loglevel",
      "warning",
      "-re",
      "-stream_loop",
      "-1",
      "-i",
      demoMp4,
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "zerolatency",
      "-pix_fmt",
      "yuv420p",
      "-g",
      "30",
      "-f",
      "rtsp",
      "-rtsp_transport",
      "tcp",
      `rtsp://127.0.0.1:8554/${streamPath}`,
    ],
    { stdio: "inherit", windowsHide: true }
  );
}

function publishHls(streamPath: string): ChildProcess {
  const outDir = resolve(hlsRoot, streamPath);
  const playlist = resolve(outDir, "index.m3u8");
  console.info(`Publishing DEMO HLS → ${playlist}`);
  return spawn(
    ffmpegInstaller.path,
    [
      "-hide_banner",
      "-loglevel",
      "warning",
      "-re",
      "-stream_loop",
      "-1",
      "-i",
      demoMp4,
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "zerolatency",
      "-pix_fmt",
      "yuv420p",
      "-g",
      "30",
      "-f",
      "hls",
      "-hls_time",
      "2",
      "-hls_list_size",
      "6",
      "-hls_flags",
      "delete_segments+append_list+omit_endlist",
      "-hls_segment_filename",
      resolve(outDir, "seg_%03d.ts"),
      playlist,
    ],
    { stdio: "inherit", windowsHide: true }
  );
}

function waitExit(child: ChildProcess): Promise<number> {
  return new Promise((resolvePromise) => {
    child.on("exit", (code) => resolvePromise(code ?? 0));
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
