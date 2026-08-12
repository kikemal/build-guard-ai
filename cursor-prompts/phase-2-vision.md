# Phase 2 — Camera Ingestion + YOLO Vision + Violation Engine
## Weeks 5–8 | Construction Sequence Enforcement System

> Paste this entire file into a new Cursor chat. Phase 1 must be complete first.
> The DB schema, API, and seed data from Phase 1 are already in place.

---

## Context

Phase 2 adds the brain of the system:
1. **Camera Manager** — connects to RTSP streams, extracts frames on a schedule
2. **YOLO Inference Engine** — runs YOLOv8 via ONNX Runtime (Node.js) to detect materials
3. **Violation Engine** — compares detected materials to the Hot Zone plan, raises violations
4. **Alert System** — SMS via Twilio + push via FCM when a violation fires
5. **Stop Work Order Generator** — auto-generates a PDF with evidence when critical

No Python. ONNX Runtime has a Node.js binding: `onnxruntime-node`.

---

## New Dependencies (add to package.json)

```json
{
  "onnxruntime-node": "^1.18",
  "sharp": "^0.33",             
  "fluent-ffmpeg": "^2.1",
  "@ffmpeg-installer/ffmpeg": "^1.1",
  "twilio": "^5.2",
  "firebase-admin": "^12.2",
  "@supabase/supabase-js": "^2.43",
  "pdfkit": "^0.15",
  "node-cron": "^3.0",
  "@types/fluent-ffmpeg": "^2.1",
  "@types/pdfkit": "^0.13"
}
```

---

## What to Build in Phase 2

### 2.1 — YOLO Model Setup (`src/vision/model/`)

**IMPORTANT:** The YOLO model file is NOT included in the repo (too large for git).
Create a download script and document the setup.

**File: `src/vision/model/download-model.ts`**
```typescript
// Downloads YOLOv8n.onnx from a configured URL (Supabase Storage or HTTPS)
// Saves to: src/vision/model/yolov8n.onnx
// Verifies SHA256 checksum after download
// Run with: npm run model:download
```

**File: `src/vision/model/README.md`**
Document:
- Which YOLOv8 model variant to use (yolov8n = nano, fast for edge; yolov8m = medium, accurate)
- How to export from Ultralytics to ONNX: `yolo export model=yolov8n.pt format=onnx`
- COCO class IDs relevant to construction: list the 10-15 most useful ones
  (person, car, truck, but also: pipe, cable, concrete, rebar if using a fine-tuned model)
- Fine-tuning guidance: how to label construction-specific classes with Roboflow

**Construction Material Classes (COCO + custom):**
```typescript
// src/vision/model/classes.ts
export const CONSTRUCTION_CLASSES: Record<number, string> = {
  // COCO standard
  0:  "person",
  39: "bottle",       // use as proxy for small material container
  // Custom fine-tuned classes (IDs 80+)
  80: "rebar",
  81: "concrete_pour",
  82: "electrical_conduit",
  83: "plumbing_pipe",
  84: "drywall_panel",
  85: "scaffolding",
  86: "formwork",
  87: "masonry_block",
};

// Map class → trade type (for violation logic)
export const CLASS_TO_TRADE: Record<string, string> = {
  "rebar":              "CONCRETE",
  "concrete_pour":      "CONCRETE",
  "electrical_conduit": "ELECTRICAL",
  "plumbing_pipe":      "PLUMBING",
  "drywall_panel":      "DRYWALL",
  "scaffolding":        "GENERAL",
  "formwork":           "CONCRETE",
  "masonry_block":      "MASONRY",
};
```

---

### 2.2 — ONNX Inference Engine (`src/vision/inference.ts`)

```typescript
import * as ort from "onnxruntime-node";
import sharp from "sharp";

export interface Detection {
  classId: number;
  className: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number }; // normalized 0-1
}

/**
 * Load the YOLO model once at startup. Returns a session to pass to `runInference`.
 */
export async function loadModel(modelPath: string): Promise<ort.InferenceSession>

/**
 * Run inference on a single JPEG/PNG image buffer.
 * Pre-processes: resize to 640x640, normalize to [0,1], CHW layout.
 * Post-processes: NMS (IoU 0.45), confidence threshold 0.25.
 * Returns sorted detections, highest confidence first.
 */
export async function runInference(
  session: ort.InferenceSession,
  imageBuffer: Buffer
): Promise<Detection[]>

/**
 * Draw bounding boxes on an image for debug/evidence purposes.
 * Returns the annotated image as a Buffer (JPEG).
 */
export async function annotateImage(
  imageBuffer: Buffer,
  detections: Detection[]
): Promise<Buffer>
```

