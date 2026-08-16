# Live Integrations Setup

Wire real cameras, Twilio SMS, Firebase push, edge sync, and Docker.

## Prerequisites

| Piece | You need |
|---|---|
| Live RTSP | Reachable camera URL `rtsp://user:pass@host:554/path` + FFmpeg (bundled) |
| SMS | Twilio Account SID, Auth Token, From number |
| Push | Firebase service account (project id, client email, private key) + FCM device tokens |
| Edge | ONNX model + registered device (`.env.edge`) |
| Docker Compose | BIOS **VT-x / AMD-V** on + WSL2 + `docker info` healthy |

Without real keys, SMS/push stay in **dry-run** (logged only).

---

## 1. Cameras (RTSP + DEMO)

Prefer DEMO mode for demos without a physical camera. See [`camera-setup.md`](camera-setup.md).

```bash
# Put URLs in .env then apply (credentials never logged)
# LIVE_RTSP_CAM1=rtsp://admin:pass@192.168.1.50:554/stream1
# LIVE_RTSP_CAM2=rtsp://admin:pass@192.168.1.51:554/stream1
npm run setup:live

curl -X POST http://localhost:3000/cameras/$CAMERA_ID/test
```

Enable continuous cloud polling at 1 FPS:

```env
ENABLE_CAMERA_SCHEDULER=true
AI_FRAME_SAMPLE_FPS=1
```

Restart the API. One-shot capture: `POST /projects/:id/cameras/:cameraId/trigger-capture`.

---

## 2. SMS + Push

1. Replace Twilio + Firebase placeholders in `.env` (leave `AC...` / `your-project-id` = dry-run).
2. Set foreman targets:

```bash
# FOREMAN_PHONE=+15551234567
# FOREMAN_FCM_TOKEN=<fcm-token>
npm run setup:live
```

Or:

```bash
curl -X PATCH http://localhost:3000/users/me \
  -H "Content-Type: application/json" \
  -d '{"projectId":"PROJECT_ID","clerkId":"user_foreman_seed","phone":"+15551234567","fcmToken":"TOKEN"}'
```

Alerts fire from cloud `processViolations` and from **edge `/devices/:id/sync`**.

---

## 3. Edge sync

```bash
npm run setup:live          # writes .env.edge with DEVICE_ID + API key
npm run model:download      # or place yolov8n.onnx at MODEL_PATH
npm run build
# Load edge env then:
npm run start:edge
```

Verify:

```bash
curl http://localhost:3000/devices/$DEVICE_ID/config -H "x-device-api-key: $CLOUD_API_KEY"
```

Offline: disconnect network → violations queue under `OFFLINE_DB_PATH` → reconnect → sync worker posts them.

Docker edge profile (after virt works):

```bash
docker compose --profile edge up -d
```

---

## 4. Docker Compose

1. Enable virtualization in BIOS/UEFI.
2. `wsl --install` (reboot if prompted).
3. Start Docker Desktop until `docker info` succeeds.
4. From repo root:

```bash
docker compose up -d --build
# API migrates on boot via dist/api/docker-start.js
# Seed once from host:
DATABASE_URL=postgresql://postgres:password@localhost:5432/construction_enforcement npm run db:seed
```

Ports: API `:3000`, dashboard `:3001`, Postgres `:5432`.

---

## Verify

| Check | Expect |
|---|---|
| `GET /health` | `status: ok`, `db: ok` |
| `POST .../test-connection` | `{ ok: true }` with live RTSP |
| Violation + Twilio configured | Real SMS (else `[sms:dry-run]` in logs) |
| Edge heartbeat logs | `cloud reachable=true`, camera count > 0 |
| `docker compose ps` | postgres/api/dashboard healthy |
