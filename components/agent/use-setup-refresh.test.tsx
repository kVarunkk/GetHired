import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { UIMessage } from "ai";
import { refreshSetupProgress } from "@/components/onboarding/refresh-setup-progress";
import { useSetupRefresh } from "./use-setup-refresh";

vi.mock("@/components/onboarding/refresh-setup-progress", () => ({ refreshSetupProgress: vi.fn() }));

const reply = (tool: string, state: string, toolCallId = "c1") =>
  [
    { id: "a1", role: "assistant", parts: [{ type: `tool-${tool}`, toolCallId, state, input: {} }] },
  ] as unknown as UIMessage[];

const chat = (initial: UIMessage[] = []) =>
  renderHook(({ messages }) => useSetupRefresh(messages), { initialProps: { messages: initial } });

beforeEach(() => vi.mocked(refreshSetupProgress).mockReset());

describe("useSetupRefresh", () => {
  it.each(["requestResumeUpload", "saveOnboardingProgress", "completeOnboarding", "deleteResume"])(
    "refreshes once when %s finishes",
    (tool) => {
      const { rerender } = chat();
      rerender({ messages: reply(tool, "input-available") });
      expect(refreshSetupProgress).not.toHaveBeenCalled();

      rerender({ messages: reply(tool, "output-available") });
      rerender({ messages: reply(tool, "output-available") });

      expect(refreshSetupProgress).toHaveBeenCalledTimes(1);
    },
  );

  it("ignores calls already finished when the chat opened", () => {
    const history = reply("completeOnboarding", "output-available");
    const { rerender } = chat(history);
    rerender({ messages: [...history] });

    expect(refreshSetupProgress).not.toHaveBeenCalled();
  });

  it("ignores tools that don't change setup", () => {
    const { rerender } = chat();
    rerender({ messages: reply("searchJobs", "output-available") });

    expect(refreshSetupProgress).not.toHaveBeenCalled();
  });
});
