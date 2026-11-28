import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isUuid } from "@/helpers/agent/auth";
import { deploymentUrl, INTERNAL_API_SECRET } from "@/utils/formatters";

// OB-REQ-084: the unsubscribe link in the onboarding reminder. The same scheme
// as helpers/job-alerts/pause-token.ts with its own purpose, so the key
// differs and no other token verifies here. It doesn't expire: an old email's
// link keeps working.

const PURPOSE = "onboarding-reminder-unsubscribe:v1";

const keyOf = () => {
  if (!INTERNAL_API_SECRET) throw new Error("INTERNAL_API_SECRET is not set");
  return createHmac("sha256", INTERNAL_API_SECRET).update(PURPOSE).digest();
};

const sign = (userId: string) => createHmac("sha256", keyOf()).update(userId).digest("base64url");

/** `<user id>.<signature>`. */
export function signReminderUnsubscribeToken(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

/** The user a token names, or null when it's malformed, tampered or signed for another purpose. */
export function verifyReminderUnsubscribeToken(token: string): string | null {
  if (!INTERNAL_API_SECRET) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [userId, signature] = parts;
  if (!isUuid(userId) || !signature) return null;
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}

/** The page behind the email's unsubscribe link (a button there turns the emails off). */
export const reminderUnsubscribeUrl = (userId: string) =>
  `${deploymentUrl()}/unsubscribe/onboarding/${signReminderUnsubscribeToken(userId)}`;

/** The `List-Unsubscribe` target: mail clients POST here in one click (RFC 8058). */
export const reminderOneClickUnsubscribeUrl = (userId: string) =>
  `${deploymentUrl()}/api/onboarding-reminders/unsubscribe/${signReminderUnsubscribeToken(userId)}`;
