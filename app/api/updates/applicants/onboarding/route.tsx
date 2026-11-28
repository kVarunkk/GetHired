import { reportError } from "@/helpers/posthog/report-error";
import { after, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { render } from "react-email";
import { headers } from "next/headers";
import { sendEmail, sendEmailForStatusUpdate } from "@/utils/email";
import OnboardingReminderEmail from "@/emails/OnboardingReminderEmail";
import { bonusOffered, ONBOARDING_BONUS_CREDITS } from "@/helpers/user/onboarding-config";
import { onboardingProgress } from "@/helpers/user/onboarding-progress";
import { REMINDER_MAX_AGE_MS, REMINDER_MIN_AGE_MS, reminderCopy, reminderDue } from "@/helpers/user/onboarding-reminder";
import {
  reminderOneClickUnsubscribeUrl,
  reminderUnsubscribeUrl,
} from "@/helpers/user/reminder-unsubscribe-token";
import { INTERNAL_API_SECRET } from "@/utils/formatters";

const BATCH_SIZE = 5;

type Service = ReturnType<typeof createServiceRoleClient>;

/** Who is due a reminder now (OB-REQ-084), with what their email needs. */
async function dueReminders(service: Service, now: Date) {
  const at = (ageMs: number) => new Date(now.getTime() - ageMs).toISOString();
  const { data: users, error } = await service
    .from("user_info")
    .select(
      "user_id, email, created_at, filled, full_name, desired_roles, experience_years, top_skills, preferred_locations, job_type, salary_currency, min_salary",
    )
    .eq("filled", false)
    .eq("is_promotion_active", true)
    .gte("created_at", at(REMINDER_MAX_AGE_MS))
    .lte("created_at", at(REMINDER_MIN_AGE_MS));
  if (error) throw new Error(`Database fetch failed: ${error.message}`);
  if (!users?.length) return [];

  const ids = users.map((user) => user.user_id);
  const [rows, resumes] = await Promise.all([
    service
      .from("applicant_onboarding")
      .select(
        "user_id, draft, suggested, bonus_eligible, bonus_granted_at, completed_at, reminders_sent, last_reminder_at",
      )
      .in("user_id", ids),
    service.from("resumes").select("user_id").in("user_id", ids).not("content", "is", null),
  ]);
  const failed = rows.error ?? resumes.error;
  if (failed) throw new Error(`Database fetch failed: ${failed.message}`);

  const rowOf = new Map((rows.data ?? []).map((row) => [row.user_id, row]));
  const withResume = new Set((resumes.data ?? []).map((resume) => resume.user_id));

  return users.flatMap((user) => {
    const row = rowOf.get(user.user_id);
    const sent = row?.reminders_sent ?? 0;
    const lastSentAt = row?.last_reminder_at ?? null;
    // Someone who finished once and has `filled` off again isn't reminded.
    if (!user.email || !user.created_at || row?.completed_at) return [];
    if (!reminderDue({ createdAt: user.created_at, sent, lastSentAt, now })) return [];
    const draft = row?.draft;
    const progress = onboardingProgress({
      userInfo: user,
      draft: draft && typeof draft === "object" && !Array.isArray(draft) ? draft : {},
      suggested: row?.suggested ?? [],
      hasResume: withResume.has(user.user_id),
    });
    return [
      {
        userId: user.user_id,
        email: user.email,
        sent,
        lastSentAt,
        progress,
        bonus: bonusOffered(row ? row.bonus_eligible && !row.bonus_granted_at : true),
      },
    ];
  });
}

type Reminder = Awaited<ReturnType<typeof dueReminders>>[number];

/** Counts the send before making it, so two runs can't both send. False when another run got there. */
async function claimReminder(service: Service, { userId, sent }: Reminder, now: Date) {
  const { error: createError } = await service
    .from("applicant_onboarding")
    .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (createError) throw createError;
  const { data, error } = await service
    .from("applicant_onboarding")
    .update({ reminders_sent: sent + 1, last_reminder_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("reminders_sent", sent)
    .select("user_id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/** After a failed send, so a later run tries again. */
async function releaseReminder(service: Service, { userId, sent, lastSentAt }: Reminder) {
  const { error } = await service
    .from("applicant_onboarding")
    .update({ reminders_sent: sent, last_reminder_at: lastSentAt })
    .eq("user_id", userId)
    .eq("reminders_sent", sent + 1);
  if (error) reportError("[onboarding update] release failed", error);
}

async function sendReminder(reminder: Reminder) {
  const { subject, nextStep } = reminderCopy(reminder.progress);
  const email = (
    <OnboardingReminderEmail
      userName={reminder.email.split("@")[0]}
      nextStep={nextStep}
      bonusCredits={reminder.bonus ? ONBOARDING_BONUS_CREDITS : 0}
      unsubscribeUrl={reminderUnsubscribeUrl(reminder.userId)}
    />
  );
  await sendEmail({
    toEmail: reminder.email,
    subject,
    htmlContent: await render(email),
    textContent: await render(email, { plainText: true }),
    headers: {
      "List-Unsubscribe": `<${reminderOneClickUnsubscribeUrl(reminder.userId)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
}

export async function GET() {
  const headersList = await headers();
  const cronSecret = headersList.get("x-internal-secret");

  if (cronSecret !== INTERNAL_API_SECRET) {
    reportError("CRON Unauthorized Access Attempt: Secret Mismatch");
    return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
  }

  const service = createServiceRoleClient();

  try {
    const now = new Date();
    const reminders = await dueReminders(service, now);

    after(async () => {
      let sentCount = 0;
      // User ids only: the report names no addresses.
      const failures: string[] = [];

      for (let i = 0; i < reminders.length; i += BATCH_SIZE) {
        await Promise.all(
          reminders.slice(i, i + BATCH_SIZE).map(async (reminder) => {
            let claimed = false;
            try {
              claimed = await claimReminder(service, reminder, now);
              if (!claimed) return;
              await sendReminder(reminder);
              sentCount++;
            } catch (error) {
              reportError("[onboarding update] email failed", error);
              failures.push(`- ${reminder.userId}: ${error instanceof Error ? error.message : String(error)}`);
              if (claimed) await releaseReminder(service, reminder);
            }
          }),
        );
      }

      await sendEmailForStatusUpdate(
        [
          `ONBOARDING REMINDER REPORT (${now.toISOString()})`,
          `Due: ${reminders.length}`,
          `Successful Sends: ${sentCount}`,
          `Failed Sends: ${failures.length}`,
          ...failures,
        ].join("\n"),
      );
    });

    return NextResponse.json({
      success: true,
      message: `Processing ${reminders.length} reminders. Results will be emailed to admin.`,
    });
  } catch (e) {
    reportError("Critical processing error:", e);
    await sendEmailForStatusUpdate(
      [
        `ONBOARDING REMINDER REPORT (${new Date().toISOString()})`,
        "CRITICAL FAILURE:",
        `Error: ${e instanceof Error ? e.message : String(e)}`,
      ].join("\n"),
    );
    return NextResponse.json({ error: "Internal server error during reminder process" }, { status: 500 });
  }
}
