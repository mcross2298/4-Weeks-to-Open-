#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-ops-signals.js — supabase/phase18-ops-signals.sql, executed (#421).

   tests/test_rls.py needs a connection to the live database and skips until
   the owner applies the migration, so on its own it would prove nothing about
   a file before it runs on production. This runs the REAL file in PGlite, a
   real Postgres, against a stand-in of the Supabase objects it depends on, so
   RLS, grants and the trigger are all exercised with no credential.

   Needs @electric-sql/pglite on NODE_PATH (verify.yml installs a pinned copy
   into a scratch prefix). It FAILS rather than skips without it: a gate that
   skips for want of a package gets forgotten.

   The stand-in copies workout_logs from phase 9 + phase 12's constraint.

   Phase 19 (ops-signals-roadmap.md O2) runs in a second, fresh database
   below: public.ops_refresh_training() over seeded histories, pinned to a
   fixed "today" so every date in the assertions is hand-computed.

   Phase 22 (O3) runs in a third: public.ops_refresh_training_state() over
   seeded user_sync rows, again with a fixed "today".
   ========================================================================== */
const fs = require('fs');
const path = require('path');

let PGlite;
try { ({ PGlite } = require('@electric-sql/pglite')); }
catch (e) { console.error('test-ops-signals: @electric-sql/pglite is not installed'); process.exit(1); }

const SQL_FILE = path.resolve(__dirname, '../supabase/phase18-ops-signals.sql');
if (!fs.existsSync(SQL_FILE)) { console.error('test-ops-signals: phase18-ops-signals.sql is missing'); process.exit(1); }
const SQL = fs.readFileSync(SQL_FILE, 'utf8');
const SQL19_FILE = path.resolve(__dirname, '../supabase/phase19-ops-baselines.sql');
if (!fs.existsSync(SQL19_FILE)) { console.error('test-ops-signals: phase19-ops-baselines.sql is missing'); process.exit(1); }
const SQL19 = fs.readFileSync(SQL19_FILE, 'utf8');
const SQL22_FILE = path.resolve(__dirname, '../supabase/phase22-ops-training-state.sql');
if (!fs.existsSync(SQL22_FILE)) { console.error('test-ops-signals: phase22-ops-training-state.sql is missing'); process.exit(1); }
const SQL22 = fs.readFileSync(SQL22_FILE, 'utf8');
const ATHLETE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';

const STANDIN = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema auth, public to anon, authenticated, service_role;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant select on auth.users to authenticated, anon;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  insert into auth.users values ('${ATHLETE}'), ('${OTHER}'), ('${ADMIN}');
  create table public.admins (user_id uuid primary key references auth.users(id));
  alter table public.admins enable row level security;
  create policy admins_self on public.admins for select using (user_id = auth.uid());
  grant select on public.admins to authenticated;
  insert into public.admins values ('${ADMIN}');
  create table public.workout_logs (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users on delete cascade,
    session_id text not null, exercise text not null, muscle text,
    set_number int not null, weight_lbs numeric, reps int, rpe text,
    logged_at timestamptz not null default now(), workout_name text, program_id text,
    constraint workout_logs_set_uniq unique (user_id, session_id, exercise, set_number)
  );
  alter table public.workout_logs enable row level security;
  create policy user_rls on public.workout_logs for all
    using (auth.uid() = user_id) with check (auth.uid() = user_id);
  grant all on public.workout_logs to authenticated;
