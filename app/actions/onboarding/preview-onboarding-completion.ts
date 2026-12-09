"use server";

import { finishingValues, onboardingInputFields, toInputFields, toProfileColumns } from "@/helpers/agent/tools/onboarding";
import { reportError } from "@/helpers/posthog/report-error";
import { getUserFromRequest } from "@/lib/supabase/get-user-from-request";
import { createClient } from "@/lib/supabase/server";

export type PreviewOnboardingCompletionResult = { ok: true; saved: Record<string, unknown> } | { ok: false };

const isEmpty = (value: unknown) => value === null || value === "" || (Array.isArray(value) && value.length === 0);

/**
 * SERVER ACTION: for the agent's `completeOnboarding` approval card, the saved
 * draft values that finishing adds to the ones in the call, so the user
 * approves everything that reaches their profile. Writes nothing. The user
 * comes from the session.
 */
export async function previewOnboardingCompletionAction(input: unknown): Promise<PreviewOnboardingCompletionResult> {
  const user = await getUserFromRequest();
  const parsed = onboardingInputFields.partial().safeParse(input);
  if (!user || !parsed.success) return { ok: false };

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("applicant_onboarding")
    .select("draft, suggested")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    reportError("[ONBOARDING_COMPLETION_PREVIEW_FAILED]:", error.code);
    return { ok: false };
  }

  const given = toProfileColumns(parsed.data);
  const added = Object.entries(finishingValues(given, row)).filter(
    ([column, value]) => !(column in given) && !isEmpty(value),
  );
  return { ok: true, saved: toInputFields(Object.fromEntries(added)) };
}
