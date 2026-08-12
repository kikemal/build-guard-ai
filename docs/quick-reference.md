# Construction Enforcement System — Quick Reference

## Stack at a Glance
| Layer | Tech | Why |
|---|---|---|
| API | Node.js 20 + Fastify + TypeScript | Fast, typed, ESM |
| DB | PostgreSQL 16 + Prisma | Relational, migrations, type-safe |
| Vision | ONNX Runtime (Node.js) + YOLOv8 | No Python needed |
| Cameras | RTSP + FFmpeg + fluent-ffmpeg | Works with any IP camera |
| Dashboard | Next.js 14 + Tailwind + shadcn/ui | SSR + live canvas |
| Mobile | React Native + Expo | iOS + Android from one codebase |
| Edge | NVIDIA Jetson Orin Nano | 40 TOPS, runs offline, $250-500 |
| Alerts | Twilio SMS + Firebase FCM | Reliable, cheap per alert |
| Auth | Clerk | Multi-org, JWT, easy |
| Storage | Supabase Storage | Evidence frames + SWO PDFs |
| SWO PDF | pdfkit | Node.js native PDF generation |

---

## Key Domain Terms
| Term | Definition |
|---|---|
| Hot Zone | Floor-plan area approved for work TODAY |
| Grey Zone | Area that is off-limits today (future or already done) |
| Sequence Task | One node in the project's dependency graph |
| Dependency | "Task B cannot start until Task A is COMPLETED" |
| Violation | AI detected a trade working in a non-approved zone/order |
| SWO | Stop Work Order — auto-generated PDF with photo evidence |

---

## Build Phases (Weeks)
```
Phase 1 (Wks 1–4):  Backend API + DB + Schedule Parser + Hot Zone Engine
Phase 2 (Wks 5–8):  Camera ingestion + YOLO inference + Violation engine + Alerts + SWO
Phase 3 (Wks 9–12): Web dashboard (floor plan canvas) + Mobile foreman app
Phase 4 (Wks 13–16): Edge deploy (Jetson) + Offline mode + Multi-tenant + Pilot
```

---

## Financial Snapshot
| | Year 1 | Year 3 | Year 5 |
|---|---|---|---|
| Customers | 3 | 50 | 250 |
| Revenue | $79k | $1.3M | $6.25M |
| Margin (SaaS) | 85% | 85% | 85% |

SaaS pricing: $500 / $1,500 / $5,000+ per month

---

## Competitive Edge
1. **Proactive** — stops violations before work starts (competitors are reactive)
2. **Physical proof** — camera evidence, not self-reporting
3. **Edge-capable** — works without internet on Jetson
4. **No Python** — single TS runtime, easier to maintain and deploy

---

## How to Start Building
```bash
git clone <your-repo-url>
cd construction-enforcement
npm install
cp .env.example .env        # fill in your values
docker compose up -d        # start PostgreSQL
npm run db:migrate          # run Prisma migrations
npm run db:seed             # seed test data
npm run dev                 # start Fastify API on :3000
```
Then open `cursor-prompts/phase-1-backend.md` in Cursor and paste it into a new chat.

---

## Cursor Usage Cheatsheet
1. Open repo in Cursor
2. Cursor auto-loads `.cursor/rules/` — your coding standards are active
3. Open `cursor-prompts/phase-X.md` for the current phase
4. CMD+L → new chat → paste entire phase file
5. Review each file Cursor creates; commit after each major module
6. Move to next phase only after all acceptance criteria are checked

---

## Hardware Shopping List (per site)
| Item | Source | Price |
|---|---|---|
| Jetson Orin Nano Dev Kit | Arrow / Seeed Studio | ~$500 |
| 4× IP cameras (PoE, outdoor) | AliExpress / Dahua | ~$300 |
| PoE switch (8-port) | TP-Link | ~$60 |
| 4G/LTE router | Huawei / Mikrotik | ~$120 |
| UPS (small) | APC | ~$80 |
| **Total hardware / site** | | **~$1,060** |
| **Price to customer** | | **$2,500 (136% margin)** |
