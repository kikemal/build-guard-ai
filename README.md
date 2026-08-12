# Construction Sequence Enforcement System

> An AI foreman that prevents construction rework before it happens.

Cameras watch the job site. A computer vision model detects what trade is working where.
If work happens out of sequence, the foreman gets an alert and a Stop Work Order 
with photo evidence is auto-generated — in seconds, not days.

---

## Quick Start

```bash
npm install
cp .env.example .env        # fill in your values
docker compose up -d        # start PostgreSQL
npm run db:migrate
npm run db:seed
npm run dev                 # API on http://localhost:3000
```

## Build with Cursor AI

Open `cursor-prompts/` and work through each phase:

| File | Phase | Weeks |
|---|---|---|
| `phase-1-backend.md` | API + Schedule Parser + Hot Zone Engine | 1–4 |
| `phase-2-vision.md` | Camera + YOLO + Violation Engine + Alerts | 5–8 |
| `phase-3-frontend.md` | Web Dashboard + Mobile App | 9–12 |
| `phase-4-pilot.md` | Edge Deploy + Offline Mode + Pilot | 13–16 |

See `prompt.md` for full system context.

## Stack

Node.js 20 · TypeScript · Fastify · PostgreSQL · Prisma · ONNX Runtime · 
Next.js 14 · React Native · Twilio · Firebase · Supabase · NVIDIA Jetson

**No Python anywhere.**

## Docs

- [`docs/business-model.md`](docs/business-model.md) — market research, financials, GTM
- [`docs/quick-reference.md`](docs/quick-reference.md) — one-page cheat sheet
