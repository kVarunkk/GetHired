import { NextResponse, type NextRequest } from "next/server";
import { hasEnvVars } from "../../utils/utils";
import { UserAppMetadata } from "@supabase/supabase-js";
import { getMiddlewareAuth, type MiddlewareAuth } from "./get-middleware-auth";
import { APPLICANT_HOME, COMPANY_HOME, companyOnboardingPath } from "@/helpers/user/home-path";
import {
  acceptsMarkdown,
  COMPANY_FEATURE_PATHS,
  pageForContentNegotiation,
  pageForMarkdownPath,
} from "@/helpers/marketing/content";
import { decodeJwt } from "jose";
import { MCP_PATH, PROTECTED_RESOURCE_METADATA_PATH } from "@/helpers/mcp/config";
import { SWITCH_TO_APPLICANT_PATH, SWITCH_TO_COMPANY_PATH } from "@/helpers/user/account-switch";

function isOAuthAppToken(token: string) {
  try {
    return typeof decodeJwt(token).client_id === "string";
  } catch {
    return false;
  }
}

export async function updateSession(request: NextRequest) {
  const response = await routeRequest(request);
  // A page with a markdown version answers differently by `Accept`, so caches
  // and the CDN must keep the two apart.
  if (pageForContentNegotiation(request.nextUrl.pathname)) {
    response.headers.append("Vary", "Accept");
  }
  return response;
}

