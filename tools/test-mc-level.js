#!/usr/bin/env node
'use strict';
/* test-mc-level.js: the Novice / Advanced / Expert level of Mike Cross'
   Favorite Splits, Strength & Supersets, Kitchen Sink,
   The Modality Matrix, Project Muscle Confusion and High-Volume, on the real pages (levels-roadmap.md).

   Someone new is asked once and lands on the workouts of the level they pick.
   Someone who already trains the program is never asked and sees no change.

   Usage: NODE_PATH=<dir with playwright> node tools/test-mc-level.js <baseUrl> */
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let pass = 0, fail = 0;
function check(ok, name, got) { ok ? pass++ : fail++; console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ': ' + JSON.stringify(got))); }

async function page(browser, seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route((u) => !BASE.includes(u.host), (r) => r.abort());
  await ctx.addInitScript((d) => {
    sessionStorage.setItem('mc_launched', '1');
    Object.keys(d).forEach((k) => { if (localStorage.getItem(k) == null) localStorage.setItem(k, d[k]); });
  }, seed || {});
  ctx.setDefaultTimeout(15000);
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.go = async (u) => { await p.goto(BASE + '/' + u, { waitUntil: 'load' }); await p.waitForTimeout(300); };
  p.box = () => p.evaluate(() => (document.getElementById('mcLevel') || {}).innerText || '');
  return p;
}
const small = (p) => p.evaluate(() => [...document.querySelectorAll('#mcLevel button')].filter((b) => {
  const r = b.getBoundingClientRect(); return r.height < 48 || r.width < 48 || r.right > innerWidth; }).length);
const lifts = (p) => p.evaluate(() => [...document.querySelectorAll('.ex-card, .ss-ex')].filter((c) => c.querySelector('.mcl-strip')).map((c) => MCSetlogUtil.plannedSetCount(c)));
// Expert may do a heavy lift earlier than Advanced (flagship-strength-roadmap.md), so
// their lifts are paired by name: [Expert's sets, Advanced's], or undefined if one is missing.
const names = (p) => p.evaluate(() => [...document.querySelectorAll('.ex-card, .ss-ex')].filter((c) => c.querySelector('.mcl-strip')).map((c) => c.querySelector('.ex-name, .ss-name').textContent.trim()));
const paired = (full, fullNames, adv, advNames) => ({ full, adv: fullNames.map((n) => adv[advNames.indexOf(n)]),
  same: new Set(fullNames).size === fullNames.length && fullNames.slice().sort().join('|') === advNames.slice().sort().join('|') });
const level = (l) => ({ mc_program_level_v1: JSON.stringify({ mc: l }) });

