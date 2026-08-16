#!/usr/bin/env sh
# Publishes a looping DEMO MP4 into MediaMTX as continuous H.264 video.
set -eu

MTX_RTSP="${MEDIAMTX_RTSP_URL:-rtsp://127.0.0.1:8554}"
DEMO_FILE="${DEMO_VIDEO_FILE:-/fixtures/demo/site-loop.mp4}"
PATH_NAME="${DEMO_STREAM_PATH:-cam-b3}"

# Prefer MP4; fall back to JPEG loop if MP4 missing
if [ ! -f "$DEMO_FILE" ]; then
  DEMO_FILE="${DEMO_JPEG_FILE:-/fixtures/demo/violation-drywall.jpg}"
  echo "Publishing DEMO still-as-video ${DEMO_FILE} → ${MTX_RTSP}/${PATH_NAME}"
  exec ffmpeg -hide_banner -loglevel warning -re -stream_loop -1 -loop 1 -i "$DEMO_FILE" \
    -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=15,format=yuv420p" \
    -c:v libx264 -preset ultrafast -tune zerolatency -g 30 -keyint_min 30 \
    -f rtsp -rtsp_transport tcp "${MTX_RTSP}/${PATH_NAME}"
fi

echo "Publishing DEMO video ${DEMO_FILE} → ${MTX_RTSP}/${PATH_NAME}"
exec ffmpeg -hide_banner -loglevel warning -re -stream_loop -1 -i "$DEMO_FILE" \
  -an -c:v libx264 -preset ultrafast -tune zerolatency -pix_fmt yuv420p -g 30 \
  -f rtsp -rtsp_transport tcp "${MTX_RTSP}/${PATH_NAME}"
