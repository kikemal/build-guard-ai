"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { FloorPlanCanvas } from "@/components/floor-plan/FloorPlanCanvas";
import { AlertBanner } from "@/components/shared/AlertBanner";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { ViolationList } from "@/components/violation/ViolationList";
import { ViolationModal } from "@/components/violation/ViolationModal";
import { useHotZones } from "@/hooks/useHotZones";
import { useFloorPlanStore } from "@/hooks/useFloorPlanStore";
import { useProject } from "@/hooks/useProject";
import {
  useAcknowledgeViolation,
  useViolations,
} from "@/hooks/useViolations";
import { useWebSocket } from "@/hooks/useWebSocket";
import { apiFetch, type ProjectStats, type Violation } from "@/lib/api-client";

export default function ProjectOverviewPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  useWebSocket(projectId);

  const { data: project } = useProject(projectId);
  const { data: hot } = useHotZones(projectId);
  const { data: violationsPage } = useViolations(projectId);
  const ack = useAcknowledgeViolation(projectId);
  const setHotZones = useFloorPlanStore((s) => s.setHotZones);
  const setViolations = useFloorPlanStore((s) => s.setViolations);
  const storeViolations = useFloorPlanStore((s) => s.violations);
  const toast = useFloorPlanStore((s) => s.toast);
  const activeZoneId = useFloorPlanStore((s) => s.activeZoneId);
  const [selected, setSelected] = useState<Violation | null>(null);

  const { data: stats } = useQuery({
    queryKey: ["stats", projectId],
    queryFn: () => apiFetch<ProjectStats>(`/projects/${projectId}/stats`),
  });

  useEffect(() => {
    if (hot?.items) setHotZones(hot.items);
  }, [hot, setHotZones]);

  useEffect(() => {
    if (violationsPage?.items) setViolations(violationsPage.items);
  }, [violationsPage, setViolations]);

  const feed = storeViolations.length > 0 ? storeViolations : violationsPage?.items ?? [];
  const criticalOpen = feed.some(
    (v) => v.severity === "CRITICAL" && v.status === "OPEN"
  );

  const activeZone = useMemo(
    () => project?.zones?.find((z) => z.id === activeZoneId) ?? null,
    [project, activeZoneId]
  );

  const swoCount = feed.filter((v) => v.swoPath).length;

  return (
    <div>
      <PageHeader
        title={project?.name ?? "Project"}
        subtitle={project?.siteAddress}
      />
      {criticalOpen ? (
        <AlertBanner message="CRITICAL violation unacknowledged — stop work and review evidence." />
      ) : null}
      {toast ? (
        <div className="toast-violation fixed right-4 top-4 z-50 max-w-sm rounded-md px-4 py-3 text-sm shadow-lg">
          {toast}
        </div>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open Violations"
          value={stats?.openViolations ?? 0}
          tone="danger"
        />
        <StatCard
          label="Cameras Online"
          value={stats?.camerasOnline ?? 0}
          tone="safe"
        />
        <StatCard
          label="Hot Zones Today"
          value={stats?.hotZoneCount ?? 0}
          tone="hot"
        />
        <StatCard label="SWOs Issued" value={swoCount} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <FloorPlanCanvas
          floorPlanUrl={project?.floorPlanUrl}
          zones={project?.zones ?? []}
          tasks={project?.tasks ?? []}
        />
        <div>
          <h2 className="mb-3 text-sm uppercase tracking-wider text-[var(--text-muted)]">
            Live violations
          </h2>
          <ViolationList
            violations={feed.slice(0, 5)}
            onAck={(id) => ack.mutate(id)}
            onOpen={setSelected}
          />
          {activeZone ? (
            <div className="mt-6 rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-3">
              <div className="text-sm font-medium">{activeZone.name}</div>
              <div className="font-mono text-[10px] text-[var(--text-muted)]">
                Floor {activeZone.floor}
              </div>
              <ul className="mt-2 space-y-1 text-xs text-[var(--text-muted)]">
                {(project?.tasks ?? [])
                  .filter((t) => t.zoneId === activeZone.id)
                  .slice(0, 5)
                  .map((t) => (
                    <li key={t.id}>
                      {t.externalId} · {t.tradeType}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      <ViolationModal
        projectId={projectId}
        violation={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