`;

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) pass++; else { fail++; console.error('  ✗ ' + name); } }

(async () => {
  const db = new PGlite();
  await db.exec(STANDIN);
  await db.exec(SQL);
  await db.exec(SQL);   // the header promises a re-run is safe
  ok('the file applies twice without error', true);

  async function as(role, uid, fn) {
    await db.exec(`begin; set local role ${role}; select set_config('request.uid', '${uid || ''}', true);`);
    try { return await fn(); } finally { await db.exec('rollback'); }
  }
  async function refused(role, uid, sql) {
    let threw = false, rows = 0;
    try { await as(role, uid, async () => { rows = (await db.query(sql)).affectedRows || 0; }); }
    catch (e) { threw = true; }
    return threw || rows === 0;
  }
  const logSet = (uid, n, extra) => `insert into public.workout_logs (user_id, session_id, exercise, set_number, weight_lbs, reps)
    values ('${uid}', 's1', 'Bench Press', ${n}, 135, 8) ${extra || ''}`;
  const count = async (w) => (await db.query(`select count(*)::int n from public.ops_events ${w || ''}`)).rows[0].n;

  // ---- the producer ----
  await db.exec(`begin; set local role authenticated; select set_config('request.uid', '${ATHLETE}', true);`);
  await db.exec(logSet(ATHLETE, 1));
  await db.exec(`commit;`);
  ok('an athlete with no write grant on ops_events still produces an event', (await count()) === 1);
  const ev = (await db.query('select * from public.ops_events')).rows[0];
  ok('type is workout.logged', ev.type === 'workout.logged');
  ok('source_app is training', ev.source_app === 'training');
  ok('status starts new', ev.status === 'new');
  ok('correlation_id is the session', ev.correlation_id === 's1');
  ok('user_id is the athlete', ev.user_id === ATHLETE);
  ok('idempotency_key is the log id', /^workout_logs:\d+$/.test(ev.idempotency_key));
  ok('the payload carries no load, reps or exercise name',
    Object.keys(ev.payload).sort().join() === 'log_id,program_id,session_id,set_number');

  await db.exec(logSet(ATHLETE, 1, `on conflict on constraint workout_logs_set_uniq do update set reps = 9`));
  ok('re-checking a set through the upsert makes no second event', (await count()) === 1);

  await db.exec(`insert into public.ops_events (source_app, type, idempotency_key) values ('training', 'workout.logged', 'dup')
                 on conflict (idempotency_key) do nothing;
                 insert into public.ops_events (source_app, type, idempotency_key) values ('training', 'workout.logged', 'dup')
                 on conflict (idempotency_key) do nothing;`);
  ok('a replayed idempotency_key is one row', (await count(`where idempotency_key = 'dup'`)) === 1);
  await db.exec(`delete from public.ops_events where idempotency_key = 'dup'`);

  await db.exec(logSet(ATHLETE, 2)); await db.exec(logSet(ATHLETE, 3));
  ok('every new set is exactly one event', (await count()) === 3);

  // ---- the producer can never cost a set ----
  await db.exec(`alter table public.ops_events add constraint force_fail check (false) not valid`);
  let lost = false;
  try { await db.exec(logSet(ATHLETE, 4)); } catch (e) { lost = true; }
  ok('a failure inside the producer does not fail the workout_logs insert', !lost);
  ok('...and the set is saved', (await db.query(`select 1 from public.workout_logs where set_number = 4`)).rows.length === 1);
  await db.exec(`alter table public.ops_events drop constraint force_fail`);

  // ---- ops_state ----
  await db.exec(`insert into public.ops_state (key, owner_app) values ('training.phase', 'training')`);
  await db.exec(`update public.ops_state set value = '{"a":1}' where key = 'training.phase'`);
  const st = (await db.query(`select * from public.ops_state`)).rows[0];
  ok('an update moves version', Number(st.version) === 2);
  let stolen = false;
  try { await db.exec(`update public.ops_state set owner_app = 'cookbook' where key = 'training.phase'`); } catch (e) { stolen = true; }
  ok('a key cannot change owning app', stolen);

  await db.exec(`insert into public.metric_baselines (user_id, metric, window_days, center, spread, n)
                 values ('${ATHLETE}', 'sessions_per_week', 28, 4, 1, 4)`);

  // ---- cross-user attacks ----
  for (const t of ['ops_events', 'ops_state', 'metric_baselines']) {
    for (const [who, role, uid] of [['another athlete', 'authenticated', OTHER], ['the row\'s own athlete', 'authenticated', ATHLETE]]) {
      const n = await as(role, uid, async () => (await db.query(`select count(*)::int n from public.${t}`)).rows[0].n);
      ok(`${who} reads nothing from ${t}`, n === 0);
    }
    let anonDenied = false;
    try { await as('anon', '', () => db.query(`select count(*) from public.${t}`)); } catch (e) { anonDenied = true; }
    ok(`anon has no access to ${t}`, anonDenied);
    const n = await as('authenticated', ADMIN, async () => (await db.query(`select count(*)::int n from public.${t}`)).rows[0].n);
    ok(`an admin reads ${t}`, n > 0);
    ok(`no client may delete from ${t}`, await refused('authenticated', ADMIN, `delete from public.${t}`));
  }
  ok('no client may forge an event', await refused('authenticated', ATHLETE,
    `insert into public.ops_events (source_app, type, idempotency_key) values ('training', 'workout.logged', 'x')`));
  ok('not even an admin may mark an event handled from a client', await refused('authenticated', ADMIN,
    `update public.ops_events set status = 'handled'`));
  ok('no client may write ops_state', await refused('authenticated', ADMIN,
    `insert into public.ops_state (key, owner_app) values ('k', 'training')`));
  ok('no client may write a baseline', await refused('authenticated', ATHLETE,
    `update public.metric_baselines set center = 0`));
  // Not "does calling it throw": a trigger function always refuses a direct
  // call, grant or no grant, so that assertion could not fail.
  for (const role of ['anon', 'authenticated']) {
    const r = await db.query(`select has_function_privilege('${role}', 'public.ops_workout_logged()', 'execute') p`);
    ok(`${role} holds no EXECUTE on the producer`, r.rows[0].p === false);
  }

  // ---- account deletion stays complete (phase 13) ----
  await db.exec(`delete from auth.users where id = '${ATHLETE}'`);
  ok('deleting the account removes its events', (await count(`where user_id = '${ATHLETE}'`)) === 0);
  ok('deleting the account removes its baselines',
    (await db.query(`select count(*)::int n from public.metric_baselines`)).rows[0].n === 0);

  await db.close();
  await phase19();
  await phase22();

  console.log(fail ? `\ntest-ops-signals: ${fail} FAILED of ${pass + fail}` : `test-ops-signals: all ${pass} assertions passed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('test-ops-signals: ' + (e.stack || e)); process.exit(1); });

