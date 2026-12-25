#!/usr/bin/env node
'use strict';
/* test-mc-trained-days.js — a day you logged sets on counts as trained
   (value-stream-roadmap.md, "Calendar days missing from the record").

   WRITE: tick one set on a page of each kind and leave; mc_activity.days must
   hold the day. cat-strength and cat-pmc open a workout in place, with no
   exercise and no day list at load, and mc-live-tracker.js gave up there.
   READ: with sets saved but no mark, the streak, the Stats heatmap and the
   calendar must still count the day, a day with nothing logged must not.

   Usage: NODE_PATH=<dir with playwright> node tools/test-mc-trained-days.js <baseUrl> */
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const CW = JSON.stringify([{ id: 'td1', name: 'Made up', exercises: [{ name: 'Barbell Bench Press', sets: 3, reps: '10', rest: 60 }] }]);
let pass = 0, fail = 0;
function check(ok, name, why) { ok ? pass++ : fail++; console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ' — ' + why)); }

async function context(browser, seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.route((u) => !BASE.includes(u.host), (r) => r.abort());
  await ctx.clock.install({ time: new Date('2026-12-10T18:00:00-05:00') });
  await ctx.addInitScript((d) => {
    sessionStorage.setItem('mc_launched', '1');
    Object.keys(d).forEach((k) => { if (localStorage.getItem(k) == null) localStorage.setItem(k, d[k]); });
  }, seed);
  return ctx;
}

async function writes(browser, page, open) {
  const ctx = await context(browser, { mc_custom_workouts_v1: CW });
  const p = await ctx.newPage();
  await p.goto(BASE + '/' + page, { waitUntil: 'load' });
  await p.waitForTimeout(900);
  if (open) await p.evaluate(open);
  await p.waitForSelector('.mcl-strip', { state: 'attached', timeout: 15000 });
  await p.waitForTimeout(500);
  const ticked = await p.evaluate(() => {
    const card = [...document.querySelectorAll('.ex-card, .ss-ex, .ex-item')].find((c) => c.querySelector('.mcl-strip') && c.offsetParent);
    const shown = () => card.querySelector('.mcl-wrap.open .mcl-ck:not(.done)');
    if (!shown()) card.querySelector('.mcl-strip').click();
    const ck = shown();
    if (!ck) return false;
    const row = ck.closest('.mcl-row');
    [['.mcl-w', '100'], ['.mcl-r', '8']].forEach(([s, v]) => { const i = row.querySelector(s); if (i) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    ck.click();
    return true;
  });
  await p.waitForTimeout(700);
  const got = await p.evaluate(() => ({ saved: Object.keys(JSON.parse(localStorage.getItem('mc_setlog_v1') || '{}')).length,
    days: Object.keys((JSON.parse(localStorage.getItem('mc_activity') || '{}')).days || {}) }));
  check(ticked && got.saved > 0, page + ' logs a set', 'no set was saved, so the next line proves nothing');
  check(got.days.join() === '2026-12-10', page + ' marks the day trained', 'marked: ' + (got.days.join() || 'nothing'));
  await ctx.close();
}

async function reads(browser) {
  const ts = (d) => Date.parse(d + 'T18:00:00-05:00');
  const sess = (d, sets) => ({ d, ts: ts(d), sets });
  const one = { 1: { w: '100', r: '8' } };
  const ctx = await context(browser, {
    mc_workout_log_v1: '[]',
    mc_activity: JSON.stringify({ days: { '2026-12-07': true } }),
    mc_setlog_v1: JSON.stringify({
      'mm-p1|bench': [sess('2026-12-09', one), sess('2026-12-04', {})],
      'cat-strength|row': [{ d: 'Dec 8', sets: one }]          // the label older sets were saved under
    })
  });
  const p = await ctx.newPage();
  await p.goto(BASE + '/dashboard.html', { waitUntil: 'load' });
  await p.waitForTimeout(1200);
  const home = await p.evaluate(() => {
    MCCalendar.focus();
    const live = (k) => !!document.querySelector('.cal-day.cal-live[data-key="' + k + '"]');
    document.querySelector('.cal-day[data-key="2026-12-09"]').click();
    return { streak: MCActivity.get().streak, on: [live('2026-12-08'), live('2026-12-09')], off: [live('2026-12-04'), live('2026-12-06')], text: document.getElementById('calDetail').textContent };
  });
  check(home.streak === 3, 'the streak counts days with saved sets', 'expected 3 (Dec 7, 8, 9), got ' + home.streak);
  check(home.on.every(Boolean), 'the calendar shows them', JSON.stringify(home.on));
  check(!home.off.some(Boolean), 'an unticked or empty day stays empty', JSON.stringify(home.off));
  check(/1 set/.test(home.text) && /Not finished/.test(home.text), 'tapping one says what was logged', home.text);
  await p.goto(BASE + '/stats.html', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  const heat = await p.evaluate(() => document.getElementById('heatmapCard').textContent);
  check(/3-day streak/.test(heat), 'Stats agrees', heat.slice(0, 120));
  // This line had never rendered in a gate: it was 12px, and lime on cream (1.25:1).
  const line = await p.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    const s = getComputedStyle(document.querySelector('.streak-line'));
    return { size: parseFloat(s.fontSize), light: Math.max(...s.color.match(/\d+/g).slice(0, 3).map(Number)) };
  });
  check(line.size >= 13 && line.light < 100, 'its streak line is 13px, and dark on the light theme', JSON.stringify(line));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const inPlace = () => showWorkout(Object.keys(typeof PMC_SPLITS === 'undefined' ? MC_PMC_DATA.splits : PMC_SPLITS)[0]);
  const jobs = [() => writes(browser, 'cat-strength.html', inPlace), () => writes(browser, 'cat-pmc.html', inPlace),
    () => writes(browser, 'mm-p1.html?day=1'), () => writes(browser, 'run-workout.html?id=td1'), () => reads(browser)];
  await Promise.all([0, 1, 2].map(async () => {
    while (jobs.length) await jobs.shift()().catch((e) => check(false, 'crashed', e.message));
  }));
  await browser.close();
  console.log('test-mc-trained-days: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
