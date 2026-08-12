# Pilot Site Readiness Checklist

## Hardware
- [ ] Jetson Orin Nano (or Nano Super) purchased and flashed with JetPack 6
- [ ] Node.js 20 installed on Jetson (via NodeSource)
- [ ] YOLO ONNX model copied to Jetson: `/opt/enforcement/models/yolov8n.onnx`
- [ ] IP cameras (minimum 2) installed in Hot Zone — tested RTSP URLs
- [ ] Power-over-Ethernet switch (if cameras need PoE)
- [ ] 4G/LTE router for site internet (minimum 5 Mbps upload)
- [ ] UPS (uninterruptible power supply) for Jetson + network gear

## Software Setup
- [ ] Cloud API deployed and accessible via HTTPS
- [ ] Database migrated to latest schema (`npm run db:migrate`)
- [ ] Edge node registered: `POST /devices/register`
- [ ] Device `.env` configured with API keys and camera URLs
- [ ] `npm run start:edge` running and showing heartbeat logs

## Project Configuration
- [ ] Project created in dashboard
- [ ] Floor plan image uploaded (PNG or SVG, max 10 MB)
- [ ] All zones drawn on floor plan canvas
- [ ] Schedule uploaded (CSV or XML) and parsed correctly
- [ ] Hot Zone computed for site start date
- [ ] All cameras registered and tested (`POST /cameras/:id/test-connection`)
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

## Load Test Commands (optional)

```bash
npm i -g autocannon
autocannon -c 50 -d 30 http://localhost:3000/health
autocannon -c 20 -d 30 -m GET -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/projects/$PROJECT_ID/violations
```
