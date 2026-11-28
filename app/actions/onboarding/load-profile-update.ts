"use server";

import { loadProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";
import { createClient } from "@/lib/supabase/server";

/** The open question about the main resume, for the agent's card (OB-REQ-110). No model call. */
export async function loadProfileUpdateOfferAction(): Promise<ProfileUpdateOffer | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? loadProfileUpdateOffer(user) : null;
}
