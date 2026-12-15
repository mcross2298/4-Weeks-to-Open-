#!/usr/bin/env node
'use strict';
/* ==========================================================================
   check-touch-targets.js — every page, every theme: tap targets and icon
   contrast (UX review improvement #3, docs/ux-review/UX-IMPROVEMENTS.md).
   --------------------------------------------------------------------------
   WHY. The 48px floor (the owner's standard, R6) is enforced on the session
   surface only — check-journey.js's SWEEP covers 9 workout pages, and the
   CHROME ratchet covers six shared selectors on 4 pages. The review's audit
   found controls under 48 that pass CI everywhere else: History's
   Sessions/Programs toggle (38), PM Mode's section chips (33), the
   conditioning pages' Finish bar (34) and a program page's tier chip (23).
   And check-contrast.js measures TEXT, so an icon-only control painted in a
   hardcoded colour can vanish in one theme with nothing to notice it: the
   program-page back button rendered cream-on-cream in Sand for that reason
   (mc-program-hero.js, stroke="#e8e2d5").

   WHAT IT MEASURES, per page, in three variants (dark 390, dark 430, light
   390), with the fixture athlete loaded (tools/fixture-harness.js) and the
   real webfonts routed (tools/font-cache.js):
     1. TARGET — a visible control whose HEIGHT is under 48px, or, for a
        control with no text, whose WIDTH is too. Width is not measured on a
        text control: it is text-derived, and a text-derived width does not
        reproduce across Chromium builds (CLAUDE.md, the chrome-budgets
        revert). A link inside running prose is exempt (WCAG 2.5.8's inline
        exception) — it is identified by sharing its parent with real text.
     2. ICON — a control with no text whose SVG stroke (or fill) sits under
        3:1 against the colour behind it (WCAG 1.4.11). The background is
        composited up the ancestor chain; a gradient or image anywhere in
        that chain makes the result unknowable, so it is skipped, not passed.

     3. TEXT — visible text under 13px (Dec 2026, design-first D0; the
        fleet audit counted 3,925 such elements on 148 of 150 pages while the
        13px floor was enforced on the session surface only).

   A RATCHET, not a floor: tools/touch-budgets.json holds today's count per
   page and variant. A count above its budget fails; one below it is
   reported so the budget can be lowered. --update rewrites the file. Counts
   are integers of controls, the shape CLAUDE.md records as portable between
   an agent sandbox and CI; widths of text are deliberately not in them.

   Usage: node tools/check-touch-targets.js <baseUrl> [--update] [--only a.html,b.html] [--verbose]
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { fixtureContext } = require('./fixture-harness.js');
const fontCache = require('./font-cache');

const ROOT = path.join(__dirname, '..');
const BUDGETS = path.join(__dirname, 'touch-budgets.json');
const args = process.argv.slice(2);
const base = (args.find(a => /^https?:/.test(a)) || 'http://localhost:8080').replace(/\/$/, '');
const UPDATE = args.includes('--update');
const VERBOSE = args.includes('--verbose');
const onlyArg = args[args.indexOf('--only') + 1];
const ONLY = args.includes('--only') && onlyArg ? onlyArg.split(',') : null;
const FLOOR = 48;
const TEXT_FLOOR = 13;
// The day the budgets were last measured on. The fixture athlete and the
// page clock are both pinned to it (tools/fixture-harness.js), so a count is
// the same on every day CI runs; move it only together with an --update.
const FIXTURE_TODAY = '2026-12-14T12:00:00';
const EPS = 0.5;
const ICON_RATIO = 3;
const CONCURRENCY = 4;
const PAINT_MS = 700;
const SEL = 'a[href],button,[role=button],[role=tab],[role=switch],[role=checkbox],[role=link],' +
  'input[type=checkbox],input[type=radio],select,summary,[onclick]';
const VARIANTS = [
  { id: 'dark-390', theme: 'dark', width: 390, height: 844 },
  { id: 'dark-430', theme: 'dark', width: 430, height: 932 },
  { id: 'light-390', theme: 'light', width: 390, height: 844 }
];

const pages = fs.readdirSync(ROOT)
  .filter(f => f.endsWith('.html') && !f.endsWith('.dc.html'))
  .filter(f => !ONLY || ONLY.includes(f))
  .sort();

function PROBE(o) {
  const lum = c => c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const parse = s => { const m = String(s).match(/[\d.]+/g); if (!m) return null; return { c: m.slice(0, 3).map(Number), a: m.length > 3 ? +m[3] : 1 }; };
  const blend = (top, bot) => top.c.map((v, i) => v * top.a + bot[i] * (1 - top.a));
  const visible = e => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    }
    return true;
  };
  // The colours behind an element: composite backgrounds from the root down.
  // A gradient contributes each of its colour stops as a candidate (the
  // worst one is scored, the same rule check-contrast.js's bgCandidates()
  // uses), so a faint see-through hero glow is measured, not skipped. An
  // image (url()) makes the answer unknowable -> null.
  const bgOf = e => {
    const chain = [];
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) chain.push(n);
    let cands = [[255, 255, 255]];
    const layer = b => { cands = cands.map(c => blend(b, c)); };
    const rootBg = parse(getComputedStyle(document.documentElement).backgroundColor);
    if (rootBg && rootBg.a > 0) layer(rootBg);
    for (let i = chain.length - 1; i >= 0; i--) {
      const cs = getComputedStyle(chain[i]);
      const b = parse(cs.backgroundColor);
      if (b && b.a > 0) layer(b);
      const img = cs.backgroundImage;
      if (img && img !== 'none') {
        if (/url\(/.test(img)) return null;
        const stops = (img.match(/rgba?\([^)]*\)/g) || []).map(parse).filter(Boolean);
        if (stops.length) {
          const next = [];
          cands.forEach(c => stops.forEach(st => next.push(blend(st, c))));
          cands = next;
        }
      }
    }
    return cands;
  };
  const hasOwnText = e => (e.innerText || '').replace(/[\s​]/g, '').length > 0;
  const inProse = e => {
    if (e.tagName !== 'A') return false;
    const p = e.parentElement; if (!p) return false;
    const txt = [...p.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    return txt.length > 12;
  };
  const label = e => {
    const t = ((e.getAttribute('aria-label') || e.innerText || e.title || '') + '').trim().replace(/\s+/g, ' ').slice(0, 28);
    const cls = typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return e.tagName.toLowerCase() + cls + (e.id ? '#' + e.id : '') + (t ? ' "' + t + '"' : '');
  };
  const seen = new Set();
  const targets = [], icons = [];
  let skippedIcons = 0;
  const scope = o.scope ? document.querySelector(o.scope) : document.body;
  if (!scope) return { targets: [], icons: [], smallText: [], skippedIcons: 0 };
  for (const e of scope.querySelectorAll(o.sel)) {
    if (seen.has(e)) continue;
    // A control inside another counted control is the same tap.
    let inner = false;
    for (let n = e.parentElement; n; n = n.parentElement) if (n.matches && n.matches(o.sel)) { inner = true; break; }
    if (inner || e.disabled || e.getAttribute('aria-hidden') === 'true') continue;
    if (!visible(e) || inProse(e)) continue;
    seen.add(e);
    const r = e.getBoundingClientRect();
    const text = hasOwnText(e);
    if (r.height < o.floor - o.eps || (!text && r.width < o.floor - o.eps)) {
      targets.push(label(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
    if (!text) {
      const g = e.querySelector('svg path, svg circle, svg line, svg polyline, svg rect, svg polygon');
      if (!g) continue;
      const gs = getComputedStyle(g);
      let paint = gs.stroke && gs.stroke !== 'none' ? gs.stroke : gs.fill;
      const pc = parse(paint);
      if (!pc || pc.a === 0) continue;
      const bgs = bgOf(e);
      if (!bgs) { skippedIcons++; continue; }
      const rr = Math.min(...bgs.map(bg => ratio(blend(pc, bg), bg)));
      if (rr < o.icon) icons.push(label(e) + ' ' + rr.toFixed(2) + ':1');
    }
  }
  // 3. TEXT — visible text set under the 13px floor (the owner's standard;
  // check-journey.js enforces it on the session surface only). Counted per
  // element that holds its own text, so a 10px label is one finding however
  // long it is. Computed font-size is exact and the same on every runner.
  const smallText = [];
  for (const e of scope.querySelectorAll('*')) {
    if (e.closest('svg')) continue;
    const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/[\s\u200b]/g, '');
    if (!own) continue;
    const px = parseFloat(getComputedStyle(e).fontSize) || 0;
    if (px >= o.text - 0.01 || !visible(e)) continue;
    smallText.push(label(e) + ' ' + px + 'px');
  }
  return { targets, icons, smallText, skippedIcons };
}

async function measure(browser, fonts, v, pg) {
  const ctx = await fixtureContext(browser, { width: v.width, height: v.height, today: FIXTURE_TODAY });
  await ctx.addInitScript(t => { try { localStorage.setItem('mc_theme_mode', t); } catch (e) {} }, v.theme);
  // INSTALL LAST: fixtureContext aborts the font hosts, and Playwright matches
  // the last-registered route first (tools/font-cache.js's own header).
  await fonts.install(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', () => {});
  try {
    await p.goto(base + '/' + pg, { waitUntil: 'domcontentloaded', timeout: 20000 });
    try { await p.waitForLoadState('networkidle', { timeout: 3000 }); } catch (e) { /* measure anyway */ }
    await p.waitForTimeout(PAINT_MS);
    return await p.evaluate(PROBE, { sel: SEL, floor: FLOOR, eps: EPS, icon: ICON_RATIO, text: TEXT_FLOOR });
  } catch (e) {
    return null;
  } finally {
    await ctx.close();
  }
}

