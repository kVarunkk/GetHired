-- The relevance vector search limited to a user's places (LM-REQ-020, 023).
--
-- Candidates are the active jobs that are:
--   - in one of p_place_names (the user's cities and the cities near them),
--   - in one of p_country_codes (a country the user picked, or the whole country
--     of a city when the search has widened),
--   - remote with a country in p_remote_country_codes, or
--   - remote with no known country, when p_include_unknown_remote is true.
-- They are read into a CTE first, then ranked by exact cosine distance, so the
-- planner cannot hand the query to the approximate HNSW index, which returns too
-- few rows when a filter is tight (risk R2). Same result shape and threshold rule
-- as match_all_jobs_test, which keeps its signature. Parameters are prefixed p_
-- so they cannot be read as the all_jobs columns of the same name.

CREATE OR REPLACE FUNCTION public.match_jobs_by_location(
  p_embedding public.vector,
  p_match_threshold double precision,
  p_match_count integer,
  p_min_created_at timestamp without time zone,
  p_place_names text[],
  p_country_codes text[],
  p_remote_country_codes text[],
  p_include_unknown_remote boolean
)
RETURNS TABLE (id uuid, distance_score double precision)
LANGUAGE sql
STABLE
AS $$
  WITH candidates AS MATERIALIZED (
    SELECT j.id, j.embedding_new
    FROM public.all_jobs j
    WHERE j.status = 'active'
      AND j.created_at >= p_min_created_at
      AND j.embedding_new IS NOT NULL
      AND (
        j.normalized_locations && p_place_names
        OR j.country_codes && p_country_codes
        OR ('remote' = ANY (j.normalized_locations) AND j.country_codes && p_remote_country_codes)
        OR (
          p_include_unknown_remote
          AND 'remote' = ANY (j.normalized_locations)
          AND coalesce(cardinality(j.country_codes), 0) = 0
        )
      )
  ),
  nearest AS (
    SELECT c.id, (c.embedding_new <=> p_embedding)::double precision AS distance_score
    FROM candidates c
    ORDER BY (c.embedding_new <=> p_embedding), c.id
    LIMIT p_match_count
  )
  SELECT nearest.id, nearest.distance_score
  FROM nearest
  WHERE nearest.distance_score < p_match_threshold
  ORDER BY nearest.distance_score, nearest.id
$$;

ALTER FUNCTION public.match_jobs_by_location(public.vector, double precision, integer, timestamp without time zone, text[], text[], text[], boolean) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.match_jobs_by_location(public.vector, double precision, integer, timestamp without time zone, text[], text[], text[], boolean) TO anon, authenticated, service_role;

-- all_jobs grants SELECT per column to anon and authenticated, so the new
-- country_codes column (20261207120000) has none. match_jobs_by_location and the
-- job lists read it as the caller, like normalized_locations.
GRANT SELECT (country_codes) ON public.all_jobs TO anon, authenticated;
