import "server-only";
import { phoneCountrySchema, phoneSchema } from "@/helpers/phone/phone-schema";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// The one place the applicant's phone number is read from input and written
// (OB-REQ-014 to OB-REQ-018). It lives in `applicant_contacts`, never in
// `user_info`, and is never logged or sent to analytics.

/** What a request does to the saved number. `undefined` keeps it. */
export type ContactChange = { phone: null } | { phone: string; phone_country?: string | null } | undefined;

/**
 * Reads `phone` and `phone_country` out of untrusted input (OB-REQ-016): not
 * sent keeps the saved number, sent empty removes it, and one that isn't a
 * full number is left out, so it never blocks the rest of a save.
 */
export function contactChange(input: unknown): ContactChange {
  if (!input || typeof input !== "object") return undefined;
  const { phone, phone_country } = input as { phone?: unknown; phone_country?: unknown };
  if (phone === undefined) return undefined;
  if (phone === null || (typeof phone === "string" && !phone.trim())) return { phone: null };
  const number = phoneSchema.safeParse(phone);
  if (!number.success) return undefined;
  if (phone_country === null || phone_country === "") return { phone: number.data, phone_country: null };
  const country = phoneCountrySchema.safeParse(phone_country);
  return country.success ? { phone: number.data, phone_country: country.data } : { phone: number.data };
}

/**
 * Applies a change outside the completion RPC, which writes the number itself.
 * `userId` must come from the session or tool context. Database errors are
 * thrown.
 */
export async function saveApplicantContact(userId: string, change: ContactChange) {
  if (!change) return;
  const service = createServiceRoleClient();

  if (change.phone === null) {
    const { error } = await service.from("applicant_contacts").delete().eq("user_id", userId);
    if (error) throw error;
    return;
  }

  const { data: saved, error: readError } = await service
    .from("applicant_contacts")
    .select("phone, phone_country, phone_verified_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) throw readError;
  const unchanged = saved?.phone === change.phone;

  const { error } = await service.from("applicant_contacts").upsert(
    {
      user_id: userId,
      phone: change.phone,
      phone_country:
        change.phone_country !== undefined ? change.phone_country : unchanged ? (saved?.phone_country ?? null) : null,
      // Any change to the number clears it (OB-REQ-018).
      phone_verified_at: unchanged ? (saved?.phone_verified_at ?? null) : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}
