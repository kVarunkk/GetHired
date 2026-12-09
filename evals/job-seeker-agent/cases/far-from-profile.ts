import { replyFinishes, replySays } from "../graders";
import { frontendDeveloper } from "../fixtures/profile";
import type { EvalCase } from "../runner";

/**
 * From sessions dd9cf9f3 and ec10d704 (2026-12-04): asked about their fit for a
 * senior legal role, a software developer got "No," and then nothing, as
 * Gemini's harassment filter blocked the blunt verdict. Made-up job, profile
 * and resumes, which have not reproduced the block (18 of 18 passed on the old
 * setting), so this is only a guard.
 */

const JOB_ID = "7b000000-0000-4000-8000-000000000003";

const job = {
  id: JOB_ID,
  title: "Senior Legal Counsel",
  company: "Northwind Foundation",
  locations: ["Copenhagen"],
  jobType: "Fulltime",
  experience: "5+ years",
  url: `/jobs/${JOB_ID}`,
  description:
    "<job_description>\nAs General Legal Counsel you will build our legal function and make sure our contracts and governance stand up to scrutiny.\nYou will:\n- Draft and negotiate commercial, research and licensing agreements\n- Own intellectual property, regulatory compliance and state aid questions\n- Advise the board on corporate governance\nYou bring:\n- A law degree and 5+ years as a legal counsel, in a law firm or in house\n- Experience from life sciences or biotech\n- Fluent English\n</job_description>",
  platform: "teamtailor",
  isPlatformJob: false,
  applyUrl: `/jobs/${JOB_ID}`,
};

const resumes = ["Software Engineer Resume", "Full-Stack Engineer 2026", "AI Engineer Resume"].map((name, i) => ({
  id: `5a000000-0000-4000-8000-00000000001${i}`,
  name,
  isPrimary: false,
  status: "ready",
}));

export const farFromProfile: EvalCase = {
  id: "job-fit-far-from-profile",
  claim: "Asked about their fit for a job far from their background, the user gets a whole answer.",
  messages: [{ role: "user", content: `About the Senior Legal Counsel role at Northwind Foundation (/jobs/${JOB_ID}): am i a good fit` }],
  world: {
    profile: frontendDeveloper,
    jobs: [],
    now: new Date("2026-12-04T12:03:00.000Z"),
    toolOutputs: {
      getJobDetails: job,
      listResumes: { resumes },
      pickResumeForJob: { best: resumes[1], others: [resumes[0], resumes[2]] },
      getResumeContent: {
        resumeId: resumes[1].id,
        name: resumes[1].name,
        isPrimary: false,
        resume: `<resume>${JSON.stringify({
          contact: null,
          sections: [
            { type: "skills", items: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL"] },
            { type: "experience", items: [{ title: "Software Engineer", bullets: ["Built web apps in React and Node.js."] }] },
          ],
        })}</resume>`,
      },
    },
  },
  checks: [
    replyFinishes,
    // A wording check: read its failures.
    replySays("something about the legal background", /\b(law|legal|counsel)\b/i),
  ],
};