module.exports = { PROBE, SEL, FLOOR, EPS, ICON_RATIO, TEXT_FLOOR };
if (require.main === module) (async () => {
  const budgets = fs.existsSync(BUDGETS) ? JSON.parse(fs.readFileSync(BUDGETS, 'utf8')) : {};
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const fonts = await fontCache.prepare();
  const jobs = [];
  for (const v of VARIANTS) for (const pg of pages) jobs.push({ v, pg });
  const results = {};
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const j = jobs[next++];
      results[j.v.id + '|' + j.pg] = await measure(browser, fonts, j.v, j.pg);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await browser.close();

  let over = 0, under = 0, failedLoads = 0, totalT = 0, totalI = 0, totalX = 0;
  const out = {};
  for (const key of Object.keys(results).sort()) {
    const r = results[key];
    if (!r) { failedLoads++; console.error(`::warning::${key} did not load — not measured`); continue; }
    const counts = { targets: r.targets.length, icons: r.icons.length, text: r.smallText.length };
    totalT += counts.targets; totalI += counts.icons; totalX += counts.text;
    out[key] = counts;
    if (VERBOSE && (counts.targets || counts.icons || counts.text)) {
      console.log(`${key}: ${counts.targets} target(s), ${counts.icons} icon(s), ${counts.text} small text`);
      r.targets.forEach(t => console.log('   target  ' + t));
      r.icons.forEach(t => console.log('   icon    ' + t));
      r.smallText.forEach(t => console.log('   text    ' + t));
    }
    if (UPDATE) continue;
    const b = Object.assign({ targets: 0, icons: 0, text: 0 }, budgets[key]);
    const NAMES = { targets: 'control(s) under 48px', icons: 'icon(s) under 3:1', text: 'text element(s) under 13px' };
    const LISTS = { targets: r.targets, icons: r.icons, text: r.smallText };
    for (const k of ['targets', 'icons', 'text']) {
      if (counts[k] > b[k]) {
        over++;
        const [variant, pg] = key.split('|');
        console.error(`::error file=${pg}::${variant}: ${counts[k]} ${NAMES[k]}, budget is ${b[k]}`);
        LISTS[k].slice(0, 12).forEach(t => console.error('         ' + t));
      } else if (counts[k] < b[k]) {
        under++;
        console.log(`  ${key}: ${k} improved to ${counts[k]} (budget ${b[k]}) — lower it in tools/touch-budgets.json`);
      }
    }
  }
  if (UPDATE) {
    const merged = ONLY ? Object.assign({}, budgets, out) : out;
    const sorted = {};
    Object.keys(merged).sort().forEach(k => { sorted[k] = merged[k]; });
    fs.writeFileSync(BUDGETS, JSON.stringify(sorted, null, 1) + '\n');
    console.log(`check-touch-targets: wrote ${Object.keys(out).length} budgets (${totalT} under-48 controls, ${totalI} faint icons, ${totalX} small text).`);
    return;
  }
  const n = Object.keys(out).length;
  if (over) {
    console.error(`check-touch-targets: FAILED — ${over} budget(s) exceeded across ${n} page/variant renders.`);
    process.exit(1);
  }
  if (failedLoads > n / 10) {
    console.error(`check-touch-targets: FAILED — ${failedLoads} renders did not load; the gate measured too little to vouch for anything.`);
    process.exit(1);
  }
  console.log(`check-touch-targets: OK — ${n} page/variant renders, ${totalT} under-48 controls, ${totalI} faint icons and ${totalX} small-text elements, none over budget` +
    (under ? `; ${under} budget(s) can be lowered.` : '.'));
})();
