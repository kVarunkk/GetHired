-- Same-named cities in one country (plan/location-matching, qualified places).
-- location_coords held one city per (name, country), so Portland, Maine did not
-- exist. The loader (scripts/load-location-coords.ts --regions) adds the others.

-- Also unique for country and "remote" rows, whose admin1 is NULL.
ALTER TABLE public.location_coords DROP CONSTRAINT location_coords_pkey;
ALTER TABLE public.location_coords
  ADD CONSTRAINT location_coords_name_country_admin1_key
  UNIQUE NULLS NOT DISTINCT (name, country_code, admin1);

-- The state or province names behind location_coords.admin1.
CREATE TABLE IF NOT EXISTS public.location_regions (
  country_code text NOT NULL,
  admin1       text NOT NULL,
  name         text NOT NULL,
  PRIMARY KEY (country_code, admin1)
);

-- Server only, like location_coords.
ALTER TABLE public.location_regions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.location_regions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.location_regions TO service_role;
