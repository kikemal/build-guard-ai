"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { AddCameraModal } from "@/components/camera/AddCameraModal";
import { CameraGrid } from "@/components/camera/CameraGrid";
import type { Camera } from "@/lib/api-client";
import { apiFetch } from "@/lib/api-client";
import { useProject } from "@/hooks/useProject";

export default function CamerasPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const { data: project, refetch: refetchProject } = useProject(projectId);
  const [open, setOpen] = useState(false);

  const {
    data: cameraPage,
    refetch,
    isLoading,
  } = useQuery({
    queryKey: ["cameras", projectId],
    queryFn: () =>
      apiFetch<{ items: Camera[] }>(`/projects/${projectId}/cameras`),
    enabled: Boolean(projectId),
  });

  async function refresh() {
    await Promise.all([refetch(), refetchProject()]);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--bg-border)] pb-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
            Site Operations
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
            Site Cameras
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
            Monitor live construction activity across project zones. DEMO
            streams are labeled explicitly and do not require a physical IP
            camera.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black"
        >
          + Add Camera
        </button>
      </header>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-xl bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : (
        <CameraGrid
          projectId={projectId}
          cameras={cameraPage?.items ?? project?.cameras ?? []}
          onChanged={() => void refresh()}
        />
      )}

      <AddCameraModal
        projectId={projectId}
        zones={project?.zones ?? []}
        open={open}
        onClose={() => setOpen(false)}
        onCreated={() => void refresh()}
      />
    </div>
  );
}
