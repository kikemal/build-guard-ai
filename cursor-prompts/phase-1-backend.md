# Phase 1 — Backend API + Schedule Parser + Hot Zone Engine
## Weeks 1–4 | Construction Sequence Enforcement System

> Paste this entire file into a new Cursor chat. Cursor will build Phase 1 end-to-end.

---

## Context
We are building a **Construction Sequence Enforcement System** in **TypeScript / Node.js only** (no Python).
Phase 1 delivers the core backend: project management API, schedule ingestion, dependency graph,
and the Hot Zone computation engine that tells cameras which floor-plan area to watch today.

Read `prompt.md` at the repo root before starting — it defines all domain terms and the full stack.

---

## What to Build in Phase 1

### 1.1 — Project Bootstrap

Create the full project scaffold:

```
package.json          (ESM, Node 20, scripts: dev/build/test/db:migrate/db:seed)
tsconfig.json         (strict, paths: {"@/*": ["./src/*"]})
.env.example
docker-compose.yml    (postgres:16, pgadmin optional)
.gitignore
vitest.config.ts
```

**package.json dependencies:**
```json
{
  "dependencies": {
    "fastify": "^4.27",
    "@fastify/cors": "^9.0",
    "@fastify/multipart": "^8.3",
    "@fastify/jwt": "^8.0",
    "@prisma/client": "^5.14",
    "zod": "^3.23",
    "zod-to-json-schema": "^3.23",
    "fast-xml-parser": "^4.4",
    "csv-parse": "^5.5",
    "date-fns": "^3.6",
    "pino": "^9.2",
    "dotenv": "^16.4"
  },
  "devDependencies": {
    "typescript": "^5.5",
    "prisma": "^5.14",
    "@types/node": "^20",
    "vitest": "^1.6",
    "tsx": "^4.15"
  }
}
```

---

### 1.2 — Database Schema (`prisma/schema.prisma`)

Build the complete Prisma schema with these models:

```prisma
// All models use cuid IDs, snake_case column names via @map

model Project {
  id          String   @id @default(cuid())
  name        String
  siteAddress String   @map("site_address")
  startDate   DateTime @map("start_date")
  endDate     DateTime @map("end_date")
  floorPlanUrl String? @map("floor_plan_url")  // URL to uploaded SVG/PNG
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")
  tasks       Task[]
  zones       Zone[]
  cameras     Camera[]
  violations  Violation[]
  users       ProjectUser[]
  @@map("projects")
}

model Task {
  id           String   @id @default(cuid())
  projectId    String   @map("project_id")
  externalId   String   @map("external_id")   // from Gantt CSV
  name         String
  tradeType    String   @map("trade_type")     // ELECTRICAL | PLUMBING | CONCRETE | etc
  scheduledStart DateTime @map("scheduled_start")
  scheduledEnd   DateTime @map("scheduled_end")
  status       TaskStatus @default(PENDING)
  zoneId       String?  @map("zone_id")
  predecessors TaskDependency[] @relation("successor")
  successors   TaskDependency[] @relation("predecessor")
  project      Project  @relation(fields: [projectId], references: [id])
  zone         Zone?    @relation(fields: [zoneId], references: [id])
  @@map("tasks")
}

enum TaskStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  BLOCKED
  VIOLATED
}

model TaskDependency {
  predecessorId String @map("predecessor_id")
  successorId   String @map("successor_id")
  lagHours      Int    @default(0) @map("lag_hours")
  predecessor   Task   @relation("predecessor", fields: [predecessorId], references: [id])
  successor     Task   @relation("successor", fields: [successorId], references: [id])
  @@id([predecessorId, successorId])
  @@map("task_dependencies")
}

model Zone {
  id          String  @id @default(cuid())
  projectId   String  @map("project_id")
  name        String
  // Bounding box on the floor plan (percentage-based, 0–100)
  x           Float
  y           Float
  width       Float
  height      Float
  floor       Int     @default(1)
  project     Project @relation(fields: [projectId], references: [id])
  tasks       Task[]
  cameras     Camera[]
  hotZones    HotZone[]
  @@map("zones")
}

model HotZone {
  id          String   @id @default(cuid())
  zoneId      String   @map("zone_id")
  date        DateTime @db.Date
  isActive    Boolean  @default(true) @map("is_active")
  computedAt  DateTime @default(now()) @map("computed_at")
  zone        Zone     @relation(fields: [zoneId], references: [id])
  @@unique([zoneId, date])
  @@map("hot_zones")
}

model Camera {
  id          String  @id @default(cuid())
  projectId   String  @map("project_id")
  zoneId      String  @map("zone_id")
  rtspUrl     String  @map("rtsp_url")
  label       String
  isActive    Boolean @default(true) @map("is_active")
  project     Project @relation(fields: [projectId], references: [id])
  zone        Zone    @relation(fields: [zoneId], references: [id])
  frames      CapturedFrame[]
  @@map("cameras")
}

model CapturedFrame {
  id          String   @id @default(cuid())
  cameraId    String   @map("camera_id")
  storagePath String   @map("storage_path")   // Supabase Storage path
  capturedAt  DateTime @default(now()) @map("captured_at")
  camera      Camera   @relation(fields: [cameraId], references: [id])
  violations  Violation[]
  @@map("captured_frames")
}

model Violation {
  id          String          @id @default(cuid())
  projectId   String          @map("project_id")
  frameId     String          @map("frame_id")
  taskId      String?         @map("task_id")
  description String
  severity    ViolationSeverity @default(WARNING)
  status      ViolationStatus @default(OPEN)
  swoPath     String?         @map("swo_path")   // generated PDF path
  detectedAt  DateTime        @default(now()) @map("detected_at")
  resolvedAt  DateTime?       @map("resolved_at")
  project     Project         @relation(fields: [projectId], references: [id])
  frame       CapturedFrame   @relation(fields: [frameId], references: [id])
  @@map("violations")
}

enum ViolationSeverity { WARNING CRITICAL }
enum ViolationStatus   { OPEN ACKNOWLEDGED RESOLVED }

model ProjectUser {
  id        String  @id @default(cuid())
  projectId String  @map("project_id")
  clerkId   String  @map("clerk_id")
  role      UserRole
  project   Project @relation(fields: [projectId], references: [id])
  @@unique([projectId, clerkId])
  @@map("project_users")
}

enum UserRole { OWNER FOREMAN SUBCONTRACTOR VIEWER }
```

