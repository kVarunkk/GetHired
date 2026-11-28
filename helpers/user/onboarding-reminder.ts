import type { OnboardingProgress } from "./onboarding-progress";

// The reminder email's limits and wording (OB-REQ-084). Pure.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** How old an account must be for each reminder. Its length is the most anyone gets. */
const REMINDER_AGES_MS = [DAY_MS, 5 * DAY_MS];
/** Accounts older than this get none. */
export const REMINDER_MAX_AGE_MS = 14 * DAY_MS;
export const REMINDER_MIN_AGE_MS = REMINDER_AGES_MS[0];
export const MAX_REMINDERS = REMINDER_AGES_MS.length;
/** Between two sends, for an account already past both ages when the first goes out. */
const REMINDER_GAP_MS = 3 * DAY_MS;

export function reminderDue({
  createdAt,
  sent,
  lastSentAt,
  now,
}: {
  createdAt: string;
  sent: number;
  lastSentAt: string | null;
  now: Date;
}): boolean {
  const age = now.getTime() - Date.parse(createdAt);
  if (!(age <= REMINDER_MAX_AGE_MS) || sent >= MAX_REMINDERS) return false;
  if (age < REMINDER_AGES_MS[sent]) return false;
  return !lastSentAt || now.getTime() - Date.parse(lastSentAt) >= REMINDER_GAP_MS;
}

/** The subject and the next step, from the one progress reader. */
export function reminderCopy(progress: OnboardingProgress): { subject: string; nextStep: string } {
  if (!progress.resume) {
    return {
      subject: "Add your resume to finish your GetHired profile",
      nextStep: "Next, add your resume. It fills in most of your profile for you.",
    };
  }
  return {
    subject: "Finish your GetHired profile",
    nextStep:
      progress.step === "details"
        ? "Next, confirm your details: your name, the roles you want, your experience and your skills."
        : "Next, confirm what you want: locations, job types and salary.",
  };
}
