-- ============================================================================
-- saved_items (starred cards/articles) — fcATLAS 012 port.
-- RECORD ONLY: applied to the live project (sdrueohedxvmagtrfmfd) via the
-- Supabase MCP apply_migration as `saved_items` on 2026-07-14. The live
-- database is the authority; this file documents it.
--
-- The shell's savedStore (git/index.html) reads/writes this directly with the
-- user's JWT. Owner-only RLS; anon fully revoked; authenticated trimmed to
-- select/insert/update/delete (upsert needs update).
-- ============================================================================
create table if not exists public.saved_items (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('wiki','jobs','listings','news','research','getinvolved')),
  item_id text not null,
  title text not null default '',
  url text,
  meta jsonb not null default '{}'::jsonb,
  saved_at timestamptz not null default now(),
  unique (user_id, scope, item_id)
);

create index if not exists saved_items_user_scope_idx
  on public.saved_items (user_id, scope, saved_at desc);

alter table public.saved_items enable row level security;

create policy "saved_items_select_own" on public.saved_items
  for select using (auth.uid() = user_id);
create policy "saved_items_insert_own" on public.saved_items
  for insert with check (auth.uid() = user_id);
create policy "saved_items_update_own" on public.saved_items
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "saved_items_delete_own" on public.saved_items
  for delete using (auth.uid() = user_id);

revoke all on table public.saved_items from public, anon;
revoke all on table public.saved_items from authenticated;
grant select, insert, update, delete on table public.saved_items to authenticated;
