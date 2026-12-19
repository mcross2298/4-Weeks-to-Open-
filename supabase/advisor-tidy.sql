-- =============================================================================
-- MC Training — performance-advisor tidy-up (fleet audit B-SB-009, 2026-12-19)
-- NOT YET APPLIED to the live project. The owner applies it in the SQL editor;
-- until then tools/test-sql-replay.js lists it in PENDING, so it is replayed
-- after the live-policy comparison, not inside it. Once applied: remove it
-- from PENDING and update supabase/live-policies.json from pg_policies in the
-- same change.
-- -----------------------------------------------------------------------------
-- 1. multiple_permissive_policies (WARN x10). pm_clients and testers each had
--    an admin ALL policy plus a separate SELECT policy, so every SELECT ran
--    both. rls-perf-hardening.sql called these two "not simplifiable"; they
--    are, with that file's own pattern (a): one SELECT policy whose condition
--    is the OR of the two, and the admin write split into INSERT / UPDATE /
--    DELETE. Who can read or write which row is unchanged: test-sql-replay.js
--    asks the same questions before and after this file and requires the same
--    answers.
--
-- 2. unused_index (INFO x17). One is dropped: foods_barcode_idx duplicates
--    the unique index foods_barcode_key on the same column. The other 16 stay:
--    - 11 cover a foreign key (updated_by / added_by / by, pm_clients' two
--      user ids, ops_events.user_id, ops_state.user_id). Dropping them brings
--      back the unindexed_foreign_keys WARNs rls-perf-hardening.sql fixed, and
--      a deleted account would scan those tables on cascade.
--    - foods_search_idx and foods_name_trgm serve the food function's
--      textSearch('search') and ilike('name'); pm_publish_log_at_idx and
--      pm_drafts_updated_idx serve PM mode's newest-first lists. They read
--      "unused" because those tables hold 0 rows today.
--    - ops_events_pending_idx is the queue index the status column was built
--      for (status = 'new'); 8 rows, 16 kB. Nothing reads by status yet.
-- =============================================================================

begin;

-- ---- pm_clients: a PM's own roster, and a client's own row
drop policy if exists pm_clients_admin_all on public.pm_clients;
drop policy if exists pm_clients_client_read on public.pm_clients;
drop policy if exists pm_clients_read on public.pm_clients;
drop policy if exists pm_clients_admin_ins on public.pm_clients;
drop policy if exists pm_clients_admin_upd on public.pm_clients;
drop policy if exists pm_clients_admin_del on public.pm_clients;

create policy pm_clients_read on public.pm_clients
  for select
  using (
    client_user_id = (select auth.uid())
    or (((select auth.uid()) in (select admins.user_id from admins)) and pm_user_id = (select auth.uid()))
  );
create policy pm_clients_admin_ins on public.pm_clients
  for insert
  with check (((select auth.uid()) in (select admins.user_id from admins)) and pm_user_id = (select auth.uid()));
create policy pm_clients_admin_upd on public.pm_clients
  for update
  using      (((select auth.uid()) in (select admins.user_id from admins)) and pm_user_id = (select auth.uid()))
  with check (((select auth.uid()) in (select admins.user_id from admins)) and pm_user_id = (select auth.uid()));
create policy pm_clients_admin_del on public.pm_clients
  for delete
  using (((select auth.uid()) in (select admins.user_id from admins)) and pm_user_id = (select auth.uid()));

-- ---- testers: your own row, and admins manage the list
drop policy if exists "testers_admin_all" on public.testers;
drop policy if exists "testers_self_read" on public.testers;
drop policy if exists testers_read on public.testers;
drop policy if exists testers_admin_ins on public.testers;
drop policy if exists testers_admin_upd on public.testers;
drop policy if exists testers_admin_del on public.testers;

create policy testers_read on public.testers
  for select
  using ((select auth.uid()) = user_id or (select auth.uid()) in (select admins.user_id from admins));
create policy testers_admin_ins on public.testers
  for insert
  with check ((select auth.uid()) in (select admins.user_id from admins));
create policy testers_admin_upd on public.testers
  for update
  using      ((select auth.uid()) in (select admins.user_id from admins))
  with check ((select auth.uid()) in (select admins.user_id from admins));
create policy testers_admin_del on public.testers
  for delete
  using ((select auth.uid()) in (select admins.user_id from admins));

-- ---- the one duplicate index
drop index if exists public.foods_barcode_idx;

commit;
