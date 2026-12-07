import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import FeedSuggestionsCard from "./FeedSuggestionsCard";
import { applyFeedSuggestionAction } from "@/app/actions/jobs/apply-feed-suggestion";

vi.mock("@/app/actions/jobs/apply-feed-suggestion", () => ({
  applyFeedSuggestionAction: vi.fn(async () => ({ ok: true, free: true, refresh: "queued" })),
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

describe("FeedSuggestionsCard", () => {
  it("applies a suggestion and says the rebuild is free", async () => {
    render(
      <FeedSuggestionsCard
        advice={{ matchCount: 2, rebuildIsFree: true, suggestions: [{ kind: "job_type", value: "Intern", jobIds: ["a", "b", "c"] }, { kind: "skills" }] }}
      />,
    );

    expect(screen.getByText("We found only 2 jobs for you")).toBeInTheDocument();
    expect(screen.getByText("Include internships")).toBeInTheDocument();
    expect(screen.getByText(/for free/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add skills" })).toHaveAttribute("href", "/get-started");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => expect(applyFeedSuggestionAction).toHaveBeenCalledWith({ kind: "job_type", value: "Intern" }));
  });

  it("says what a rebuild costs once today's free one is used", () => {
    render(<FeedSuggestionsCard advice={{ matchCount: 1, rebuildIsFree: false, suggestions: [{ kind: "role", value: "QA Analyst", jobIds: ["a"] }] }} />);
    expect(screen.getByText(/for 3 AI credits/)).toBeInTheDocument();
  });

  it("is honest when there is nothing to suggest", () => {
    render(<FeedSuggestionsCard advice={{ matchCount: 0, rebuildIsFree: true, suggestions: [] }} />);
    expect(screen.getByText("No jobs match you right now")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/for free/)).not.toBeInTheDocument();
  });
});
