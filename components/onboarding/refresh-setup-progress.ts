import { mutate } from "swr";
import { PROFILE_API_KEY } from "@/utils/utils";
import { SETUP_CHECKLIST_KEY } from "./setup-checklist-key";

/**
 * Call after anything that can change onboarding progress: a resume added,
 * replaced or deleted, saved answers, or finishing. It reloads the checklist
 * everywhere it shows, and the profile that decides whether the sidebar has
 * one. Resolves once the profile has reloaded.
 */
export function refreshSetupProgress() {
  void mutate(SETUP_CHECKLIST_KEY);
  return mutate(PROFILE_API_KEY);
}
