-- The relevance vector search for a country-wide set of jobs (LM-REQ-023, risk R2).
--
-- match_jobs_by_location ranks by exact distance, which is right for a city and
-- its surroundings (a few hundred jobs) but reads every candidate's 768-number
-- vector: about 7 s for the 6,700 US jobs, close to the statement timeout. A
-- country matches many jobs, so here the HNSW index answers the query, as in
-- match_all_jobs_test (20261128130000_match_all_jobs_hnsw.sql): the inner scan
-- orders by distance only, hnsw.ef_search = 200 so a LIMIT of 100 can return
-- 100 rows, and on pgvector >= 0.8 iterative_scan keeps scanning while the
-- filter drops rows. The caller uses this function when it passes country codes
-- and match_jobs_by_location otherwise. Same parameters and result shape.

SELECT '[0]'::public.vector;

CREATE OR REPLACE FUNCTION public.match_jobs_by_country(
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
SET hnsw.ef_search = 200
AS $$
  WITH nearest AS MATERIALIZED (
    SELECT j.id, (j.embedding_new <=> p_embedding)::double precision AS distance_score
    FROM public.all_jobs j
    WHERE j.status = 'active'
      AND j.created_at >= p_min_created_at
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
    ORDER BY j.embedding_new <=> p_embedding
    LIMIT p_match_count
  )
  SELECT nearest.id, nearest.distance_score
  FROM nearest
  WHERE nearest.distance_score < p_match_threshold
  ORDER BY nearest.distance_score, nearest.id
$$;

DO $$
DECLARE
  v text;
BEGIN
  SELECT extversion INTO v FROM pg_extension WHERE extname = 'vector';
  IF string_to_array(split_part(v, '-', 1), '.')::int[] >= ARRAY[0, 8] THEN
    ALTER FUNCTION public.match_jobs_by_country(
      public.vector, double precision, integer, timestamp without time zone, text[], text[], text[], boolean
    ) SET hnsw.iterative_scan = relaxed_order;
  END IF;
END;
$$;

ALTER FUNCTION public.match_jobs_by_country(public.vector, double precision, integer, timestamp without time zone, text[], text[], text[], boolean) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.match_jobs_by_country(public.vector, double precision, integer, timestamp without time zone, text[], text[], text[], boolean) TO anon, authenticated, service_role;
