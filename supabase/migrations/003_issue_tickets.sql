-- ============================================================================
-- issue_tickets — corrections / suggestions / new-report leads filed by the
-- chat agent's submit_issue tool (fcATLAS 008 pattern, adapted).
-- RECORD ONLY: applied to the live project (sdrueohedxvmagtrfmfd) via the
-- Supabase MCP apply_migration as `issue_tickets` on 2026-07-14. The live
-- database is the authority; this file documents it.
--
-- Service-role only (chat-agent edge function writes; nothing client-facing).
-- Differences from fcATLAS 008: no chat_conversations FK (our chat history is
-- keyed by a bare conversation_id uuid), added 'new-report' category (leads
-- for the Report-a-Sighting pipeline in 001) and reporter_email.
-- ============================================================================
create table if not exists public.issue_tickets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete set null,
  conversation_id uuid,
  category text not null check (category in ('data-error','broken-link','suggestion','new-report','other')),
  description text not null,
  reporter_email text,
  context jsonb default '{}'::jsonb,
  status text not null default 'open' check (status in ('open','in_progress','resolved','dismissed')),
  email_sent boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists issue_tickets_status_idx on public.issue_tickets (status);
create index if not exists issue_tickets_created_idx on public.issue_tickets (created_at desc);

alter table public.issue_tickets enable row level security;
revoke all on table public.issue_tickets from public, anon, authenticated;
