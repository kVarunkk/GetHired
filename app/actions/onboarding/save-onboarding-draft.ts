"use server";

import { z } from "zod";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { saveOnboardingDraft, type SaveDraftResult } from "@/helpers/user/onboarding-draft";
import { requireApplicant } from "@/helpers/user/require-applicant";

const optionsSchema = z.object({ step: z.enum(["resume", "details", "preferences"]).optional() });

/**
 * The /get-started form's automatic save (OB-REQ-041). `step` is sent when the
 * save is a step's Next. The user always comes from the session.
 */
export async function saveOnboardingDraftAction(
  patch: Record<string, unknown>,
  options: z.input<typeof optionsSchema> = {},
): Promise<SaveDraftResult> {
  const applicant = await requireApplicant();
  if (!applicant.ok) return applicant;

  const parsed = optionsSchema.safeParse(options);
  if (!parsed.success) return { ok: false, error: "Nothing to save." };

  try {
    return await saveOnboardingDraft(applicant.user, patch, "form", parsed.data);
  } catch (error) {
    await eventCaptureServerException({
      error,
      distinctId: applicant.user.id,
      properties: { flow: "save_onboarding_draft" },
    });
    return { ok: false, error: "We couldn't save your progress. Please try again." };
  }
}
