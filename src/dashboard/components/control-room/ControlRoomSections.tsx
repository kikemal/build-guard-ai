"use client";

import Link from "next/link";

import { LiveVideoPlayer } from "@/components/camera/LiveVideoPlayer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { API_BASE, type LiveCameraSummary } from "@/lib/api-client";

export interface DashboardTaskRow {
  id: string;
  name: string;
  zoneName: string;
  trade: string;
  status: string;
  scheduledStart: string;
  scheduledEnd: string;
  dependencies: string[];
}

export interface DashboardInspection {
  id: string;
  uploadedAt: string;
  zoneName: string;
  detection: { className: string; confidence: number } | null;
  result: string;
  violationId: string | null;
}

export interface DashboardViolation {
  id: string;
  zoneName: string;
  expectedWork: string | null;
  detectedWork: string | null;
  confidence: number | null;
  reason: string;
  displayStatus: string;
  detectedAt: string;
}

/**
 * LIVE CAMERAS strip for Control Room — continuous MediaMTX video.
 */
export function LiveCamerasPanel({
  projectId,
  cameras,
  hotZoneCameras,
}: {
  projectId: string;
  cameras: LiveCameraSummary[];
  hotZoneCameras: LiveCameraSummary[];
}) {
  const featured = hotZoneCameras[0] ?? cameras[0] ?? null;
  const others = cameras.filter((c) => c.id !== featured?.id);

  return (
    <div className="space-y-4">
      {featured ? (
        <div
          className={`overflow-hidden rounded-xl border ${
            hotZoneCameras.some((c) => c.id === featured.id)
              ? "border-[var(--hot-zone)]/45"
              : "border-[var(--bg-border)]"
          } bg-[var(--bg-surface)]`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bg-border)] px-4 py-2.5">
            <div>
              {hotZoneCameras.some((c) => c.id === featured.id) ? (
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--hot-zone)]">
                  Hot Zone Camera
                </div>
              ) : (
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  Live Camera
                </div>
              )}
              <div className="mt-0.5 text-sm font-semibold text-slate-50">
                {featured.name}
              </div>
            </div>
            <Link
              href={`/projects/${projectId}/cameras/${featured.id}`}
              className="rounded-md border border-[var(--bg-border)] px-2.5 py-1 text-xs"
            >
              Open Live View
            </Link>
          </div>
          <LiveVideoPlayer
            cameraName={featured.name}
            sourceType={featured.sourceType}
            whepUrl={featured.whepUrl}
            hlsUrl={featured.hlsUrl}
            showControls={false}
            className="rounded-none border-0"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[var(--text-muted)]">
            <span>
              Floor {featured.floor ?? "—"} · Zone {featured.zoneName ?? "—"}
            </span>
            <span>
              AI Monitoring:{" "}
              <span className="text-[var(--safe)]">ACTIVE</span>
            </span>
          </div>
        </div>
      ) : (
        <EmptyBlock
          message="No cameras online"
          hint="Start DEMO stream (npm run stream:demo) or register a camera."
          actionHref={`/projects/${projectId}/cameras`}
          actionLabel="Open Cameras"
        />
      )}

      {others.length > 0 ? (
        <div>
          <div className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Live Cameras
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {others.map((cam) => (
              <CameraStatusCard
                key={cam.id}
                projectId={projectId}
                camera={cam}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CameraStatusCard({
  projectId,
  camera,
}: {
  projectId: string;
  camera: LiveCameraSummary;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="text-sm font-medium text-slate-100">{camera.name}</div>
        <span
          className={`font-mono text-[10px] uppercase tracking-wider ${
            camera.sourceType === "DEMO"
              ? "text-amber-300"
              : "text-[var(--safe)]"
          }`}
        >
          {camera.sourceType === "DEMO" ? "● DEMO" : "● LIVE"}
        </span>
      </div>
      <LiveVideoPlayer
        cameraName={camera.name}
        sourceType={camera.sourceType}
        whepUrl={camera.whepUrl}
        hlsUrl={camera.hlsUrl}
        showControls={false}
        className="rounded-none border-0"
      />
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--text-muted)]">
        <span>
          Floor {camera.floor ?? "—"} · Zone {camera.zoneName ?? "—"}
        </span>
        <Link
          href={`/projects/${projectId}/cameras/${camera.id}`}
          className="text-[var(--accent)]"
        >
          Expand
        </Link>
      </div>
    </div>
  );
}

/**
 * Current work table from dashboard payload.
 */
export function CurrentWorkTable({ tasks }: { tasks: DashboardTaskRow[] }) {
  if (tasks.length === 0) {
    return (
      <EmptyBlock message="No tasks scheduled for today." />
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--bg-border)]">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-[#0c0f14] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          <tr>
            <th className="px-3 py-3 font-medium">Task</th>
            <th className="px-3 py-3 font-medium">Zone</th>
            <th className="px-3 py-3 font-medium">Trade</th>
            <th className="px-3 py-3 font-medium">Status</th>
            <th className="px-3 py-3 font-medium">Schedule</th>
            <th className="px-3 py-3 font-medium">Dependency</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr
              key={task.id}
              className="border-t border-[var(--bg-border)] bg-[var(--bg-surface)]"
            >
              <td className="px-3 py-3 font-medium text-slate-100">{task.name}</td>
              <td className="px-3 py-3 font-mono text-xs">{task.zoneName}</td>
              <td className="px-3 py-3">{task.trade}</td>
              <td className="px-3 py-3">
                <StatusBadge status={task.status} />
              </td>
              <td className="px-3 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                {new Date(task.scheduledStart).toLocaleDateString()} →{" "}
                {new Date(task.scheduledEnd).toLocaleDateString()}
              </td>
              <td className="px-3 py-3 text-xs text-[var(--text-muted)]">
                {task.dependencies.length > 0
                  ? task.dependencies.join(", ")
                  : "None"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Recent AI inspections cards.
 */
export function InspectionCards({
  projectId,
  items,
}: {
  projectId: string;
  items: DashboardInspection[];
}) {
  if (items.length === 0) {
    return (
      <EmptyBlock
        message="No AI inspections yet"
        hint="Upload a construction image to run your first inspection."
        actionHref={`/projects/${projectId}/inspect`}
        actionLabel="Run Inspection"
      />
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((item) => (
        <article
          key={item.id}
          className="rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4"
        >
          <div className="mb-3 overflow-hidden rounded-md border border-[var(--bg-border)] bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/demo/electrical-early.jpg"
              alt="Inspection frame"
              className="h-28 w-full object-cover opacity-90"
            />
          </div>
          <div className="text-sm font-medium text-slate-100">
            {item.detection
              ? `AI detected ${item.detection.className}`
              : "Processing"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
            Confidence{" "}
            {item.detection
              ? `${Math.round(item.detection.confidence * 100)}%`
              : "—"}{" "}
            · Zone {item.zoneName}
          </div>
          <div className="mt-2 text-xs text-slate-300">{item.result}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/projects/${projectId}/inspect`}
              className="rounded border border-[var(--bg-border)] px-2.5 py-1.5 text-xs"
            >
              View Inspection
            </Link>
            {item.violationId ? (
              <a
                href={`${API_BASE}/projects/${projectId}/violations/${item.violationId}/evidence`}
                target="_blank"
                rel="noreferrer"
                className="rounded border border-[var(--bg-border)] px-2.5 py-1.5 text-xs"
              >
                View Evidence
              </a>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}

/**
 * Recent sequence violations.
 */
export function ViolationCards({
  projectId,
  items,
  onReview,
}: {
  projectId: string;
  items: DashboardViolation[];
  onReview: (id: string) => void;
}) {
  if (items.length === 0) {
    return <EmptyBlock message="No sequence violations detected." />;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <article
          key={item.id}
          className="rounded-xl border border-[var(--violation)]/30 bg-[var(--bg-surface)] p-4"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--violation)]">
              Potential Sequence Violation
            </div>
            <StatusBadge status={item.displayStatus} />
          </div>
          <div className="text-sm text-slate-100">Zone {item.zoneName}</div>
          <div className="mt-2 grid gap-1 text-xs text-[var(--text-muted)] sm:grid-cols-2">
            <div>
              Expected:{" "}
              <span className="text-slate-200">{item.expectedWork ?? "—"}</span>
            </div>
            <div>
              Detected:{" "}
              <span className="text-slate-200">{item.detectedWork ?? "—"}</span>
            </div>
            <div>
              AI Confidence:{" "}
              <span className="text-slate-200">
                {item.confidence != null
                  ? `${Math.round(item.confidence * 100)}%`
                  : "—"}
              </span>
            </div>
            <div>
              Time:{" "}
              <span className="text-slate-200">
                {new Date(item.detectedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onReview(item.id)}
            className="mt-3 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black"
          >
            Review Evidence
          </button>
        </article>
      ))}
    </div>
  );
}

/**
 * Latest evidence preview panel.
 */
export function EvidencePreview({
  projectId,
  evidence,
}: {
  projectId: string;
  evidence: {
    violationId: string;
    expectedWork: string | null;
    detectedWork: string | null;
    confidence: number | null;
    reason: string;
    zoneName: string;
  } | null;
}) {
  if (!evidence) {
    return <EmptyBlock message="No evidence available yet." />;
  }

  const evidenceUrl = `${API_BASE}/projects/${projectId}/violations/${evidence.violationId}/evidence`;

  return (
    <article className="rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-4">
      <div className="overflow-hidden rounded-md border border-[var(--bg-border)] bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={evidenceUrl}
          alt="Latest violation evidence"
          className="max-h-64 w-full object-contain"
        />
      </div>
      <div className="mt-3 space-y-1 text-sm">
        <div>
          <span className="text-[var(--text-muted)]">Expected:</span>{" "}
          {evidence.expectedWork ?? "—"}
        </div>
        <div>
          <span className="text-[var(--text-muted)]">Detected:</span>{" "}
          {evidence.detectedWork ?? "—"}
        </div>
        <div>
          <span className="text-[var(--text-muted)]">Confidence:</span>{" "}
          {evidence.confidence != null
            ? `${Math.round(evidence.confidence * 100)}%`
            : "—"}
        </div>
        <p className="pt-2 text-xs leading-relaxed text-slate-300">
          {evidence.reason}
        </p>
      </div>
      <a
        href={evidenceUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex rounded-md border border-[var(--bg-border)] px-3 py-1.5 text-xs"
      >
        View Full Evidence
      </a>
    </article>
  );
}

function EmptyBlock({
  message,
  hint,
  actionHref,
  actionLabel,
}: {
  message: string;
  hint?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--bg-border)] bg-[var(--bg-surface)] px-4 py-8 text-center">
      <p className="text-sm text-slate-200">{message}</p>
      {hint ? (
        <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>
      ) : null}
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="mt-4 inline-flex rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-black"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
