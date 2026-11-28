import type { ProfileUpdateOffer } from "@/helpers/user/profile-updates";
import type { AgentToolContext } from "./shared";

/**
 * Where the model learns of a pending offer: the call that changed the main
 * resume, or a later profile read (OB-REQ-110, OB-REQ-111, OB-REQ-112).
 */
type Found = "changed" | "profile";

const MESSAGES: Record<AgentToolContext["surface"], Record<Found, string>> = {
  agent: {
    changed:
      "The new main resume says some things the profile doesn't. Call reviewProfileUpdates with this offerId as the last thing in your reply, so the user can choose on the card. Don't ask in text too, and never apply these with updateMyPreferences.",
    profile:
      "An update from the main resume is waiting for the user's answer. Only if they're asking about their profile or matches, answer that and then call reviewProfileUpdates with this offerId; otherwise don't bring it up. Never apply these with updateMyPreferences.",
  },
  mcp: {
    changed:
      "The new main resume says some things the profile doesn't. Offer to show them with get_profile_update_offer, and apply only what the user chooses, with apply_profile_updates. Never apply these with update_my_preferences.",
    profile:
      "An update from the main resume is waiting for the user's answer. Only if they're asking about their profile or matches, offer to show it with get_profile_update_offer. Apply only what they choose, with apply_profile_updates, never with update_my_preferences.",
  },
};

/** The pending offer as the model sees it: which fields differ, never their values. */
export const profileUpdateNote = (
  offer: ProfileUpdateOffer,
  surface: AgentToolContext["surface"],
  found: Found,
) => ({
  offerId: offer.offerId,
  fields: offer.changes.map((change) => change.field),
  message: MESSAGES[surface][found],
});