async function newcomer(browser) {
  const p = await page(browser);
  await p.go('cat-mc.html');
  check(/Question 1 of 3/.test(await p.box()), 'someone new is asked', await p.box());
  check(await small(p) === 0, 'question buttons are 48px and on screen');
  for (const a of [0, 1, 2]) await p.click('[data-ans="' + a + '"]');
  check(/We suggest Novice/.test(await p.box()), 'the lowest answer is the level', await p.box());
  check(/doctor/.test(await p.box()), 'the choice says when to see a doctor');
  check(await small(p) === 0, 'level buttons are 48px and on screen');
  await Promise.all([p.waitForNavigation(), p.click('[data-set="novice"]')]);
  await p.waitForSelector('.mpt-row', { state: 'attached' });
  const rows = await p.evaluate(() => [...document.querySelectorAll('.mpt-row[data-mpt-day]')].map((r) => r.getAttribute('data-mpt-day')));
  check(rows.join() === 'mc-split5,mc-cardio', 'a novice sees Split 5 and cardio', rows);
  check(/Split 5/.test(await p.evaluate(() => document.getElementById('programStatus').innerText)), 'Start opens Split 5 for a novice');
  check(/Level: Novice/.test(await p.box()), 'the label names the level', await p.box());
  await p.go('mc-split5.html');
  check(await p.evaluate(() => document.querySelectorAll('.week-tab').length) === 8, 'a novice has eight weeks');
  check(!/Question/.test(await p.box()), 'nobody is asked twice');
  await p.go('mc-s5-legs.html?w=4');
  await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(400);
  check((await lifts(p)).join() === '3,3,3,2,2,2', 'the novice leg day has its sets', await lifts(p));
  check(await p.evaluate(() => MC_NEXT_WORKOUT().href) === 'mc-s5-push.html?w=5', 'week 4 leads to week 5', await p.evaluate(() => MC_NEXT_WORKOUT()));
  check(/Novice/.test(await p.evaluate(() => document.querySelector('.week-badge').textContent)), 'the workout names the level');
  await p.go('mc-s5-legs.html?w=8');
  check(/done/.test(await p.evaluate(() => MC_NEXT_WORKOUT().t)), 'week 8 ends the block');
  check(!p.errs.length, 'no page errors', p.errs);
}
async function skipper(browser) {
  const p = await page(browser);
  await p.go('mc-split1.html');
  await p.click('[data-lv="skip"]'); await p.go('cat-mc.html');
  check(/Level: Expert/.test(await p.box()), 'skipping keeps the full program, and is not asked again', await p.box());
  await p.click('[data-lv="pick"]');
  check(await p.evaluate(() => document.querySelector('[data-set="expert"]').getAttribute('aria-pressed')) === 'true', 'the picker marks the level in use');
  await p.click('[data-lv="label"]');
  check(/Level: Expert/.test(await p.box()), 'cancel changes nothing');
}
async function regular(browser) {
  const p = await page(browser, { mc_setlog_v1: JSON.stringify({ 'mc-s1-back|x-pull-ups-1': [{ d: '2026-12-01', sets: { 1: { w: '0', r: '8', ts: 1 } } }] }) });
  await p.go('cat-mc.html');
  check(/Level: Expert/.test(await p.box()), 'someone already training is not asked', await p.box());
  await p.go('mc-s1-legs.html');
  await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(400);
  const all = await lifts(p), allNames = await names(p);
  const q = await page(browser, level('advanced'));
  await q.go('mc-s1-legs.html');
  await q.waitForSelector('.mcl-strip', { state: 'attached' }); await q.waitForTimeout(400);
  const { full, adv, same } = paired(all, allNames, await lifts(q), await names(q));
  check(same && adv.length === full.length && adv.every((n, i) => n === full[i] - 1), 'Advanced logs one set fewer on every lift', [full, adv]);
  check(!q.errs.length && !p.errs.length, 'no page errors', p.errs.concat(q.errs));
}
async function owner(browser) {
  const p = await page(browser, Object.assign(level('novice'), { mc_pm_owner_seen: '1', mc_program_version_v1: '{"mc":"original"}' }));
  await p.go('cat-mc.html');
  check(!(await p.box()) && await p.evaluate(() => document.querySelectorAll('.mpt-row[data-mpt-day]').length) === 6, 'the owner\'s Original has no level');
}

