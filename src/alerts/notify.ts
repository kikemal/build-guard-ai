import type { PrismaClient, Violation } from "@prisma/client";

import { emitToProject } from "@/api/websocket.js";
import { sendViolationPush } from "@/alerts/push.js";
import { sendViolationSMS } from "@/alerts/sms.js";

/**
 * Emits websocket event and sends SMS/push to project FOREMAN/OWNER users.
 * @param db - Prisma client
 * @param projectId - Project id
 * @param violation - Persisted violation
 * @param zone - Optional zone payload for clients
 * @param frame - Optional frame payload for clients
 */
export async function notifyViolationRecipients(
  db: PrismaClient,
  projectId: string,
  violation: Violation,
  zone: unknown = null,
  frame: unknown = null
): Promise<void> {
  emitToProject(projectId, "violation:new", { violation, zone, frame });

  const users = await db.projectUser.findMany({
    where: {
      projectId,
      role: { in: ["FOREMAN", "OWNER"] },
    },
  });
  const phones = users.map((u) => u.phone).filter((p): p is string => !!p);
  const tokens = users.map((u) => u.fcmToken).filter((t): t is string => !!t);

  if (phones.length > 0) {
    await sendViolationSMS(violation, phones);
  }
  if (tokens.length > 0) {
    await sendViolationPush(violation, tokens);
  }
}
