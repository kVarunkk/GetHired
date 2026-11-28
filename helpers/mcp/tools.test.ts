/**
 * The MCP tool catalog (MCP TASK-040, spec §4.4): every tool is there, its
 * flags come from the agent's approval policy, and its annotations agree with
 * them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAgentTools, type AgentTools } from "@/helpers/agent/tools";
import { APPLICANT_APPROVAL_POLICY } from "@/helpers/agent/approval";
import { createSupabaseMock, type SupabaseMock } from "@/test/utils/supabase-mock";
import { toolContext } from "@/test/utils/tools";
import { listMyApplications } from "@/helpers/tracker/list-my-applications";
import { getResumeDetails } from "@/helpers/resumes/get-resume-details";
import { listResumeReviews } from "@/helpers/resume-review/list-resume-reviews";
import { asSchema } from "ai";
import { applyProfileUpdates, loadProfileUpdateOffer } from "@/helpers/user/profile-update-offers";
import {
  MCP_EXCLUDED_AGENT_TOOLS,
  MCP_TOOLS,
  bindMcpTool,
  mcpToolFlags,
  type McpToolDef,
} from "./tools";
import type { AgentToolContext } from "@/helpers/agent/tools/shared";
import { toMcpSchema } from "./schema";

vi.mock("@/helpers/jobs/search-jobs", () => ({ searchJobs: vi.fn() }));
vi.mock("@/helpers/user/profile-update-offers", () => ({
  loadProfileUpdateOffer: vi.fn(),
  applyProfileUpdates: vi.fn(),
  prepareProfileUpdateOffer: vi.fn(),
}));
vi.mock("@/helpers/tracker/list-my-applications", () => ({ listMyApplications: vi.fn() }));
vi.mock("@/helpers/resumes/get-resume-details", () => ({ getResumeDetails: vi.fn() }));
vi.mock("@/helpers/resume-review/list-resume-reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/resume-review/list-resume-reviews")>()),
  listResumeReviews: vi.fn(),
}));
vi.mock("@/helpers/posthog/EventCaptureServerException", () => ({
  eventCaptureServerException: vi.fn(),
}));

const LEGACY_NAMES = [
  "search_jobs",
  "get_saved_jobs",
  "get_applied_jobs",
  "get_relevant_jobs",
  "get_similar_jobs",
  "get_job_details",
  "favorite_job",
  "get_my_profile",
  "get_resumes",
  "get_resume_details",
  "get_resume_reviews",
  "get_resume_review_details",
];

const NEW_NAMES = [
  "natural_language_job_search",
  "create_job_alert",
  "list_job_alerts",
  "update_job_alert",
  "list_applications",
  "get_tracked_application",
  "track_application",
  "update_tracked_application",
  "remove_tracked_application",
  "get_application_form",
  "submit_application",
  "set_primary_resume",
  "pick_resume_for_job",
  "improve_resume",
  "update_my_preferences",
  "get_onboarding_status",
  "save_onboarding_progress",
  "complete_onboarding",
  "get_profile_update_offer",
  "apply_profile_updates",
  "list_interviews",
  "get_interview_analysis",
  "create_interview",
  "list_screening_interviews",
  "create_resume",
  "update_resume",
  "duplicate_resume",
  "delete_resume",
  "apply_review_suggestions",
  "export_resume",
];

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const RESUME_ID = "22222222-2222-4222-8222-222222222222";

let supabase: SupabaseMock;
let ctx: AgentToolContext;
let tools: AgentTools;

beforeEach(() => {
  supabase = createSupabaseMock();
  ctx = toolContext(supabase.client, { sessionId: null, surface: "mcp" });
  tools = createAgentTools(ctx);
});

const def = (name: string) => MCP_TOOLS.find((tool) => tool.name === name)!;
const bind = (name: string) => bindMcpTool(def(name), ctx, tools, APPLICANT_APPROVAL_POLICY);
const properties = async (name: string) =>
  Object.keys(
    ((await asSchema(bind(name).inputSchema).jsonSchema) as { properties?: object }).properties ?? {},
  );

describe("MCP_TOOLS", () => {
  it("has exactly the spec's tools, each once", () => {
    const names = MCP_TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual([...LEGACY_NAMES, ...NEW_NAMES].sort());
  });

  it("uses snake_case names and gives every tool a title and a description", () => {
    for (const tool of MCP_TOOLS) {
      expect(tool.name).toMatch(/^[a-z]+(_[a-z]+)*$/);
      expect(tool.title.length).toBeGreaterThan(0);
      expect(bind(tool.name).description.length).toBeGreaterThan(20);
    }
  });

  it("covers every applicant agent tool or excludes it with a reason (TASK-072)", () => {
    const covered = new Set(MCP_TOOLS.flatMap((tool) => tool.agentTools));
    for (const name of Object.keys(tools)) {
      const reason = MCP_EXCLUDED_AGENT_TOOLS[name as keyof AgentTools];
      expect(covered.has(name as keyof AgentTools) !== Boolean(reason), name).toBe(true);
    }
    expect(Object.keys(MCP_EXCLUDED_AGENT_TOOLS).sort()).toEqual([
      "askUser",
      "deleteMemory",
      "getResumeContent",
      "requestResumeUpload",
      "reviewProfileUpdates",
      "reviewResumeChanges",
      "saveMemory",
    ]);
  });

  it("covers every alwaysAsk and credit tool of the agent, or excludes it", () => {
    const covered = new Set<string>(MCP_TOOLS.flatMap((tool) => tool.agentTools));
    for (const name of [...APPLICANT_APPROVAL_POLICY.alwaysAsk, ...APPLICANT_APPROVAL_POLICY.creditTools]) {
      expect(covered.has(name) || name in MCP_EXCLUDED_AGENT_TOOLS, name).toBe(true);
    }
  });

  it("takes the credit and confirm flags from the agent's approval policy", () => {
    const flagged = (flag: "credit" | "confirm") =>
      MCP_TOOLS.filter((tool) => mcpToolFlags(tool, APPLICANT_APPROVAL_POLICY)[flag])
        .map((tool) => tool.name)
        .sort();

    expect(flagged("confirm")).toEqual(
      [
        "apply_profile_updates",
        "apply_review_suggestions",
        "complete_onboarding",
        "create_job_alert",
        "create_resume",
        "delete_resume",
        "remove_tracked_application",
        "submit_application",
        "update_job_alert",
        "update_my_preferences",
        "update_resume",
      ].sort(),
    );
    expect(flagged("credit")).toEqual(
      ["improve_resume", "natural_language_job_search", "pick_resume_for_job", "submit_application"].sort(),
    );
  });

  it("gives every confirm tool, and only those, a preview and a confirmation_token input", () => {
    for (const tool of MCP_TOOLS) {
      const { confirm } = mcpToolFlags(tool, APPLICANT_APPROVAL_POLICY);
      expect(Boolean(tool.preview), tool.name).toBe(confirm);
      const json = toMcpSchema(bind(tool.name).inputSchema, { confirmationToken: confirm })[
        "~standard"
      ].jsonSchema.input({ target: "draft-2020-12" }) as { properties?: Record<string, unknown> };
      expect(Boolean(json.properties?.confirmation_token), tool.name).toBe(confirm);
    }
  });

  it("says in the description which tools cost credits or ask the user", () => {
    for (const tool of MCP_TOOLS) {
      const { credit, confirm } = mcpToolFlags(tool, APPLICANT_APPROVAL_POLICY);
      const { description } = bind(tool.name);
      if (credit) expect(description, tool.name).toMatch(/credit/i);
      if (confirm) expect(description, tool.name).toMatch(/asks the user to confirm/);
    }
  });

  it("never names an agent tool in a description, since MCP clients only know the snake_case names", () => {
    const agentNames = Object.keys(tools);
    for (const tool of MCP_TOOLS) {
      const { description } = bind(tool.name);
      for (const name of agentNames) {
        expect(description, `${tool.name} mentions ${name}`).not.toMatch(new RegExp(`\\b${name}\\b`));
      }
    }
  });

  describe("MCP docs (tool-docs.ts)", () => {
    const all = () => MCP_TOOLS.map((tool) => [tool.name, tool] as [string, McpToolDef]);
    const inputJson = (tool: McpToolDef) => {
      const { confirm } = mcpToolFlags(tool, APPLICANT_APPROVAL_POLICY);
      return toMcpSchema(bind(tool.name).inputSchema, {
        confirmationToken: confirm,
        descriptions: tool.inputDescriptions,
      })["~standard"].jsonSchema.input({ target: "draft-2020-12" }) as Record<string, unknown>;
    };

    /** Every input that's a value the caller supplies, by path. */
    const leaves = (node: Record<string, unknown>, path: string[] = []): [string, Record<string, unknown>][] => {
      const branches = (node.anyOf as Record<string, unknown>[] | undefined) ?? [node];
      return branches.flatMap((branch) => {
        const properties = branch.properties as Record<string, Record<string, unknown>> | undefined;
        const items = branch.items as Record<string, unknown> | undefined;
        const own: [string, Record<string, unknown>][] = path.length ? [[path.join("."), branch]] : [];
        if (properties) {
          return [...own, ...Object.entries(properties).flatMap(([key, child]) => leaves(child, [...path, key]))];
        }
        if (items && (items.properties || items.anyOf)) return [...own, ...leaves(items, [...path, "*"])];
        return own;
      });
    };

    it.each(all())("%s describes every input and declares an output schema", (_name, tool) => {
      for (const [path, node] of leaves(inputJson(tool))) {
        // An op is its own description; an array's item objects are described by the array.
        if (path.endsWith(".op") || (path.endsWith("*") && (node.properties || node.anyOf))) continue;
        expect(typeof node.description, `${tool.name} ${path}`).toBe("string");
      }
      expect(tool.outputSchema, tool.name).toBeDefined();
    });

    it("never names an agent tool in an input description", () => {
      const agentNames = Object.keys(tools);
      for (const tool of MCP_TOOLS) {
        const json = JSON.stringify(inputJson(tool));
        for (const name of agentNames) {
          expect(json, `${tool.name} mentions ${name}`).not.toMatch(new RegExp(`\b${name}\b`));
        }
      }
    });

    it("leaves the agent's own schemas alone", async () => {
      const agentJson = JSON.stringify(await asSchema(tools.searchJobs.inputSchema as never).jsonSchema);
      inputJson(def("search_jobs"));
      expect(JSON.stringify(await asSchema(tools.searchJobs.inputSchema as never).jsonSchema)).toBe(agentJson);
      expect(agentJson).toContain("nextCursor from a previous searchJobs call.");
    });
  });

  describe("annotations", () => {
    const all = () => MCP_TOOLS.map((tool) => [tool.name, tool] as [string, McpToolDef]);

    it.each(all())("%s declares all four hints as booleans", (_name, tool) => {
      const { readOnlyHint, destructiveHint, idempotentHint, openWorldHint } = tool.annotations;
      for (const hint of [readOnlyHint, destructiveHint, idempotentHint, openWorldHint]) {
        expect(typeof hint).toBe("boolean");
      }
      if (readOnlyHint) expect(destructiveHint).toBe(false);
    });

    it("marks a read idempotent unless it can spend credits", () => {
      for (const tool of MCP_TOOLS.filter((t) => t.annotations.readOnlyHint)) {
        const { credit } = mcpToolFlags(tool, APPLICANT_APPROVAL_POLICY);
        const mayCharge = credit || tool.name === "get_similar_jobs";
        expect(tool.annotations.idempotentHint, tool.name).toBe(!mayCharge);
      }
    });

    it("never marks a confirm tool read-only", () => {
      for (const tool of MCP_TOOLS.filter((t) => mcpToolFlags(t, APPLICANT_APPROVAL_POLICY).confirm)) {
        expect(tool.annotations.readOnlyHint, tool.name).toBe(false);
      }
    });

    it("marks only the read-only searches among credit tools read-only", () => {
      const readOnlyCredit = MCP_TOOLS.filter(
        (t) => mcpToolFlags(t, APPLICANT_APPROVAL_POLICY).credit && t.annotations.readOnlyHint,
      ).map((t) => t.name);
      expect(readOnlyCredit.sort()).toEqual(["natural_language_job_search", "pick_resume_for_job"]);
    });

    it("matches the spec's hints for the writes", () => {
      const hints = (name: string) => def(name).annotations;
      expect(hints("submit_application")).toMatchObject({ destructiveHint: true, openWorldHint: true });
      expect(hints("favorite_job")).toMatchObject({ destructiveHint: false, idempotentHint: true });
      expect(hints("update_my_preferences")).toMatchObject({ destructiveHint: true, idempotentHint: true });
      expect(hints("complete_onboarding")).toMatchObject({ destructiveHint: true });
      expect(hints("natural_language_job_search")).toMatchObject({ readOnlyHint: true, openWorldHint: true });
    });
  });

  describe("one implementation (TASK-044)", () => {
    const direct = MCP_TOOLS.filter((tool) => !tool.custom).map(
      (tool) => [tool.name, tool.agentTools[0]] as const,
    );

    it("runs every interview tool and every legacy tool without a custom body through its agent tool", () => {
      const names = direct.map(([name]) => name);
      for (const name of [...LEGACY_NAMES.filter((n) => !def(n).custom), ...NEW_NAMES.filter((n) => n.includes("interview"))]) {
        expect(names, name).toContain(name);
      }
    });

    it.each(direct)("%s returns exactly what %s returns for the same input", async (name, agentName) => {
      const output = { from: agentName };
      const execute = vi.fn().mockResolvedValue(output);
      (tools[agentName] as { execute: unknown }).execute = execute;
      const input = { probe: name };

      expect(await bind(name).run(input)).toBe(output);
      expect(execute).toHaveBeenCalledWith(input, expect.objectContaining({ messages: [] }));
    });
  });

  describe("adapted tools", () => {
    it("runs an agent tool as is, with its own schema", async () => {
      const bound = bind("get_job_details");
      expect(bound.inputSchema).toBe(tools.getJobDetails.inputSchema);
      expect(await properties("search_jobs")).toContain("keywords");
    });

    it("get_applied_jobs lists the applications and exposes only a limit", async () => {
      vi.mocked(listMyApplications).mockResolvedValue([]);

      expect(await properties("get_applied_jobs")).toEqual(["limit"]);
      const result = await bind("get_applied_jobs").run({ limit: 5 });

      expect(listMyApplications).toHaveBeenCalled();
      expect(result).toEqual({ totalCount: 0, applications: [] });
    });

    it("favorite_job saves or removes by action", async () => {
      expect((await properties("favorite_job")).sort()).toEqual(["action", "jobId"]);

      supabase.queue("user_favorites", { data: null, error: null });
      supabase.queue("user_favorites", { data: null, error: null });
      expect(await bind("favorite_job").run({ jobId: JOB_ID, action: "save" })).toEqual({
        jobId: JOB_ID,
        saved: true,
      });

      supabase.queue("user_favorites", { data: null, error: null });
      expect(await bind("favorite_job").run({ jobId: JOB_ID, action: "unsave" })).toEqual({
        jobId: JOB_ID,
        saved: false,
      });
    });

    it("get_resume_details reads the user's resume through the shared helper", async () => {
      vi.mocked(getResumeDetails).mockResolvedValueOnce({ id: RESUME_ID, name: "CV" } as never);
      expect(await bind("get_resume_details").run({ resumeId: RESUME_ID })).toEqual({
        resume: { id: RESUME_ID, name: "CV" },
      });
      expect(getResumeDetails).toHaveBeenCalledWith(supabase.client, ctx.user, RESUME_ID, { forEditing: true });

      vi.mocked(getResumeDetails).mockResolvedValueOnce(null);
      expect(await bind("get_resume_details").run({ resumeId: RESUME_ID })).toEqual({
        error: "Resume not found.",
      });
    });

    it("get_resume_reviews lists through the shared helper", async () => {
      vi.mocked(listResumeReviews).mockResolvedValueOnce([{ id: "r1" }] as never);

      expect(await bind("get_resume_reviews").run({ limit: 3 })).toEqual({ reviews: [{ id: "r1" }] });
      expect(listResumeReviews).toHaveBeenCalledWith(supabase.client, ctx.user, { limit: 3 });
    });

    it("turns an unexpected error in an adapted tool into a generic tool error", async () => {
      vi.mocked(listResumeReviews).mockRejectedValueOnce(new Error("relation does not exist"));

      expect(await bind("get_resume_reviews").run({})).toEqual({
        error: "Something went wrong while running get_resume_reviews. Please try again.",
      });
    });
  });
});

