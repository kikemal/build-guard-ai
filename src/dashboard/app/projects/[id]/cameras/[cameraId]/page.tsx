"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { LiveVideoPlayer } from "@/components/camera/LiveVideoPlayer";
import type { Camera, CameraConnectionTest } from "@/lib/api-client";
import { API_BASE, apiFetch } from "@/lib/api-client";

/**
 * Live camera view — continuous WebRTC/HLS video.
 * Snapshot endpoint remains available for AI/evidence (not used for live display).
 */
export default function CameraLiveViewPage() {
  const params = useParams<{ id: string; cameraId: string }>();
  const projectId = params.id;
  const cameraId = params.cameraId;
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [quality, setQuality] = useState<string>("—");
  const [playState, setPlayState] = useState("CONNECTING");

  const { data: camera, refetch } = useQuery({
    queryKey: ["camera", cameraId],
    queryFn: () => apiFetch<Camera>(`/cameras/${cameraId}`),
    enabled: Boolean(cameraId),
  });

  async function handleTest(): Promise<void> {
    try {
      const result = await apiFetch<CameraConnectionTest>(
        `/cameras/${cameraId}/test`,
        { method: "POST" }
      );
      setLatencyMs(result.latencyMs);
      setQuality(
        result.connected
          ? result.resolution
            ? `Good · ${result.resolution}`
            : "Good"
          : "Poor / offline"
      );
      await refetch();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Status check failed";
      setQuality(message);
    }
  }

  if (!camera) {
    return (
      <div className="rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]">
        Loading camera…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/projects/${projectId}/cameras`}
            className="text-xs text-[var(--text-muted)] hover:text-slate-200"
          >
            ← Site Cameras
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {camera.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span>
              Floor {camera.floor ?? "—"} · Zone {camera.zoneName ?? "—"}
            </span>
            <span className="font-mono uppercase tracking-wider">
              Playback: {playState}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`${API_BASE}/projects/${projectId}/cameras/${cameraId}/latest-frame`}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-xs"
          >
            Open AI snapshot
          </a>
          <button
            type="button"
            onClick={() => void handleTest()}
            className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-xs"
          >
            Refresh status
          </button>
        </div>
      </div>

      <LiveVideoPlayer
        cameraName={camera.name}
        sourceType={camera.sourceType}
        whepUrl={camera.whepUrl}
        hlsUrl={camera.hlsUrl}
        showControls
        onStateChange={(s) => setPlayState(s)}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <MetaCard label="Connection quality" value={quality} />
        <MetaCard
          label="Probe latency"
          value={latencyMs != null ? `${latencyMs} ms` : "—"}
        />
        <MetaCard
          label="Stream path"
          value={camera.streamPath ?? "—"}
        />
      </div>
    </div>
  );
}

function MetaCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div className="mt-1 text-sm text-slate-100">{value}</div>
    </div>
  );
}
