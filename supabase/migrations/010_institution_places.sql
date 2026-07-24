-- 010 — institutions: Google Places enrichment columns (2026-07-16).
--
-- RECORD ONLY: applied to the live project (sdrueohedxvmagtrfmfd) via the
-- Supabase MCP as migration `institutions_google_places_columns`. The live
-- database is the authority; this file documents it (RUNBOOK §5 pattern).
--
-- Columns populated by the build-time pipeline (never at runtime):
--   scripts/fetch-institution-places.mjs   (Places API New, cached per gislink
--                                           in scripts/cache/google-places/)
--   -> git/data/institution-places.json
--   -> scripts/build-institutions.mjs      (merge; curated url wins for
--                                           website, Google wins for
--                                           address/phone/maps_url)
--   -> grant -> node scripts/push-regions-to-supabase.mjs -> revoke
--
-- Requires GOOGLE_PLACES_API_KEY at fetch time ("Places API (New)" enabled;
-- Enterprise SKU ~$0.035/place; ~145 places ≈ $5 for a cold run).

alter table public.institutions
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists maps_url text,
  add column if not exists place_id text,
  add column if not exists business_status text;

-- seed_institutions(jsonb) re-created with the five new columns in its
-- recordset + upsert lists (SECURITY DEFINER, search_path public), then:
revoke execute on function public.seed_institutions(jsonb) from anon, authenticated, public;
