"use client";

import { useParams } from "next/navigation";

import { PageHeader } from "@/components/shared/PageHeader";
import { useProject } from "@/hooks/useProject";

export default function SettingsPage() {
  const params = useParams<{ id: string }>();
  const { data: project } = useProject(params.id);

  return (
    <div>
      <PageHeader title="Settings" subtitle="Project configuration" />
      <div className="rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4 text-sm">
        <div>
          <span className="text-[var(--text-muted)]">Name:</span> {project?.name}
        </div>
        <div className="mt-2">
          <span className="text-[var(--text-muted)]">Address:</span>{" "}
          {project?.siteAddress}
        </div>
        <div className="mt-2 font-mono text-xs text-[var(--text-muted)]">
          API project id: {params.id}
        </div>
        <p className="mt-4 text-[var(--text-muted)]">
          Floor plan URL, Clerk org mapping, and alert contacts will expand here
          in later iterations. Set{" "}
          <code className="font-mono text-[var(--accent)]">NEXT_PUBLIC_API_URL</code>{" "}
          for non-local APIs.
        </p>
      </div>
    </div>
  );
}
