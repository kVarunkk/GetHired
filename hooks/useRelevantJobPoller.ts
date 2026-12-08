import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mutate } from "swr";
import { JOB_POSTING_API_KEY, PROFILE_API_KEY } from "@/utils/utils";

interface PollerOptions {
  userId: string | null;
  isGenerated: boolean;
  isSuitable: boolean;
  isSimilarSearch: boolean;
  currentPage: string;
  isFailed: boolean;
  isRelevantProfileSearch: boolean;
  jobPostingId: string | null;
  loading: boolean;
}

/**
 * Polls the run's status until it is completed or failed. It then refreshes the
 * server data, and only after that arrives refetches the status, so the loader
 * never gives way to the older list.
 */
export function useRelevantJobPoller({
  loading,
  userId,
  isGenerated,
  isSuitable,
  isSimilarSearch,
  currentPage,
  isFailed,
  isRelevantProfileSearch,
  jobPostingId,
}: PollerOptions) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  // The SWR key to refetch once the refreshed page is on screen.
  const [refreshedKey, setRefreshedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!refreshedKey) return;
    setRefreshedKey(null);
    mutate(refreshedKey);
  }, [refreshedKey]);

  useEffect(() => {
    if (
      loading ||
      isGenerated ||
      isFailed ||
      !isSuitable ||
      (currentPage === "jobs" && (isSimilarSearch || !userId)) ||
      (currentPage === "profiles" && !isRelevantProfileSearch)
    ) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout>;

    const checkFlag = async () => {
      const supabase = createClient();

      let completed = false;

      if (isRelevantProfileSearch) {
        const { data, error } = await supabase
          .from("job_postings")
          .select("matching_status")
          .eq("id", jobPostingId!)
          .single();

        if (error) {
          timeoutId = setTimeout(checkFlag, 1000);
          return;
        }

        completed =
          data?.matching_status === "completed" ||
          data?.matching_status === "failed";
      } else {
        const { data, error } = await supabase
          .from("user_info")
          .select("relevant_jobs_update_status")
          .eq("user_id", userId!)
          .single();

        if (error) {
          timeoutId = setTimeout(checkFlag, 1000);
          return;
        }

        completed =
          data?.relevant_jobs_update_status === "completed" ||
          data?.relevant_jobs_update_status === "failed";
      }

      if (completed) {
        // One transition, so the key is set in the same commit as the new data.
        startTransition(() => {
          router.refresh();
          setRefreshedKey(
            isRelevantProfileSearch
              ? `${JOB_POSTING_API_KEY}?jobId=${jobPostingId}`
              : PROFILE_API_KEY,
          );
        });
      } else {
        timeoutId = setTimeout(checkFlag, 1000);
      }
    };

    checkFlag();

    return () => clearTimeout(timeoutId);
  }, [
    isGenerated,
    userId,
    router,
    currentPage,
    isSuitable,
    isSimilarSearch,
    isFailed,
    isRelevantProfileSearch,
    jobPostingId,
    loading,
  ]);

  return { isRefreshing };
}
