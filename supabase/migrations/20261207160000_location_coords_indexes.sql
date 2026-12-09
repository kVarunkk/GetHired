-- nearby_place_ids (20261207150000) scans all of location_coords for each city
-- without these: 5.3 s for 20 cities, 0.2 s with them (about 11.5 MB).
CREATE INDEX IF NOT EXISTS idx_location_coords_geoname ON public.location_coords (geoname_id);
CREATE INDEX IF NOT EXISTS idx_location_coords_city_lat ON public.location_coords (lat) WHERE kind = 'city';

-- Nothing filters location_coords by country_code (about 2.7 MB).
DROP INDEX IF EXISTS public.idx_location_coords_country;
