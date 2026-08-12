import type { PrismaClient, Violation } from "@prisma/client";
import PDFDocument from "pdfkit";
import { startOfDay } from "date-fns";

import { storePdf } from "@/camera/frame-storage.js";

/**
 * Generates a Stop Work Order PDF, uploads it, and updates the violation.
 * @param violation - Violation record
 * @param annotatedFrameBuffer - Annotated JPEG evidence
 * @param db - Prisma client
 * @returns Public URL / local path of the PDF
 */
export async function generateSWO(
  violation: Violation,
  annotatedFrameBuffer: Buffer,
  db: PrismaClient
): Promise<string> {
  const project = await db.project.findUniqueOrThrow({
    where: { id: violation.projectId },
  });
  const frame = await db.capturedFrame.findUniqueOrThrow({
    where: { id: violation.frameId },
    include: { camera: { include: { zone: true } } },
  });

  const day = startOfDay(violation.detectedAt);
  const approvedTasks = await db.task.findMany({
    where: {
      zoneId: frame.camera.zoneId,
      scheduledStart: { lte: day },
      scheduledEnd: { gte: day },
    },
    orderBy: { scheduledStart: "asc" },
  });

  const swoNumber = `SWO-${violation.id.slice(-8).toUpperCase()}`;
  const pdfBuffer = await buildPdfBuffer({
    swoNumber,
    projectName: project.name,
    detectedAt: violation.detectedAt,
    description: violation.description,
    severity: violation.severity,
    zoneName: frame.camera.zone.name,
    approvedTasks: approvedTasks.map((t) => `${t.externalId}: ${t.name} (${t.tradeType})`),
    annotatedFrameBuffer,
  });

  const url = await storePdf(violation.projectId, violation.id, pdfBuffer);
  await db.violation.update({
    where: { id: violation.id },
    data: { swoPath: url },
  });
  return url;
}

interface PdfInput {
  swoNumber: string;
  projectName: string;
  detectedAt: Date;
  description: string;
  severity: string;
  zoneName: string;
  approvedTasks: string[];
  annotatedFrameBuffer: Buffer;
}

/**
 * Builds the SWO PDF bytes with pdfkit.
 * @param input - PDF content fields
 * @returns PDF buffer
 */
export async function buildPdfBuffer(input: PdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text("STOP WORK ORDER", { align: "center" });
    doc.moveDown();
    doc.fontSize(12).text(`SWO Number: ${input.swoNumber}`);
    doc.text(`Project: ${input.projectName}`);
    doc.text(`Date/Time: ${input.detectedAt.toISOString()}`);
    doc.text(`Severity: ${input.severity}`);
    doc.text(`Zone: ${input.zoneName}`);
    doc.moveDown();

    doc.fontSize(14).text("1. Violation Description");
    doc.fontSize(11).text(input.description);
    doc.moveDown();

    doc.fontSize(14).text("2. Photo Evidence");
    try {
      doc.image(input.annotatedFrameBuffer, {
        fit: [480, 280],
        align: "center",
      });
    } catch {
      doc.fontSize(11).text("(Evidence image could not be embedded)");
    }
    doc.moveDown();

    doc.fontSize(14).text("3. Approved Tasks for Zone Today");
    doc.fontSize(11);
    if (input.approvedTasks.length === 0) {
      doc.text("None");
    } else {
      for (const t of input.approvedTasks) {
        doc.text(`- ${t}`);
      }
    }
    doc.moveDown();

    doc.fontSize(14).text("4. Detected Unauthorized Trade");
    doc.fontSize(11).text(input.description);
    doc.moveDown();

    doc.fontSize(14).text("5. Instructions to Foreman");
    doc
      .fontSize(11)
      .text(
        "Stop work immediately in the affected zone. Contact the project manager. Do not resume until the sequence is corrected and this order is signed off."
      );
    doc.moveDown();

    doc.fontSize(14).text("Signature");
    doc.moveDown();
    doc.text("Name: ____________________________");
    doc.text("Date: ____________________________");
    doc.text("Signature: _______________________");
    doc.moveDown(2);
    doc
      .fontSize(9)
      .fillColor("#666")
      .text("Generated automatically by Construction Enforcement System", {
        align: "center",
      });

    doc.end();
  });
}
