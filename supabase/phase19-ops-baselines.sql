-- ===========================================================================
-- MC Training — ops signals, phase 2 (phase 19): baselines and the first rule
-- ops-signals-roadmap.md `O2`, issue #421 / #424. Run ONCE, after phase 18, in
-- the Supabase SQL editor. Agents do not apply migrations. Safe to re-run.
--
-- One function, public.ops_refresh_training(), does all of it. The nightly
-- Edge Function (supabase/functions/ops-nightly) only calls it, so the logic
-- runs here, where tools/test-ops-signals.js can execute it against seeded
-- data with no credential.
--
-- For every athlete with a session in the last 56 days (8 weeks, ending
-- yesterday), it writes three rows to metric_baselines (window_days = 56):
--   * sessions_per_week          median + MAD of distinct training days in
--                                each of the 8 completed 7-day weeks.
--   * planned_sessions_per_week  how many weekdays count as planned (below).
--   * planned_adherence          median + MAD, per week, of planned days
--                                trained / planned days.
--
-- WHAT "PLANNED" MEANS HERE. The program schedules live in the app
-- (mc-pm-data.js), not in this database, so a planned day is inferred from
-- the athlete's own history: a weekday trained on at least 3 of the last 8
-- weeks. That is the rule mc-bridge.js's likelyTrainingDays() already uses,
-- and the one the owner chose in Phase 4 for programs with no declared rest
-- pattern. `O3` writes the active program into ops_state; reading its
-- declared schedule here instead is that phase's question, not this one's.
--
-- THE RULE. training.sessions_missed is written when the two most recent
-- planned days (up to yesterday) were both missed, and no session at all was
-- logged since the first of them — training on a different day is not a
-- lapse. Never on the first miss. Its idempotency key is the date the lapse
-- began, so one lapse is one event however many nights it lasts, a skipped
-- night still catches it (payload.missed says how long it had run), and a
-- re-run writes nothing twice. Rules write events only: no push.
--
-- Days are calendar days in America/New_York (the owner's zone); a set
-- logged at 11pm counts on that evening, not the next UTC day.
--
-- Each run stamps ops_state 'training.baselines_refreshed', so its version
-- counts the nights it ran (the issue's "7 consecutive days" check).
--
-- Events carry dates and counts only: no weights, reps or exercise names.
-- ===========================================================================

create or replace function public.ops_refresh_training(
  p_today date default (now() at time zone 'America/New_York')::date,
  p_tz    text default 'America/New_York'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  win_start date := p_today - 56;
  win_end   date := p_today - 1;
  u record;
  days date[];
  planned int[];
  weeks_logged numeric[];
  weeks_adh numeric[];
  med numeric;
  k int;
  wk_start date;
  n_planned_days int;
  n_hit int;
  streak int;
  streak_start date;
  last_miss date;
  d date;
  users_done int := 0;
  events_new int := 0;
  ins int;
begin
  for u in
    select distinct l.user_id
      from public.workout_logs l
     where (l.logged_at at time zone p_tz)::date between win_start and win_end
  loop
    -- Training days in the window, one entry per calendar day.
    select coalesce(array_agg(distinct (l.logged_at at time zone p_tz)::date), '{}')
      into days
      from public.workout_logs l
     where l.user_id = u.user_id
       and (l.logged_at at time zone p_tz)::date between win_start and win_end;

    select coalesce(array_agg(dow order by dow), '{}')
      into planned
      from (select extract(isodow from x)::int dow
              from unnest(days) x group by 1 having count(*) >= 3) s;

    weeks_logged := '{}';
    weeks_adh := '{}';
    for k in 0..7 loop
      wk_start := win_end - 6 - 7 * k;
      weeks_logged := weeks_logged ||
        (select count(*)::numeric from unnest(days) x where x between wk_start and wk_start + 6);
      if cardinality(planned) > 0 then
        select count(*) filter (where extract(isodow from g)::int = any (planned)),
               count(*) filter (where extract(isodow from g)::int = any (planned)
                                  and g::date = any (days))
          into n_planned_days, n_hit
          from generate_series(wk_start, wk_start + 6, interval '1 day') g;
        weeks_adh := weeks_adh || round(n_hit::numeric / n_planned_days, 4);
      end if;
    end loop;

    select percentile_cont(0.5) within group (order by x) into med from unnest(weeks_logged) x;
    insert into public.metric_baselines (user_id, metric, window_days, center, spread, n, updated_at)
    values (u.user_id, 'sessions_per_week', 56, med,
            (select percentile_cont(0.5) within group (order by abs(x - med)) from unnest(weeks_logged) x),
            8, now())
    on conflict (user_id, metric, window_days)
    do update set center = excluded.center, spread = excluded.spread, n = excluded.n, updated_at = now();

    insert into public.metric_baselines (user_id, metric, window_days, center, spread, n, updated_at)
    values (u.user_id, 'planned_sessions_per_week', 56, cardinality(planned), 0, 8, now())
    on conflict (user_id, metric, window_days)
    do update set center = excluded.center, spread = excluded.spread, n = excluded.n, updated_at = now();

    if cardinality(planned) > 0 then
      select percentile_cont(0.5) within group (order by x) into med from unnest(weeks_adh) x;
      insert into public.metric_baselines (user_id, metric, window_days, center, spread, n, updated_at)
      values (u.user_id, 'planned_adherence', 56, med,
              (select percentile_cont(0.5) within group (order by abs(x - med)) from unnest(weeks_adh) x),
              8, now())
      on conflict (user_id, metric, window_days)
      do update set center = excluded.center, spread = excluded.spread, n = excluded.n, updated_at = now();

      -- Walk back from yesterday: count planned days missed in a row, stopping
      -- at the first day with any session (planned or not).
      streak := 0; streak_start := null; last_miss := null;
      d := win_end;
      while d >= win_start loop
        exit when d = any (days);
        if extract(isodow from d)::int = any (planned) then
          streak := streak + 1;
          streak_start := d;
          if last_miss is null then last_miss := d; end if;
        end if;
        d := d - 1;
      end loop;

      if streak >= 2 then
        insert into public.ops_events
          (source_app, type, payload, correlation_id, idempotency_key, user_id)
        values ('training', 'training.sessions_missed',
                jsonb_build_object('missed', streak, 'first_missed', streak_start,
                                   'last_missed', last_miss, 'planned_weekdays', to_jsonb(planned),
                                   'planned_source', 'history'),
                'lapse:' || streak_start::text,
                'training.sessions_missed:' || u.user_id::text || ':' || streak_start::text,
                u.user_id)
        on conflict (idempotency_key) do nothing;
        get diagnostics ins = row_count;
        events_new := events_new + ins;
      end if;
    end if;

    users_done := users_done + 1;
  end loop;

  insert into public.ops_state (key, value, owner_app)
  values ('training.baselines_refreshed',
          jsonb_build_object('for_day', p_today, 'athletes', users_done, 'events', events_new),
          'training')
  on conflict (key) do update set value = excluded.value;

  return jsonb_build_object('for_day', p_today, 'athletes', users_done, 'events', events_new);
end;
$$;

-- Only the service role (the Edge Function) may run it; never an RPC for a client.
revoke all on function public.ops_refresh_training(date, text) from public, anon, authenticated;
grant execute on function public.ops_refresh_training(date, text) to service_role;

-- ROLLBACK:
--   drop function if exists public.ops_refresh_training(date, text);
--   delete from public.ops_state where key = 'training.baselines_refreshed';
