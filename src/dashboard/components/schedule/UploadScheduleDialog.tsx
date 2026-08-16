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

  const starts = tasks.map((t) => new Date(t.scheduledStart).getTime());
  const ends = tasks.map((t) => new Date(t.scheduledEnd).getTime());
  const min = Math.min(...starts);
  const max = Math.max(...ends);
  const span = Math.max(max - min, 1);

  const statusColor: Record<string, string> = {
    COMPLETED: "bg-emerald-500/80",
    IN_PROGRESS: "bg-amber-400",
    PENDING: "bg-slate-500/70",
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>Sequence timeline</span>
        <span className="font-mono">
          {new Date(min).toLocaleDateString()} → {new Date(max).toLocaleDateString()}
        </span>
      </div>
      {tasks.map((task) => {
        const start = new Date(task.scheduledStart).getTime();
        const end = new Date(task.scheduledEnd).getTime();
        const left = ((start - min) / span) * 100;
        const width = Math.max(((end - start) / span) * 100, 2);
        return (
          <div key={task.id} className="grid gap-2 sm:grid-cols-[160px_1fr]">
            <div>
              <div className="font-mono text-[10px] text-[var(--accent)]">
                {task.externalId}
              </div>
              <div className="truncate text-sm">{task.name}</div>
              <div className="font-mono text-[10px] text-[var(--text-muted)]">
                {task.tradeType} · {task.status}
              </div>
            </div>
            <div className="relative h-8 rounded bg-[#0d1016]">
              <div
                className={`absolute top-1 h-6 rounded ${statusColor[task.status] ?? "bg-slate-500"}`}
                style={{ left: `${left}%`, width: `${width}%` }}
                title={`${task.name}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
