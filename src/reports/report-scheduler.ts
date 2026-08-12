import cron from "node-cron";
import { startOfWeek, subWeeks } from "date-fns";

import { prisma } from "@/lib/prisma.js";
import { generateWeeklyReport } from "@/reports/weekly-report-generator.js";

/**
 * Schedules Monday 06:00 weekly report generation for all active projects.
 * @returns Cron task
 */
export function startReportScheduler(): ReturnType<typeof cron.schedule> {
  // 0 6 * * 1 = Monday 06:00 server local time
  return cron.schedule("0 6 * * 1", () => {
    void (async () => {
      const weekStart = startOfWeek(subWeeks(new Date(), 1), {
        weekStartsOn: 1,
      });
      const projects = await prisma.project.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true },
      });
      for (const project of projects) {
        try {
          const url = await generateWeeklyReport(project.id, weekStart, prisma);
          console.info(`[reports] ${project.name} → ${url}`);
          // Email delivery can be wired to Resend/SendGrid via REPORT_EMAIL_TO
          if (process.env.REPORT_EMAIL_TO) {
            console.info(
              `[reports] email stub → ${process.env.REPORT_EMAIL_TO}`
            );
          }
        } catch (err) {
          console.error(`[reports] failed project=${project.id}`, err);
        }
      }
    })();
  });
}
