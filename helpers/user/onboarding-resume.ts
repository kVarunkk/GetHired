import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/utils/types/database.types";

// Which resumes onboarding can use (OB-REQ-130). The same rule as
// `loadOnboardingState`'s readable resumes, which progress is read from.

export const INVALID_RESUME_ERROR = "We couldn't read this resume. Upload it again or choose another one.";
export const RESUME_NOT_FOUND_ERROR = "Resume not found.";

export const isReadableResume = (resume: { parsing_failed: boolean | null; content: Json | null }) =>
  !resume.parsing_failed && resume.content !== null;

/** `userId` must come from the session or tool context. Database errors are thrown. */
export async function checkOnboardingResume(
  client: SupabaseClient<Database>,
  userId: string,
  resumeId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await client
    .from("resumes")
    .select("parsing_failed, content")
    .eq("id", resumeId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ok: false, error: RESUME_NOT_FOUND_ERROR };
  return isReadableResume(data) ? { ok: true } : { ok: false, error: INVALID_RESUME_ERROR };
}
