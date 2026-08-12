"use client";

import type { Violation } from "@/lib/api-client";
import { API_BASE } from "@/lib/api-client";

export function ViolationModal({
  projectId,
  violation,
  onClose,
}: {
  projectId: string;
  violation: Violation | null;
  onClose: () => void;
}) {
  if (!violation) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Violation detail</h2>
            <p className="font-mono text-xs text-[var(--text-muted)]">
              {violation.id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[var(--bg-border)] px-2 py-1 text-sm"
          >
            Close
          </button>
        </div>
        <p className="mb-4 text-sm">{violation.description}</p>
        <div className="mb-4 flex flex-wrap gap-2">
          {violation.swoPath ? (
            <a
              className="rounded bg-[var(--accent)] px-3 py-2 text-sm font-medium text-black"
              href={
                violation.swoPath.startsWith("http")
                  ? violation.swoPath
                  : `${API_BASE}/projects/${projectId}/violations/${violation.id}/swo`
              }
              target="_blank"
              rel="noreferrer"
            >
              Download SWO
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
