-- ===========================================================================
-- MC Training — rest_push (phase 21, rest-push-roadmap.md)
-- One pending "10 secs left in your rest" push per user. Written and read
-- only by the rest-push Edge Function (service role). A schedule replaces the
-- row with a new token; the sleeping task sends only if its token still
-- matches, so a cancel or a newer rest silences the older one.
-- Run once in the Supabase SQL editor. Safe to re-run.
-- ===========================================================================

create table if not exists public.rest_push (
  user_id     uuid         primary key references auth.users on delete cascade,
  token       uuid         not null,
  fire_at     timestamptz  not null,
  created_at  timestamptz  not null default now()
);

-- RLS on with NO policy: no client role can see or touch a row.
alter table public.rest_push enable row level security;

-- And no grant either, so the refusal does not depend on RLS alone.
revoke all on public.rest_push from anon, authenticated;
