-- Sorting the jobs feed by salary sometimes times out (57014; anon has 3s).
--
-- Both salary sorts are the live jobs ordered by salary_min with nulls last,
-- then id in the same direction. idx_all_jobs_salary_min is salary_min alone,
-- ascending, so it gives neither order. These two let a page read only its
-- first rows. It takes two: read backward, an index puts the nulls first.
--
-- The exact count that comes with the first page doesn't depend on the order
-- and can already use all_jobs_feed_idx.
--
-- Safe before any code ships.
--
-- Plain CREATE INDEX (migrations run in a transaction), so it blocks writes to
-- all_jobs while it builds; at about 15k jobs that's a few seconds. To avoid
-- even that, run these first, one at a time and outside a transaction, and
-- this is a no-op:
--   create index concurrently if not exists all_jobs_feed_salary_desc_idx
--     on public.all_jobs (salary_min desc nulls last, id desc)
--     where status = 'active' and listed;
--   create index concurrently if not exists all_jobs_feed_salary_asc_idx
--     on public.all_jobs (salary_min asc nulls last, id asc)
--     where status = 'active' and listed;

create index if not exists all_jobs_feed_salary_desc_idx
  on public.all_jobs (salary_min desc nulls last, id desc)
  where status = 'active' and listed;

create index if not exists all_jobs_feed_salary_asc_idx
  on public.all_jobs (salary_min asc nulls last, id asc)
  where status = 'active' and listed;
