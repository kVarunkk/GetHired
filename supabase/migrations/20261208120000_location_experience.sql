-- Location search also filters by experience: a job may not ask for more than
-- p_max_years, nor (when it states a maximum) top out below p_min_years.
-- The old signatures are dropped: PostgREST can't choose between overloads.
DROP FUNCTION IF EXISTS public.match_jobs_by_places_exact(public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean);
DROP FUNCTION IF EXISTS public.match_jobs_by_places_indexed(public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean);

CREATE FUNCTION public.match_jobs_by_places_exact(
  p_embedding public.vector,
  p_match_threshold double precision,
  p_match_count integer,
  p_min_created_at timestamp without time zone,
  p_place_ids integer[],
  p_country_codes text[],
  p_remote_country_codes text[],
  p_include_unstated_remote boolean,
  p_any_remote boolean,
  p_max_years numeric DEFAULT NULL,
  p_min_years numeric DEFAULT NULL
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
      AND (p_max_years IS NULL OR j.experience_min <= p_max_years)
      AND (p_min_years IS NULL OR j.experience_max IS NULL OR j.experience_max >= p_min_years)
      AND j.embedding_new IS NOT NULL
      AND (
        j.place_ids && p_place_ids
        OR j.country_codes && p_country_codes
        OR (cardinality(p_remote_country_codes) > 0 AND j.remote_country_codes && (p_remote_country_codes || '{*}'::text[]))
        OR (p_include_unstated_remote AND j.remote_country_codes = '{}'::text[])
        OR (p_any_remote AND j.remote_country_codes IS NOT NULL)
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

SELECT '[0]'::public.vector;

CREATE FUNCTION public.match_jobs_by_places_indexed(
  p_embedding public.vector,
  p_match_threshold double precision,
  p_match_count integer,
  p_min_created_at timestamp without time zone,
  p_place_ids integer[],
  p_country_codes text[],
  p_remote_country_codes text[],
  p_include_unstated_remote boolean,
  p_any_remote boolean,
  p_max_years numeric DEFAULT NULL,
  p_min_years numeric DEFAULT NULL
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
      AND (p_max_years IS NULL OR j.experience_min <= p_max_years)
      AND (p_min_years IS NULL OR j.experience_max IS NULL OR j.experience_max >= p_min_years)
      AND (
        j.place_ids && p_place_ids
        OR j.country_codes && p_country_codes
        OR (cardinality(p_remote_country_codes) > 0 AND j.remote_country_codes && (p_remote_country_codes || '{*}'::text[]))
        OR (p_include_unstated_remote AND j.remote_country_codes = '{}'::text[])
        OR (p_any_remote AND j.remote_country_codes IS NOT NULL)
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
    ALTER FUNCTION public.match_jobs_by_places_indexed(
      public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean, numeric, numeric
    ) SET hnsw.iterative_scan = relaxed_order;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.match_jobs_by_places_exact(public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean, numeric, numeric) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.match_jobs_by_places_indexed(public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean, numeric, numeric) TO anon, authenticated, service_role;
