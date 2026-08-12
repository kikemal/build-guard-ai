"use client";

import { useEffect, useState } from "react";

import type { Camera } from "@/lib/api-client";
import { API_BASE, apiFetch } from "@/lib/api-client";

export function CameraFeed({
  projectId,
  camera,
}: {
  projectId: string;
  camera: Camera;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const url = `${API_BASE}/projects/${projectId}/cameras/${camera.id}/latest-frame?t=${Date.now()}`;
        if (!cancelled) setSrc(url);
      } catch {
        if (!cancelled) setSrc(null);
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [projectId, camera.id]);

  async function handleTest() {
    const result = await apiFetch<{ ok: boolean }>(
      `/projects/${projectId}/cameras/${camera.id}/test-connection`,
      { method: "POST" }
    );
    setOnline(result.ok);
  }

  return (
    <div className="rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <div className="font-medium">{camera.label}</div>
          <div className="font-mono text-[10px] text-[var(--text-muted)]">
            {camera.id}
          </div>
        </div>
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            online === false
              ? "bg-[var(--violation)]"
              : online === true
                ? "bg-[var(--safe)]"
                : camera.isActive
                  ? "bg-[var(--hot-zone)]"
                  : "bg-[var(--text-muted)]"
          }`}
        />
      </div>
      <div className="mb-3 aspect-video overflow-hidden rounded bg-black">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={camera.label} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
            No frame
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => void handleTest()}
        className="rounded border border-[var(--bg-border)] px-2 py-1 text-xs text-[var(--accent)]"
      >
        Test Connection
      </button>
    </div>
  );
}
