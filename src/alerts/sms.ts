import type { Violation } from "@prisma/client";
import twilio from "twilio";

/**
 * Builds the SMS body for a violation alert.
 * @param violation - Violation record
 * @param projectName - Project display name
 * @param zoneName - Zone display name
 * @param frameUrl - Evidence URL
 * @returns SMS text
 */
export function buildViolationSmsBody(
  violation: Violation,
  projectName: string,
  zoneName: string,
  frameUrl: string
): string {
  return `VIOLATION at ${projectName} Zone ${zoneName} — sequence issue detected (${violation.severity}). Photo: ${frameUrl}. Reply STOP to silence for 1h.`;
}

/**
 * Sends SMS alerts to foremen via Twilio (no-op when credentials missing).
 * @param violation - Violation record
 * @param foremenPhones - Destination phone numbers
 */
export async function sendViolationSMS(
  violation: Violation,
  foremenPhones: string[]
): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  const body = buildViolationSmsBody(
    violation,
    "Project",
    "Zone",
    violation.swoPath ?? "n/a"
  );

  if (!sid || !token || !from || sid.startsWith("AC...") || sid === "AC...") {
    console.info("[sms:dry-run]", { to: foremenPhones, body });
    return;
  }

  const client = twilio(sid, token);
  await Promise.all(
    foremenPhones.map((to) =>
      client.messages.create({
        to,
        from,
        body,
      })
    )
  );
}
