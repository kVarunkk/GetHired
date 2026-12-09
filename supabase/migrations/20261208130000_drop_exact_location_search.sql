-- match_jobs_by_places_indexed gives the same results: Postgres itself compares
-- each job when few pass the filter and uses the HNSW index when many do
-- (264 of 265 location sets identical, one job apart in the other).
DROP FUNCTION IF EXISTS public.match_jobs_by_places_exact(
  public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean, numeric, numeric
);
