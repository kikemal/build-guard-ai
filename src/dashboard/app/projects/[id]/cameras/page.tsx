"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

import { CameraGrid } from "@/components/camera/CameraGrid";
import { PageHeader } from "@/components/shared/PageHeader";
import { useProject } from "@/hooks/useProject";
import { apiFetch } from "@/lib/api-client";

export default function CamerasPage() {
  const params = useParams<{ id: string }>();
  const { data: project, refetch } = useProject(params.id);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addCamera(formData: FormData) {
    setError(null);
    try {
      await apiFetch(`/projects/${params.id}/cameras`, {
        method: "POST",
        body: JSON.stringify({
          label: String(formData.get("label") ?? ""),
          rtspUrl: String(formData.get("rtspUrl") ?? ""),
          zoneId: String(formData.get("zoneId") ?? ""),
        }),
      });
      setOpen(false);
      await refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <div>
      <PageHeader
        title="Cameras"
        subtitle="Live frames poll every 10s"
        actions={
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded bg-[var(--accent)] px-3 py-2 text-sm font-medium text-black"
          >
            Add Camera
          </button>
        }
      />
      <CameraGrid projectId={params.id} cameras={project?.cameras ?? []} />

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            action={addCamera}
            className="w-full max-w-md space-y-3 rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-5"
          >
            <h2 className="text-lg font-semibold">Register camera</h2>
            <input
              name="label"
              placeholder="Label"
              required
              className="w-full rounded border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
            />
            <input
              name="rtspUrl"
              placeholder="rtsp://..."
              required
              className="w-full rounded border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
            />
            <select
              name="zoneId"
              required
              className="w-full rounded border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
            >
              <option value="">Select zone</option>
              {(project?.zones ?? []).map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
            {error ? <p className="text-sm text-[var(--violation)]">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded border border-[var(--bg-border)] px-3 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded bg-[var(--accent)] px-3 py-2 text-sm font-medium text-black"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
