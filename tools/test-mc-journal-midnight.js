#!/usr/bin/env node
'use strict';
/* tools/test-mc-journal-midnight.js — fleet audit B-ENG-008

   The crash journal (mc-setlog.js replayJournal, R1 step 9) replayed today's
   records only, so a set ticked at 23:58 whose localStorage write was lost
   was gone for good if the app was next opened after midnight: the record
   was dated yesterday, read as stale and deleted. A late session is exactly
   when an athlete puts the phone away mid-workout.

   Clock pinned with Playwright, America/New_York:
     LATE     tick at 23:58, lose mc_setlog_v1, reopen at 00:01 the next day:
              the set is back under yesterday's session, and still ticked,
              because the workout is still open. Not ticked the next morning.
     ONE      (#571) a workout that runs past midnight is one workout, filed
              on the day it began: Finish banks every set, and the next set
              after Finish is the new day's. DISCARD takes the early sets back.
              GAP: 3 hours without a set ends it. AUTO: Home banks it once.
     NEWER    a session already logged today for the same lift is not buried:
              yesterday's record goes in beneath it, not on top.
     OLD      a record two days old is still dropped (and deleted).

   Usage: node tools/test-mc-journal-midnight.js http://localhost:8080
*/
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const EXE = process.env.MC_CHROMIUM || undefined;
const BLOCK = /fonts\.(googleapis|gstatic)\.com|supabase\.co|jsdelivr/;
const PAGE = '/mm-p1.html?day=1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(ok, name, detail) {
  if (ok) { pass++; console.log('  ok    ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '  — ' + detail : '')); }
}
const at = (s) => new Date(s);
const rowAt = (p, n) => p.locator('.ex-card').first().locator('.mcl-row').nth(n || 0);
async function tick(p, n) {
  const row = rowAt(p, n), inp = row.locator('input');
  await inp.nth(0).fill('135'); await inp.nth(1).fill('5');
  await row.locator('.mcl-ck').click();
  await sleep(400);                                   // the journal write is async
}
const sessions = (p) => p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('mc_setlog_v1') || '{}');
  const out = {};
  Object.keys(s).forEach((k) => { out[k] = (s[k] || []).map((x) => ({ d: x.d, n: x && x.sets ? Object.keys(x.sets).length : 0 })); });
  return out;
});
// The rest of the first exercise: a finished one is what marks a workout in progress.
async function rest(p) {
  const n = await p.locator('.ex-card').first().locator('.mcl-row').count();
  for (let i = 1; i < n; i++) await tick(p, i);
  await sleep(700);
  return n;
}
const done = (p) => p.evaluate(() => document.querySelectorAll('.mcl-ck.done').length);
const saved = (p) => p.evaluate(() => {
  const j = (k, d) => JSON.parse(localStorage.getItem(k) || d);
  return { log: j('mc_workout_log_v1', '[]').map((e) => ({ day: MC_LOG.dayKey(e.date), sets: (e.sets || []).length, endedAt: e.endedAt })),
    daily: Object.keys(j('mc_daily_v1', '{}')).length, days: Object.keys(j('mc_activity', '{}').days || {}) };
});
const journalCount = (p) => p.evaluate(() => new Promise((res) => {
  const rq = indexedDB.open('mc-setlog-journal');
  rq.onsuccess = () => {
    const db = rq.result;
    try {
      const names = [...db.objectStoreNames];
      const t = db.transaction(names[0], 'readonly');
      const c = t.objectStore(names[0]).count();
      c.onsuccess = () => res(c.result); c.onerror = () => res(-1);
    } catch (e) { res(-1); }
  };
  rq.onerror = () => res(-1);
}));

