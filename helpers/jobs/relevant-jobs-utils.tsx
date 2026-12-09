import { hasFreeSearch } from "@/helpers/ai/free-search";
import { saveFeedAdvice } from "@/helpers/jobs/feed-advice";
import { reportError } from "@/helpers/posthog/report-error";
import { render } from "react-email";
import RelevantJobsSetupUpdateEmail from "@/emails/RelevantJobsSetupUpdateEmail";
import { sendEmail } from "@/utils/email";
import { transitionMany } from "@/helpers/db/transition";
import { TAICredits } from "@/utils/types";
import type { FeedJob } from "@/helpers/jobs/search-jobs";
import type { LocationScope } from "@/helpers/jobs/location-feed";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { deploymentUrl, INTERNAL_API_SECRET } from "@/utils/formatters";

const URL = deploymentUrl();

export const sendEmailForRelevantJobsStatusUpdate = async (
  email: string,
  name: string,
  url: string,
  insufficientCredits = false,
  /** What the new feed holds, so a thin one isn't announced as ready. */
  feed?: { matchCount: number; hasSuggestions: boolean },
) => {
  try {
    const emailHtml = await render(
      <RelevantJobsSetupUpdateEmail
        userName={name}
        inviteUrl={url}
        insufficientCredits={insufficientCredits}
        {...feed}
      />,
    );

    const emailText = await render(
      <RelevantJobsSetupUpdateEmail
        userName={name}
        inviteUrl={url}
        insufficientCredits={insufficientCredits}
        {...feed}
      />,
      {
        plainText: true,
      },
    );

    sendEmail({
      toEmail: email,
      subject: insufficientCredits
        ? `Your job matches weren't updated`
        : feed?.matchCount === 0
          ? `Your AI Smart Search: no matching jobs yet`
          : `Important: Your AI Smart Search Job Feed is ready!`,
      htmlContent: emailHtml,
      textContent: emailText,
    });
  } catch {
    reportError(
      "Some error occured while sending status update email to Varun Kumawat",
    );
  }
};

/**
 * Rebuilds the user's stored feed (user_relevant_jobs) and marks it completed.
 * A failure is returned, not written: the calling worker retries and writes
 * `failed` (and emails the admin) only when it gives up (SM-REQ-013).
 */
export async function processUserRelevance(
  userId: string,
  isInternalCall: boolean = false,
) {
  const supabase = isInternalCall
    ? createServiceRoleClient()
    : await createClient();

  try {
    const { data, error } = await supabase
      .from("user_info")
      .select("email, full_name, ai_credits")
      .eq("user_id", userId)
      .single();

    if (!data || error) {
      throw new Error(error.message || "User not found.");
    }

    const insufficientCredits =
      (data.ai_credits || 0) < TAICredits.AI_SMART_SEARCH && !(await hasFreeSearch(supabase, userId));

    let locationScope: LocationScope | undefined;
    let feed: { matchCount: number; hasSuggestions: boolean } | undefined;

    if (!insufficientCredits) {
      const headersList = await headers();
      const cookie = headersList.get("Cookie");

      const requestHeaders: Record<string, string> = {};
      if (isInternalCall) {
        requestHeaders["X-Internal-Secret"] = INTERNAL_API_SECRET;
      } else if (cookie) {
        requestHeaders["Cookie"] = cookie;
      }

      const response = await fetch(
        `${URL}/api/jobs?sortBy=relevance&limit=100&userId=${userId}`,
        {
          cache: "no-cache",
          headers: requestHeaders,
        },
      );

      if (!response.ok) throw new Error(`Jobs API returned ${response.status}`);

      const json = await response.json();
      // Keep the stored feed: the worker retries.
      if (json.rerankFailed) throw new Error("Reranking the jobs failed.");
      const jobs: FeedJob[] = json.data || [];
      locationScope = json.locationScope;

      const rowsToInsert = jobs.map((job, index) => ({
        user_id: userId,
        jobs_id: job.id,
        relevance_rank: index + 1,
        location_tier: job.location_tier ?? null,
        distance_km: job.distance_km ?? null,
        updated_at: new Date().toISOString(),
      }));

      const { error: deleteError } = await supabase
        .from("user_relevant_jobs")
        .delete()
        .eq("user_id", userId);

      if (deleteError) throw new Error(`Delete failed: ${deleteError.message}`);

      if (rowsToInsert.length > 0) {
        const { error: insertError } = await supabase
          .from("user_relevant_jobs")
          .insert(rowsToInsert);

        if (insertError)
          throw new Error(`Insert failed: ${insertError.message}`);
      }

      // Before `completed`, so the page that was waiting finds the advice.
      const suggestions = await saveFeedAdvice(userId, rowsToInsert.length);
      feed = { matchCount: rowsToInsert.length, hasSuggestions: suggestions.length > 0 };
    }

    // How far this feed's location search widened (LM-REQ-032), so the page and
    // the agent can say when it is wider than the user's cities.
    if (!insufficientCredits && locationScope) {
      const { error: scopeError } = await supabase
        .from("user_info")
        .update({ relevance_location_scope: locationScope })
        .eq("user_id", userId);
      if (scopeError) throw new Error(`Scope update failed: ${scopeError.message}`);
    }

    // This runs even if the user has insufficient AI credits. From every
    // state: the daily cron (relevant-jobs/enqueue) queues users without
    // marking them `progress`, so a cron run must still land on a `completed`
    // or `failed` feed.
    await transitionMany(
      supabase,
      "user_info",
      { key: "user_id", ids: [userId], column: "relevant_jobs_update_status" },
      {
        from: ["pending", "progress", "failed", "completed"],
        to: "completed",
        patch: { updated_at: new Date().toISOString() },
      },
    );

    // email to user in case of success

    await sendEmailForRelevantJobsStatusUpdate(
      data.email!,
      data.full_name || "",
      URL + "/jobs?sortBy=relevance",
      insufficientCredits,
      feed,
    );

    return { success: true };
  } catch (error) {
    reportError("[relevant jobs] update failed", error);
    const msg =
      error instanceof Error ? error.message : "unknown error occured.";
    return { success: false, error: msg };
  }
}
