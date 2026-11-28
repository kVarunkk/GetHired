-- The jobs feed times out for signed-out visitors (57014; anon has 3s).
--
-- Its default page is the live jobs ordered by created_at desc nulls last,
-- id desc, plus an exact count of them. No index had that order
-- (idx_all_jobs_active_created is nulls first), so both the page and the count
-- read every live row. With this index the page reads only its first rows, and
-- the count can read the index instead of the table (job_name is included
-- because the feed filters on it).
--
-- Safe before any code ships.
--
-- Plain CREATE INDEX (migrations run in a transaction), so it blocks writes to
-- all_jobs while it builds; at about 15k jobs that's a few seconds. To avoid
-- even that, run this first outside a transaction, and this is a no-op:
--   create index concurrently if not exists all_jobs_feed_idx
--     on public.all_jobs (created_at desc nulls last, id desc)
--     include (job_name) where status = 'active' and listed;

create index if not exists all_jobs_feed_idx
  on public.all_jobs (created_at desc nulls last, id desc)
  include (job_name)
  where status = 'active' and listed;
