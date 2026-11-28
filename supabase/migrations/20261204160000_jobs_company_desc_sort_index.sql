-- Sorting the jobs feed by company name Z-A can come close to the timeout
-- (57014; anon has 3s).
--
-- It orders the live jobs by company_name desc nulls last, id desc.
-- all_jobs_listed_company_name_idx serves A-Z, but read backward it puts the
-- nulls first, so Z-A read every live job. With this index a page reads only
-- its first rows.
--
-- Safe before any code ships.
--
-- Plain CREATE INDEX (migrations run in a transaction), so it blocks writes to
-- all_jobs while it builds; at about 15k jobs that's a few seconds. To avoid
-- even that, run this first outside a transaction, and this is a no-op:
--   create index concurrently if not exists all_jobs_feed_company_desc_idx
--     on public.all_jobs (company_name desc nulls last, id desc)
--     where status = 'active' and listed;

create index if not exists all_jobs_feed_company_desc_idx
  on public.all_jobs (company_name desc nulls last, id desc)
  where status = 'active' and listed;
