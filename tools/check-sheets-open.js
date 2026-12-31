#!/usr/bin/env node
'use strict';
/*
  check-sheets-open.js — the app's sheets and dialogs, measured while OPEN.

  check-contrast.js and check-touch-targets.js measure every page at rest, and
  a closed sheet is display:none or opacity:0, so everything inside one is
  skipped. The QA collision audit found that gap once already (Session
  Complete kept dark-card ink on a cream card at 1.12:1, which no gate saw)
  and closed it for that one dialog in check-tap-intent.js. This gate closes it
  for the rest: each scenario opens a real sheet through the app's own API,
  then runs the SAME probes those two gates use, scoped to the topmost open
  overlay:

    targets   controls under 48px (the owner's floor)
    icons     icon-only controls under 3:1
    text      visible text under 13px
    contrast  text under WCAG AA (4.5:1, large text 3:1)

  Measured in dark, light and High contrast (#524) at 390, with the fixture athlete and the
  real webfonts, like check-touch-targets.js. A ratchet: budgets live in
  tools/sheet-budgets.json, a count may fall and never rise, and a scenario
  whose sheet does not open FAILS (a gate that silently measured nothing is
  how the gap above survived).

    node tools/check-sheets-open.js <baseUrl> [--update] [--verbose]
*/
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { fixtureContext } = require('./fixture-harness.js');
const fontCache = require('./font-cache');
const touch = require('./check-touch-targets.js');
const contrast = require('./check-contrast.js');

const BUDGETS = path.join(__dirname, 'sheet-budgets.json');
const args = process.argv.slice(2);
const base = (args.find(a => /^https?:/.test(a)) || 'http://localhost:8080').replace(/\/$/, '');
const UPDATE = args.includes('--update');
const ONLY = ((args.find(a => a.startsWith('--only=')) || '').split('=')[1] || '').split(',').filter(Boolean);   // scenario ids, for local work
const POOL = 4;
const VERBOSE = args.includes('--verbose');
const METRICS = ['targets', 'icons', 'text', 'contrast'];

// mc-sheet.js's SHEET_SEL, plus the overlays MC_SHEET builds for itself.
const OVERLAY = '.mc-menu-overlay, .fw-modal-overlay, .fw-recap-overlay, .acct-overlay, .mct-overlay, ' +
  '.mcgs-overlay, .mcq-overlay, .bc-overlay, .mcis-overlay, .mc-pm-overlay, .mcsh-overlay, .nt-overlay, .wl-overlay, [data-mc-sheet]';

