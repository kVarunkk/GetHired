import { generateText, isStepCount, type ModelMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { onboardingRow, onboardingWrites, queueOnboardingRead, queueOnboardingWrite, RESUME } from "@/test/utils/onboarding";
import { toolContext } from "@/test/utils/tools";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { applicantToolApproval } from "./applicant-approval";
import { createOnboardingTools } from "./tools/onboarding";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/helpers/user/onboarding-events", () => ({ captureOnboardingEvent: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const saves = (input: object) => ({
  content: [{ type: "tool-call" as const, toolCallId: "save-1", toolName: "saveOnboardingProgress", input: JSON.stringify(input) }],
  finishReason: { unified: "tool-calls" as const, raw: undefined },
  usage,
  warnings: [],
});
const says = {
  content: [{ type: "text" as const, text: "Done." }],
  finishReason: { unified: "stop" as const, raw: undefined },
  usage,
  warnings: [],
};

let supabase: SupabaseMock;
beforeEach(() => {
  supabase = createSupabaseMock();
  vi.mocked(createServiceRoleClient).mockReturnValue(supabase.client);
});

const queueSuggested = () =>
  queueOnboardingRead(supabase, {
    row: onboardingRow({ draft: { full_name: "Ada" }, suggested: ["full_name"] }),
    resumes: [RESUME],
  });

const run = (model: MockLanguageModelV4, messages: ModelMessage[]) =>
  generateText({
    model,
    messages,
    tools: createOnboardingTools(toolContext(supabase.client)),
    toolApproval: applicantToolApproval,
    stopWhen: isStepCount(3),
  });

const asked: ModelMessage[] = [{ role: "user", content: "Set up my profile" }];

describe("applicantToolApproval: resume suggestions", () => {
  it("asks before saving a suggestion, and saves it once approved", async () => {
    queueSuggested();
    const first = await run(new MockLanguageModelV4({ doGenerate: [saves({ fullName: "Ada" })] }), asked);
    const request = first.content.find((part) => part.type === "tool-approval-request");

    expect(request).toBeDefined();
    expect(onboardingWrites(supabase)).toHaveLength(0);

    // The SDK asks again on replay, then the tool reads and writes.
    queueSuggested();
    queueSuggested();
    queueOnboardingWrite(supabase);
    await run(new MockLanguageModelV4({ doGenerate: [says] }), [
      ...asked,
      ...first.response.messages,
      { role: "tool", content: [{ type: "tool-approval-response", approvalId: request!.approvalId, approved: true }] },
    ]);

    expect(onboardingWrites(supabase)[0]).toMatchObject({ draft: { full_name: "Ada" }, suggested: [] });
  });

  it("saves the user's own answer without asking", async () => {
    queueSuggested();
    queueSuggested();
    queueOnboardingWrite(supabase);

    const result = await run(new MockLanguageModelV4({ doGenerate: [saves({ fullName: "Grace" }), says] }), asked);

    expect(result.content.some((part) => part.type === "tool-approval-request")).toBe(false);
    expect(onboardingWrites(supabase)[0]).toMatchObject({ draft: { full_name: "Grace" } });
  });
});

describe("applicantToolApproval: skills the user didn't give", () => {
  const profile = {
    fullName: "Ada",
    desiredRoles: ["Analyst"],
    jobTypes: ["Fulltime"],
    salaryCurrency: "INR",
    minSalary: 1000000,
    preferredLocations: ["Bengaluru"],
    experienceYears: 0,
    topSkills: ["SQL", "Excel"],
  };
  const call = (toolName: string, input: object) => ({
    ...saves(input),
    content: [{ type: "tool-call" as const, toolCallId: "call-1", toolName, input: JSON.stringify(input) }],
  });
  const ask = (toolName: string, input: object, said: string, cardAnswers = "") =>
    generateText({
      model: new MockLanguageModelV4({ doGenerate: [call(toolName, input), says] }),
      messages: asked,
      tools: createOnboardingTools({ ...toolContext(supabase.client), userText: said, cardAnswers }),
      toolApproval: applicantToolApproval,
      stopWhen: isStepCount(1),
    });
  const request = (result: Awaited<ReturnType<typeof ask>>) =>
    JSON.stringify(result.content.filter((part) => part.type === "tool-approval-request"));

  it("names them on the final card", async () => {
    const result = await ask("completeOnboarding", profile, "Analyst roles. I know SQL.");

    expect(request(result)).toContain("You didn't type or pick these skills, so check them: Excel.");
  });

  it("names none the user typed or picked", async () => {
    const result = await ask("completeOnboarding", profile, "I know SQL.", "Excel");

    expect(request(result)).toContain("completeOnboarding");
    expect(request(result)).not.toContain("check them");
  });

  it("asks again for a suggestion the user hasn't picked or typed", async () => {
    queueOnboardingRead(supabase, { row: onboardingRow({ draft: { top_skills: ["Excel"] }, suggested: ["top_skills"] }), resumes: [RESUME] });
    const result = await ask("saveOnboardingProgress", { topSkills: ["Excel"] }, "Analyst roles");

    expect(request(result)).toContain("haven't confirmed");
  });

  it("doesn't ask again for a suggestion the user picked on a question card", async () => {
    queueOnboardingRead(supabase, { row: onboardingRow({ draft: { top_skills: ["Excel"] }, suggested: ["top_skills"] }), resumes: [RESUME] });
    queueOnboardingRead(supabase, { row: onboardingRow({ draft: { top_skills: ["Excel"] }, suggested: ["top_skills"] }), resumes: [RESUME] });
    queueOnboardingWrite(supabase);
    const result = await ask("saveOnboardingProgress", { topSkills: ["Excel"] }, "Analyst roles", "Excel");

    expect(request(result)).toBe("[]");
  });

  it("saves them to the draft without a card", async () => {
    // The suggestion check and the write each read.
    queueOnboardingRead(supabase, { row: onboardingRow({ draft: {}, suggested: [] }), resumes: [RESUME] });
    queueOnboardingRead(supabase, { row: onboardingRow({ draft: {}, suggested: [] }), resumes: [RESUME] });
    queueOnboardingWrite(supabase);
    const result = await ask("saveOnboardingProgress", { topSkills: ["Excel"] }, "Analyst roles");

    expect(request(result)).toBe("[]");
    expect(onboardingWrites(supabase)[0]).toMatchObject({ draft: { top_skills: ["Excel"] } });
  });
});
