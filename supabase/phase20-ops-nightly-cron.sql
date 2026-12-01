-- ===========================================================================
-- MC Training — ops signals, phase 2 schedule (phase 20)
-- ops-signals-roadmap.md `O2`, issue #421. Run ONCE, in the Supabase SQL
-- editor, AFTER all three of:
--   1. supabase/phase19-ops-baselines.sql is applied;
--   2. the ops-nightly Edge Function is deployed with verify_jwt: false
--      (supabase functions deploy ops-nightly --no-verify-jwt);
--   3. the cron secret is in Vault under the name 'cron_secret', holding the
--      same value as the CRON_SECRET function secret:
--        select vault.create_secret('<value>', 'cron_secret');
-- Agents do not apply migrations. Safe to re-run: the job is replaced.
--
-- 07:10 UTC is 2:10am in New York in winter, 3:10am in summer. Either way it
-- is after midnight New York time, so "yesterday" is a finished day.
--
-- To try it once by hand before waiting a night:
--   select public.ops_refresh_training();
-- ===========================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('ops-nightly')
 where exists (select 1 from cron.job where jobname = 'ops-nightly');

select cron.schedule(
  'ops-nightly',
  '10 7 * * *',
  $job$
    select net.http_post(
      url := 'https://dhlxmoyjfxohbeiexwnr.supabase.co/functions/v1/ops-nightly',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $job$
);

-- Did it run? (job status here; the result is ops_state 'training.baselines_refreshed')
--   select status, return_message, start_time from cron.job_run_details
--    where jobid = (select jobid from cron.job where jobname = 'ops-nightly')
--    order by start_time desc limit 7;
--
-- ROLLBACK:
--   select cron.unschedule('ops-nightly');
