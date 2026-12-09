import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRelevantJobPoller } from "./useRelevantJobPoller";
import { PROFILE_API_KEY } from "@/utils/utils";

const calls: string[] = [];
const router = { refresh: () => calls.push("refresh") };

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("swr", () => ({ mutate: (key: string) => calls.push(`mutate ${key}`) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { relevant_jobs_update_status: "completed" }, error: null }),
        }),
      }),
    }),
  }),
}));

describe("useRelevantJobPoller", () => {
  it("refreshes the page before refetching the status", async () => {
    renderHook(() =>
      useRelevantJobPoller({
        loading: false,
        userId: "u1",
        isGenerated: false,
        isSuitable: true,
        isSimilarSearch: false,
        currentPage: "jobs",
        isFailed: false,
        isRelevantProfileSearch: false,
        jobPostingId: null,
      }),
    );

    await waitFor(() => expect(calls).toEqual(["refresh", `mutate ${PROFILE_API_KEY}`]));
  });
});