---

### 1.3 — Schedule Parser (`src/scheduler/`)

Build a parser that accepts three input formats and outputs a normalized dependency graph.

**File: `src/scheduler/types.ts`**
```typescript
export interface RawTask {
  externalId: string;
  name: string;
  tradeType: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  predecessorIds: string[];  // externalIds of predecessor tasks
}

export interface ParsedSchedule {
  tasks: RawTask[];
  projectName: string;
  startDate: Date;
  endDate: Date;
}
```

**File: `src/scheduler/parsers/gantt-csv-parser.ts`**
Parse CSV with columns: `id, name, trade, start, end, predecessors`
- `predecessors` is a semicolon-separated list of IDs: `"T001;T003"`
- Dates in `YYYY-MM-DD` format
- Validate with Zod before returning

**File: `src/scheduler/parsers/ms-project-xml-parser.ts`**
Parse MS Project XML format:
- Extract `<Task>` elements with `<UID>`, `<Name>`, `<Start>`, `<Finish>`
- Extract `<Dependency>` elements for predecessor links
- Use `fast-xml-parser`

**File: `src/scheduler/parsers/json-parser.ts`**
Accept the normalized `ParsedSchedule` JSON directly (for API clients).

**File: `src/scheduler/dependency-graph.ts`**
```typescript
// Build a DAG and compute:
// 1. topologicalSort(): Task[] in execution order
// 2. getHotZoneTasks(date: Date): RawTask[] — tasks whose window includes today
// 3. getBlockedTasks(completedIds: string[]): string[] — tasks blocked by incomplete predecessors
// 4. detectCycles(): boolean — throw if schedule has circular dependencies
```

Use a simple adjacency list. Export pure functions (no class).

**File: `src/scheduler/hot-zone-engine.ts`**
```typescript
/**
 * Given today's date and the dependency graph, compute which zones
 * are "hot" (approved for work today) vs "grey" (not yet / already done).
 *
 * Returns: HotZoneComputation with zoneIds[], reasoning string per zone
 */
export async function computeHotZones(
  projectId: string,
  date: Date,
  db: PrismaClient
): Promise<HotZoneComputation>
```

Logic:
1. Load all tasks for the project with their zone assignments
2. Filter to tasks whose `scheduledStart <= date <= scheduledEnd`
3. Check predecessor completion status
4. Zones with unblocked in-progress tasks → HOT
5. Persist to `HotZone` table (upsert by zoneId + date)

---

### 1.4 — Repository Layer (`src/<domain>/repository.ts`)

Create a repository for each domain. Repositories are the ONLY layer that calls Prisma.

**`src/projects/repository.ts`** — CRUD for Project, ProjectUser
**`src/tasks/repository.ts`** — CRUD for Task, TaskDependency
**`src/zones/repository.ts`** — CRUD for Zone, HotZone
**`src/cameras/repository.ts`** — CRUD for Camera
**`src/violations/repository.ts`** — CRUD for Violation

