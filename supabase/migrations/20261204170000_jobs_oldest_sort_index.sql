-- Sorting the jobs feed by Oldest First is slow and can come close to the
-- timeout (57014; anon has 3s).
--
-- It orders the live jobs by created_at asc nulls last, id asc.
-- all_jobs_feed_idx serves Newest First, but read backward it puts the nulls
-- first, so it doesn't give this order (although created_at is never null).
-- With this index a page reads only its first rows.
--
-- Safe before any code ships.
--
-- Plain CREATE INDEX (migrations run in a transaction), so it blocks writes to
-- all_jobs while it builds; at about 15k jobs that's a few seconds. To avoid
-- even that, run this first outside a transaction, and this is a no-op:
--   create index concurrently if not exists all_jobs_feed_created_asc_idx
--     on public.all_jobs (created_at asc nulls last, id asc)
--     where status = 'active' and listed;

create index if not exists all_jobs_feed_created_asc_idx
  on public.all_jobs (created_at asc nulls last, id asc)
  where status = 'active' and listed;
