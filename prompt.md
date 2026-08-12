# Construction Sequence Enforcement System — Master Prompt

## What This System Does

A **proactive AI foreman** that prevents construction rework before it happens.

It ingests a project's schedule (Gantt / IFC / PDF) and floor plan, builds a
dependency map, then uses cheap scaffolding cameras + computer vision to verify
that field work matches the approved sequence — alerting the foreman's phone
instantly when it detects an out-of-order task, and auto-generating a Stop Work
Order with photographic evidence if ignored.

## Why It Exists

30–50 % of construction delays are caused by sequence violations (e.g., an
electrician installs conduit, then a plumber tears it out to run pipes that
should have come first). Current tools log the problem *after* the damage is
done. This system stops it *before* any work begins.

---

## Tech Stack (NO Python anywhere)

| Layer | Technology |
|---|---|
| API / Backend | Node.js 20 + TypeScript + Fastify |
| Database | PostgreSQL 16 + Prisma ORM |
| Vision Inference | ONNX Runtime (Node.js binding) — runs YOLOv8 exported model |
| Camera Streaming | RTSP → FFmpeg → frame extraction (Node.js child_process) |
| Schedule Parser | Bespoke TS parser for Gantt CSV / MS Project XML / JSON |
| Alerts | Twilio SMS + Firebase Cloud Messaging (mobile push) |
| Web Dashboard | Next.js 14 (App Router) + Tailwind CSS + shadcn/ui |
| Mobile App | React Native (Expo) |
| Edge Device | NVIDIA Jetson Orin Nano — Node.js + onnxruntime-node |
| Auth | Clerk (JWT) |
| File Storage | Supabase Storage (evidence photos) |
| Deployment | Docker Compose (self-hosted) / Railway (cloud) |

---

## Repository Layout

```
construction-enforcement/
├── prompt.md                    ← YOU ARE HERE (master AI context)
├── .cursor/
│   └── rules/
│       ├── architecture.mdc     ← global code rules for Cursor
│       ├── typescript.mdc       ← TS style rules
│       ├── database.mdc         ← Prisma / SQL rules
│       └── git-workflow.mdc     ← commit & branching rules
├── cursor-prompts/
│   ├── phase-1-backend.md       ← Weeks 1-4: API + schedule parser
│   ├── phase-2-vision.md        ← Weeks 5-8: Camera + YOLO + violation engine
│   ├── phase-3-frontend.md      ← Weeks 9-12: Dashboard + mobile app
│   └── phase-4-pilot.md         ← Weeks 13-16: Hardening + pilot readiness
├── docs/
│   ├── business-model.md
│   ├── database-schema.md
│   └── api-spec.md
├── src/
│   ├── api/                     ← Fastify routes
│   ├── camera/                  ← RTSP ingestion, frame capture
│   ├── vision/                  ← ONNX inference, violation logic
│   ├── scheduler/               ← Schedule parsing, Hot Zone computation
│   ├── alerts/                  ← SMS + push notifications
│   └── dashboard/               ← Next.js app (co-located)
├── prisma/
│   └── schema.prisma
├── docker-compose.yml
├── package.json
└── tsconfig.json
```

---

## Core Domain Concepts

| Term | Meaning |
|---|---|
| **Hot Zone** | The single floor-plan area approved for work today |
| **Sequence Task** | One node in the dependency graph (e.g., "pour slab") |
| **Violation** | AI detects work in a non-Hot-Zone area or wrong material |
| **Stop Work Order (SWO)** | Auto-generated PDF with timestamp + photo evidence |
| **Dependency Graph** | DAG of tasks; each edge = "B cannot start before A is done" |

---

## Build Phases

| Phase | Weeks | Deliverable |
|---|---|---|
| 1 — Backend | 1–4 | REST API, DB, schedule parser, Hot Zone engine |
| 2 — Vision | 5–8 | Camera feed, YOLO inference, violation detection, alerts |
| 3 — Frontend | 9–12 | Web dashboard, mobile foreman app |
| 4 — Pilot | 13–16 | Edge device deploy, hardening, real-site pilot |

---

## How to Use This Repo with Cursor

1. Open the repo root in Cursor.
2. Cursor will auto-load `.cursor/rules/` — your code style is set.
3. Open the prompt for the current phase in `cursor-prompts/`.
4. Copy the entire file and paste it into a new Cursor chat.
5. Let Cursor build. Review, commit, move to next phase.

> **Rule:** Never skip a phase prompt. Each phase assumes the previous
> phase's output exists and builds on top of it.