async function open(ctx, when) {
  await ctx.clock.setFixedTime(at(when));
  const p = ctx.pages()[0] || await ctx.newPage();
  await p.goto(BASE + PAGE);
  await p.waitForSelector('.mcl-row', { timeout: 20000 });
  await sleep(800);                                   // replay runs after load
  return p;
}
async function fresh() {
  const b = await chromium.launch(EXE ? { executablePath: EXE } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
  await ctx.route(BLOCK, (r) => r.abort());
  return { b, ctx };
}

(async () => {
  console.log('Crash journal across midnight (B-ENG-008), ' + BASE + PAGE);

  { // LATE
    const { b, ctx } = await fresh();
    let p = await open(ctx, '2026-12-10T23:58:00-05:00');
    await tick(p);
    const before = await sessions(p);
    const key = Object.keys(before)[0];
    check(!!key && before[key][0].d === '2026-12-10', 'LATE: the tick is logged on Dec 10', JSON.stringify(before));
    await p.evaluate(() => localStorage.removeItem('mc_setlog_v1'));   // the write that never reached disk
    p = await open(ctx, '2026-12-11T00:01:00-05:00');
    const after = await sessions(p);
    check(after[key] && after[key][0] && after[key][0].d === '2026-12-10' && after[key][0].n === 1,
      'LATE: reopened after midnight, the set is back under Dec 10', JSON.stringify(after));
    // #571: three minutes later it is still the same workout, so the set shows.
    check(await done(p) === 1, 'LATE: and it still shows as done, because the workout is still open');
    p = await open(ctx, '2026-12-11T08:00:00-05:00');
    check(await done(p) === 0, 'LATE: the next morning nothing is ticked on today\'s screen');
    await b.close();
  }

  // #571: a workout that runs past midnight is ONE workout, on the day it began.
  for (const how of ['stays open', 'is reloaded']) {
    const { b, ctx } = await fresh();
    let p = await open(ctx, '2026-12-10T23:55:00-05:00');
    await tick(p);
    if (how === 'is reloaded') p = await open(ctx, '2026-12-11T00:05:00-05:00');
    else await ctx.clock.setFixedTime(at('2026-12-11T00:05:00-05:00'));
    const N = await rest(p), live = await saved(p);
    const s = await sessions(p), key = Object.keys(s)[0];
    check(live.daily === 1, 'CONTROL (' + how + '): the workout reads as in progress before Finish');
    check(s[key].length === 1 && s[key][0].d === '2026-12-10' && s[key][0].n === N,
      'ONE (' + how + '): a set after midnight joins the same session', JSON.stringify(s));
    await p.evaluate(() => window._FW._confirmNow()); await sleep(600);
    const o = await saved(p);
    check(o.log.length === 1 && o.log[0].sets === N && o.log[0].day === '2026-12-10' && !!o.log[0].endedAt,
      'ONE (' + how + '): Finish banks every set, on the day it began', JSON.stringify(o));
    check(o.daily === 0 && o.days.join() === '2026-12-10',
      'ONE (' + how + '): nothing is left in progress and only that day is marked', JSON.stringify(o));
    // Finished, so the next set is a new day's.
    p = await open(ctx, '2026-12-11T00:20:00-05:00');
    await tick(p);
    const n = await sessions(p);
    check(n[key].length === 2 && n[key][0].d === '2026-12-11' && n[key][0].n === 1,
      'ONE (' + how + '): a set after Finish starts the new day', JSON.stringify(n));
    await b.close();
  }

  { // DISCARD
    const { b, ctx } = await fresh();
    const p = await open(ctx, '2026-12-10T23:55:00-05:00');
    await tick(p);
    await ctx.clock.setFixedTime(at('2026-12-11T00:05:00-05:00'));
    await p.evaluate(() => window._FW._discardNow()); await sleep(1500);
    const o = await saved(p);
    check(Object.keys(await sessions(p)).length === 0 && o.log.length === 0 && o.days.length === 0 && o.daily === 0,
      'DISCARD: after midnight it still takes back the sets ticked before', JSON.stringify(o));
    await b.close();
  }

  { // GAP: three hours after the last set, it is a new day even before 6am.
    const { b, ctx } = await fresh();
    let p = await open(ctx, '2026-12-10T23:00:00-05:00');
    await tick(p);
    p = await open(ctx, '2026-12-11T02:30:00-05:00');
    await tick(p, 1);
    const s = await sessions(p), key = Object.keys(s)[0];
    check(s[key].length === 2 && s[key][0].d === '2026-12-11', 'GAP: a set 3.5 hours later is the new day\'s', JSON.stringify(s));
    await b.close();
  }

  { // AUTO: never finished, so Home banks it 12 hours later: once, on the day it began.
    const { b, ctx } = await fresh();
    const p = await open(ctx, '2026-12-10T23:55:00-05:00');
    await tick(p);
    await ctx.clock.setFixedTime(at('2026-12-11T00:05:00-05:00'));
    const N = await rest(p);
    await ctx.clock.setFixedTime(at('2026-12-11T14:00:00-05:00'));
    await p.goto(BASE + '/dashboard.html'); await sleep(2500);
    const o = await saved(p);
    check(o.log.length === 1 && o.log[0].sets === N && o.log[0].day === '2026-12-10',
      'AUTO: Home banks one workout with every set, on the day it began', JSON.stringify(o));
    await b.close();
  }

  { // NEWER
    const { b, ctx } = await fresh();
    let p = await open(ctx, '2026-12-10T23:58:00-05:00');
    await tick(p);
    const key = Object.keys(await sessions(p))[0];
    await p.evaluate(() => localStorage.removeItem('mc_setlog_v1'));
    // Another device synced today's session for the same lift before this one reopened.
    await p.evaluate((k) => {
      const s = {}; s[k] = [{ d: '2026-12-11', ts: Date.now(), sets: { 1: { w: 140, r: 5, t: Date.now() } } }];
      localStorage.setItem('mc_setlog_v1', JSON.stringify(s));
    }, key);
    p = await open(ctx, '2026-12-11T00:05:00-05:00');
    const after = await sessions(p);
    const list = after[key] || [];
    check(list.length === 2 && list[0].d === '2026-12-11' && list[1].d === '2026-12-10' && list[1].n === 1,
      'NEWER: yesterday\'s set goes in beneath today\'s session, not on top', JSON.stringify(list));
    await b.close();
  }

  { // OLD
    const { b, ctx } = await fresh();
    let p = await open(ctx, '2026-12-10T23:58:00-05:00');
    await tick(p);
    const key = Object.keys(await sessions(p))[0];
    await p.evaluate(() => localStorage.removeItem('mc_setlog_v1'));
    p = await open(ctx, '2026-12-12T09:00:00-05:00');
    const after = await sessions(p);
    check(!after[key], 'OLD: a record two days old is not replayed', JSON.stringify(after));
    check(await journalCount(p) === 0, 'OLD: and it is deleted from the journal');
    await b.close();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
