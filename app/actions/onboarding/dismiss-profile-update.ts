"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { dismissProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import { createClient } from "@/lib/supabase/server";
import { answerSurface } from "./answer-surface";

/** "Keep my profile" in the dialog or on the agent's card. */
export async function dismissProfileUpdateAction(input: {
  offerId: string;
  surface?: "resumes" | "agent";
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const offerId = z.string().uuid().safeParse(input?.offerId);
  const surface = answerSurface.parse(input?.surface);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !offerId.success) return { ok: false, error: "Couldn't save your answer. Please try again." };

  const result = await dismissProfileUpdateOffer(user, offerId.data, surface);
  if (result.ok) revalidatePath("/resume");
  return result;
}
