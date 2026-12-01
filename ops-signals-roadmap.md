# Ops signals — a shared event layer, training first (`O1`–`O3`)

Opened 2026-11-02 for owner initiative #421. Each phase is one builder run with
a check-in before the next, per CLAUDE.md's multi-phase rule.

## Objective

Let cross-app loops react to what just happened, not only to a weekly schedule.
For example, a missed training week re-planning meals and the grocery forecast.

## Scope

Training is the only producer this can build against today. As of 2026-11-01,
`workout_logs` holds 120 rows, `daily_health` is empty, and Mike's Cookbook is
not in production.

Out of scope: finance data, notifications, Plaid, and any change to push or the
weekly check-in. Where cross-app signals finally live is an open owner question,
and phase 1 does not depend on it.

## Phases

### `O1` — schema and first producer (PR #423, applied)

- `supabase/phase18-ops-signals.sql`: `ops_events`, `ops_state`,
  `metric_baselines`, and an insert trigger on `workout_logs` writing one
  `workout.logged` event, idempotent on the log's id.
- Admin read only, no client writes, on all three tables.
- `tools/test-ops-signals.js` runs the real file in PGlite. `tests/test_rls.py`
  gains cases for the deployed tables.

Departures from the issue, each for a stated reason:

- **Phase 18, not 16.** 16 and 17 are taken.
- **`ops_events.user_id` added,** with an account-deletion cascade. Inside a
  payload it would survive the account, and phase 13 made deletion complete.
- **"Owner-only" is read as admin read.** `ops_events` and `ops_state` hold
  nothing an athlete's own screen needs, and `public.admins` is the owner test
  `client_errors` already uses.
- **Payload is ids and set position only.** No weight, reps or exercise name.

### `O2` — baselines and the first rule (approved on #424, 2026-11-29)

Phase 1 is applied on the live project (the three tables and the trigger read
back from `pg_catalog`, 2026-12-01).

- `supabase/phase19-ops-baselines.sql`: `public.ops_refresh_training()`, one
  SECURITY DEFINER function that does all of it, runnable by the service role
  only. For each athlete with a session in the last 56 days it writes three
  baselines (`window_days` 56): `sessions_per_week` (median and MAD of
  training days over 8 weeks), `planned_sessions_per_week` and
  `planned_adherence` (planned days trained ÷ planned days, per week). It
  writes `training.sessions_missed` when the two most recent planned days were
  both missed and nothing was logged since; never on the first miss. One event
  per lapse, keyed on the day the lapse began, so re-runs and skipped nights
  neither duplicate nor lose it. Each run stamps ops_state
  `training.baselines_refreshed`, whose `version` counts the nights.
- `supabase/functions/ops-nightly/index.ts`: authenticates `x-cron-secret`
  and calls the function. No push.
- `supabase/phase20-ops-nightly-cron.sql`: pg_cron + pg_net, 07:10 UTC, secret
  read from Vault.
- `tools/test-ops-signals.js` runs phase 19 against seeded histories (39 → 60
  assertions); `tests/test_rls.py` checks no client can run the refresh.

Departures from the issue, each for a stated reason:

- **"Planned" is inferred from history.** Program schedules live in the app
  (`mc-pm-data.js`), not in this database. A planned day is a weekday trained
  on at least 3 of the last 8 weeks — `mc-bridge.js`'s
  `likelyTrainingDays()` rule, which the owner chose in engine-repair Phase 4
  for programs with no declared rest pattern. Reading the active program's own
  schedule needs it server-side, which is `O3`'s `training.phase` work.
- **Logic in SQL, the Edge Function a wrapper.** The rule is tested by
  executing it in PGlite with no credential; Deno code here has no test
  harness in CI.
- **A lapse is broken by any session,** not only a planned one: training on a
  different day is not a missed week.
- **Days are New York days.** The app has no per-athlete time zone server-side.

Owner steps after merge, in order: apply phase 19; set function secret
`CRON_SECRET` (already set) and add it to Vault as `cron_secret`; deploy
`ops-nightly` with `--no-verify-jwt`; apply phase 20.

Done when: `training.baselines_refreshed` reaches version 7 on 7 consecutive
days (`cron.job_run_details` shows the nights), and the seeded test's rule
fires only on the second miss (it does, in CI).

### `O3` — training state and the Cookbook producer

`training.phase` and `training.week_load` into `ops_state`. Cookbook producers
once it is in production.

## Done when (`O1`)

After the owner applies the migration:

- every new `workout_logs` insert produces exactly one `workout.logged` event
  within 1 minute;
- replays produce no duplicates;
- `tests/test_rls.py` passes, including the new cases.

## Known limits

- An untick deletes the row, so a re-tick is a new row with a new id and so a
  second event for that set. `O2` counts sessions, so this does not reach its
  rule, but anything counting events as sets would need to allow for it.
- Rows inserted before the migration produce no events. There is no backfill.
- If the trigger's write fails, the set is kept and that event is lost.

## Known limits (`O2`)

- A brand-new athlete has no planned days until a weekday reaches 3 sessions
  in 8 weeks, so the rule cannot fire in their first few weeks.
- An athlete who stops for more than 8 weeks drops out of the window, so a
  long lapse is reported once, at its second missed day, and not again.
- Deleted sets (an untick) are deleted rows, so a day whose only set was
  unticked does not count as trained.
