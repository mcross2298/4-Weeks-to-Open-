-- Fleet audit A-DB-010 / FLEET-SB-007: table grants match the policies.
--
-- Supabase's default privileges hand anon and authenticated ALL on every
-- table in public, so RLS was the only thing between a signed-out caller and
-- a TRUNCATE (which RLS does not govern at all). Live, 2026-12-13: anon held
-- SELECT/INSERT/UPDATE/DELETE/TRUNCATE on 18 of 22 tables that have no anon
-- policy of any kind.
--
-- What the app actually does signed out: it reads the five catalog tables
-- (foods, naming_overrides, program_overrides, published_exercises,
-- published_programs), the Rolodex included. Every write and every
-- per-user read carries a member token. So anon keeps SELECT on those five
-- and nothing else; authenticated keeps the DML its policies govern and
-- loses TRUNCATE, REFERENCES and TRIGGER, which no client path uses.
--
-- Runs after rls-perf-hardening.sql (tools/test-sql-replay.js orders it
-- last). Idempotent. Policies are untouched, so supabase/live-policies.json
-- does not change.

revoke all on all tables in schema public from anon;
grant select on public.foods, public.naming_overrides, public.program_overrides,
  public.published_exercises, public.published_programs to anon;

revoke truncate, references, trigger on all tables in schema public from authenticated;

-- New tables: no anon grant at all, and no TRUNCATE/REFERENCES/TRIGGER for
-- authenticated. A new catalog table that signed-out pages read needs its own
-- `grant select ... to anon` in the same migration.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;
