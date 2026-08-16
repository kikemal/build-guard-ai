"use client";

import { useState } from "react";

import type { Violation } from "@/lib/api-client";
import { API_BASE, apiFetch } from "@/lib/api-client";

export function ViolationModal({
  projectId,
  violation,
  onClose,
  onUpdated,
}: {
  projectId: string;
  violation: Violation | null;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!violation) return null;

  const evidenceUrl = `${API_BASE}/projects/${projectId}/violations/${violation.id}/evidence`;
  const displayStatus =
    violation.status === "ACKNOWLEDGED"
      ? "CONFIRMED"
      : violation.status === "OPEN"
        ? "DETECTED"
        : violation.status;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${projectId}/violations/${violation!.id}/confirm`, {
        method: "POST",
        body: "{}",
      });
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confirm failed");
    } finally {
      setBusy(false);
    }
  }

  async function dismiss() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${projectId}/violations/${violation!.id}/dismiss`, {
        method: "POST",
        body: JSON.stringify({ notes: "Dismissed from dashboard review" }),
      });
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dismiss failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-auto rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--bg-border)] px-5 py-4">
          <div>
            <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--violation)]">
              Potential Sequence Violation · {displayStatus}
            </div>
            <h2 className="text-lg font-semibold tracking-tight">
              Evidence review
            </h2>
            <p className="font-mono text-xs text-[var(--text-muted)]">
              {violation.id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--bg-border)] px-3 py-1.5 text-sm text-[var(--text-muted)] hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="relative bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={evidenceUrl}
            alt="Violation evidence frame"
            className="max-h-[52vh] w-full object-contain"
          />
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-[var(--violation)] px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-white">
            AI detected
          </div>
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm leading-relaxed text-slate-200">
            {violation.description}
          </p>
          {error ? (
            <p className="text-sm text-[var(--violation)]">{error}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void confirm()}
              className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-black disabled:opacity-60"
            >
              Confirm violation
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void dismiss()}
              className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-sm text-slate-200 disabled:opacity-60"
            >
              Dismiss
            </button>
            <a
              className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-sm text-slate-200"
              href={evidenceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open evidence image
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
