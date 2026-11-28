import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SWRConfig } from "swr";
import { getSetupChecklistAction, type SetupState } from "@/app/actions/onboarding/get-setup-checklist";
import { agentPromptHref, ONBOARDING_PROMPT } from "@/helpers/agent/prompt-draft";
import SetupChecklist, { SetupSidebarRow } from "./SetupChecklist";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("@/helpers/user/onboarding-config", () => ({
  get ONBOARDING_V2_ENABLED() {
    return flag.on;
  },
  ONBOARDING_BONUS_CREDITS: 5,
}));
vi.mock("@/app/actions/onboarding/get-setup-checklist", () => ({ getSetupChecklistAction: vi.fn() }));

const state = (overrides: Partial<SetupState> = {}): SetupState => ({
  resume: false,
  details: false,
  bonus: true,
  ...overrides,
});

const show = (ui: React.ReactElement) =>
  render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>);

beforeEach(() => {
  flag.on = true;
  vi.mocked(getSetupChecklistAction).mockReset();
  vi.mocked(getSetupChecklistAction).mockResolvedValue(state());
});

describe("SetupChecklist (OB-REQ-070)", () => {
  it.each([
    [state(), "1 of 3", "Set up with AI"],
    [state({ resume: true }), "2 of 3", "Continue with AI"],
    [state({ resume: true, details: true }), "3 of 3", "Continue with AI"],
  ])("counts the account as done: %o", async (value, count, action) => {
    vi.mocked(getSetupChecklistAction).mockResolvedValue(value);
    show(<SetupChecklist />);

    expect(await screen.findByText(count)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: action })).toHaveAttribute("href", agentPromptHref(ONBOARDING_PROMPT));
    expect(screen.getByRole("link", { name: "Fill in the form" })).toHaveAttribute("href", "/get-started");
  });

  it("promises credits only to someone eligible", async () => {
    show(<SetupChecklist />);
    expect(await screen.findByText("Get 5 free AI credits")).toBeInTheDocument();
  });

  it("leaves the credits out otherwise", async () => {
    vi.mocked(getSetupChecklistAction).mockResolvedValue(state({ bonus: false }));
    show(<SetupChecklist />);
    expect(await screen.findByText("unlocks matched jobs")).toBeInTheDocument();
    expect(screen.queryByText(/credits/)).not.toBeInTheDocument();
  });

  it("stays in place when the caller takes the action (OB-REQ-072)", async () => {
    const onStart = vi.fn();
    show(<SetupChecklist onStart={onStart} />);

    await userEvent.click(await screen.findByRole("button", { name: "Upload your resume" }));

    expect(onStart).toHaveBeenCalled();
    expect(screen.getAllByRole("link")).toEqual([screen.getByRole("link", { name: "Fill in the form" })]);
  });

  it.each([
    ["there's nothing to show", () => vi.mocked(getSetupChecklistAction).mockResolvedValue(null)],
    ["loading fails", () => vi.mocked(getSetupChecklistAction).mockRejectedValue(new Error("down"))],
  ])("is hidden when %s", async (_label, arrange) => {
    arrange();
    const { container } = show(<SetupChecklist />);
    await waitFor(() => expect(getSetupChecklistAction).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("loads nothing with the flag off", () => {
    flag.on = false;
    const { container } = show(<SetupChecklist />);
    expect(container).toBeEmptyDOMElement();
    expect(getSetupChecklistAction).not.toHaveBeenCalled();
  });
});

describe("SetupSidebarRow (OB-REQ-071)", () => {
  it("shows the progress and opens the checklist", async () => {
    show(<SetupSidebarRow open pathname="/jobs" />);

    await userEvent.click(await screen.findByRole("button", { name: "Get set up · 1 of 3, +5 free credits" }));

    const start = screen.getByRole("link", { name: "Set up with AI" });
    await userEvent.click(start);
    expect(start).not.toBeInTheDocument();
  });

  it("is hidden once there's nothing to show", async () => {
    vi.mocked(getSetupChecklistAction).mockResolvedValue(null);
    const { container } = show(<SetupSidebarRow open pathname="/jobs" />);
    await waitFor(() => expect(getSetupChecklistAction).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
