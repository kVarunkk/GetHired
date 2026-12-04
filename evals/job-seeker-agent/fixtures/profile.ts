import type { AgentProfileSummary } from "@/helpers/agent/system-prompt";

/** A made-up job seeker. Never copy a real user's profile here. */
export const frontendDeveloper: AgentProfileSummary = {
  full_name: "Test User",
  ai_credits: 50,
  desired_roles: ["Frontend Developer", "Fullstack Developer", "AI Engineer"],
  preferred_locations: ["Remote", "Bengaluru"],
  min_salary: 1200000,
  max_salary: 2000000,
  salary_currency: "INR",
  experience_years: 1,
  top_skills: ["React", "TypeScript", "Next.js", "Python"],
  job_type: ["Fulltime"],
  visa_sponsorship_required: false,
  work_style_preferences: ["Remote"],
  career_goals_short_term: null,
  career_goals_long_term: null,
  company_size_preference: null,
  filled: true,
};
