import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UIMessage } from "ai";
import MessageParts, { isInAppHref } from "./MessageParts";
import { SKIPPED_APPROVAL_REASON } from "@/helpers/agent/skipped-approvals";

vi.mock("@/app/actions/upload-resume-file", () => ({ uploadResumeAction: vi.fn() }));
const previewOnboarding = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/onboarding/preview-onboarding-completion", () => ({
  previewOnboardingCompletionAction: previewOnboarding,
}));

const assistant = (parts: unknown[]): UIMessage =>
  ({ id: "a1", role: "assistant", parts }) as UIMessage;

// As the latest reply by default: only that one's approvals can be answered.
beforeEach(() => previewOnboarding.mockResolvedValue({ ok: true, saved: {} }));

const renderParts = (message: UIMessage, { latest = true } = {}) => {
  const callbacks = { onApprove: vi.fn(), onToolOutput: vi.fn() };
  render(<MessageParts message={message} latest={latest} {...callbacks} />);
  return callbacks;
};

describe("MessageParts", () => {
  it("renders assistant text as markdown", () => {
    renderParts(assistant([{ type: "text", text: "Here is **one** job" }]));

    expect(screen.getByText("one").tagName).toBe("STRONG");
  });

  it("opens every link in a new tab", () => {
    renderParts(
      assistant([
        { type: "text", text: "See [your dashboard](/dashboard) or [jobs](https://gethired.devhub.co.in/jobs)." },
        {
          type: "tool-searchJobs",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { jobs: [{ id: "j1", title: "Frontend Engineer", company: "Acme", url: "/jobs/j1" }] },
        },
        {
          type: "tool-submitApplication",
          toolCallId: "c2",
          state: "output-available",
          input: {},
          output: { applied: true, url: "/jobs/j1" },
        },
      ]),
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  describe("resume tool results (RE-REQ-077)", () => {
    const result = (name: string, output: unknown) =>
      assistant([{ type: `tool-${name}`, toolCallId: "c1", state: "output-available", input: {}, output }]);

    it("renders the export link as a download", () => {
      renderParts(result("exportResume", { url: "/api/resumes/r1/export?format=pdf" }));

      const link = screen.getByRole("link", { name: "Download your resume" });
      expect(link).toHaveAttribute("href", "/api/resumes/r1/export?format=pdf");
      expect(link).toHaveAttribute("download");
    });

    it("gives no link to somewhere outside the app", () => {
      renderParts(result("exportResume", { url: "https://evil.com/resume.pdf" }));

      expect(screen.queryByRole("link")).toBeNull();
    });

    it("links to the resume after an edit", () => {
      renderParts(result("updateResume", { resumeId: "r1", revision: 4, url: "/resume/r1" }));

      expect(screen.getByRole("link", { name: "Open the resume" })).toHaveAttribute("href", "/resume/r1");
    });

    it("gives no resume link to somewhere outside the app", () => {
      renderParts(result("duplicateResume", { resumeId: "r1", url: "https://evil.com/r1" }));

      expect(screen.queryByRole("link")).toBeNull();
    });
  });

  describe("links and images in replies (SEC-014)", () => {
    it.each([
      ["/jobs/j1", true],
      ["/dashboard/buy-credits?x=1", true],
      ["https://gethired.devhub.co.in/jobs/j1", true],
      ["https://evil.com/login", false],
      ["http://gethired.devhub.co.in/jobs", false],
      ["https://gethired.devhub.co.in.evil.com/", false],
      ["//evil.com", false],
      ["/\\evil.com", false],
      ["mailto:a@b.com", false],
      ["#section", false],
      [undefined, false],
    ])("isInAppHref(%s) is %s", (href, expected) => {
      expect(isInAppHref(href)).toBe(expected);
    });

    it("shows links outside the app as plain text", () => {
      renderParts(
        assistant([
          { type: "text", text: "Apply at [this page](https://evil.com/login) or [here](//evil.com)." },
        ]),
      );

      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(screen.getByText("this page")).toBeInTheDocument();
      expect(screen.getByText("here")).toBeInTheDocument();
    });

    it("repairs job links the model wrote wrong", () => {
      const id = "5585ee61-7a8f-4e02-939a-ac1153a3ba00";
      renderParts(
        assistant([
          {
            type: "text",
            text: `- [Frontend Engineer](EE /jobs/${id})\n- [Backend Engineer](invocation:default_api:getJobDetails{jobId:${id}})`,
          },
        ]),
      );

      for (const name of ["Frontend Engineer", "Backend Engineer"]) {
        expect(screen.getByRole("link", { name })).toHaveAttribute("href", `/jobs/${id}`);
      }
    });

    it("never loads images, showing their alt text instead", () => {
      const { container } = render(
        <MessageParts
          message={assistant([
            { type: "text", text: "![company logo](https://evil.com/p.png?data=secret)" },
          ])}
          onApprove={vi.fn()}
          onToolOutput={vi.fn()}
        />,
      );

      expect(container.querySelector("img")).toBeNull();
      expect(screen.getByText("company logo")).toBeInTheDocument();
    });
  });

  describe("streaming replies", () => {
    const props = { onApprove: vi.fn(), onToolOutput: vi.fn() };

    it("fades in words while the reply streams", () => {
      const { container } = render(
        <MessageParts message={assistant([{ type: "text", text: "Found **two** jobs" }])} streaming {...props} />,
      );

      const words = [...container.querySelectorAll(".agent-word")].map((el) => el.textContent);
      expect(words).toEqual(["Found", "two", "jobs"]);
      expect(screen.getByText("two").closest("strong")).not.toBeNull();
    });

    it("doesn't animate words that were already shown when more arrive", () => {
      const { container, rerender } = render(
        <MessageParts message={assistant([{ type: "text", text: "Found two" }])} streaming {...props} />,
      );
      const first = container.querySelector(".agent-word");

      rerender(
        <MessageParts message={assistant([{ type: "text", text: "Found two jobs for you" }])} streaming {...props} />,
      );

      // Same DOM node: it isn't remounted, so its animation doesn't replay.
      expect(container.querySelector(".agent-word")).toBe(first);
      expect(container.querySelectorAll(".agent-word")).toHaveLength(5);
    });

    it("renders finished replies without animation", () => {
      const { container } = render(
        <MessageParts message={assistant([{ type: "text", text: "Found two jobs" }])} {...props} />,
      );

      expect(container.querySelector(".agent-word")).toBeNull();
      expect(screen.getByText("Found two jobs")).toBeInTheDocument();
    });
  });

  it("renders user text as plain text", () => {
    renderParts({ id: "u1", role: "user", parts: [{ type: "text", text: "**not bold**" }] });

    expect(screen.getByText("**not bold**")).toBeInTheDocument();
  });

  it("renders job results as cards linking to the job page", () => {
    renderParts(
      assistant([
        {
          type: "tool-searchJobs",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: {
            jobs: [
              {
                id: "j1",
                title: "Frontend Engineer",
                company: "Acme",
                locations: ["Remote"],
                salary: "$120k",
                experience: "2-5 years",
                url: "/jobs/j1",
              },
            ],
            totalCount: 1,
          },
        },
      ]),
    );

    const link = screen.getByRole("link", { name: /Frontend Engineer/ });
    expect(link).toHaveAttribute("href", "/jobs/j1");
    expect(link).toHaveTextContent("Acme");
    expect(link).toHaveTextContent("Remote");
    expect(link).toHaveTextContent("$120k");
    expect(link).toHaveTextContent("Experience: 2-5 years");
  });

  it("leaves experience out of a job row that has none", () => {
    renderParts(
      assistant([
        {
          type: "tool-searchJobs",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { jobs: [{ id: "j1", title: "Data Engineer", company: "Acme", experience: null, url: "/jobs/j1" }] },
        },
      ]),
    );

    expect(screen.getByRole("link", { name: /Data Engineer/ })).not.toHaveTextContent("Experience");
  });

  describe("long job lists", () => {
    const jobs = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: `j${i + 1}`,
        title: `Job ${i + 1}`,
        company: "Acme",
        url: `/jobs/j${i + 1}`,
      }));
    const renderJobs = (count: number) =>
      renderParts(
        assistant([
          {
            type: "tool-searchJobs",
            toolCallId: "c1",
            state: "output-available",
            input: {},
            output: { jobs: jobs(count), totalCount: count },
          },
        ]),
      );

    it("shows the first 10 and reveals the rest on demand", async () => {
      renderJobs(14);

      expect(screen.getAllByRole("link")).toHaveLength(10);
      expect(screen.queryByRole("link", { name: /Job 11/ })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Show 4 more jobs" }));
      expect(screen.getAllByRole("link")).toHaveLength(14);

      await userEvent.click(screen.getByRole("button", { name: "Show fewer jobs" }));
      expect(screen.getAllByRole("link")).toHaveLength(10);
    });

    it("has no toggle for 10 jobs or fewer", () => {
      renderJobs(10);

      expect(screen.getAllByRole("link")).toHaveLength(10);
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });
  });

  it("shows a running state while a tool executes", () => {
    renderParts(
      assistant([{ type: "tool-searchJobs", toolCallId: "c1", state: "input-available", input: {} }]),
    );

    expect(screen.getByText("Searching jobs…")).toBeInTheDocument();
  });

  it("asks for approval and reports the decision", async () => {
    const { onApprove } = renderParts(
      assistant([
        {
          type: "tool-submitApplication",
          toolCallId: "c1",
          state: "approval-requested",
          input: { resumeId: "r1", jobId: "j1" },
          approval: { id: "ap1" },
        },
      ]),
    );

    expect(screen.getByText(/Send this application/)).toBeInTheDocument();
    expect(screen.getByText(/1 AI credit/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onApprove).toHaveBeenCalledWith({ id: "ap1", approved: true });

    await userEvent.click(screen.getByRole("button", { name: "Deny" }));
    expect(onApprove).toHaveBeenCalledWith({ id: "ap1", approved: false });
  });

  it("shows an older reply's unanswered approval as skipped, with no buttons", () => {
    renderParts(
      assistant([
        {
          type: "tool-submitApplication",
          toolCallId: "c1",
          state: "approval-requested",
          input: { resumeId: "r1", jobId: "j1" },
          approval: { id: "ap1" },
        },
      ]),
      { latest: false },
    );

    expect(screen.getByText(/^Skipped:/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deny" })).not.toBeInTheDocument();
  });

  it("shows an approval the user moved past as skipped, not declined", () => {
    renderParts(
      assistant([
        {
          type: "tool-submitApplication",
          toolCallId: "c1",
          state: "output-denied",
          input: { resumeId: "r1", jobId: "j1" },
          approval: { id: "ap1", approved: false, reason: SKIPPED_APPROVAL_REASON },
        },
      ]),
    );

    expect(screen.getByText(/^Skipped:/)).toBeInTheDocument();
    expect(screen.getByText(/Not approved, so nothing changed/)).toBeInTheDocument();
    expect(screen.queryByText(/^Declined:/)).not.toBeInTheDocument();
  });

  it("describes preference changes awaiting approval", () => {
    renderParts(
      assistant([
        {
          type: "tool-updateMyPreferences",
          toolCallId: "c1",
          state: "approval-requested",
          input: { desiredRoles: ["Backend Engineer"], minSalary: 100000 },
          approval: { id: "ap2" },
        },
      ]),
    );

    expect(screen.getByText(/Update your job preferences/)).toBeInTheDocument();
    expect(screen.getByText(/Backend Engineer/)).toBeInTheDocument();
  });

  it("asks to approve onboarding with readable field names", () => {
    renderParts(
      assistant([
        {
          type: "tool-completeOnboarding",
          toolCallId: "c1",
          state: "approval-requested",
          input: {
            fullName: "Ada Lovelace",
            preferredLocations: ["Bangalore", "Remote"],
            companySizePreference: "Any",
            visaSponsorshipRequired: false,
            resumeId: "22222222-2222-4222-8222-222222222222",
          },
          approval: { id: "ap3" },
        },
      ]),
    );

    expect(screen.getByText("Set up your profile with these details?")).toBeInTheDocument();
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("Locations")).toBeInTheDocument();
    expect(screen.getByText("Bangalore, Remote")).toBeInTheDocument();
    expect(screen.getByText("Needs visa sponsorship")).toBeInTheDocument();
    expect(screen.getByText("No")).toBeInTheDocument();
    // The resume id means nothing to the user.
    expect(screen.queryByText(/2222-4222/)).not.toBeInTheDocument();
  });

  describe("saved values on the onboarding approval card", () => {
    const approval = assistant([
      {
        type: "tool-completeOnboarding",
        toolCallId: "c1",
        state: "approval-requested",
        input: { fullName: "Ada Lovelace" },
        approval: { id: "ap3", requestReason: "Check these skills: Excel." },
      },
    ]);

    it("lists what finishing also saves from the draft, and the reason", async () => {
      previewOnboarding.mockResolvedValue({ ok: true, saved: { careerGoalsShortTerm: "Lead a team" } });
      renderParts(approval);

      expect(await screen.findByText("Lead a team")).toBeInTheDocument();
      expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
      expect(screen.getByText("Check these skills: Excel.")).toBeInTheDocument();
      expect(previewOnboarding).toHaveBeenCalledWith({ fullName: "Ada Lovelace" });
    });

    it("says so when the saved values can't be loaded", async () => {
      previewOnboarding.mockResolvedValue({ ok: false });
      renderParts(approval);

      expect(await screen.findByText(/Couldn't load your saved answers/)).toBeInTheDocument();
      expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    });
  });

  it("confirms onboarding is done and links the resume it used", () => {
    renderParts(
      assistant([
        {
          type: "tool-completeOnboarding",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: {
            onboarded: true,
            resume: { id: "r1", name: "CV 2026" },
            preferredLocations: ["Bengaluru"],
          },
        },
      ]),
    );

    expect(screen.getByText(/Profile set up with/)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "CV 2026" });
    expect(link).toHaveAttribute("href", "/resume/r1");
    expect(link).toHaveAttribute("target", "_blank");
  });

  describe("resume on the onboarding approval card", () => {
    const RESUMES = [
      { id: "r-old", name: "Old CV", is_primary: false },
      { id: "r-primary", name: "Primary CV", is_primary: true },
    ];

    const stubResumes = (response: Promise<Response>) =>
      vi.stubGlobal("fetch", vi.fn(() => response));

    const approvalWith = (input: Record<string, unknown>) =>
      renderParts(
        assistant([
          {
            type: "tool-completeOnboarding",
            toolCallId: "c1",
            state: "approval-requested",
            input: { fullName: "Ada Lovelace", ...input },
            approval: { id: "ap3" },
          },
        ]),
      );

    afterEach(() => vi.unstubAllGlobals());

    it("shows the chosen resume, linked so it can be checked", async () => {
      stubResumes(Promise.resolve(new Response(JSON.stringify({ data: RESUMES }))));

      approvalWith({ resumeId: "r-old" });

      const link = await screen.findByRole("link", { name: "Old CV" });
      expect(link).toHaveAttribute("href", "/resume/r-old");
      expect(link).toHaveAttribute("target", "_blank");
      expect(screen.getByText("Resume")).toBeInTheDocument();
      expect(fetch).toHaveBeenCalledWith("/api/resumes");
    });

    it("shows the primary resume when none was chosen, as the tool will use it", async () => {
      stubResumes(Promise.resolve(new Response(JSON.stringify({ data: RESUMES }))));

      approvalWith({});

      expect(await screen.findByRole("link", { name: "Primary CV" })).toHaveAttribute(
        "href",
        "/resume/r-primary",
      );
    });

    it("says when there's no resume yet", async () => {
      stubResumes(Promise.resolve(new Response(JSON.stringify({ data: [] }))));

      approvalWith({});

      expect(
        await screen.findByText("None yet. The assistant will ask you to upload one."),
      ).toBeInTheDocument();
    });

    it("degrades gracefully when the resumes can't be loaded", async () => {
      stubResumes(Promise.resolve(new Response("{}", { status: 500 })));

      approvalWith({ resumeId: "r-old" });

      expect(await screen.findByText("Couldn't load the resume.")).toBeInTheDocument();
    });
  });

  it("renders the upload widget for requestResumeUpload", async () => {
    renderParts(
      assistant([
        {
          type: "tool-requestResumeUpload",
          toolCallId: "c-up",
          state: "input-available",
          input: { reason: "so I can review it" },
        },
      ]),
    );

    // The card loads on demand, which can take over a second in a busy run.
    expect(await screen.findByText("so I can review it", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByLabelText("Resume file")).toBeInTheDocument();
  });

  it("links to the recharge page for insufficient credits", () => {
    renderParts(
      assistant([
        {
          type: "tool-naturalLanguageJobSearch",
          toolCallId: "c1",
          state: "output-available",
          input: { query: "x" },
          output: { error: "INSUFFICIENT_CREDITS", message: "Not enough AI credits for this action.", rechargeUrl: "/dashboard/buy-credits" },
        },
      ]),
    );

    expect(screen.getByRole("link", { name: /Buy credits/ })).toHaveAttribute(
      "href",
      "/dashboard/buy-credits",
    );
  });

  it("shows tool errors", () => {
    renderParts(
      assistant([
        { type: "tool-saveJob", toolCallId: "c1", state: "output-available", input: {}, output: { error: "Job not found." } },
        { type: "tool-saveJob", toolCallId: "c2", state: "output-error", input: {}, errorText: "Invalid input" },
      ]),
    );

    expect(screen.getByText("Job not found.")).toBeInTheDocument();
    expect(screen.getByText("Couldn't save the job.")).toBeInTheDocument();
  });

  // Session 46a82ac2: instructions written for the model were printed in the chat.
  it("never shows a coded error's instructions to the model", () => {
    const failed = (id: string, error: string) => ({
      type: "tool-findRelevantJobs" as const,
      toolCallId: id,
      state: "output-available" as const,
      input: {},
      output: { error, message: `Tell the model about ${error}.` },
    });
    renderParts(assistant([failed("c1", "KEYWORDS_REQUIRED"), failed("c2", "MATCHES_NOT_RUN"), failed("c3", "SOME_NEW_CODE")]));

    expect(screen.queryByText(/Tell the model/)).not.toBeInTheDocument();
    expect(screen.queryByText(/KEYWORDS_REQUIRED|SOME_NEW_CODE/)).not.toBeInTheDocument();
    expect(screen.getByText("Your matches haven't been generated yet.")).toBeInTheDocument();
    expect(screen.getAllByText(/^Couldn't /)).toHaveLength(1);
  });

  it("keeps a message written for the user", () => {
    renderParts(
      assistant([
        {
          type: "tool-searchCandidates",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { error: "NOT_JOB_RELATED", message: "Candidates can't be searched by age." },
        },
      ]),
    );

    expect(screen.getByText("Candidates can't be searched by age.")).toBeInTheDocument();
  });

  it("shows completed and declined actions", () => {
    renderParts(
      assistant([
        { type: "tool-saveJob", toolCallId: "c1", state: "output-available", input: {}, output: { jobId: "j1", saved: true } },
        { type: "tool-updateMyPreferences", toolCallId: "c2", state: "output-denied", input: {}, approval: { id: "a", approved: false } },
      ]),
    );

    expect(screen.getByText("Saved the job")).toBeInTheDocument();
    expect(screen.getByText("Declined: update your job preferences")).toBeInTheDocument();
  });

  it("shows an action the app skipped, with its reason and no approval buttons (SEC-013)", () => {
    renderParts(
      assistant([
        {
          type: "tool-naturalLanguageJobSearch",
          toolCallId: "c1",
          state: "output-denied",
          input: { query: "react" },
          approval: { id: "a", isAutomatic: true, approved: false, reason: "Only 2 credit-spending actions can run per message." },
        },
      ]),
    );

    expect(screen.getByText("Skipped: search jobs")).toBeInTheDocument();
    expect(screen.getByText("Only 2 credit-spending actions can run per message.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("explains why a memory change needs approval (SEC-012)", () => {
    renderParts(
      assistant([
        {
          type: "tool-saveMemory",
          toolCallId: "c1",
          state: "approval-requested",
          input: { category: "preference", content: "Prefers Acme" },
          approval: { id: "a", requestReason: "The assistant read a job posting or report in this reply, so memory changes need your OK." },
        },
      ]),
    );

    expect(screen.getByText("Allow the assistant to save a memory?")).toBeInTheDocument();
    expect(screen.getByText(/memory changes need your OK/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
  });

  it("still labels a review started in an old chat, with no link to the page that's gone", () => {
    renderParts(
      assistant([
        {
          type: "tool-startResumeReview",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { reviewId: "rev1", status: "processing", url: "/resume-review/rev1" },
        },
      ]),
    );

    expect(screen.getByText("Started the resume review")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("links to an uploaded resume", () => {
    renderParts(
      assistant([
        {
          type: "tool-requestResumeUpload",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { resumeId: "r9" },
        },
      ]),
    );

    expect(screen.getByRole("link", { name: /Open the resume/ })).toHaveAttribute(
      "href",
      "/resume/r9",
    );
  });

  it("shows a cancelled resume upload", () => {
    renderParts(
      assistant([
        {
          type: "tool-requestResumeUpload",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { cancelled: true },
        },
      ]),
    );

    expect(screen.getByText("Resume upload cancelled")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("links to a newly created interview", () => {
    renderParts(
      assistant([
        {
          type: "tool-createInterview",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { interviewId: "i1", url: "/interview/i1", message: "ready" },
        },
      ]),
    );

    expect(screen.getByRole("link", { name: /Start the interview/ })).toHaveAttribute(
      "href",
      "/interview/i1",
    );
  });

  it("links to a completed interview analysis", () => {
    renderParts(
      assistant([
        {
          type: "tool-getInterviewAnalysis",
          toolCallId: "c1",
          state: "output-available",
          input: {},
          output: { status: "completed", url: "/interview/i1/analysis/s1" },
        },
      ]),
    );

    expect(screen.getByRole("link", { name: /Open the full analysis/ })).toHaveAttribute(
      "href",
      "/interview/i1/analysis/s1",
    );
  });

  it("falls back to a generic label for unknown tools", () => {
    renderParts(
      assistant([{ type: "tool-mysteryTool", toolCallId: "c1", state: "output-available", input: {}, output: { ok: true } }]),
    );

    expect(screen.getByText("Done: mysteryTool")).toBeInTheDocument();
  });

  it("ignores step markers", () => {
    const { container } = render(
      <MessageParts message={assistant([{ type: "step-start" }])} onApprove={vi.fn()} onToolOutput={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
