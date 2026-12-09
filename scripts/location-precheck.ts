/**
 * Read-only pre-check for the location matching plan
 * (plan/location-matching/feature-location-matching-plan.md, "Pre-check").
 *
 * Measures, on the active jobs in `all_jobs`, how many distinct
 * `normalized_locations` names resolve to a GeoNames city, how many are
 * ambiguous or unresolved, how many `remote` jobs have a country in their raw
 * `locations` text, and how many jobs sit within 80 km of Seattle.
 *
 *   npx tsx --env-file=.env scripts/location-precheck.ts --geonames <dir> [--out <report.md>]
 *
 * `<dir>` holds `cities1000.txt` and `countryInfo.txt` from
 * https://download.geonames.org/export/dump/. Writes nothing to the database.
 * Uses NEXT_PUBLIC_SUPABASE_URL and SERVICE_ROLE_KEY.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PAGE = 1000;
const RADIUS_KM = 80;
const SEATTLE = { lat: 47.6062, lng: -122.3321 };

type City = { name: string; cc: string; lat: number; lng: number; pop: number; alt: string };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Repairs UTF-8 text that was read as Latin-1 (`mã¼nchen` for `münchen`). */
const unmojibake = (s: string) => {
  // Stored names were lowercased after the damage, so `Ã` arrives as `ã`.
  if (!/[ãÃ][-¿]/.test(s)) return s;
  const fixed = Buffer.from(s.replace(/ã/g, "Ã"), "latin1").toString("utf8");
  return fixed.includes("�") ? s : fixed;
};

const norm = (s: string) =>
  unmojibake(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

function loadCities(dir: string): City[] {
  return readFileSync(join(dir, "cities1000.txt"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const f = line.split("\t");
      return { name: norm(f[2] || f[1]), cc: f[8], lat: Number(f[4]), lng: Number(f[5]), pop: Number(f[14]), alt: f[3] };
    });
}

function loadCountries(dir: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const line of readFileSync(join(dir, "countryInfo.txt"), "utf8").split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const f = line.split("\t");
    names.set(norm(f[4]), f[0]);
  }
  const extra: Record<string, string> = {
    usa: "US", "united states": "US", "u.s.": "US", america: "US", uk: "GB", "united kingdom": "GB",
    england: "GB", uae: "AE", "south korea": "KR", korea: "KR", "czech republic": "CZ", russia: "RU",
    vietnam: "VN", "the netherlands": "NL", holland: "NL",
  };
  for (const [k, v] of Object.entries(extra)) names.set(k, v);
  return names;
}

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "n/a");

