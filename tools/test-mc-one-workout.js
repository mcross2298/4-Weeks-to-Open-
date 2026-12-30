#!/usr/bin/env node
'use strict';
/* test-mc-one-workout.js — a set belongs to ONE workout (value stream rows 35-42).
   A page can hold a week of days, a row of tabs or a landing page's splits, and
   two phones can hold the same page. Whatever is on screen, Finish banks each
   workout once, under its own name and day, Exit & discard takes back only what
   is unfinished and says how much, and a reload or Resume comes back to it.

     node tools/test-mc-one-workout.js <baseUrl> [--only case]                 */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const base = process.argv[2];
if (!base) { console.error('usage: node tools/test-mc-one-workout.js <baseUrl> [--only case]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';

let pass = 0, fail = 0, browser;
const ok = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++; console.error('  ✗ ' + name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PREFS = { mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) };
const phone = (cloud, when) => cloud.device(browser, { base, at: when, seed: PREFS });
const ET = (d, t) => '2026-11-' + d + 'T' + (t || '18:00') + ':00-05:00';

// Tick the first open set of card `i`, `n` times.
async function tick(d, i, n) {
  for (let k = 0; k < (n || 1); k++) {
    await d.page.evaluate((idx) => {
      const vis = [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'));
      const card = vis[idx], wrap = card.querySelector('.mcl-wrap');
      if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
      const row = card.querySelector('.mcl-row:not(.done-row)');
      [['.mcl-w', '50'], ['.mcl-r', '8']].forEach(([s, v]) => {
        const el = row.querySelector(s);
        if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
      });
      row.querySelector('.mcl-ck').click();
    }, i || 0);
    await sleep(200);
  }
  await sleep(400);
}
const ticked = (d) => d.page.evaluate(() => document.querySelectorAll('.mcl-ck.done').length);
const push = async (d) => { await d.page.evaluate(() => MC_SYNC.push()); await sleep(300); };
const finish = async (d) => { await d.page.evaluate(() => _FW.confirm()); await sleep(1100); };
const log = async (d) => ((await d.get('mc_workout_log_v1')) || []).map((e) => [e.split || '', e.sets.length, e.day || 0]);
const start = async (d, prog) => {
  const p = await d.open('dashboard.html');
  await p.evaluate((id) => { openProgSelect(); selectProg(id); confirmProg(); }, prog);
  await sleep(500);
};
const run = (d, fn, arg) => d.page.evaluate(fn, arg).then(() => sleep(900));

const CASES = {
  // A landing page: ticks lived nowhere but the set log, a second workout banked
  // the first one's sets again, and the clock ran from the page load.
  async landing() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a, 'ss'); await a.open('cat-strength.html?day=push&week=1', 1500);
    const ids = await a.page.evaluate(() => Object.keys(PMC_SPLITS));
    await run(a, (id) => showWorkout(id, 2), ids[0]);
    await tick(a, 0, 2);
    await a.page.reload(); await sleep(2200);
    ok('a reload comes back to the open workout', await a.page.evaluate(() => [currentWorkoutId, activeWeek]), [ids[0], 2]);
    ok('with its ticks', await ticked(a), 2);
    await finish(a);
    await run(a, () => { document.querySelectorAll('.fw-modal-overlay.open').forEach((m) => m.classList.remove('open')); });
    await run(a, (id) => showWorkout(id, 2), ids[1]);
    await tick(a, 0, 3); await finish(a);
    ok('two workouts, each with its own sets', (await log(a)).map((e) => e[1]).sort(), [2, 3]);
    ok('and its own name', new Set((await log(a)).map((e) => e[0])).size, 2);
    ok('no page errors', a.errors, []);
  },
  // Finished from the list, or from another day: filed where it was trained.
  async elsewhere() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a, 'mm'); await a.open('mm-p1.html?day=1', 1500);
    await tick(a, 0, 2);
    await run(a, () => MM.showDayList()); await finish(a);
    ok('from the list, on its own day', (await log(a)).map((e) => [e[1], e[2]]), [[2, 1]]);
    ok('and the program says so', await a.page.evaluate(() => {
      const d = MC_PROGRAM_PROGRESS.defFromSchedule(MC_PM_DATA.program('mm').schedule);
      return MC_PROGRAM_PROGRESS.dayInfo('mm', 1, d).complete;
    }), true);
    await a.at(ET('03')); await a.open('mm-p1.html?day=2', 1500); await tick(a, 0, 1);
    await run(a, () => { MM.showDayList(); document.querySelectorAll('.day-card')[2].querySelector('.day-header').click(); }); await tick(a, 0, 2); await finish(a);
    ok('two days ticked are two workouts', (await log(a)).map((e) => [e[1], e[2]]).sort(), [[1, 2], [2, 1], [2, 3]]);
  },
  // Exit & discard: counts what it cannot show, and leaves a finished workout be.
  async discard() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await a.open('bis-tris-pump.html', 1500); await tick(a, 0, 1); await finish(a);
    await a.open('bis-tris-pump.html', 1500);
    ok('a finished workout reopens clean', await ticked(a), 0);
    await run(a, () => { document.querySelectorAll('.tab')[1].click(); }); await tick(a, 0, 2);
    await run(a, () => { document.querySelectorAll('.tab')[2].click(); });
    await run(a, () => _FW.discard());
    ok('the question names the sets on the other tab', await a.page.evaluate(() => /Discard 2 logged sets.*2 are from another part/.test(document.body.innerText)), true);
    await a.page.evaluate(() => document.querySelector('[data-mcsh-ok]').click()); await sleep(1800);
    ok('the finished set is still there', await a.page.evaluate(() => Object.values(JSON.parse(localStorage.mc_setlog_v1 || '{}')).reduce((n, l) => n + l.reduce((m, s) => m + Object.keys(s.sets).length, 0), 0)), 1);
    ok('in the cloud too', c.rows.length, 1);
    await a.page.locator('.mcr-restore').click(); await sleep(2200);
    ok('and Restore brings the two back', await a.page.evaluate(() => _FW.checkedSets()), 2);
  },
  // Finished, then done again the same day: with a program week, and without.
  async again() {
    for (const url of ['mm-p1.html?day=1&week=1', 'bis-tris-pump.html']) {
      const c = new FakeCloud(), a = await phone(c, ET('02'));
      await a.open(url, 1500); await tick(a, 0, 2); await finish(a);
      await a.open(url, 1500); await tick(a, 0, 1);
      ok(url + ': the second run adds a cloud row', c.rows.length, 3);
      await a.page.reload(); await sleep(2000);
      ok(url + ': its tick survives a reload', await ticked(a), 1);
      await a.page.evaluate(() => _FW.discard()); await sleep(500);
      await a.page.evaluate(() => { const b = document.querySelector('[data-mcsh-ok]'); if (b) b.click(); }); await sleep(1800);
      ok(url + ': discarding it leaves the finished run', [c.rows.length, (await log(a)).map((e) => e[1])], [2, [2]]);
      await a.open(url, 1500); await tick(a, 0, 1); await finish(a);
      ok(url + ': or it is saved on its own', (await log(a)).map((e) => e[1]).sort(), [1, 2]);
      await a.ctx.close();
    }
  },
  // Tabs that share a lift, and a lift done twice in one workout.
  async twice() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await a.open('mc-s1-back.html?w=1', 1500);
    // Whatever the page prescribes, make its second card the first one's lift.
    await run(a, () => {
      const [x, y] = [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'));
      const nm = (c) => c.querySelector('.ex-name,.ss-name');
      nm(y).textContent = nm(x).textContent; window.__y = y;
      MCSetlogUtil.rekeyCard(x); MCSetlogUtil.rekeyCard(y);
    });
    await tick(a, 0, 1); await tick(a, 1, 1); await sleep(600);
    ok('each card\'s first set has its own cloud row', c.rows.length, 2);
    await a.page.evaluate(() => window.__y.querySelector('.mcl-ck.done').click()); await sleep(900);
    ok('and unticking one leaves the other', c.rows.length, 1);
  },
  // Phone 1 sat open while phone 2 finished the workout.
  async phones() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await a.open('bis-tris-pump.html', 1500); await tick(a, 0, 2); await push(a);
    const b = await phone(c, ET('02', '18:30')); await b.open('bis-tris-pump.html', 2500);
    ok('phone 2 shows both sets', await ticked(b), 2);
    await finish(b); await push(b);
    await finish(a); await push(a);
    ok('one workout in the synced log', (c.store('mc_workout_log_v1') || []).length, 1);
    ok('and phone 1 says why', await a.page.evaluate(() => /already in History/.test(document.body.innerText)), true);
  },
  // Home's Resume opens the tab, week or day being trained, and the clock is the workout's.
  async resume() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await a.open('bis-tris-pump.html', 1500);
    await run(a, () => { document.querySelectorAll('.tab')[2].click(); }); await tick(a, 0, 1);
    await a.at(ET('02', '18:40')); await a.open('dashboard.html', 1200);
    await a.page.locator('.mcr-banner').click(); await sleep(2200);
    ok('the tab', await a.page.evaluate(() => activeIdx), 2);
    ok('its tick', await ticked(a), 1);
    await finish(a);
    const mins = parseInt((await a.get('mc_workout_log_v1'))[0].duration, 10);
    ok('and about 40 minutes', mins >= 38 && mins <= 42, true);
    // A week changed after the link: a reload keeps it.
    await a.open('hv-block.html?day=1&week=1', 1500);
    await run(a, () => { switchWeek(2); }); await a.page.reload(); await sleep(1500);
    ok('a reload keeps the week', await a.page.evaluate(() => currentWeek), 2);
    // Mike Cross: Resume set the week but could not redraw, so it opened Week 1's lifts at 0 sets.
    const b = await phone(new FakeCloud(), ET('02'));
    await b.open('mc-s1-chest-shoulders.html?w=2', 1500);
    const lifts = () => b.page.evaluate(() => [activeWeek, document.querySelector('.week-badge').textContent, [...document.querySelectorAll('.a-name,.ss-name')].map((e) => e.textContent).join()]);
    const was = await lifts(); await tick(b, 0, 2);
    await b.open('dashboard.html', 1200); await b.page.locator('.mcr-banner').click(); await sleep(2200);
    ok('Mike Cross: the week and its lifts', await lifts(), was);
    ok('Mike Cross: its ticks', await ticked(b), 2);
    await b.open('mc-s1-chest-shoulders.html', 2200);
    ok('Mike Cross: opened without a week', await lifts(), was);
    ok('no page errors', b.errors, []);
  },
  // A weight carried down from set 1 is a suggestion: a tap selects it, so typing replaces it.
  async overtype() {
    const a = await new FakeCloud().device(browser, { base, at: ET('02'), seed: PREFS, touch: true });
    await a.open('mc-s1-chest-shoulders.html?w=1', 1500);
    await a.page.evaluate(() => { if (!document.querySelector('.mcl-wrap.open')) document.querySelector('.mcl-strip').click(); }); await sleep(600);
    const w = a.page.locator('.mcl-wrap.open').first().locator('.mcl-w');
    await w.nth(0).tap(); await a.page.keyboard.type('70'); await sleep(200);
    ok('carried down', await w.nth(1).inputValue(), '70');
    await w.nth(1).tap(); await a.page.keyboard.type('75'); await sleep(200);
    ok('typing replaces it', await w.nth(1).inputValue(), '75');
  },
  // Done leaves the finished workout, which used to stay up with "End workout" on it.
  async done() {
    const a = await phone(new FakeCloud(), ET('02'));
    await a.open('mc-s1-chest-shoulders.html?w=1', 1500); await tick(a, 0, 2); await finish(a);
    await a.page.locator('#fwDone .fw-confirm').click(); await sleep(2000);
    ok('Done goes Home', new URL(a.page.url()).pathname.split('/').pop(), 'dashboard.html');
    ok('the workout is saved', (await log(a)).map((e) => e[1]), [2]);
    ok('nothing to resume', await a.page.locator('.mcr-banner').count(), 0);
    ok('no page errors', a.errors, []);
  },
  // A finished workout is not offered as "Resume last workout" on its own page.
  async pill() {
    const a = await phone(new FakeCloud(), ET('02'));
    const pill = () => a.page.evaluate(() => !!document.querySelector('#programHero .pl-tier-pill'));
    for (const p of ['cat-strength.html', 'cat-pmc.html']) {
      await a.open(p, 1500); await run(a, () => showWorkout(SPLITS[0].workouts[0].id, 1)); await tick(a, 0, 1);
      await a.open(p, 1500); ok(p + ' offers an open workout', await pill(), true);
      await run(a, () => showWorkout(SPLITS[0].workouts[0].id, 1)); await finish(a);
      await a.open(p, 1500); ok(p + ' not a finished one', await pill(), false);
    }
  },
};

(async () => {
  browser = await chromium.launch();
  await Promise.all(Object.keys(CASES).filter((k) => !only || k === only).map(async (k) => {
    try { await CASES[k](); } catch (e) { fail++; console.error('  ✗ ' + k + ' stopped: ' + String(e.message).split('\n')[0]); }
  }));
  await browser.close();
  console.log('test-mc-one-workout: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
