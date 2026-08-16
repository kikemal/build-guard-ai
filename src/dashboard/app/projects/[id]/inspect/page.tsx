"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

import { PageHeader } from "@/components/shared/PageHeader";
import { useProject } from "@/hooks/useProject";
import { API_BASE, apiFetch } from "@/lib/api-client";

export default function InspectPage() {
  const params = useParams<{ id: string }>();
  const { data: project } = useProject(params.id);
  const [zoneId, setZoneId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onUpload(file: File) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("projectId", params.id);
      if (zoneId) form.append("zoneId", zoneId);
      const uploadRes = await fetch(`${API_BASE}/media/upload`, {
        method: "POST",
        body: form,
      });
      if (!uploadRes.ok) {
        throw new Error(await uploadRes.text());
      }
      const media = (await uploadRes.json()) as { id: string };
      const analysis = await apiFetch<{
        source: string;
        sequence: { decision: string; reason: string };
        violationId: string | null;
      }>(`/media/${media.id}/analyze`, {
        method: "POST",
        body: JSON.stringify({ hint: file.name }),
      });
      setResult(
        `Source: ${analysis.source} · ${analysis.sequence.decision} · ${analysis.sequence.reason}` +
          (analysis.violationId ? ` · violation ${analysis.violationId}` : "")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload/analyze failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="AI Inspection"
        subtitle="Upload a construction image — DemoVisionAdapter for deterministic demo assets"
      />
      <div className="mb-4 max-w-md">
        <label className="mb-1 block text-xs text-[var(--text-muted)]">Zone</label>
        <select
          value={zoneId}
          onChange={(e) => setZoneId(e.target.value)}
          className="w-full rounded border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
        >
          <option value="">Auto (Hot Zone)</option>
          {(project?.zones ?? []).map((z) => (
            <option key={z.id} value={z.id}>
              {z.name} · Floor {z.floor}
            </option>
          ))}
        </select>
      </div>
      <div className="rounded-xl border border-dashed border-[var(--bg-border)] bg-[var(--bg-surface)] p-6">
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.mp4"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUpload(file);
          }}
        />
        <p className="mt-3 text-xs text-[var(--text-muted)]">
          Tip: upload <code>violation-drywall.jpg</code> from fixtures/demo for a
          guaranteed Potential Sequence Violation.
        </p>
      </div>
      {busy ? <p className="mt-3 text-sm text-[var(--accent)]">Processing…</p> : null}
      {result ? (
        <p className="mt-3 rounded-md border border-[var(--safe)]/30 bg-emerald-950/30 px-3 py-2 text-sm text-emerald-100">
          {result}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-[var(--violation)]">{error}</p>
      ) : null}
    </div>
  );
}
