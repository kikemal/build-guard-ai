import "dotenv/config";

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outMp4 = resolve(root, "fixtures/demo/site-loop.mp4");
const stillCandidates = [
  resolve(root, "fixtures/demo/violation-drywall.jpg"),
  resolve(root, "fixtures/demo/electrical-early.jpg"),
  resolve(root, "src/dashboard/public/demo/electrical-early.jpg"),
];

/**
 * Creates a continuous DEMO MP4 from a construction still (animated zoom).
 * Used by MediaMTX publisher — not JPEG polling.
 */
function main(): void {
  if (existsSync(outMp4) && !process.argv.includes("--force")) {
    console.info(`DEMO video already exists: ${outMp4}`);
    return;
  }

  const still = stillCandidates.find((p) => existsSync(p));
  if (!still) {
    throw new Error("No demo still image found under fixtures/demo");
  }

  mkdirSync(dirname(outMp4), { recursive: true });
  const ffmpeg = ffmpegInstaller.path;
  console.info(`Creating continuous DEMO video from ${still}`);

  const result = spawnSync(
    ffmpeg,
    [
      "-y",
      "-loop",
      "1",
      "-i",
      still,
      "-filter_complex",
      "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,zoompan=z='min(zoom+0.0012,1.35)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=300:s=1280x720:fps=25,drawtext=text='BuildGuard DEMO STREAM':x=24:y=24:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.45",
      "-t",
      "12",
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outMp4,
    ],
    { stdio: "inherit" }
  );

  if (result.status !== 0) {
    throw new Error("ffmpeg failed to create DEMO MP4");
  }
  console.info(`Wrote ${outMp4}`);
}

main();