describe("mcpToolFlags over a policy (RMT-002)", () => {
  const policy = {
    alwaysAsk: ["sendThing"],
    untrustedContentTools: ["readThing"],
    gatedWriteTools: ["saveMemory", "deleteMemory", "writeNote"],
    untrustedReason: "",
    creditTools: ["spendThing"],
  };
  const flags = (...agentTools: string[]) => mcpToolFlags({ agentTools }, policy);

  it("confirms alwaysAsk tools and gated writes, since MCP has no turns", () => {
    expect(flags("sendThing")).toEqual({ credit: false, confirm: true });
    expect(flags("writeNote")).toEqual({ credit: false, confirm: true });
  });

  it("never confirms the memory writes", () => {
    expect(flags("saveMemory").confirm).toBe(false);
    expect(flags("deleteMemory").confirm).toBe(false);
  });

  it("takes the credit flag from creditTools", () => {
    expect(flags("spendThing")).toEqual({ credit: true, confirm: false });
    expect(flags("readThing")).toEqual({ credit: false, confirm: false });
  });
});

describe("the profile update tools (OBT-075, OB-REQ-112)", () => {
  const OFFER_ID = "44444444-4444-4444-8444-444444444444";
  const OFFER = {
    offerId: OFFER_ID,
    resumeId: RESUME_ID,
    resumeName: "New CV",
    changes: [{ field: "top_skills" as const, added: ["Go"], ticked: true }],
  };

  beforeEach(() => {
    vi.mocked(loadProfileUpdateOffer).mockReset();
    vi.mocked(applyProfileUpdates).mockReset();
  });

  it("returns the pending changes, with the resume's text delimited as data", async () => {
    vi.mocked(loadProfileUpdateOffer).mockResolvedValue(OFFER);

    const result = (await bind("get_profile_update_offer").run({})) as Record<string, string>;

    expect(loadProfileUpdateOffer).toHaveBeenCalledWith(ctx.user);
    expect(result).toMatchObject({ pending: true, offerId: OFFER_ID, fields: ["top_skills"] });
    expect(result.changes).toContain("<profile_update>");
    expect(result.changes).toContain("Go");
    expect(result.resumeName).toContain("<resume_name>");
  });

  it("says when nothing is pending", async () => {
    vi.mocked(loadProfileUpdateOffer).mockResolvedValue(null);

    expect(await bind("get_profile_update_offer").run({})).toEqual({
      pending: false,
      message: expect.any(String),
    });
  });

  it("confirms the apply on its own, with no agent tool to take the flag from", () => {
    expect(def("apply_profile_updates").agentTools).toEqual([]);
    expect(mcpToolFlags(def("apply_profile_updates"), APPLICANT_APPROVAL_POLICY)).toEqual({
      credit: false,
      confirm: true,
    });
    expect(mcpToolFlags(def("get_profile_update_offer"), APPLICANT_APPROVAL_POLICY).confirm).toBe(false);
  });

  it("takes field names, never values", async () => {
    expect((await properties("apply_profile_updates")).sort()).toEqual(["fields", "offerId", "skills"]);
    const schema = bind("apply_profile_updates").inputSchema;
    expect(schema.safeParse({ offerId: OFFER_ID, fields: ["min_salary"] }).success).toBe(false);
    expect(schema.safeParse({ offerId: OFFER_ID, fields: [] }).success).toBe(false);
  });

  it.each([
    ["queued", "Refreshing"],
    ["unchanged", "don't use the phone number"],
  ] as const)("applies through the one writer (%s)", async (refresh, matches) => {
    vi.mocked(applyProfileUpdates).mockResolvedValue({ ok: true, applied: ["top_skills"], refresh });

    const result = await bind("apply_profile_updates").run({ offerId: OFFER_ID, fields: ["top_skills"], skills: ["Go"] });

    expect(applyProfileUpdates).toHaveBeenCalledWith(
      ctx.user,
      OFFER_ID,
      { fields: ["top_skills"], skills: ["Go"] },
      "mcp",
    );
    expect(result).toEqual({ applied: ["top_skills"], matches: expect.stringContaining(matches) });
  });

  it("passes the writer's refusal through", async () => {
    vi.mocked(applyProfileUpdates).mockResolvedValue({ ok: false, error: "Pick at least one change." });

    expect(await bind("apply_profile_updates").run({ offerId: OFFER_ID, fields: ["phone"] })).toEqual({
      error: "Pick at least one change.",
    });
  });
});
