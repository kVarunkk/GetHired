"use server";

import { z } from "zod";
import { requireApplicant } from "@/helpers/user/require-applicant";
import { applyFeedSuggestion, type ApplyResult } from "@/helpers/jobs/feed-advice";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";

const input = z.object({ kind: z.enum(["job_type", "role"]), value: z.string().min(1).max(200) });

/** The jobs page's "apply" button on a feed suggestion. The user comes from the session. */
export async function applyFeedSuggestionAction(choice: z.infer<typeof input>): Promise<ApplyResult> {
  const session = await requireApplicant();
  if (!session.ok) return { ok: false, error: "Sign in with a job seeker account." };
  const parsed = input.safeParse(choice);
  if (!parsed.success) return { ok: false, error: "That suggestion is no longer available." };

  try {
    return await applyFeedSuggestion(session.supabase, session.user.id, parsed.data);
  } catch (error) {
    await eventCaptureServerException({ error, distinctId: session.user.id, properties: { flow: "apply_feed_suggestion" } });
    return { ok: false, error: "We couldn't update your profile. Please try again." };
  }
}
