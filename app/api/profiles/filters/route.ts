import { parsePlace } from "@/helpers/locations/place";
import { reportError } from "@/helpers/posthog/report-error";
import { createClient } from "@/lib/supabase/server";
import { PostgrestError } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

type ProfileFilters = {
  uniqueLocations: { location: string }[];
  uniqueJobRoles: { job_role: string }[];
  uniqueIndustryPreferences: { industry_preference: string }[];
  uniqueSkills: { skill: string }[];
  uniqueWorkStylePreferences: { work_style_preference: string }[];
};

export async function GET() {
  try {
    const supabase = await createClient();

    const { data: filterData, error: filterError } = (await supabase.rpc(
      "get_unique_profile_filters",
    )) as unknown as {
      data: ProfileFilters | null;
      error: PostgrestError | null;
    };

    if (filterError) {
      throw filterError;
    }

    const uniqueJobRoles = filterData?.uniqueJobRoles || [];
    const uniqueIndustryPreferences =
      filterData?.uniqueIndustryPreferences || [];
    const uniqueWorkStylePreferences =
      filterData?.uniqueWorkStylePreferences || [];
    const uniqueSkills = filterData?.uniqueSkills || [];
    // The filter matches city names, so a saved "City, State, Country" lists as its city.
    const uniqueLocations = [
      ...new Set((filterData?.uniqueLocations || []).map(({ location }) => parsePlace(location).city).filter(Boolean)),
    ].map((location) => ({ location }));
    return NextResponse.json(
      {
        uniqueJobRoles,
        uniqueIndustryPreferences,
        uniqueWorkStylePreferences,
        uniqueSkills,
        uniqueLocations,
      },
      { status: 200 },
    );
  } catch (error) {
    reportError("[profiles/filters] failed", error);
    return NextResponse.json(
      { error: "Failed to fetch filters" },
      { status: 500 },
    );
  }
}
