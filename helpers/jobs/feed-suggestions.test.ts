import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateText } from "ai";
import { expandUserPlaces } from "@/helpers/locations/nearby";
import { embedProfileText } from "@/helpers/embeddings/profile-text";
import { jobsTheRerankKeeps, loadCandidate } from "@/helpers/jobs/rerank-jobs";
import { suggestFeedChanges } from "./feed-suggestions";

vi.mock("ai", async (importOriginal) => ({ ...(await importOriginal<typeof import("ai")>()), generateText: vi.fn() }));
vi.mock("@ai-sdk/google", () => ({ google: vi.fn(() => "gemini") }));
vi.mock("@/helpers/locations/nearby", () => ({ expandUserPlaces: vi.fn() }));
vi.mock("@/helpers/posthog/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/helpers/jobs/rerank-jobs", () => ({ jobsTheRerankKeeps: vi.fn(), loadCandidate: vi.fn() }));
vi.mock("@/helpers/embeddings/profile-text", () => ({
  PROFILE_EMBEDDING_COLUMNS: "user_id",
  profileEmbeddingText: (profile: { desired_roles: string[] }) => profile.desired_roles.join("+"),
  embedProfileText: vi.fn(),
}));

const PROFILE = {
  embedding_new: "stored",
  preferred_locations: ["Pune"],
  job_type: ["Fulltime"],
  desired_roles: ["Annotator"],
  top_skills: ["Python", "SQL", "Excel"],
  experience_years: 0,
};

const ids = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);

/** `found` answers a search by "embedding|job types"; an embedding stands for its text. */
const client = (found: Record<string, string[]>, profile: object = PROFILE, resume: object | null = { content: {} }) => {
  const read = (data: unknown) => {
    const query = {
      select: () => query,
      eq: () => query,
      in: async (_column: string, asked: string[]) => ({ data: asked.map((id) => ({ id, job_name: id.startsWith("pool") ? "Talent Pool" : id })), error: null }),
      single: async () => ({ data, error: null }),
      maybeSingle: async () => ({ data, error: null }),
    };
    return query;
  };
  return {
    from: (table: string) => read(table === "resumes" ? resume : profile),
    rpc: async (_name: string, args: { p_embedding: string; p_job_types: string[] | null }) => ({
      data: (found[`${args.p_embedding}|${args.p_job_types?.join() ?? ""}`] ?? []).map((id) => ({ id })),
      error: null,
    }),
  } as never;
};

beforeEach(() => {
  vi.mocked(jobsTheRerankKeeps).mockClear();
  vi.mocked(loadCandidate).mockResolvedValue({ id: "u1", preferences: {} } as never);
  // The AI keeps every job it reads, except those named "weak".
  vi.mocked(jobsTheRerankKeeps).mockImplementation(async (_s, _c, jobs) => jobs.map((job) => job.id).filter((id) => !id.startsWith("weak")));
  vi.mocked(expandUserPlaces).mockResolvedValue({ countryCodes: [], cityCountryCodes: ["IN"] } as never);
  vi.mocked(embedProfileText).mockImplementation(async (text) => text as unknown as number[]);
  vi.mocked(generateText).mockResolvedValue({ output: { titles: ["Data Analyst", "QA Analyst", "annotator", "Rare Title"] } } as never);
});

describe("suggestFeedChanges", () => {
  it("counts only the new jobs the AI keeps, judged as if the change were made", async () => {
    const supabase = client({
      "stored|Fulltime,Intern": [...ids("weak", 6), ...ids("ok", 2), "pool1"],
      "stored|Fulltime,Contract": ids("ok", 14),
    });
    vi.mocked(generateText).mockRejectedValue(new Error("down"));

    const suggestions = await suggestFeedChanges(supabase, "u1");

    // Internships: only two of the new jobs pass, so it is not suggested. Contract: the AI reads ten.
    expect(suggestions).toEqual([{ kind: "job_type", value: "Contract", jobIds: ids("ok", 10) }]);
    expect(vi.mocked(jobsTheRerankKeeps).mock.calls[0][1]).toMatchObject({ preferences: { job_type: ["Fulltime", "Intern"] } });
  });

  it("suggests only what the feed's search shows finds enough new jobs, best first", async () => {
    const supabase = client({
      "stored|Fulltime": ids("a", 3),
      "stored|Fulltime,Intern": [...ids("a", 3), ...ids("intern", 9)],
      "stored|Fulltime,Contract": [...ids("a", 3), ...ids("contract", 4)],
      '"Annotator"|Fulltime': ids("b", 2),
      '"Annotator+Data Analyst"|Fulltime': [...ids("a", 3), ...ids("b", 2), ...ids("data", 6)],
      '"Annotator+QA Analyst"|Fulltime': ids("qa", 8),
      // Two new: the rest are found without the title.
      '"Annotator+Rare Title"|Fulltime': [...ids("a", 3), ...ids("b", 2), ...ids("rare", 2)],
    });

    const suggestions = await suggestFeedChanges(supabase, "u1");

    expect(suggestions.map((s) => ("value" in s ? [s.kind, s.value, s.jobIds.length] : [s.kind]))).toEqual([
      ["job_type", "Intern", 9],
      ["job_type", "Contract", 4],
      ["role", "QA Analyst", 8],
      ["role", "Data Analyst", 6],
    ]);
  });

  it("offers full-time work, but no internships to experienced people, and asks for what is missing", async () => {
    vi.mocked(expandUserPlaces).mockResolvedValue({ countryCodes: [], cityCountryCodes: [] } as never);
    vi.mocked(generateText).mockRejectedValue(new Error("down"));
    const supabase = client(
      { "stored|Contract,Fulltime": ids("full", 7), "stored|Contract,Intern": ids("intern", 30) },
      { ...PROFILE, job_type: ["Contract"], experience_years: 8, top_skills: [] },
      null,
    );

    const suggestions = await suggestFeedChanges(supabase, "u1");

    expect(suggestions.map((s) => s.kind)).toEqual(["job_type", "add_places", "skills"]);
    expect(suggestions[0]).toMatchObject({ value: "Fulltime" });
  });

  it("has nothing to try for a profile with no embedding", async () => {
    expect(await suggestFeedChanges(client({}, { ...PROFILE, embedding_new: null }), "u1")).toEqual([]);
  });
});

describe("suggestFeedChanges trace", () => {
  it("reports what each change found, read and kept, and why a profile got nothing", async () => {
    const traces: unknown[] = [];
    vi.mocked(generateText).mockRejectedValue(new Error("down"));
    const supabase = client({ "stored|Fulltime": ids("a", 3), "stored|Fulltime,Intern": [...ids("a", 3), ...ids("weak", 6), "ok1"] });

    const suggestions = await suggestFeedChanges(supabase, "u1", (t) => traces.push(t));

    expect(suggestions).toEqual([]);
    expect(traces).toEqual([
      expect.objectContaining({
        outcome: "done",
        currentCount: 3,
        rolesProposed: 0,
        tried: expect.arrayContaining([{ kind: "job_type", value: "Intern", found: 7, read: 7, kept: 1 }]),
        suggested: [],
      }),
    ]);
  });

  it("reports a profile with no embedding", async () => {
    const traces: { outcome: string }[] = [];
    await suggestFeedChanges(client({}, { ...PROFILE, embedding_new: null }), "u1", (t) => traces.push(t));
    expect(traces[0].outcome).toBe("no_embedding");
  });
});