// Strength & Supersets: a novice week is another week, so Home has to follow it.
const ssLevel = (l) => ({ mc_program_level_v1: JSON.stringify({ ss: l }), mc_active_prog: JSON.stringify({ id: 'ss', name: 'Strength & Supersets' }) });
const ssSets = async (p, q) => { await p.go('cat-strength.html?' + q); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(500); return lifts(p); };
async function ssNew(browser) {
  const p = await page(browser);
  await p.go('cat-strength.html');
  check(/Question 1 of 3/.test(await p.box()), 'ss: someone new is asked', await p.box());
  for (const a of [0, 0, 0]) await p.click('[data-ans="' + a + '"]');
  check(await small(p) === 0, 'ss: level buttons are 48px and on screen');
  await Promise.all([p.waitForNavigation(), p.click('[data-set="novice"]')]);
  await p.waitForSelector('.mpt-row[data-mpt-day]', { state: 'attached' });
  const rows = await p.evaluate(() => [...document.querySelectorAll('.mpt-row[data-mpt-day]')].map((r) => r.getAttribute('data-mpt-day')));
  check(rows.length && rows.every((r) => /^full-/.test(r)), 'ss: a novice sees the three full-body days', rows);
  check((await ssSets(p, 'day=full-a&week=2')).join() === '3,3,2,2,2,2', 'ss: a novice day has its sets', await lifts(p));
  check(await p.evaluate(() => !document.getElementById('mcLevel').offsetHeight), 'ss: the level bar stays off a workout');
  check(/Week 2 · Novice/.test(await p.evaluate(() => document.getElementById('workoutWeekBadge').textContent)), 'ss: the workout names the level');
  check((await ssSets(p, 'day=full-a&week=6')).join() === '2,2,1,1,1,1', 'ss: week 6 is easier for a novice', await lifts(p));
  // Home opens a workout directly, so someone new is asked there too.
  const h = await page(browser);
  await h.go('cat-strength.html?day=legs&week=1');
  check(/Question 1 of 3/.test(await h.box()), 'ss: someone new is asked on a workout opened from Home', await h.box());
  for (const a of [0, 0, 0]) await h.click('[data-ans="' + a + '"]');
  await Promise.all([h.waitForNavigation(), h.click('[data-set="novice"]')]);
  await h.waitForSelector('.mpt-row[data-mpt-day]', { state: 'attached' });
  const seen = await h.evaluate(() => document.body.innerText);
  check(/3 days\/wk/.test(seen) && !/5 days/.test(seen) && !/Intermediate/.test(seen), 'ss: choosing Novice there opens the novice program page');
  check(!p.errs.length && !h.errs.length, 'ss: no page errors', p.errs.concat(h.errs));
}
async function ssHome(browser) {
  // Trained on Expert, with day 1 done, then moved to Novice.
  const p = await page(browser, Object.assign(ssLevel('expert'), { mc_program_progress_v1: JSON.stringify({ ss: { startedAt: '2026-12-01T12:00:00Z', weeks: 6, perWeek: 7,
    order: ['legs', 'chest', 'back_shoulders', 'arms_forearms', 'cardio_calves'], rest: [6, 7], completed: { 1: { ts: 1764600000000, workoutId: 'legs', week: 1 } }, cursor: 2, ts: 1764600000000 } }) }));
  await p.go('dashboard.html');
  check(/Chest/.test(await p.evaluate(() => document.body.innerText)), 'ss: Home shows the Expert day');
  await p.go('cat-strength.html');
  await p.click('[data-lv="pick"]');
  check(/starts the 6 weeks again/.test(await p.box()), 'ss: the picker says the weeks start again', await p.box());
  await Promise.all([p.waitForNavigation(), p.click('[data-set="novice"]')]);
  await p.go('dashboard.html');
  const txt = await p.evaluate(() => document.body.innerText);
  check(/Full Body A/.test(txt), 'ss: Home opens on Full Body A');
  const wk = await p.evaluate(() => { const P = MC_PROGRAM_PROGRESS, d = P.defFromSchedule(MC_PM_DATA.program('ss').schedule); return P.week('ss', 1, d).map((x) => x.workoutId || '-').join(); });
  check(wk === 'full-a,-,full-b,-,full-c,-,-', 'ss: three days with a day off after each', wk);
  check(!p.errs.length, 'ss: no page errors', p.errs);
}
async function ssAdvanced(browser) {
  const p = await page(browser, { 'mc_setlog_v1': JSON.stringify({ 'cat-strength|x-barbell-squat-1': [{ d: '2026-12-01', sets: { 1: { w: '100', r: '5', ts: 1 } } }] }) });
  await p.go('cat-strength.html');
  check(/Level: Expert/.test(await p.box()), 'ss: someone already training is not asked', await p.box());
  const all = await ssSets(p, 'day=legs&week=1'), q = await page(browser, ssLevel('advanced')), adv = await ssSets(q, 'day=legs&week=1');
  // Expert's second card is the back-off set, which only Expert has.
  check(/ \(back-off\)$/.test((await names(p))[1]) && all[1] === 1 && !(await names(q)).some((n) => /back-off/.test(n)), 'ss: only Expert has the back-off set', all);
  const full = all.filter((n, i) => i !== 1);
  check(adv.length === full.length && adv.every((n, i) => n === Math.max(1, full[i] - 1)), 'ss: Advanced logs one set fewer on every lift', [full, adv]);
  check(/25–50 reps/.test(await q.evaluate(() => document.getElementById('workoutContent').textContent)), 'ss: the finisher is half');
  // Another level's stored week opens the days of this one.
  const o = await page(browser, Object.assign(ssLevel('expert'), { mc_program_progress_v1: JSON.stringify({ ss: { order: ['full-a', 'full-b', 'full-c'], rest: [2, 4, 6, 7], weekOrder: { 1: ['full-b', 'full-a', 'full-c'] }, completed: {}, ts: 1 } }) }));
  await o.go('dashboard.html');
  check(/Legs/.test(await o.evaluate(() => document.body.innerText)) && !/Full Body/.test(await o.evaluate(() => document.body.innerText)), 'ss: a stale week order is dropped');
  check(!q.errs.length && !p.errs.length && !o.errs.length, 'ss: no page errors', p.errs.concat(q.errs, o.errs));
}

