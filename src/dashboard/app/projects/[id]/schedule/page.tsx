"use client";

import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import {
  GanttView,
  UploadScheduleDialog,
} from "@/components/schedule/UploadScheduleDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { useProject } from "@/hooks/useProject";
import { apiFetch } from "@/lib/api-client";

export default function SchedulePage() {
  const params = useParams<{ id: string }>();
  const { data: project, refetch } = useProject(params.id);
  const qc = useQueryClient();

  async function computeHotZones() {
    await apiFetch(`/projects/${params.id}/hot-zones/compute`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    await qc.invalidateQueries({ queryKey: ["hot-zones", params.id] });
  }

  return (
    <div>
      <PageHeader
        title="Schedule"
        subtitle="Upload and inspect sequence tasks"
        actions={
          <button
            type="button"
            onClick={() => void computeHotZones()}
            className="rounded bg-[var(--accent)] px-3 py-2 text-sm font-medium text-black"
          >
            Compute Hot Zones for Today
          </button>
        }
      />
      <div className="mb-6">
        <UploadScheduleDialog
          projectId={params.id}
          onUploaded={() => {
            void refetch();
          }}
        />
      </div>
      <GanttView tasks={project?.tasks ?? []} />
    </div>
  );
}
