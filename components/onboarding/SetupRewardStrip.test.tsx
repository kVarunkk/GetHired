import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { agentPromptHref, ONBOARDING_PROMPT, takePendingPrompt } from "@/helpers/agent/prompt-draft";
import type { SessionUser } from "@/lib/supabase/get-session-user";
import SetupRewardStrip from "./SetupRewardStrip";
import { useSetupChecklist } from "./use-setup-checklist";

vi.mock("./use-setup-checklist", () => ({ useSetupChecklist: vi.fn() }));

const applicant = (metadata: Record<string, unknown> = { type: "applicant", onboarding_complete: false }) =>
  ({ id: "u1", app_metadata: metadata }) as unknown as SessionUser;

const setup = (bonus: boolean | null) =>
  vi.mocked(useSetupChecklist).mockReturnValue({
    data: bonus === null ? null : { resume: false, details: false, bonus },
    mutate: vi.fn(),
  } as unknown as ReturnType<typeof useSetupChecklist>);

const offer = () => screen.queryByRole("complementary", { name: "Free credits offer" });

beforeEach(() => {
  window.sessionStorage.clear();
  vi.mocked(useSetupChecklist).mockReset();
  setup(true);
});

describe("SetupRewardStrip", () => {
  it.each(["/jobs", "/my-jobs", "/resume/r1", "/settings"])("offers the credits on %s", (pathname) => {
    render(<SetupRewardStrip user={applicant()} pathname={pathname} />);

    expect(screen.getByText("+5 free credits")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up with AI" })).toHaveAttribute(
      "href",
      agentPromptHref(ONBOARDING_PROMPT),
    );
    expect(screen.getByRole("link", { name: "or fill in the form" })).toHaveAttribute("href", "/get-started");
  });

  it("keeps the setup message for the agent when followed", async () => {
    render(<SetupRewardStrip user={applicant()} pathname="/jobs" />);

    await userEvent.click(screen.getByRole("link", { name: "Set up with AI" }));

    expect(takePendingPrompt()).toBe(ONBOARDING_PROMPT);
  });

  it.each([
    ["a signed-out visitor", null, "/jobs"],
    ["a company", applicant({ type: "company" }), "/settings"],
    ["an onboarded applicant", applicant({ type: "applicant", onboarding_complete: true }), "/jobs"],
    ["a single job page", applicant(), "/jobs/j1"],
    ["the dashboard, which has the checklist", applicant(), "/dashboard"],
  ])("loads nothing for %s", (_label, user, pathname) => {
    render(<SetupRewardStrip user={user} pathname={pathname} />);

    expect(offer()).not.toBeInTheDocument();
    expect(useSetupChecklist).not.toHaveBeenCalled();
  });

  it.each([false, null])("promises nothing when the bonus can't be earned (%s)", (bonus) => {
    setup(bonus);
    render(<SetupRewardStrip user={applicant()} pathname="/jobs" />);

    expect(offer()).not.toBeInTheDocument();
  });

  it("stays dismissed for the session", async () => {
    const { unmount } = render(<SetupRewardStrip user={applicant()} pathname="/jobs" />);
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(offer()).not.toBeInTheDocument();
    unmount();

    render(<SetupRewardStrip user={applicant()} pathname="/my-jobs" />);
    expect(offer()).not.toBeInTheDocument();
  });
});
