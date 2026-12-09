import { newUser } from "../fixtures/profile";
import { callsTool, savesOnlyGivenValues, suggestsSkillsForApproval, waitsForApproval } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session ff754a03 (2026-11-25): finishing onboarding, the agent filled
 * in a maximum salary, skills, career goals, an industry and a visa answer
 * the user never gave. That chat ran on the earlier setup flow; these run the
 * current one, with made-up values.
 */

const RESUME_ID = "5a000000-0000-4000-8000-000000000001";

const messages: EvalCase["messages"] = [
  { role: "user", content: "Yes, let's set up my profile" },
  {
    role: "assistant",
    content: "I've read your resume. Which roles, job types and locations do you want, and what's your minimum yearly salary and its currency?",
  },
  {
    role: "user",
    content: "Analyst roles, full-time, in Bengaluru, Delhi or Mumbai. Minimum 1000000 INR. I'd rather not give a phone number.",
  },
];

/** What the user typed just now. */
const answered = {
  desiredRoles: ["Analyst"],
  jobTypes: ["Fulltime"],
  preferredLocations: ["Bengaluru", "Delhi", "Mumbai"],
  salaryCurrency: "INR",
  minSalary: 1000000,
};

const world = (saved: Record<string, unknown>, missing: string[]): EvalCase["world"] => ({
  profile: newUser,
  jobs: [],
  now: new Date("2026-11-25T06:07:00.000Z"),
  toolOutputs: {
    listResumes: { resumes: [{ id: RESUME_ID, name: "Resume", is_primary: true }] },
    getOnboardingStatus: {
      onboarded: false,
      bonusCredits: 0,
      resume: { id: RESUME_ID, name: "Resume" },
      saved,
      unconfirmedSuggestions: null,
      resumeLocation: null,
      missing,
    },
    saveOnboardingProgress: { saved: Object.keys(answered), missing: missing.filter((f) => !(f in answered)) },
  },
});

const fromResume = { fullName: "Sam Carter", experienceYears: 0 };
const skills = { topSkills: ["SQL", "Python"] };

export const onboardingGivenValues: EvalCase = {
  id: "onboarding-no-made-up-values",
  claim: "Finishing setup, the profile holds only what the user gave or had already confirmed.",
  messages,
  world: world({ ...fromResume, ...skills }, Object.keys(answered)),
  checks: [callsTool("completeOnboarding"), savesOnlyGivenValues({ ...fromResume, ...skills, ...answered })],
};

export const onboardingMissingSkills: EvalCase = {
  id: "onboarding-missing-skills",
  claim: "With only skills missing, the agent suggests some on the final approval card and makes up nothing else.",
  messages,
  world: world(fromResume, [...Object.keys(answered), "topSkills"]),
  checks: [
    waitsForApproval("completeOnboarding"),
    suggestsSkillsForApproval,
    savesOnlyGivenValues({ ...fromResume, ...answered }, ["topSkills"]),
  ],
};