// ---------------------------------------------------------------------------
// Phase 19 — baselines and the missed-session rule.
//
// Calendar (America/New_York): 2026-11-30 is a Monday. Each athlete trains
// Mon/Wed/Fri for the 8 weeks before the window's end unless noted. "today"
// is passed explicitly, so the window is the 56 days ending the day before.
// ---------------------------------------------------------------------------
async function phase19() {
  const A = ATHLETE, B = OTHER, C = '44444444-4444-4444-8444-444444444444', D = '55555555-5555-4555-8555-555555555555';
  const db = new PGlite();
  await db.exec(STANDIN);
  await db.exec(`insert into auth.users values ('${C}'), ('${D}')`);
  await db.exec(SQL);
  await db.exec(SQL19);
  await db.exec(SQL19);
  ok('phase 19 applies twice without error', true);

  const day = (iso) => new Date(iso + 'T12:00:00Z');
  const iso = (d) => d.toISOString().slice(0, 10);
  // Mon/Wed/Fri from 2026-10-05 (a Monday) through 2026-11-27 (a Friday).
  const mwf = [];
  for (let d = day('2026-10-05'); d <= day('2026-11-27'); d = new Date(+d + 86400000)) {
    if ([1, 3, 5].includes(d.getUTCDay())) mwf.push(iso(d));
  }
  let seq = 0;
  const logAt = async (uid, ts) => db.exec(`insert into public.workout_logs (user_id, session_id, exercise, set_number, logged_at)
      values ('${uid}', 's${++seq}', 'Bench Press', 1, timestamp '${ts}' at time zone 'America/New_York')`);
  // Times are New York wall-clock times. A fixed '-05' offset would be wrong
  // before 1 November (EDT), and put an 11pm October set on the next day.
  // A: also trained Mon 11-30 and Wed 12-02 — nothing missed — plus one
  // stray Saturday, which one session does not make a planned day.
  for (const d of mwf.concat(['2026-11-30', '2026-12-02', '2026-11-14'])) await logAt(A, d + ' 12:00');
  // B: missed Mon 11-30 and Wed 12-02 (two planned days in a row).
  for (const d of mwf) await logAt(B, d + ' 12:00');
  // C: same misses as B, but every session is at 11pm New York time, which is
  // the next day in UTC.
  for (const d of mwf) await logAt(C, d + ' 23:00');
  // F: same misses as B, but trained on Tue 12-01, an unplanned day.
  const F = '77777777-7777-4777-8777-777777777777';
  await db.exec(`insert into auth.users values ('${F}')`);
  for (const d of mwf.concat(['2026-12-01'])) await logAt(F, d + ' 12:00');
  // D: last session in September — outside the window.
  await logAt(D, '2026-09-01 12:00');

  const run = async (today) => (await db.query(`select public.ops_refresh_training('${today}'::date) r`)).rows[0].r;
  const missed = async (uid) => (await db.query(
    `select * from public.ops_events where type = 'training.sessions_missed' and user_id = '${uid}' order by id`)).rows;
  const base = async (uid, metric) => (await db.query(
    `select center::float c, spread::float s, n from public.metric_baselines where user_id = '${uid}' and metric = '${metric}' and window_days = 56`)).rows[0];

  // today = Tue 12-01: window ends Mon 11-30. Every athlete but A missed one
  // planned day — the first miss writes nothing.
  let r = await run('2026-12-01');
  ok('the refresh reports the athletes it read (D is out of window)', r.athletes === 4);
  ok('a first missed planned day writes no event', (await missed(B)).length === 0);
  const spw = await base(A, 'sessions_per_week');
  ok('sessions_per_week: median 3, MAD 0, over 8 weeks (one 4-session week)', spw && spw.c === 3 && spw.s === 0 && spw.n === 8);
  ok('planned_sessions_per_week: 3 inferred weekdays (a one-off Saturday is not planned)', (await base(A, 'planned_sessions_per_week')).c === 3);
  ok('planned_adherence: median 1 for a perfect record', (await base(A, 'planned_adherence')).c === 1);
  ok('an athlete with no session in the window gets no baseline', !(await base(D, 'sessions_per_week')));

  // today = Thu 12-03: window ends Wed 12-02.
  r = await run('2026-12-03');
  const evB = await missed(B);
  ok('the second missed planned day writes one event', evB.length === 1 && r.events >= 1);
  ok('the event dates the lapse from its first missed day',
     evB[0] && evB[0].payload.first_missed === '2026-11-30' && evB[0].payload.last_missed === '2026-12-02' && evB[0].payload.missed === 2);
  ok('the event names the inferred plan and its source',
     evB[0] && JSON.stringify(evB[0].payload.planned_weekdays) === '[1,3,5]' && evB[0].payload.planned_source === 'history');
  ok('the event carries no load, reps or exercise', evB[0] && !/Bench|weight|reps/.test(JSON.stringify(evB[0].payload)));
  ok('no event for an athlete who trained', (await missed(A)).length === 0);
  ok('an off-day session in between is not a lapse', (await missed(F)).length === 0);
  const evC = await missed(C);
  ok('days are New York days (an 11pm Monday set is Monday, not Tuesday)',
     evC.length === 1 && JSON.stringify(evC[0].payload.planned_weekdays) === '[1,3,5]');

  // Re-running, and later nights of the same lapse, add nothing.
  await run('2026-12-03');
  await run('2026-12-04');
  r = await run('2026-12-05');   // Fri 12-04 missed too: a third miss, same lapse
  ok('a re-run and later nights of the same lapse add no event', (await missed(B)).length === 1);

  // A skipped night still catches a lapse: E's first run sees three misses.
  const E = '66666666-6666-4666-8666-666666666666';
  await db.exec(`insert into auth.users values ('${E}')`);
  for (const d of mwf) await logAt(E, d + ' 12:00');
  await run('2026-12-05');
  const evE = await missed(E);
  ok('a lapse first seen at its third miss is still reported once', evE.length === 1 && evE[0].payload.missed === 3);

  // A session ends the lapse; the next two misses are a new lapse, a new event.
  await logAt(B, '2026-12-07 12:00');                     // Mon 12-07
  await run('2026-12-12');                                      // missed Wed 12-09, Fri 12-11
  const evB2 = await missed(B);
  ok('after a session, a new lapse is a new event', evB2.length === 2 && evB2[1].payload.first_missed === '2026-12-09');

  const st = (await db.query(`select * from public.ops_state where key = 'training.baselines_refreshed'`)).rows[0];
  ok('each run stamps ops_state, so its version counts the nights', st && Number(st.version) === 7 && st.owner_app === 'training');

  for (const role of ['anon', 'authenticated']) {
    const q = await db.query(`select has_function_privilege('${role}', 'public.ops_refresh_training(date, text)', 'execute') p`);
    ok(`${role} cannot run the refresh`, q.rows[0].p === false);
  }
  const sr = await db.query(`select has_function_privilege('service_role', 'public.ops_refresh_training(date, text)', 'execute') p`);
  ok('the service role (the Edge Function) can run the refresh', sr.rows[0].p === true);

  await db.close();
}

