import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import ffmpeg from "fluent-ffmpeg";

import { AppError } from "@/lib/errors.js";

ffmpeg.setFfmpegPath(ffmpegPath.path);

/**
 * Extracts a single JPEG frame from an RTSP stream into a buffer.
 * @param rtspUrl - Camera RTSP URL
 * @returns JPEG buffer
 */
export async function extractFrame(rtspUrl: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const command = ffmpeg(rtspUrl)
      .inputOptions(["-rtsp_transport", "tcp", "-stimeout", "5000000"])
      .outputOptions(["-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg"])
      .on("error", (err: Error) => {
        reject(
          new AppError("frame_extract_failed", "Failed to extract camera frame", 502, {
            cause: err.message,
            rtspUrl,
          })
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
          new AppError("frame_extract_empty", "Camera returned an empty frame", 502, {
            rtspUrl,
          })
        );
        return;
      }
      resolve(buffer);
    });
    stream.on("error", (err: Error) => {
      reject(
        new AppError("frame_extract_failed", "Failed to read frame stream", 502, {
          cause: err.message,
          rtspUrl,
        })
      );
    });
  });
}

/**
 * Tests whether an RTSP URL is reachable within 5 seconds.
 * @param rtspUrl - Camera RTSP URL
 * @returns true if a frame can be probed
 */
export async function testConnection(rtspUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, 5000);

    const command = ffmpeg(rtspUrl)
      .inputOptions(["-rtsp_transport", "tcp", "-stimeout", "5000000"])
      .outputOptions(["-frames:v", "1", "-f", "null"])
      .on("end", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(true);
        }
      })
      .on("error", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(false);
        }
      });

    command.save("pipe:1");
  });
}
