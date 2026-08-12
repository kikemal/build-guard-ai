"use client";

import Link from "next/link";

import { PageHeader } from "@/components/shared/PageHeader";
import { useProjects } from "@/hooks/useProject";

export default function ProjectsPage() {
  const { data, isLoading, error } = useProjects();

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <PageHeader
        title="Projects"
        subtitle="Construction sequence control room"
        actions={
          <Link
            href="/projects/new"
            className="rounded bg-[var(--accent)] px-3 py-2 text-sm font-medium text-black"
          >
            New project
          </Link>
        }
      />
      {isLoading ? (
        <p className="text-sm text-[var(--text-muted)]">Loading…</p>
      ) : null}
      {error ? (
        <p className="text-sm text-[var(--violation)]">
          Failed to load projects. Is the API running on :3000?
        </p>
      ) : null}
      <div className="grid gap-3">
        {(data?.items ?? []).map((project) => (
          <Link
            key={project.id}
            href={`/projects/${project.id}`}
            className="rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4 hover:border-[var(--accent)]"
          >
            <div className="text-lg font-medium">{project.name}</div>
            <div className="mt-1 text-sm text-[var(--text-muted)]">
              {project.siteAddress}
            </div>
            <div className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">
              {project.id}
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