// The Modality Matrix: another week and another length, so Home follows it too.
const mmLevel = (l) => ({ mc_program_level_v1: JSON.stringify({ mm: l }), mc_active_prog: JSON.stringify({ id: 'mm', name: 'The Modality Matrix' }) });
const mmSets = async (p, u) => { await p.go(u); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(500); return lifts(p); };
async function mmNew(browser) {
  const p = await page(browser);
  await p.go('cat-mm.html');
  check(/Question 1 of 3/.test(await p.box()), 'mm: someone new is asked', await p.box());
  for (const a of [0, 0, 0]) await p.click('[data-ans="' + a + '"]');
  check(await small(p) === 0, 'mm: level buttons are 48px and on screen');
  await Promise.all([p.waitForNavigation(), p.click('[data-set="novice"]')]);
  await p.waitForSelector('.mmx-c', { state: 'attached' });
  const seen = await p.evaluate(() => document.body.innerText);
  check(/12 weeks/i.test(seen) && !/15[ -]week|Conditioning Corner|Weeks 11/i.test(seen), 'mm: the page describes the novice program', (seen.match(/.*(15[ -]week|Conditioning Corner|Weeks 11).*/i) || [])[0]);
  check(await p.evaluate(() => document.querySelectorAll('.mmx-c').length) === 12, 'mm: twelve squares');
  check((await mmSets(p, 'mm-p2.html?week=1&day=3')).join() === '3,3,3,3,2,2', 'mm: a novice day has its sets', await lifts(p));
  const day = await p.evaluate(() => document.getElementById('app').textContent + document.getElementById('programSummary').textContent);
  check(/Load · Novice/.test(day) && /3 days a week/.test(day) && !/4-on|5-week|undefined|AMRAP/i.test(day), 'mm: the workout names the level');
  check(await p.evaluate(() => document.querySelectorAll('.wtab').length === 4 && document.documentElement.scrollWidth <= innerWidth && !document.getElementById('mcLevel')), 'mm: four weeks, nothing off the side, no question');
  check(await p.evaluate(() => MC_PROGRAM_DAY.current().week) === 5, 'mm: phase 2 week 1 is week 5 for a novice');
  // Home opens a workout directly, so someone new is asked there too.
  const h = await page(browser);
  await h.go('mm-p1.html?day=1');
  check(/Question 1 of 3/.test(await h.box()), 'mm: someone new is asked on a workout opened from Home', await h.box());
  await h.evaluate(() => MM.showDayList());
  check(/Question 1 of 3/.test(await h.box()), 'mm: the question stays while they look around');
  for (const a of [0, 0, 0]) await h.click('[data-ans="' + a + '"]');
  await Promise.all([h.waitForNavigation(), h.click('[data-set="novice"]')]);
  await h.waitForSelector('.mc-day-row', { state: 'attached' });
  check(await h.evaluate(() => document.querySelectorAll('.mc-day-row').length) === 3, 'mm: choosing Novice there shows three days');
  check(!p.errs.length && !h.errs.length, 'mm: no page errors', p.errs.concat(h.errs));
}
async function mmAdvanced(browser) {
  // Trained on Expert with day 1 done, then moved to Novice.
  const p = await page(browser, Object.assign(mmLevel('expert'), { mc_program_progress_v1: JSON.stringify({ mm: { startedAt: '2026-12-01T12:00:00Z', weeks: 15, perWeek: 7,
    rest: [5], completed: { 1: { ts: 1764600000000, workoutId: 'p1-1', week: 1 } }, cursor: 2, ts: 1764600000000 } }) }));
  await p.go('dashboard.html');
  check(/Arms/.test(await p.evaluate(() => document.body.innerText)), 'mm: Home shows the Expert day');
  const full = await mmSets(p, 'mm-p1.html?week=1&day=1');
  await p.go('cat-mm.html');
  await p.click('[data-lv="pick"]');
  check(/again at week 1/.test(await p.box()), 'mm: the picker says the program starts again', await p.box());
  await Promise.all([p.waitForNavigation(), p.click('[data-set="novice"]')]);
  await p.go('dashboard.html');
  check(/Full Body A/.test(await p.evaluate(() => document.body.innerText)), 'mm: Home opens on Full Body A');
  const wk = await p.evaluate(() => MC_PROGRAM_PROGRESS.week('mm', 5, MC_PROGRAM_PROGRESS.defFromSchedule(MC_PM_DATA.program('mm').schedule)).map((x) => x.workoutId || '-').join());
  check(wk === 'p2-1,-,p2-3,-,p2-5,-,-', 'mm: week 5 is the first barbell week', wk);
  const q = await page(browser, mmLevel('advanced')), adv = await mmSets(q, 'mm-p1.html?week=1&day=1');
  // The burnouts on lifts 6 and 7 go too.
  check(adv.length === 10 && adv.every((n, i) => n === full[i] - (i === 5 || i === 6 ? 3 : 1)), 'mm: Advanced logs one set fewer on every lift', [full, adv]);
  check(/Build · Advanced/.test(await q.evaluate(() => document.querySelector('.eyebrow').textContent)), 'mm: the workout names the level');
  const s = await page(browser, { mc_setlog_v1: JSON.stringify({ 'mm-p1|x-flat-db-press': [{ d: '2026-12-01', sets: { 1: { w: '50', r: '5', ts: 1 } } }] }) });
  await s.go('mm-p1.html?day=1');
  check(await s.evaluate(() => !document.getElementById('mcLevel')), 'mm: someone already training is not asked');
  check(!p.errs.length && !q.errs.length && !s.errs.length, 'mm: no page errors', p.errs.concat(q.errs, s.errs));
}

