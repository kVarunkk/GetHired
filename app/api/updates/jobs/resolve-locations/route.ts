import { NextRequest, NextResponse } from "next/server";
import { resolvePendingJobs } from "@/helpers/locations/resolve-job-places";
import { reportError } from "@/helpers/posthog/report-error";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { INTERNAL_API_SECRET } from "@/utils/formatters";

export const maxDuration = 60;

/**
 * Translates the locations of new and changed jobs (plan/location-matching).
 * For pg_cron, with X-Internal-Secret.
 */
export async function POST(request: NextRequest) {
  if (!INTERNAL_API_SECRET || request.headers.get("X-Internal-Secret") !== INTERNAL_API_SECRET) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await resolvePendingJobs(createServiceRoleClient()));
  } catch (err) {
    reportError("[resolve-locations] failed", err);
    return NextResponse.json({ message: "Couldn't translate job locations." }, { status: 500 });
  }
}

export const GET = POST;
