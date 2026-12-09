"use server";

import { z } from "zod";
import { requireApplicant } from "@/helpers/user/require-applicant";
import { applyFeedChanges, type ApplyResult } from "@/helpers/jobs/feed-advice";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";

const list = z.array(z.string().trim().min(1).max(200)).min(1).max(50).optional();
const input = z.object({
  picks: z.array(z.object({ kind: z.enum(["job_type", "role"]), value: z.string().min(1).max(200) })).max(10),
  skills: list,
  locations: list,
});

/** The jobs page's feed suggestions, one or all at once. The user comes from the session. */
export async function applyFeedChangesAction(changes: z.infer<typeof input>): Promise<ApplyResult> {
  const session = await requireApplicant();
  if (!session.ok) return { ok: false, error: "Sign in with a job seeker account." };
  const parsed = input.safeParse(changes);
  if (!parsed.success) return { ok: false, error: "Check what you entered and try again." };

  try {
    return await applyFeedChanges(session.supabase, session.user.id, parsed.data);
  } catch (error) {
    await eventCaptureServerException({ error, distinctId: session.user.id, properties: { flow: "apply_feed_suggestion" } });
    return { ok: false, error: "We couldn't update your profile. Please try again." };
  }
}
