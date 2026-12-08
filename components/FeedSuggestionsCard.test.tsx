import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import FeedSuggestionsCard from "./FeedSuggestionsCard";
import { applyFeedChangesAction } from "@/app/actions/jobs/apply-feed-suggestion";
import type { FeedAdvice } from "@/helpers/jobs/feed-advice-view";

vi.mock("@/app/actions/jobs/apply-feed-suggestion", () => ({
  applyFeedChangesAction: vi.fn(async () => ({ ok: true, free: true, refresh: "queued" })),
}));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const INTERN = { kind: "job_type" as const, value: "Intern" as const, jobIds: ["a", "b", "c"] };
const ROLE = { kind: "role" as const, value: "QA Analyst", jobIds: ["a"] };
const advice = (over: Partial<FeedAdvice>): FeedAdvice => ({
  matchCount: 2,
  rebuildIsFree: true,
  suggestions: [],
  skills: ["React"],
  locations: ["Remote"],
  ...over,
});

beforeEach(() => vi.mocked(applyFeedChangesAction).mockClear());

describe("FeedSuggestionsCard", () => {
  it("applies one suggestion and says the rebuild is free", async () => {
    render(<FeedSuggestionsCard advice={advice({ suggestions: [INTERN] })} />);

    expect(screen.getByText("We found only 2 jobs for you")).toBeInTheDocument();
    expect(screen.getByText(/for free/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply all" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(applyFeedChangesAction).toHaveBeenCalledWith({ picks: [{ kind: "job_type", value: "Intern" }] }),
    );
  });

  it("applies everything ticked in one go", async () => {
    render(<FeedSuggestionsCard advice={advice({ suggestions: [INTERN, ROLE, { kind: "skills" }] })} />);

    fireEvent.click(screen.getByRole("button", { name: "Apply all" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Include internships" }));
    fireEvent.click(screen.getByRole("button", { name: "Save and rebuild" }));

    // Skills were left as they were, so they aren't sent.
    await waitFor(() =>
      expect(applyFeedChangesAction).toHaveBeenCalledWith({ picks: [{ kind: "role", value: "QA Analyst" }] }),
    );
  });

  it("fills in skills on the page, and saves only once something is added", () => {
    render(<FeedSuggestionsCard advice={advice({ suggestions: [{ kind: "skills" }] })} />);

    fireEvent.click(screen.getByRole("button", { name: "Add skills" }));

    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and rebuild" })).toBeDisabled();
  });

  it("offers a top-up when the rebuild can't be paid for", () => {
    render(<FeedSuggestionsCard advice={advice({ rebuildIsFree: false, suggestions: [INTERN, ROLE] })} lacksCredits />);

    expect(screen.getAllByRole("link", { name: "Top up" })).toHaveLength(2);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("is honest when there is nothing to suggest", () => {
    render(<FeedSuggestionsCard advice={advice({ matchCount: 0 })} />);
    expect(screen.getByText("No jobs match you right now")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/for free/)).not.toBeInTheDocument();
  });
});
