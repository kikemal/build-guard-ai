import cron, { type ScheduledTask } from "node-cron";
import type { PrismaClient } from "@prisma/client";
import type * as ort from "onnxruntime-node";

import {
  isCameraOffline,
  recordCameraFailure,
  recordCameraSuccess,
  withBackoff,
} from "@/camera/camera-health.js";
import { runPipeline } from "@/pipeline.js";

/**
 * Runs async work with a concurrency limit.
 * @param items - Items to process
 * @param limit - Max concurrent workers
 * @param worker - Per-item async function
 */
async function mapPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  const queue = [...items];
  const runners = Array.from({ length: Math.max(1, limit) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (item === undefined) return;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

/**
 * Starts the cron-driven camera polling service with failure backoff.
 * Sampling rate defaults to 1 FPS via AI_FRAME_SAMPLE_FPS (mapped to poll interval).
 * @param db - Prisma client
 * @param session - ONNX inference session
 * @returns Cron task
 */
export function startCameraScheduler(
  db: PrismaClient,
  session: ort.InferenceSession
): ScheduledTask {
  const sampleFps = Number(process.env.AI_FRAME_SAMPLE_FPS ?? 1);
  const fromFps =
    Number.isFinite(sampleFps) && sampleFps > 0
      ? Math.max(1, Math.round(1 / sampleFps))
      : 1;
  const intervalSec = Number(
    process.env.CAMERA_POLL_INTERVAL_SEC ?? String(fromFps)
  );
  const maxConcurrent = Number(process.env.MAX_CONCURRENT_CAMERAS ?? 4);
  const expression =
    intervalSec >= 60
      ? `*/${Math.floor(intervalSec / 60)} * * * *`
      : `*/${intervalSec} * * * * *`;

  return cron.schedule(expression, () => {
    void (async () => {
      const cameras = await db.camera.findMany({
        where: { isActive: true },
      });
      await mapPool(cameras, maxConcurrent, async (camera) => {
        if (isCameraOffline(camera.id)) {
          // Still probe occasionally via backoff path
        }
        try {
          await withBackoff(async () => {
            await runPipeline(camera, session, db);
          }, 3);
          recordCameraSuccess(camera.id);
          await db.camera.update({
            where: { id: camera.id },
            data: { status: "ONLINE", lastSeenAt: new Date() },
          });
        } catch (err) {
          const wentOffline = recordCameraFailure(camera.id);
          console.error(`[camera-scheduler] camera=${camera.id}`, err);
          await db.camera.update({
            where: { id: camera.id },
            data: {
              status: wentOffline ? "OFFLINE" : "ERROR",
            },
          });
          if (wentOffline) {
            console.warn(
              `[camera-scheduler] camera=${camera.id} marked offline after 3 failures`
            );
            await db.camera.update({
              where: { id: camera.id },
              data: { isActive: false, status: "OFFLINE" },
            });
          }
        }
      });
    })();
  });
}
