# Phase 4 — Edge Deployment + Hardening + Pilot Readiness
## Weeks 13–16 | Construction Sequence Enforcement System

> Paste this entire file into a new Cursor chat. Phases 1–3 must be complete.
> This phase makes the system production-ready and deployable on a real construction site.

---

## Context

Phase 4 transforms a working prototype into a site-ready system:
1. **Edge Adapter** — runs the vision pipeline on a Jetson Orin Nano (ARM64, Node.js)
2. **Offline Mode** — cameras and inference run locally when site has no internet
3. **Multi-tenant** — support multiple construction companies (org-level isolation)
4. **Reporting Engine** — weekly PDF reports, exportable violation history
5. **Production Deploy** — Docker Compose for on-prem, Railway for cloud
6. **Pilot Checklist** — everything needed to run the system on a real site

---

## What to Build in Phase 4

### 4.1 — Edge Node Package (`src/edge/`)

The Jetson runs Node.js 20 (ARM64). Create a separate entry point that:
- Loads the YOLO model locally (model pre-copied to device)
- Connects to local cameras via RTSP
- Runs inference fully on-device
- Syncs violations to the cloud API when internet is available
- Queues locally (SQLite via `better-sqlite3`) when offline

**File: `src/edge/edge-main.ts`**
```typescript
/**
 * Edge node entry point.
 * 
 * Reads from env:
 *   CLOUD_API_URL       → backend URL to sync with
 *   CLOUD_API_KEY       → device API key (registered in cloud)
 *   PROJECT_ID          → which project this device belongs to
 *   OFFLINE_DB_PATH     → path for SQLite queue (default: ./data/offline.db)
 *   MODEL_PATH          → local ONNX model path
 *   CAMERA_POLL_SEC     → polling interval (default: 30)
 *
 * Startup:
 * 1. Load ONNX model
 * 2. Connect to SQLite offline queue
 * 3. Test cloud API connection
 * 4. Start camera scheduler (same logic as Phase 2 but local)
 * 5. Start sync worker (every 60s: flush offline queue to cloud)
 */
export async function startEdgeNode(): Promise<void>
```

**File: `src/edge/offline-queue.ts`**
```typescript
/**
 * SQLite-backed queue for violations captured when offline.
 * Uses better-sqlite3 (synchronous, no async needed).
 *
 * Schema:
 *   CREATE TABLE offline_violations (
 *     id TEXT PRIMARY KEY,
 *     payload TEXT NOT NULL,    -- JSON of violation + frame base64
 *     captured_at TEXT NOT NULL,
 *     synced INTEGER DEFAULT 0
 *   )
 *
 * Functions:
 *   enqueue(violation: OfflineViolation): void
 *   dequeue(limit: number): OfflineViolation[]
 *   markSynced(ids: string[]): void
 *   pendingCount(): number
 */
```

**File: `src/edge/sync-worker.ts`**
```typescript
/**
 * Runs every 60 seconds.
 * 1. Check cloud connectivity (GET /health with 3s timeout)
 * 2. Load up to 10 pending violations from offline queue
 * 3. POST each to cloud /violations (with frame as base64 in body)
 * 4. On success: markSynced
 * 5. Log sync summary
 */
export async function startSyncWorker(
  db: Database,
  cloudUrl: string,
  apiKey: string
): Promise<void>
```

**File: `src/edge/Dockerfile`**
```dockerfile
FROM node:20-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN npm run build

FROM node:20-slim
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
# onnxruntime-node requires these system libs on ARM64
RUN apt-get update && apt-get install -y libgomp1 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
CMD ["node", "dist/edge/edge-main.js"]
```

---

### 4.2 — Device Registration API (add to cloud backend)

```
POST /devices/register → { deviceId, apiKey, projectId, label }
  - Creates a Device record in DB
  - Returns a device-scoped API key

GET  /devices/:deviceId/config → { cameras, hotZones, modelChecksum }
  - Used by edge node on startup to get its camera list + current hot zones

POST /devices/:deviceId/sync → { violations: OfflineViolation[] }
  - Accepts batch of offline violations
  - Persists them, triggers alerts if not already sent
  - Returns { accepted: number, rejected: number }
```

Add `Device` model to Prisma:
```prisma
model Device {
  id          String   @id @default(cuid())
  projectId   String   @map("project_id")
  label       String                         // "Jetson-GF-East"
  apiKey      String   @unique @map("api_key")
  lastSeenAt  DateTime? @map("last_seen_at")
  project     Project  @relation(fields: [projectId], references: [id])
  @@map("devices")
}
```

---

### 4.3 — Multi-Tenant Organisation Layer

