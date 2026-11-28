"use client";

import { useLoginToApplyHref } from "./jobs/ApplicationSourceContext";
import useSWR from "swr";
import Link from "next/link";
import { formatDate } from "@/utils/date";
import { ExternalLink, MapPin, DollarSign, Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fetcher, PROFILE_API_KEY } from "@/utils/utils";
import JobFavoriteBtn from "./JobFavoriteBtn";
import JobsFeedback from "./JobFeedback";
import JobApplyBtn from "./JobApplyBtn";
import JobPageDropdown from "./JobPageDropdown";
import ProfileCompletionBanner from "./ProfileCompletionBanner";
import JobSetupCard from "./onboarding/JobSetupCard";
import { ONBOARDING_V2_ENABLED } from "@/helpers/user/onboarding-config";
import JobDescriptionCard from "./JobDetailsCard";
import AskAgentAboutJob from "./AskAgentAboutJob";
import { Skeleton } from "./ui/skeleton";
import { TJobIdPageData } from "@/utils/types/jobs.types";
import { useMemo } from "react";
import { jobClosingDate } from "@/helpers/jobs/jobId/jsonld";
import { formatClosingDate } from "@/helpers/jobs/closing-date";
import { appliedJobFor } from "@/helpers/tracker/applied-state";

export default function JobClientHydrator({ job }: { job: TJobIdPageData }) {
  const { data: currentUserData, isLoading } = useSWR(
    PROFILE_API_KEY,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      dedupingInterval: 5 * 60 * 1000,
    },
  );

  const userId: string | null = currentUserData?.profile?.user_id ?? null;

  const hasCredits = (currentUserData?.profile?.ai_credits ?? 0) > 0;

  const { data: jobUrlsData, isLoading: isUrlsLoading } = useSWR(
    currentUserData !== undefined && hasCredits
      ? `/api/jobs/${job.id}/urls`
      : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      dedupingInterval: 5 * 60 * 1000,
    },
  );

  const jobData = useMemo(
    () => ({
      ...job,
      job_url: jobUrlsData?.job_url ?? null,
      company_url: jobUrlsData?.company_url ?? null,
    }),
    [job, jobUrlsData],
  );

  const loginHref = useLoginToApplyHref(job.id);
  // JL-REQ-016: the company's closing date, as the company wrote it.
  const closesAt = jobClosingDate(job);
  const isCompanyUser = currentUserData?.role === "company";
  const onboardingComplete = currentUserData?.profile?.filled ?? false;
  const needsSetup = Boolean(userId) && !onboardingComplete && !isCompanyUser;

  const isFavorited = !!currentUserData?.profile?.user_favorites?.some(
    (fav: { job_id: string }) => fav.job_id === jobData.id,
  );
  // AT-REQ-034: a tracked card (not saved) or an applications row.
  const activeApplication = appliedJobFor(currentUserData?.profile, jobData.id, Boolean(jobData.is_platform_job));
  const trackedId: string | null =
    currentUserData?.profile?.tracked_applications?.find(
      (row: { id: string; all_jobs_id: string | null }) => row.all_jobs_id === jobData.id,
    )?.id ?? null;

  const initialVote =
    currentUserData?.profile?.job_feedback?.find(
      (fb: { job_id: string }) => fb.job_id === jobData.id,
    )?.vote_type ?? null;

  return (
    <>
      {/* --- Header Section --- */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mt-4">
        <div>
          <div className="flex items-center gap-1">
            <h1 className="min-w-0 max-w-[400px] text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-[28px]">
              {jobData.job_name}
            </h1>
            {isLoading ? (
              <Skeleton className="h-5 w-5" />
            ) : (
              <JobFavoriteBtn
                isCompanyUser={isCompanyUser}
                userId={userId}
                job_id={jobData.id}
                isFavorite={isFavorited}
              />
            )}
          </div>
          <p className="text-lg text-muted-foreground">
            at{" "}
            {jobData.company_url ? (
              <Link
                target="_blank"
                rel="nofollow noopener noreferrer"
                href={jobData.company_url}
                className="hover:underline"
              >
                {jobData.company_name}
              </Link>
            ) : (
              jobData.company_name
            )}
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Posted on {formatDate(jobData.created_at, { dateStyle: "long" }, "en-US")}
            {closesAt && <> · Applications close on {formatClosingDate(closesAt)}</>}
          </p>

          {isLoading ? (
            <Skeleton className="h-8 w-24" />
          ) : (
            !isCompanyUser && (
              <JobsFeedback jobId={jobData.id} initialVote={initialVote} />
            )
          )}
        </div>

        {isLoading ? (
          <Skeleton className="h-10 w-24" />
        ) : (
          <div className="flex items-center gap-4 flex-wrap">
            <JobApplyBtn
              isCompanyUser={isCompanyUser}
              userId={userId}
              job={jobData}
              isOnboardingComplete={onboardingComplete}
              appliedJob={activeApplication}
              isJobIdPage={true}
              isLoading={isUrlsLoading}
              hasCredits={hasCredits}
            />

            <JobPageDropdown
              userId={userId}
              jobId={jobData.id}
              isCompanyUser={isCompanyUser}
              applicationStatus={activeApplication?.trackedStatus ?? null}
              trackedId={trackedId}
              isPlatformJob={jobData.is_platform_job}
            />

            {jobData.job_url &&
              (isUrlsLoading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <Button variant={"link"} asChild>
                  <Link
                    target={userId ? "_blank" : undefined}
                    href={
                      userId
                        ? jobData.job_url
                        : loginHref
                    }
                  >
                    Original Job
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </Button>
              ))}

            {ONBOARDING_V2_ENABLED && needsSetup && <JobSetupCard jobId={jobData.id} />}
          </div>
        )}
      </div>

      {/* --- AI features, through the agent --- */}
      {isLoading ? (
        <Skeleton className="h-[146px] w-full rounded-xl" />
      ) : (
        !isCompanyUser && <AskAgentAboutJob job={jobData} />
      )}

      {/* --- Details Cards Section --- */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <JobDescriptionCard
          job={jobData}
          userId={userId}
          isCompanyUser={isCompanyUser}
          page="all-jobs"
          inactive={isLoading}
        />

        <div className="grid gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Location</CardTitle>
              <MapPin className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2 text-2xl font-semibold">
                {jobData.locations?.length > 0 ? (
                  [...new Set(jobData.locations)]
                    .filter((loc): loc is string => !!loc)
                    .map((loc: string) => (
                      <Badge key={loc} variant="secondary" className="p-2">
                        {loc}
                      </Badge>
                    ))
                ) : (
                  <span className="text-muted-foreground text-base">
                    Not specified
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Salary</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tracking-tight">
                {jobData.salary_range || "Not specified"}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Experience</CardTitle>
              <Briefcase className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tracking-tight">
                {jobData.experience || "Not specified"}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {!ONBOARDING_V2_ENABLED && needsSetup && <ProfileCompletionBanner />}
    </>
  );
}
