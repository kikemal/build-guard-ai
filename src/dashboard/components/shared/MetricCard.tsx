"use client";

/**
 * Control-room metric card.
 */
export function MetricCard({
  label,
  value,
  subtitle,
  tone = "default",
}: {
  label: string;
  value: string | number;
  subtitle: string;
  tone?: "default" | "hot" | "danger" | "safe" | "info";
}) {
  const valueClass =
    tone === "hot"
      ? "text-[var(--hot-zone)]"
      : tone === "danger"
        ? "text-[var(--violation)]"
        : tone === "safe"
          ? "text-[var(--safe)]"
          : tone === "info"
            ? "text-sky-300"
            : "text-[var(--text-primary)]";

  return (
    <article className="rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
        {label}
      </div>
      <div className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${valueClass}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-[var(--text-muted)]">{subtitle}</div>
    </article>
  );
}