async function main() {
  const dir = arg("--geonames");
  if (!dir) throw new Error("Pass --geonames <dir> (holds cities1000.txt and countryInfo.txt)");
  const cities = loadCities(dir);
  const countries = loadCountries(dir);

  const byName = new Map<string, City[]>();
  const add = (key: string, c: City) => {
    const list = byName.get(key) ?? [];
    if (!list.includes(c)) list.push(c);
    byName.set(key, list);
  };
  for (const c of cities) {
    add(c.name, c);
    // Alternate names only for cities of 15,000 or more, to avoid noise from small places.
    if (c.pop >= 15000) for (const a of c.alt.split(",")) if (a) add(norm(a), c);
  }

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  type Job = { id: string; locations: string[]; normalized_locations: string[] | null };
  const jobs: Job[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from("all_jobs")
      .select("id, locations, normalized_locations")
      .eq("status", "active")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    jobs.push(...((data ?? []) as Job[]));
    if ((data?.length ?? 0) < PAGE) break;
  }

  const jobsPerName = new Map<string, number>();
  for (const job of jobs)
    for (const n of new Set(job.normalized_locations ?? [])) jobsPerName.set(n, (jobsPerName.get(n) ?? 0) + 1);

  const classify = (minPop: number) => {
    let city = 0, ambiguous = 0, country = 0, remote = 0, unresolved = 0;
    const unresolvedNames: [string, number][] = [];
    const ambiguousNames: [string, number][] = [];
    for (const [name, count] of jobsPerName) {
      const n = norm(name);
      if (n === "remote") { remote++; continue; }
      if (countries.has(n)) { country++; continue; }
      const hits = (byName.get(n) ?? []).filter((c) => c.pop >= minPop);
      const pops = hits.map((h) => h.pop).sort((a, b) => b - a);
      const distinctCountries = new Set(hits.map((h) => h.cc));
      // A name is clear when one city is at least 5 times larger than the next.
      const dominant = pops.length > 1 && pops[0] >= 5 * pops[1];
      if (hits.length === 0) { unresolved++; unresolvedNames.push([name, count]); }
      else if (hits.length > 1 && distinctCountries.size > 1 && !dominant) { ambiguous++; ambiguousNames.push([name, count]); }
      else city++;
    }
    const top = (xs: [string, number][]) => xs.sort((a, b) => b[1] - a[1]).slice(0, 25);
    return { city, ambiguous, country, remote, unresolved, unresolvedTop: top(unresolvedNames), ambiguousTop: top(ambiguousNames) };
  };
  const at15k = classify(15000);
  const at1k = classify(1000);

  // Jobs weighted by what their names resolve to (at the 15k list).
  const resolvable = (n: string, minPop: number) => {
    const k = norm(n);
    return k === "remote" || countries.has(k) || (byName.get(k) ?? []).some((c) => c.pop >= minPop);
  };
  const jobsWithAllResolved = (minPop: number) =>
    jobs.filter((j) => (j.normalized_locations ?? []).length > 0 && (j.normalized_locations ?? []).every((n) => resolvable(n, minPop))).length;
  const jobsWithNoLocation = jobs.filter((j) => (j.normalized_locations ?? []).length === 0).length;

  // Remote jobs: is a country named in the raw text?
  const remoteJobs = jobs.filter((j) => (j.normalized_locations ?? []).includes("remote"));
  let remoteWithCountry = 0;
  const remoteNoCountrySamples: string[] = [];
  const countryKeys = [...countries.keys()].filter((k) => k.length >= 3 || k === "us").sort((a, b) => b.length - a.length);
  for (const job of remoteJobs) {
    const raw = norm(job.locations.join(" | "));
    const found = countryKeys.some((k) => new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(raw));
    if (found) remoteWithCountry++;
    else if (remoteNoCountrySamples.length < 15) remoteNoCountrySamples.push(job.locations.join(" | "));
  }

  // Seattle area, by name, from the 15k list.
  const near = new Set(
    cities.filter((c) => c.pop >= 15000 && c.cc === "US" && haversineKm(SEATTLE, c) <= RADIUS_KM).map((c) => c.name),
  );
  const seattleJobs = jobs.filter((j) => (j.normalized_locations ?? []).some((n) => near.has(norm(n)))).length;

  const rows = (xs: [string, number][]) => xs.map(([n, c]) => `| ${n} | ${c} |`).join("\n");
  const section = (label: string, r: ReturnType<typeof classify>, minPop: number) => `
## City list: population ${label}

| Distinct names | Count | Share |
|---|---|---|
| Resolve to one city (or one country's cities) | ${r.city} | ${pct(r.city, jobsPerName.size)} |
| Ambiguous (no city 5x larger than the others, in more than one country) | ${r.ambiguous} | ${pct(r.ambiguous, jobsPerName.size)} |
| A country name | ${r.country} | ${pct(r.country, jobsPerName.size)} |
| \`remote\` | ${r.remote} | |
| Unresolved | ${r.unresolved} | ${pct(r.unresolved, jobsPerName.size)} |

Jobs whose every location name resolves: ${jobsWithAllResolved(minPop)} of ${jobs.length} (${pct(jobsWithAllResolved(minPop), jobs.length)}).

Top unresolved names by job count:

| Name | Jobs |
|---|---|
${rows(r.unresolvedTop)}

Top ambiguous names by job count:

| Name | Jobs |
|---|---|
${rows(r.ambiguousTop)}
`;

  const report = `# Location matching pre-check

Run on ${new Date().toISOString().slice(0, 10)}. Read-only. ${jobs.length} active jobs, ${jobsPerName.size} distinct \`normalized_locations\` names, ${jobsWithNoLocation} jobs with no normalized location.
${section("15,000 or more (plan default)", at15k, 15000)}${section("1,000 or more", at1k, 1000)}
## Remote jobs (D3, D5)

- Jobs with \`remote\` in \`normalized_locations\`: ${remoteJobs.length}
- With a country named in the raw \`locations\` text: ${remoteWithCountry} (${pct(remoteWithCountry, remoteJobs.length)})
- Without: ${remoteJobs.length - remoteWithCountry}

Raw text of remote jobs with no country found (sample):

${remoteNoCountrySamples.map((s) => `- ${s}`).join("\n")}

## Seattle area

Jobs with a location within ${RADIUS_KM} km of Seattle (cities of 15,000 or more, matched by name): ${seattleJobs}. The plan's figure is 116.
`;

  const out = arg("--out");
  if (out) writeFileSync(out, report);
  console.log(report);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
