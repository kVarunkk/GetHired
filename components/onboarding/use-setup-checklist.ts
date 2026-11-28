"use client";

import useSWR from "swr";
import { getSetupChecklistAction } from "@/app/actions/onboarding/get-setup-checklist";
import { ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import { SETUP_CHECKLIST_KEY } from "./setup-checklist-key";

/**
 * The user's setup progress, for everything that points at onboarding. One SWR
 * key, so a page with several of them loads it once (OB-REQ-075). `data` is
 * undefined while loading and null when there's nothing to show.
 */
export function useSetupChecklist(enabled = true) {
  return useSWR(enabled && ONBOARDING_V2_ENABLED ? SETUP_CHECKLIST_KEY : null, () => getSetupChecklistAction(), {
    // Another tab, or an assistant over MCP, may have moved setup on.
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  });
}
