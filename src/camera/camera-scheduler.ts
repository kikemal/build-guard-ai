import cron, { type ScheduledTask } from "node-cron";
import type { PrismaClient } from "@prisma/client";
import type * as ort from "onnxruntime-node";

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
 * Starts the cron-driven camera polling service.
 * @param db - Prisma client
 * @param session - ONNX inference session
 * @returns Cron task
 */
export function startCameraScheduler(
  db: PrismaClient,
  session: ort.InferenceSession
): ScheduledTask {
  const intervalSec = Number(process.env.CAMERA_POLL_INTERVAL_SEC ?? 30);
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
        try {
          await runPipeline(camera, session, db);
        } catch (err) {
          console.error(`[camera-scheduler] camera=${camera.id}`, err);
        }
      });
    })();
  });
}
