import "dotenv/config";

import { resolve } from "node:path";

import { openOfflineDb, enqueue, pendingCount } from "@/edge/offline-queue.js";
import { isCloudReachable, startSyncWorker } from "@/edge/sync-worker.js";
import { loadModel, runInference } from "@/vision/inference.js";
import { extractFrame } from "@/camera/frame-extractor.js";
import { CLASS_TO_TRADE } from "@/vision/model/classes.js";

interface DeviceConfig {
  cameras: Array<{ id: string; rtspUrl: string; zoneId: string; label: string }>;
  hotZones: Array<{ zoneId: string; isActive: boolean }>;
  modelChecksum?: string;
}

/**
 * Starts the Jetson edge node: local inference + offline queue + cloud sync.
 */
export async function startEdgeNode(): Promise<void> {
  const cloudUrl = process.env.CLOUD_API_URL ?? "http://localhost:3000";
  const apiKey = process.env.CLOUD_API_KEY;
  const projectId = process.env.PROJECT_ID;
  const deviceId = process.env.DEVICE_ID;
  const dbPath = process.env.OFFLINE_DB_PATH ?? "./data/offline.db";
  const modelPath = resolve(
    process.env.MODEL_PATH ?? "./src/vision/model/yolov8n.onnx"
  );
  const pollSec = Number(
    process.env.CAMERA_POLL_SEC ?? process.env.CAMERA_POLL_INTERVAL_SEC ?? 30
  );

  if (!apiKey || !projectId || !deviceId) {
    throw new Error("CLOUD_API_KEY, PROJECT_ID, and DEVICE_ID are required");
  }

  const cloudApiKey: string = apiKey;
  const cloudProjectId: string = projectId;
  const cloudDeviceId: string = deviceId;

  console.info("[edge] loading ONNX model", modelPath);
  const session = await loadModel(modelPath);

  const offlineDb = openOfflineDb(dbPath);
  console.info(`[edge] offline queue ready pending=${pendingCount(offlineDb)}`);

  const online = await isCloudReachable(cloudUrl);
  console.info(`[edge] cloud reachable=${online}`);

  let config: DeviceConfig = { cameras: [], hotZones: [] };

  async function refreshConfig(): Promise<void> {
    if (!(await isCloudReachable(cloudUrl))) return;
    const response = await fetch(`${cloudUrl}/devices/${cloudDeviceId}/config`, {
      headers: { "x-device-api-key": cloudApiKey },
    });
    if (response.ok) {
      config = (await response.json()) as DeviceConfig;
      console.info(`[edge] refreshed ${config.cameras.length} cameras from cloud`);
    }
  }

  if (online) {
    await refreshConfig();
  }

  startSyncWorker(offlineDb, cloudUrl, cloudApiKey, cloudDeviceId);
  setInterval(() => {
    void refreshConfig();
  }, 5 * 60 * 1000);

  setInterval(() => {
    void (async () => {
      for (const camera of config.cameras) {
        try {
          const frame = await extractFrame(camera.rtspUrl);
          const detections = await runInference(session, frame);
          const tradeHits = detections.filter((d) => CLASS_TO_TRADE[d.className]);
          if (tradeHits.length === 0) continue;

          const hot = config.hotZones.find((h) => h.zoneId === camera.zoneId);
          const payload = {
            projectId: cloudProjectId,
            cameraId: camera.id,
            zoneId: camera.zoneId,
            detections: tradeHits,
            frameBase64: frame.toString("base64"),
            capturedAt: new Date().toISOString(),
            zoneIsHot: hot?.isActive === true,
          };

          if (await isCloudReachable(cloudUrl)) {
            const syncRes = await fetch(
              `${cloudUrl}/devices/${cloudDeviceId}/sync`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-device-api-key": cloudApiKey,
                },
                body: JSON.stringify({ violations: [payload] }),
              }
            );
            if (!syncRes.ok) {
              enqueue(offlineDb, payload);
            }
          } else {
            enqueue(offlineDb, payload);
            console.info(
              `[edge] queued offline violation camera=${camera.label}`
            );
          }
        } catch (err) {
          console.error(`[edge] camera=${camera.id}`, err);
        }
      }
      console.info(
        `[edge] heartbeat pending=${pendingCount(offlineDb)} cameras=${config.cameras.length}`
      );
    })();
  }, pollSec * 1000);

  console.info("[edge] node started");
}

const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("edge-main.ts") ||
    process.argv[1].endsWith("edge-main.js"));

if (isDirectRun) {
  startEdgeNode().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
