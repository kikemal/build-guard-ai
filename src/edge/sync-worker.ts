import type { OfflineDb } from "@/edge/offline-queue.js";
import { dequeue, markSynced, pendingCount } from "@/edge/offline-queue.js";

/**
 * Checks cloud API health with a short timeout.
 * @param cloudUrl - Cloud API base URL
 * @returns true when /health responds OK
 */
export async function isCloudReachable(cloudUrl: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${cloudUrl}/health`, {
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Starts the periodic offline-queue sync worker.
 * @param db - Offline database
 * @param cloudUrl - Cloud API base URL
 * @param apiKey - Device API key
 * @param deviceId - Registered device id
 * @returns Interval handle
 */
export function startSyncWorker(
  db: OfflineDb,
  cloudUrl: string,
  apiKey: string,
  deviceId: string
): NodeJS.Timeout {
  return setInterval(() => {
    void (async () => {
      const online = await isCloudReachable(cloudUrl);
      if (!online) {
        console.info(`[sync] cloud offline; pending=${pendingCount(db)}`);
        return;
      }

      const batch = dequeue(db, 10);
      if (batch.length === 0) return;

      const violations = batch.map((row) => JSON.parse(row.payload) as unknown);
      const response = await fetch(`${cloudUrl}/devices/${deviceId}/sync`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-api-key": apiKey,
        },
        body: JSON.stringify({ violations }),
      });

      if (!response.ok) {
        console.error(`[sync] failed status=${response.status}`);
        return;
      }

      const result = (await response.json()) as {
        accepted: number;
        rejected: number;
      };
      markSynced(
        db,
        batch.slice(0, result.accepted).map((row) => row.id)
      );
      console.info(
        `[sync] accepted=${result.accepted} rejected=${result.rejected} pending=${pendingCount(db)}`
      );
    })();
  }, 60_000);
}
