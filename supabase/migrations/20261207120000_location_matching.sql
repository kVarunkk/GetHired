-- Location matching (plan/location-matching/feature-location-matching-plan.md,
-- LM-REQ-001, 006, 021, 023, 027, 030, 032).
--
-- Adds:
-- - location_coords: one row per place name with coordinates, loaded from
--   GeoNames by scripts/load-location-coords.ts. Read with the service role only.
-- - all_jobs.country_codes: the countries of a job's locations, filled by the
--   normalize step (helpers/locations/normalize-job-locations.ts).
-- - haversine_km and nearby_location_names: the names within a radius of a city.
-- - match_jobs_in_candidates: the vector search over a given set of job ids,
--   by exact distance. match_all_jobs_test keeps its signature.
-- - location_tier and distance_km on user_relevant_jobs, and
--   relevance_location_scope on user_info.

CREATE TABLE IF NOT EXISTS public.location_coords (
  name          text NOT NULL,
  country_code  text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('city', 'country', 'remote', 'unresolved')),
  lat           double precision,
  lng           double precision,
  admin1        text,  -- state or province code (GeoNames); two letters for US cities, e.g. WA
  population    integer NOT NULL DEFAULT 0,
  geoname_id    integer,
  source        text NOT NULL CHECK (source IN ('geonames', 'manual', 'alias')),
  needs_review  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (name, country_code)
);

-- No policy for anon or authenticated users: read with the service role, like
-- location_aliases.
ALTER TABLE public.location_coords ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_location_coords_country ON public.location_coords (country_code);

-- Straight-line distance in km between two points.
CREATE OR REPLACE FUNCTION public.haversine_km(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )))
$$;

-- For each city name in place_names, the city and every city within radius_km.
-- A name in several countries uses the largest city (the caller passes names
-- the user picked; ambiguous ones are marked needs_review for a later fix).
-- Names that are not cities in location_coords return nothing: the caller
-- falls back to the exact name (LM-REQ-013).
CREATE OR REPLACE FUNCTION public.nearby_location_names(place_names text[], radius_km integer)
RETURNS TABLE (origin text, name text, country_code text, distance_km integer)
LANGUAGE sql
STABLE
AS $$
  WITH origins AS (
    SELECT DISTINCT ON (lower(lc.name)) lower(lc.name) AS origin, lc.country_code, lc.lat, lc.lng
    FROM public.location_coords lc
    WHERE lower(lc.name) = ANY (SELECT lower(p) FROM unnest(place_names) AS p)
      AND lc.kind = 'city'
      AND lc.lat IS NOT NULL
    ORDER BY lower(lc.name), lc.population DESC
  )
  SELECT
    o.origin,
    n.name,
    n.country_code,
    round(public.haversine_km(o.lat, o.lng, n.lat, n.lng))::integer AS distance_km
  FROM origins o
  JOIN public.location_coords n
    ON n.kind = 'city'
   AND n.lat IS NOT NULL
   -- real city names only: alias rows are transliterations that could collide with job
   -- text such as `home`; alias groups like `bangalore` come from location_aliases
   AND n.source = 'geonames'
   -- cheap box filter first: 1 degree of latitude is about 111 km
   AND n.lat BETWEEN o.lat - (radius_km / 111.0) AND o.lat + (radius_km / 111.0)
   AND public.haversine_km(o.lat, o.lng, n.lat, n.lng) <= radius_km
$$;

ALTER TABLE public.all_jobs ADD COLUMN IF NOT EXISTS country_codes text[];
CREATE INDEX IF NOT EXISTS idx_all_jobs_country_codes ON public.all_jobs USING gin (country_codes);

-- The vector search over a set of job ids, by exact distance. The candidate
-- rows are read into a CTE first, so the planner cannot hand the query to the
-- approximate HNSW index, which returns fewer rows than asked when a filter is
-- tight (risk R2). Same result shape and threshold rule as match_all_jobs_test.
CREATE OR REPLACE FUNCTION public.match_jobs_in_candidates(
  embedding public.vector,
  match_threshold double precision,
  match_count integer,
  min_created_at timestamp without time zone,
  filter_job_ids uuid[]
)
RETURNS TABLE (id uuid, distance_score double precision)
LANGUAGE sql
STABLE
AS $$
  WITH candidates AS MATERIALIZED (
    SELECT j.id, j.embedding_new
    FROM public.all_jobs j
    WHERE j.id = ANY (filter_job_ids)
      AND j.status = 'active'
      AND j.created_at >= min_created_at
      AND j.embedding_new IS NOT NULL
  ),
  nearest AS (
    SELECT c.id, (c.embedding_new <=> embedding)::double precision AS distance_score
    FROM candidates c
    ORDER BY (c.embedding_new <=> embedding), c.id
    LIMIT match_count
  )
  SELECT nearest.id, nearest.distance_score
  FROM nearest
  WHERE nearest.distance_score < match_threshold
  ORDER BY nearest.distance_score, nearest.id
$$;

ALTER TABLE public.user_relevant_jobs
  ADD COLUMN IF NOT EXISTS location_tier text CHECK (location_tier IN ('city', 'nearby', 'country', 'remote')),
  ADD COLUMN IF NOT EXISTS distance_km integer;

ALTER TABLE public.user_info
  ADD COLUMN IF NOT EXISTS relevance_location_scope text
    CHECK (relevance_location_scope IN ('radius_80', 'radius_250', 'country', 'none'));

ALTER FUNCTION public.haversine_km(double precision, double precision, double precision, double precision) OWNER TO postgres;
ALTER FUNCTION public.nearby_location_names(text[], integer) OWNER TO postgres;
ALTER FUNCTION public.match_jobs_in_candidates(public.vector, double precision, integer, timestamp without time zone, uuid[]) OWNER TO postgres;

GRANT EXECUTE ON FUNCTION public.haversine_km(double precision, double precision, double precision, double precision) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nearby_location_names(text[], integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.match_jobs_in_candidates(public.vector, double precision, integer, timestamp without time zone, uuid[]) TO anon, authenticated, service_role;
