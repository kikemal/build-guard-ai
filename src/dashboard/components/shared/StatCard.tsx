export function StatCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string | number;
  tone?: "default" | "hot" | "danger" | "safe";
}) {
  const toneClass =
    tone === "hot"
      ? "text-[var(--hot-zone)]"
      : tone === "danger"
        ? "text-[var(--violation)]"
        : tone === "safe"
          ? "text-[var(--safe)]"
          : "text-[var(--text-primary)]";

  return (
    <div className="rounded-md border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4">
      <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div className={`mt-2 font-mono text-3xl font-semibold ${toneClass}`}>
        {value}
      </div>
    </div>
  );
}
