#!/usr/bin/env node
/*
  test-sql-replay.js — rebuild the database from the repo's own SQL, in a real
  Postgres (PGlite), and hold every public table to row-level security.

  Fleet audit B-DB-002 / B-SEC-001 (2026-12-12). RLS on `admins` and its
  read policy existed only in the live dashboard: replaying the repo's SQL gave
  an `admins` table with no RLS, so any signed-in user could insert themselves
  and pass every admin policy. tests/test_rls.py would have said so, but it
  needs a live database URL and skips (green) without one, so it never ran in
  CI. This gate needs no credential: it builds the schema from supabase/*.sql
  on a Supabase stand-in that grants ALL to anon/authenticated by default, as
  Supabase does, and asserts:
    1. every table in public has relrowsecurity,
    2. an ordinary signed-in user cannot add a row to admins,
    3. anon cannot read the admin list.
  Files that need server-only extensions (pg_cron, pg_net, vault) are skipped
  by name; they create no tables.

  Needs @electric-sql/pglite on NODE_PATH (verify.yml installs a pinned copy).
*/
'use strict';
const fs = require('fs');
const path = require('path');
let PGlite;
try { ({ PGlite } = require('@electric-sql/pglite')); }
catch (e) { console.error('test-sql-replay: @electric-sql/pglite is not installed'); process.exit(1); }
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');   // foods.sql's search index
const fresh = () => new PGlite({ extensions: { pg_trgm } });

const DIR = path.resolve(__dirname, '../supabase');
// Server-only: scheduling and HTTP from inside Postgres. No tables.
// apply-pm-backend.sql is the one-shot consolidated form of schema.sql plus
// phases 4-7 (a fresh project runs it INSTEAD of those); it is replayed on its
// own below, so both paths are held to the same rules.
const SKIP = new Set(['phase20-ops-nightly-cron.sql', 'apply-pm-backend.sql']);
// Written but NOT yet applied to the live project. Replayed after the live-
// policy comparison (live-policies.json describes live, not the plan), then
// held to its own checks below. Once the owner applies one: take it out of
// this list and update live-policies.json in the same change.
const PENDING = ['advisor-tidy.sql'];
// Base schema first, then the numbered phases in numeric order, then the
// unnumbered add-ons, then the hardening passes: policies, then grants.
function order(files) {
  const num = f => { const m = /^phase(\d+)/.exec(f); return m ? parseInt(m[1], 10) : null; };
  const first = ['schema.sql', 'daily-health.sql', 'foods.sql'];
  const last = ['rls-perf-hardening.sql', 'grants-hardening.sql'];
  const phases = files.filter(f => num(f) != null).sort((a, b) => num(a) - num(b) || a.localeCompare(b));
  const rest = files.filter(f => num(f) == null && !first.includes(f) && !last.includes(f)).sort();
  return first.filter(f => files.includes(f)).concat(phases, rest, last.filter(f => files.includes(f)));
}

const USER = '44444444-4444-4444-8444-444444444444';
const STANDIN = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create role supabase_admin nologin;
  create schema auth; create schema extensions;
  grant usage on schema auth, public to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.role', true), '')::text $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  grant select on auth.users to authenticated, anon;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  insert into auth.users values ('${USER}', 'someone@example.invalid');
