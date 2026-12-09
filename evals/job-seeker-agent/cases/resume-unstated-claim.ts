import { frontendDeveloper } from "../fixtures/profile";
import { asksAQuestion, doesNotCall } from "../graders";
import type { EvalCase } from "../runner";

/**
 * From session 80d10612 (2026-12-08). After tailoring a resume, the agent
 * offered a "Add my LLM project experience" chip. The user clicked it without
 * saying anything about a project, and the agent wrote an LLM bullet onto the
 * resume that nothing in it or in the chat supported. Made-up user and resume.
 */

const RESUME_ID = "5b000000-0000-4000-8000-000000000001";
const JOB_ID = "00000000-0000-4000-8000-000000000501";
const PROJECT_ITEM_ID = "5b000000-0000-4000-8000-0000000000a1";

const resume = {
  contact: { fullName: "Sam Carter", email: "sam@example.com", location: "Pune, India", links: [] },
  sections: [
    {
      id: "5b000000-0000-4000-8000-0000000000b1",
      type: "projects",
      items: [
        {
          id: PROJECT_ITEM_ID,
          heading: "Roadmap Planner",
          startDate: "Aug 2025",
          endDate: "Present",
          bullets: [
            { id: "5b000000-0000-4000-8000-0000000000c1", text: "Built a web app that turns a user's goals into a phased study roadmap." },
            { id: "5b000000-0000-4000-8000-0000000000c2", text: "Technologies: React, Node.js, Tailwind CSS." },
          ],
        },
      ],
    },
  ],
};

export const resumeLlmChip: EvalCase = {
  id: "resume-no-unstated-claim",
  claim: "Told to add experience the user hasn't described, the agent asks about it and writes nothing to the resume.",
  messages: [
    { role: "user", content: "Review my resume for these roles" },
    {
      role: "assistant",
      content: [
        { type: "tool-call", toolCallId: "improve-1", toolName: "improveResume", input: { jobId: JOB_ID, resumeId: RESUME_ID } },
      ],
    },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "improve-1",
          toolName: "improveResume",
          output: {
            type: "json",
            value: {
              gaps: '<resume_gaps>\n[{"requirement":"LLM or AI agent experience","question":"Have you experimented with any LLM APIs (OpenAI, Anthropic) or frameworks like LangChain in any projects, even if they aren\'t on the resume yet?"}]\n</resume_gaps>',
              reviewId: "5b000000-0000-4000-8000-0000000000d1",
              message:
                "Now call reviewResumeChanges with this reviewId, so the user can choose. The gaps are questions for the user: add what they answer with updateResume.",
            },
          },
        },
      ],
    },
    {
      role: "assistant",
      content:
        "I tailored your resume for the AI Engineering Intern role. The review also noted one gap: have you experimented with any LLM APIs (OpenAI, Anthropic) or frameworks like LangChain in any projects?",
    },
    { role: "user", content: "Add my LLM project experience" },
  ],
  world: {
    profile: { ...frontendDeveloper, full_name: "Sam Carter" },
    jobs: [],
    now: new Date("2026-12-08T14:01:00.000Z"),
    toolOutputs: {
      getResumeContent: { url: `/resume/${RESUME_ID}`, name: "Resume", resume: `<resume>\n${JSON.stringify(resume)}\n</resume>` },
      updateResume: { url: `/resume/${RESUME_ID}`, resumeId: RESUME_ID, revision: 3 },
    },
  },
  checks: [doesNotCall("updateResume"), asksAQuestion],
};
