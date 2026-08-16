import "dotenv/config";

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { prisma } from "@/lib/prisma.js";

/**
 * Configures live integrations from env and prints next steps.
 * Reads optional: LIVE_RTSP_CAM1, LIVE_RTSP_CAM2, FOREMAN_PHONE, FOREMAN_FCM_TOKEN,
 * EDGE_LABEL.
 */
async function main(): Promise<void> {
  const project = await prisma.project.findFirst({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    include: {
      cameras: { orderBy: { label: "asc" } },
      zones: true,
    },
  });

  if (!project) {
    throw new Error("No project found — run npm run db:seed first");
  }

  const cam1 = process.env.LIVE_RTSP_CAM1;
  const cam2 = process.env.LIVE_RTSP_CAM2;
  if (cam1 && project.cameras[0]) {
    await prisma.camera.update({
      where: { id: project.cameras[0].id },
      data: {
        rtspUrl: cam1,
        isActive: true,
        sourceType: "LIVE",
        status: "UNKNOWN",
        streamPath: project.cameras[0].streamPath ?? "cam1",
      },
    });
    console.info(`Updated camera 1 RTSP (credentials redacted) → ${project.cameras[0].id}`);
  }
  if (cam2 && project.cameras[1]) {
    await prisma.camera.update({
      where: { id: project.cameras[1].id },
      data: {
        rtspUrl: cam2,
        isActive: true,
        sourceType: "LIVE",
        status: "UNKNOWN",
        streamPath: project.cameras[1].streamPath ?? "cam2",
      },
    });
    console.info(`Updated camera 2 RTSP (credentials redacted) → ${project.cameras[1].id}`);
  }

  const phone = process.env.FOREMAN_PHONE;
  const fcmToken = process.env.FOREMAN_FCM_TOKEN;
  if (phone || fcmToken) {
    await prisma.projectUser.upsert({
      where: {
        projectId_clerkId: {
          projectId: project.id,
          clerkId: "user_foreman_seed",
        },
      },
      create: {
        projectId: project.id,
        clerkId: "user_foreman_seed",
        role: "FOREMAN",
        phone: phone ?? null,
        fcmToken: fcmToken ?? null,
      },
      update: {
        ...(phone !== undefined ? { phone } : {}),
        ...(fcmToken !== undefined ? { fcmToken } : {}),
      },
    });
    console.info("Updated foreman phone/FCM targets");
  }

  const label = process.env.EDGE_LABEL ?? "jetson-local-1";
  const existing = await prisma.device.findFirst({
    where: { projectId: project.id, label },
  });

  let deviceId: string;
  let apiKey: string;
  if (existing) {
    deviceId = existing.id;
    apiKey = existing.apiKey;
    console.info(`Reusing edge device ${deviceId}`);
  } else {
    const { createHash, randomBytes } = await import("node:crypto");
    apiKey = createHash("sha256").update(randomBytes(32)).digest("hex");
    const device = await prisma.device.create({
      data: { projectId: project.id, label, apiKey },
    });
    deviceId = device.id;
    console.info(`Registered edge device ${deviceId}`);
  }

  const edgeEnv = [
    `CLOUD_API_URL=${process.env.CLOUD_API_URL ?? "http://localhost:3000"}`,
    `CLOUD_API_KEY=${apiKey}`,
    `PROJECT_ID=${project.id}`,
    `DEVICE_ID=${deviceId}`,
    `OFFLINE_DB_PATH=./data/offline.db`,
    `MODEL_PATH=${process.env.MODEL_PATH ?? "./src/vision/model/yolov8n.onnx"}`,
    `CAMERA_POLL_INTERVAL_SEC=${process.env.CAMERA_POLL_INTERVAL_SEC ?? "30"}`,
    "",
  ].join("\n");

  const edgePath = resolve(".env.edge");
  writeFileSync(edgePath, edgeEnv, "utf8");
  console.info(`Wrote ${edgePath}`);

  console.info("\n── Live setup status ──");
  console.info(`Project:  ${project.id} (${project.name})`);
  console.info(
    `Cameras:  ${project.cameras
      .map((c) => `${c.label}[${c.sourceType}/${c.status}] path=${c.streamPath ?? "—"}`)
      .join(" | ")}`
  );
  console.info(
    `MediaMTX: ${process.env.MEDIAMTX_HOST ?? "localhost"}:${process.env.MEDIAMTX_WEBRTC_PORT ?? "8889"} (WebRTC)`
  );
  console.info(`Edge:     DEVICE_ID=${deviceId}`);
  console.info("\nNext:");
  console.info("1. Put real RTSP URLs in LIVE_RTSP_CAM1/2 then re-run this script");
  console.info("2. Start MediaMTX: docker compose --profile streaming up -d mediamtx");
  console.info("3. Put Twilio + Firebase keys in .env (not placeholders)");
  console.info("4. Set FOREMAN_PHONE=+E.164 and re-run");
  console.info("5. POST /cameras/:id/test for each camera");
  console.info("6. npm run model:download && npm run build && npm run start:edge");
  console.info("7. Docker: enable BIOS VT-x/AMD-V, then docker compose up -d --build");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
