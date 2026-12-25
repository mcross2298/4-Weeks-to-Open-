#!/usr/bin/env node
'use strict';
/* test-mc-rehearsal.js — a made-up athlete's week, on real pages, with a stand-in
   cloud (tools/fake-cloud.js) under the app's real sync code. After each step the
   screen, the phone's record, the cloud's per-set rows and the synced copy have to
   tell the same story. Each case is a fault the full rehearsal found (value stream
   rows 22-32).

     node tools/test-mc-rehearsal.js <baseUrl> [--only case]                    */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const base = process.argv[2];
if (!base) { console.error('usage: node tools/test-mc-rehearsal.js <baseUrl> [--only case]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';

let pass = 0, fail = 0, browser;
const ok = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++; console.error('  ✗ ' + name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Poll for a value that arrives in its own time, and hand back the last one seen.
async function until(fn, want, ms) {
  const end = Date.now() + (ms || 6000); let v;
  do { v = await fn(); if (JSON.stringify(v) === JSON.stringify(want)) return v; await sleep(150); } while (Date.now() < end);
  return v;
}
const PREFS = { mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) };
const phone = (cloud, when) => cloud.device(browser, { base, at: when, seed: PREFS });
const ET = (d, t) => '2026-11-' + d + 'T' + (t || '18:00') + ':00-05:00';

async function start(d, prog) {
  const p = await d.open('dashboard.html');
  await p.evaluate((id) => { openProgSelect(); selectProg(id); confirmProg(); }, prog || 'mm');
  await sleep(500);
}
async function tick(d, n) {
  for (let i = 0; i < n; i++) {
    await d.page.evaluate(() => {
      for (const card of [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))) {
        const wrap = card.querySelector('.mcl-wrap');
        if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
        const ck = card.querySelector('.mcl-wrap .mcl-row:not(.mcl-carried) .mcl-ck:not(.done)');
        if (!ck) continue;
        [['.mcl-w', '50'], ['.mcl-r', '8']].forEach(([s, v]) => {
          const el = ck.closest('.mcl-row').querySelector(s);
          if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
        });
        ck.click(); return;
      }
    });
    await sleep(180);
  }
  await sleep(500);
}
const undo = (d) => d.page.evaluate(() => { const a = [...document.querySelectorAll('.mcl-ck.done')]; a[a.length - 1].click(); });
const ticked = (d) => d.page.evaluate(() => document.querySelectorAll('.mcl-ck.done').length);
const push = async (d) => { await d.page.evaluate(() => MC_SYNC.push()); await sleep(300); };
const finish = async (d) => { await d.page.evaluate(() => _FW.confirm()); await sleep(900); };
const streak = (d) => d.page.evaluate(() => document.querySelector('#msStreak').innerText);
const hero = (d) => d.page.evaluate(() => document.querySelector('#dmHero').innerText.replace(/\s+/g, ' '));
const banners = (d) => d.page.evaluate(() => [...document.querySelectorAll('.mcr-lbl')].map((e) => e.innerText.toLowerCase()));
function setsOn(store, day) {
  let n = 0;
  Object.values(store || {}).forEach((l) => l.forEach((s) => { if (s.d === day) n += Object.keys(s.sets || {}).length; }));
  return n;
}

const CASES = {
  // 22: a set taken back after a reload or a killed app came back from the cloud.
  async undo() {
    const c = new FakeCloud(), a = await phone(c, ET('04', '21:00'));
    await start(a); await a.open('mm-p1.html?day=3', 1500); await tick(a, 4); await push(a);
    await a.kill(); await a.open('mm-p1.html?day=3', 2200);
    ok('a killed app keeps its ticks', await ticked(a), 4);
    await undo(a);
    ok('one undo leaves three rows in the cloud', await until(() => c.rows.length, 3), 3);
    await a.open('mm-p1.html?day=3', 2200);
    ok('the undone set stays undone after a reload', await ticked(a), 3);
    // 25: last night's page, opened next morning, ticked last night's sets for today.
    // 26: and Home still offered to resume the finished workout.
    await finish(a); await a.open('dashboard.html', 1000);
    ok('a finished workout is not offered for resuming', await banners(a), []);
    await a.at(ET('05', '07:00')); await a.open('mm-p1.html?day=3', 2500);
    ok('last night\'s page opens with nothing ticked', await ticked(a), 0);
    ok('nothing is logged for today', setsOn(await a.get('mc_setlog_v1'), '2026-11-05'), 0);
    ok('and today is not in progress', Object.keys(await a.get('mc_daily_v1') || {}).filter((k) => k.startsWith('2026-11-05')), []);
    ok('no page errors', a.errors, []);
  },
  // 24: a tick taken back on bad signal still reached the cloud.
  async offline() {
    const c = new FakeCloud(), a = await phone(c, ET('03'));
    await start(a); await a.open('mm-p1.html?day=2', 1500);
    a.signal = false; await tick(a, 3); await undo(a); await sleep(400);
    ok('two ticks left on the phone', await ticked(a), 2);
    // Signal back at once: the first tick's own upload may still be retrying.
    a.signal = true; await a.page.evaluate(() => window.dispatchEvent(new Event('online')));
    await sleep(6000);
    ok('back online, only those two arrive', c.rows.length, 2);
    await push(a);
    ok('and the synced copy agrees', setsOn(c.store('mc_setlog_v1'), '2026-11-03'), 2);
  },
  // 23: a phone left open uploaded its old copy over the other phone's sets.
  async phones() {
    const c = new FakeCloud(), a = await phone(c, ET('05'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 1); await push(a);
    const b = await phone(c, ET('05', '18:01')); await b.open('mm-p1.html?day=1', 2200);
    ok('the second phone shows the first one\'s set', await ticked(b), 1);
    await tick(b, 3); await push(b);
    await a.page.evaluate(() => {
      const card = [...document.querySelectorAll('.ex-card,.ss-ex')][8]; card.querySelector('.mcl-strip').click();
      const r = card.querySelector('.mcl-row'); r.querySelector('.mcl-w').value = '20'; r.querySelector('.mcl-r').value = '9'; r.querySelector('.mcl-ck').click();
    });
    await sleep(500); await push(a);
    ok('the synced copy holds both phones\' sets', setsOn(c.store('mc_setlog_v1'), '2026-11-05'), 5);
    ok('as do the cloud\'s rows', c.rows.length, 5);
  },
  // 28: a workout picked up on another phone showed nothing ticked, and Finish
  // there saved only the sets done on it.
  async pickup() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 4); await push(a);
    const b = await phone(c, ET('02', '18:20')); await b.open('dashboard.html', 1600);
    ok('the other phone is offered the workout', await banners(b), ['resume — from your other device']);
    await b.open('mm-p1.html?day=1', 2400);
    ok('it opens with the four sets ticked', await ticked(b), 4);
    await tick(b, 2); await finish(b);
    ok('finishing there saves all six', ((c.store('mc_workout_log_v1') || [])[0] || { sets: [] }).sets.length, 6);
  },
  // 27: a discarded workout came back from the synced copy, kept its day in the
  // streak, and never offered the restore its own dialog promised.
  async discard() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 3); await push(a);
    const b = await phone(c, ET('02', '18:05')); await b.open('dashboard.html', 1500);
    await a.page.evaluate(() => { _FW._discardNow(); });
    await a.page.waitForURL(/dashboard/); await sleep(1500);
    ok('Home offers the discarded workout back, and nothing to resume', await banners(a), ['discarded workout']);
    ok('the day is no longer a trained day', await streak(a), '');
    ok('its rows are gone from the cloud', await until(() => c.rows.length, 0), 0);
    await b.at(ET('02', '18:30')); await b.open('dashboard.html', 2200);
    ok('the other phone drops the day too', [await streak(b), setsOn(await b.get('mc_setlog_v1'), '2026-11-02')], ['', 0]);
    await a.page.locator('.mcr-restore').click(); await a.page.waitForURL(/mm-p1/); await sleep(1800);
    ok('restoring brings back the three sets', await ticked(a), 3);
  },
  // 29: The Modality Matrix's and the Hypertrophy Block's Start opened their
  // landing page, which has no workout on it.
  async start() {
    await Promise.all([['mm', 1, 'p1-1'], ['mm', 36, 'p2-1'], ['hv', 9, 'hv-w2-2'], ['ss', 1, 'legs']].map(async ([id, day, want]) => {
      const c = new FakeCloud(), a = await phone(c, ET('02'));
      await start(a, id);
      await a.page.evaluate(([i, n]) => { const P = MC_PROGRAM_PROGRESS; P.setCursor(i, n, P.defFromSchedule(MC_PM_DATA.program(i).schedule)); }, [id, day]);
      await a.open('dashboard.html', 1200);
      await a.page.locator('.mdh-btn-primary').click();
      await a.page.getByRole('button', { name: 'Begin' }).click();
      await sleep(2200); await tick(a, 1); await finish(a);
      const done = Object.values(((await a.get('mc_program_progress_v1') || {})[id] || {}).completed || {}).map((x) => x.workoutId);
      ok(id + ' day ' + day + ': Start, one set, Finish completes that day', done, [want]);
    }));
  },
  // 30: The Modality Matrix's conditioning day opened an empty card.
  async conditioning() {
    const c = new FakeCloud(), a = await phone(c, ET('05'));
    await start(a); await a.open('mm-p1.html?day=4', 1200); await tick(a, 1); await finish(a);
    await a.page.evaluate(() => { const P = MC_PROGRAM_PROGRESS, d = P.defFromSchedule(MC_PM_DATA.program('mm').schedule); P.setCursor('mm', 6, d); });
    await a.at(ET('07', '10:00')); await a.open('mm-p1.html?day=6&week=1', 1200);
    ok('the conditioning day offers a way in', await a.page.locator('.cond-link-row').isVisible(), true);
    await a.open('45-minute-burner.html', 900); await a.page.evaluate(() => { MCCond.log('45-minute-burner', 2700); });
    await sleep(500); await a.open('dashboard.html', 1300);
    ok('a logged session finishes the day', /Day 7 /.test(await hero(a)), true);
    ok('and the synced copy has it', (c.store('mc_workout_log_v1') || []).length, 2);
  },
  async reorder() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 1); await finish(a);
    await a.open('cat-mm.html', 900);
    await a.page.evaluate(() => { const P = MC_PROGRAM_PROGRESS; P.reorderWeek('mm', 1, ['p1-1', 'p1-3', 'p1-2', 'p1-4', 'p1-6', 'p1-7'], P.defFromSchedule(MC_PM_DATA.program('mm').schedule)); });
    await a.at(ET('03')); await a.open('dashboard.html', 1300);
    ok('Home follows the new order', /Day 2 .*Legs/.test(await hero(a)), true);
    await a.page.locator('.mdh-btn-primary').click();
    await a.page.getByRole('button', { name: 'Begin' }).click();
    await sleep(2200); await tick(a, 1); await finish(a); await a.open('dashboard.html', 1300);
    ok('and moves on after it', /Day 3 .*Arms/.test(await hero(a)), true);
    const b = await phone(c, ET('03', '19:00')); await b.open('dashboard.html', 2200);
    ok('the other phone agrees', /Day 3 .*Arms/.test(await hero(b)), true);
    ok('two days trained, on both', [await streak(a), await streak(b)], ['2-workout streak', '2-workout streak']);
  },
};

(async () => {
  browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const names = Object.keys(CASES).filter((k) => !only || k === only);
  const worker = async () => {
    while (names.length) {
      const k = names.shift();
      try { await CASES[k](); } catch (e) { fail++; console.error('  ✗ ' + k + ' stopped: ' + e.message.split('\n')[0]); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
  console.log(fail ? 'test-mc-rehearsal: ' + fail + ' FAILED of ' + (pass + fail) : 'test-mc-rehearsal: all ' + pass + ' checks passed');
  process.exit(fail ? 1 : 0);
})();
