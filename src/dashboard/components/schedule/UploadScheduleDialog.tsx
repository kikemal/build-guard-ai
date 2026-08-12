"use client";

import { useState } from "react";

import type { Task } from "@/lib/api-client";
import { apiFetch } from "@/lib/api-client";

export function UploadScheduleDialog({
  projectId,
  onUploaded,
}: {
  projectId: string;
  onUploaded: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const isJson = file.name.endsWith(".json");
      if (isJson) {
        await apiFetch(`/projects/${projectId}/schedule`, {
          method: "POST",
          body: text,
          headers: { "Content-Type": "application/json" },
        });
      } else {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000"}/projects/${projectId}/schedule`,
          { method: "POST", body: form }
        );
        if (!res.ok) {
          throw new Error(await res.text());
        }
      }
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-md border border-dashed border-[var(--bg-border)] bg-[var(--bg-surface)] p-6">
      <p className="mb-3 text-sm text-[var(--text-muted)]">
        Drop a Gantt CSV, MS Project XML, or JSON schedule.
      </p>
      <input
        type="file"
        accept=".csv,.xml,.json"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onFile(file);
        }}
      />
      {error ? <p className="mt-2 text-sm text-[var(--violation)]">{error}</p> : null}
    </div>
  );
}

export function GanttView({ tasks }: { tasks: Task[] }) {
  if (tasks.length === 0) {
    return <p className="text-sm text-[var(--text-muted)]">No tasks loaded.</p>;
  }
  return (
    <ul className="space-y-2">
      {tasks.map((task) => (
        <li
          key={task.id}
          className="rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs text-[var(--accent)]">
              {task.externalId}
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {task.status}
            </span>
          </div>
          <div className="mt-1 text-sm">{task.name}</div>
          <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
            {task.tradeType} · {new Date(task.scheduledStart).toLocaleDateString()} →{" "}
            {new Date(task.scheduledEnd).toLocaleDateString()}
          </div>
        </li>
      ))}
    </ul>
  );
}
