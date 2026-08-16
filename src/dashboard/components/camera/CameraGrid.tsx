"use client";

import type { Camera } from "@/lib/api-client";
import { CameraFeed } from "@/components/camera/CameraFeed";

/**
 * Responsive grid of site camera cards.
 */
export function CameraGrid({
  projectId,
  cameras,
  onChanged,
}: {
  projectId: string;
  cameras: Camera[];
  onChanged?: () => void;
}) {
  if (cameras.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--bg-border)] bg-[var(--bg-surface)] px-4 py-10 text-center text-sm text-[var(--text-muted)]">
        No cameras registered. Add a DEMO or LIVE camera to begin monitoring.
      </p>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cameras.map((camera) => (
        <CameraFeed
          key={camera.id}
          projectId={projectId}
          camera={camera}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}
