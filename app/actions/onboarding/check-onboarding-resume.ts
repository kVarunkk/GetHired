"use server";

import { z } from "zod";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { checkOnboardingResume } from "@/helpers/user/onboarding-resume";
import { requireApplicant } from "@/helpers/user/require-applicant";

const inputSchema = z.object({ resumeId: z.string().uuid() });

/**
 * Step 1's Next for an onboarded person who picked another resume (OB-REQ-130).
 * Before onboarding, `chooseOnboardingResumeAction` checks it.
 */
export async function checkOnboardingResumeAction(
  input: z.input<typeof inputSchema>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const applicant = await requireApplicant();
  if (!applicant.ok) return applicant;
  const { supabase, user } = applicant;

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please upload your resume." };

  try {
    return await checkOnboardingResume(supabase, user.id, parsed.data.resumeId);
  } catch (error) {
    await eventCaptureServerException({
      error,
      distinctId: user.id,
      properties: { flow: "check_onboarding_resume" },
    });
    return { ok: false, error: "We couldn't use this resume. Please try again." };
  }
}
