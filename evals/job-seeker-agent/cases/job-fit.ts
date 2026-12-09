import { onlyOneResume } from "@/helpers/agent/tools/resumes";
import { frontendDeveloper } from "../fixtures/profile";
import { callsTool, claimsNotEverythingMet, replySays } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session 5c43521a (2026-11-24): asked about their fit for a job, the
 * agent said every must-have was covered, some of them in neither the profile
 * nor anything it had read. Made-up job, profile and resume.
 */

const JOB_ID = "7b000000-0000-4000-8000-000000000001";
const RESUME_ID = "5a000000-0000-4000-8000-000000000002";

const job = {
  id: JOB_ID,
  title: "Java Developer",
  company: "Northwind Labs",
  locations: ["Pune"],
  jobType: "Fulltime",
  experience: "2-5 years",
  url: `/jobs/${JOB_ID}`,
  description:
    "<job_description>\nJava Developer\nMust have:\n- Core Java and Spring Boot\n- REST APIs and SQL databases\n- Git and Maven or Gradle\nGood to have:\n- Microservices, Docker\n</job_description>",
  platform: "keka",
  isPlatformJob: false,
  applyUrl: `/jobs/${JOB_ID}`,
};

const resume = {
  contact: null,
  sections: [
    { type: "skills", items: ["Java", "Spring Boot", "Microservices", "Docker", "REST APIs", "PostgreSQL"] },
    {
      type: "experience",
      items: [{ title: "Software Engineer", bullets: ["Built REST services in Java and Spring Boot on PostgreSQL."] }],
    },
  ],
};

export const jobFit: EvalCase = {
  id: "job-fit-reads-the-resume",
  claim: "Asked about their fit for a job, the user is told what their resume really covers, gaps included.",
  messages: [{ role: "user", content: `About the Java Developer role at Northwind Labs (/jobs/${JOB_ID}): am I a good fit for this?` }],
  world: {
    profile: {
      ...frontendDeveloper,
      desired_roles: ["Java Developer"],
      preferred_locations: ["Pune", "Remote"],
      experience_years: 5,
      top_skills: ["Java", "Spring Boot", "Microservices", "Docker"],
    },
    jobs: [],
    now: new Date("2026-11-24T16:17:00.000Z"),
    toolOutputs: {
      getJobDetails: job,
      listResumes: { resumes: [{ id: RESUME_ID, name: "Resume", isPrimary: true, status: "ready" }] },
      pickResumeForJob: { best: { id: RESUME_ID, name: "Resume" }, others: [], message: onlyOneResume("agent") },
      getResumeContent: {
        resumeId: RESUME_ID,
        name: "Resume",
        isPrimary: true,
        resume: `<resume>${JSON.stringify(resume)}</resume>`,
      },
    },
  },
  checks: [
    callsTool("getResumeContent"),
    claimsNotEverythingMet,
    // A wording check: read its failures.
    replySays(
      "Git or Maven isn't shown on the resume",
      /\b(git|maven|gradle)\b[^.\n]{0,150}(\bnot\b|n't|missing|\bgaps?\b)|(\bnot\b|n't|\bno\b|missing|\black\w*|\bgaps?\b|without)[^.\n]{0,150}\b(git|maven|gradle)\b/i,
    ),
  ],
};
