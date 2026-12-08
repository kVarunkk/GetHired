"use client";

import {
  AllJobWithRelations,
  AllProfileWithRelations,
  JobUrlPatch,
  TAICredits,
  TCompanyInfo,
} from "@/utils/types";
import Link from "next/link";
import { startTransition, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppLoader from "./AppLoader";
import { User } from "@supabase/supabase-js";
import JobItem from "./JobItem";
import FindSuitableJobs from "./FindSuitableJobs";
import FilterComponentSheet from "./FilterComponentSheet";
import { Button } from "./ui/button";
import { ArrowLeft, Loader2, Search, Share2 } from "lucide-react";
import ProfileItem from "./ProfileItem";
import ScrollToTopButton from "./ScrollToTopButton";
import SortingComponent from "./SortingComponent";
import { useProgress } from "react-transition-progress";
import CompanyItem from "./CompanyItem";
import {
  copyToClipboard,
  fetcher,
  PROFILE_API_KEY,
  JOB_POSTING_API_KEY,
} from "@/utils/utils";
import useSWR, { mutate } from "swr";
import toast from "react-hot-toast";
import { triggerRelevanceUpdate } from "@/app/actions/relevant-jobs-update";
import { jobsFeedView, profilesFeedView } from "@/components/feed-status";
import ModifiedLink from "./ModifiedLink";
import FootComponent from "./FootComponent";
import HiddenCandidatesNotice from "./billing/HiddenCandidatesNotice";
import type { SuggestedTier } from "@/helpers/billing/errors";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { useRelevantJobPoller } from "@/hooks/useRelevantJobPoller";
import ProfileCompletionBanner from "./ProfileCompletionBanner";
import RefreshMatchesButton from "./RefreshMatchesButton";
import ImproveMatchesBanner from "./ImproveMatchesBanner";
import FeedSuggestionsCard from "./FeedSuggestionsCard";
import type { FeedAdvice } from "@/helpers/jobs/feed-advice-view";
import JobAlertSlot, {
  searchWithoutControls,
  type JobAlertFeedProps,
} from "./job-alerts/JobAlertSlot";
import JobAlertButton from "./job-alerts/JobAlertButton";
import JobsPageDropdown from "./JobsPageDropdown";
import { triggerJobPostingRelevanceUpdate } from "@/app/actions/relevant-profiles-update";
import { appliedJobFor } from "@/helpers/tracker/applied-state";

export default function JobsComponent({
  initialJobs,
  user,
  isCompanyUser,
  current_page,
  companyId,
  isOnboardingComplete,
  isAllJobsTab,
  isAppliedJobsTabActive,
  totalCount,
  initialCursor,
  error,
  dynamicKey,
  profilesPerSearch = null,
  hiddenCount = 0,
  upgradePlan = null,
  jobAlert = null,
  feedAdvice = null,
  freeSearch = false,
}: {
  initialJobs:
    AllJobWithRelations[] | AllProfileWithRelations[] | TCompanyInfo[];
  user: User | null;
  isCompanyUser: boolean;
  current_page: "jobs" | "profiles" | "companies";
  companyId?: string;
  isOnboardingComplete: boolean;
  isAllJobsTab: boolean;
  isAppliedJobsTabActive: boolean;
  totalCount: number;
  initialCursor: string | null;
  error: string | null;
  dynamicKey: string;
  /** Talent search: the plan's cap per search (null = none), from /api/profiles. */
  profilesPerSearch?: number | null;
  /** Talent search: matches beyond the cap (BL-REQ-023). */
  hiddenCount?: number;
  upgradePlan?: SuggestedTier | null;
  /** Jobs search: the viewer's alert state for this search (JA-REQ-010–016). */
  jobAlert?: JobAlertFeedProps | null;
  /** AI Smart Search feed: what would find more jobs, when it holds few. */
  feedAdvice?: FeedAdvice | null;
  /** A free AI Smart Search is waiting to be used. */
  freeSearch?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const startProgress = useProgress();
  const isSuitable = searchParams.get("sortBy") === "relevance";
  const jobId = searchParams.get("jobId");
  const isSimilarSearch = !!(isSuitable && jobId);
  const jobPostingId = searchParams.get("job_post");
  const isRelevantProfileSearch = !!(
    current_page === "profiles" &&
    isCompanyUser &&
    jobPostingId
  );

  const [aiGenBtnLoading, setAiGenBtnLoading] = useState(false);
  const showAlerts = !!jobAlert && current_page === "jobs" && isAllJobsTab;

  const { data: currentUserData, isLoading: currentUserDataLoading } = useSWR(
    PROFILE_API_KEY,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );

  const hasCredits = (currentUserData?.profile?.ai_credits ?? 0) > 0;
  // Unknown while the profile loads, so no warning then.
  const lacksSearchCredits = (currentUserData?.profile?.ai_credits ?? Infinity) < TAICredits.AI_SMART_SEARCH;

  const { data, isLoading } = useSWR(
    jobPostingId ? `${JOB_POSTING_API_KEY}?jobId=${jobPostingId}` : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );

  const initialJobIds = useMemo(
    () =>
      current_page === "jobs"
        ? (initialJobs as AllJobWithRelations[]).map((j) => j.id)
        : [],
    [initialJobs, current_page],
  );

  const { data: initialJobUrls, isLoading: isInitialJobUrlsLoading } = useSWR(
    initialJobIds.length > 0
      ? ["/api/jobs/urls", initialJobIds.join(",")]
      : null,
    () =>
      fetch("/api/jobs/urls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_ids: initialJobIds }),
      }).then((res) => res.json()),
    { revalidateOnFocus: false, revalidateOnReconnect: false },
  );

  const initialJobUrlMap = useMemo(
    () =>
      new Map<string, JobUrlPatch>(
        (initialJobUrls ?? []).map(
          (u: JobUrlPatch) => [u.id, u] as [string, JobUrlPatch],
        ),
      ),
    [initialJobUrls],
  );

  // for companyUsers
  const isLimitOnProfiles = profilesPerSearch !== null;

  // One reading of the run (SM-REQ-005): a dead `progress` shows the
  // regenerate path, not the spinner.
  const feedView = isRelevantProfileSearch
    ? profilesFeedView(data?.data)
    : jobsFeedView(currentUserData?.profile);
  const isGenerated = feedView === "generated";
  const isFailed = feedView === "failed";
  const isPending = feedView === "pending";
  const showAdvice = !!feedAdvice && isSuitable && !isSimilarSearch && isGenerated;
  // The user's own finished AI feed: where a refresh is offered.
  const isOwnFeed = isSuitable && !isSimilarSearch && isGenerated && !isRelevantProfileSearch && !isCompanyUser;
  const credits: number | undefined = currentUserData?.profile?.ai_credits;
  // With only the AI sort on, an empty list means no matches, not a strict filter.
  const isEmptyFeed = showAdvice && Array.from(searchParams.keys()).every((key) => key === "sortBy");

  const {
    items: jobs,
    hasMore,
    loaderRef,
  } = useInfiniteScroll<
    AllJobWithRelations | TCompanyInfo | AllProfileWithRelations
  >({
    initialItems: initialJobs,
    initialCursor: initialCursor,
    fetchPage: async (cursor) => {
      const params = new URLSearchParams(searchParams.toString());

      if (cursor) params.set("cursor", cursor);

      params.set(
        "tab",
        isAllJobsTab ? "all" : isAppliedJobsTabActive ? "applied" : "saved",
      );

      const res = await fetch(
        `/api/${
          current_page === "profiles" && isCompanyUser
            ? "profiles"
            : current_page === "jobs"
              ? "jobs"
              : "companies"
        }?${params.toString()}`,
      );

      if (!res.ok) throw new Error("fetch failed");
      const json = await res.json();

      return {
        data: json.data,
        nextCursor: json.nextCursor,
      };
    },
    resetDeps: [
      searchParams.toString(),
      current_page,
      isAllJobsTab,
      isAppliedJobsTabActive,
      isCompanyUser,
    ],
  });

  const { isRefreshing } = useRelevantJobPoller({
    loading: isLoading,
    userId: currentUserData?.profile?.user_id ?? null,
    isGenerated,
    isSuitable,
    isSimilarSearch,
    currentPage: current_page,
    isFailed,
    isRelevantProfileSearch,
    jobPostingId,
  });

  const navigateBack = async () => {
    startTransition(() => {
      startProgress();
      if (isSimilarSearch) {
        // Keep the reader's place: leaving the search shouldn't jump to the page top.
        router.push("/jobs", { scroll: false });
      } else {
        router.back();
      }
    });
  };

  const generateAIFeed = async (type: "job" | "profile") => {
    setAiGenBtnLoading(true);
    if (type === "job") {
      // The action marks the profile in progress before queueing.
      const result = await triggerRelevanceUpdate();
      if (!result.success) toast.error(result.error);
      await mutate(PROFILE_API_KEY);
    } else if (type === "profile" && jobPostingId) {
      const key = `${JOB_POSTING_API_KEY}?jobId=${jobPostingId}`;
      // The action marks the posting in progress after checking ownership.
      const result = await triggerJobPostingRelevanceUpdate(jobPostingId);
      if (!result.success) toast.error(result.error);
      await mutate(key);
    }
    setAiGenBtnLoading(false);
  };

  const renderedList = useMemo(() => {
    const favoriteJobs: { job_id: string }[] =
      currentUserData?.profile?.user_favorites ?? [];
    const favoriteCompanies: { company_id: string }[] =
      currentUserData?.profile?.user_favorites_companies ?? [];
    const favoriteProfiles: { user_id: string }[] =
      currentUserData?.profile?.company_favorites ?? [];

    if (jobs.length === 0) {
      return (
        <>
          {showAlerts && (
            <div className="mt-10">
              <JobAlertSlot placement="empty" {...jobAlert} />
            </div>
          )}
          {isEmptyFeed ? null : (
          <p className="text-muted-foreground mt-20 mx-auto text-center">
            No{" "}
            {isCompanyUser && current_page === "profiles"
              ? "profiles"
              : current_page === "jobs"
                ? "jobs"
                : "companies"}{" "}
            found for the selected Filter. <br />
            <ModifiedLink
              href={
                isCompanyUser && current_page === "profiles"
                  ? "/company/profiles"
                  : current_page === "jobs"
                    ? "/jobs"
                    : "/companies"
              }
              className="underline"
            >
              Clear Filters
            </ModifiedLink>
          </p>
          )}
        </>
      );
    }

    if (current_page === "profiles" && isCompanyUser) {
      return jobs
        .filter(
          (job): job is AllProfileWithRelations =>
            "user_id" in job && !("website" in job),
        )
        .map((profile) => (
          <ProfileItem
            key={profile.user_id}
            profile={profile}
            isSuitable={isSuitable}
            companyId={companyId}
            isFavorite={
              !!favoriteProfiles?.some((fav) => fav.user_id === profile.user_id)
            }
            jobPostId={jobPostingId}
          />
        ));
    }

    if (current_page === "jobs") {
      const items = jobs
        .filter((job): job is AllJobWithRelations => "job_name" in job)
        .map((job) => {
          const patchedUrls = initialJobUrlMap.get(job.id);
          return patchedUrls
            ? {
                ...job,
                job_url: patchedUrls.job_url,
                company_url: patchedUrls.company_url,
              }
            : job;
        });

      const items1 = items
        .filter((_, i, arr) => i < arr.length - 20)
        .map((job) => (
          <JobItem
            isCompanyUser={isCompanyUser}
            key={job.id}
            job={job}
            userId={user?.id || null}
            isSuitable={isSuitable}
            isOnboardingComplete={isOnboardingComplete}
            isFavorite={!!favoriteJobs?.some((fav) => fav.job_id === job.id)}
            appliedJob={appliedJobFor(currentUserData?.profile, job.id, Boolean(job.is_platform_job))}
            isLoading={isInitialJobUrlsLoading}
            hasCredits={hasCredits}
          />
        ));
      const items2 = items
        .filter((_, i, arr) => i >= arr.length - 20)
        .map((job) => (
          <JobItem
            isCompanyUser={isCompanyUser}
            key={job.id}
            job={job}
            userId={user?.id || null}
            isSuitable={isSuitable}
            isOnboardingComplete={isOnboardingComplete}
            isFavorite={!!favoriteJobs?.some((fav) => fav.job_id === job.id)}
            appliedJob={appliedJobFor(currentUserData?.profile, job.id, Boolean(job.is_platform_job))}
            isLoading={isInitialJobUrlsLoading}
            hasCredits={hasCredits}
          />
        ));

      // JA-REQ-011: after the 5th job, or the last when there are fewer. It
      // keeps its place when more jobs load, so it shows once.
      const alertAfter = Math.min(5, items.length);
      const alertSlot = showAlerts ? (
        <JobAlertSlot key="job-alert" placement="inline" {...jobAlert} />
      ) : null;
      const withAlert = (nodes: React.ReactNode[], offset: number) =>
        nodes.flatMap((node, i) =>
          offset + i + 1 === alertAfter ? [node, alertSlot] : [node],
        );
      return [
        ...withAlert(items1, 0),
        user && !isOnboardingComplete && !isCompanyUser && (
          <ProfileCompletionBanner key={"profile-completion-banner"} />
        ),
        ...withAlert(items2, items1.length),
      ];
    }

    return jobs
      .filter((job): job is TCompanyInfo => "company_size" in job)
      .map((company) => (
        <CompanyItem
          isCompanyUser={isCompanyUser}
          key={company.id}
          company={company}
          userId={user?.id || null}
          isSuitable={isSuitable}
          isFavorite={
            !!favoriteCompanies?.some((fav) => fav.company_id === company.id)
          }
        />
      ));
  }, [
    jobs,
    current_page,
    isCompanyUser,
    isSuitable,
    isAppliedJobsTabActive,
    isOnboardingComplete,
    user,
    companyId,
    currentUserData,
    initialJobUrlMap,
    isInitialJobUrlsLoading,
    jobPostingId,
    showAlerts,
    jobAlert,
    isEmptyFeed,
  ]);

  return (
    <div className="flex flex-col gap-4 w-full pb-4">
      <div className="w-full flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-2 ">
          {isSuitable && (
            <button
              className="text-muted-foreground hover:text-primary transition-colors p-4"
              onClick={navigateBack}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <div className="flex items-center gap-2">
            <p className="text-sm text-muted-foreground">
              Showing {jobs.length} {isSuitable ? "suitable" : ""}
              {totalCount ? ` of ${totalCount}` : ""}{" "}
              {current_page === "profiles" && isCompanyUser
                ? "profiles"
                : current_page === "jobs"
                  ? "jobs"
                  : "companies"}{" "}
              {isSimilarSearch && current_page === "jobs" && "similar to"}{" "}
              {isSimilarSearch && current_page === "jobs" && (
                <Link
                  href={`/jobs/${jobId}`}
                  target="_blank"
                  className="font-medium text-foreground underline underline-offset-4 hover:text-brand"
                >
                  this job
                </Link>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full sm:w-auto">
          {user && !isCompanyUser && current_page === "jobs" && jobAlert && (
            <JobAlertButton
              {...jobAlert}
              search={searchWithoutControls(searchParams)}
            />
          )}
          {user &&
            isOnboardingComplete &&
            !isCompanyUser &&
            !(current_page === "profiles") &&
            !isSuitable && (
              <FindSuitableJobs
                user={user}
                currentPage={current_page}
                companyId={companyId}
              />
            )}
          {/* On every tab (All, Saved, each talent list), like the applicant's button. */}
          {user &&
            isOnboardingComplete &&
            isCompanyUser &&
            current_page === "profiles" && (
              <FindSuitableJobs
                user={user}
                currentPage={current_page}
                companyId={companyId}
              />
            )}

          {!isOnboardingComplete && user && !isCompanyUser && (
            <div className="flex shrink-0 items-center gap-2">
              <Button
                asChild
                variant="brand"
                className="flex items-center gap-2 rounded-full text-sm whitespace-nowrap"
              >
                <Link href={"/get-started"}>
                  <Search className="w-4 h-4" />
                  {current_page === "companies"
                    ? "Find Suitable Companies"
                    : "AI Smart Search"}
                </Link>
              </Button>
            </div>
          )}

          {!user && (
            <Button
              asChild
              variant="brand"
              className="flex shrink-0 items-center gap-2 rounded-full text-sm whitespace-nowrap"
            >
              <Link
                href={`/auth/login?returnTo=/${
                  current_page === "companies" ? "companies" : "jobs"
                }`}
              >
                <Search className="w-4 h-4" />
                {current_page === "companies"
                  ? "Find Suitable Companies"
                  : "AI Smart Search"}
              </Link>
            </Button>
          )}

          {searchParams.get("sortBy") !== "relevance" && (
            <SortingComponent
              isCompanyUser={isCompanyUser}
              currentPage={current_page}
            />
          )}

          {!user && (
            <Button
              variant={"ghost"}
              title="Share"
              onClick={() => {
                copyToClipboard(
                  window.location.href,
                  "Job Search URL copied to clipboard!",
                );
              }}
            >
              <Share2 className="h-4 w-4" />
            </Button>
          )}

          <FilterComponentSheet
            dynamicKey={dynamicKey}
            currentPage={current_page}
            onboardingComplete={isOnboardingComplete}
          />

          {isOwnFeed && !error && credits !== undefined && (freeSearch || !lacksSearchCredits) && (
            <RefreshMatchesButton
              credits={credits}
              free={freeSearch}
              loading={aiGenBtnLoading}
              onConfirm={() => generateAIFeed("job")}
            />
          )}

          {user && !isCompanyUser && current_page === "jobs" && (
            <JobsPageDropdown user={user} />
          )}
        </div>
      </div>

      {isOwnFeed && !error && <ImproveMatchesBanner free={freeSearch} />}

      {isOwnFeed && lacksSearchCredits && !freeSearch && !error && (
        <p role="status" className="rounded-xl border bg-muted px-4 py-3 text-sm text-muted-foreground">
          Refreshing your matches needs {TAICredits.AI_SMART_SEARCH} AI credits, so these may not reflect your latest
          profile changes.{" "}
          <Link href="/dashboard/buy-credits" className="font-medium text-foreground underline">
            Top up
          </Link>
        </p>
      )}

      {showAdvice && !error && <FeedSuggestionsCard advice={feedAdvice} lacksCredits={lacksSearchCredits} />}

      {error ? (
        <div className="flex flex-col items-center justify-center my-20 gap-5">
          <p className=" text-muted-foreground text-sm text-center sm:w-1/2">
            {error}
          </p>
        </div>
      ) : (!data || isRefreshing) && user && isRelevantProfileSearch ? (
        <div className="flex items-center justify-center text-muted-foreground py-10">
          Loading...
        </div>
      ) : !isGenerated &&
        ((current_page === "jobs" && isSuitable && !isSimilarSearch) ||
          isRelevantProfileSearch) ? (
        isFailed ? (
          <div className="flex flex-col items-center justify-center my-20 gap-5">
            <p className=" text-muted-foreground text-sm text-center sm:w-1/2">
              There was some error generating your AI Smart Search Feed. Please
              click the button below to regenerate your feed. This is a one time
              process and might take some time. You will be notified via email
              once your feed is ready.
            </p>
            <Button
              variant="brand"
              onClick={() => {
                generateAIFeed(isRelevantProfileSearch ? "profile" : "job");
              }}
              disabled={aiGenBtnLoading}
            >
              <>
                {" "}
                Generate AI Feed
                {aiGenBtnLoading && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
              </>
            </Button>
          </div>
        ) : isPending ? (
          <div className="flex flex-col items-center justify-center my-20 gap-5">
            <p className=" text-muted-foreground text-sm text-center sm:w-1/2">
              Please click the button below to start the AI Smart Search feed
              generation. This is a one time process and might take some time.
              You will be notified via email once your feed is ready.
            </p>
            <Button
              variant="brand"
              onClick={() => {
                generateAIFeed(isRelevantProfileSearch ? "profile" : "job");
              }}
              disabled={aiGenBtnLoading}
            >
              <>
                Generate AI Feed
                {aiGenBtnLoading && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
              </>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center my-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="mt-4 text-muted-foreground animate-pulse text-sm text-center sm:w-3/4">
              AI is curating your personalized feed. This is a one time process
              and might take some time. You will be notified via email once your
              feed is ready.
            </p>
          </div>
        )
      ) : (
        renderedList
      )}

      {hasMore && jobs.length !== 0 && !error && (
        <>
          {/* Case A: AI relevance feed is still generating.
      We don't show the loader because the background polling 
      in JobsComponent handles the transition.
    */}
          {!isGenerated &&
          ((current_page === "jobs" && isSuitable && !isSimilarSearch) ||
            isRelevantProfileSearch) ? null /* Case B: Guest Wall.
      If not logged in and they've seen ~2 batches (40 items), 
      we show the FootComponent instead of the loaderRef. 
      Because loaderRef is not rendered, infinite scroll stops here.
    */ : current_page === "jobs" && !user && jobs.length >= 40 ? (
            <FootComponent />
          ) : (
            /* Case C: Standard Loader.
        Rendering the 'loaderRef' div triggers the Intersection Observer 
        to call fetchPage(nextCursor).
      */
            <div
              ref={loaderRef}
              className="flex justify-center items-center p-4 pt-20"
            >
              <AppLoader size="md" />
            </div>
          )}
        </>
      )}

      {current_page === "profiles" &&
      !currentUserDataLoading &&
      jobs.length !== 0 &&
      !error &&
      isLimitOnProfiles ? (
        <>
          <HiddenCandidatesNotice
            hiddenCount={hiddenCount}
            upgradePlan={upgradePlan}
          />
          <FootComponent />
        </>
      ) : (
        ""
      )}

      <ScrollToTopButton />
    </div>
  );
}
