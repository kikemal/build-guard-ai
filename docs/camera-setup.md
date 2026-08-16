# Camera Setup — BuildGuard AI

Production-style construction camera monitoring: RTSP ingest, MediaMTX playback, DEMO mode without a physical IP camera, and AI frame sampling into the Sequence Engine.

## Architecture

```
IP Camera (or DEMO fixture)
        │
        ▼
      RTSP / demo://
        │
   ┌────┴────┐
   ▼         ▼
MediaMTX   AI Worker (1 FPS default)
   │         │
   ▼         ▼
WebRTC/HLS  Frame → YOLO/DemoVision → Sequence Engine → Violation + Evidence
   │
   ▼
BuildGuard Dashboard (never receives RTSP)
```

## Environment

Copy from `.env.example`:

```env
LIVE_RTSP_CAM1=
LIVE_RTSP_CAM2=

MEDIAMTX_HOST=localhost
MEDIAMTX_WEBRTC_PORT=8889
MEDIAMTX_HLS_PORT=8888

AI_FRAME_SAMPLE_FPS=1
CAMERA_POLL_INTERVAL_SEC=1
ENABLE_CAMERA_SCHEDULER=false
VISION_PROVIDER=demo
```

Never commit `.env` or real camera passwords.

## DEMO continuous video (required for hackathon)

Do **not** rely on JPEG polling for live monitoring.

```bash
# 1) Create fixtures/demo/site-loop.mp4 (animated construction still)
npm run stream:prepare

# 2) Start MediaMTX + publish continuous DEMO video to cam-b3 / cam-c2
#    (downloads mediamtx.exe into tools/mediamtx on first run if missing;
#     falls back to FFmpeg → API /streams HLS if MediaMTX binary is absent)
npm run stream:demo
```

Playback URLs (browser-safe, no RTSP):

- WebRTC WHEP: `http://localhost:8889/cam-b3/whep`
- HLS: `http://localhost:8888/cam-b3/index.m3u8`
- Fallback HLS (no MediaMTX): `http://localhost:3000/streams/cam-b3/index.m3u8`  
  (set `STREAM_PREFER_LOCAL_HLS=true`)

Then open Control Room or Cameras — `<video>` plays continuously with **● DEMO STREAM**.

AI snapshots remain on `GET /projects/:id/cameras/:cameraId/latest-frame` (separate from live video).

### Docker alternative (if Docker Desktop Linux engine is healthy)

```bash
npm run stream:prepare
docker compose --profile streaming --profile demo-stream up -d
```

## MediaMTX (optional live playback)

```bash
# Start MediaMTX
docker compose --profile streaming up -d mediamtx

# Optional: publish looping DEMO still into path cam-b3
docker compose --profile streaming --profile demo-stream up -d demo-stream
```

Config: [`deploy/mediamtx/mediamtx.yml`](../deploy/mediamtx/mediamtx.yml)

Replace path sources with real RTSP for production:

```yaml
paths:
  cam-b3:
    source: rtsp://user:pass@192.168.1.50:554/stream1
    sourceOnDemand: yes
```

Browser playback URLs (returned by API, no credentials):

- WebRTC: `http://localhost:8889/<streamPath>/`
- HLS: `http://localhost:8888/<streamPath>/index.m3u8`

## Real RTSP cameras

1. Set `LIVE_RTSP_CAM1` / `LIVE_RTSP_CAM2` in `.env`
2. `npm run setup:live` (applies URLs server-side; logs never print passwords)
3. `POST /cameras/:cameraId/test`
4. Optionally `ENABLE_CAMERA_SCHEDULER=true` for continuous 1 FPS sampling

## Camera API (no `/api` prefix)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/projects/:id/cameras` | Sanitized list (no RTSP) |
| POST | `/projects/:id/cameras` | Create (name, zone, RTSP/demo URL) |
| GET | `/cameras/:cameraId` | Public DTO |
| PATCH | `/cameras/:cameraId` | Update |
| DELETE | `/cameras/:cameraId` | Delete |
| POST | `/cameras/probe` | Test URL without saving |
| POST | `/cameras/:cameraId/test` | Connection test + persist status |
| GET | `/cameras/:cameraId/status` | Status / play URLs |
| POST | `/projects/:id/cameras/:cameraId/test-connection` | Alias |

Edge device config (`GET /devices/:id/config`) still receives RTSP (API-key only).

## AI frame sampling

Default **1 FPS** via `AI_FRAME_SAMPLE_FPS`. The camera scheduler maps this to `CAMERA_POLL_INTERVAL_SEC`. Do not run inference on every encoded video frame.

Pipeline: stream → sample → detector → Sequence Engine → evidence + violation.

## Control Room

- **LIVE CAMERAS** — status chips linking to Live View
- **HOT ZONE CAMERA** — cameras covering the active Hot Zone (e.g. B3)

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Unstyled dashboard | Ensure `@tailwind` directives in `src/dashboard/styles/globals.css` and restart Next |
| `vendor-chunks/@tanstack` error | Delete `src/dashboard/.next` and restart |
| Camera test offline (LIVE) | Check FFmpeg, RTSP reachability, auth |
| Camera test offline (DEMO) | Ensure `fixtures/demo/*.jpg` exist |
| No HLS video | Start MediaMTX; Live View still shows DEMO preview frames |
| RTSP visible in browser Network tab | Bug — public DTOs must omit `rtspUrl` |
| Sequence violation missing | Run `npm run demo` or trigger capture on Camera 01 (Zone B3) |

## Security checklist

- [ ] No RTSP URLs in browser JSON
- [ ] No passwords in logs (`setup:live` redacts)
- [ ] `.env` gitignored
- [ ] MediaMTX auth locked down outside local/dev
