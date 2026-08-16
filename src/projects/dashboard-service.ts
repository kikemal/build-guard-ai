import { startOfDay } from "date-fns";
import type { PrismaClient } from "@prisma/client";

import { toCameraPublicDto } from "@/cameras/camera-dto.js";
import { AppError } from "@/lib/errors.js";
import { getHotZoneSummary } from "@/scheduler/schedule-service.js";

/**
 * Aggregates Control Room dashboard payload from real DB state.
 * @param projectId - Project id
 * @param db - Prisma client
 * @returns Dashboard DTO
 */
export async function getProjectDashboard(
  projectId: string,
  db: PrismaClient
): Promise<Record<string, unknown>> {
  const project = await db.project.findFirst({
    where: { id: projectId, deletedAt: null },
    include: {
      zones: { orderBy: { name: "asc" } },
      tasks: {
        include: {
          predecessors: {
            include: {
              predecessor: { select: { id: true, name: true, status: true } },
            },
          },
          zone: { select: { id: true, name: true } },
        },
        orderBy: { scheduledStart: "asc" },
      },
    },
  });

  if (!project) {
    throw new AppError("project_not_found", "Project not found", 404, {
      projectId,
    });
  }

  const day = startOfDay(new Date());
  const hot = await getHotZoneSummary(projectId, day, db);

  const [
    openViolations,
    totalViolations,
    confirmedViolations,
    mediaRows,
    recentViolations,
    cameras,
  ] = await Promise.all([
    db.violation.count({
      where: { projectId, status: { in: ["OPEN", "REVIEWING"] } },
    }),
    db.violation.count({ where: { projectId } }),
    db.violation.count({
      where: { projectId, status: { in: ["ACKNOWLEDGED", "RESOLVED"] } },
    }),
    db.media.findMany({
      where: { projectId },
      orderBy: { uploadedAt: "desc" },
      take: 6,
      include: {
        zone: { select: { id: true, name: true } },
        detections: { orderBy: { confidence: "desc" }, take: 3 },
        violations: {
          select: {
            id: true,
            status: true,
            expectedWork: true,
            detectedWork: true,
            confidence: true,
            reason: true,
          },
          take: 1,
        },
      },
    }),
    db.violation.findMany({
      where: { projectId },
      orderBy: { detectedAt: "desc" },
      take: 6,
      include: {
        zone: { select: { id: true, name: true } },
        frame: true,
        task: { select: { id: true, name: true } },
      },
    }),
    db.camera.findMany({
      where: { projectId },
      include: { zone: { select: { id: true, name: true, floor: true } } },
      orderBy: { label: "asc" },
    }),
  ]);

  const tasksToday = project.tasks.filter((t) => {
    const start = startOfDay(t.scheduledStart).getTime();
    const end = startOfDay(t.scheduledEnd).getTime();
    const now = day.getTime();
    return start <= now && now <= end;
  });

  const activeZones = new Set(
    project.tasks
      .filter((t) =>
        ["READY", "IN_PROGRESS", "PENDING", "NOT_STARTED"].includes(t.status)
      )
      .map((t) => t.zoneId)
      .filter((id): id is string => !!id)
  );

  const reviewed = confirmedViolations + openViolations;
  const compliance =
    totalViolations === 0
      ? 100
      : Math.max(
          0,
          Math.round(
            ((totalViolations - openViolations) / Math.max(totalViolations, 1)) *
              100
          )
        );

  const currentTasks = project.tasks.map((t) => ({
    id: t.id,
    name: t.name,
    zoneId: t.zoneId,
    zoneName: t.zone?.name ?? "—",
    trade: t.tradeType,
    status: t.status,
    scheduledStart: t.scheduledStart,
    scheduledEnd: t.scheduledEnd,
    dependencies: t.predecessors.map((p) => p.predecessor.name),
  }));

  const recentInspections = mediaRows.map((m) => {
    const top = m.detections[0];
    const linked = m.violations[0];
    return {
      id: m.id,
      uploadedAt: m.uploadedAt,
      zoneId: m.zoneId,
      zoneName: m.zone?.name ?? "—",
      processingStatus: m.processingStatus,
      detection: top
        ? { className: top.className, confidence: top.confidence }
        : null,
      result: linked
        ? "Potential sequence violation"
        : m.processingStatus === "COMPLETED"
          ? "Valid / no conflict"
          : m.processingStatus,
      violationId: linked?.id ?? null,
      evidenceAvailable: Boolean(linked?.id),
    };
  });

  const latestEvidence = recentViolations.find(
    (v) => v.evidencePath || v.frame?.storagePath
  );

  const liveCameras = cameras.map((c) => {
    const dto = toCameraPublicDto(c);
    return {
      id: dto.id,
      name: dto.name,
      status: dto.status,
      enabled: dto.enabled,
      sourceType: dto.sourceType,
      floor: dto.floor,
      zoneId: dto.zoneId,
      zoneName: dto.zoneName,
      lastSeenAt: dto.lastSeenAt,
      webrtcUrl: dto.webrtcUrl,
      whepUrl: dto.whepUrl,
      hlsUrl: dto.hlsUrl,
      previewHint: dto.previewHint,
    };
  });

  const hotZoneId =
    typeof hot === "object" && hot && "zone_id" in hot
      ? (hot as { zone_id: string | null }).zone_id
      : null;

  const hotZoneCameras = liveCameras.filter(
    (c) => hotZoneId && c.zoneId === hotZoneId
  );

  return {
    project: {
      id: project.id,
      name: project.name,
      siteAddress: project.siteAddress,
      startDate: project.startDate,
      endDate: project.endDate,
      floorPlanUrl: project.floorPlanUrl,
      status: "ACTIVE",
      currentPhase: inferPhase(project.tasks.map((t) => t.name)),
    },
    summary: {
      tasks_today: tasksToday.length,
      active_zones: activeZones.size || project.zones.length,
      potential_violations: openViolations,
      sequence_compliance: compliance,
      total_violations: totalViolations,
      reviewed_violations: reviewed,
      cameras_online: liveCameras.filter((c) => c.status === "ONLINE").length,
    },
    hot_zone: hot,
    zones: project.zones,
    current_tasks: currentTasks,
    recent_inspections: recentInspections,
    recent_violations: recentViolations.map((v) => ({
      id: v.id,
      zoneName: v.zone?.name ?? "—",
      expectedWork: v.expectedWork,
      detectedWork: v.detectedWork,
      confidence: v.confidence,
      reason: v.reason ?? v.description,
      status: v.status,
      displayStatus:
        v.status === "OPEN"
          ? "REQUIRES REVIEW"
          : v.status === "ACKNOWLEDGED"
            ? "CONFIRMED"
            : v.status,
      detectedAt: v.detectedAt,
      evidencePath: v.evidencePath ?? v.frame.storagePath,
      taskName: v.task?.name ?? null,
    })),
    latest_evidence: latestEvidence
      ? {
          violationId: latestEvidence.id,
          expectedWork: latestEvidence.expectedWork,
          detectedWork: latestEvidence.detectedWork,
          confidence: latestEvidence.confidence,
          reason: latestEvidence.reason ?? latestEvidence.description,
          zoneName: latestEvidence.zone?.name ?? "—",
        }
      : null,
    live_cameras: liveCameras,
    hot_zone_cameras: hotZoneCameras,
  };
}

function inferPhase(taskNames: string[]): string {
  const joined = taskNames.join(" ").toLowerCase();
  if (joined.includes("drywall") || joined.includes("paint")) {
    return "Interior Rough-In";
  }
  if (joined.includes("electrical") || joined.includes("plumbing")) {
    return "MEP Rough-In";
  }
  return "Active Construction";
}
