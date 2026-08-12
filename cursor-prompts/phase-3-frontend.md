# Phase 3 — Web Dashboard + Mobile Foreman App
## Weeks 9–12 | Construction Sequence Enforcement System

> Paste this entire file into a new Cursor chat. Phases 1 and 2 must be complete.
> The backend API is running. Now we build the interfaces.

---

## Context

Phase 3 builds two interfaces:
1. **Web Dashboard** (Next.js 14 + Tailwind + shadcn/ui) — for project managers, 
   site supervisors, and stakeholders. Shows the live floor plan, Hot Zones, 
   violations, cameras, and reports.
2. **Mobile App** (React Native + Expo) — for foremen on-site. Shows today's Hot Zone,
   live alerts, and lets them acknowledge violations.

Design language: **industrial precision** — dark background, amber/yellow Hot Zone 
highlight, red violation alerts. Think a control room, not a SaaS dashboard.

---

## Tech Stack Additions

```json
{
  "dependencies": {
    "next": "14.2",
    "@clerk/nextjs": "^5.2",
    "react-query": "^5.45",
    "zustand": "^4.5",
    "react-konva": "^18.2",     
    "konva": "^9.3",             
    "recharts": "^2.12",
    "socket.io-client": "^4.7",
    "socket.io": "^4.7",        
    "expo": "^51",
    "expo-router": "^3.5",
    "@expo/vector-icons": "^14.0",
    "expo-notifications": "^0.28",
    "react-native-maps": "~1.14"
  }
}
```

---

## What to Build in Phase 3

### 3.1 — Backend: WebSocket Server (add to Phase 1 API)

**File: `src/api/websocket.ts`**
```typescript
/**
 * Socket.io server integrated with Fastify.
 * Events emitted to clients:
 *
 * Server → Client:
 *   "violation:new"    → { violation, zone, frame }
 *   "camera:frame"     → { cameraId, frameUrl, detections }
 *   "hotzone:updated"  → { projectId, hotZones }
 *   "stats:update"     → { stats }
 *
 * Client → Server:
 *   "subscribe:project" → { projectId }  (join project room)
 *   "violation:ack"     → { violationId } (acknowledge violation)
 */
export function initWebSocket(fastify: FastifyInstance): void
```

Emit `violation:new` from `processViolations()` in Phase 2.
Emit `stats:update` every 60 seconds from a cron job.

---

### 3.2 — Web Dashboard (`src/dashboard/`)

Create a Next.js 14 app using the App Router, co-located in `src/dashboard/`.

**Folder structure:**
```
src/dashboard/
├── app/
│   ├── layout.tsx              (ClerkProvider, QueryProvider, global styles)
│   ├── page.tsx                (redirect to /projects)
│   ├── sign-in/[[...sign-in]]/page.tsx
│   ├── sign-up/[[...sign-up]]/page.tsx
│   └── projects/
│       ├── page.tsx            (project list)
│       ├── new/page.tsx        (create project)
│       └── [id]/
│           ├── layout.tsx      (sidebar nav)
│           ├── page.tsx        (overview / live floor plan)
│           ├── schedule/page.tsx
│           ├── cameras/page.tsx
│           ├── violations/page.tsx
│           └── settings/page.tsx
├── components/
│   ├── floor-plan/
│   │   ├── FloorPlanCanvas.tsx     (react-konva)
│   │   ├── ZoneOverlay.tsx
│   │   └── HotZoneHighlight.tsx
│   ├── violation/
│   │   ├── ViolationCard.tsx
│   │   ├── ViolationList.tsx
│   │   └── ViolationModal.tsx      (shows frame + SWO download)
│   ├── camera/
│   │   ├── CameraGrid.tsx
│   │   └── CameraFeed.tsx          (polling latest frame img)
│   ├── schedule/
│   │   ├── GanttView.tsx
│   │   └── UploadScheduleDialog.tsx
│   └── shared/
│       ├── StatCard.tsx
│       ├── AlertBanner.tsx
│       └── PageHeader.tsx
├── hooks/
│   ├── useProject.ts
│   ├── useViolations.ts
│   ├── useHotZones.ts
│   └── useWebSocket.ts
├── lib/
│   ├── api-client.ts           (typed fetch wrapper hitting localhost:3000)
│   └── socket.ts
└── styles/
    └── globals.css
```

---

### 3.3 — Floor Plan Canvas (the centrepiece UI)

**Component: `FloorPlanCanvas.tsx`**

This is the most important screen. Build it using `react-konva`.

Features:
- Render the uploaded floor plan image as the canvas background
- Overlay each Zone as a semi-transparent rectangle
- Hot Zones → amber/yellow fill (`rgba(251,191,36,0.35)`) with pulsing border animation
- Grey Zones → dark grey fill (`rgba(100,100,100,0.2)`)
- Violation Zones → red fill (`rgba(239,68,68,0.45)`) with a flashing red border
- Each zone shows its label and today's scheduled trade in a small badge
- Clicking a zone opens a side panel showing:
  - Zone name + floor
  - Today's scheduled tasks with trade icons
  - Cameras assigned to zone (with latest frame thumbnail)
  - Recent violations for this zone

**State management (Zustand store):**
```typescript
interface FloorPlanStore {
  activeZoneId: string | null;
  setActiveZone: (id: string | null) => void;
  hotZones: HotZone[];
  violations: Violation[];    // real-time, updated via WebSocket
}
```

---

