import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { PostHogEvent } from "@/utils/types";

/** Where onboarding is happening: the /get-started form (or another page), the chat agent or MCP. */
export type OnboardingSurface = "form" | "agent" | "mcp";

type OnboardingEventProperties = {
  [PostHogEvent.OnboardingStarted]: { surface: OnboardingSurface };
  [PostHogEvent.OnboardingResumeAdded]: { surface: OnboardingSurface; free: boolean; prefilled_fields: number };
  [PostHogEvent.OnboardingProgressSaved]: { surface: OnboardingSurface; step: string; missing_count: number };
  [PostHogEvent.OnboardingCompleted]: {
    surface: OnboardingSurface;
    credits_awarded: number;
    minutes_since_signup: number | null;
  };
};

type OnboardingEvent = keyof OnboardingEventProperties;

/**
 * Everything these events may carry (OB-REQ-090). Counts and flags only: never
 * a name, phone number, salary, resume text or any other profile value.
 */
export const ONBOARDING_EVENT_PROPERTIES: { [E in OnboardingEvent]: (keyof OnboardingEventProperties[E])[] } = {
  [PostHogEvent.OnboardingStarted]: ["surface"],
  [PostHogEvent.OnboardingResumeAdded]: ["surface", "free", "prefilled_fields"],
  [PostHogEvent.OnboardingProgressSaved]: ["surface", "step", "missing_count"],
  [PostHogEvent.OnboardingCompleted]: ["surface", "credits_awarded", "minutes_since_signup"],
};

/**
 * The one way the onboarding events are captured. `userId` comes from the
 * session. Call it from `after()`; it never throws.
 */
export async function captureOnboardingEvent<E extends OnboardingEvent>(
  event: E,
  userId: string,
  properties: OnboardingEventProperties[E],
) {
  const allowed: Record<string, unknown> = {};
  for (const key of ONBOARDING_EVENT_PROPERTIES[event] as (keyof OnboardingEventProperties[E] & string)[]) {
    allowed[key] = properties[key];
  }

  await eventCaptureServer({
    event,
    distinctId: userId,
    properties:
      event === PostHogEvent.OnboardingStarted
        ? // It can fire more than once; the person keeps the first time.
          { ...allowed, $set_once: { onboarding_started_at: new Date().toISOString() } }
        : allowed,
  });
}
