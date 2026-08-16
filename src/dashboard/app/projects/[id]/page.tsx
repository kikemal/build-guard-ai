"use client";

import { useMemo, useState, useTransition } from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  CurrentWorkTable,
  EvidencePreview,
  InspectionCards,
  LiveCamerasPanel,
  ViolationCards,
} from "@/components/control-room/ControlRoomSections";
import { HotZonePanel } from "@/components/control-room/HotZonePanel";
import { MetricCard } from "@/components/shared/MetricCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ViolationModal } from "@/components/violation/ViolationModal";
import { useWebSocket } from "@/hooks/useWebSocket";
import {
  apiFetch,
  type ProjectDashboard,
  type Violation,
} from "@/lib/api-client";

export default function ProjectOverviewPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const qc = useQueryClient();
  useWebSocket(projectId);

  const [selected, setSelected] = useState<Violation | null>(null);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);
  const [demoErr, setDemoErr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["dashboard", projectId],
    queryFn: () =>
      apiFetch<ProjectDashboard>(`/projects/${projectId}/dashboard`),
    enabled: Boolean(projectId),
  });

  const selectedViolation = useMemo(() => {
    if (!selected) return null;
    return selected;
  }, [selected]);

  function runDemo() {
    setDemoErr(null);
    setDemoMsg(null);
    startTransition(() => {
      void (async () => {
        try {
          const result = await apiFetch<{ message?: string }>(
            `/projects/${projectId}/demo/run`,
            { method: "POST", body: "{}" }
          );
          await refetch();
          await qc.invalidateQueries({ queryKey: ["violations", projectId] });
          setDemoMsg(
            result.message ??
              "Potential Sequence Violation created — review evidence below."
          );
        } catch (err) {
          setDemoErr(err instanceof Error ? err.message : "Demo failed");
        }
      })();
    });
  }

  async function openReview(violationId: string) {
    const page = await apiFetch<{ items: Violation[] }>(
      `/projects/${projectId}/violations`
    );
    const found = page.items.find((v) => v.id === violationId) ?? null;
    setSelected(found);
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded bg-[var(--bg-surface)]" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-[var(--violation)]/40 bg-red-950/20 p-6">
        <p className="text-sm text-red-100">Unable to load project data.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-3 rounded-md border border-[var(--bg-border)] px-3 py-1.5 text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Construction Control Room
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
            Monitor today&apos;s work, detect sequence violations, and keep
            crews working in the right place at the right time.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span>{today}</span>
            <StatusBadge status={data.project.status} />
            <span>Phase: {data.project.currentPhase}</span>
          </div>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={runDemo}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black disabled:opacity-60"
        >
          {pending ? "Running demo…" : "Run live demo"}
        </button>
      </div>

      {demoMsg ? (
        <p className="rounded-md border border-[var(--safe)]/30 bg-emerald-950/30 px-3 py-2 text-sm text-emerald-100">
          {demoMsg}
        </p>
      ) : null}
      {demoErr ? (
        <p className="rounded-md border border-[var(--violation)]/40 bg-red-950/30 px-3 py-2 text-sm text-red-100">
          {demoErr}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Today's Tasks"
          value={data.summary.tasks_today}
          subtitle="Scheduled today"
          tone="info"
        />
        <MetricCard
          label="Active Zones"
          value={data.summary.active_zones}
          subtitle="Currently active"
          tone="hot"
        />
        <MetricCard
          label="Potential Violations"
          value={data.summary.potential_violations}
          subtitle="Requires review"
          tone="danger"
        />
        <MetricCard
          label="Sequence Compliance"
          value={`${data.summary.sequence_compliance}%`}
          subtitle="Current project"
          tone="safe"
        />
      </div>

      <HotZonePanel zones={data.zones} hot={data.hot_zone} />

      <section>
        <SectionTitle title="Live Cameras" />
        <LiveCamerasPanel
          projectId={projectId}
          cameras={data.live_cameras ?? []}
          hotZoneCameras={data.hot_zone_cameras ?? []}
        />
      </section>

      <section>
        <SectionTitle title="Current Work" />
        <CurrentWorkTable tasks={data.current_tasks} />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section>
          <SectionTitle title="Recent AI Inspections" />
          <InspectionCards
            projectId={projectId}
            items={data.recent_inspections}
          />
        </section>
        <section>
          <SectionTitle title="Recent Sequence Violations" />
          <ViolationCards
            projectId={projectId}
            items={data.recent_violations}
            onReview={(id) => void openReview(id)}
          />
        </section>
      </div>

      <section>
        <SectionTitle title="Evidence Preview" />
        <EvidencePreview
          projectId={projectId}
          evidence={data.latest_evidence}
        />
      </section>

      <ViolationModal
        projectId={projectId}
        violation={selectedViolation}
        onClose={() => setSelected(null)}
        onUpdated={() => {
          void refetch();
        }}
      />
    </div>
  );
}

function SectionTitle({ title }: { title: string }) {
  return (
    <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
      {title}
    </h2>
  );
}
