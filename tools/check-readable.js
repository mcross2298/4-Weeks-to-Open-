#!/usr/bin/env node
'use strict';
/* check-readable.js — can a trained athlete read every line?
   check-contrast.js measures pages on an empty device, so a line that only shows
   once there is something to say (a streak, a resume banner, a finished day in the
   calendar) was never measured: the Stats streak line shipped unreadable in light.
   This loads the made-up athlete, opens what they open, and holds each screen in
   dark and light to WCAG AA. What only data or a tap brings up (LATE) is held to the
   13px floor too; text at rest is check-touch-targets.js's. No budget: a finding fails.

     node tools/check-readable.js <baseUrl> [--only stats]                      */
const { chromium } = require('playwright');
const { fixtureContext, openRoute } = require('./fixture-harness');
const { PROBE, MIN_RATIO } = require('./check-contrast');
const base = process.argv[2];
if (!base) { console.error('usage: node tools/check-readable.js <baseUrl> [--only name]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';

const wait = (p, ms) => p.waitForTimeout(ms);
const SCREENS = [
  ['home', 'dashboard.html'],
  ['home, calendar open', 'dashboard.html', (p) => p.evaluate(() => MCCalendar.focus())],
  ['home, resume banner', 'dashboard.html', async (p) => {
    await p.evaluate(() => {
      localStorage.setItem('mc_activity', JSON.stringify({ days: {}, last: { pageId: 'mm-p1.html', title: 'Chest', done: 2, total: 10, ts: Date.now() - 6e5, deviceId: localStorage.getItem('mc_device_id') || '' } }));
      localStorage.setItem('mc_discard_snapshot_v1', JSON.stringify({ pageId: 'mm-p2', workoutName: 'Barbell Split', ts: Date.now(), session: null, sets: { 'mm-p2|x': { d: '2026-01-01', sets: { 1: { w: 50, r: 8 } } } } }));
    });
    await p.reload({ waitUntil: 'load' }); await wait(p, 900);
    if (await p.locator('.mcr-banner').count() < 2) throw new Error('the resume and restore banners did not both show');
  }],
  ['programs', 'dashboard.html?tab=programs'],
  ['conditioning', 'dashboard.html?tab=conditioning'],
  ['nutrition', 'dashboard.html?tab=nutrition'],
  ['stats', 'stats.html'],
  ['history', 'workout-logs.html'],
  ['workout detail', 'workout-logs.html', async (p) => {
    const id = await p.evaluate(() => MC_LOG.readAllWorkouts()[0].id);
    await p.goto(base + '/workout-detail.html?id=' + encodeURIComponent(id)); await wait(p, 900);
  }],
  ['program page', 'cat-mm.html'],
  ['conditioning day', 'mm-p1.html?day=6'],
  ['workout, sets ticked', 'mm-p1.html?day=1', async (p) => {
    await p.evaluate(() => {
      const card = [...document.querySelectorAll('.ex-card')].find((c) => c.querySelector('.mcl-strip'));
      card.querySelector('.mcl-strip').click();
      const row = card.querySelector('.mcl-row');
      [['.mcl-w', '500'], ['.mcl-r', '8']].forEach(([s, v]) => { const i = row.querySelector(s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); });
      row.querySelector('.mcl-ck').click();
    });
    await wait(p, 900);
  }],
];

const LATE = '.mcr-banner, .cal-detail, .cal-legend, .gz-streak, .mcl-wrap, .streak-line';
const SMALL = (late) => {
  const out = [];
  document.querySelectorAll('body *').forEach((el) => {
    const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (!/[a-z0-9]/i.test(t) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    const px = parseFloat(getComputedStyle(el).fontSize), r = el.getBoundingClientRect();
    if (px >= 12.99 || r.width < 4 || r.height < 4 || !el.closest(late)) return;
    out.push('.' + (String(el.className.baseVal === undefined ? el.className : '').split(/\s+/)[0] || el.tagName.toLowerCase()) + ' ' + px + 'px "' + t.slice(0, 24) + '"');
  });
  return [...new Set(out)];
};

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const jobs = [];
  SCREENS.filter((s) => s[0].includes(only)).forEach((s) => ['dark', 'light'].forEach((t) => jobs.push([s, t])));
  let bad = 0; const n = jobs.length;
  const worker = async () => {
    while (jobs.length) {
      const [[name, page, act], theme] = jobs.shift();
      const ctx = await fixtureContext(browser, { width: 390 });
      await ctx.addInitScript((t) => { try { localStorage.setItem('mc_theme_mode', t); } catch (e) {} }, theme);
      try {
        const p = await openRoute(ctx, base, page);
        await wait(p, 900);
        if (act) await act(p);
        await wait(p, 500);
        const got = await p.evaluate(() => document.documentElement.getAttribute('data-theme') || 'dark');
        if (got !== theme) throw new Error('asked for ' + theme + ', the page is ' + got);
        const c = await p.evaluate(PROBE, Object.assign({ keep: 99 }, MIN_RATIO)), small = await p.evaluate(SMALL, LATE);
        if (c.bad || small.length) {
          bad++;
          console.error('FAIL ' + name + ' (' + theme + ')');
          [...new Set(c.worst)].forEach((w) => console.error('   contrast ' + w));
          small.forEach((w) => console.error('   small    ' + w));
        }
      } catch (e) { bad++; console.error('FAIL ' + name + ' (' + theme + '): ' + e.message.split('\n')[0]); }
      await ctx.close();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
  console.log(bad ? 'check-readable: ' + bad + ' of ' + n + ' screens fail' : 'check-readable: ' + n + ' screens, every line readable');
  process.exit(bad ? 1 : 0);
})();
