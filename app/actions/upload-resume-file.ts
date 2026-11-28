"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { resumeFromUpload } from "@/helpers/resumes/resume-from-upload";
import { ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import { storeResumeSuggestions } from "@/helpers/user/onboarding-draft";
import { captureOnboardingEvent, type OnboardingSurface } from "@/helpers/user/onboarding-events";
import { createClient } from "@/lib/supabase/server";
import { PostHogEvent } from "@/utils/types";

const MISSING_DATA = { error: "Missing required upload data." };

/** Suggests profile values from the new resume. A failure never fails the upload (OB-REQ-024). */
async function prefill(user: { id: string }, resumeId: string, surface: OnboardingSurface) {
  try {
    // Forced: a replaced file keeps its id.
    const stored = await storeResumeSuggestions(user, resumeId, surface, { force: true });
    return stored.ok ? stored.prefilled : 0;
  } catch (error) {
    await eventCaptureServerException({ error, distinctId: user.id, properties: { flow: "onboarding_prefill" } });
    return 0;
  }
}

/**
 * Parses an uploaded resume in the request and returns the saved resume
 * (RE-REQ-011). The file is never stored. `replaceResumeId` overwrites one of
 * the user's resumes instead of adding one (RE-REQ-021). `surface` only labels
 * the onboarding event: `agent` from the chat's upload widget, else the form.
 */
export async function uploadResumeAction(
  formData: FormData,
): Promise<{ success?: boolean; resumeId?: string; error?: string }> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: "Authentication required." };
  }

  const file = formData.get("file");
  if (!(file instanceof File)) return MISSING_DATA;

  const replace = formData.get("replaceResumeId");
  if (replace !== null && !z.string().uuid().safeParse(replace).success) return MISSING_DATA;

  try {
    const result = await resumeFromUpload(supabase, user, file, {
      ...(replace ? { replaceResumeId: replace as string } : {}),
      // The database gives a slot only to someone who isn't onboarded (OB-REQ-006).
      ...(ONBOARDING_V2_ENABLED ? { freeOnboardingParse: true } : {}),
    });
    if (!result.ok) return { error: result.error };

    revalidatePath("/resume");
    const surface = formData.get("surface") === "agent" ? "agent" : "form";
    const isOnboarding = async () => {
      const { data: profile } = await supabase.from("user_info").select("filled").eq("user_id", user.id).maybeSingle();
      return profile?.filled === false;
    };
    const captureAdded = (prefilled: number) =>
      captureOnboardingEvent(PostHogEvent.OnboardingResumeAdded, user.id, {
        surface,
        free: result.free === true,
        prefilled_fields: prefilled,
      });

    if (!ONBOARDING_V2_ENABLED) {
      after(async () => {
        if (await isOnboarding()) await captureAdded(0);
      });
    } else if (await isOnboarding()) {
      // In the request: the caller reads the suggestions as soon as this returns.
      const prefilled = await prefill(user, result.resumeId, surface);
      after(() => captureAdded(prefilled));
    }
    return { success: true, resumeId: result.resumeId };
  } catch (err: unknown) {
    await eventCaptureServerException({
      error: err,
      distinctId: user.id,
      properties: { flow: "upload_resume_file" },
    });
    return { error: "We couldn't save this resume. Please try again." };
  }
}
