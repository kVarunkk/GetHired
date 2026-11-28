"use server";

import { z } from "zod";
import { prepareProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import type { ProfileChange } from "@/helpers/user/profile-updates";
import { createClient } from "@/lib/supabase/server";

/**
 * For an onboarded person who picked another resume on /get-started: the
 * differences to show on the details step, before they submit (OB-REQ-109).
 */
export async function previewProfileUpdateAction(input: { resumeId: string }): Promise<ProfileChange[]> {
  const resumeId = z.string().uuid().safeParse(input?.resumeId);
  if (!resumeId.success) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  return (await prepareProfileUpdateOffer(user, resumeId.data, "form"))?.changes ?? [];
}
