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
              the set is back under yesterday's session, ticked nowhere today.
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
const firstRow = (p) => p.locator('.ex-card').first().locator('.mcl-row').first();
async function tick(p) {
  const row = firstRow(p), inp = row.locator('input');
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
    check(await p.evaluate(() => document.querySelectorAll('.mcl-ck.done').length) === 0,
      'LATE: nothing is ticked on today\'s screen');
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
