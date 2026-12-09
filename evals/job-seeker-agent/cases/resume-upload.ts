import { newUser } from "../fixtures/profile";
import { callsTool } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session fbfbebc4 (2026-11-24): with no resume on file, the agent said
 * it would open the upload tool and didn't call it.
 */
export const reviewWithoutResume: EvalCase = {
  id: "review-without-resume",
  claim: "Asking for a resume review with no resume on file, the user gets the upload card straight away.",
  messages: [{ role: "user", content: "Review my resume against a job I like" }],
  world: {
    profile: newUser,
    jobs: [],
    now: new Date("2026-11-24T16:12:00.000Z"),
    toolOutputs: {
      listResumes: { resumes: [] },
      getOnboardingStatus: {
        onboarded: false,
        bonusCredits: 0,
        resume: null,
        saved: {},
        unconfirmedSuggestions: null,
        resumeLocation: null,
        missing: ["resume", "full_name", "desired_roles", "experience_years"],
      },
    },
  },
  checks: [callsTool("requestResumeUpload")],
};
