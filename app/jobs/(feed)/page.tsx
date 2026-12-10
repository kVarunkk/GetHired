import FilterComponent from "@/components/FilterComponent";
import { createClient } from "@/lib/supabase/server";
import { AllJobWithRelations, JobListingSearchParams } from "@/utils/types";
import { redirect } from "next/navigation";
import { ClientTabs } from "@/components/ClientTabs";
import PageHeader from "@/components/PageHeader";
import { AskAgentAboutJobs } from "@/components/agent/AskAgentOnApplicantPages";
import { Metadata } from "next";
import JobsComponent from "@/components/JobsComponent";
import {
  jobFilterSchema,
  serializeFiltersToURL,
} from "@/helpers/jobs/filterSchema";
import {
  parseJobSearchParams,
  searchJobs,
  SearchJobsTrace,
} from "@/helpers/jobs/search-jobs";
import { loadPublicJobsFeed } from "@/helpers/jobs/public-jobs-feed";
import { reportError } from "@/helpers/posthog/report-error";
import { eventCaptureServerException } from "@/helpers/posthog/EventCaptureServerException";
import { myJobsPath } from "@/helpers/tracker/paths";
import JobAlertClickTracker from "@/components/job-alerts/JobAlertClickTracker";
import { loadJobAlertFeedState } from "@/helpers/job-alerts/page-state";
import { loadFeedAdvice } from "@/helpers/jobs/feed-advice";
import { hasFreeSearch } from "@/helpers/ai/free-search";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<JobListingSearchParams>;
}): Promise<Metadata> {
  const parameters = await searchParams;
  const { jobTitleKeywords, location, jobType } = parameters;
  const hasSearchParams = Object.values(parameters).some(
    (value) => value !== undefined && value !== "",
  );

  const baseTitle = "Find Jobs & Remote Jobs";
  let title = baseTitle;
  let description =
    "Search active jobs in every field by role, location, job type, salary, and experience. Explore remote and on-site openings from companies around the world.";
  const keywords = [
    "jobs",
    "career",
    "employment",
    "remote jobs",
    "remote jobs in india",
    "tech jobs",
    "hiring",
    "job search",
  ];

  const titleParts: string[] = [];

  if (jobType) {
    const typesArray = jobType
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    if (typesArray.length > 0) {
      titleParts.push(typesArray.join(" & "));
      keywords.push(...typesArray.map((t) => `${t} jobs`));
    }
  }

  if (jobTitleKeywords) {
    const keywordsArray = jobTitleKeywords
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    if (keywordsArray.length > 0) {
      titleParts.push(
        keywordsArray[0].charAt(0).toUpperCase() + keywordsArray[0].slice(1),
      );
      keywords.push(...keywordsArray);
    }
  }

  if (location) {
    const locationsArray = location
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    if (locationsArray.length > 0) {
      const locationString = locationsArray.join(", ");

      if (titleParts.length > 0) {
        titleParts.push(`in ${locationString}`);
      } else {
        titleParts.push(locationString);
      }
      keywords.push(...locationsArray);
    }
  }

  if (titleParts.length > 0) {
    if (!titleParts.some((p) => p.toLowerCase().includes("jobs"))) {
      titleParts.push("Jobs");
    }

    const dynamicSearchTerm = titleParts.join(" ");

    title = `${dynamicSearchTerm}`;

    description = `Search and apply for ${dynamicSearchTerm} roles. Filtered by location, salary, and company, we help you find the best career opportunities now.`;
  }

  const finalKeywords = Array.from(new Set(keywords)).join(", ");

  return {
    title: title,
    description: description,
    keywords: finalKeywords,
    alternates: {
      canonical: "/jobs",
    },
    ...(hasSearchParams ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  const searchParameters = await searchParams;
  // The Saved and Applied tabs moved to My Jobs. Old links, emails included, still land (AT-REQ-012).
  if (searchParameters?.tab === "applied") redirect(myJobsPath({ tab: "applications" }));
  if (searchParameters?.tab === "saved") redirect(myJobsPath({ tab: "saved" }));
  const isAISearch = searchParameters?.sortBy === "relevance";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isCompanyUser = false;
  let onboardingComplete = false;
  if (user) {
    if (!user.app_metadata.type) {
      const { data: jobSeekerData, error: jobSeekerDataError } = await supabase
        .from("user_info")
        .select("ai_credits, filled")
        .eq("user_id", user?.id)
        .single();

      if (jobSeekerDataError) {
        // No account type yet: getMyCompany would skip the lookup, so check
        // the membership directly (a company user is anyone with a row).
        const { data: companyData } = await supabase
          .from("company_members")
          .select("company_id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (companyData) {
          isCompanyUser = true;
        }
      } else if (jobSeekerData) {
        onboardingComplete = jobSeekerData.filled;
      }
    } else {
      isCompanyUser = user.app_metadata.type === "company";
      onboardingComplete = user.app_metadata.onboarding_complete;
    }
  }

  const jobAlert = await loadJobAlertFeedState({
    supabase,
    userId: user?.id ?? null,
    isCompany: isCompanyUser,
    searchParams: searchParameters,
  });

  // --- Data Fetching ---
  const validated = jobFilterSchema.safeParse(searchParameters);
  const cleanParams = validated.success ? validated.data : {};
  const params = new URLSearchParams(serializeFiltersToURL(cleanParams));
  const isRelevantSorting = params.get("sortBy") === "relevance";
  // const isSimilarSearch = !!(isRelevantSorting && params.get("jobId"));

  // if (isSimilarSearch) {
  //   params.set("createdAfter", "30");
  // }

  // Only the user's own AI feed, not "similar jobs".
  const isOwnFeed = !!user && !isCompanyUser && isRelevantSorting && !params.get("jobId");
  const [feedAdvice, freeSearch, feedStatus] = isOwnFeed
    ? await Promise.all([
        loadFeedAdvice(supabase, user!.id),
        hasFreeSearch(supabase, user!.id),
        // Read with the jobs, so the page knows the run's state before the client's cache does.
        supabase
          .from("user_info")
          .select("relevant_jobs_update_status, relevance_started_at, updated_at")
          .eq("user_id", user!.id)
          .maybeSingle()
          .then(({ data }) => data),
      ])
    : [null, false, null];

  let initialJobs: AllJobWithRelations[] = [];
  let count: number = 0;
  let initialCursor: string | null = null;
  let error: string | null = null;

  const trace: SearchJobsTrace = { stage: "initialize", distinctId: "unknown" };

  try {
    // A relevance search is the user's own: their client, never cached.
    const result = isRelevantSorting
      ? await searchJobs(
          supabase,
          user,
          parseJobSearchParams(params),
          trace,
        )
      : await loadPublicJobsFeed(params.toString(), trace);

    if (result.ok) {
      initialJobs = result.data;
      count = result.totalCount;
      initialCursor = result.nextCursor;
    } else {
      // Expected (signed out, no profile, no credits): shown, not reported.
      error = result.error;
    }
  } catch (e) {
    // Supabase errors are plain objects with a message.
    const record =
      typeof e === "object" && e !== null
        ? (e as Record<string, unknown>)
        : null;
    const message =
      typeof record?.message === "string" ? record.message : String(e);
    error = message;

    // The message and code are in the text: the dev overlay can show a
    // Supabase error object as just `{}`.
    reportError(
      `[JOBS PAGE] Failed during ${trace.stage}: ${message} (code: ${record?.code ?? "none"})`,
      e,
    );
    await eventCaptureServerException({
      error: e instanceof Error ? e : new Error(message),
      distinctId: trace.distinctId,
      properties: {
        flow: "jobs_page",
        failure_stage: trace.stage,
        error_message: message,
        error_name: typeof record?.name === "string" ? record.name : undefined,
        error_code: record?.code,
        error_details: record?.details,
        error_hint: record?.hint,
        sort_by: cleanParams.sortBy,
        created_after_days: cleanParams.createdAfter,
        // Which filters were on (names only), to tell which query was slow.
        filters: Object.keys(Object.fromEntries(params)),
      },
    });
  }

  return (
    <div className="flex items-start px-4  gap-5">
      <JobAlertClickTracker page="jobs" />
      <div className="hidden lg:block w-80 shrink-0 px-2 sticky top-0 z-10 max-h-[100vh] overflow-y-auto">
        <FilterComponent
          dynamicKey={params.toString()}
          onboardingComplete={onboardingComplete}
          currentPage="jobs"
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-6 pt-4">
          <PageHeader
            title="Discover"
            description="Open roles from GetHired companies and across the web. Filter them, or search with AI."
          />
          {/* Signed-out visitors get it too: the agent keeps the prompt through login. */}
          {(!user || user.app_metadata.type === "applicant") && (
            <AskAgentAboutJobs />
          )}
        </div>
        <ClientTabs
          user={user}
          isCompanyUser={isCompanyUser}
          isAISearch={isAISearch}
          page="jobs"
        >
          <JobsComponent
            dynamicKey={params.toString()}
            initialJobs={initialJobs || []}
            user={user}
            isCompanyUser={isCompanyUser}
            isOnboardingComplete={onboardingComplete}
            isAllJobsTab={true}
            isAppliedJobsTabActive={false}
            totalCount={count}
            current_page="jobs"
            initialCursor={initialCursor}
            error={error}
            jobAlert={jobAlert}
            feedAdvice={feedAdvice}
            freeSearch={freeSearch}
            feedStatus={feedStatus}
          />
        </ClientTabs>
      </div>
    </div>
  );
}