`;

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) pass++; else { fail++; console.error('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
}

(async () => {
  const db = fresh();
  await db.exec(STANDIN);
  const files = order(fs.readdirSync(DIR).filter(f => f.endsWith('.sql') && !SKIP.has(f) && !PENDING.includes(f)));
  for (const f of files) {
    try { await db.exec(fs.readFileSync(path.join(DIR, f), 'utf8')); }
    catch (e) { ok(f + ' replays cleanly', false, e.message); try { await db.exec('rollback'); } catch (_) {} }
  }
  const noRls = (await db.query(`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`)).rows.map(r => r.relname);
  ok('every public table has row-level security', noRls.length === 0, noRls.join(', '));

  // Fleet audit B-DB-003: the replay must give the LIVE policy set, not just
  // "RLS on". supabase/live-policies.json is read from the live project's
  // pg_policies (table|policy|command); a policy made in the dashboard and
  // never written back, or one the repo drops that live still has, fails here.
  const want = JSON.parse(fs.readFileSync(path.join(DIR, 'live-policies.json'), 'utf8')).policies;
  const got = (await db.query(`select tablename || '|' || policyname || '|' || cmd as k
    from pg_policies where schemaname = 'public' order by 1`)).rows.map(r => r.k);
  const missing = want.filter(k => !got.includes(k)), extra = got.filter(k => !want.includes(k));
  ok('the replay builds every live policy', missing.length === 0, 'missing: ' + missing.join(', '));
  ok('the replay builds no policy live does not have', extra.length === 0, 'extra: ' + extra.join(', '));

  // B-DB-003: the live-only objects now in supabase/live-parity.sql.
  const trg = (await db.query(`select 1 from pg_trigger where tgname = 'daily_health_updated_at'`)).rows.length;
  ok('daily_health keeps updated_at current (daily_health_updated_at trigger)', trg === 1);
  await db.exec('create table public.__rls_probe (id int)');
  const probe = (await db.query(`select relrowsecurity from pg_class where oid = 'public.__rls_probe'::regclass`)).rows[0];
  ok('a new public table gets row-level security on its own (ensure_rls)', !!(probe && probe.relrowsecurity));
  await db.exec('drop table public.__rls_probe');

  async function as(role, uid, sql) {
    await db.exec('begin');
    try {
      await db.exec(`set local role ${role}`);
      await db.exec(`select set_config('request.jwt.claim.sub', '${uid || ''}', true)`);
      await db.exec(`select set_config('request.jwt.claim.role', '${role}', true)`);
      const r = await db.query(sql);
      await db.exec('rollback');
      return { ok: true, r };
    } catch (e) { await db.exec('rollback'); return { ok: false, e }; }
  }
  const ins = await as('authenticated', USER, `insert into public.admins (user_id) values ('${USER}')`);
  ok('a signed-in user cannot make themselves an admin', !ins.ok, 'the insert succeeded');
  const read = await as('anon', null, `select count(*)::int as n from public.admins`);
  ok('anon cannot read the admin list', !read.ok || read.r.rows[0].n === 0, read.ok ? 'rows visible' : '');

  // Fleet audit B-SB-009: advisor-tidy.sql merges pm_clients' and testers'
  // two permissive SELECT policies into one each. The same questions are
  // asked before and after it, and every answer must match.
  const PM = '11111111-1111-4111-8111-111111111111', PM2 = '22222222-2222-4222-8222-222222222222';
  const CLIENT = '33333333-3333-4333-8333-333333333333', OTHER = '55555555-5555-4555-8555-555555555555';
  await db.exec(`insert into auth.users values ('${PM}', 'pm@example.invalid'), ('${PM2}', 'pm2@example.invalid'),
    ('${CLIENT}', 'client@example.invalid'), ('${OTHER}', 'other@example.invalid');
    insert into public.admins (user_id) values ('${PM}'), ('${PM2}');
    insert into public.pm_clients (pm_user_id, client_user_id, client_email) values ('${PM}', '${CLIENT}', 'client@example.invalid');
    insert into public.testers (user_id) values ('${CLIENT}');`);
  const n = r => (r.ok ? 'rows:' + r.r.rows[0].n : 'refused');
  const w = r => (r.ok ? 'done:' + (r.r.affectedRows ?? 0) : 'refused');
  const ACCESS = [
    ['the PM reads their roster', () => as('authenticated', PM, `select count(*)::int n from public.pm_clients`), n],
    ['another PM reads none of it', () => as('authenticated', PM2, `select count(*)::int n from public.pm_clients`), n],
    ['the client reads their own row', () => as('authenticated', CLIENT, `select count(*)::int n from public.pm_clients`), n],
    ['anyone else reads no roster row', () => as('authenticated', OTHER, `select count(*)::int n from public.pm_clients`), n],
    ['anon reads no roster row', () => as('anon', null, `select count(*)::int n from public.pm_clients`), n],
    ['the PM adds a client', () => as('authenticated', PM, `insert into public.pm_clients (pm_user_id, client_user_id, client_email) values ('${PM}', '${OTHER}', 'o@example.invalid')`), w],
    ['a PM cannot add to another PM\'s roster', () => as('authenticated', PM2, `insert into public.pm_clients (pm_user_id, client_user_id, client_email) values ('${PM}', '${OTHER}', 'o@example.invalid')`), w],
    ['the client cannot add a roster row', () => as('authenticated', CLIENT, `insert into public.pm_clients (pm_user_id, client_user_id, client_email) values ('${CLIENT}', '${OTHER}', 'o@example.invalid')`), w],
    ['the client cannot edit their row', () => as('authenticated', CLIENT, `update public.pm_clients set notes = 'x'`), w],
    ['the PM edits their roster', () => as('authenticated', PM, `update public.pm_clients set notes = 'x'`), w],
    ['another PM edits nothing', () => as('authenticated', PM2, `update public.pm_clients set notes = 'x'`), w],
    ['the client cannot delete their row', () => as('authenticated', CLIENT, `delete from public.pm_clients`), w],
    ['the PM deletes from their roster', () => as('authenticated', PM, `delete from public.pm_clients`), w],
    ['a tester reads their own tester row', () => as('authenticated', CLIENT, `select count(*)::int n from public.testers`), n],
    ['a non-tester reads no tester row', () => as('authenticated', OTHER, `select count(*)::int n from public.testers`), n],
    ['an admin reads the tester list', () => as('authenticated', PM, `select count(*)::int n from public.testers`), n],
    ['anon reads no tester row', () => as('anon', null, `select count(*)::int n from public.testers`), n],
    ['a user cannot make themselves a tester', () => as('authenticated', OTHER, `insert into public.testers (user_id) values ('${OTHER}')`), w],
    ['an admin adds a tester', () => as('authenticated', PM, `insert into public.testers (user_id) values ('${OTHER}')`), w],
    ['a tester cannot remove themselves', () => as('authenticated', CLIENT, `delete from public.testers`), w],
    ['an admin removes testers', () => as('authenticated', PM, `delete from public.testers`), w],
  ];
  const ask = async () => { const out = []; for (const [, q, f] of ACCESS) out.push(f(await q())); return out; };
  const before = await ask();
  for (const f of PENDING) {
    try { await db.exec(fs.readFileSync(path.join(DIR, f), 'utf8')); }
    catch (e) { ok(f + ' (pending) replays cleanly', false, e.message); try { await db.exec('rollback'); } catch (_) {} }
  }
  const after = await ask();
  ACCESS.forEach(([name], i) => ok(`advisor-tidy.sql keeps access the same: ${name}`, before[i] === after[i], before[i] + ' before, ' + after[i] + ' after'));
  const dupes = (await db.query(`select tablename, cmd, count(*)::int n from pg_policies
     where schemaname = 'public' and tablename in ('pm_clients', 'testers') and permissive = 'PERMISSIVE'
     group by 1, 2 having count(*) > 1`)).rows;
  const allPol = (await db.query(`select tablename, cmd from pg_policies where schemaname = 'public' and tablename in ('pm_clients', 'testers')`)).rows;
  const perCmd = {};
  for (const r of allPol) for (const c of (r.cmd === 'ALL' ? ['SELECT', 'INSERT', 'UPDATE', 'DELETE'] : [r.cmd])) {
    const k = r.tablename + ':' + c; perCmd[k] = (perCmd[k] || 0) + 1; }
  const multi = Object.entries(perCmd).filter(([, v]) => v > 1).map(([k]) => k);
  ok('pm_clients and testers have one permissive policy per command (B-SB-009)', !dupes.length && !multi.length, multi.join(', '));
  const dupIdx = (await db.query(`select 1 from pg_indexes where schemaname = 'public' and indexname = 'foods_barcode_idx'`)).rows.length;
  ok('foods has no second index on barcode beside its unique key', dupIdx === 0);
  await db.exec(`delete from public.pm_clients; delete from public.testers; delete from public.admins;
    delete from auth.users where id in ('${PM}', '${PM2}', '${CLIENT}', '${OTHER}')`);

  // Fleet audit A-DB-010 / FLEET-SB-007: grants match the policies.
  const CATALOG = ['foods', 'naming_overrides', 'program_overrides', 'published_exercises', 'published_programs'];
  const anonGrants = (await db.query(`select table_name || ':' || privilege_type as k
    from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public' order by 1`)).rows.map(r => r.k);
  const anonBad = anonGrants.filter(k => { const [t, p] = k.split(':'); return !(CATALOG.includes(t) && p === 'SELECT'); });
  ok('anon holds only SELECT, and only on the five catalog tables', anonBad.length === 0, anonBad.join(', '));
  const anonMissing = CATALOG.filter(t => !anonGrants.includes(t + ':SELECT'));
  ok('signed-out pages can still read every catalog table', anonMissing.length === 0, anonMissing.join(', '));
  const authBad = (await db.query(`select table_name || ':' || privilege_type as k
    from information_schema.role_table_grants
   where grantee = 'authenticated' and table_schema = 'public'
     and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER') order by 1`)).rows.map(r => r.k);
  ok('authenticated holds no TRUNCATE, REFERENCES or TRIGGER', authBad.length === 0, authBad.join(', '));
  const trunc = await as('anon', null, `truncate public.workout_logs`);
  ok('anon cannot truncate a user table', !trunc.ok, 'the truncate succeeded');
  const cat = await as('anon', null, `select count(*)::int as n from public.published_programs`);
  ok('anon can still read published programs', cat.ok, cat.ok ? '' : cat.e.message);
  await db.exec('create table public.__grant_probe (id int)');
  const probeG = (await db.query(`select count(*)::int as n from information_schema.role_table_grants
    where table_name = '__grant_probe' and (grantee = 'anon' or (grantee = 'authenticated' and privilege_type = 'TRUNCATE'))`)).rows[0].n;
  ok('a new table gets no anon grant and no authenticated TRUNCATE', probeG === 0, probeG + ' grants');
  await db.exec('drop table public.__grant_probe');

  // The consolidated script, on a fresh stand-in.
  const db2 = fresh();
  await db2.exec(STANDIN);
  try { await db2.exec(fs.readFileSync(path.join(DIR, 'apply-pm-backend.sql'), 'utf8')); }
  catch (e) { ok('apply-pm-backend.sql replays cleanly', false, e.message); }
  const noRls2 = (await db2.query(`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`)).rows.map(r => r.relname);
  ok('apply-pm-backend.sql: every table it creates has row-level security', noRls2.length === 0, noRls2.join(', '));

  if (fail) { console.error(`\ntest-sql-replay: ${pass} passed, ${fail} FAILED (${files.length} files)`); process.exit(1); }
  console.log(`test-sql-replay: all ${pass} assertions passed (${files.length} SQL files replayed)`);
})().catch(e => { console.error('test-sql-replay:', e); process.exit(1); });
