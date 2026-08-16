"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { apiFetch, type Project, type ProjectDashboard } from "@/lib/api-client";

export default function ProjectsPage() {
  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["projects"],
    queryFn: () =>
      apiFetch<{ items: Project[]; nextCursor: string | null }>("/projects"),
  });

  return (
    <main className="min-h-screen bg-[var(--bg-base)]">
      <header className="border-b border-[var(--bg-border)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
              BuildGuard AI
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Construction Control Room
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Select a project to monitor Hot Zones, inspections, and sequence
              risk.
            </p>
          </div>
          <Link
            href="/projects/new"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black"
          >
            New project
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8">
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-xl bg-[var(--bg-surface)]"
              />
            ))}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-[var(--violation)]/40 bg-red-950/20 p-5">
            <p className="text-sm text-red-100">
              Unable to load projects. Is the API running on :3000?
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-3 rounded border border-[var(--bg-border)] px-3 py-1.5 text-sm"
            >
              Retry
            </button>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          {(data?.items ?? []).map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      </div>
    </main>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const { data: dash } = useQuery({
    queryKey: ["dashboard", project.id],
    queryFn: () =>
      apiFetch<ProjectDashboard>(`/projects/${project.id}/dashboard`),
  });

  return (
    <article className="rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-50">
            {project.name}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {project.siteAddress}
          </p>
        </div>
        <StatusBadge status="ACTIVE" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MiniStat
          label="Phase"
          value={dash?.project.currentPhase ?? "—"}
        />
        <MiniStat
          label="Active zones"
          value={String(dash?.summary.active_zones ?? "—")}
        />
        <MiniStat
          label="Tasks today"
          value={String(dash?.summary.tasks_today ?? "—")}
        />
        <MiniStat
          label="Violations"
          value={String(dash?.summary.potential_violations ?? "—")}
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href={`/projects/${project.id}`}
          className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-black"
        >
          Open Control Room
        </Link>
        <Link
          href={`/projects/${project.id}/schedule`}
          className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-sm text-slate-200"
        >
          Schedule
        </Link>
      </div>
    </article>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-[var(--bg-border)] bg-[#0c0f14] px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div className="mt-1 truncate text-xs font-medium text-slate-100">
        {value}
      </div>
    </div>
  );
}
