import "dotenv/config";

import { createHash } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Downloads the ONNX model and verifies its SHA256 checksum.
 */
async function main(): Promise<void> {
  const url = process.env.MODEL_DOWNLOAD_URL;
  const checksum = process.env.MODEL_CHECKSUM_SHA256;
  const outPath = resolve(
    process.env.MODEL_PATH ?? resolve(__dirname, "yolov8n.onnx")
  );

  if (!url) {
    throw new Error("MODEL_DOWNLOAD_URL is required");
  }
  if (!checksum || checksum === "abc123...") {
    throw new Error("MODEL_CHECKSUM_SHA256 must be a real SHA256 hex digest");
  }

  await mkdir(dirname(outPath), { recursive: true });
  const tmpPath = `${outPath}.download`;

  console.log(`Downloading model from ${url}`);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Download failed: HTTP ${response.status}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const hash = createHash("sha256").update(buffer).digest("hex");

  if (hash.toLowerCase() !== checksum.toLowerCase()) {
    throw new Error(`Checksum mismatch. expected=${checksum} actual=${hash}`);
  }

  await writeFile(tmpPath, buffer);
  await rename(tmpPath, outPath);
  console.log(`Saved verified model to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