Add an `Organisation` model above `Project`:
```prisma
model Organisation {
  id        String    @id @default(cuid())
  name      String
  slug      String    @unique      // subdomain / URL key
  plan      OrgPlan   @default(TRIAL)
  projects  Project[]
  members   OrgMember[]
  createdAt DateTime  @default(now()) @map("created_at")
  @@map("organisations")
}

enum OrgPlan { TRIAL STARTER PROFESSIONAL ENTERPRISE }

model OrgMember {
  id     String   @id @default(cuid())
  orgId  String   @map("org_id")
  clerkId String  @map("clerk_id")
  role   OrgRole
  org    Organisation @relation(fields: [orgId], references: [id])
  @@unique([orgId, clerkId])
  @@map("org_members")
}

enum OrgRole { ADMIN MANAGER VIEWER }
```

Update all existing API routes to:
- Resolve `orgId` from the JWT claim
- Scope all queries to that org's projects
- Return 403 if the user's org doesn't own the requested project

---

### 4.4 — Reporting Engine (`src/reports/`)

**File: `src/reports/weekly-report-generator.ts`**
```typescript
/**
 * Generate a weekly PDF report for a project using pdfkit.
 *
 * Report sections:
 * 1. Cover: Project name, week dates, logo, generated timestamp
 * 2. Executive Summary: 
 *    - Total violations this week (vs last week, with trend arrow)
 *    - Critical vs Warning breakdown
 *    - Most violated zone
 *    - Most offending trade
 *    - Camera uptime %
 * 3. Violation Log: table of all violations (date, zone, trade, severity, status)
 * 4. Zone Heatmap: bar chart (pdfkit) — violations per zone
 * 5. Trade Analysis: pie data — which trades violated most
 * 6. Top 3 Photo Evidence: annotated frame images for worst 3 violations
 * 7. Recommendations (static text based on patterns detected)
 * 8. Sign-off block
 *
 * Output: saved to Supabase Storage at reports/{projectId}/week-{iso-week}.pdf
 */
export async function generateWeeklyReport(
  projectId: string,
  weekStart: Date,
  db: PrismaClient
): Promise<string>  // returns storage URL
```

**File: `src/reports/report-scheduler.ts`**
- Cron job: every Monday 6 AM, generate the previous week's report for all active projects
- Email the PDF link to project managers (use Twilio SendGrid or Resend)

**New API routes:**
```
GET  /projects/:id/reports               → list generated reports
POST /projects/:id/reports/generate      → manual trigger for any date range
GET  /projects/:id/reports/:reportId/download → redirect to Supabase URL
```

---

### 4.5 — Production Docker Compose

**`docker-compose.yml` (full production version):**
```yaml
version: "3.9"
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: construction_enforcement
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports: ["5432:5432"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER}"]
      interval: 10s

  api:
    build: .
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/construction_enforcement
      PORT: 3000
    ports: ["3000:3000"]
    restart: unless-stopped
    volumes:
      - model_data:/app/models

  dashboard:
    build:
      context: .
      dockerfile: src/dashboard/Dockerfile
    environment:
      NEXT_PUBLIC_API_URL: http://api:3000
    ports: ["3001:3000"]
    depends_on: [api]
    restart: unless-stopped

volumes:
  postgres_data:
  model_data:
```

**`src/dashboard/Dockerfile`** for Next.js:
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build:dashboard

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
```

---

### 4.6 — Health & Monitoring

**File: `src/api/routes/monitoring.ts`**

Expand the `/health` endpoint:
```typescript
GET /health → {
  status: "ok" | "degraded" | "down",
  version: string,
  uptime: number,           // seconds
  db: "ok" | "error",
  cameras: { total, online, offline },
  lastViolationAt: Date | null,
  memoryUsage: NodeJS.MemoryUsage
}
```

Add `GET /metrics` (Prometheus-compatible text format):
```
construction_violations_total{project="xxx",severity="CRITICAL"} 42
construction_cameras_online{project="xxx"} 4
construction_hotzone_active{project="xxx"} 2
```

---

### 4.7 — Pilot Readiness Checklist (`docs/pilot-checklist.md`)

Generate this document:

```markdown
# Pilot Site Readiness Checklist

## Hardware
- [ ] Jetson Orin Nano (or Nano Super) purchased and flashed with JetPack 6
- [ ] Node.js 20 installed on Jetson (via NodeSource)
- [ ] YOLO ONNX model copied to Jetson: /opt/enforcement/models/yolov8n.onnx
- [ ] IP cameras (minimum 2) installed in Hot Zone — tested RTSP URLs
- [ ] Power-over-Ethernet switch (if cameras need PoE)
- [ ] 4G/LTE router for site internet (minimum 5 Mbps upload)
- [ ] UPS (uninterruptible power supply) for Jetson + network gear

