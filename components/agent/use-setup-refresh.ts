import { useEffect, useRef } from "react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { refreshSetupProgress } from "@/components/onboarding/refresh-setup-progress";

/** The chat's tools that can change onboarding progress. */
const SETUP_TOOLS = new Set([
  "requestResumeUpload",
  "createResume",
  "duplicateResume",
  "deleteResume",
  "saveOnboardingProgress",
  "completeOnboarding",
]);

const finishedSetupCalls = (messages: UIMessage[]) =>
  messages.flatMap((message) =>
    message.parts.flatMap((part) =>
      isToolUIPart(part) && part.state === "output-available" && SETUP_TOOLS.has(getToolName(part))
        ? [part.toolCallId]
        : [],
    ),
  );

/**
 * Updates the setup checklist as soon as the chat changes something it shows,
 * while the reply is still going. Calls that were already finished when the
 * chat opened don't count.
 */
export function useSetupRefresh(messages: UIMessage[]) {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const finished = finishedSetupCalls(messages);
    if (!seen.current) {
      seen.current = new Set(finished);
      return;
    }
    const fresh = finished.filter((id) => !seen.current!.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) seen.current.add(id);
    void refreshSetupProgress();
  }, [messages]);
}
