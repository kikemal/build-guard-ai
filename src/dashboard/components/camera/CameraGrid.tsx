"use client";

import type { Camera } from "@/lib/api-client";
import { CameraFeed } from "@/components/camera/CameraFeed";

export function CameraGrid({
  projectId,
  cameras,
}: {
  projectId: string;
  cameras: Camera[];
}) {
  if (cameras.length === 0) {
    return <p className="text-sm text-[var(--text-muted)]">No cameras registered.</p>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cameras.map((camera) => (
        <CameraFeed key={camera.id} projectId={projectId} camera={camera} />
      ))}
    </div>
  );
}
