import type { ToolSet } from "ai";
import type { User } from "@supabase/supabase-js";
import type { AgentProfileSummary } from "@/helpers/agent/system-prompt";
import { createChatTools } from "@/helpers/agent/tools";
import { toProfileColumns } from "@/helpers/agent/tools/onboarding";
import { createSupabaseMock } from "@/test/utils/supabase-mock";
import { registerJobStore } from "./fake-search";
import type { FixtureJob } from "./fixtures/jobs";

/**
 * Tools whose real code runs against the fakes. Every other tool keeps its
 * real description and schema (the model sees the same list as in the app)
 * but doesn't run: some call a paid model, send email or write data.
 */
export const REAL_TOOLS: readonly string[] = ["searchJobs", "findRelevantJobs"];

export const NOT_AVAILABLE = { error: "This isn't available right now." };

export type World = {
  profile: AgentProfileSummary;
  jobs: FixtureJob[];
  now: Date;
  /** The personalised matches don't exist: still being generated, or never run. */
  matches?: "processing" | "not-run";
  /** What a tool that doesn't run here answers, by name, in place of the stub. */
  toolOutputs?: Record<string, unknown>;
};

export function createWorldTools(world: World, requestText: string, userText = requestText) {
  // The setup draft behind getOnboardingStatus, so a save is checked against it.
  const setup = world.toolOutputs?.getOnboardingStatus as { saved?: Record<string, unknown> } | undefined;
  const supabase = createSupabaseMock({
    user: { id: "eval-user" },
    fallback: (call) => {
      if (call.target === "user_info") {
        return {
          data: {
            ...world.profile,
            embedding_new: "eval-embedding",
            relevant_jobs_update_status:
              world.matches === "processing" ? "progress" : world.matches === "not-run" ? "pending" : "completed",
            // The tool times a run against the real clock, not world.now.
            relevance_started_at: world.matches === "processing" ? new Date().toISOString() : null,
            updated_at: world.now.toISOString(),
          },
          error: null,
        };
      }
      if (call.target === "user_relevant_jobs") {
        return { data: null, error: null, count: world.matches ? 0 : world.jobs.length };
      }
      if (setup && call.target === "applicant_onboarding") {
        return { data: { draft: toProfileColumns(setup.saved ?? {}), suggested: [] }, error: null };
      }
      if (setup && call.target === "applicant_contacts") return { data: null, error: null };
      if (setup && call.target === "resumes") return { data: [], error: null };
      return { data: null, error: { message: `The eval doesn't fake "${call.target}".` } };
    },
  });
  registerJobStore(supabase.client, { jobs: world.jobs, now: world.now });

  const real: ToolSet = createChatTools({
    supabase: supabase.client,
    user: { id: "eval-user" } as User,
    sessionId: "eval-session",
    surface: "agent",
    requestText,
    userText,
    cardAnswers: "",
  });

  /** Calls to tools that don't run here, so the report can show them. */
  const stubbed: string[] = [];
  const tools: ToolSet = Object.fromEntries(
    Object.entries(real).map(([name, tool]) => {
      // A tool without `execute` runs in the browser; it stays that way.
      if (REAL_TOOLS.includes(name) || !tool.execute) return [name, tool];
      const stub = {
        ...tool,
        // The fake has no setup draft, so no suggestion is waiting to be confirmed.
        ...("unconfirmedIn" in tool ? { unconfirmedIn: async () => [] } : {}),
        execute: async () => {
          if (world.toolOutputs && name in world.toolOutputs) return world.toolOutputs[name];
          stubbed.push(name);
          return name === "getMyProfile" ? { profile: world.profile } : NOT_AVAILABLE;
        },
      } as ToolSet[string];
      return [name, stub];
    }),
  );

  return { tools, stubbed };
}