// Kitchen Sink: a novice trains the Split 5 page only, with its own eight weeks.
const ksLevel = (l) => ({ mc_program_level_v1: JSON.stringify({ ks: l }) });
const ksSets = async (p, u) => { await p.go(u); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(500); return lifts(p); };
async function ksNew(browser) {
  const p = await page(browser);
  await p.go('cat-ks.html');
  check(/Question 1 of 3/.test(await p.box()), 'ks: someone new is asked', await p.box());
  for (const a of [0, 1, 1]) await p.click('[data-ans="' + a + '"]');
  check(await small(p) === 0, 'ks: level buttons are 48px and on screen');
  await Promise.all([p.waitForNavigation(), p.click('[data-set="novice"]')]);
  await p.waitForSelector('.mpt-row[data-mpt-day]', { state: 'attached' });
  const rows = await p.evaluate(() => [...document.querySelectorAll('.mpt-row[data-mpt-day]')].map((r) => r.getAttribute('data-mpt-day')));
  check(rows.join() === 'kitchen-sink-s5', 'ks: a novice sees one split', rows);
  const seen = await p.evaluate(() => document.body.innerText);
  check(!/Every intensifier|six splits/i.test(seen) && /3 days a week/i.test(seen), 'ks: the page describes the novice program');
  check((await ksSets(p, 'kitchen-sink-s5.html?week=1&day=1')).join() === '3,3,2,2,2,2', 'ks: week 1 has its sets', await lifts(p));
  check(/Week 1 · Novice/.test(await p.evaluate(() => document.querySelector('.phase-note').textContent)), 'ks: the workout names the level');
  check(!(await p.evaluate(() => /~35 sets|3×AMRAP/.test(document.body.innerText))), 'ks: no Expert totals on a novice workout');
  check((await ksSets(p, 'kitchen-sink-s5.html?week=8&day=3')).join() === '3,3,2,2,4,2,2,3', 'ks: week 8 has its sets, two mini-sets and a drop', await lifts(p));
  check(await p.evaluate(() => document.querySelectorAll('.tab').length === 8 && document.documentElement.scrollWidth <= innerWidth), 'ks: eight weeks, nothing off the side');
  check(!p.errs.length, 'ks: no page errors', p.errs);
}
async function ksAdvanced(browser) {
  const p = await page(browser, { mc_setlog_v1: JSON.stringify({ 'iron-engine|x-bb-bench-press-1': [{ d: '2026-12-01', sets: { 1: { w: '100', r: '5', ts: 1 } } }] }) });
  await p.go('cat-ks.html');
  check(/Level: Expert/.test(await p.box()), 'ks: someone already training is not asked', await p.box());
  const q = await page(browser, ksLevel('advanced'));
  for (const u of ['kitchen-sink.html', 'iron-engine.html']) {
    const full = await ksSets(p, u + '?week=1&day=1'), adv = await ksSets(q, u + '?week=1&day=1');
    check(adv.length === 10 && adv.every((n, i) => n === full[i] - (i === 8 ? 2 : 1)), 'ks: Advanced logs one set fewer on every lift, and one drop, in ' + u, [full, adv]);
    check(await q.evaluate(() => /~25 sets/.test(document.querySelector('.sum-section').textContent) && /1 immediate drop/.test(document.getElementById('app').textContent)), 'ks: ' + u + ' states the Advanced totals');
  }
  check(!q.errs.length && !p.errs.length, 'ks: no page errors', p.errs.concat(q.errs));
}

