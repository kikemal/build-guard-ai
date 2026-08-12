"use client";

import type { Violation } from "@/lib/api-client";

export function ViolationCard({
  violation,
  onAck,
  onOpen,
}: {
  violation: Violation;
  onAck?: () => void;
  onOpen?: () => void;
}) {
  const critical = violation.severity === "CRITICAL";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-[var(--accent)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase ${
            critical
              ? "bg-[#7f1d1d] text-[#fecaca]"
              : "bg-[#78350f] text-[#fde68a]"
          }`}
        >
          {violation.severity}
        </span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">
          {new Date(violation.detectedAt).toLocaleString()}
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-[var(--text-primary)]">
        {violation.description}
      </p>
      <div className="mt-3 flex gap-2">
        {onAck && violation.status === "OPEN" ? (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onAck();
            }}
            className="rounded border border-[var(--bg-border)] px-2 py-1 text-xs text-[var(--accent)]"
          >
            Acknowledge
          </span>
        ) : null}
        <span className="font-mono text-[10px] text-[var(--text-muted)]">
          {violation.status}
        </span>
      </div>
    </button>
  );
}
