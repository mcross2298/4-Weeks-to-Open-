#!/usr/bin/env node
/* ==========================================================================
   check-set-rows.js — every set row can be logged on a 320px phone
   --------------------------------------------------------------------------
   Usage:  node tools/check-set-rows.js http://localhost:8080

   App audit B1, finding B-02 (2026-12-01). pmc-s7-giant.html could not be
   logged on any phone: its .ex-card is a flex ROW, so the set logger
   mc-setlog.js appends (strip, toggle, rows) became extra columns beside the
   name. Measured at 320px on main: the exercise name 0px wide (one letter per
   line), the weight and reps boxes 10px wide, and the set check 36px past the
   right edge of the screen. The page has shipped like that since at least
   2026-10-24.

   No gate saw it, for a reason worth keeping in mind: check-journey.js drives
   9 pages, and the contrast, tap-intent and visual gates measure pages at
   rest or a fixed list. None of them opens EVERY page that logs sets and looks
   at the set row itself. This one does, and nothing else.

   For every page that loads the set logger (mc-setlog.js, directly or through
   workout-logger.js), at rest and with ?day=1 (an F3 day list shows no rows
   until a day opens), at 320x700:
     1. every visible weight/reps box (.mcl-inp) is at least MIN_INPUT wide;
     2. every visible logger control (.mcl-ck, .mcl-inp, .mcl-act) lies fully
        inside the viewport, unless it sits in a horizontal scroller.

   Both are LAYOUT measurements compared against fixed floors, not stored
   text-derived baselines, so they hold across Chromium builds (CLAUDE.md's
   chrome-budgets revert is the counter-example: a pinned rendered-text width).
   Fonts are routed through tools/font-cache.js so the boxes are measured with
   the real webfonts in a sandbox as well as on CI; it is installed LAST, after
   the fonts.googleapis abort, because Playwright matches routes
   last-registered-first (font-cache.js's header).
   ========================================================================== */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const fontCache = require('./font-cache');

const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const ROOT = path.join(__dirname, '..');
const W = 320, H = 700;
// mc-setlog.css gives the inputs flex:1 in a row of [set no. | weight | reps |
// check]; at 320 on a healthy page they measure 65-80px. 44 is the floor for a
// box a thumb has to type into, and far above the 10px the defect produced.
const MIN_INPUT = 44;
// Page states measured at once. CI's runner has 4 cores.
const CONCURRENCY = 4;
const STATES = ['', '?day=1'];

function loggerPages() {
  return fs.readdirSync(ROOT)
    .filter((f) => f.endsWith('.html') && !f.endsWith('.dc.html'))
    .filter((f) => {
      const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return /src="(mc-setlog|workout-logger)\.js"/.test(s);
    })
    .sort();
}

