-- ===========================================================================
-- MC Training — ops signals, phase 3 (phase 22): training state
-- ops-signals-roadmap.md `O3`, issue #421 / #461. Run after phase 19. Safe to
-- re-run. Applied on the live project by an agent at the owner's request
-- (2026-12-06), as phase 19 and 20 were.
--
-- public.ops_refresh_training_state() writes two ops_state keys per athlete,
-- read from stores the app already syncs to user_sync:
--
--   training.phase:<user_id>      where the athlete is in the active program
--     { program_id, source, week, weeks, day, started_at }
--   training.week_load:<user_id>  this program week, and the load suggestions
--     { week, planned_days, done_days, targets_7d }
--
-- WHERE THE NUMBERS COME FROM.
--   * program_id is mc_active_prog's `id`, and only when it is id-shaped
--     (mc-report.js's rule): a custom program's other fields are the
--     athlete's own words.
--   * With an mc_program_progress_v1 record for that program (source
--     'progress'), day is mc-program-progress.js's currentDay(): the cursor
--     when it is inside the block, else the first incomplete training day,
--     else the last day. week = ceil(day / perWeek). planned_days is perWeek
--     minus the rest positions, done_days the completed days in that week.
--   * Without one (source 'started_at'), week counts 7-day weeks from
--     mc_active_prog's startedAt, and done_days counts New York days with a
--     set in workout_logs since that week began. weeks, day and planned_days
--     are null: the block's shape lives in the app (mc-pm-data.js).
--   * targets_7d counts mc_plan_targets_v1 suggestions written in the last 7
--     days by status (progress / repeat / hold / match). They are keyed by
--     page and exercise, not by program, so this is every program's. Counts
--     only: no weight, as for every ops payload.
--
-- A key's version moves only when its value changes (the upsert skips an
-- identical value), so a reader can tell the athlete moved on. ops_state gains
-- a user_id column for these per-athlete keys, so deleting the account
-- deletes them, as phase 18 did for ops_events.
--
-- Rules write state only: no event, no push.
-- ===========================================================================

alter table public.ops_state
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
create index if not exists ops_state_user_idx on public.ops_state (user_id);

create or replace function public.ops_refresh_training_state(
  p_today date default (now() at time zone 'America/New_York')::date,
  p_tz    text default 'America/New_York'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  prog text;
  rec jsonb;
  weeks int;
  per int;
  rest int[];
  total int;
  cur int;
  wk int;
  d int;
  planned_days int;
  done int;
  src text;
  started date;
  wk_start date;
  tgt jsonb;
  phase jsonb;
  load jsonb;
  athletes int := 0;
  changed int := 0;
  ins int;
begin
  for u in
    select a.user_id, a.data from public.user_sync a where a.store_key = 'mc_active_prog'
  loop
    prog := case when jsonb_typeof(u.data) = 'object' then u.data->>'id' end;
    if prog is null or prog !~ '^[A-Za-z0-9_-]{1,40}$' then prog := null; end if;

    rec := null; weeks := null; cur := null; wk := null; planned_days := null;
    done := null; src := null; started := null;

    if jsonb_typeof(u.data) = 'object' and (u.data->>'startedAt') ~ '^\d{4}-\d{2}-\d{2}' then
      started := left(u.data->>'startedAt', 10)::date;
    end if;

    if prog is not null then
      select p.data->prog into rec
        from public.user_sync p
       where p.user_id = u.user_id and p.store_key = 'mc_program_progress_v1'
         and jsonb_typeof(p.data) = 'object';
    end if;

    if jsonb_typeof(rec) = 'object' and (rec->>'weeks') ~ '^\d+$' and (rec->>'weeks')::int > 0 then
      src := 'progress';
      weeks := (rec->>'weeks')::int;
      per := case when (rec->>'perWeek') ~ '^\d+$' and (rec->>'perWeek')::int > 0
                  then (rec->>'perWeek')::int else 7 end;
      if jsonb_typeof(rec->'rest') = 'array' then
        select coalesce(array_agg(x::int), '{}') into rest
          from jsonb_array_elements_text(rec->'rest') x where x ~ '^\d+$';
      else
        rest := array[6, 7];
      end if;
      total := weeks * per;
      if (rec->>'cursor') ~ '^\d+$' and (rec->>'cursor')::int between 1 and total then
        cur := (rec->>'cursor')::int;
      else
        for d in 1..total loop
          continue when ((d - 1) % per) + 1 = any (rest);
          if not coalesce(jsonb_typeof(rec->'completed') = 'object' and (rec->'completed') ? d::text, false) then
            cur := d; exit;
          end if;
        end loop;
        cur := coalesce(cur, total);
      end if;
      wk := (cur - 1) / per + 1;
      planned_days := per - (select count(*) from unnest(rest) r where r between 1 and per);
      select count(*) into done
        from jsonb_object_keys(case when jsonb_typeof(rec->'completed') = 'object' then rec->'completed' else '{}'::jsonb end) k
       where k ~ '^\d+$' and k::int between (wk - 1) * per + 1 and wk * per;
    elsif started is not null and started <= p_today then
      src := 'started_at';
      wk := (p_today - started) / 7 + 1;
      wk_start := started + (wk - 1) * 7;
      select count(distinct (l.logged_at at time zone p_tz)::date) into done
        from public.workout_logs l
       where l.user_id = u.user_id
         and (l.logged_at at time zone p_tz)::date between wk_start and p_today;
    end if;

    select coalesce(jsonb_object_agg(s, c), '{}'::jsonb) into tgt
      from (select e.value->>'status' s, count(*) c
              from public.user_sync t, jsonb_each(case when jsonb_typeof(t.data) = 'object' then t.data else '{}'::jsonb end) e
             where t.user_id = u.user_id and t.store_key = 'mc_plan_targets_v1'
               and jsonb_typeof(e.value) = 'object'
               and (e.value->>'ts') ~ '^\d{10,14}$'
               and to_timestamp((e.value->>'ts')::bigint / 1000.0) >= ((p_today - 7)::timestamp at time zone p_tz)
               and e.value->>'status' in ('progress', 'repeat', 'hold', 'match')
             group by 1) x;

    phase := jsonb_build_object('program_id', prog, 'source', src, 'week', wk, 'weeks', weeks,
                                'day', cur, 'started_at', started);
    load := jsonb_build_object('week', wk, 'planned_days', planned_days, 'done_days', done,
                               'targets_7d', tgt);

    insert into public.ops_state as s (key, value, owner_app, user_id)
    values ('training.phase:' || u.user_id::text, phase, 'training', u.user_id),
           ('training.week_load:' || u.user_id::text, load, 'training', u.user_id)
    on conflict (key) do update set value = excluded.value, user_id = excluded.user_id
     where s.value is distinct from excluded.value;
    get diagnostics ins = row_count;
    changed := changed + ins;
    athletes := athletes + 1;
  end loop;

  return jsonb_build_object('for_day', p_today, 'athletes', athletes, 'changed', changed);
end;
$$;

revoke all on function public.ops_refresh_training_state(date, text) from public, anon, authenticated;
grant execute on function public.ops_refresh_training_state(date, text) to service_role;

-- ROLLBACK:
--   drop function if exists public.ops_refresh_training_state(date, text);
--   delete from public.ops_state where key like 'training.phase:%' or key like 'training.week_load:%';
--   alter table public.ops_state drop column if exists user_id;
