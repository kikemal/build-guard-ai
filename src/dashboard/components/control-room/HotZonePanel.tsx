"use client";

import type { Zone } from "@/lib/api-client";
import { StatusBadge } from "@/components/shared/StatusBadge";

interface HotZoneInfo {
  zone_id: string | null;
  zone_name: string | null;
  floor: string | null;
  current_task: {
    id: string;
    name: string;
    trade: string;
    status: string;
  } | null;
  allowed_work: string[];
  blocked_work: string[];
}

/**
 * Visual hot-zone floor grid + current work panel.
 */
export function HotZonePanel({
  zones,
  hot,
  onViewZone,
}: {
  zones: Zone[];
  hot: HotZoneInfo;
  onViewZone?: (zoneId: string) => void;
}) {
  const hotId = hot.zone_id;

  return (
    <section className="rounded-xl border border-[var(--hot-zone)]/35 bg-[var(--bg-surface)] p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-[var(--hot-zone)]">
            Today&apos;s Hot Zone
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Where work should happen now
            {hot.floor ? ` · Floor ${hot.floor}` : ""}
          </p>
        </div>
        {hot.zone_name ? (
          <StatusBadge status="READY" />
        ) : (
          <span className="text-xs text-[var(--text-muted)]">No active Hot Zone</span>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="relative min-h-[240px] overflow-hidden rounded-lg border border-[var(--bg-border)] bg-[#0c0f14]">
          {zones.length === 0 ? (
            <div className="flex h-full min-h-[240px] items-center justify-center text-sm text-[var(--text-muted)]">
              No zones configured
            </div>
          ) : (
            zones.map((zone) => {
              const isHot = zone.id === hotId;
              return (
                <button
                  key={zone.id}
                  type="button"
                  aria-label={`Zone ${zone.name}${isHot ? " hot zone" : ""}`}
                  onClick={() => onViewZone?.(zone.id)}
                  className={`absolute flex flex-col items-center justify-center border text-center transition ${
                    isHot
                      ? "z-10 border-[var(--hot-zone)] bg-[rgba(251,191,36,0.28)] shadow-[0_0_0_1px_rgba(251,191,36,0.45)]"
                      : "border-[var(--bg-border)] bg-[rgba(100,116,139,0.12)] hover:bg-[rgba(100,116,139,0.2)]"
                  }`}
                  style={{
                    left: `${zone.x}%`,
                    top: `${zone.y}%`,
                    width: `${zone.width}%`,
                    height: `${zone.height}%`,
                  }}
                >
                  <span className="font-mono text-sm font-semibold text-slate-100">
                    {zone.name}
                  </span>
                  {isHot ? (
                    <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--hot-zone)]">
                      Hot Zone
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <div className="space-y-3 rounded-lg border border-[var(--bg-border)] bg-[#0c0f14] p-4">
          {!hot.zone_name ? (
            <p className="text-sm text-[var(--text-muted)]">
              No active Hot Zone. No READY tasks are scheduled for today, or all
              dependencies are incomplete.
            </p>
          ) : (
            <>
              <InfoRow label="Zone" value={hot.zone_name} />
              <InfoRow
                label="Current task"
                value={hot.current_task?.name ?? "—"}
              />
              <InfoRow label="Trade" value={hot.current_task?.trade ?? "—"} />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Status
                </div>
                <div className="mt-1">
                  <StatusBadge status={hot.current_task?.status ?? "READY"} />
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Allowed work
                </div>
                <div className="mt-1 text-sm text-slate-200">
                  {hot.allowed_work.join(", ") || "—"}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Blocked work
                </div>
                <div className="mt-1 text-sm text-amber-200">
                  {hot.blocked_work.join(", ") || "—"}
                </div>
              </div>
              {hot.zone_id ? (
                <button
                  type="button"
                  onClick={() => onViewZone?.(hot.zone_id!)}
                  className="mt-2 w-full rounded-md border border-[var(--bg-border)] px-3 py-2 text-sm text-slate-100 hover:border-[var(--accent)]"
                >
                  View zone
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </div>
      <div className="mt-1 text-sm font-medium text-slate-100">{value}</div>
    </div>
  );
}