// Each opens one sheet the way the app does. Not awaited: confirm/prompt
// return a promise that only settles when the sheet closes.
const SCENARIOS = [
  { id: 'account', page: 'dashboard.html', open: () => { window.MC_ACCOUNT.open(); } },
  { id: 'account-diagnostics', page: 'dashboard.html', open: () => { window.MC_ACCOUNT.openDiagnostics(); } },
  { id: 'account-backup', page: 'dashboard.html', open: () => { window.MC_ACCOUNT.openBackup(); } },
  { id: 'global-search', page: 'dashboard.html', open: () => { window.MC_GLOBAL_SEARCH.open(); } },
  { id: 'confirm', page: 'dashboard.html', open: () => { window.MC_SHEET.confirm('Discard this workout?', { ok: 'Discard', cancel: 'Keep' }); } },
  { id: 'finish', page: 'cat-strength.html', open: () => { window._FW.open(); } },
  { id: 'input-prompt', page: 'battle-ropes.html', open: () => { window.MCInputSheet.prompt({ title: 'Rounds', label: 'How many rounds?', value: '3', inputMode: 'numeric' }).catch(() => {}); } },
  { id: 'week-workouts', page: 'stats.html', open: () => { document.getElementById('weekPrev').click(); document.querySelector('[data-week-stat="workouts"]').click(); } },
  { id: 'week-sets', page: 'stats.html', open: () => { document.getElementById('weekPrev').click(); document.querySelector('[data-week-stat="sets"]').click(); } },
  { id: 'week-tonnage', page: 'stats.html', open: () => { document.getElementById('weekPrev').click(); document.querySelector('[data-week-stat="tonnage"]').click(); } },
  { id: 'week-prs', page: 'stats.html', open: () => { document.getElementById('weekPrev').click(); document.querySelector('[data-week-stat="prs"]').click(); } },
  { id: 'cues', page: 'bro-split.html', open: () => { window.MCCues.open('Barbell Bench Press'); } },
  // #524: the sheets above were the ones the gate opened; these are the rest an athlete can reach.
  { id: 'side-menu', page: 'dashboard.html', open: () => { window.MC_DRAWER.open(); } },
  { id: 'report', page: 'dashboard.html', open: () => { window.MC_REPORT.open({}); } },
  { id: 'recovery-muscle', page: 'dashboard.html', open: () => { window.MC_RECOVERY_SHEET.muscle('chest'); } },
  // The recovery score's own sheet needs a vitals entry, which the fixture athlete has none of.
  { id: 'done-for-you', page: 'workout-settings.html', open: () => { window.MC_AUTO.openLog(); } },
  { id: 'whats-new', page: 'workout-settings.html', open: () => { window.MC_RELEASE.open(); } },
  { id: 'exercise-trends', page: 'mm-p1.html?day=1', open: () => { window.MCTrends.open(document.querySelector('.ex-name').textContent.trim()); } },
  { id: 'exercise-menu', page: 'mm-p1.html?day=1', open: () => { document.querySelector('.mc-meatball').click(); } },
  { id: 'exercise-replace', page: 'mm-p1.html?day=1', open: () => { window.MC_CARD_ACTIONS.replace(document.querySelector('.ex-card')); } },
  { id: 'exercise-notes', page: 'mm-p1.html?day=1', open: () => { document.querySelector('.mc-meatball').click(); document.querySelector('.mc-menu-overlay [data-act="notes"]').click(); } },
  { id: 'exercise-tempo', page: 'mm-p1.html?day=1', open: () => { document.querySelector('.mc-meatball').click(); document.querySelector('.mc-menu-overlay [data-act="tempo"]').click(); } },
  { id: 'nutrition-goals', page: 'dashboard.html?tab=macros', open: () => { window.MCMacros.openCalculator(); } },
  { id: 'history-more', page: 'workout-logs.html', open: () => { document.querySelector('.log-more').click(); } }
];
const VARIANTS = [
  { id: 'dark-390', theme: 'dark', width: 390, height: 844 },
  { id: 'light-390', theme: 'light', width: 390, height: 844 },
  // #524: the High contrast look, seeded the way check-contrast.js --look does.
  { id: 'light-hc-390', theme: 'light', look: { mode: 'day', day: 'hc' }, width: 390, height: 844 }
];

// Mark the topmost open overlay so both probes can scope to it.
const MARK = sel => {
  const open = [...document.querySelectorAll(sel)].filter(e => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    return !e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  });
  if (!open.length) return false;
  const z = e => { const v = parseInt(getComputedStyle(e).zIndex, 10); return isNaN(v) ? 0 : v; };
  open.sort((a, b) => z(a) - z(b));
  open[open.length - 1].setAttribute('data-mc-measure', '');
  return true;
};

