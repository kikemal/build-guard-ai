"use client";

import Link from "next/link";
import { useState } from "react";

import { LiveVideoPlayer } from "@/components/camera/LiveVideoPlayer";
import type { Camera, CameraConnectionTest } from "@/lib/api-client";
import { apiFetch } from "@/lib/api-client";

/**
 * Camera monitoring card with continuous MediaMTX video (not JPEG polling).
 * Snapshots remain available via latest-frame for AI/evidence.
 */
export function CameraFeed({
  projectId,
  camera,
  onChanged,
}: {
  projectId: string;
  camera: Camera;
  onChanged?: () => void;
}) {
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [status, setStatus] = useState(camera.status);

  async function handleTest() {
    setTesting(true);
    setTestMsg(null);
    try {
      const result = await apiFetch<CameraConnectionTest>(
        `/cameras/${camera.id}/test`,
        { method: "POST" }
      );
      setStatus(result.status as Camera["status"]);
      setTestMsg(
        result.connected
          ? `Connected${result.resolution ? ` · ${result.resolution}` : ""}${
              result.latencyMs != null ? ` · ${result.latencyMs}ms` : ""
            }`
          : result.error ?? "Offline"
      );
      onChanged?.();
    } catch (err) {
      setTestMsg(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTesting(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete ${camera.name}?`)) return;
    await apiFetch(`/cameras/${camera.id}`, { method: "DELETE" });
    onChanged?.();
  }

  return (
    <article className="overflow-hidden rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--bg-border)] px-4 py-2.5">
        <h3 className="text-sm font-semibold tracking-tight text-slate-50">
          {camera.name}
        </h3>
        <span
          className={`font-mono text-[10px] uppercase tracking-wider ${
            camera.sourceType === "DEMO"
              ? "text-amber-300"
              : status === "ONLINE"
                ? "text-[var(--safe)]"
                : "text-[var(--violation)]"
          }`}
        >
          {camera.sourceType === "DEMO" ? "● DEMO" : `● ${status}`}
        </span>
      </div>

      <LiveVideoPlayer
        cameraName={camera.name}
        sourceType={camera.sourceType}
        whepUrl={camera.whepUrl}
        hlsUrl={camera.hlsUrl}
        showControls={false}
        className="rounded-none border-0"
      />

      <div className="space-y-3 p-4">
        <p className="text-xs text-[var(--text-muted)]">
          Floor {camera.floor ?? "—"} · Zone {camera.zoneName ?? "—"}
        </p>
        <p className="text-[11px] text-slate-300">
          AI Monitoring:{" "}
          <span className="font-medium text-[var(--safe)]">ACTIVE</span>
          <span className="text-[var(--text-muted)]">
            {" "}
            (snapshots separate from live video)
          </span>
        </p>

        <dl className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-muted)]">
          <div>
            <dt className="uppercase tracking-wider">Stream source</dt>
            <dd className="mt-0.5 font-mono text-slate-200">
              {camera.sourceType === "DEMO"
                ? "DEMO · MediaMTX"
                : camera.streamPath ?? "MediaMTX"}
            </dd>
          </div>
          <div>
            <dt className="uppercase tracking-wider">Last seen</dt>
            <dd className="mt-0.5 text-slate-200">
              {camera.lastSeenAt
                ? new Date(camera.lastSeenAt).toLocaleString()
                : "—"}
            </dd>
          </div>
        </dl>

        {testMsg ? <p className="text-xs text-slate-300">{testMsg}</p> : null}

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/projects/${projectId}/cameras/${camera.id}`}
            className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black"
          >
            Open Live View
          </Link>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="rounded-md border border-[var(--bg-border)] px-3 py-1.5 text-xs"
          >
            {testing ? "Testing…" : "Test Connection"}
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="rounded-md border border-[var(--violation)]/40 px-3 py-1.5 text-xs text-red-200"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
