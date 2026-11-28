"use server";

import { z } from "zod";
import { importClaimResume } from "@/helpers/candidates/claim-prefill";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import {
  loadOnboardingState,
  storeResumeSuggestions,
  type OnboardingState,
} from "@/helpers/user/onboarding-draft";
import { requireApplicant } from "@/helpers/user/require-applicant";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const choiceSchema = z.union([
  z.object({ resumeId: z.string().uuid() }),
  z.object({ claimToken: z.string().min(1).max(200) }),
]);

type Result = { ok: true; resumeId: string; state: OnboardingState } | { ok: false; error: string };

/**
 * Step 1's Next, for a resume that wasn't just uploaded: one of the user's
 * own, or the one a claimed company has on file, imported here rather than at
 * Finish (OB-REQ-047). Returns the onboarding state with its suggestions.
 */
export async function chooseOnboardingResumeAction(choice: z.input<typeof choiceSchema>): Promise<Result> {
  const applicant = await requireApplicant();
  if (!applicant.ok) return applicant;
  const { supabase, user } = applicant;

  const parsed = choiceSchema.safeParse(choice);
  if (!parsed.success) return { ok: false, error: "Please upload your resume." };

  try {
    let resumeId: string;
    if ("claimToken" in parsed.data) {
      const imported = await importClaimResume(supabase, createServiceRoleClient(), user, parsed.data.claimToken);
      if (!imported.ok) return { ok: false, error: imported.error };
      resumeId = imported.resumeId;
    } else {
      resumeId = parsed.data.resumeId;
    }

    // Skipped for the resume already read, so going back doesn't read it twice.
    const stored = await storeResumeSuggestions(user, resumeId, "form");
    if (!stored.ok) return stored;
    return { ok: true, resumeId, state: await loadOnboardingState({ supabase, userId: user.id }) };
  } catch (error) {
    await eventCaptureServerException({
      error,
      distinctId: user.id,
      properties: { flow: "choose_onboarding_resume" },
    });
    return { ok: false, error: "We couldn't use this resume. Please try again." };
  }
}
