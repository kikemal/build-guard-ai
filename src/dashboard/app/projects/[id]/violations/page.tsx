"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";

import { PageHeader } from "@/components/shared/PageHeader";
import { ViolationModal } from "@/components/violation/ViolationModal";
import {
  useAcknowledgeViolation,
  useViolations,
} from "@/hooks/useViolations";
import type { Violation } from "@/lib/api-client";

export default function ViolationsPage() {
  const params = useParams<{ id: string }>();
  const [status, setStatus] = useState<string>("");
  const [severity, setSeverity] = useState<string>("");
  const { data } = useViolations(params.id, status || undefined);
  const ack = useAcknowledgeViolation(params.id);
  const [selected, setSelected] = useState<Violation | null>(null);

  const rows = useMemo(() => {
    let items = data?.items ?? [];
    if (severity) items = items.filter((v) => v.severity === severity);
    return items;
  }, [data, severity]);

  function exportCsv() {
    const header = "id,severity,status,detectedAt,description\n";
    const body = rows
      .map((v) =>
        [v.id, v.severity, v.status, v.detectedAt, JSON.stringify(v.description)].join(",")
      )
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `violations-${params.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Violations"
        subtitle="Filter, acknowledge, download SWOs"
        actions={
          <button
            type="button"
            onClick={exportCsv}
            className="rounded border border-[var(--bg-border)] px-3 py-2 text-sm"
          >
            Export CSV
          </button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-2 py-1 text-sm"
        >
          <option value="">All statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="RESOLVED">RESOLVED</option>
        </select>
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-2 py-1 text-sm"
        >
          <option value="">All severities</option>
          <option value="WARNING">WARNING</option>
          <option value="CRITICAL">CRITICAL</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-md border border-[var(--bg-border)]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2 font-mono text-xs">Time</th>
              <th className="px-3 py-2 font-mono text-xs">Severity</th>
              <th className="px-3 py-2 font-mono text-xs">Status</th>
              <th className="px-3 py-2 font-mono text-xs">Description</th>
              <th className="px-3 py-2 font-mono text-xs">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} className="border-t border-[var(--bg-border)]">
                <td className="px-3 py-2 font-mono text-xs">
                  {new Date(v.detectedAt).toLocaleString()}
                </td>
                <td className="px-3 py-2">{v.severity}</td>
                <td className="px-3 py-2">{v.status}</td>
                <td className="max-w-md truncate px-3 py-2">{v.description}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="text-xs text-[var(--accent)]"
                      onClick={() => setSelected(v)}
                    >
                      Open
                    </button>
                    {v.status === "OPEN" ? (
                      <button
                        type="button"
                        className="text-xs text-[var(--safe)]"
                        onClick={() => ack.mutate(v.id)}
                      >
                        Acknowledge
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ViolationModal
        projectId={params.id}
        violation={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
