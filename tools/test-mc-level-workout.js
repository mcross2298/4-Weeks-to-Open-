#!/usr/bin/env node
'use strict';
/* test-mc-level-workout.js: a whole workout at every level, on the real pages, with a
   stand-in cloud (tools/fake-cloud.js) and two phones (levels-roadmap.md).
   test-mc-level.js checks what a level shows; this one trains it: every set logged,
   part of it with no signal, finished, found in History, and seen on another phone.
   Then the same workout again with the level changed half way.

     node tools/test-mc-level-workout.js <baseUrl> [--only "ks novice"]           */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const { load } = require('./level-programs');
const SL = require('../mc-setlog.js');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) { console.error('usage: node tools/test-mc-level-workout.js <baseUrl> [--only "ks novice"]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';

let pass = 0, fail = 0, browser;
const ok = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++; console.error('  ✗ ' + name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, want, ms) {
  const end = Date.now() + (ms || 8000); let v;
  do { v = await fn(); if (JSON.stringify(v) === JSON.stringify(want)) return v; await sleep(150); } while (Date.now() < end);
  return v;
}
// program, level, the page that trains it, which workout that is in level-programs.js
const VERSIONS = [
  ['mc', 'novice', 'mc-s5-legs.html?w=1', 's5-legs'], ['mc', 'advanced', 'mc-s1-back.html?w=1', 's1-back'],
  ['ss', 'novice', 'cat-strength.html?day=full-a&week=1', 'full-a'], ['ss', 'advanced', 'cat-strength.html?day=legs&week=1', 'legs'],
  ['ks', 'novice', 'kitchen-sink-s5.html?week=1&day=1', 'kitchen-sink-s5'], ['ks', 'advanced', 'kitchen-sink.html?week=1&day=1', 'kitchen-sink'],
  ['mm', 'novice', 'mm-p1.html?week=1&day=1', 'p1'], ['mm', 'advanced', 'mm-p1.html?week=1&day=1', 'p1'],
  ['pmc', 'advanced', 'pmc-workout.html#split1_chest-w1', 'split1_chest'], ['hv', 'advanced', 'hv-block.html?week=1&day=1', 'hv'],
  ['btl', 'advanced', 'btl-block.html?week=1&day=1', 'btl']
];
const ET = (d, t) => '2026-11-' + d + 'T' + (t || '18:00') + ':00-05:00';
const phone = (cloud, when, seed) => cloud.device(browser, { base, at: when, seed: Object.assign({ mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) }, seed) });
const open = async (d, url) => {
  await d.page.goto('about:blank');        // a page whose workout is only in the # would not reload
  await d.open(url, 300); await d.page.waitForSelector('.mcl-strip', { state: 'attached' }); await sleep(900);
};
const plan = (d) => d.page.evaluate(() => [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip')).map((c) => MCSetlogUtil.plannedSetCount(c)));
// Tick up to n sets the way a thumb does it, one row at a time.
async function tick(d, n) {
  for (let i = 0; i < n; i++) {
    const did = await d.page.evaluate(() => {
      for (const card of [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))) {
        const wrap = card.querySelector('.mcl-wrap');
        if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
        const ck = card.querySelector('.mcl-wrap .mcl-row:not(.mcl-carried) .mcl-ck:not(.done)');
        if (!ck) continue;
        [['.mcl-w', '50'], ['.mcl-r', '8']].forEach(([s, v]) => {
          const el = ck.closest('.mcl-row').querySelector(s);
          if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
        });
        ck.click(); return true;
      }
      return false;
    });
    if (!did) return i;
    await sleep(60);
  }
  return n;
}
const ticked = (d) => d.page.evaluate(() => document.querySelectorAll('.mcl-ck.done').length);
const push = async (d) => { await d.page.evaluate(() => MC_SYNC.push()); await sleep(300); };
const finish = async (d) => { await d.page.evaluate(() => _FW.confirm()); await sleep(900); };
const logged = (d) => d.page.evaluate(() => MC_LOG.readAllWorkouts().map((w) => MC_LOG.readSets(w).map((s) => s.name)));
const levelOf = async (d, prog) => ((await d.get('mc_program_level_v1')) || {})[prog];

async function train([prog, level, url, id]) {
  const who = prog + ' ' + level, c = new FakeCloud(), a = await phone(c, ET('03'), { mc_program_level_v1: JSON.stringify({ [prog]: level }) });
  const day = load(prog, level).find((d) => d.id === id && d.week === 1), lifts = day.groups.reduce((x, g) => x.concat(g.lifts), []);
  await open(a, url);
  // The page and the program data have to agree, lift by lift.
  const rows = await plan(a), total = rows.reduce((x, y) => x + y, 0);
  ok(who + ': a row for every set the program asks for', rows, lifts.map((l) => { const d = SL.parseDrop('', l.sets); return SL.setCount(SL.stripDrop(l.sets)) + (d.is ? d.drops.length : 0); }));
  await tick(a, 2);
  a.signal = false; await tick(a, 2); await sleep(300); a.signal = true;
  await a.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await tick(a, 99);
  ok(who + ': every set ticks', await ticked(a), total);
  ok(who + ': the cloud gets them all, with a gap in the signal', await until(() => c.rows.length, total, 12000), total);
  await finish(a); await push(a);
  const log = await logged(a);
  ok(who + ': one workout, every set in it', log.map((w) => w.length), [total]);
  ok(who + ': every lift is named', [...new Set(log[0])].filter((n) => !n || /[|_]/.test(n)), []);
  await a.open('workout-logs.html', 900);
  ok(who + ': History lists it', await a.page.evaluate((n) => document.body.innerText.includes(n + ' sets'), total), true);
  await a.open('dashboard.html', 1200);
  ok(who + ': Home has nothing to resume', await a.page.evaluate(() => document.querySelectorAll('.mcr-banner').length), 0);
  // Another phone, signed in for the first time.
  const b = await phone(c, ET('03', '20:00')); await b.open('dashboard.html', 2200);
  ok(who + ': the other phone has the level', await levelOf(b, prog), level);
  ok(who + ': and the workout', (await logged(b)).map((w) => w.length), [total]);
  await open(b, url);
  ok(who + ': and the same sets to do', await plan(b), rows);
  // Next week, the same lifts start from what was done.
  await a.at(ET('10')); await open(a, url);
  ok(who + ': a new day starts unticked', await ticked(a), 0);
  const w = await a.page.evaluate(() => { document.querySelector('.mcl-strip').click(); const r = document.querySelector('.mcl-row .mcl-w'); return r ? r.value : 'no box'; });
  ok(who + ': the first lift starts from last time\'s weight', +w >= 50 && +w <= 60, true);
  ok(who + ': no page errors', a.errors.concat(b.errors), []);
  await a.ctx.close(); await b.ctx.close();
}
// The level changed half way through, on the program's own page, then finished.
async function change([prog, level, url]) {
  const who = prog + ' ' + level + ', changed half way', c = new FakeCloud();
  const a = await phone(c, ET('03'), { mc_program_level_v1: JSON.stringify({ [prog]: level }) });
  await open(a, url); await tick(a, 4); await push(a);
  await a.open({ mc: 'cat-mc.html', ss: 'cat-strength.html', ks: 'cat-ks.html', mm: 'cat-mm.html', pmc: 'cat-pmc.html', hv: 'cat-hv.html', btl: 'cat-btl.html' }[prog], 900);
  // This page reopens the workout you are in; its own way out comes first.
  if (prog === 'ss') await a.page.getByText('All Workouts').first().click();
  await a.page.click('[data-lv="pick"]');
  await Promise.all([a.page.waitForNavigation(), a.page.click('[data-set="expert"]')]);
  ok(who + ': the level is Expert', await levelOf(a, prog), 'expert');
  // A novice's workout may not exist at Expert, so train the one the program opens.
  await open(a, level === 'novice' && prog === 'ss' ? 'cat-strength.html?day=legs&week=1' : url);
  await tick(a, 2); await finish(a); await push(a);
  const log = await logged(a);
  ok(who + ': no set is lost or doubled', log.reduce((n, w) => n + w.length, 0), 6);
  ok(who + ': one workout', log.length, 1);
  ok(who + ': the cloud agrees', await until(() => c.rows.length, 6), 6);
  ok(who + ': no page errors', a.errors, []);
  await a.ctx.close();
}

(async () => {
  browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const jobs = [];
  VERSIONS.filter((v) => !only || only === v[0] + ' ' + v[1]).forEach((v) => jobs.push([train, v], [change, v]));
  if (!jobs.length) { console.error('no version called ' + only); process.exit(2); }
  const worker = async () => {
    while (jobs.length) {
      const [f, v] = jobs.shift();
      try { await f(v); } catch (e) { fail++; console.error('  ✗ ' + v[0] + ' ' + v[1] + ' ' + f.name + ' stopped: ' + e.message.split('\n')[0]); }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  await browser.close();
  console.log(fail ? 'test-mc-level-workout: ' + fail + ' FAILED of ' + (pass + fail) : 'test-mc-level-workout: all ' + pass + ' checks passed');
  process.exit(fail ? 1 : 0);
})();
