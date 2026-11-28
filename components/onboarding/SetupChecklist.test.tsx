import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SWRConfig } from "swr";
import { getSetupChecklistAction, type SetupState } from "@/app/actions/onboarding/get-setup-checklist";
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
    [state(), "1 of 3", "Upload your resume"],
    [state({ resume: true }), "2 of 3", "Continue setup"],
    [state({ resume: true, details: true }), "3 of 3", "Continue setup"],
  ])("counts the account as done: %o", async (value, count, action) => {
    vi.mocked(getSetupChecklistAction).mockResolvedValue(value);
    show(<SetupChecklist />);

    expect(await screen.findByText(count)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: action })).toHaveAttribute("href", "/get-started");
  });

  it("promises credits only to someone eligible", async () => {
    show(<SetupChecklist />);
    expect(await screen.findByText("matched jobs + 5 credits")).toBeInTheDocument();
  });

  it("leaves the credits out otherwise", async () => {
    vi.mocked(getSetupChecklistAction).mockResolvedValue(state({ bonus: false }));
    show(<SetupChecklist />);
    expect(await screen.findByText("matched jobs")).toBeInTheDocument();
    expect(screen.queryByText(/credits/)).not.toBeInTheDocument();
  });

  it("stays in place when the caller takes the action (OB-REQ-072)", async () => {
    const onStart = vi.fn();
    show(<SetupChecklist onStart={onStart} />);

    await userEvent.click(await screen.findByRole("button", { name: "Upload your resume" }));

    expect(onStart).toHaveBeenCalled();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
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

    await userEvent.click(await screen.findByRole("button", { name: "Get set up · 1 of 3" }));

    expect(screen.getByRole("link", { name: "Upload your resume" })).toBeInTheDocument();
  });

  it("is hidden once there's nothing to show", async () => {
    vi.mocked(getSetupChecklistAction).mockResolvedValue(null);
    const { container } = show(<SetupSidebarRow open pathname="/jobs" />);
    await waitFor(() => expect(getSetupChecklistAction).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
