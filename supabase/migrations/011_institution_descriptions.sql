-- 011 — institutions: Wikipedia description columns (2026-07-16).
--
-- RECORD ONLY: applied to the live project (sdrueohedxvmagtrfmfd) via the
-- Supabase MCP as migration `institution_description_columns`. The live
-- database is the authority; this file documents it (RUNBOOK §5 pattern).
--
-- Columns populated by the build-time pipeline (never at runtime):
--   scripts/fetch-institution-descriptions.mjs  (Wikipedia REST summaries,
--                                                curated candidate titles only,
--                                                cached in scripts/cache/
--                                                wikipedia-summaries/)
--   -> dataSets/uap/institution-descriptions.json  (72 of 145 rows; audit in
--      dataSets/uap/geo/institution-descriptions-review.md)
--   -> scripts/build-institutions.mjs           (merge; absent file tolerated)
--   -> grant -> node scripts/push-regions-to-supabase.mjs -> revoke
--
-- description is a plain-text extract trimmed to <=900 chars; the three
-- companion columns carry the CC BY-SA attribution the card renders.

alter table public.institutions
  add column if not exists description text,
  add column if not exists description_source_title text,
  add column if not exists description_source_url text,
  add column if not exists description_license text;

-- seed_institutions(jsonb) re-created with the four new columns in its
-- recordset + upsert lists (SECURITY DEFINER, search_path public), then:
revoke execute on function public.seed_institutions(jsonb) from anon, authenticated, public;