## Software Setup
- [ ] Cloud API deployed and accessible via HTTPS
- [ ] Database migrated to latest schema
- [ ] Edge node registered: POST /devices/register
- [ ] Device .env configured with API keys and camera URLs
- [ ] `npm run start:edge` running and showing heartbeat logs

## Project Configuration
- [ ] Project created in dashboard
- [ ] Floor plan image uploaded (PNG or SVG, max 10 MB)
- [ ] All zones drawn on floor plan canvas
- [ ] Schedule uploaded (CSV or XML) and parsed correctly
- [ ] Hot Zone computed for site start date
- [ ] All cameras registered and tested (GET /cameras/:id/test-connection)
- [ ] Foremen's phone numbers added for SMS alerts
- [ ] Foremen have mobile app installed and push notifications enabled

## Pre-Pilot Test
- [ ] Trigger a test violation manually: bring an out-of-sequence material into a zone
- [ ] Verify: SMS received within 60 seconds
- [ ] Verify: Violation appears in dashboard in real-time
- [ ] Verify: Push notification received on foreman's phone
- [ ] Verify: SWO PDF generated and downloadable
- [ ] Simulate internet outage: disconnect Jetson from network
- [ ] Verify: Violations queued locally (check offline-queue logs)
- [ ] Restore internet: verify queued violations sync to cloud

## Go-Live
- [ ] All items above checked
- [ ] PM and foreman briefed on dashboard and mobile app
- [ ] Pilot agreement signed
- [ ] Weekly report schedule confirmed (every Monday)
- [ ] Incident response contact defined (who to call if system fails)
```

---

### 4.8 — Performance Hardening

**Rate Limiting:**
```typescript
// Add to Fastify server
import rateLimit from "@fastify/rate-limit";
fastify.register(rateLimit, {
  max: 100,
  timeWindow: "1 minute",
  skipOnError: true
});
```

**Camera Polling Resilience:**
- If `extractFrame` fails 3 times in a row for a camera → mark camera offline, send alert
- Retry with exponential backoff (1s, 2s, 4s)
- Auto-recover when stream becomes available again

**DB Connection Pool:**
```typescript
// prisma/client.ts
export const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
  log: process.env.NODE_ENV === "development" ? ["query"] : ["error"],
});
// Singleton pattern — reuse across requests
```

---

### 4.9 — Final Tests + Load Testing

Write Vitest integration tests:
- Full pipeline: seed project → upload schedule → compute hot zones → fake detection → verify violation persisted
- Multi-org isolation: user from Org A cannot access Org B's projects
- Offline queue: enqueue 20 violations → simulate sync → verify all persisted

**Load test (document, don't implement — just document the commands):**
```bash
# Install autocannon
npm i -g autocannon

# Test API throughput
autocannon -c 50 -d 30 http://localhost:3000/health

# Test violations endpoint
autocannon -c 20 -d 30 \
  -m GET \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/projects/$PROJECT_ID/violations
```

---

## Acceptance Criteria — Phase 4 Done When:

- [ ] `docker compose up` starts all services, API reachable at `:3000`, dashboard at `:3001`
- [ ] Edge node boots, logs heartbeat, and syncs violations to cloud
- [ ] Offline mode: disconnect Jetson → violations queued → reconnect → all synced
- [ ] Multi-tenant: two orgs with separate projects, no cross-contamination
- [ ] Weekly report PDF generated correctly with all 8 sections
- [ ] `/metrics` endpoint returns Prometheus-formatted data
- [ ] Pilot checklist document complete and reviewed
- [ ] All tests pass: `npm test`
- [ ] `npm run build` clean, no TS errors
- [ ] README.md complete with: setup, deploy, usage, and FAQ

## Final Git Tag:
```bash
git add .
git commit -m "feat(phase4): edge node, offline mode, multi-tenant, reporting, Docker, pilot ready"
git tag -a v4-phase4 -m "Phase 4 complete — pilot ready"
git push origin main --tags
```

---

## 🎉 System Complete

After Phase 4 you have:
- A production-ready AI construction enforcement system
- Running on cheap Jetson hardware + IP cameras
- Cloud dashboard for managers, mobile app for foremen
- Offline-capable for sites with poor connectivity
- Auto-generating Stop Work Orders with photo evidence
- Weekly reporting for clients

**Estimated cost per site:** ~$800 hardware + $120/month cloud
**Estimated value prevented per project:** $150k–$500k in rework
```
