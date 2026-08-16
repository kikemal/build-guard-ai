"use client";

const STATUS_STYLES: Record<string, string> = {
  READY: "bg-slate-700 text-slate-100 border-slate-500",
  IN_PROGRESS: "bg-sky-950 text-sky-200 border-sky-700",
  BLOCKED: "bg-amber-950 text-amber-200 border-amber-700",
  COMPLETED: "bg-emerald-950 text-emerald-200 border-emerald-700",
  PENDING: "bg-slate-800 text-slate-300 border-slate-600",
  NOT_STARTED: "bg-slate-800 text-slate-300 border-slate-600",
  OPEN: "bg-red-950 text-red-200 border-red-700",
  REQUIRES_REVIEW: "bg-red-950 text-red-200 border-red-700",
  "REQUIRES REVIEW": "bg-red-950 text-red-200 border-red-700",
  ACKNOWLEDGED: "bg-orange-950 text-orange-200 border-orange-700",
  CONFIRMED: "bg-orange-950 text-orange-200 border-orange-700",
  DISMISSED: "bg-slate-800 text-slate-400 border-slate-600",
  RESOLVED: "bg-emerald-950 text-emerald-200 border-emerald-700",
  ACTIVE: "bg-emerald-950 text-emerald-200 border-emerald-700",
};

/**
 * Semantic status badge for tasks and violations.
 */
export function StatusBadge({ status }: { status: string }) {
  const key = status.toUpperCase();
  const cls =
    STATUS_STYLES[key] ?? STATUS_STYLES[status] ?? STATUS_STYLES.PENDING;
  return (
    <span
      className={`inline-flex rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${cls}`}
    >
      {status}
    </span>
  );
}
