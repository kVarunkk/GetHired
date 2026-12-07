-- Location matching by place, not by name (plan/location-matching).
--
-- A job's raw `locations` and a user's places are both turned into GeoNames
-- place ids and ISO country codes, and matched on those. Names collide ("India"
-- is also a town in Serbia); ids don't.
--
-- Adds:
-- - location_translations: what each distinct raw location string means.
-- - all_jobs.place_ids, remote_country_codes, places_resolved_at. country_codes
--   (20261207120000) now holds only the countries of a job's places.
--     remote_country_codes: NULL = not remote, '{}' = remote with no country
--     stated, '{*}' = remote from anywhere.
-- - nearby_place_ids and the two vector searches over matching jobs.
--
-- normalized_locations is not changed.

CREATE TABLE IF NOT EXISTS public.location_translations (
  raw           text PRIMARY KEY,
  place_ids     integer[] NOT NULL DEFAULT '{}',
  country_codes text[] NOT NULL DEFAULT '{}',
  remote        boolean NOT NULL DEFAULT false,
  remote_country_codes text[] NOT NULL DEFAULT '{}',
  model         text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Server only: no policy, and no grant to the API roles.
ALTER TABLE public.location_translations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.location_translations FROM anon, authenticated;
GRANT ALL ON TABLE public.location_translations TO service_role;

ALTER TABLE public.all_jobs
  ADD COLUMN IF NOT EXISTS place_ids integer[],
  ADD COLUMN IF NOT EXISTS remote_country_codes text[],
  ADD COLUMN IF NOT EXISTS places_resolved_at timestamptz;

-- all_jobs grants SELECT per column, and the searches below run as the caller.
GRANT SELECT (place_ids, remote_country_codes) ON public.all_jobs TO anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_all_jobs_place_ids ON public.all_jobs USING gin (place_ids);
CREATE INDEX IF NOT EXISTS idx_all_jobs_remote_country_codes ON public.all_jobs USING gin (remote_country_codes);
CREATE INDEX IF NOT EXISTS idx_all_jobs_places_pending ON public.all_jobs (created_at)
  WHERE places_resolved_at IS NULL AND status = 'active';

-- A job whose locations change is translated again.
CREATE OR REPLACE FUNCTION public.reset_job_places()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.places_resolved_at := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS all_jobs_reset_places ON public.all_jobs;
CREATE TRIGGER all_jobs_reset_places
  BEFORE UPDATE OF locations ON public.all_jobs
  FOR EACH ROW
  WHEN (OLD.locations IS DISTINCT FROM NEW.locations)
  EXECUTE FUNCTION public.reset_job_places();

-- The indexes it needs are in 20261207160000.

-- Every place within p_radius_km of the given places, themselves included, as
-- {"<place id>": km}. One value, because the API cuts a set of rows at 1,000 and
-- a wide radius around a dense area holds more.
CREATE OR REPLACE FUNCTION public.nearby_place_ids(p_origin_ids integer[], p_radius_km integer)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH origins AS (
    SELECT DISTINCT ON (lc.geoname_id) lc.geoname_id, lc.lat, lc.lng
    FROM public.location_coords lc
    WHERE lc.geoname_id = ANY (p_origin_ids) AND lc.kind = 'city' AND lc.lat IS NOT NULL
    ORDER BY lc.geoname_id
  ),
  near AS (
    SELECT n.geoname_id, min(round(public.haversine_km(o.lat, o.lng, n.lat, n.lng)))::integer AS km
    FROM origins o
    JOIN public.location_coords n
      ON n.kind = 'city'
     -- cheap box filter first: 1 degree of latitude is about 111 km
     AND n.lat BETWEEN o.lat - (p_radius_km / 111.0) AND o.lat + (p_radius_km / 111.0)
     AND public.haversine_km(o.lat, o.lng, n.lat, n.lng) <= p_radius_km
    WHERE n.geoname_id IS NOT NULL
    GROUP BY n.geoname_id
  )
  SELECT coalesce(jsonb_object_agg(near.geoname_id, near.km), '{}'::jsonb) FROM near
$$;

REVOKE EXECUTE ON FUNCTION public.nearby_place_ids(integer[], integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nearby_place_ids(integer[], integer) TO service_role;

-- A job matches when it is in one of the places, in one of the countries, open
-- to remote work from one of the remote countries (or from anywhere), remote
-- with no country stated (p_include_unstated_remote), or remote at all
-- (p_any_remote, for a user who named no place).
--
-- Two versions of the same search. The exact one reads every matching job, for
-- a few hundred jobs around some cities; the indexed one lets HNSW answer, for
-- the thousands a country matches (see 20261207140000_match_jobs_by_country).
CREATE OR REPLACE FUNCTION public.match_jobs_by_places_exact(
  p_embedding public.vector,
  p_match_threshold double precision,
  p_match_count integer,
  p_min_created_at timestamp without time zone,
  p_place_ids integer[],
  p_country_codes text[],
  p_remote_country_codes text[],
  p_include_unstated_remote boolean,
  p_any_remote boolean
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

CREATE OR REPLACE FUNCTION public.match_jobs_by_places_indexed(
  p_embedding public.vector,
  p_match_threshold double precision,
  p_match_count integer,
  p_min_created_at timestamp without time zone,
  p_place_ids integer[],
  p_country_codes text[],
  p_remote_country_codes text[],
  p_include_unstated_remote boolean,
  p_any_remote boolean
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
      public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean
    ) SET hnsw.iterative_scan = relaxed_order;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.match_jobs_by_places_exact(public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.match_jobs_by_places_indexed(public.vector, double precision, integer, timestamp without time zone, integer[], text[], text[], boolean, boolean) TO anon, authenticated, service_role;