### 3.4 — Key Dashboard Pages

**Project Overview (`[id]/page.tsx`):**
- Top row: 4 stat cards (Open Violations | Cameras Online | Hot Zones Today | SWOs Issued)
- Main: FloorPlanCanvas (full width)
- Right sidebar: live violation feed (WebSocket), last 5 violations with severity badge
- Alert banner at top if any CRITICAL violation is unacknowledged

**Violations Page (`[id]/violations/page.tsx`):**
- Filterable table: date range, severity, status, zone, trade
- Each row expandable to show the annotated frame photo
- "Download SWO" button if swoPath exists
- "Acknowledge" button → PATCH /violations/:id → status: ACKNOWLEDGED
- Export to CSV button

**Cameras Page (`[id]/cameras/page.tsx`):**
- Grid of camera cards (2 or 3 columns)
- Each card: camera label, zone badge, live frame (polls `/cameras/:id/latest-frame` every 10s)
- Online/Offline indicator
- "Test Connection" button
- "Add Camera" modal → form for RTSP URL + zone assignment

**Schedule Page (`[id]/schedule/page.tsx`):**
- Upload zone: drag-and-drop CSV/XML/JSON, parse preview table before saving
- Task list with dependency visualization (simple tree view, not full Gantt)
- "Compute Hot Zones for Today" button → POST /hot-zones/compute → refresh canvas

---

### 3.5 — Design System

**Color tokens (globals.css):**
```css
:root {
  --bg-base:       #0d0f12;   /* near-black */
  --bg-surface:    #161920;   /* card background */
  --bg-border:     #252830;
  --hot-zone:      #fbbf24;   /* amber-400 — Hot Zone highlight */
  --violation:     #ef4444;   /* red-500 — violation */
  --safe:          #22c55e;   /* green-500 — OK / compliant */
  --text-primary:  #f1f5f9;
  --text-muted:    #64748b;
  --accent:        #f59e0b;   /* amber — primary interactive */
}
```

Typography: `Inter` for body, `JetBrains Mono` for IDs, codes, timestamps.

---

### 3.6 — Mobile App (`src/mobile/`)

React Native + Expo app for foremen on-site.

**Folder structure:**
```
src/mobile/
├── app/
│   ├── _layout.tsx         (Stack navigator, Clerk auth)
│   ├── index.tsx           (redirect to /projects)
│   ├── sign-in.tsx
│   └── projects/
│       ├── index.tsx       (project list)
│       └── [id]/
│           ├── _layout.tsx (tab navigator)
│           ├── index.tsx   (Hot Zone tab — THE MAIN SCREEN)
│           ├── alerts.tsx  (violation feed)
│           └── cameras.tsx (camera thumbnails)
├── components/
│   ├── HotZoneMap.tsx      (simplified zone view)
│   ├── ViolationAlert.tsx  (prominent alert card)
│   └── CameraThumb.tsx
├── hooks/
│   ├── useAlerts.ts
│   └── usePushNotifications.ts
└── services/
    └── api.ts
```

**Hot Zone Tab (main foreman screen):**
- Full-screen floor plan image (react-native-maps or react-native-svg overlay)
- Hot zones highlighted in amber
- Large banner at top: "TODAY'S HOT ZONE: Ground Floor East — ELECTRICAL"
- Bottom card: list of approved tasks for today with checkboxes (visual only)
- Floating red alert badge if unacknowledged violations exist

**Alerts Tab:**
- List of today's violations, sorted by time descending
- Each alert: red card, zone name, trade detected, time, photo thumbnail
- Tap → full-screen photo, violation details, "Acknowledge" button
- Pull-to-refresh

**Push Notifications:**
- On app start, register Expo push token and save to backend via:
  `PATCH /users/me → { fcmToken }`
- Handle foreground + background notifications

---

### 3.7 — Real-Time Violation Toast

When a `violation:new` WebSocket event arrives (web dashboard):
- Show a toast notification (top-right, red background)
- Toast content: "🚨 [Zone] — [Trade] work detected out of sequence"
- Auto-dismiss after 8 seconds; click opens violation detail
- If severity is CRITICAL: play a subtle alert sound + flash the page border red

When the mobile app receives a push notification:
- Navigate to the Alerts tab and highlight the new violation

---

### 3.8 — Tests

Write tests for:
- `useViolations.ts` — mock WebSocket, verify state updates
- `FloorPlanCanvas.tsx` — React Testing Library, zone click opens panel
- `api-client.ts` — mock fetch, verify typed responses
- Mobile `HotZoneMap.tsx` — renders correct zone count and highlights

---

## Acceptance Criteria — Phase 3 Done When:

- [ ] Dashboard loads at `http://localhost:3001` (Next.js dev server)
- [ ] Floor plan canvas shows zones; Hot Zones pulse amber; violations flash red
- [ ] Triggering a fake violation via API → dashboard updates in real-time (WebSocket)
- [ ] SWO PDF download works from the violations table
- [ ] Mobile app runs on Expo Go; Hot Zone tab shows today's data
- [ ] Mobile push notification received when violation fires
- [ ] All stat cards show correct numbers from the API
- [ ] `npm test` passes all tests (including Phase 1 + 2 tests)

## Git Tag After Completion:
```bash
git add .
git commit -m "feat(phase3): web dashboard (floor plan canvas), mobile foreman app, real-time alerts"
git tag -a v3-phase3 -m "Phase 3 complete"
git push origin main --tags
```