Each repository must export typed functions — no raw Prisma calls in routes.

---

### 1.5 — Fastify API (`src/api/`)

**File: `src/api/server.ts`**
- Register `@fastify/cors`, `@fastify/jwt`, `@fastify/multipart`
- Add a global error handler that formats errors as `{ code, message, context }`
- Add `GET /health` → `{ status: "ok", version: "1.0.0", timestamp }`

**Routes to implement:**

```
Projects:
  POST   /projects                  → create project
  GET    /projects                  → list (paginated, cursor-based)
  GET    /projects/:id              → get with tasks + zones + cameras
  PATCH  /projects/:id              → update name/dates
  DELETE /projects/:id              → soft delete

Schedule Upload:
  POST   /projects/:id/schedule     → upload CSV/XML/JSON, parse, persist tasks + deps
  GET    /projects/:id/schedule     → get task list with dependency map

Zones:
  POST   /projects/:id/zones        → create zone with bounding box
  GET    /projects/:id/zones        → list zones
  PATCH  /projects/:id/zones/:zoneId → update
  DELETE /projects/:id/zones/:zoneId → delete

Hot Zones:
  POST   /projects/:id/hot-zones/compute  → run hot-zone engine for a date
  GET    /projects/:id/hot-zones          → get hot zones for today (or ?date=)

Cameras:
  POST   /projects/:id/cameras      → register camera (rtsp url + zone)
  GET    /projects/:id/cameras      → list
  DELETE /projects/:id/cameras/:cameraId

Violations:
  GET    /projects/:id/violations   → list (filter by status/severity/date)
  PATCH  /projects/:id/violations/:vId → update status
```

All routes:
- Validate request body with Zod schemas
- Require JWT auth (middleware, skip `/health`)
- Return proper HTTP status codes
- Use repository functions — never Prisma directly

---

### 1.6 — Seed Data (`prisma/seed.ts`)

Create a realistic seed:
- 1 Project: "Addis Tower — Block C"
- 3 Zones: "Ground Floor East", "Ground Floor West", "Level 1 Core"
- 8 Tasks with dependencies:
  - T001: Site Clearance (no deps)
  - T002: Foundation Excavation (deps: T001)
  - T003: Rebar Installation (deps: T002)
  - T004: Foundation Pour (deps: T003)
  - T005: Ground Floor Slab (deps: T004)
  - T006: Electrical Conduit — GF (deps: T005)
  - T007: Plumbing Rough-In — GF (deps: T005) ← same predecessor as T006, NOT T006!
  - T008: Wall Framing (deps: T006, T007)
- 2 Cameras assigned to "Ground Floor East"
- Run `hot-zone-engine` for today's date so the seed has live data

---

### 1.7 — Tests

Write Vitest unit tests for:
- `gantt-csv-parser.ts` — valid CSV, missing columns, bad dates
- `dependency-graph.ts` — topological sort, cycle detection, getBlockedTasks
- `hot-zone-engine.ts` — mock Prisma, verify correct zones flagged
- Each repository function — use an in-memory mock or test DB

---

### 1.8 — Environment Variables (`.env.example`)

```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/construction_enforcement"

# Auth
CLERK_SECRET_KEY="sk_test_..."
CLERK_PUBLISHABLE_KEY="pk_test_..."

# Storage
SUPABASE_URL="https://xxxx.supabase.co"
SUPABASE_SERVICE_KEY="eyJ..."

# Alerts (Phase 2)
TWILIO_ACCOUNT_SID=""
TWILIO_AUTH_TOKEN=""
TWILIO_FROM_NUMBER=""

# App
PORT=3000
NODE_ENV=development
LOG_LEVEL=info
```

---

## Acceptance Criteria — Phase 1 Done When:

- [ ] `docker compose up` starts Postgres successfully
- [ ] `npm run db:migrate` runs without errors
- [ ] `npm run db:seed` populates the DB with realistic data
- [ ] `GET /health` returns 200
- [ ] `POST /projects/:id/schedule` accepts a Gantt CSV and stores tasks + deps
- [ ] `POST /projects/:id/hot-zones/compute` returns the correct hot zones for today
- [ ] `npm test` passes all unit tests
- [ ] `npm run build` compiles TypeScript with no errors

## Git Tag After Completion:
```bash
git add .
git commit -m "feat(phase1): backend API, schedule parser, hot-zone engine"
git tag -a v1-phase1 -m "Phase 1 complete"
git push origin main --tags
```