(async () => {
  const pages = loggerPages();
  if (!pages.length) { console.error('TOOL FAULT: found no page that loads the set logger'); process.exit(2); }
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const fonts = await fontCache.prepare();

  // A pool of CONCURRENCY workers, each page state in a context of its own
  // (check-touch-targets.js's shape). One shared context, one page at a
  // time took about 3 minutes in CI; a fresh context also measures every
  // page from empty storage, whatever order the pages load in.
  const jobs = [];
  for (const pg of pages) for (const q of STATES) jobs.push({ pg, q });
  const results = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const n = next++;
      results[n] = await measureState(jobs[n].pg, jobs[n].q);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await browser.close();

  const fails = [];
  let measured = 0, rowsSeen = 0;
  for (const r of results) {
    if (r.rows) { measured++; rowsSeen += r.rows; }
    fails.push(...r.fails);
  }

  async function measureState(pg, q) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H } });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await fonts.install(ctx);
      const p = await ctx.newPage();
      const label = pg + q;
      const out = { rows: 0, fails: [] };
      try {
        await p.goto(BASE + '/' + pg + q, { waitUntil: 'load', timeout: 20000 });
        await p.waitForTimeout(900);
        const r = await p.evaluate(({ W, MIN_INPUT }) => {
          const shown = (e) => {
            for (let a = e; a; a = a.parentElement) {
              const s = getComputedStyle(a);
              if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
            }
            const b = e.getBoundingClientRect();
            return b.width > 0 && b.height > 0;
          };
          const inScroller = (e) => {
            for (let a = e.parentElement; a; a = a.parentElement) {
              if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true;
            }
            return false;
          };
          const rows = [...document.querySelectorAll('.mcl-row')].filter(shown);
          if (!rows.length) return { rows: 0, bad: [] };
          const bad = [];
          const nameOf = (e) => {
            const c = e.closest('.ex-card,.ss-card,.ss-ex,.ex-item');
            const n = c && c.querySelector('.ex-name,.ss-name');
            return n ? n.textContent.trim().slice(0, 40) : '?';
          };
          for (const i of [...document.querySelectorAll('.mcl-inp')].filter(shown)) {
            const w = i.getBoundingClientRect().width;
            if (w < MIN_INPUT) bad.push('input ' + Math.round(w) + 'px wide (< ' + MIN_INPUT + ') on "' + nameOf(i) + '"');
          }
          for (const c of [...document.querySelectorAll('.mcl-ck,.mcl-inp,.mcl-act')].filter(shown)) {
            if (inScroller(c)) continue;
            const b = c.getBoundingClientRect();
            if (b.left < -1 || b.right > W + 1) {
              bad.push(c.className.split(' ')[0] + ' off screen [' + Math.round(b.left) + ',' + Math.round(b.right) + '] on "' + nameOf(c) + '"');
            }
          }
          // 3. (B-03) No exercise name is broken mid-word for want of room.
          //    The name column must be at least as wide as the name's longest
          //    word. Measured in the element's own computed font, so it is a
          //    comparison inside one render, not a stored width. A word wider
          //    than half the screen is left alone: that one cannot fit a phone
          //    whatever the layout does.
          //    Covers the shared .a-hdr card header (all five card engines and
          //    the hand-written pages S4b migrated) and, since #476, the
          //    frequency family's .ex-item rows. Those put checkbox, name, sets,
          //    a rest block and the meatball on one flex line and crushed long
          //    names to 20-45px (audit B-12); the owner chose to give the name
          //    its own line (mc-setlog.css), and this holds it there.
          //    The list view keeps every frequency row but one collapsed, which
          //    hides its name, so each is opened just long enough to measure it
          //    (collapsing is only the class) and closed again.
          const ctx2 = document.createElement('canvas').getContext('2d');
          const opened = [...document.querySelectorAll('.ex-item.mcl-host.mcl-collapsed')].filter((e) => e.getClientRects().length);
          opened.forEach((e) => e.classList.remove('mcl-collapsed'));
          const names = [...document.querySelectorAll('.a-hdr .ex-name,.a-hdr .ss-name,.ex-item.mcl-host > .ex-name')].filter(shown);
          for (const n of names) {
            const s = getComputedStyle(n);
            ctx2.font = s.fontStyle + ' ' + s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily;
            const words = n.textContent.trim().split(/\s+|(?<=[-\/])/).filter(Boolean);
            if (!words.length) continue;
            const widest = Math.max(...words.map((w) => ctx2.measureText(w).width));
            const room = n.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
            if (widest <= W / 2 && room + 1 < widest) {
              bad.push('name column ' + Math.round(room) + 'px < its longest word ' + Math.round(widest) + 'px on "' + n.textContent.trim().slice(0, 40) + '"');
            }
          }
          opened.forEach((e) => e.classList.add('mcl-collapsed'));
          return { rows: rows.length, bad };
        }, { W, MIN_INPUT });
        out.rows = r.rows;
        // One line per distinct problem, so a page with 30 identical rows
        // reports the shape once and stays readable in a CI log.
        [...new Set(r.bad)].slice(0, 6).forEach((b) => out.fails.push(label + ': ' + b));
      } catch (e) {
        out.fails.push(label + ': threw: ' + String(e.message).slice(0, 600));
      }
      await ctx.close();
      return out;
  }

  console.log('check-set-rows against ' + BASE + ' at ' + W + 'px: ' + pages.length + ' logger pages, ' +
    measured + ' states with set rows, ' + rowsSeen + ' rows measured');
  // A gate that measured nothing proves nothing (CLAUDE.md: check-journey's
  // "skipped: null" counted as clean). The tree has 100+ such states today.
  if (measured < 20) { console.error('TOOL FAULT: only ' + measured + ' page states rendered set rows'); process.exit(2); }
  if (fails.length) {
    console.error('\nFAIL — ' + fails.length + ' set-row problem(s):');
    fails.forEach((f) => console.error('  ' + f));
    process.exit(1);
  }
  console.log('PASS — every set row fits and every box is at least ' + MIN_INPUT + 'px wide');
})().catch((e) => { console.error('TOOL FAULT:', e); process.exit(2); });
