-- MC Training — objects that existed only in the live project (fleet audit B-DB-003)
--
-- These were made in the Supabase dashboard and never written back, so a
-- rebuild from supabase/*.sql lacked them. Each definition below is copied from
-- the live project (pg_get_functiondef / pg_get_triggerdef, read 2026-12-13),
-- so applying this file to the live project changes nothing. It is idempotent.
--
--   1. handle_updated_at() and the daily_health_updated_at trigger: keeps
--      daily_health.updated_at current on every update.
--   2. rls_auto_enable() and the ensure_rls event trigger: turns row-level
--      security on for any table created in public. Live had it; a rebuild did
--      not, which is why B-DB-002 (admins without RLS) could only happen on a
--      rebuild. tools/test-sql-replay.js now checks both.

-- 1. updated_at on daily_health -------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

drop trigger if exists daily_health_updated_at on public.daily_health;
create trigger daily_health_updated_at
  before update on public.daily_health
  for each row execute function public.handle_updated_at();

-- 2. RLS on every new public table ----------------------------------------
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path to 'pg_catalog'
as $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

-- Live grants EXECUTE on it to postgres and service_role only.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_event_trigger where evtname = 'ensure_rls') then
    create event trigger ensure_rls on ddl_command_end
      when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      execute function public.rls_auto_enable();
  end if;
end $$;