Pre-processing steps (implement in TypeScript using `sharp`):
1. Resize image to 640×640, padding letterbox style (keep aspect ratio, pad with grey)
2. Convert to Float32Array in CHW format: [1, 3, 640, 640]
3. Normalize: pixel / 255.0
4. Create `ort.Tensor` with shape `[1, 3, 640, 640]`

Post-processing:
1. YOLO output tensor shape: `[1, 84, 8400]` (for 80 COCO + 4 bbox classes)
2. Transpose to `[8400, 84]`
3. Filter by confidence > 0.25
4. Apply Non-Maximum Suppression (NMS) — implement from scratch in TS
5. Map class IDs to names from `CONSTRUCTION_CLASSES`

---

### 2.3 — Camera Manager (`src/camera/`)

**File: `src/camera/frame-extractor.ts`**
```typescript
/**
 * Connect to an RTSP camera stream and extract one frame every N seconds.
 * Uses fluent-ffmpeg to pull a single JPEG frame from the stream.
 * Saves frame to a temp buffer (does NOT write to disk directly).
 */
export async function extractFrame(rtspUrl: string): Promise<Buffer>

/**
 * Test RTSP connection — returns true if stream is reachable within 5s.
 */
export async function testConnection(rtspUrl: string): Promise<boolean>
```

Use FFmpeg command:
```
ffmpeg -rtsp_transport tcp -i <rtspUrl> -frames:v 1 -f image2pipe -vcodec mjpeg pipe:1
```

**File: `src/camera/camera-scheduler.ts`**
```typescript
/**
 * Cron-driven camera polling service.
 * Every 30 seconds (configurable via env CAMERA_POLL_INTERVAL_SEC):
 *   1. Load all active cameras from DB
 *   2. For each camera: extractFrame → runInference → checkViolation → save frame
 * Uses node-cron for scheduling.
 * Limits concurrent camera processing to MAX_CONCURRENT_CAMERAS (default: 4).
 */
export function startCameraScheduler(
  db: PrismaClient,
  session: ort.InferenceSession
): void
```

**File: `src/camera/frame-storage.ts`**
```typescript
/**
 * Upload a frame buffer to Supabase Storage.
 * Path format: projects/{projectId}/cameras/{cameraId}/{timestamp}.jpg
 * Returns the public URL.
 */
export async function storeFrame(
  projectId: string,
  cameraId: string,
  imageBuffer: Buffer
): Promise<string>
```

---

### 2.4 — Violation Engine (`src/vision/violation-engine.ts`)

This is the core enforcement logic.

```typescript
export interface ViolationCheck {
  cameraId: string;
  zoneId: string;
  detections: Detection[];
  frameStoragePath: string;
  capturedAt: Date;
}

export interface ViolationResult {
  hasViolation: boolean;
  violations: PendingViolation[];
}

export interface PendingViolation {
  description: string;
  severity: "WARNING" | "CRITICAL";
  detectedTrade: string;
  expectedTrades: string[];  // trades approved for this zone today
}

/**
 * Given detections from a camera, check against the current Hot Zone plan.
 *
 * Logic:
 * 1. Load today's HotZone for the camera's zone.
 * 2. Load the tasks scheduled for that zone today → extract approved trades.
 * 3. For each detection in CLASS_TO_TRADE:
 *    - If the detected trade is NOT in approved trades → VIOLATION
 *    - Severity: CRITICAL if the trade conflicts with an earlier-phase task
 *               WARNING if it's just unexpected / unscheduled
 * 4. Return all violations found.
 */
export async function checkViolations(
  check: ViolationCheck,
  db: PrismaClient
): Promise<ViolationResult>

/**
 * Persist violations to DB, trigger alerts, generate SWO if CRITICAL.
 */
export async function processViolations(
  result: ViolationResult,
  check: ViolationCheck,
  db: PrismaClient
): Promise<void>
```

---

### 2.5 — Alert System (`src/alerts/`)

**File: `src/alerts/sms.ts`**
```typescript
/**
 * Send SMS alert to project foremen via Twilio.
 * Message format:
 * "🚨 VIOLATION at [Project] Zone [Zone] — [Trade] work detected out of sequence.
 *  Photo: [url]. Reply STOP to silence for 1h."
 */
export async function sendViolationSMS(
  violation: Violation,
  foremenPhones: string[]
): Promise<void>
```

**File: `src/alerts/push.ts`**
```typescript
/**
 * Send push notification via Firebase Cloud Messaging.
 * Title: "Sequence Violation Detected"
 * Body: "[Zone]: [Trade] work is not scheduled for today"
 * Data payload: { violationId, projectId, severity, frameUrl }
 */
export async function sendViolationPush(
  violation: Violation,
  fcmTokens: string[]
): Promise<void>
```

