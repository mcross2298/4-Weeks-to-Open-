#!/usr/bin/env node
'use strict';
/* test-mc-level.js: the Novice / Advanced / Expert level of Mike Cross'
   Favorite Splits, on the real pages (levels-roadmap.md).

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
  const full = await lifts(p);
  const q = await page(browser, level('advanced'));
  await q.go('mc-s1-legs.html');
  await q.waitForSelector('.mcl-strip', { state: 'attached' }); await q.waitForTimeout(400);
  const adv = await lifts(q);
  check(adv.length === full.length && adv.every((n, i) => n === full[i] - 1), 'Advanced logs one set fewer on every lift', [full, adv]);
  check(!q.errs.length && !p.errs.length, 'no page errors', p.errs.concat(q.errs));
}
async function owner(browser) {
  const p = await page(browser, Object.assign(level('novice'), { mc_pm_owner_seen: '1', mc_program_version_v1: '{"mc":"original"}' }));
  await p.go('cat-mc.html');
  check(!(await p.box()) && await p.evaluate(() => document.querySelectorAll('.mpt-row[data-mpt-day]').length) === 6, 'the owner\'s Original has no level');
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([newcomer, skipper, regular, owner].map((f) => f(browser).catch((e) => check(false, f.name, e.message.split('\n')[0]))));
  await browser.close();
  console.log('\ntest-mc-level: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