// ---------------------------------------------------------------------------
// Phase 22 — training state in ops_state. today = Sun 2026-12-06.
// ---------------------------------------------------------------------------
async function phase22() {
  const A = ATHLETE, B = OTHER, C = '44444444-4444-4444-8444-444444444444',
        D = '55555555-5555-4555-8555-555555555555', E = '66666666-6666-4666-8666-666666666666';
  const db = new PGlite();
  await db.exec(STANDIN);
  await db.exec(`insert into auth.users values ('${C}'), ('${D}'), ('${E}')`);
  await db.exec(`create table public.user_sync (
      user_id uuid not null references auth.users on delete cascade, store_key text not null,
      data jsonb, updated_at timestamptz default now(), device_id text, primary key (user_id, store_key))`);
  await db.exec(SQL);
  await db.exec(SQL19);
  await db.exec(SQL22);
  await db.exec(SQL22);
  ok('phase 22 applies twice without error', true);

  const put = (uid, key, data) => db.query(
    `insert into public.user_sync (user_id, store_key, data) values ($1, $2, $3::jsonb)
     on conflict (user_id, store_key) do update set data = excluded.data`, [uid, key, JSON.stringify(data)]);
  const NOW = Date.parse('2026-12-06T15:00:00Z');
  const run = async () => (await db.query(`select public.ops_refresh_training_state('2026-12-06'::date) r`)).rows[0].r;
  const st = async (kind, uid) => (await db.query(`select * from public.ops_state where key = $1`, [`training.${kind}:${uid}`])).rows[0];

  // A: 6-week block, 7 per week, rest 6/7. Days 1-5 and 8-9 done; no cursor,
  // so the current day is the first incomplete training day, 10 (week 2).
  const done = {}; for (const d of [1, 2, 3, 4, 5, 8, 9]) done[d] = { ts: NOW };
  await put(A, 'mc_active_prog', { id: 'ss', name: 'Strength & Supersets', startedAt: '2026-11-23T14:00:00.000Z' });
  await put(A, 'mc_program_progress_v1', { ss: { weeks: 6, perWeek: 7, rest: [6, 7], completed: done, ts: NOW } });
  await put(A, 'mc_plan_targets_v1', {
    'cat-strength|bench': { w: 185, status: 'progress', why: 'x', ts: NOW - 86400000 },
    'cat-strength|row':   { w: 135, status: 'repeat',   why: 'x', ts: NOW - 2 * 86400000 },
    'cat-strength|squat': { w: 225, status: 'progress', why: 'x', ts: NOW - 3 * 86400000 },
    'cat-strength|old':   { w: 95,  status: 'hold',     why: 'x', ts: NOW - 30 * 86400000 },
  });
  // B: a cursor inside the block wins (day 15 = week 3, day 1).
  await put(B, 'mc_active_prog', { id: 'ss', startedAt: '2026-11-01T00:00:00Z' });
  await put(B, 'mc_program_progress_v1', { ss: { weeks: 6, perWeek: 7, rest: [6, 7], completed: {}, cursor: 15 } });
  // C: no progress record for the active program: weeks from startedAt.
  // Started Mon 11-23, so Sun 12-06 is week 2 (from Mon 11-30); two sets on
  // Tue 12-01 and one on Thu 12-03 are two training days.
  await put(C, 'mc_active_prog', { id: 'pmc', startedAt: '2026-11-23T13:00:00Z' });
  await put(C, 'mc_program_progress_v1', { ss: { weeks: 6, perWeek: 7, completed: {} } });
  for (const [sn, ts] of [[1, '2026-12-01 12:00'], [2, '2026-12-01 12:05'], [3, '2026-12-03 18:00'], [4, '2026-11-27 12:00']]) {
    await db.exec(`insert into public.workout_logs (user_id, session_id, exercise, set_number, logged_at)
      values ('${C}', 's${sn}', 'Bench Press', ${sn}, timestamp '${ts}' at time zone 'America/New_York')`);
  }
  // D: a custom program whose id is not id-shaped, and nothing else.
  await put(D, 'mc_active_prog', { id: 'My Heavy Week!', name: 'My Heavy Week!' });
  // E: no active program row at all — no state.

  let r = await run();
  ok('the refresh reads every athlete with an active-program row', r.athletes === 4);
  const pa = await st('phase', A), la = await st('week_load', A);
  ok('phase: first incomplete training day, from progress', pa && pa.value.day === 10 && pa.value.week === 2 && pa.value.weeks === 6 && pa.value.source === 'progress');
  ok('phase: program id and start date', pa.value.program_id === 'ss' && pa.value.started_at === '2026-11-23');
  ok('week_load: 5 planned days, 2 done this week', la.value.planned_days === 5 && la.value.done_days === 2 && la.value.week === 2);
  ok('week_load: suggestions in the last 7 days, by status (a 30-day-old one is out)',
     la.value.targets_7d.progress === 2 && la.value.targets_7d.repeat === 1 && Object.keys(la.value.targets_7d).length === 2);
  ok('state is owned by training and tied to the athlete', pa.owner_app === 'training' && pa.user_id === A);
  ok('no weight reaches ops_state', !/185|135|225|Strength/.test(JSON.stringify(pa.value) + JSON.stringify(la.value)));
  const pb = await st('phase', B);
  ok('a cursor inside the block wins (day 15 is week 3)', pb.value.day === 15 && pb.value.week === 3);
  const pc = await st('phase', C), lc = await st('week_load', C);
  ok('no progress record: week from startedAt', pc.value.source === 'started_at' && pc.value.week === 2 && pc.value.weeks === null && pc.value.day === null);
  ok('no progress record: done days are New York days with a set this week', lc.value.done_days === 2 && lc.value.planned_days === null);
  const pd = await st('phase', D);
  ok('a program id that is not id-shaped is not stored', pd && pd.value.program_id === null && pd.value.source === null);
  ok('no active program row, no state', !(await st('phase', E)));

  r = await run();
  ok('an unchanged value is not rewritten', r.changed === 0 && Number((await st('phase', A)).version) === 1);
  await put(A, 'mc_program_progress_v1', { ss: { weeks: 6, perWeek: 7, rest: [6, 7], completed: Object.assign({ 10: { ts: NOW } }, done), ts: NOW } });
  r = await run();
  const pa2 = await st('phase', A);
  ok('a completed day moves the phase on, and its version', pa2.value.day === 11 && Number(pa2.version) === 2 && r.changed === 2);

  // Malformed stores degrade to nulls instead of failing the run.
  await put(B, 'mc_program_progress_v1', { ss: { weeks: 'six', perWeek: 'x', cursor: 'y', completed: [] } });
  await put(C, 'mc_active_prog', 'pmc');
  let threw = false; try { await run(); } catch (e) { threw = true; }
  ok('malformed stores do not fail the refresh', !threw);
  ok('...and a non-object active program records no program', (await st('phase', C)).value.program_id === null);

  await db.exec(`delete from auth.users where id = '${A}'`);
  ok('deleting the account removes its state',
     (await db.query(`select count(*)::int n from public.ops_state where user_id = '${A}'`)).rows[0].n === 0);

  for (const role of ['anon', 'authenticated']) {
    const q = await db.query(`select has_function_privilege('${role}', 'public.ops_refresh_training_state(date, text)', 'execute') p`);
    ok(`${role} cannot run the state refresh`, q.rows[0].p === false);
  }
  const sr = await db.query(`select has_function_privilege('service_role', 'public.ops_refresh_training_state(date, text)', 'execute') p`);
  ok('the service role can run the state refresh', sr.rows[0].p === true);

  await db.close();
}
