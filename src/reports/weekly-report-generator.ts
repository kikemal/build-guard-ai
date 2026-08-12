import type { PrismaClient } from "@prisma/client";
import PDFDocument from "pdfkit";
import { addDays, formatISO, getISOWeek, startOfWeek } from "date-fns";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { storePdf } from "@/camera/frame-storage.js";

/**
 * Builds and stores a weekly PDF report for a project.
 * @param projectId - Project id
 * @param weekStartInput - Any date within the target week
 * @param db - Prisma client
 * @returns Storage URL/path
 */
export async function generateWeeklyReport(
  projectId: string,
  weekStartInput: Date,
  db: PrismaClient
): Promise<string> {
  const weekStart = startOfWeek(weekStartInput, { weekStartsOn: 1 });
  const weekEnd = addDays(weekStart, 6);
  const prevStart = addDays(weekStart, -7);
  const prevEnd = addDays(weekStart, -1);

  const project = await db.project.findUniqueOrThrow({ where: { id: projectId } });
  const [thisWeek, lastWeek, zones, cameras] = await Promise.all([
    db.violation.findMany({
      where: {
        projectId,
        detectedAt: { gte: weekStart, lte: addDays(weekEnd, 1) },
      },
      include: { frame: { include: { camera: { include: { zone: true } } } } },
      orderBy: { detectedAt: "asc" },
    }),
    db.violation.count({
      where: {
        projectId,
        detectedAt: { gte: prevStart, lte: addDays(prevEnd, 1) },
      },
    }),
    db.zone.findMany({ where: { projectId } }),
    db.camera.findMany({ where: { projectId } }),
  ]);

  const critical = thisWeek.filter((v) => v.severity === "CRITICAL").length;
  const warning = thisWeek.filter((v) => v.severity === "WARNING").length;
  const byZone = new Map<string, number>();
  const byTrade = new Map<string, number>();

  for (const v of thisWeek) {
    const zoneName = v.frame.camera.zone.name;
    byZone.set(zoneName, (byZone.get(zoneName) ?? 0) + 1);
    const trade = v.description.match(/^([A-Z_]+) work/)?.[1] ?? "UNKNOWN";
    byTrade.set(trade, (byTrade.get(trade) ?? 0) + 1);
  }

  const mostViolatedZone =
    [...byZone.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "n/a";
  const mostOffendingTrade =
    [...byTrade.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "n/a";
  const trend = thisWeek.length - lastWeek;
  const trendArrow = trend > 0 ? "↑" : trend < 0 ? "↓" : "→";
  const onlineCameras = cameras.filter((c) => c.isActive).length;
  const uptimePct =
    cameras.length === 0
      ? 100
      : Math.round((onlineCameras / cameras.length) * 100);

  const pdf = await buildWeeklyPdf({
    projectName: project.name,
    weekStart,
    weekEnd,
    total: thisWeek.length,
    lastWeek,
    trendArrow,
    critical,
    warning,
    mostViolatedZone,
    mostOffendingTrade,
    uptimePct,
    violations: thisWeek.map((v) => ({
      date: formatISO(v.detectedAt, { representation: "date" }),
      zone: v.frame.camera.zone.name,
      trade: v.description.match(/^([A-Z_]+) work/)?.[1] ?? "UNKNOWN",
      severity: v.severity,
      status: v.status,
    })),
    zoneBars: [...byZone.entries()],
    tradeSlices: [...byTrade.entries()],
    recommendations: buildRecommendations(byTrade, byZone),
  });

  const isoWeek = getISOWeek(weekStart);
  const url = await storePdf(projectId, `week-${isoWeek}`, pdf);

  // Also keep a local copy for offline report download fallback
  const local = join("data", "reports", projectId, `week-${isoWeek}.pdf`);
  await mkdir(dirname(local), { recursive: true });
  await writeFile(local, pdf);

  await db.report.upsert({
    where: {
      projectId_weekStart: { projectId, weekStart },
    },
    create: {
      projectId,
      weekStart,
      weekEnd,
      storagePath: url,
    },
    update: {
      weekEnd,
      storagePath: url,
    },
  });

  return url;
}

function buildRecommendations(
  byTrade: Map<string, number>,
  byZone: Map<string, number>
): string[] {
  const recs: string[] = [];
  const topTrade = [...byTrade.entries()].sort((a, b) => b[1] - a[1])[0];
  const topZone = [...byZone.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topTrade) {
    recs.push(
      `Brief the ${topTrade[0]} crew on sequence dependencies before shift start.`
    );
  }
  if (topZone) {
    recs.push(
      `Increase camera coverage / foreman presence in ${topZone[0]}.`
    );
  }
  if (recs.length === 0) {
    recs.push("No recurring patterns detected. Maintain current Hot Zone discipline.");
  }
  return recs;
}

interface WeeklyPdfInput {
  projectName: string;
  weekStart: Date;
  weekEnd: Date;
  total: number;
  lastWeek: number;
  trendArrow: string;
  critical: number;
  warning: number;
  mostViolatedZone: string;
  mostOffendingTrade: string;
  uptimePct: number;
  violations: Array<{
    date: string;
    zone: string;
    trade: string;
    severity: string;
    status: string;
  }>;
  zoneBars: Array<[string, number]>;
  tradeSlices: Array<[string, number]>;
  recommendations: string[];
}

/**
 * Renders the weekly report PDF buffer.
 * @param input - Report content
 * @returns PDF bytes
 */
export async function buildWeeklyPdf(input: WeeklyPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).text("Weekly Construction Enforcement Report", {
      align: "center",
    });
    doc.moveDown();
    doc.fontSize(12).text(`Project: ${input.projectName}`);
    doc.text(
      `Week: ${formatISO(input.weekStart, { representation: "date" })} → ${formatISO(input.weekEnd, { representation: "date" })}`
    );
    doc.text(`Generated: ${new Date().toISOString()}`);
    doc.moveDown();

    doc.fontSize(14).text("1. Cover");
    doc.fontSize(11).text("Build Guard AI — Sequence Compliance");
    doc.moveDown();

    doc.fontSize(14).text("2. Executive Summary");
    doc
      .fontSize(11)
      .text(
        `Total violations: ${input.total} (vs ${input.lastWeek} last week) ${input.trendArrow}`
      );
    doc.text(`Critical: ${input.critical} · Warning: ${input.warning}`);
    doc.text(`Most violated zone: ${input.mostViolatedZone}`);
    doc.text(`Most offending trade: ${input.mostOffendingTrade}`);
    doc.text(`Camera uptime: ${input.uptimePct}%`);
    doc.moveDown();

    doc.fontSize(14).text("3. Violation Log");
    doc.fontSize(9);
    for (const row of input.violations.slice(0, 40)) {
      doc.text(
        `${row.date} | ${row.zone} | ${row.trade} | ${row.severity} | ${row.status}`
      );
    }
    if (input.violations.length === 0) doc.text("No violations this week.");
    doc.moveDown();

    doc.fontSize(14).text("4. Zone Heatmap (counts)");
    doc.fontSize(11);
    for (const [zone, count] of input.zoneBars) {
      doc.text(`${zone}: ${"█".repeat(Math.min(count, 20))} (${count})`);
    }
    doc.moveDown();

    doc.fontSize(14).text("5. Trade Analysis");
    for (const [trade, count] of input.tradeSlices) {
      doc.text(`${trade}: ${count}`);
    }
    doc.moveDown();

    doc.fontSize(14).text("6. Top Photo Evidence");
    doc
      .fontSize(11)
      .text(
        "See linked SWO / frame paths in the dashboard for the highest-severity events."
      );
    doc.moveDown();

    doc.fontSize(14).text("7. Recommendations");
    for (const rec of input.recommendations) {
      doc.fontSize(11).text(`- ${rec}`);
    }
    doc.moveDown();

    doc.fontSize(14).text("8. Sign-off");
    doc.moveDown();
    doc.fontSize(11).text("PM: ______________________  Date: __________");
    doc.text("Foreman: _________________  Date: __________");
    doc.moveDown();
    doc
      .fontSize(9)
      .fillColor("#666")
      .text("Generated by Construction Enforcement System", { align: "center" });

    doc.end();
  });
}