async function routeRequest(request: NextRequest) {
  // Markdown versions of public pages, for AI agents: /hire.md, /index.md,
  // /blog/<slug>.md, or the page's own URL with `Accept: text/markdown`.
  // Public, so they skip the auth checks below.
  const markdownPage =
    pageForMarkdownPath(request.nextUrl.pathname) ??
    (acceptsMarkdown(request.headers.get("accept"))
      ? pageForContentNegotiation(request.nextUrl.pathname)
      : null);
  if (markdownPage) {
    const url = request.nextUrl.clone();
    url.pathname = markdownPage === "/" ? "/md/index" : `/md${markdownPage}`;
    url.search = "";
    return NextResponse.rewrite(url);
  }

  if (!hasEnvVars) {
    return NextResponse.next({ request });
  }

  const authHeader = request.headers.get("Authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : null;

  // MCP-SEC-006: a token Supabase's OAuth server issued to an app carries
  // client_id, and only works on the MCP endpoint, which verifies it itself.
  // Deny-only, so decoding without verifying is enough.
  if (bearerToken && isOAuthAppToken(bearerToken)) {
    if (request.nextUrl.pathname === MCP_PATH) {
      return NextResponse.next({ request });
    }
    return NextResponse.json(
      { error: "OAuth app tokens can only be used with the MCP endpoint" },
      { status: 403 },
    );
  }

  const { user, withSessionCookies } = await getMiddlewareAuth(request, bearerToken);
  return withSessionCookies(routeUser(request, user));
}

/** Where the request goes, given who is signed in. */
function routeUser(request: NextRequest, user: MiddlewareAuth["user"]): NextResponse {
  // Made after the auth check, so it carries a refreshed session to the page.
  const supabaseResponse = NextResponse.next({ request });

  const deleteSearchParams = (url: URL) => {
    url.searchParams.forEach((value, key) => {
      url.searchParams.delete(key);
    });
  };

  const { pathname, searchParams } = request.nextUrl;

  const publicPaths = [
    "/",
    "/oauth/consent",
    "/jobs",
    "/hire",
    // The company feature pages under /hire.
    ...COMPANY_FEATURE_PATHS,
    // Signed out, these send visitors on to sign-up; signed in with the other
    // kind of account, they sign the user out first.
    SWITCH_TO_COMPANY_PATH,
    SWITCH_TO_APPLICANT_PATH,
    "/ai-interview",
    "/ai-job-search-agent",
    "/application-tracker",
    "/job-alerts",
    "/mcp-server",
    "/mcp-server/companies",
    // The MCP docs page, and the MCP endpoint, which answers signed-out
    // clients with its own 401 that starts their OAuth flow (MCP-SEC-007).
    "/mcp",
    MCP_PATH,
    "/extension",
    "/ai-resume-checker",
    "/api/jobs",
    // Answers signed-out callers itself with a 401 JSON body. Redirecting it to
    // the login page hands SWR HTML, which fails to parse and is retried forever.
    "/api/current-user",
    "/api/profiles",
    "/api/locations",
    "/api/health",
    "/api/jobs/filters",
    "/api/companies",
    "/api/companies/filters",
    "/api/updates/applicants/digest/enqueue",
    "/api/updates/applicants/digest/worker",
    "/api/updates/applicants/applications",
    "/api/updates/applicants/favorites",
    "/api/updates/applicants/onboarding",
    "/api/updates/applicants/job-alert",
    "/api/update-embedding/gemini/job",
    "/api/updates/applicants/relevant-jobs/enqueue",
    "/api/updates/applicants/relevant-jobs/worker",
    "/api/updates/applicants/recharge/enqueue",
    "/api/updates/applicants/recharge/worker",
    "/api/updates/company/relevant-profiles/enqueue",
    "/api/updates/company/relevant-profiles/worker",
    "/api/updates/interview-analysis/worker",
    "/api/updates/company/match-explanations/worker",
    // Knockout rejection emails, 24 hours after the move (X-Internal-Secret).
    "/api/updates/knockouts/worker",
    "/api/updates/jobs/auto-close",
    // Translates new jobs' locations to places; pg_cron calls it (X-Internal-Secret).
    "/api/updates/jobs/resolve-locations",
    "/api/worker/user/onboarding",
    "/api/worker/application-screening",
    // Pipeline notifications (X-Internal-Secret).
    "/api/worker/company-notifications",
    // Stage-move emails queued by the pipeline (X-Internal-Secret).
    "/api/worker/pipeline-emails",
    // Screening invite emails queued by the invite RPCs (X-Internal-Secret).
    "/api/worker/screening-invite-emails",
    // Search-engine pings for job pages (X-Internal-Secret) and the IndexNow key file.
    "/api/worker/index-pings",
    // Feed rebuild worker (X-Internal-Secret); the feeds themselves are public.
    "/api/worker/feeds",
    "/indexnow-key",
    "/api/updates/company/applicant-digest/enqueue",
    "/api/updates/company/applicant-digest/worker",
    "/api/updates/company/weekly-matches/enqueue",
    "/api/updates/company/weekly-matches/worker",
    // Outreach expiry (X-Internal-Secret).
    "/api/updates/outreach/expire",
    // Screening interviews: the voice server's transcript callback
    // (x-voice-callback-secret), and the expiry/reminder and retention crons
    // (X-Internal-Secret).
    "/api/internal/interview-transcript",
    "/api/updates/screening-interviews",
    "/api/updates/screening-interviews/retention",
    // Interviews with people (IVT-046/047): the Google Calendar sync cron and
    // the calendar ops worker (X-Internal-Secret).
    "/api/updates/interviews/sync",
    "/api/updates/interviews/feedback",
    "/api/worker/interview-calendar-ops",
    // Bulk import: the resume parsing worker and the abandoned-batch cron
    // (X-Internal-Secret).
    "/api/worker/candidate-import",
    "/api/updates/candidate-imports/expire",
    // Candidate pool: the candidate embeddings worker (X-Internal-Secret).
    "/api/worker/candidate-embeddings",
    // Resume file migration: the re-parse enqueue and worker, and the file
    // deletion cron (X-Internal-Secret, spec §10).
    "/api/updates/resumes/reparse/enqueue",
    "/api/worker/resume-reparse",
    "/api/updates/resumes/delete-files",
    "/api/ai-search/jobs",
    "/api/dodo/webhook",
    // Billing: the public pricing page, the daily cron (X-Internal-Secret) and
    // the admin grant route (x-api-key). Each route checks its own secret.
    "/pricing/companies",
    // Recruiter teams: the invite landing page. Signed out it offers sign-up
    // and sign-in; the page itself handles every account state.
    "/company/join",
    "/api/updates/billing",
    "/api/internal/billing/grant",
    "/privacy-policy",
    "/terms-of-service",
    "/sitemap.xml",
    "/blog",
    "/companies",
    "/about",
    "/contact",
    "/llms.txt",
    "/llms-full.txt",
    "/robots.txt",
    "/opengraph-image.jpg",
    "/twitter-image.jpg",
    "/preview/AuthConfirmationEmai",
    "/auth/update-password",
    "/api/debug/heapdump",
    "/api/extension/generate-answer",
    "/api/extension/ensure-user",
    "/api/extension/track-application",
    "/api/extension/tracked-applications",
  ];

  const authPaths = [
    "/auth/login",
    "/auth/sign-up",
    "/auth/callback",
    "/auth/sign-up-success",
    "/auth/error",
    "/auth/confirm",
    "/auth/forgot-password",
  ];

  const isApplicantOnboardingPath =
    pathname === "/get-started" && !(searchParams.get("company") === "true");

  // Not /ai-interview, which is the public landing page.
  const isInterviewPath =
    pathname === "/interview" || pathname.startsWith("/interview/");

  const isAgentPath = pathname === "/agent" || pathname.startsWith("/agent/");
  // An applicant's own applications and saved jobs (AT-REQ-010).
  const isMyJobsPath = pathname === "/my-jobs" || pathname.startsWith("/my-jobs/");
  const isAgentApiPath = pathname.startsWith("/api/agent/");

  const isCompanyOnboardingPath =
    pathname === "/get-started" && searchParams.get("company") === "true";

  const isJobPage =
    pathname.startsWith("/jobs/") && pathname.length > "/jobs/".length;

  const isBlogPage =
    pathname.startsWith("/blog/") && pathname.length > "/blog/".length;

  const isCompanyPage =
    pathname.startsWith("/companies/") &&
    pathname.length > "/companies/".length;

  const isRemoteJobsLocationPage =
    pathname.startsWith("/remote-jobs/") &&
    pathname.length > "/remote-jobs/".length;

  const isSitemapPage = pathname.startsWith("/sitemap/");
  // MP-CON-002: aggregator feeds (/feeds/jooble.xml) are polled without a session.
  const isFeedPath = pathname.startsWith("/feeds/") && pathname.length > "/feeds/".length;
  // MPT-030: job boards POST applications here; each route checks the board's signature.
  const isJobBoardWebhook =
    pathname.startsWith("/api/webhooks/jobboards/") && pathname.length > "/api/webhooks/jobboards/".length;
  // RFC 9728 metadata for /api/mcp (MCP spec §4.2).
  const isProtectedResourceMetadata =
    pathname === PROTECTED_RESOURCE_METADATA_PATH ||
    pathname.startsWith(`${PROTECTED_RESOURCE_METADATA_PATH}/`);
  // CP-SEC-001: careers pages, their job pages and their jobs API are public.
  const isCareersPath =
    (pathname.startsWith("/careers/") && pathname.length > "/careers/".length) ||
    (pathname.startsWith("/api/careers/") && pathname.length > "/api/careers/".length);
  // BI-REQ-034 / BI-CON-004: a company candidate's unsubscribe link is public.
  const isCandidateUnsubscribePath =
    pathname.startsWith("/unsubscribe/candidate/") && pathname.length > "/unsubscribe/candidate/".length;
  // JA-REQ-036: a job alert email's pause page and its one-click (List-Unsubscribe) POST.
  const isAlertPausePath =
    (pathname.startsWith("/unsubscribe/alert/") && pathname.length > "/unsubscribe/alert/".length) ||
    (pathname.startsWith("/api/job-alerts/pause/") && pathname.length > "/api/job-alerts/pause/".length);
  // OB-REQ-084: the onboarding reminder's unsubscribe page and its one-click POST.
  const isReminderUnsubscribePath =
    (pathname.startsWith("/unsubscribe/onboarding/") && pathname.length > "/unsubscribe/onboarding/".length) ||
    (pathname.startsWith("/api/onboarding-reminders/unsubscribe/") &&
      pathname.length > "/api/onboarding-reminders/unsubscribe/".length);
  // BI-REQ-041: a claim link shows its sign-up and log-in choices to anyone.
  const isClaimPath = pathname.startsWith("/claim/") && pathname.length > "/claim/".length;
  // IV-SEC-007: a self-scheduling link's page and its booking API (the token
  // is checked in SQL, the API is rate-limited).
  const isSchedulingLinkPath =
    (pathname.startsWith("/schedule/") && pathname.length > "/schedule/".length) ||
    (pathname.startsWith("/api/schedule/") && pathname.length > "/api/schedule/".length);
  // Exempt from the company-only and company-onboarding redirects below, so an
  // applicant sees why they can't join and an invitee who hasn't accepted yet
  // can (teams difference 4).
  const isCompanyJoinPath = pathname === "/company/join";

  const isAuthPath = authPaths.some((path) => pathname.startsWith(`${path}`));
  const isPublicPath =
    publicPaths.some((path) => pathname === path) ||
    isJobPage ||
    isBlogPage ||
    isCompanyPage ||
    isRemoteJobsLocationPage ||
    isSitemapPage ||
    isFeedPath ||
    isJobBoardWebhook ||
    isProtectedResourceMetadata ||
    isCareersPath ||
    isCandidateUnsubscribePath ||
    isAlertPausePath ||
    isReminderUnsubscribePath ||
    isClaimPath ||
    isSchedulingLinkPath;

  const isProtectedPath = !isAuthPath && !isPublicPath;
  const isProtectedRelevanceSearch =
    pathname === "/jobs" && searchParams.get("sortBy") === "relevance";

  // --- 1. Handle Unauthenticated Users ---
  if (!user) {
    // If an unauthenticated user tries to access a protected page, redirect them to login.

    if (isProtectedPath || isProtectedRelevanceSearch) {
      const url = request.nextUrl.clone();
      deleteSearchParams(url);

      const redirectUrl = new URL("/auth/login", url.origin);

      if (url.pathname.startsWith("/company")) {
        redirectUrl.searchParams.set("company", "true");
        // e.g. the /hire demo's links into /company/agent. The dashboard is
        // where companies land anyway.
        if (url.pathname !== COMPANY_HOME) {
          redirectUrl.searchParams.set("returnTo", url.pathname);
        }
      } else {
        redirectUrl.searchParams.set("returnTo", url.pathname + url.search);
      }
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  // --- 2. Handle Authenticated Users ---
  if (user) {
    let isApplicant = false;
    let isCompany = false;
    let isCompanyOnboarded = false;

    const appMetadata: Partial<UserAppMetadata> = user?.app_metadata || {};

    // Flags based on the new app_metadata keys
    if (appMetadata.type) {
      const userType = appMetadata.type;
      const onboardingComplete = appMetadata.onboarding_complete === true;

      isApplicant = userType === "applicant";
      isCompany = userType === "company";
      isCompanyOnboarded = isCompany && onboardingComplete;
    }

    // Redirect authenticated users away from auth pages
    if (isAuthPath) {
      const url = request.nextUrl.clone();
      let pathname;
      // An applicant opening company sign-up or login (e.g. /hire's "Start
      // hiring free") needs to sign out first, which that page offers.
      if (isApplicant && searchParams.get("company") === "true") {
        url.pathname = SWITCH_TO_COMPANY_PATH;
        deleteSearchParams(url);
        return NextResponse.redirect(url);
      }
      // Likewise a company user opening candidate sign-up.
      if (isCompany && request.nextUrl.pathname === "/auth/sign-up" && searchParams.get("company") !== "true") {
        url.pathname = SWITCH_TO_APPLICANT_PATH;
        deleteSearchParams(url);
        return NextResponse.redirect(url);
      }
      if (isApplicant) {
        pathname = APPLICANT_HOME;
        url.pathname = pathname;
        deleteSearchParams(url);

        return NextResponse.redirect(url);
      } else if (isCompany && isCompanyOnboarded) {
        pathname = "/company";
        url.pathname = pathname;
        deleteSearchParams(url);

        return NextResponse.redirect(url);
      } else {
        url.pathname = "/get-started";
        deleteSearchParams(url);

        if (isCompany) {
          url.searchParams.set("company", "true");
        }
        return NextResponse.redirect(url);
      }
    }

    // The landing page at / is the applicant pitch, so signed-in companies go to
    // their dashboard, or straight to onboarding if they haven't finished it.
    if (pathname === "/" && isCompany) {
      const url = request.nextUrl.clone();
      deleteSearchParams(url);
      if (isCompanyOnboarded) {
        url.pathname = COMPANY_HOME;
      } else {
        url.pathname = "/get-started";
        url.searchParams.set("company", "true");
      }
      return NextResponse.redirect(url);
    }

    // --- The agent API serves applicants and onboarded companies (RA-SEC-001) ---
    // Checked before company onboarding, so the API answers 403 rather than
    // redirecting a company that hasn't onboarded yet. The page itself goes
    // through the onboarding redirect below.
    if (isCompany && !isCompanyOnboarded && isAgentApiPath) {
      return NextResponse.json(
        { error: "Finish setting up your company first." },
        { status: 403 },
      );
    }
    // /agent is the applicants' agent: every link into it (blog, landing
    // pages, job pages) asks a job seeker's question, and company code links
    // to /company/agent. The job board (/jobs) is for job seekers too. So a
    // company user is offered a candidate account, onboarded or not. The
    // applicant prompt and the board's filters don't carry over. A single
    // job's page (/jobs/<id>) stays open, e.g. to see a posting as it's listed.
    // My Jobs is a job seeker's list as well.
    if (isCompany && (isAgentPath || isMyJobsPath || pathname === "/jobs")) {
      const url = request.nextUrl.clone();
      url.pathname = SWITCH_TO_APPLICANT_PATH;
      deleteSearchParams(url);
      return NextResponse.redirect(url);
    }

    // --- Enforce Company Onboarding ---
    // If the user has no profile and is not on an onboarding page, redirect them.
    if (
      isCompany &&
      !isCompanyOnboarded &&
      !isCompanyOnboardingPath &&
      !isPublicPath
    ) {
      // A company page they were heading for (e.g. /company/agent) is where
      // onboarding sends them when it's done.
      return NextResponse.redirect(
        new URL(
          companyOnboardingPath(pathname.startsWith("/company/") ? pathname : null),
          request.nextUrl.origin,
        ),
      );
    }

    // --- Restrict Access to Company Routes ---
    if (
      (pathname.startsWith("/company") || isCompanyOnboardingPath) &&
      !isCompany &&
      !isCompanyJoinPath
    ) {
      const url = request.nextUrl.clone();
      // Applicants are offered a company account (e.g. /hire's links into
      // /company/agent). Users without a role yet can't open the agent, so
      // they get the job board.
      url.pathname = isApplicant ? SWITCH_TO_COMPANY_PATH : "/jobs";
      deleteSearchParams(url);

      return NextResponse.redirect(url);
    }

    if (pathname.startsWith("/company") && !isCompanyOnboarded && isCompany && !isCompanyJoinPath) {
      const url = request.nextUrl.clone();
      url.pathname = "/get-started";
      deleteSearchParams(url);

      url.searchParams.set("company", "true");
      return NextResponse.redirect(url);
    }

    // --- Restrict Access to Applicant only routes(dashboard, settings, opportunities, get-started, agent, interview) ---
    if (
      (pathname.startsWith("/dashboard") ||
        pathname === "/settings" ||
        pathname.startsWith("/settings/") ||
        pathname.startsWith("/opportunities") ||
        isApplicantOnboardingPath ||
        isInterviewPath ||
        isAgentPath ||
        isMyJobsPath) &&
      !isApplicant
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/login";
      deleteSearchParams(url);

      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
