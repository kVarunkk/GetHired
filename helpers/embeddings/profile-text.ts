import { google } from "@ai-sdk/google";
import { embed } from "ai";
import { resumeSectionText } from "@/helpers/embeddings/resume-text";
import type { Database } from "@/utils/types/database.types";

type UserRow = Database["public"]["Tables"]["user_info"]["Row"];

/** The user_info columns a profile's embedding is made from. */
export const PROFILE_EMBEDDING_COLUMNS =
  "user_id, top_skills, desired_roles, preferred_locations, min_salary,max_salary, experience_years, work_style_preferences, visa_sponsorship_required,  career_goals_short_term, career_goals_long_term, job_type,industry_preferences";

export type EmbeddedProfile = Pick<
  UserRow,
  | "top_skills" | "desired_roles" | "preferred_locations" | "min_salary" | "max_salary" | "experience_years"
  | "work_style_preferences" | "visa_sponsorship_required" | "career_goals_short_term" | "career_goals_long_term"
  | "job_type" | "industry_preferences"
>;

/** The text the feed's search compares with jobs: the profile and its primary resume. */
export function profileEmbeddingText(profile: EmbeddedProfile, resumeContent: unknown): string {
  // Extract dynamic content from the parsed resume
  const resumeExperience = resumeSectionText(resumeContent as never, "experience");
  const resumeProjects = resumeSectionText(resumeContent as never, "projects");
  const resumeSkills = resumeSectionText(resumeContent as never, "skills");

  // 3. Prepare the Profile Data
  const topSkillsStr = Array.isArray(profile.top_skills)
    ? profile.top_skills.join(", ")
    : "";

  // Combine profile skills with extracted resume skills
  const combinedSkills = [topSkillsStr, resumeSkills]
    .filter(Boolean)
    .join(", ");

  return `
            PREFERRED ROLES: ${Array.isArray(profile.desired_roles) ? profile.desired_roles.join(", ") : profile.desired_roles || ""}
      
            PREFERRED LOCATIONS: ${Array.isArray(profile.preferred_locations) ? profile.preferred_locations.join(", ") : profile.preferred_locations || ""}
            
            PREFERRED SALARY: ${profile.min_salary || "N/A"} - ${profile.max_salary || "N/A"}
            
            EXPERIENCE YEARS: ${profile.experience_years || "N/A"} years
            
            SKILLS: ${combinedSkills}
            
            EXPERIENCE: ${resumeExperience || "N/A"}
            
            PROJECTS: ${resumeProjects || "N/A"}
            
            WORK STYLE: ${Array.isArray(profile.work_style_preferences) ? profile.work_style_preferences.join(", ") : ""}
            
            VISA SPONSORSHIP REQUIRED: ${profile.visa_sponsorship_required}
            
            CAREER GOALS LONG TERM: ${profile.career_goals_long_term}
            
            CAREER GOALS SHORT TERM: ${profile.career_goals_short_term}
            
            DESIRED JOB TYPE: ${Array.isArray(profile.job_type) ? profile.job_type.join(", ") : profile.job_type || ""}
            
            PREFERRED INDUSTRY:${Array.isArray(profile.industry_preferences) ? profile.industry_preferences.join(", ") : profile.industry_preferences || ""}
          `.trim();
}

export async function embedProfileText(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: google.embedding("gemini-embedding-001"),
    value: text,
    providerOptions: { google: { outputDimensionality: 768 } },
  });
  if (!embedding) throw new Error("Failed to generate embedding");
  return embedding;
}
