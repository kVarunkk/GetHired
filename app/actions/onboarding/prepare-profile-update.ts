"use server";

import { z } from "zod";
import { loadProfileUpdateOffer, prepareProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";
import { createClient } from "@/lib/supabase/server";

/**
 * After the main resume changed on a page: what there is to ask, or null
 * (OB-REQ-108). Reads the resume once per revision, so the dialog shows a
 * loading state while it runs.
 */
export async function prepareProfileUpdateAction(input: {
  resumeId: string;
}): Promise<ProfileUpdateOffer | null> {
  const resumeId = z.string().uuid().safeParse(input?.resumeId);
  if (!resumeId.success) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  await prepareProfileUpdateOffer(user, resumeId.data, "resumes");
  // Only a question about the main resume: a replaced file may not be it.
  const offer = await loadProfileUpdateOffer(user);
  return offer?.resumeId === resumeId.data ? offer : null;
}