// Project Muscle Confusion: no Novice, so a beginner is pointed to Mike Cross.
const pmcSets = async (p, id, w) => { await p.go('pmc-workout.html?r=' + id + w + '#' + id + '-w' + w); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(500); return lifts(p); };
async function pmcNew(browser) {
  const p = await page(browser);
  await p.go('cat-pmc.html');
  check(/Question 1 of 3/.test(await p.box()), 'pmc: someone new is asked', await p.box());
  for (const a of [0, 1, 2]) await p.click('[data-ans="' + a + '"]');
  check(/not built for beginners/.test(await p.box()) && /Open Mike Cross/.test(await p.box()) && !/Expert/.test(await p.box()), 'pmc: a beginner is pointed to Mike Cross', await p.box());
  check(await small(p) === 0 && await p.evaluate(() => document.querySelector('#mcLevel a').getBoundingClientRect().height >= 48), 'pmc: buttons are 48px and on screen');
  await Promise.all([p.waitForNavigation(), p.click('[data-set="advanced"]')]);
  check(/Level: Advanced/.test(await p.box()), 'pmc: or can train Advanced here', await p.box());
  const q = await page(browser);
  await q.go('cat-pmc.html');
  for (const a of [2, 2, 0]) await q.click('[data-ans="' + a + '"]');
  check(/We suggest Advanced/.test(await q.box()) && !/Novice/.test(await q.box()), 'pmc: few days a week is not a beginner', await q.box());
  await q.click('[data-set="expert"]'); await q.waitForLoadState('load');
  const r = await page(browser);
  await r.go('cat-pmc.html');
  for (const a of [1, 0, 0]) await r.click('[data-ans="' + a + '"]');
  await Promise.all([r.waitForNavigation(), r.click('#mcLevel a')]);
  check(/cat-mc\.html/.test(r.url()) && /Question 1 of 3/.test(await r.box()), 'pmc: the link opens Mike Cross, which asks', r.url());
  check(!p.errs.length && !q.errs.length && !r.errs.length, 'pmc: no page errors', p.errs.concat(q.errs, r.errs));
}
async function pmcAdvanced(browser) {
  const lv = (l) => ({ mc_program_level_v1: JSON.stringify({ pmc: l }) });
  const p = await page(browser, { mc_setlog_v1: JSON.stringify({ 'pmc-workout|x-leg-press': [{ d: '2026-12-01', sets: { 1: { w: '100', r: '5', ts: 1 } } }] }) }), q = await page(browser, lv('advanced'));
  await p.go('cat-pmc.html');
  check(/Level: Expert/.test(await p.box()), 'pmc: someone already training is not asked', await p.box());
  // `off` drop sets come off too, a row each.
  for (const [id, w, off] of [['split1_chest', 1, 0], ['split6_deltsarms', 4, 2], ['split4_chesttris', 3, 0]]) {
    const { full, adv, same } = paired(await pmcSets(p, id, w), await names(p), await pmcSets(q, id, w), await names(q));
    check(same && adv.length === full.length && adv.every((n, i) => n < full[i]) && full.reduce((a, n, i) => a + n - adv[i], 0) === full.length + off, 'pmc: Advanced logs one set fewer on every lift, ' + id + ' week ' + w, [full, adv]);
  }
  check(/Advanced/.test(await q.evaluate(() => document.querySelector('.eyebrow').textContent)), 'pmc: the workout names the level');
  check(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pmc: nothing off the side');
  await q.go('pmc-split7.html');
  check(!/3 rounds/i.test(await q.evaluate(() => document.body.innerText)) && /2 rounds/i.test(await q.evaluate(() => document.body.innerText)), 'pmc: Split 7 says 2 rounds');
  await q.go('pmc-s7-giant.html');
  check(await q.evaluate(() => /2 rounds/i.test(document.body.innerText) && !/3 rounds/i.test(document.body.innerText)), 'pmc: and its workout does');
  await q.go('cat-pmc.html');
  await q.evaluate(() => showWorkout('split1_legs', 1));
  check(await q.evaluate(() => /Advanced/.test(document.getElementById('workoutEyebrow').textContent) && !document.getElementById('mcLevel').offsetHeight && /Easy Pull-Ups|WARMUP/.test(document.body.innerText) === /Easy Pull-Ups/.test(document.body.innerText)), 'pmc: the program page opens it at the level, without the label');
  check(!p.errs.length && !q.errs.length, 'pmc: no page errors', p.errs.concat(q.errs));
}

// High-Volume: no Novice either.
const hvSets = async (p, w, d) => { await p.go('hv-block.html?week=' + w + '&day=' + d); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(500); return lifts(p); };
async function hvNew(browser) {
  const p = await page(browser);
  await p.go('cat-hv.html');
  check(/Question 1 of 3/.test(await p.box()), 'hv: someone new is asked', await p.box());
  for (const a of [0, 0, 2]) await p.click('[data-ans="' + a + '"]');
  check(/not built for beginners/.test(await p.box()) && /Open Mike Cross/.test(await p.box()), 'hv: a beginner is pointed to Mike Cross', await p.box());
  check(await small(p) === 0, 'hv: buttons are 48px and on screen');
  await Promise.all([p.waitForNavigation(), p.click('[data-set="advanced"]')]);
  check(/Level: Advanced/.test(await p.box()), 'hv: or can train Advanced here', await p.box());
  check(await p.evaluate(() => /4×20/.test(document.body.textContent) && !/5×20/.test([...document.querySelectorAll('.week-overview')].map(e => e.textContent).join())), 'hv: the program page shows the level\'s sets');
  check(!p.errs.length, 'hv: no page errors', p.errs);
}
async function hvAdvanced(browser) {
  const p = await page(browser, { mc_setlog_v1: JSON.stringify({ 'hv-block|x-barbell-bench-press': [{ d: '2026-12-01', sets: { 1: { w: '100', r: '5', ts: 1 } } }] }) });
  const q = await page(browser, { mc_program_level_v1: JSON.stringify({ hv: 'advanced' }) });
  await p.go('cat-hv.html');
  check(/Level: Expert/.test(await p.box()), 'hv: someone already training is not asked', await p.box());
  for (const [w, d] of [[1, 1], [2, 1], [3, 1], [4, 2]]) {
    const full = await hvSets(p, w, d), adv = await hvSets(q, w, d);
    check(full.length >= 6 && adv.length === full.length && adv.every((n, i) => n === full[i] - 1), 'hv: Advanced logs one set fewer on every lift, week ' + w + ' day ' + d, [full, adv]);
  }
  check(await q.evaluate(() => /Circuit · 4 rounds/i.test(document.body.textContent) && /Template · Advanced/.test(document.body.textContent)), 'hv: the circuit says 4 rounds and the page names the level');
  check(await p.evaluate(() => /Circuit · 5 rounds/i.test(document.body.textContent) && !/· Advanced/.test(document.body.textContent)), 'hv: Expert keeps 5');
  check(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'hv: nothing off the side');
  check(!p.errs.length && !q.errs.length, 'hv: no page errors', p.errs.concat(q.errs));
}

// Built to Last: no Novice either, and the test is the same at both levels.
async function btlLevels(browser) {
  const n = await page(browser), q = await page(browser, { mc_program_level_v1: JSON.stringify({ btl: 'advanced' }) }), x = await page(browser, { mc_program_level_v1: JSON.stringify({ btl: 'expert' }) });
  await n.go('cat-btl.html');
  check(/Question 1 of 3/.test(await n.box()), 'btl: someone new is asked', await n.box());
  for (const a of [0, 0, 2]) await n.click('[data-ans="' + a + '"]');
  check(/not built for beginners/.test(await n.box()) && /Open Mike Cross/.test(await n.box()), 'btl: a beginner is pointed to Mike Cross', await n.box());
  check(await small(n) === 0, 'btl: buttons are 48px and on screen');
  const sets = async (p, w) => { await p.go('btl-block.html?week=' + w + '&day=1'); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(500); return lifts(p); };
  for (const w of [2, 4]) {
    const full = await sets(x, w), adv = await sets(q, w);
    check(full.length === 8 && adv.every((k, i) => k === full[i] - 1), 'btl: Advanced logs one set fewer on every lift, week ' + w, [full, adv]);
  }
  const f8 = await sets(x, 8), a8 = await sets(q, 8);
  check(JSON.stringify(f8) === JSON.stringify(a8) && f8[1] === 1, 'btl: week 8 is the same test', [f8, a8]);
  check(await q.evaluate(() => /Built to Last · Advanced/.test(document.body.textContent) && document.documentElement.scrollWidth <= innerWidth), 'btl: the page names the level and fits');
  check(!n.errs.length && !q.errs.length && !x.errs.length, 'btl: no page errors', n.errs.concat(q.errs, x.errs));
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([newcomer, skipper, regular, owner, ssNew, ssHome, ssAdvanced, ksNew, ksAdvanced, mmNew, mmAdvanced, pmcNew, pmcAdvanced, hvNew, hvAdvanced, btlLevels].map((f) => f(browser).catch((e) => check(false, f.name, e.message.split('\n')[0]))));
  await browser.close();
  console.log('\ntest-mc-level: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
