import type { Violation } from "@prisma/client";
import admin from "firebase-admin";

let initialized = false;

/**
 * Ensures Firebase Admin is initialized when credentials exist.
 */
function ensureFirebase(): boolean {
  if (initialized) return true;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey || projectId === "your-project-id") {
    return false;
  }
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
  initialized = true;
  return true;
}

/**
 * Builds FCM notification payload for a violation.
 * @param violation - Violation record
 * @returns Title/body/data payload
 */
export function buildViolationPushPayload(violation: Violation): {
  title: string;
  body: string;
  data: Record<string, string>;
} {
  return {
    title: "Sequence Violation Detected",
    body: `Violation ${violation.id}: ${violation.description.slice(0, 120)}`,
    data: {
      violationId: violation.id,
      projectId: violation.projectId,
      severity: violation.severity,
      frameUrl: violation.swoPath ?? "",
    },
  };
}

/**
 * Sends push notifications via FCM (dry-run when Firebase is not configured).
 * @param violation - Violation record
 * @param fcmTokens - Device tokens
 */
export async function sendViolationPush(
  violation: Violation,
  fcmTokens: string[]
): Promise<void> {
  const payload = buildViolationPushPayload(violation);
  if (!ensureFirebase()) {
    console.info("[push:dry-run]", { tokens: fcmTokens, payload });
    return;
  }

  await admin.messaging().sendEachForMulticast({
    tokens: fcmTokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: payload.data,
  });
}
