-- ============================================================================
-- arcade_progress (per-user, per-game best score + game state).
-- RECORD ONLY: applied to the live project (sdrueohedxvmagtrfmfd, "uap-atlas")
-- via the Supabase MCP apply_migration as `arcade_progress` on 2026-07-19.
-- The live database is the authority; this file documents it.
--
-- Verified immediately after applying:
--   grants  -> authenticated: SELECT/INSERT/UPDATE/DELETE; anon: NO ROWS AT ALL
--   rls     -> enabled, 4 owner-only policies (select/insert/update/delete)
-- Both checks matter independently: RLS without the revokes leaves the table
-- anon-writable by Postgres' default grants, and the revokes without RLS would
-- let any authenticated user read every other player's rows.
--
-- git/arcade-progress.js (window.VVArcadeProgress) reads/writes this directly
-- with the user's JWT, exactly the way savedStore reads saved_items. Owner-only
-- RLS; anon fully revoked; authenticated trimmed to select/insert/update/delete
-- (upsert needs update). This is per-user private data — unlike the record
-- tables there is NO anon select at all.
--
-- The arcade works signed-out on localStorage alone (D-041.3). This table is a
-- durability mirror for signed-in players, never a gate on playing.
-- ============================================================================
create table if not exists public.arcade_progress (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug in ('petri','tones','cipher','decode','stacks','debris')),
  best integer not null default 0,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  -- One row per user per game. This constraint is what makes the client's
  -- upsert (onConflict: 'user_id,slug') work — dropping it turns every
  -- recorded score into a duplicate insert.
  unique (user_id, slug)
);

create index if not exists arcade_progress_user_idx
  on public.arcade_progress (user_id, updated_at desc);

alter table public.arcade_progress enable row level security;

create policy "arcade_progress_select_own" on public.arcade_progress
  for select using (auth.uid() = user_id);
create policy "arcade_progress_insert_own" on public.arcade_progress
  for insert with check (auth.uid() = user_id);
create policy "arcade_progress_update_own" on public.arcade_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "arcade_progress_delete_own" on public.arcade_progress
  for delete using (auth.uid() = user_id);

-- Postgres default grants make a new table ANON-WRITABLE. RLS alone does NOT
-- save you — the revokes below are the load-bearing half of this migration.
revoke all on table public.arcade_progress from public, anon;
revoke all on table public.arcade_progress from authenticated;
grant select, insert, update, delete on table public.arcade_progress to authenticated;

-- Verification (RUNBOOK §5) — run after applying:
--   select grantee, privilege_type from information_schema.role_table_grants
--   where table_name = 'arcade_progress' and grantee in ('anon','authenticated');
--   -- expect: authenticated SELECT/INSERT/UPDATE/DELETE, and NO anon rows at all.
