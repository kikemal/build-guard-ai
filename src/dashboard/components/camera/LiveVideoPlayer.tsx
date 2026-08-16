"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

export type LivePlaybackState =
  | "CONNECTING"
  | "LIVE"
  | "DEMO"
  | "DISCONNECTED"
  | "RECONNECTING"
  | "ERROR";

interface LiveVideoPlayerProps {
  cameraName: string;
  sourceType: "LIVE" | "DEMO";
  whepUrl?: string | null;
  hlsUrl?: string | null;
  className?: string;
  showControls?: boolean;
  muted?: boolean;
  onStateChange?: (state: LivePlaybackState) => void;
  onSwitchToDemo?: () => void;
}

/**
 * Continuous live video via MediaMTX WebRTC (WHEP) with HLS.js fallback.
 * Never plays RTSP. Snapshots remain on separate AI endpoints.
 */
export function LiveVideoPlayer({
  cameraName,
  sourceType,
  whepUrl,
  hlsUrl,
  className = "",
  showControls = true,
  muted = true,
  onStateChange,
  onSwitchToDemo,
}: LiveVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const [state, setState] = useState<LivePlaybackState>("CONNECTING");
  const [mode, setMode] = useState<"webrtc" | "hls" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(muted);
  const [reconnectKey, setReconnectKey] = useState(0);
  const attemptRef = useRef(0);

  function updateState(next: LivePlaybackState): void {
    setState(next);
    onStateChange?.(next);
  }

  useEffect(() => {
    let cancelled = false;

    async function connect(): Promise<void> {
      cleanupPlayers();
      if (cancelled) return;

      const connecting =
        attemptRef.current > 0 ? "RECONNECTING" : "CONNECTING";
      updateState(connecting);
      setError(null);

      if (whepUrl) {
        const ok = await tryWhep(whepUrl);
        if (cancelled) return;
        if (ok) {
          setMode("webrtc");
          updateState(sourceType === "DEMO" ? "DEMO" : "LIVE");
          attemptRef.current = 0;
          return;
        }
      }

      for (const candidate of buildHlsCandidates(hlsUrl)) {
        const ok = await tryHls(candidate);
        if (cancelled) return;
        if (ok) {
          setMode("hls");
          updateState(sourceType === "DEMO" ? "DEMO" : "LIVE");
          attemptRef.current = 0;
          return;
        }
      }

      updateState("DISCONNECTED");
      setError(
        sourceType === "DEMO"
          ? "DEMO stream offline — start npm run stream:demo"
          : "Live stream offline — check MediaMTX / RTSP"
      );
      scheduleReconnect();
    }

    async function tryWhep(url: string): Promise<boolean> {
      try {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        pcRef.current = pc;
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });

        const trackReady = new Promise<boolean>((resolve) => {
          const timer = window.setTimeout(() => resolve(false), 4000);
          pc.ontrack = (ev) => {
            const video = videoRef.current;
            if (!video) {
              window.clearTimeout(timer);
              resolve(false);
              return;
            }
            video.srcObject = ev.streams[0] ?? new MediaStream([ev.track]);
            void video.play().catch(() => undefined);
            window.clearTimeout(timer);
            resolve(true);
          };
        });

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc);

        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: pc.localDescription?.sdp ?? offer.sdp,
          signal: AbortSignal.timeout(2500),
        });

        if (!response.ok) {
          throw new Error(`WHEP ${response.status}`);
        }

        const answer = await response.text();
        await pc.setRemoteDescription({ type: "answer", sdp: answer });

        pc.onconnectionstatechange = () => {
          if (
            pc.connectionState === "failed" ||
            pc.connectionState === "disconnected" ||
            pc.connectionState === "closed"
          ) {
            updateState("DISCONNECTED");
            scheduleReconnect();
          }
        };

        const gotTrack = await trackReady;
        if (!gotTrack) {
          throw new Error("WHEP no media track");
        }
        return true;
      } catch {
        cleanupPeer();
        return false;
      }
    }

    async function tryHls(url: string): Promise<boolean> {
      const video = videoRef.current;
      if (!video) return false;

      try {
        // Quick reachability check before attaching player
        const probe = await fetch(url, {
          method: "GET",
          signal: AbortSignal.timeout(2500),
        });
        if (!probe.ok) return false;

        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.srcObject = null;
          video.src = url;
          await video.play();
          return true;
        }

        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: true,
            manifestLoadingMaxRetry: 2,
            levelLoadingMaxRetry: 2,
          });
          hlsRef.current = hls;
          hls.loadSource(url);
          hls.attachMedia(video);
          await new Promise<void>((resolve, reject) => {
            hls.on(Hls.Events.MANIFEST_PARSED, () => resolve());
            hls.on(Hls.Events.ERROR, (_e, data) => {
              if (data.fatal) reject(new Error(String(data.type)));
            });
            window.setTimeout(() => reject(new Error("HLS timeout")), 8000);
          });
          await video.play();
          return true;
        }
      } catch {
        cleanupHls();
        return false;
      }
      return false;
    }

    function scheduleReconnect(): void {
      if (cancelled) return;
      if (reconnectTimer.current) {
        window.clearTimeout(reconnectTimer.current);
      }
      attemptRef.current += 1;
      const delay = Math.min(10_000, 1500 * attemptRef.current);
      reconnectTimer.current = window.setTimeout(() => {
        updateState("RECONNECTING");
        void connect();
      }, delay);
    }

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer.current) {
        window.clearTimeout(reconnectTimer.current);
      }
      cleanupPlayers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whepUrl, hlsUrl, sourceType, reconnectKey]);

  function cleanupPeer(): void {
    pcRef.current?.close();
    pcRef.current = null;
  }

  function cleanupHls(): void {
    hlsRef.current?.destroy();
    hlsRef.current = null;
  }

  function cleanupPlayers(): void {
    cleanupPeer();
    cleanupHls();
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
      video.removeAttribute("src");
      video.load();
    }
  }

  function handleRetry(): void {
    attemptRef.current = 0;
    if (reconnectTimer.current) {
      window.clearTimeout(reconnectTimer.current);
    }
    setReconnectKey((k) => k + 1);
  }

  function toggleMute(): void {
    const video = videoRef.current;
    const next = !isMuted;
    setIsMuted(next);
    if (video) video.muted = next;
  }

  function toggleFullscreen(): void {
    const el = videoRef.current?.parentElement;
    if (el?.requestFullscreen) void el.requestFullscreen();
  }

  const badge =
    state === "DEMO"
      ? "● DEMO STREAM"
      : state === "LIVE"
        ? "● LIVE CAMERA"
        : state === "RECONNECTING"
          ? "↻ RECONNECTING"
          : state === "CONNECTING"
            ? "… CONNECTING"
            : "○ DISCONNECTED";

  const badgeClass =
    state === "DEMO"
      ? "text-amber-300 border-amber-500/40"
      : state === "LIVE"
        ? "text-[var(--safe)] border-emerald-500/40"
        : "text-[var(--text-muted)] border-[var(--bg-border)]";

  const statusText =
    state === "DEMO"
      ? "DEMO STREAM ACTIVE"
      : state === "LIVE"
        ? "LIVE CAMERA ACTIVE"
        : state === "RECONNECTING"
          ? "RECONNECTING…"
          : state === "CONNECTING"
            ? "CONNECTING…"
            : error ?? "Camera stream unavailable";

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[var(--bg-border)] bg-black ${className}`}
    >
      <video
        ref={videoRef}
        className="aspect-video w-full bg-black object-contain"
        autoPlay
        muted={isMuted}
        playsInline
        controls={showControls && (state === "LIVE" || state === "DEMO")}
      />

      {(state === "CONNECTING" ||
        state === "RECONNECTING" ||
        state === "DISCONNECTED" ||
        state === "ERROR") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-4 text-center">
          <div className="text-sm font-medium text-slate-100">{cameraName}</div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-slate-300">
            {statusText}
          </div>
          {(state === "DISCONNECTED" || state === "ERROR") && (
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleRetry}
                className="rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleRetry}
                className="rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              >
                Reconnect
              </button>
              {sourceType !== "DEMO" && onSwitchToDemo ? (
                <button
                  type="button"
                  onClick={onSwitchToDemo}
                  className="rounded-md border border-amber-500/40 bg-black/40 px-3 py-1.5 text-xs text-amber-200"
                >
                  Switch to Demo
                </button>
              ) : null}
            </div>
          )}
        </div>
      )}

      <div className="pointer-events-none absolute left-3 top-3">
        <span
          className={`rounded border bg-black/70 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${badgeClass}`}
        >
          {badge}
        </span>
      </div>

      {showControls ? (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 py-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
            {mode ? `${mode.toUpperCase()} · ${cameraName}` : cameraName}
          </span>
          <div className="pointer-events-auto flex gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="rounded border border-white/20 bg-black/50 px-2 py-1 text-xs"
            >
              {isMuted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded border border-white/20 bg-black/50 px-2 py-1 text-xs"
            >
              Fullscreen
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Builds ordered HLS URL candidates (MediaMTX then local API /streams).
 * @param primary - Primary HLS URL from API
 * @returns Candidate URLs
 */
function buildHlsCandidates(primary: string | null | undefined): string[] {
  const out: string[] = [];
  if (primary) out.push(primary);

  // Derive stream path and try local API HLS fallback
  try {
    if (primary) {
      const u = new URL(primary);
      const parts = u.pathname.split("/").filter(Boolean);
      const path = parts[0] ?? "";
      if (path) {
        const local = `http://localhost:3000/streams/${path}/index.m3u8`;
        if (!out.includes(local)) out.push(local);
      }
    }
  } catch {
    // ignore
  }
  return out;
}

/**
 * Waits until ICE gathering completes or times out.
 * @param pc - Peer connection
 */
async function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const check = (): void => {
      if (pc.iceGatheringState === "complete") {
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      }
    };
    pc.addEventListener("icegatheringstatechange", check);
    window.setTimeout(() => resolve(), 2000);
  });
}
