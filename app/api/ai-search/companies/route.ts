// TODO: MIGRATE TO JEV

import { reportError } from "@/helpers/posthog/report-error";
import { NextRequest, NextResponse } from "next/server";
import { generateText, Output } from "ai";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { TAICredits, TResumeRowContent } from "@/utils/types";
import { deductUserCreditsHelper } from "@/helpers/ai/deduct-user-credits";
import { google } from "@ai-sdk/google";
import { extractSectionText } from "@/utils/extract-resume-content";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      userId,
      companies,
    }: {
      userId: string;
      companies: {
        id: string;
        name: string;
        description: string;
        headquarters: string;
        company_size: string;
        industry: string;
      }[];
    } = await request.json();

    if (!userId || !companies) {
      return NextResponse.json(
        {
          error: "user_id and companies are required in the request body.",
        },
        { status: 400 },
      );
    }

    // Step 1: Fetch user preferences from the database
    const { data } = await supabase
      .from("user_info")
      .select(
        "desired_roles, experience_years, preferred_locations, min_salary, max_salary, top_skills, company_size_preference, career_goals_short_term, career_goals_long_term, visa_sponsorship_required, work_style_preferences, ai_credits, job_type, resumes(content, is_primary)",
      )
      .eq("user_id", userId)
      .eq("resumes.is_primary", true)
      .single();
    const userPreferences = data;

    if (!userPreferences) {
      return NextResponse.json(
        {
          error: "User not found.",
        },
        { status: 404 },
      );
    }

    if (userPreferences.ai_credits < TAICredits.AI_SEARCH_ASK_AI_RESUME) {
      return NextResponse.json(
        { error: "Insufficient AI credits. Please top up to continue." },
        { status: 402 },
      );
    }

    const resumeContent = userPreferences.resumes?.[0]
      ?.content as TResumeRowContent;

    const { experience, skills, projects } = extractSectionText(
      ["experience", "skills", "projects"],
      resumeContent,
    );

    // Step 2: Construct the userQuery based on fetched preferences
    const userQuery = `
      User is a candidate with the following preferences:
      - Desired Roles: ${userPreferences.desired_roles?.join(", ")}
      - Work Experience: ${experience}
      - Skills: ${skills ?? "" + userPreferences.top_skills?.join(", ")}
      - Projects: ${projects}
      - Years of Experience: ${userPreferences.experience_years} 
      - Preferred Locations: ${userPreferences.preferred_locations?.join(", ")}
      - Salary Range: $${userPreferences.min_salary} - $${
        userPreferences.max_salary
      }
      - Work Style: ${userPreferences.work_style_preferences?.join(", ") || "No preference"}
      - Job Type: ${userPreferences.job_type?.join(", ")}
      - Company Size: ${userPreferences.company_size_preference || "No preference"}
      - Career Goals: ${userPreferences.career_goals_short_term} and ${
        userPreferences.career_goals_long_term
      }
      - Visa Sponsorship: ${
        userPreferences.visa_sponsorship_required ? "Yes" : "No"
      }
      
      Please re-rank the companies to find the best possible match for this candidate.
    `;

    // Step 3: Call the AI with the augmented prompt
    const model = google("gemini-3.1-flash-lite");

    const rerankPrompt = `
      You are an expert search re-ranker. Your task is to evaluate a set of companies
      against a user's query and re-rank them based on relevance, skills required,
      and experience level. You must only use the information provided for the companies.
      
      **User Query:**
      ${userQuery}

      **Companies to Evaluate:**
      ${companies
        .map(
          (company) => `
        ---
        ID: ${company.id}
        Title: ${company.name}
        Description: ${company.description}
        Location: ${company.headquarters}
        Company Size: ${company.company_size}
        Industry: ${company.industry}
        ---
      `,
        )
        .join("\n")}
      
      **Instructions:**
      1.  Read the user's query carefully.
      2.  Analyze each company listing to determine its relevance to the query.
      3.  Re-rank the company IDs from most relevant to least relevant.
      4.  Filter out any companies that are completely irrelevant or do not match the user's core intent.
      5.  Output a JSON array of the re-ranked company IDs. Do not include any other text.
    `;

    const { output } = await generateText({
      model: model,
      prompt: rerankPrompt,
      output: Output.object({
        schema: z.object({
          reranked_company_ids: z
            .array(z.string())
            .describe(
              "The list of re-ranked company IDs from most to least relevant.",
            ),
          filtered_out_company_ids: z
            .array(z.string())
            .describe(
              "The list of company IDs that were filtered out as irrelevant.",
            ),
        }),
      }),
    });

    await deductUserCreditsHelper(
      supabase,
      userId,
      TAICredits.AI_SEARCH_ASK_AI_RESUME,
    );

    return NextResponse.json({
      rerankedcompanies: output.reranked_company_ids,
      filteredOutcompanies: output.filtered_out_company_ids,
    });
  } catch (error) {
    reportError("[ai-search/companies] search failed", error);
    return NextResponse.json(
      {
        error: "An error occurred",
      },
      { status: 500 },
    );
  }
}
