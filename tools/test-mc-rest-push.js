#!/usr/bin/env node
// rest-push-roadmap.md: "10 secs left in your rest". Runs the REAL client
// block from mc-timer.js (sliced from its own marker to the end of the file,
// the part with no DOM of its own) against a fake page, and checks the
// Edge Function's contract by source. The function itself needs Deno and a
// live project; the database half is tests/test_rls.py's.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let failed = 0, passed = 0;
function check(name, ok, detail) {
  if (ok) passed++; else { failed++; console.error('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}

const timer = read('mc-timer.js');
const at = timer.indexOf('// ── REST PUSH');
check('mc-timer.js carries the REST PUSH block', at > 0);
const block = timer.slice(at);

function page(opts) {
  const o = opts || {};
  const docL = {}, winL = {}, calls = [], primes = [];
  const store = Object.assign({}, o.session || {});
  const sb = {
    restPush: (action, delay, c) => { calls.push([action, delay, c]); return Promise.resolve({}); },
    primeRestPush: () => { primes.push(1); return Promise.resolve('t'); }
  };
  const ctx = {
    Date: { now: () => ctx.now },
    now: 1_000_000,
    TMR: { startTime: null, duration: 0 },
    sessionStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    location: { pathname: '/4-Weeks-to-Open-/mm-p1.html', search: '?day=2' },
    document: {
      documentElement: { getAttribute: k => (k === 'data-theme' ? (o.light ? 'light' : null) : null) },
      visibilityState: 'visible',
      addEventListener: (t, cb) => { docL[t] = cb; }
    },
    CustomEvent: function () {}
  };
  ctx.window = { MC_SB: o.noSb ? undefined : sb, addEventListener: (t, cb) => { winL[t] = cb; } };
  ctx.MC_SB = ctx.window.MC_SB;
  vm.createContext(ctx);
  vm.runInContext(block + '\n;this._delay = _mcRestPushDelay;', ctx, { filename: 'mc-timer.js#rest-push' });
  return {
    ctx, calls, primes, store,
    hide() { ctx.document.visibilityState = 'hidden'; docL.visibilitychange(); },
    show() { ctx.document.visibilityState = 'visible'; docL.visibilitychange(); },
    load() { winL.load(); },
    restState(running) { docL['mc:rest-state']({ detail: { running } }); }
  };
}

// The delay rule.
const d = page().ctx._delay;
check('90 s rest, hidden at once: push at 80 s', d(0, 0, 90) === 80000);
check('90 s rest, hidden 30 s in: push in 50 s', d(30000, 0, 90) === 50000);
check('13 s left: still pushed (3 s from now)', d(77000, 0, 90) === 3000);
check('exactly 12 s left: not pushed', d(78000, 0, 90) === null);
check('rest already over: not pushed', d(95000, 0, 90) === null);
check('no rest running: not pushed', d(0, null, 90) === null);
check('zero-length rest: not pushed', d(0, 0, 0) === null);

// Hiding mid-rest schedules; showing again cancels.
let p = page();
p.ctx.TMR.startTime = p.ctx.now; p.ctx.TMR.duration = 120;
p.restState(true);
check('starting a rest caches the auth token while visible', p.primes.length === 1);
p.ctx.now += 20000;
p.hide();
check('hide mid-rest schedules one push', p.calls.length === 1 && p.calls[0][0] === 'schedule', JSON.stringify(p.calls));
check('...10 s before the end', p.calls[0][1] === 90000, String(p.calls[0][1]));
check('...and records it as armed', p.store.mc_rest_push_v1 === '1');
check('...naming the workout page it was armed on', p.calls[0][2] && p.calls[0][2].page === 'mm-p1.html?day=2', JSON.stringify(p.calls[0][2]));
check('...and the dark theme it was resting in', p.calls[0][2].theme === 'dark');
p.show();
check('show cancels it', p.calls.length === 2 && p.calls[1][0] === 'cancel', JSON.stringify(p.calls));
check('...and clears the record', !('mc_rest_push_v1' in p.store));
p.show();
check('a second show with nothing armed sends nothing', p.calls.length === 2);

// A rest begun in Sand names Sand.
p = page({ light: true });
p.ctx.TMR.startTime = p.ctx.now; p.ctx.TMR.duration = 90;
p.hide();
check('a Sand rest names light', p.calls[0][2].theme === 'light');

// No rest: hiding sends nothing.
p = page();
p.hide();
check('hide with no rest running sends nothing', p.calls.length === 0 && !('mc_rest_push_v1' in p.store));
p.show();
check('show with nothing armed sends nothing', p.calls.length === 0);

// Too little left.
p = page();
p.ctx.TMR.startTime = p.ctx.now; p.ctx.TMR.duration = 20;
p.ctx.now += 9000;
p.hide();
check('11 s left at hide: nothing scheduled', p.calls.length === 0);

// A page load in the same tab cancels a push whose rest did not survive.
p = page({ session: { mc_rest_push_v1: '1' } });
check('the load-time cancel waits for load (MC_SB may not exist yet)', p.calls.length === 0);
p.load();
check('load cancels an armed push', p.calls.length === 1 && p.calls[0][0] === 'cancel');
p = page();
p.load();
check('load with nothing armed sends nothing', p.calls.length === 0);

// Signed-out or no MC_SB: no throw, nothing sent.
p = page({ noSb: true });
p.ctx.TMR.startTime = p.ctx.now; p.ctx.TMR.duration = 90;
let threw = false;
try { p.hide(); p.show(); } catch (e) { threw = true; }
check('a page without MC_SB does not throw', !threw);

// The Edge Function's contract, by source.
const fn = read('supabase/functions/rest-push/index.ts');
check('function sends the owner\'s wording', /const BODY = "10 secs left in your rest";/.test(fn));
check('delay is relative (no phone clock trusted)', /delay_ms/.test(fn) && /Date\.now\(\) \+ delay/.test(fn));
check('a hop stays inside the free plan\'s 150 s wall clock', (() => { const m = fn.match(/const HOP_MS = ([\d_]+);/); return m && Number(m[1].replace(/_/g, '')) <= 120000; })());
check('a hop is authorised by the stored token, not the caller', /action === "hop"[\s\S]{0,300}pending\(sb, userId, token\)/.test(fn));
check('only the current token sends (claim by delete)', /\.delete\(\)\s*\n?\s*\.eq\("user_id", userId\)\.eq\("token", token\)/.test(fn));
check('schedule and cancel require a signed-in user', /auth\.getUser\(jwt\)[\s\S]*action === "cancel"[\s\S]*action === "schedule"/.test(fn));
check('background work uses EdgeRuntime.waitUntil', /EdgeRuntime\.waitUntil/.test(fn));
// Fleet audit B-SEC-002: a push goes to every device with pushes on, and a
// subscription the push service no longer knows (404 or 410) is removed.
const pn = read('supabase/functions/push-notify/index.ts');
[['rest-push', fn], ['push-notify', pn]].forEach(([n, src]) => {
  check(n + ' sends to every subscription, not one', !/push_subscriptions[\s\S]{0,200}\.limit\(1\)/.test(src) && /for \(const sub of rows\)/.test(src));
  check(n + ' prunes a 404 as well as a 410', /statusCode === 404 \|\| err\?\.statusCode === 410/.test(src));
});

check('function stores the page and theme it was given', /page, theme, created_at/.test(fn));
check('function forwards page and theme in the push', /url: row\.page[\s\S]{0,40}theme: row\.theme/.test(fn));
const routeSrc = read('mc-push-route.js');
const rx = s => { const m = s.match(/OWN_PAGE = (\/.+\/i);/); return m && m[1]; };
check('function and router accept the same pages', rx(fn) && rx(fn) === rx(routeSrc), rx(fn) + ' vs ' + rx(routeSrc));
const sql23 = read('supabase/phase23-rest-push-page.sql');
check('phase23 adds page and theme', /add column if not exists page\s+text/.test(sql23) && /add column if not exists theme text/.test(sql23));

// mc-appearance.js re-applies the theme after the head boot on workout pages
// (mc-nav.js loads it), so it must honour the push link too.
function appearanceGet(search, stored) {
  const store = Object.assign({}, stored || {});
  const sb = { location: { search }, localStorage: { getItem: k => (k in store ? store[k] : null), setItem() {} },
    document: { documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} }, dispatchEvent() {} },
    matchMedia: () => ({ matches: false }), CustomEvent: function () {} };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(read('mc-appearance.js'), sb, { filename: 'mc-appearance.js' });
  return sb.MC_APPEARANCE.get();
}
check('mc-appearance: a push link to dark beats a stored Sand', appearanceGet('?day=1&from=push&theme=dark', { mc_theme_mode: 'light' }) === 'dark');
check('mc-appearance: without from=push the stored Sand stands', appearanceGet('?theme=dark', { mc_theme_mode: 'light' }) === 'light');

// The table is closed to every client role.
const sql = read('supabase/phase21-rest-push.sql');
check('rest_push has RLS on', /alter table public\.rest_push enable row level security;/.test(sql));
check('rest_push has no policy', !/create policy/i.test(sql));
check('rest_push grants nothing to clients', /revoke all on public\.rest_push from anon, authenticated;/.test(sql));

// The client call survives a page being frozen.
const sbjs = read('mc-supabase.js');
check('restPush is a keepalive fetch', /functions\/v1\/rest-push'[\s\S]{0,80}keepalive: true/.test(sbjs));
check('MC_SB exports restPush and primeRestPush', /primeRestPush: primeRestPush/.test(sbjs) && /restPush: restPush/.test(sbjs));

console.log((failed ? 'FAILED' : 'OK') + '  test-mc-rest-push: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
