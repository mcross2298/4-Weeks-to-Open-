#!/usr/bin/env node
'use strict';
/* test-mc-easy-week.js: the optional easy week between two splits, and Split
   4's Revised-only back workout (cross-program-roadmap.md, XP-07 and XP-11).

   Logs a real set in week 4 of a split's last workout, takes the offer on the
   split's page, and counts the set rows that follow. The offer must not show
   before that, on the owner's Original, after a skip, or after seven days.

   Usage: NODE_PATH=<dir with playwright> node tools/test-mc-easy-week.js <baseUrl> */
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let pass = 0, fail = 0;
function check(ok, name, got) { ok ? pass++ : fail++; console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ': ' + JSON.stringify(got))); }

async function context(browser, day, seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.route((u) => !BASE.includes(u.host), (r) => r.abort());
  await ctx.clock.install({ time: new Date(day + 'T18:00:00-05:00') });
  await ctx.addInitScript((d) => {
    sessionStorage.setItem('mc_launched', '1');
    Object.keys(d).forEach((k) => { if (localStorage.getItem(k) == null) localStorage.setItem(k, d[k]); });
  }, seed || {});
  ctx.setDefaultTimeout(10000);
  return ctx;
}
async function go(p, url) { await p.goto('about:blank'); await p.goto(BASE + '/' + url, { waitUntil: 'load' }); }
// Set rows on each lift, by name, and the note that says why they are fewer.
async function rows(p, url) {
  await go(p, url);
  await p.waitForSelector('.mcl-strip', { state: 'attached', timeout: 15000 });
  await p.waitForTimeout(500);
  return p.evaluate(() => [...document.querySelectorAll('.ex-card, .ss-ex, .ex-item')].filter((c) => c.querySelector('.mcl-wrap')).map((c) => ({
    n: MCSetlogUtil.plannedSetCount(c), note: (c.querySelector('.mcl-cut') || {}).textContent || '' })));
}
async function tick(p) {
  return p.evaluate(() => {
    const card = [...document.querySelectorAll('.ex-card, .ss-ex, .ex-item')].find((c) => c.querySelector('.mcl-strip') && c.offsetParent);
    const next = () => card.querySelector('.mcl-wrap.open .mcl-ck:not(.done)');
    if (!next()) card.querySelector('.mcl-strip').click();
    const ck = next(); if (!ck) return false;
    [['.mcl-w', '100'], ['.mcl-r', '8']].forEach(([s, v]) => { const i = ck.closest('.mcl-row').querySelector(s); if (i) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    ck.click(); return true;
  });
}
async function card(p, url) {
  await go(p, url); await p.waitForTimeout(300);
  return p.evaluate(() => { const c = document.getElementById('mcEasyWeek'); return c ? c.textContent : ''; });
}
const total = (r) => r.reduce((n, x) => n + x.n, 0);

async function split(browser, o) {
  const ctx = await context(browser, '2026-12-10'), p = await ctx.newPage();
  check(!(await card(p, o.hub)), o.hub + ' offers nothing before the split is done');
  const full = await rows(p, o.last);
  check(await tick(p), o.hub + ' last workout logs a set');
  await p.waitForTimeout(600);
  check(/Want an easy week/.test(await card(p, o.hub)), o.hub + ' offers the easy week after week 4');
  const small = await p.evaluate(() => [...document.querySelectorAll('#mcEasyWeek button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 48 || r.right > innerWidth; }).length);
  check(small === 0, o.hub + ' buttons are 48px and on screen', small);
  await p.click('[data-easy="on"]');
  check(/Easy week is on/.test(await p.textContent('#mcEasyWeek')) && /Wednesday, Dec 16/.test(await p.textContent('#mcEasyWeek')), o.hub + ' says when it ends', await p.textContent('#mcEasyWeek'));
  const easy = await rows(p, o.other);
  check(easy.every((x) => /^Easy week/.test(x.note) && /short of failure/.test(x.note)), o.other + ' says why on every lift', easy.map((x) => x.note));
  await card(p, o.hub); await p.click('[data-easy="off"]');
  const back = await rows(p, o.other);
  check(back.every((x) => !x.note) && total(easy) < total(back) * 0.75 && total(easy) >= total(back) * 0.5, o.other + ' drops about a third, and End it now puts them back', [total(easy), total(back)]);
  check(!(await card(p, o.hub)), o.hub + ' does not ask again');
  check(full.length > 0 && full.every((x) => !x.note), o.last + ' was full before', full);
  await ctx.close();

  // Day 8, and the owner's Original.
  const k = o.k, on = JSON.stringify({ k, d: '2026-12-10', on: true });
  // A clean device: a page holding many workouts reopens an unfinished one.
  const other = await context(browser, '2026-12-10', { mc_easy_week_v1: on }), a = await other.newPage();
  const away = await rows(a, o.away);
  check(away.length > 0 && away.every((x) => !x.note), 'another split keeps its sets', away);
  await other.close();
  const late = await context(browser, '2026-12-17', { mc_easy_week_v1: on }), q = await late.newPage();
  check((await rows(q, o.other)).every((x) => !x.note), o.other + ' is back to full on day 8');
  await late.close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([
    split(browser, { hub: 'mc-split4.html', k: 'mc-s4', last: 'mc-s4-legs.html?w=4', other: 'mc-s4-back.html?w=2', away: 'mc-s1-back.html?w=2' }),
    split(browser, { hub: 'pmc-split4.html', k: 'pmc-split4', last: 'pmc-workout.html#split4_bistris-w4', other: 'pmc-workout.html#split4_legs2-w2', away: 'pmc-workout.html#split3_chest-w2' })
  ]);
  const ctx = await context(browser, '2026-12-10', { mc_pm_owner_seen: '1', mc_program_version_v1: '{"mc":"original"}' }), p = await ctx.newPage();
  await rows(p, 'mc-s4-legs.html?w=4'); await tick(p); await p.waitForTimeout(600);
  check(!(await card(p, 'mc-split4.html')), 'the Original offers no easy week');
  check(await p.evaluate(() => document.querySelectorAll('a.wcard[href^="mc-s4-"]').length === 4), 'the Original keeps its four workouts');
  await go(p, 'mc-s4-chest-tris.html?w=1');
  check(await p.evaluate(() => MC_NEXT_WORKOUT().t) === 'Split 4 · Shoulders', 'the Original goes on to Shoulders');
  await ctx.close();
  const rev = await context(browser, '2026-12-10'), r = await rev.newPage();
  await go(r, 'mc-s4-chest-tris.html?w=1');
  check(await r.evaluate(() => MC_NEXT_WORKOUT().t) === 'Split 4 · Back', 'the Revised split goes on to Back');
  await go(r, 'mc-s4-legs.html?w=4');
  check(await r.evaluate(() => MC_NEXT_WORKOUT().href) === 'mc-split4.html?w=4', 'the end of week 4 leads back to the split');
  await browser.close();
  console.log('\ntest-mc-easy-week: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
