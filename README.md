# Construction Sequence Enforcement System

> An AI foreman that prevents construction rework before it happens.

Cameras watch the job site. A computer vision model detects what trade is working where.
If work happens out of sequence, the foreman gets an alert and a Stop Work Order
with photographic evidence is auto-generated — in seconds, not days.

---

## Quick Start

```bash
npm install
cp .env.example .env        # fill in your values
docker compose up -d postgres
npm run db:migrate
npm run db:seed
npm run dev                 # API on http://localhost:3000
npm run dev:dashboard       # UI on http://localhost:3001
```

### Always-works demo (no cameras / Twilio required)

```bash
npm run db:seed             # Addis Tower Demo
npm run demo                # Potential Sequence Violation + evidence
# Or open Overview → **Run live demo**
```

Opens the full loop: schedule → Hot Zone B3 → construction image →
DemoVisionAdapter detection → SequenceEngine → violation → evidence → confirm/dismiss.

### Camera monitoring (DEMO or live RTSP)

```bash
# Continuous DEMO video (MediaMTX WebRTC/HLS) — not JPEG polling
npm run stream:prepare
npm run stream:demo

npm run dev:dashboard
# Open → Addis Tower Demo → Cameras / Control Room
```

Full camera docs: [`docs/camera-setup.md`](docs/camera-setup.md)

---

## Camera architecture

```
IP Camera / DEMO fixture → RTSP or demo://
        ├─→ MediaMTX → WebRTC/HLS → Dashboard Live View
        └─→ AI Worker (1 FPS) → Detection → Sequence Engine → Violation + Evidence
```

- Browser **never** receives RTSP credentials.
- DEMO streams are labeled **● DEMO STREAM**.
- AI sampling defaults to `AI_FRAME_SAMPLE_FPS=1`.

Mobile (optional):

```bash
npm install --prefix src/mobile
npm run dev:mobile
```

Edge node (Jetson):

```bash
# After POST /devices/register, set CLOUD_API_URL, CLOUD_API_KEY, PROJECT_ID, DEVICE_ID
npm run model:download
npm run build
npm run start:edge
```

---

## Production Deploy

```bash
docker compose up -d --build
# API:        http://localhost:3000
# Dashboard:  http://localhost:3001
# Health:     http://localhost:3000/health
# Metrics:    http://localhost:3000/metrics
```

---

## Usage

1. Create a project in the dashboard (`/projects/new`).
2. Upload a schedule (CSV / XML / JSON) and compute Hot Zones.
3. Register cameras (DEMO or RTSP) and assign zones — see [`docs/camera-setup.md`](docs/camera-setup.md).
4. Register an edge device (`POST /devices/register`) for on-site Jetson sync.
5. Foremen install the mobile app and acknowledge violations in real time.
6. Weekly reports generate Mondays 06:00 (or `POST /projects/:id/reports/generate`).

---

## Stack

Node.js 20 · TypeScript · Fastify · PostgreSQL · Prisma · ONNX Runtime ·
Next.js 14 · Expo · Twilio · Firebase · Supabase · NVIDIA Jetson

**No Python anywhere.**

---

## Docs

- [`docs/business-model.md`](docs/business-model.md) — market research, financials, GTM
- [`docs/quick-reference.md`](docs/quick-reference.md) — one-page cheat sheet
- [`docs/pilot-checklist.md`](docs/pilot-checklist.md) — site readiness checklist
- [`docs/live-integrations.md`](docs/live-integrations.md) — RTSP, Twilio, Firebase, edge, Docker
- [`docs/camera-setup.md`](docs/camera-setup.md) — MediaMTX, DEMO mode, camera API, troubleshooting
- [`cursor-prompts/`](cursor-prompts/) — phased build prompts

---

## FAQ

**Q: Where is the YOLO model?**  
A: Not in git. Set `MODEL_DOWNLOAD_URL` + checksum, then `npm run model:download`.

**Q: What if the site has no internet?**  
A: The edge node queues violations in SQLite (`OFFLINE_DB_PATH`) and syncs when `/health` is reachable again.

**Q: How do orgs stay isolated?**  
A: Projects belong to an `Organisation`. API list/get scope by JWT `orgId` (or the default pilot org in local mode).

**Q: Auth is failing locally.**  
A: Set `AUTH_DISABLED=true` in `.env` for local development.
