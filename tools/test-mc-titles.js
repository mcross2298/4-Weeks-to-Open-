#!/usr/bin/env node
'use strict';
/* test-mc-titles.js: a workout says the same true thing on every screen
   (flagship-titles-roadmap.md). Each check failed before that audit.

   Usage: NODE_PATH=<dir with playwright> node tools/test-mc-titles.js <baseUrl> */
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let pass = 0, fail = 0;
function check(ok, name, why) { ok ? pass++ : fail++; console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ' — ' + why)); }

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  async function open(url, store) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route((u) => !BASE.includes(u.host), (r) => r.abort());
    await ctx.addInitScript((s) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; Object.keys(s).forEach((k) => localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]))); } },
      Object.assign({ mc_program_level_v1: { pmc: 'expert', mm: 'expert', hv: 'expert', ss: 'expert' } }, store));
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    await p.goto(BASE + '/' + url, { waitUntil: 'load' });
    return p;
  }

  // Resume opens the week it names.
  let p = await open('cat-pmc.html');
  const wk = await p.evaluate(() => {
    showWorkout('split1_back', 3);
    const key = Object.keys(localStorage).find((k) => /"workoutId":"split1_back"/.test(localStorage.getItem(k)));
    initResumeBanner(); resumeLastWorkout();
    return { open: activeWeek, saved: JSON.parse(localStorage.getItem(key)).week, badge: document.getElementById('workoutWeekBadge').textContent };
  });
  check(wk.open === 3 && wk.saved === 3 && /Week 3/.test(wk.badge), 'Resume opens the week it names', JSON.stringify(wk));

  // Split 7 gives a set row per round.
  for (const [level, rounds] of [['advanced', 2], ['expert', 3]]) {
    p = await open('pmc-s7-giant.html', { mc_program_level_v1: { pmc: level } });
    await p.waitForSelector('.ex-card.mcl-host', { state: 'attached' });
    const n = await p.evaluate(() => [...document.querySelectorAll('.ex-card.mcl-host')].map((c) => window.MCSetlogUtil.plannedSetCount(c)));
    check(n.length > 0 && n.every((x) => x === rounds), 'Split 7 at ' + level + ' logs ' + rounds + ' rounds', [...new Set(n)].join());
  }

  // Core and Abs are lists of lifts: no rounds, no round buttons to mention.
  for (const id of ['split5_core', 'split6_abs']) {
    p = await open('pmc-workout.html#' + id);
    const t = await p.locator('#app').innerText();
    check(!/rounds? per body part|round buttons/i.test(t), id + ' does not talk about rounds', t.slice(0, 160));
  }

  // A reordered week renumbers the page, not only Home.
  for (const [id, week, url, slot] of [['hv', 2, 'hv-block.html?week=2&day=5', 5], ['mm', 6, 'mm-p2.html?week=1&day=1', 1], ['btl', 2, 'btl-block.html?week=2&day=1', 1]]) {
    p = await open(url);
    const want = await p.evaluate(([id, week, slot]) => {
      const P = MC_PROGRAM_PROGRESS, def = P.defFromSchedule(MC_PM_DATA.program(id).schedule);
      P.ensure(id, def);
      P.reorderWeek(id, week, P.week(id, week, def).filter((d) => !d.rest).map((d) => d.workoutId).reverse(), def);
      const rec = P.get(id, def);
      return P.dayOfAuthored(rec, def, week, slot) - (week - 1) * rec.perWeek;
    }, [id, week, slot]);
    await p.reload({ waitUntil: 'load' });
    const meta = await p.locator('.day-card.open .day-meta').first().innerText();
    check(want !== slot && meta.indexOf('Day ' + want + ' ') === 0, id + ': a moved workout says the day it is on (Day ' + want + ')', meta);
  }

  // Home's figures are the open level's and the open week's.
  p = await open('dashboard.html', { mc_program_level_v1: { hv: 'advanced', ss: 'expert' } });
  const size = await p.evaluate(() => {
    const D = MC_PM_DATA, day = (prog, id) => D.program(prog).schedule.days.find((d) => d.id === id);
    return { hv: D.daySize(day('hv', 'hv-w1-1'), 1).sets, legs: D.daySize(day('ss', 'legs'), 2).ex, muscles: D.daySize(day('ss', 'legs'), 2).muscles };
  });
  check(size.hv === 25, 'High-Volume at Advanced shows 25 sets on week 1 Chest', String(size.hv));
  check(size.legs === 10 && String(size.muscles) === 'legs', 'Strength & Supersets Legs week 2 is 10 cards at Expert (its back-off set is one), legs only', JSON.stringify(size));

  // A finished workout keeps its own title.
  p = await open('workout-detail.html?id=t1', { mc_workout_log_v1: [{ id: 't1', date: new Date().toISOString(), pageId: 'cat-pmc', workoutName: 'Project Muscle Confusion', split: 'Back', sets: [{ name: 'Barbell Row', key: 'x-barbell-row', setNum: 1, weight: '100', reps: '10' }] }] });
  const title = await p.locator('.hero-title').innerText();
  check(title === 'Back', 'the finished workout is titled by its day', title);

  await browser.close();
  console.log('test-mc-titles: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