async function measure(browser, fonts, v, sc) {
  // Pinned like check-touch-targets.js: a count ratchet must not move with the calendar.
  const ctx = await fixtureContext(browser, { width: v.width, height: v.height, today: '2026-12-14T12:00:00' });
  await ctx.addInitScript(t => { try { localStorage.setItem('mc_theme_mode', t); } catch (e) {} }, v.theme);
  if (v.look) await ctx.addInitScript(l => { try { localStorage.setItem('mc_look_v1', JSON.stringify(l)); } catch (e) {} }, v.look);
  await fonts.install(ctx);   // last: Playwright matches the last-registered route first
  const p = await ctx.newPage();
  p.on('pageerror', () => {});
  try {
    await p.goto(base + '/' + sc.page, { waitUntil: 'domcontentloaded', timeout: 20000 });
    try { await p.waitForLoadState('networkidle', { timeout: 3000 }); } catch (e) { /* measure anyway */ }
    await p.waitForTimeout(500);
    try { await p.evaluate(sc.open); } catch (e) { return { error: 'open threw: ' + e.message.split('\n')[0] }; }
    await p.waitForTimeout(700);   // past every sheet's slide-in
    if (!await p.evaluate(MARK, OVERLAY)) return { error: 'no overlay opened' };
    const t = await p.evaluate(touch.PROBE, {
      sel: touch.SEL, floor: touch.FLOOR, eps: touch.EPS, icon: touch.ICON_RATIO, text: touch.TEXT_FLOOR, scope: '[data-mc-measure]'
    });
    const c = await p.evaluate(contrast.PROBE, Object.assign({}, contrast.MIN_RATIO, { scope: '[data-mc-measure]' }));
    return {
      counts: { targets: t.targets.length, icons: t.icons.length, text: t.smallText.length, contrast: c.bad },
      lists: { targets: t.targets, icons: t.icons, text: t.smallText, contrast: c.worst }
    };
  } catch (e) {
    return { error: e.message.split('\n')[0] };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const budgets = fs.existsSync(BUDGETS) ? JSON.parse(fs.readFileSync(BUDGETS, 'utf8')) : {};
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const fonts = await fontCache.prepare();
  if (!fonts.active) console.log('note: real webfonts unavailable (' + fonts.reason + '); text metrics use the fallback face');
  const next = {}, failures = [], improved = [];
  const jobs = [];
  for (const sc of SCENARIOS) if (!ONLY.length || ONLY.includes(sc.id)) for (const v of VARIANTS) jobs.push({ sc, v });
  let at = 0;
  await Promise.all(Array.from({ length: POOL }, async () => {
    while (at < jobs.length) { const j = jobs[at++]; j.r = await measure(browser, fonts, j.v, j.sc); }
  }));
  for (const { sc, v, r } of jobs) {
    {
      const key = sc.id + '@' + v.id;
      if (r.error) { failures.push(key + ': ' + r.error); continue; }
      next[key] = r.counts;
      const b = Object.assign({ targets: 0, icons: 0, text: 0, contrast: 0 }, budgets[key]);
      const over = METRICS.filter(m => r.counts[m] > b[m]);
      if (VERBOSE || over.length) {
        console.log(key + ' ' + METRICS.map(m => m + ' ' + r.counts[m] + '/' + b[m]).join(', '));
        (over.length ? over : METRICS).forEach(m => r.lists[m].slice(0, 12).forEach(x => console.log('    ' + m + ': ' + x)));
      }
      if (!UPDATE && over.length) failures.push(key + ' over budget on ' + over.join(', '));
      if (budgets[key] && METRICS.some(m => r.counts[m] < b[m])) improved.push(key);
    }
  }
  await browser.close();
  const total = m => Object.values(next).reduce((s, c) => s + c[m], 0);
  console.log('sheets measured open: ' + Object.keys(next).length + ' · ' + METRICS.map(m => m + ' ' + total(m)).join(', '));
  if (UPDATE && ONLY.length) { console.error('--only never writes the budgets'); process.exit(1); }
  if (UPDATE) {
    if (failures.length) { console.error('not written, scenarios failed:\n  ' + failures.join('\n  ')); process.exit(1); }
    fs.writeFileSync(BUDGETS, JSON.stringify(next, null, 2) + '\n');
    console.log('wrote ' + path.relative(process.cwd(), BUDGETS));
    return;
  }
  if (improved.length) console.log('improved (lower the budget with --update): ' + improved.join(', '));
  if (failures.length) { console.error('check-sheets-open FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log('check-sheets-open OK');
})().catch(e => { console.error('check-sheets-open crashed — ' + e.message); process.exit(1); });
