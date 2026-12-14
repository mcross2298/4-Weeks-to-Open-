#!/usr/bin/env node
/* check-home-hero.js — Home's day card: Start in thumb reach, actions in gold,
   the block track present (Beyond the fixes D3.1, home-finish-roadmap.md)

   Usage:  node tools/check-home-hero.js http://localhost:8080

   With the fixture athlete, at 375x667 and 390x844, dark and Sand:
   1. Start is fully on screen with no scroll, above every bottom bar.
   2. Start, the current day's mark and "Back up now" are gold.
   3. The track is in the day card, with exactly one current week.

   Hard pass/fail, not a ratchet. */
'use strict';
const { chromium } = require('playwright');
const { fixtureContext, openRoute } = require('./fixture-harness.js');

const baseUrl = (process.argv[2] || '').replace(/\/$/, '');
if (!baseUrl) { console.error('usage: node tools/check-home-hero.js <baseUrl>'); process.exit(2); }

const VIEWS = [
  { theme: 'dark', width: 375, height: 667 },
  { theme: 'dark', width: 390, height: 844 },
  { theme: 'light', width: 375, height: 667 },
  { theme: 'light', width: 390, height: 844 }
];

function probe() {
  const H = innerHeight;
  const out = { problems: [] };
  const start = document.querySelector('#dmHero .mdh-btn-primary');
  if (!start) { out.problems.push('no Start button in #dmHero'); return out; }
  const r = start.getBoundingClientRect();
  const bars = [...document.querySelectorAll('body *')].filter(e => {
    const s = getComputedStyle(e);
    if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden') return false;
    const b = e.getBoundingClientRect();
    return b.height > 0 && b.height < H * 0.5 && b.bottom > H * 0.6 && b.width >= innerWidth * 0.6 &&
      !e.closest('[role=dialog],[aria-modal=true],[data-mc-sheet]');
  });
  const floor = Math.min(H, ...bars.map(b => b.getBoundingClientRect().top));
  if (r.top < 0 || r.bottom > floor + 0.5) {
    out.problems.push('Start spans ' + Math.round(r.top) + '–' + Math.round(r.bottom) +
      'px; the screen ends at ' + Math.round(floor) + 'px above the nav');
  }
  const gold = (el, name) => {
    if (!el) { out.problems.push(name + ' not found'); return; }
    const s = getComputedStyle(el);
    const bg = s.backgroundImage + ' ' + s.backgroundColor;
    const m = bg.match(/rgba?\((\d+), (\d+), (\d+)/g) || [];
    const ok = m.some(c => {
      const [R, G, B] = c.match(/\d+/g).map(Number);
      return R > 150 && R - B > 50 && G > 110 && R >= G;
    });
    if (!ok) out.problems.push(name + ' is not gold (' + bg.trim().slice(0, 80) + ')');
  };
  gold(start, 'Start');
  gold(document.querySelector('#dmBar .mwb-day.is-active:not(.is-done) .mwb-day-mark'), 'current day mark');
  const go = document.getElementById('bnGo');
  if (go && go.getClientRects().length) gold(go, 'Back up now');
  const track = document.querySelectorAll('#dmHero .mct');
  if (track.length !== 1) out.problems.push(track.length + ' tracks in the day card (want 1)');
  else if (track[0].querySelectorAll('i.is-now').length !== 1) out.problems.push('the track does not mark exactly one current week');
  return out;
}

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  let failed = 0;
  for (const v of VIEWS) {
    const ctx = await fixtureContext(browser, { width: v.width, height: v.height });
    await ctx.addInitScript(t => { try { localStorage.setItem('mc_theme_mode', t); } catch (e) {} }, v.theme);
    const p = await openRoute(ctx, baseUrl, 'dashboard.html', 1200);
    const res = await p.evaluate(probe);
    const id = v.theme + ' ' + v.width + 'x' + v.height;
    if (p.__errors.length) res.problems.push('page errors: ' + p.__errors.join(' | '));
    if (res.problems.length) {
      failed++;
      console.log('FAIL ' + id);
      res.problems.forEach(m => console.log('  - ' + m));
    } else console.log('ok   ' + id);
    await ctx.close();
  }
  await browser.close();
  if (failed) { console.log('\ncheck-home-hero: ' + failed + ' view(s) failed'); process.exit(1); }
  console.log('\ncheck-home-hero: Start in reach, actions gold, track present');
})().catch(e => { console.error(e); process.exit(1); });
