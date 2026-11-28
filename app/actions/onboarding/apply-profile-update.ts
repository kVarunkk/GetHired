"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { applyProfileUpdates, type ApplyProfileUpdatesResult } from "@/helpers/user/profile-update-offers";
import { PROFILE_UPDATE_FIELDS } from "@/helpers/user/profile-updates";
import { createClient } from "@/lib/supabase/server";
import { answerSurface } from "./answer-surface";

// Field names and skill names only: the values come from the stored offer.
const inputSchema = z.object({
  offerId: z.string().uuid(),
  selection: z.object({
    fields: z.array(z.enum(PROFILE_UPDATE_FIELDS)).max(PROFILE_UPDATE_FIELDS.length),
    skills: z.array(z.string().max(100)).max(100).optional(),
  }),
  surface: answerSurface,
});

/** "Update profile" in the dialog or on the agent's card. */
export async function applyProfileUpdateAction(input: unknown): Promise<ApplyProfileUpdatesResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pick at least one change." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const result = await applyProfileUpdates(user, parsed.data.offerId, parsed.data.selection, parsed.data.surface);
  if (result.ok) revalidatePath("/resume");
  return result;
}
