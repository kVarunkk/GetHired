import "server-only";
import { createClient } from "@/lib/supabase/server";

/** The session's applicant, for the onboarding actions. The user never comes from input. */
export async function requireApplicant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Authentication required." };
  if (user.app_metadata?.type === "company") {
    return { ok: false as const, error: "Onboarding is for job seeker accounts." };
  }
  return { ok: true as const, supabase, user };
}
