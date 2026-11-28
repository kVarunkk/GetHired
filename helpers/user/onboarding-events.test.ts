import { beforeEach, describe, expect, it, vi } from "vitest";
import { eventCaptureServer } from "@/helpers/posthog/EventCaptureServer";
import { PostHogEvent } from "@/utils/types";
import { captureOnboardingEvent, ONBOARDING_EVENT_PROPERTIES } from "./onboarding-events";

vi.mock("@/helpers/posthog/EventCaptureServer", () => ({ eventCaptureServer: vi.fn() }));

const sent = () => vi.mocked(eventCaptureServer).mock.calls[0][0];

beforeEach(() => vi.clearAllMocks());

describe("onboarding events (OB-REQ-090)", () => {
  it("allows only the spec's properties for each event", () => {
    expect(ONBOARDING_EVENT_PROPERTIES).toEqual({
      onboarding_started: ["surface"],
      onboarding_resume_added: ["surface", "free", "prefilled_fields"],
      onboarding_progress_saved: ["surface", "step", "missing_count"],
      onboarding_completed: ["surface", "credits_awarded", "minutes_since_signup"],
    });
  });

  it("drops any other key, so profile values never reach PostHog", async () => {
    const properties = {
      surface: "form" as const,
      credits_awarded: 0,
      minutes_since_signup: 12,
      full_name: "Ada",
      phone: "+919999999999",
      min_salary: 1,
    };
    await captureOnboardingEvent(PostHogEvent.OnboardingCompleted, "u1", properties);

    expect(sent()).toEqual({
      event: "onboarding_completed",
      distinctId: "u1",
      properties: { surface: "form", credits_awarded: 0, minutes_since_signup: 12 },
    });
  });

  it("marks the first start on the person, so repeats can be deduped", async () => {
    await captureOnboardingEvent(PostHogEvent.OnboardingStarted, "u1", { surface: "agent" });

    expect(sent().properties).toEqual({
      surface: "agent",
      $set_once: { onboarding_started_at: expect.any(String) },
    });
  });
});
