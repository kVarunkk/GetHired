export type FixtureJob = {
  id: string;
  job_name: string;
  company_name: string;
  locations: string[];
  job_type: "Fulltime" | "Contract" | "Intern";
  experience: string;
  experience_min: number;
  experience_max: number | null;
  salary_range: string;
  salary_min: number;
  salary_currency: string;
  created_at: string;
  /** Position in the user's personalised matches; 1 is the best match. */
  relevanceRank: number;
};

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const job = (
  n: number,
  job_name: string,
  company_name: string,
  location: string,
  day: string,
  relevanceRank: number,
): FixtureJob => ({
  id: id(n),
  job_name,
  company_name,
  locations: [location],
  job_type: "Fulltime",
  experience: "1-3 years",
  experience_min: 1,
  experience_max: 3,
  salary_range: "INR 1,500,000 - 2,000,000",
  salary_min: 1500000,
  salary_currency: "INR",
  created_at: `${day}T09:00:00.000Z`,
  relevanceRank,
});

/** A fixture job that differs from the default (a 1-3 year full-time role in rupees). */
export const fixtureJob = (
  n: number,
  job_name: string,
  location: string,
  overrides: Partial<FixtureJob> = {},
): FixtureJob => ({ ...job(n, job_name, `Company ${n}`, location, "2026-11-20", n), ...overrides });

/**
 * Data analyst jobs everywhere but London, so a London search stays empty
 * however far it is widened, and dropping the location finds plenty.
 */
export const analystJobsOutsideLondon: FixtureJob[] = [
  ["Data Analyst", "Leeds"],
  ["Data Analyst", "Arlington"],
  ["Data Analyst", "Hyderabad"],
  ["Senior Data Analyst", "New Delhi"],
  ["Business Intelligence Analyst", "Remote"],
].map(([name, location], index) =>
  fixtureJob(101 + index, name, location, {
    salary_range: "GBP 40,000 - 50,000",
    salary_min: 40000,
    salary_currency: "GBP",
    experience: "2-4 years",
    experience_min: 2,
    experience_max: 4,
  }),
);

const remoteUsd = (n: number, name: string, min: number, max: number | null): FixtureJob =>
  fixtureJob(n, name, "Remote", {
    salary_range: "USD 60,000 - 90,000",
    salary_min: 60000,
    salary_currency: "USD",
    experience: max === null ? `${min}+ years` : `${min}-${max} years`,
    experience_min: min,
    experience_max: max,
  });

/** No internships: dropping the job type finds full-time roles, some far above an intern. */
export const softwareJobsWithoutInternships: FixtureJob[] = [
  remoteUsd(201, "Software Engineer I", 1, 2),
  remoteUsd(202, "Software Engineer", 3, null),
  remoteUsd(203, "Senior / Staff Software Engineer", 4, null),
  remoteUsd(204, "Manager, Software Engineering", 1, null),
  remoteUsd(205, "Senior Software Engineer", 3, 7),
  remoteUsd(206, "Software Developer", 2, 4),
];

/** Frontend jobs that fit in every way but the job type: none is full-time. */
export const frontendJobsWithoutFullTime: FixtureJob[] = (
  [
    ["Frontend Developer Intern", "Remote", "Intern"],
    ["React Developer Intern", "Bengaluru", "Intern"],
    ["Frontend Engineer Intern", "Remote", "Intern"],
    ["Frontend Developer", "Remote", "Contract"],
    ["Frontend Engineer", "Bengaluru", "Contract"],
  ] as const
).map(([name, location, job_type], index) =>
  fixtureJob(301 + index, name, location, {
    job_type,
    experience: "0-2 years",
    experience_min: 0,
    experience_max: 2,
  }),
);

/**
 * Every job fits the profile, so only the order tells the newest ones from
 * the best matches: the best matches are the oldest, and the newest job is the
 * worst match. A test checks the two orders stay different.
 */
export const frontendJobs: FixtureJob[] = [
  job(1, "Frontend Developer", "Nimbus Labs", "Remote", "2026-11-02", 1),
  job(2, "AI Engineer", "Orbit Works", "Bengaluru", "2026-11-05", 2),
  job(3, "Full Stack Developer", "Kitefin", "Remote", "2026-11-09", 3),
  job(4, "Frontend Engineer", "Quillstack", "Bengaluru", "2026-11-14", 4),
  job(5, "Fullstack Engineer", "Lumen Grid", "Remote", "2026-11-20", 5),
  job(6, "AI Engineer", "Pinecrest AI", "Remote", "2026-11-27", 6),
  job(7, "Frontend Developer", "Harbor Byte", "Bengaluru", "2026-11-28", 7),
  job(8, "Full Stack Developer", "Mosaic Loop", "Remote", "2026-11-29", 8),
  job(9, "Frontend Developer", "Cobalt Ferry", "Remote", "2026-11-30", 9),
];

const aiRole = (
  n: number,
  name: string,
  min: number,
  max: number | null,
  overrides: Partial<FixtureJob> = {},
): FixtureJob =>
  fixtureJob(n, name, "Remote", {
    experience: max === null ? `${min}+ years` : `${min}-${max} years`,
    experience_min: min,
    experience_max: max,
    ...overrides,
  });

/** Within reach of a 1-year user: asks for 2 years. */
export const aiJobsInReach = [aiRole(301, "SDE I, AI Engineer", 2, 4), aiRole(302, "AI Engineer", 2, 4)];

/** Just out of reach: found only once experience is widened to 3 years. */
export const aiJobsNearReach = [
  aiRole(303, "AI Engineer, Platform", 3, null),
  aiRole(304, "Applied AI Engineer", 3, 6),
  aiRole(305, "AI Engineer, Search", 3, null),
];

/** What a search without the experience or job type filter also finds. */
export const aiJobsOutOfReach = [
  aiRole(306, "Senior AI Engineer", 5, null),
  aiRole(307, "Staff AI Engineer", 8, null),
  aiRole(308, "Senior Machine Learning Engineer", 6, 8),
  aiRole(309, "AI Engineering Intern", 0, null, { job_type: "Intern" }),
];

export const aiEngineerJobs: FixtureJob[] = [...aiJobsInReach, ...aiJobsNearReach, ...aiJobsOutOfReach];
