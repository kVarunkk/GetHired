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

export const londonDataAnalyst: AgentProfileSummary = {
  ...frontendDeveloper,
  desired_roles: ["Data Analyst", "Senior Data Analyst", "Business Intelligence Analyst"],
  preferred_locations: ["London"],
  min_salary: 35000,
  max_salary: null,
  salary_currency: "GBP",
  experience_years: 3,
  top_skills: ["SQL", "Python", "Tableau"],
  work_style_preferences: [],
};

export const internshipSeeker: AgentProfileSummary = {
  ...frontendDeveloper,
  desired_roles: ["Software Engineer"],
  preferred_locations: ["Remote"],
  min_salary: 30000,
  max_salary: 90000,
  salary_currency: "USD",
  experience_years: 3,
  top_skills: ["Python", "Node.js"],
  job_type: ["Intern", "Contract"],
};

/** Signed up, nothing filled in yet. */
export const newUser: AgentProfileSummary = {
  full_name: null,
  ai_credits: 20,
  desired_roles: null,
  preferred_locations: null,
  min_salary: null,
  max_salary: null,
  salary_currency: "$",
  experience_years: null,
  top_skills: null,
  job_type: [],
  visa_sponsorship_required: null,
  work_style_preferences: null,
  career_goals_short_term: null,
  career_goals_long_term: null,
  company_size_preference: null,
  filled: false,
};