**File: `src/alerts/cooldown.ts`**
```typescript
/**
 * In-memory cooldown tracker: prevents spam alerts.
 * After an alert is sent for a zone, suppress duplicate alerts for 
 * ALERT_COOLDOWN_MINUTES (default: 30).
 */
export function isOnCooldown(zoneId: string): boolean
export function startCooldown(zoneId: string): void
```

---

### 2.6 — Stop Work Order Generator (`src/alerts/swo-generator.ts`)

```typescript
/**
 * Generate a Stop Work Order PDF using pdfkit.
 * The PDF contains:
 *   - Header: Project name, date, time, SWO number (auto-incremented)
 *   - Section 1: Violation description
 *   - Section 2: Photo evidence (the annotated frame)
 *   - Section 3: Approved tasks for the zone today (from schedule)
 *   - Section 4: Detected unauthorized trade
 *   - Section 5: Instructions to foreman (stop work, call PM, sign below)
 *   - Signature block (empty, for physical or digital signature)
 *   - Footer: "Generated automatically by Construction Enforcement System"
 *
 * Saves PDF to Supabase Storage at: projects/{projectId}/swos/{swoId}.pdf
 * Updates the Violation record's swoPath field.
 *
 * Returns: Supabase public URL of the generated PDF
 */
export async function generateSWO(
  violation: Violation,
  annotatedFrameBuffer: Buffer,
  db: PrismaClient
): Promise<string>
```

---

### 2.7 — New API Routes (add to Phase 1 server)

```
Vision / Detection:
  GET  /projects/:id/cameras/:cameraId/latest-frame   → serve latest captured frame
  POST /projects/:id/cameras/:cameraId/test-connection → test RTSP reachability
  POST /projects/:id/cameras/:cameraId/trigger-capture → manual capture + inference

Violations:
  GET  /projects/:id/violations/:vId/swo               → download SWO PDF
  POST /projects/:id/violations/:vId/acknowledge        → mark acknowledged, add notes

Stats (for dashboard):
  GET  /projects/:id/stats → {
    totalViolations, openViolations, 
    violationsByTrade, violationsThisWeek,
    camerasOnline, hotZoneCount
  }
```

---

### 2.8 — Full Pipeline Integration

**File: `src/pipeline.ts`**
```typescript
/**
 * The complete inference pipeline for one camera frame:
 *
 * extractFrame(camera.rtspUrl)
 *   → storeFrame(...)                    → framePath
 *   → runInference(session, buffer)       → detections
 *   → annotateImage(buffer, detections)  → annotatedBuffer
 *   → checkViolations(...)              → result
 *   → if result.hasViolation:
 *       processViolations(...)
 *       if CRITICAL: generateSWO(...)
 *       sendViolationSMS(...)
 *       sendViolationPush(...)
 *
 * Runs for all active cameras via camera-scheduler.ts
 */
export async function runPipeline(
  camera: Camera,
  session: ort.InferenceSession,
  db: PrismaClient
): Promise<void>
```

---

### 2.9 — Tests

Write Vitest unit tests for:
- `inference.ts` — mock ort session, test pre/post processing
- `violation-engine.ts` — mock DB, test all violation/no-violation scenarios
- `swo-generator.ts` — mock DB, verify PDF is produced with correct sections
- `sms.ts` / `push.ts` — mock Twilio/FCM, verify message format
- `cooldown.ts` — verify cooldown window logic

---

## Acceptance Criteria — Phase 2 Done When:

- [ ] `npm run model:download` fetches and verifies the ONNX model
- [ ] `runInference` detects at least 3 classes correctly on a test construction image
- [ ] `extractFrame` returns a JPEG buffer from a test RTSP URL (use VLC to serve one locally)
- [ ] Feeding a frame of "plumbing pipe" in a zone with only "ELECTRICAL" scheduled → violation fires
- [ ] SMS and push alerts have correct content (check Twilio logs + FCM)
- [ ] SWO PDF is generated and accessible via Supabase Storage URL
- [ ] `GET /projects/:id/stats` returns correct numbers
- [ ] `npm test` — all Phase 1 + Phase 2 tests pass
- [ ] `npm run build` compiles with no errors

## Git Tag After Completion:
```bash
git add .
git commit -m "feat(phase2): camera ingestion, YOLO inference, violation engine, alerts, SWO"
git tag -a v2-phase2 -m "Phase 2 complete"
git push origin main --tags
```
