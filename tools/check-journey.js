#!/usr/bin/env node
'use strict';
/* ==========================================================================
   check-journey.js — drive a complete workout, as a trainee, on every engine
   --------------------------------------------------------------------------
   The gap this closes. Every other check in verify.yml inspects the app at
   REST: smoke-test-pages.js loads a page and reads console errors,
   check-contrast.js samples colours, check-visual-ratchet.js diffs a
   screenshot, measure-session.js runs a timer on one page. None of them ever
   logs a set.

   Three real defects shipped through all of that and were caught only by
   driving a full session (roadmap M5) — and all three were introduced by the
   change that had just been verified green by everything else:

     * two controls in the new session toolbar were 34px tall, under the 44pt
       touch floor — the button that ENDS a workout, and the one that opens the
       summary;
     * the inline rest row's -15s / +15s were 38px;
     * a card strip was permanently occluded by the superset hop buffer, because
       one change cut the in-session bottom reservation to 24px on the (then
       true) basis that nothing sits at the bottom any more, while on a superset
       page a ~75px buffer still does.

   That last one is the argument for this tool. It is not a bug in either piece
   of code. Each was correct in isolation and correct on every page it was
   measured against. It exists only where the two meet, on an engine family
   neither change was tested on. No static check can see that; only walking the
   journey on every engine can.

   What it asserts, per page:
     JOURNEY   the session can actually be completed — day opens, logger opens,
               a set logs, the exercise finishes, End workout opens the recap
     ERRORS    zero console/page errors at any step
     OCCLUSION zero controls still covered after being scrolled to centre
               (a control you cannot reach is worse than one that looks wrong)
     OVERFLOW  no horizontal scroll at any width
     CHROME    covered viewport within budget, at rest and mid-session
     TOUCH     every control in CRITICAL is at least 48x48 (44 until R6)
    SWEEP     the session surface meets the owner's 48px / 8px / 13px
              standard (flagship readiness R6) -- see SWEEP below

   And a SUBSYSTEM pass (Phase 3.5) drives three features that ship on real
   pages and are driven by nothing else in verify.yml -- the full-screen
   exercise view (guided mode until 2026-12-03), the conditioning interval timer, and the voice module's injection. See its own
   header, below the chrome pass, for what driving them found that reading
   them had not.

   TOUCH is deliberately a named list, not "every control on the page". The app
   still has pre-existing sub-44px controls (.back-link is 29px on every page);
   failing on those would make this gate red from birth and it would be turned
   off. It guards the controls this rebuild owns, and the list is where new ones
   get added.

   Usage:
     node tools/check-journey.js <baseUrl>                    # CI
     node tools/check-journey.js <baseUrl> --viewport "iPhone SE"
     node tools/check-journey.js <baseUrl> --all-viewports    # width sweep
     node tools/check-journey.js <baseUrl> --update           # rewrite budgets
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const baseUrl = (process.argv[2] || '').replace(/\/$/, '');
if (!baseUrl || baseUrl.startsWith('--')) {
  console.error('usage: node tools/check-journey.js <baseUrl> [--viewport N] [--all-viewports] [--inset px] [--update]');
  process.exit(1);
}
const argv = process.argv.slice(3);
const has = f => argv.includes(f);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i+1] ? argv[i+1] : d; };
const UPDATE = has('--update');

const BUDGET_FILE = path.resolve(__dirname, 'journey-budgets.json');
const BUDGET_SLACK = 1.35;   // same spirit as perf-budgets: catch drift, not noise

// One page per SHAPE a session can take. "Shape" is not the same as "engine":
// six of these are the shared card engines, and three are hand-written pages
// that no engine covers -- measured, not assumed. A change that works on eight
// of them and not the ninth is exactly the failure this tool exists for.
//
// The last three were added when scoping roadmap F3 (drop the accordion),
// which changes how a session is ENTERED on the 23 pages that render more than
// one day. Only three of those 23 were driven here before; the multi-day
// pages carry three distinct day-opening mechanisms and two of them had no
// coverage at all:
//
//   re-render on toggle   openDayIdx = n; render()      2on-1off, legacy-prep
//   class toggle          card.classList.toggle('open') mm-p1, kitchen-sink-s3,
//                                                       iron-engine (+4 more)
//   inline onclick        onclick="toggleDay(this...)"  hv-block
//
// iron-engine covers a five-page hand-written clone family (bro-split,
// arnold-legacy, push-pull-legs, weeks-to-open carry near-identical toggle
// bodies) and is the only one of the five that is not licensed content.
// legacy-prep is both its own shape and the largest page in the tree -- 26
// days, 163 exercise cards -- so it is where a per-day change fails first.
const PAGES = [
  { page: 'mm-p1.html',           engine: 'mm-engine' },
  { page: '2on-1off.html',        engine: 'mc-freq-engine / mc-workout-engine' },
  { page: 'pmc-workout.html#split1_back-w1', engine: 'hand-written (PMC, supersets + anchor)' },
  { page: 's3-back-traps.html',   engine: 'mc-s3-engine' },
  { page: 'kitchen-sink-s3.html', engine: 'ks-engine' },
  { page: 'chest-tri-pump.html',  engine: 'mc-workout-engine' },
  { page: 'iron-engine.html',     engine: 'hand-written (clone family, 5 pages)' },
  { page: 'hv-block.html',        engine: 'hand-written (inline onclick)' },
  { page: 'btl-block.html',       engine: 'hand-written (generated from btl-data.js)' },
  { page: 'legacy-prep.html',     engine: 'hand-written (re-render, 26 days)' },
];

// Viewports differ on two axes that matter independently: WIDTH (where text
// wraps, where a toolbar stops fitting) and SAFE-AREA INSET (which no viewport
// size predicts). The default run covers engines at one width; --all-viewports
// sweeps the width extremes.
const VIEWPORTS = {
  'iPhone SE':          { width: 375, height: 667 },   // narrowest common
  'iPhone 13':          { width: 390, height: 844 },   // project baseline
  'iPhone 15 Pro Max':  { width: 430, height: 932 },
  'iPhone 16 Pro Max':  { width: 440, height: 956 },   // widest common
};

// Controls this rebuild owns. New session controls belong here.
const CRITICAL = [
  { sel: '#mcsEnd',        name: 'End workout (toolbar)' },
  { sel: '#fwProgress',    name: 'progress / summary (toolbar)' },
  { sel: '.mcl-rest-adj',  name: 'rest +/-15s (inline row)' },
  { sel: '.mcl-ck',        name: 'set checkbox' },
];

/* ── in-page measurement ─────────────────────────────────────────────────── */
const MEASURE = (criticalSel) => {
  const vh = innerHeight, vw = innerWidth;
  const d = e => e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') +
    ((typeof e.className === 'string' && e.className) ? '.' + e.className.trim().split(/\s+/).slice(0,2).join('.') : '') : 'null';

  // union of vertical space under fixed layers, overlaps counted once
  const fx = [...document.querySelectorAll('body > *')].filter(e => {
    const c = getComputedStyle(e);
    return c.position === 'fixed' && c.display !== 'none' && c.visibility !== 'hidden'
      && e.getBoundingClientRect().height > 2;
  });
  const iv = fx.map(e => { const r = e.getBoundingClientRect();
    return [Math.max(0, r.top), Math.min(vh, r.bottom)]; })
    .filter(([a, z]) => z > a).sort((a, b) => a[0] - b[0]);
  let cov = 0, cur = null;
  iv.forEach(([a, z]) => { if (!cur) { cur = [a, z]; return; }
    if (a <= cur[1]) cur[1] = Math.max(cur[1], z); else { cov += cur[1] - cur[0]; cur = [a, z]; } });
  if (cur) cov += cur[1] - cur[0];

  // Permanent occlusion: scroll the control to centre first. A control merely
  // sitting under a bar right now is fine — you scroll. One still covered at
  // centre cannot be reached at any scroll position.
  const SEL = 'button,a[href],input,select,[role="button"],[role="checkbox"],.mcl-ck,.rest-timer,.mc-meatball';
  const occluded = [];
  [...document.querySelectorAll(SEL)].forEach(el => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const r0 = el.getBoundingClientRect();
    if (!r0.width || !r0.height || r0.height > 340) return;   // skip page-sized containers
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cy < 0 || cy >= vh || cx < 0 || cx >= vw) return;
    const hit = document.elementFromPoint(cx, cy);
    if (!hit || hit === el || el.contains(hit) || hit.contains(el)) return;
    occluded.push(d(el) + ' <- ' + d(hit));
  });

  // touch floor, on the named controls only
  const tooSmall = [];
  criticalSel.forEach(c => {
    document.querySelectorAll(c.sel).forEach(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // 48: the owner's standard (R6). A literal, not SWEEP_FLOOR -- this
      // function runs in the page, where a Node constant does not exist.
      if (r.width < 48 || r.height < 48) {
        tooSmall.push(c.name + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      }
    });
  });

  return {
    coveredPx: Math.round(cov),
    coveredPct: Math.round(cov / vh * 1000) / 10,
    hOverflow: document.documentElement.scrollWidth - vw,
    occluded: [...new Set(occluded)],
    tooSmall: [...new Set(tooSmall)],
  };
};

/* ── the session surface at the owner's standard (flagship readiness R6) ────
   48px targets, 8px between them, 13px text: the owner's UI standard, which
   replaced the 44pt floor CRITICAL was written against. Measured where the
   athlete's thumb is mid-set -- the session toolbar, the rest-end bar and
   every exercise unit on screen with a set logged and the rest running --
   and nowhere else. Page chrome (week tabs, the back link, the bottom nav)
   is the CHROME pass's job below, ratcheted, because it renders on the
   visual-ratchet's day-list baselines and those can only be re-baselined
   from CI (premium-design-roadmap.md P4).

   Hard assertions, not a ratchet: R6 brought all nine pages to zero before
   this landed, so there is no "red from birth" to work around. The audit
   measured 25 of 32 controls under 48, 31 pairs closer than 8px and 35 text
   nodes under 13px on the first of these pages. */
const SWEEP_FLOOR = 48, SWEEP_GAP = 8, SWEEP_TEXT = 13;
const SWEEP = (cfg) => {
  const vh = innerHeight, vw = innerWidth;
  const SEL = 'button,a[href],input,select,[role="button"],[role="checkbox"],.mcl-ck,.rest-timer,.mc-meatball';
  const d = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') +
    ((typeof e.className === 'string' && e.className) ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const box = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return null;
    for (let a = el.parentElement; a; a = a.parentElement) if (+getComputedStyle(a).opacity === 0) return null;
    return r;
  };
  const UNIT = '.ss-card, .ex-card, .ex-item';
  const roots = [...document.querySelectorAll('.mcs-stat-row, #mcRestEnd, ' + UNIT)]
    .filter(u => !(u.parentElement && u.parentElement.closest(UNIT)));
  // A pinned bar (the toolbar, the rest-end bar) and the content scrolling
  // beneath it are not neighbours: the gap between them changes with every
  // pixel of scroll, and a control passing under the bar is the OCCLUSION
  // pass's question, not this one. Spacing is measured within each layer.
  const pinned = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) {
    const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const ctrls = [];
  roots.forEach(root => { const layer = pinned(root) ? 'pinned' : 'page';
    root.querySelectorAll(SEL).forEach(el => {
      if (el.parentElement && el.parentElement.closest(SEL)) return;   // the outer control is the target
      const r = box(el); if (r) ctrls.push({ n: d(el), r, layer });
    }); });
  const small = ctrls.filter(c => c.r.width < cfg.floor - 0.5 || c.r.height < cfg.floor - 0.5)
    .map(c => c.n + ' ' + Math.round(c.r.width) + 'x' + Math.round(c.r.height));
  const tight = [];
  for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) {
    if (ctrls[i].layer !== ctrls[j].layer) continue;
    const a = ctrls[i].r, b = ctrls[j].r;
    const dx = Math.max(a.left, b.left) - Math.min(a.right, b.right);
    const dy = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
    const gap = Math.max(dx, dy);           // negative on both = overlapping
    if (gap < cfg.gap - 0.5) tight.push(ctrls[i].n + ' / ' + ctrls[j].n + ' ' + Math.max(0, gap).toFixed(1) + 'px');
  }
  const text = [];
  roots.forEach(root => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let t;
    while ((t = tw.nextNode())) {
      if (!t.nodeValue.trim()) continue;
      const el = t.parentElement; if (!el || !box(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < cfg.text - 0.05) text.push(d(el) + ' ' + fs + 'px "' + t.nodeValue.trim().slice(0, 16) + '"');
    }
  });
  return { controls: ctrls.length, small: [...new Set(small)], tight: [...new Set(tight)], text: [...new Set(text)] };
};

const STATE = () => ({
  strips: document.querySelectorAll('.mcl-strip').length,
  rows: document.querySelectorAll('.mcl-row').length,
  done: document.querySelectorAll('.mcl-ck.done').length,
  inlineRest: !!document.getElementById('mclRest'),
  navVisible: (() => { const n = document.querySelector('nav.mc-nav');
    return n ? getComputedStyle(n).display !== 'none' : null; })(),
  toolbar: !!document.querySelector('.mcs-stat-row'),
});

// D11 guard — a SOURCE check. It was written as one because a runtime check
// was unsound at the time (see below); that is no longer strictly true --
// runInsetPass() further down now sets a REAL inset over CDP and asserts at
// runtime. Both are kept: this one needs no browser, covers the rules rather
// than one rendered state, and still runs where the CDP override is missing.
//
// env(safe-area-inset-top) resolves to 0 in headless Chromium, so an
// inset-AWARE rule -- calc(54px + env(safe-area-inset-top,0px)) -- computes to
// exactly the same 54px as an inset-BLIND one. The two are indistinguishable
// at runtime, on any viewport, at any simulated inset. The first version of
// this check simulated an inset and passed on known-broken CSS; it was testing
// its own override, not the page.
//
// So this reads the rule instead. D11's shape: a declaration positioned
// relative to the session stat bar, written as a flat pixel value. The bar
// itself sits at top:env(safe-area-inset-top), so anything measured down from
// it must carry the inset too, or it is correct only where the inset is zero --
// which is everywhere CI can test, and nowhere a real phone lives.
function checkInsetSource() {
  const file = path.resolve(__dirname, '..', 'mc-summary.css');
  if (!fs.existsSync(file)) return [];
  const css = fs.readFileSync(file, 'utf8');
  const bad = [];
  const re = /body\.mcs-stat-active[^{]*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css)) !== null) {
    const body = m[1];
    const sel = m[0].slice(0, m[0].indexOf('{')).trim().replace(/\s+/g, ' ');
    // only offsets matter — colour/display declarations in the same block don't
    const offsets = body.match(/(?:^|;)\s*(top|padding-top)\s*:[^;]+/g) || [];
    offsets.forEach(decl => {
      if (!/\d+px/.test(decl)) return;
      if (/env\(safe-area-inset-top/.test(decl)) return;
      bad.push(sel + ' {' + decl.replace(/^[;\s]+/, '') + '}');
    });
  }
  return bad;
}

/* ── the journey ─────────────────────────────────────────────────────────── */
// Adaptive rather than per-engine: mc-setlog.js is shared, so once cards render
// the logging flow is identical everywhere. Only "reveal the cards" differs.
async function revealCards(pg) {
  const strips = async () => pg.evaluate(() => document.querySelectorAll('.mcl-strip').length);
  if (await strips() > 0) return 'already rendered';
  const tried = [];
  try {
    const ok = await pg.evaluate(() => {
      if (typeof window.render === 'function') { window.openDayIdx = 0; window.render(); return true; }
      return false;
    });
    if (ok) { tried.push('render()'); await pg.waitForTimeout(1600);
      if (await strips() > 0) return tried.join(' -> '); }
  } catch (e) { /* engine has no global render(); fall through to clicking */ }
  for (const sel of ['.day-header', '.day-hdr', '.dcard-hdr', '.day-card', '.wtab', '.tabs-bar button']) {
    const els = await pg.$$(sel);
    for (let i = 0; i < Math.min(els.length, 3); i++) {
      try { await els[i].click({ timeout: 1200, force: true }); } catch (e) { continue; }
      tried.push(sel + '[' + i + ']');
      await pg.waitForTimeout(900);
      if (await strips() > 0) return tried.join(' -> ');
    }
  }
  return null;
}

/* ── REAL safe-area pass (D11-runtime) ───────────────────────────────────────
   The source check above exists because "env(safe-area-inset-top) resolves to
   0 in headless Chromium" -- true when it was written, and no longer true:
   CDP's Emulation.setSafeAreaInsetsOverride sets a REAL inset that env()
   resolves against, so an inset-aware rule and an inset-blind one finally
   compute differently and can be told apart at runtime.

   That matters because the source check can only see what it knows to read --
   `body.mcs-stat-active` blocks in mc-summary.css. It is blind to a page's OWN
   chrome, and 33 of the pages that load mc-finish.js declare a sticky top bar
   (.tabs-bar on 27, .week-selector on 4, .phase-tabs and a sticky .topbar on
   one each) in their own <style> with a flat `top:0`. At inset 0 those sit
   exactly where they should; at inset 59 they sit inside the notch, and once
   the session bar became an opaque lid over that whole band they became
   unreachable -- elementFromPoint at a tab's centre returned the bar. A green
   run of every other check in this file said nothing about it.

   So: drive the same session again at a real Dynamic Island inset and assert
   the two things only a nonzero inset can break -- that every sticky top bar
   clears both the notch and the session bar, and that the controls this shell
   owns are still hit-testable. Degrades to a skip (never a failure) where the
   CDP command is unavailable, so an older Chromium can't turn this into a
   red build on a repo that is fine. */
const INSET_TOP = 59;    // iPhone 15/16 Pro Dynamic Island, portrait
const STICKY_TOP_SEL = '.tabs-bar, .week-tabs, .week-selector, .phase-tabs, .topbar';

async function runInsetPass(ctx, entry) {
  const out = { page: entry.page, failures: [], skipped: null };
  const pg = await ctx.newPage();
  try {
    const cdp = await ctx.newCDPSession(pg);
    try {
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: INSET_TOP, bottom: 34 } });
    } catch (e) {
      out.skipped = 'Emulation.setSafeAreaInsetsOverride unavailable in this Chromium';
      await pg.close(); return out;
    }
    await gotoPaced(pg, baseUrl + '/' + entry.page, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await pg.waitForTimeout(2200);

    // Confirm the override actually took, or the whole pass is meaningless --
    // this is the mistake the original runtime check made (testing its own
    // override). If env() still reads 0 we skip rather than assert on nothing.
    const envTop = await pg.evaluate(() => {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;top:0;width:1px;height:env(safe-area-inset-top,0px);';
      document.body.appendChild(d);
      const h = d.getBoundingClientRect().height; d.remove(); return h;
    });
    if (Math.round(envTop) !== INSET_TOP) {
      out.skipped = 'env(safe-area-inset-top) read back as ' + envTop + 'px, not ' + INSET_TOP;
      await pg.close(); return out;
    }

    // A page whose cards cannot be revealed has nothing to assert against, so
    // this pass bails -- but it MUST bail as a skip, not as a pass. It used to
    // `return out` with skipped:null, which the summary counts as clean: a page
    // that reveals nothing reported "inset pass clean" while asserting nothing
    // at all. The main pass catches an unrevealable page (JOURNEY: no exercise
    // cards could be revealed), so this never went wrong in practice -- but
    // roadmap F3 changes precisely this reveal path on 23 pages, which is the
    // moment a silently-clean inset pass would start lying.
    if (!(await revealCards(pg))) {
      out.skipped = 'no exercise cards could be revealed at inset';
      await pg.close(); return out;
    }
    // A strip tap opens the full-screen view (mc-focus.js). This journey
    // measures the LIST surface, where the open exercise also sits after ✕;
    // runFocusPass() below drives the full-screen surface itself.
    await pg.evaluate(() => { const s = document.querySelectorAll('.mcl-strip'); const t = s[1] || s[0]; if (t) t.click(); });
    await pg.waitForTimeout(100);
    await pg.evaluate(() => { if (window.MC_FOCUS) window.MC_FOCUS.close(); });
    await pg.waitForTimeout(1000);
    await pg.evaluate(() => { const w = document.querySelector('.mcl-wrap.open .mcl-w');
      if (w) { w.value = '185'; w.dispatchEvent(new Event('input', { bubbles: true })); }
      const c = document.querySelector('.mcl-wrap.open .mcl-ck'); if (c) c.click(); });
    await pg.waitForTimeout(1800);
    // push the sticky chrome hard against its offset so it is actually stuck
    await pg.evaluate(() => window.scrollBy(0, 900));
    await pg.waitForTimeout(500);

    const res = await pg.evaluate(({ inset, stickySel, critical }) => {
      const bar = document.querySelector('.prog-bar-wrap.mcs-stat');
      const barBottom = bar ? bar.getBoundingClientRect().bottom : inset;
      const bad = [];
      // NOTE: the sticky-chrome scan below must run before the critical-control
      // loop, which scrolls elements to centre and would move the page under it.
      document.querySelectorAll(stickySel).forEach(el => {
        const cs = getComputedStyle(el);
        if (cs.position !== 'sticky' || cs.display === 'none' || cs.visibility === 'hidden') return;
        const r = el.getBoundingClientRect();
        if (r.height < 4) return;
        const name = '.' + String(el.className || '').trim().split(/\s+/)[0];
        if (r.top < Math.round(barBottom) - 1) {
          // Two distinct failures, both real, and worth telling apart: inside
          // the notch means the status bar is drawn over it; below the notch
          // but above the bar's bottom means the bar covers it.
          bad.push(name + ' sticks at y' + Math.round(r.top) + ' — ' +
            (r.top < inset
              ? 'inside the ' + inset + 'px notch, where the status bar paints over it'
              : 'behind the session bar (which ends at y' + Math.round(barBottom) + ')') +
            '. Sticky top chrome must pin below both.');
          return;
        }
        const tab = el.querySelector('button,a,.wtab') || el.firstElementChild;
        if (!tab) return;
        const q = tab.getBoundingClientRect();
        if (!q.width || !q.height) return;
        const hit = document.elementFromPoint(Math.round(q.left + q.width / 2), Math.round(q.top + q.height / 2));
        if (!(hit && (hit === tab || tab.contains(hit) || hit.contains(tab)))) {
          bad.push(name + ' is covered — a tap at its first control lands on ' +
            (hit ? hit.tagName.toLowerCase() + '.' + String(hit.className || '').split(' ')[0] : 'nothing'));
        }
      });
      // The session shell's own controls must survive the inset too -- but
      // PERMANENT occlusion only, exactly as MEASURE() defines it. A control
      // that happens to be under the bar at this scroll position is fine (you
      // scroll); one still covered after being centred is not. Skipping the
      // scrollIntoView here reported every set checkbox that had drifted under
      // the toolbar, on pages that are completely fine.
      critical.forEach(c => {
        document.querySelectorAll(c.sel).forEach(el => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          const r0 = el.getBoundingClientRect();
          if (!r0.width || !r0.height) return;
          el.scrollIntoView({ block: 'center' });
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          if (cy < 0 || cy >= innerHeight || cx < 0 || cx >= innerWidth) return;
          const hit = document.elementFromPoint(Math.round(cx), Math.round(cy));
          if (hit && !(hit === el || el.contains(hit) || hit.contains(el))) {
            bad.push(c.name + ' unreachable at inset — tap lands on ' +
              hit.tagName.toLowerCase() + '.' + String(hit.className || '').split(' ')[0]);
          }
        });
      });
      return [...new Set(bad)];
    }, { inset: INSET_TOP, stickySel: STICKY_TOP_SEL, critical: CRITICAL });

    out.failures = res;
  } catch (e) {
    out.failures.push('inset pass threw — ' + String(e).slice(0, 120));
  }
  await pg.close();
  return out;
}

async function runJourney(ctx, entry, vpName) {
  const pg = await ctx.newPage();
  const errors = errorsOf(pg);
  pg.on('pageerror', e => errors.push(String(e).slice(0, 140)));
  pg.on('console', m => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource/i.test(m.text())) return;   // blocked CDN/font in CI
    errors.push('console: ' + m.text().slice(0, 130));
  });

  const r = { page: entry.page, engine: entry.engine, viewport: vpName,
              errors, failures: [], atRest: null, inSession: null };
  try {
    await gotoPaced(pg, baseUrl + '/' + entry.page, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await pg.waitForTimeout(2500);
    r.atRest = await pg.evaluate(MEASURE, CRITICAL);

    const how = await revealCards(pg);
    if (!how) { r.failures.push('JOURNEY: no exercise cards could be revealed'); await pg.close(); return r; }
    r.driver = how;

    // A strip tap opens the full-screen view (mc-focus.js). This journey
    // measures the LIST surface, where the open exercise also sits after ✕;
    // runFocusPass() below drives the full-screen surface itself.
    await pg.evaluate(() => { const s = document.querySelectorAll('.mcl-strip'); const t = s[1] || s[0]; if (t) t.click(); });
    await pg.waitForTimeout(100);
    await pg.evaluate(() => { if (window.MC_FOCUS) window.MC_FOCUS.close(); });
    await pg.waitForTimeout(1200);
    if (await pg.evaluate(() => document.querySelectorAll('.mcl-wrap.open .mcl-ck').length) === 0) {
      r.failures.push('JOURNEY: opening an exercise produced no set rows');
      await pg.close(); return r;
    }

    await pg.evaluate(() => { const w = document.querySelector('.mcl-wrap.open .mcl-w');
      if (w) { w.value = '185'; w.dispatchEvent(new Event('input', { bubbles: true })); } });
    await pg.evaluate(() => { const c = document.querySelector('.mcl-wrap.open .mcl-ck'); if (c) c.click(); });
    await pg.waitForTimeout(1700);

    const mid = await pg.evaluate(STATE);
    if (!mid.done) r.failures.push('JOURNEY: checking a set did not record it');
    r.inSession = await pg.evaluate(MEASURE, CRITICAL);

    // The owner's standard, as the athlete sees it: the open exercise just
    // under the toolbar, one set logged, its rest running.
    await pg.evaluate(() => {
      const w = document.querySelector('.mcl-wrap.open');
      const u = w && w.closest('.ss-card, .ex-card, .ex-item');
      if (u) { u.scrollIntoView({ block: 'start' }); window.scrollBy(0, -110); }
    });
    await pg.waitForTimeout(400);
    r.sweep = await pg.evaluate(SWEEP, { floor: SWEEP_FLOOR, gap: SWEEP_GAP, text: SWEEP_TEXT });

    await pg.evaluate(() => { document.querySelectorAll('.mcl-wrap.open .mcl-ck:not(.done)').forEach(c => c.click()); });
    await pg.waitForTimeout(1800);

    await pg.evaluate(() => { const e = document.getElementById('mcsEnd'); if (e) e.click(); });
    await pg.waitForTimeout(1400);
    const ended = await pg.evaluate(() => {
      const o = [...document.querySelectorAll('.fw-modal-overlay,.fw-recap-overlay,#fwDone')]
        .find(e => getComputedStyle(e).display !== 'none');
      return o ? (o.className || o.id) : null;
    });
    if (!ended) r.failures.push('JOURNEY: End workout did not open the finish flow');

  } catch (e) {
    r.failures.push('JOURNEY: threw — ' + String(e).slice(0, 140));
  }
  await pg.close();
  return r;
}

/* ── fleet-wide shared chrome (W-I1, VOC/VOA Kaizen audit) ─────────────────
   Every other pass in this file drives a SESSION -- these controls live on
   pages that aren't one, and until now nothing measured them at all: the
   audit found 141 of 141 pages carry a sub-44px control and this gate saw
   none of them, because CRITICAL is deliberately scoped to controls the
   session rebuild owns (see its own comment above).

   Not hard-failed. .mc-nav-tab (125 pages) and .back-link (114) are already
   under the 44px floor fleet-wide, and their fix (the audit's W-I2) is a
   separate, design-reviewed change that hasn't landed -- asserting >=44px
   here would fail on main the moment this merges, which is exactly the
   "red from birth, gets turned off" trap CRITICAL's own comment describes
   for the same reason. A RATCHET catches a regression starting today (any
   measured size below its last recorded value fails) and becomes a real
   floor for free the moment a control's fix lands and its size crosses 44 --
   nothing here ever lets a stored value shrink.

   Only 3 pages, not 141: every selector below is owned by ONE shared
   stylesheet (mc-nav.css for .mc-nav-tab, base.css for .back-link,
   dashboard.html's own inline styles for .topbar-icon, quick-tour.html's for
   .dot-nav), so a real render on any one page carrying it proves the rule
   for every page that loads the same CSS -- the audit's own 125/114 reach
   counts are a static class-usage count, not something re-measuring on all
   141 pages would prove any further. 320px is a REAL device width
   (iPhone SE / older Android), not covered by any other check-journey.js
   pass today -- --all-viewports sweeps width extremes for the full journey,
   but the default CI invocation never does, so this pass runs its own sweep
   unconditionally rather than depending on that flag. */
const CHROME_SELECTORS = [
  { sel: '.mc-nav-tab',  name: 'bottom nav tab' },
  { sel: '.back-link',   name: 'back link', textWidth: true },
  { sel: '.topbar-icon', name: 'topbar icon' },
  { sel: '.dot-nav',     name: 'tour step dot' },
  { sel: '.back',        name: 'back icon button' },
  // Go-live Phase 2: the Nutrition tab's three header icons — ◎ jump to today,
  // ★ the favorites library, ⚙ the goal calculator — measure 38x38 at both 390
  // and 320. They are the ONLY way into favorites and into the calculator that
  // sets every macro target, and no budget covered them: this list had the nav
  // tab, the back link, the topbar icon and the tour dot. Ratcheted rather than
  // hard-failed for the same reason W-I1 gave for the other four — they are
  // already under the floor, so asserting >=44 would be red from birth. Their
  // size is a fixed `width:38px;height:38px` in mc-macros.js, not text metrics,
  // so unlike the contrast and visual ratchets this budget can be seeded from
  // an agent sandbox without the Google Fonts caveat.
  { sel: '.ntx-ico',     name: 'nutrition header icon' },
  // W-I2: the two controls CLAUDE.md records as "caught by no gate today".
  // .mc-surprise-btn is fleet-wide (mc-surprise.css) and measured 35px tall;
  // .inst-header-link measured 31px and has exactly ONE markup consumer left
  // (cat-pmc.html) now that cat-strength.html's three dead copies are gone --
  // which is why one page is enough to prove both.
  { sel: '.mc-surprise-btn',  name: 'surprise me button', textWidth: true },
  { sel: '.inst-header-link', name: 'program guide link', textWidth: true },
  // Flagship readiness N1: every program page's week/phase tab (a per-page
  // `.tab` in a `.tabs-bar`, lifted to 48 by one base.css rule). Height only:
  // its width is text, which differs between Chromium builds (see W-I2).
  { sel: '.tabs-bar .tab',    name: 'week tab', textWidth: true },
];
// A control whose width is its label text is ratcheted on HEIGHT only: text
// shaping differs between Chromium builds by fractions of a pixel, so a width
// recorded by one build is a false regression on another (fleet audit
// B-PLAT-001: 'back link' was pinned at 80.5 and measured 77.2 elsewhere).
// --update never writes `w` for these, and the comparison never reads it.
const TEXT_WIDTH = new Set(CHROME_SELECTORS.filter(c => c.textWidth).map(c => c.name));
const isTextWidth = key => TEXT_WIDTH.has(key.replace(/ @ \d+$/, ''));
// One page per selector-owning stylesheet; 2on-1off.html carries both
// .mc-nav-tab and .back-link so three pages, not four, are enough.
const CHROME_PAGES = ['2on-1off.html', 'dashboard.html', 'quick-tour.html',
  // the Nutrition tab renders on demand, so .ntx-ico only exists with the tab open
  'dashboard.html?tab=nutrition',
  // carries both .mc-surprise-btn and .inst-header-link
  'cat-pmc.html',
  // carries .tabs-bar .tab (the only unlicensed member of its clone family)
  'iron-engine.html'];
const CHROME_VIEWPORTS = { '390': { width: 390, height: 844 }, '320': { width: 320, height: 568 } };
const CHROME_BUDGET_FILE = path.resolve(__dirname, 'chrome-budgets.json');
const CHROME_EPSILON = 0.3;   // sub-pixel float jitter, not a real regression

const MEASURE_CHROME = (selectors) => {
  const out = {};
  selectors.forEach(({ sel, name }) => {
    let worst = null;
    document.querySelectorAll(sel).forEach(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const w = Math.round(r.width * 10) / 10, h = Math.round(r.height * 10) / 10;
      if (!worst || Math.min(w, h) < Math.min(worst.w, worst.h)) worst = { w, h };
    });
    if (worst) out[name] = worst;
  });
  return out;
};

function runChromeJobs(browser) {
  const jobs = [];
  for (const vpKey of Object.keys(CHROME_VIEWPORTS)) {
    for (const page of CHROME_PAGES) jobs.push(async () => {
      const ctx = await browser.newContext({
        viewport: CHROME_VIEWPORTS[vpKey], deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await ctx.route('**://fonts.googleapis.com/**', r => r.abort());
      await ctx.route('**://cdn.jsdelivr.net/**', r => r.abort());
      const pg = await ctx.newPage();
      let m = {};
      try {
        await gotoPaced(pg, baseUrl + '/' + page, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await pg.waitForTimeout(1200);
        m = await pg.evaluate(MEASURE_CHROME, CHROME_SELECTORS);
      } catch (e) { /* a broken page load surfaces via smoke-test-pages.js; skip here */ }
      await ctx.close();
      return { vpKey, m };
    });
  }
  return jobs;
}

// the same control (.mc-nav-tab) can be found on more than one CHROME_PAGES
// entry -- keep the worst (smallest) across all of them
function mergeChrome(parts) {
  const measured = {};
  for (const { vpKey, m } of parts) {
    for (const [name, size] of Object.entries(m)) {
      const key = name + ' @ ' + vpKey;
      if (!measured[key] || Math.min(size.w, size.h) < Math.min(measured[key].w, measured[key].h)) {
        measured[key] = size;
      }
    }
  }
  return measured;
}

/* ── subsystem pass (Phase 3.5) ───────────────────────────────────────────────
   Three subsystems ship on real pages and are driven by NOTHING in verify.yml.
   The journeys above end a workout; they never enter guided mode, never open
   the conditioning interval timer, and never touch the voice module. The audit
   that opened this phase listed five such paths -- offline prefetch and the
   naming resolver turned out to already have substantive unit coverage
   (test-mc-offline-prefetch.js, test-naming.js), so "opened at header level
   only" described the AUDIT's reading depth, not the repo's. These three had
   nothing.

   Driving them found what reading them had not, on the first run:

     * GUIDED MODE WAS DEAD ON EIGHT PAGES. mc-guided.js keyed its step
       selector to '.ex-card, .ss-card' while mc-setlog.js's own unit selector
       is '.ex-card, .ss-ex, .ex-item' -- so the eight frequency pages got a
       working set logger and no entry button, with no error to notice.
       Measured by driving all 79 pages that load mc-setlog.js: 63 offered
       guided mode, 8 rendered .ex-item rows and offered nothing, 8 are
       pickers rendering no cards at all (correctly nothing).
     * Its entry button measured 39px and its EXIT button 32px -- the only way
       out of a mode that dims the whole page.
     * The interval timer's back button, the only way off that screen before a
       run starts, measured 17x24.

   None of those is visible at rest, which is why every other check missed all
   three. What each subsystem asserts is below, at its own step.

   The voice module is deliberately a load-and-publish assertion, not a drive:
   mountButton() is an intentional no-op (its own comment records that the
   floating mic was retired) and SpeechRecognition does not exist in headless
   Chromium, so an end-to-end drive would be testing a stub. What CAN regress
   is the injection itself -- mc-card-actions.js appends the script -- and that
   is what is checked. */
const SUBSYS_VIEWPORT = { width: 390, height: 844 };
const GUIDED_FLOOR = 48;   // the owner's standard (flagship readiness R6; 44 before)

// One page per ROW SHAPE, because the shape is what the selector bug turned on:
// chest-tri-pump renders .ex-card, 2on-1off renders .ex-item. Both are already
// in PAGES above, so this adds no new page to the licensed-content surface.
const GUIDED_PAGES = [
  { page: 'chest-tri-pump.html', shape: '.ex-card' },
  { page: '2on-1off.html',       shape: '.ex-item' },
];
// A conditioning routine that actually carries a protocol -- without one
// mc-interval.js renders "No guided protocol" and there is nothing to drive.
const INTERVAL_ROUTINE = 'sprint-30-10';

async function subsysReveal(pg) {
  const strips = () => pg.evaluate(() => document.querySelectorAll('.mcl-strip').length);
  if (await strips() > 0) return true;
  try {
    const ok = await pg.evaluate(() => {
      if (typeof window.render === 'function') { window.openDayIdx = 0; window.render(); return true; }
      return false;
    });
    if (ok) { await pg.waitForTimeout(1400); if (await strips() > 0) return true; }
  } catch (e) { /* no global render(); click a day header instead */ }
  for (const sel of ['.day-header', '.day-hdr', '.day-card']) {
    const els = await pg.$$(sel);
    for (let i = 0; i < Math.min(els.length, 3); i++) {
      try { await els[i].click({ timeout: 1200, force: true }); } catch (e) { continue; }
      await pg.waitForTimeout(800);
      if (await strips() > 0) return true;
    }
  }
  return false;
}

/* The full-screen exercise view (mc-focus.js, fullscreen-session-roadmap F1)
   replaced guided mode on 2026-12-03, and this pass replaced guided mode's.
   It keeps that pass's two lessons: drive it on both row shapes, because a
   selector that names one shape silently drops the other; and measure the
   way OUT, because a mode that covers the page is only as good as its exit.
   What it adds is the reason the view exists: the controls it promises are
   really on top (elementFromPoint, the overlay-stack technique), the Log
   button logs a real set, and the bottom nav is gone while it is open. */
async function runFocusPass(ctx, entry) {
  const fail = [];
  const pg = await ctx.newPage();
  const errors = errorsOf(pg);
  pg.on('pageerror', e => errors.push(String(e && e.message || e)));
  try {
    await gotoPaced(pg, baseUrl + '/' + entry.page, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await pg.waitForTimeout(1000);
    if (!await subsysReveal(pg)) {
      await pg.close();
      return { name: 'full-screen ' + entry.page, skipped: 'could not reveal exercise rows' };
    }
    await pg.waitForTimeout(600);

    const seen = await pg.evaluate(sel => ({
      rows: document.querySelectorAll(sel).length,
      api: !!(window.MC_FOCUS && window.MC_FOCUS.open),
      strip: [...document.querySelectorAll(sel + ' .mcl-strip')].some(u => u.getClientRects().length),
    }), entry.shape);

    if (!seen.rows) { await pg.close();
      return { name: 'full-screen ' + entry.page, skipped: 'page rendered no ' + entry.shape + ' rows' }; }
    if (!seen.api) fail.push('mc-focus.js did not publish window.MC_FOCUS');
    if (!seen.strip) fail.push(entry.shape + ' rows render but none shows a .mcl-strip to tap — ' +
      'the full-screen view is unreachable on this page');

    if (seen.api && seen.strip) {
      await pg.evaluate(sel => { [...document.querySelectorAll(sel + ' .mcl-strip')]
        .find(u => u.getClientRects().length).click(); }, entry.shape);
      await pg.waitForTimeout(700);
      const on = await pg.evaluate(() => {
        const box = el => { if (!el) return null; const r = el.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height), x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
        const onTop = (el, b) => { if (!el || !b) return false; const h = document.elementFromPoint(b.x, b.y);
          return !!(h && (h === el || el.contains(h))); };
        const cur = window.MC_FOCUS.current();
        const x = document.querySelector('#mcfBar .mcf-x');
        const log = document.querySelector('#mcfActs .mcf-log');
        const ck = cur && [...cur.querySelectorAll('.mcl-ck')].find(c => c.getClientRects().length);
        const nav = document.querySelector('.mc-nav');
        const bx = box(x), bl = box(log), bc = box(ck);
        return {
          open: window.MC_FOCUS.isOpen(),
          cur: !!cur,
          x: bx, xTop: onTop(x, bx), log: bl, logTop: onTop(log, bl), logText: log ? log.textContent : '',
          ck: bc, ckTop: onTop(ck, bc),
          nav: !!(nav && nav.getClientRects().length && getComputedStyle(nav).display !== 'none'),
          ticked: cur ? cur.querySelectorAll('.mcl-ck.done').length : 0,
        };
      });
      if (!on.open || !on.cur) fail.push('tapping an exercise strip did not open the full-screen view');
      if (on.open) {
        if (!on.x || on.x.w < GUIDED_FLOOR || on.x.h < GUIDED_FLOOR)
          fail.push('the ✕ is ' + (on.x ? on.x.w + 'x' + on.x.h : 'missing') + ', under the ' + GUIDED_FLOOR +
            'px floor — it is the way back to the list');
        if (!on.xTop) fail.push('something covers the ✕ (elementFromPoint at its centre is not it)');
        if (!on.log || on.log.h < GUIDED_FLOOR) fail.push('the Log button is missing or under ' + GUIDED_FLOOR + 'px');
        if (!on.logTop) fail.push('something covers the Log button');
        if (!on.ck) fail.push('the promoted unit shows no set ✓');
        else if (!on.ckTop) fail.push('a set ✓ in the promoted unit is covered — the card is not on top ' +
          '(an ancestor trapping position:fixed? see mc-focus.js markAncestors)');
        if (on.nav) fail.push('the bottom nav is still on screen in the full-screen view');

        await pg.click('#mcfActs .mcf-log');
        await pg.waitForTimeout(500);
        const after = await pg.evaluate(() => {
          const cur = window.MC_FOCUS.current();
          return cur ? cur.querySelectorAll('.mcl-ck.done').length : -1;
        });
        if (/^Log /.test(on.logText) && after !== on.ticked + 1)
          fail.push('the Log button ("' + on.logText + '") did not tick exactly one set (' + on.ticked + ' → ' + after + ')');

        // F2 · Rest Takeover: a rest that starts while the view is open takes
        // the screen. Its controls must be on top and full size, ±15s must
        // move TMR's own clock, and Skip rest must hand the screen back with
        // the Log button on top again. Measured only when the tick started a
        // rest (autoRest is the default, but a unit can carry none).
        const rest = await pg.evaluate(() => {
          const T = typeof TMR !== 'undefined' ? TMR : null;
          if (!T || !T.isRunning()) return null;
          const out = { take: document.body.classList.contains('mcf-take'), small: [], covered: [], rem: T.remaining() };
          document.querySelectorAll('#mcfRest button').forEach(b => {
            const r = b.getBoundingClientRect();
            const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            if (r.height < 48 || r.width < 48) out.small.push(b.textContent + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
            if (!(h && (h === b || b.contains(h)))) out.covered.push(b.textContent);
          });
          return out;
        });
        if (rest) {
          if (!rest.take) fail.push('a rest started in the full-screen view and the Rest Takeover did not show');
          else {
            if (rest.small.length) fail.push('Rest Takeover controls under 48px: ' + rest.small.join(', '));
            if (rest.covered.length) fail.push('Rest Takeover controls covered: ' + rest.covered.join(', '));
            await pg.click('#mcfRest .mcfr-plus');
            await pg.waitForTimeout(200);
            const rem2 = await pg.evaluate(() => TMR.remaining());
            if (!(rem2 > rest.rem + 10)) fail.push('+15s on the Rest Takeover did not lengthen the rest (' + rest.rem + 's → ' + rem2 + 's)');
            await pg.click('#mcfRest .mcfr-skip');
            await pg.waitForTimeout(400);
            const back = await pg.evaluate(() => {
              const l = document.querySelector('#mcfActs .mcf-log'), r = l && l.getBoundingClientRect();
              const h = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return { run: TMR.isRunning(), take: document.body.classList.contains('mcf-take'), logTop: !!(h && (h === l || l.contains(h))) };
            });
            if (back.run || back.take) fail.push('Skip rest did not end the rest and lift the takeover');
            else if (!back.logTop) fail.push('after Skip rest the Log button is not on top');
          }
        }

        await pg.click('#mcfBar .mcf-x');
        await pg.waitForTimeout(500);
        const off = await pg.evaluate(() => ({
          open: window.MC_FOCUS.isOpen(),
          left: document.querySelectorAll('.mcf-cur, .mcf-anc').length,
          body: document.body.classList.contains('mcf-on'),
        }));
        if (off.open || off.body) fail.push('✕ did not close the full-screen view');
        if (off.left) fail.push('closing left ' + off.left + ' element(s) promoted or neutralised');
      }
    }

    // the voice module rides along on any page carrying mc-card-actions.js
    const voice = await pg.evaluate(() => ({
      injected: !!document.querySelector('script[src*="mc-voice"]'),
      api: !!window.MCVoice,
    }));
    if (voice.injected && !voice.api)
      fail.push('mc-voice.js is injected but published no window.MCVoice — it threw on load');
  } catch (e) {
    fail.push('crashed: ' + e.message);
  }
  errors.slice(0, 3).forEach(e => fail.push('ERROR: ' + e));
  await pg.close();
  return { name: 'full-screen ' + entry.page, failures: fail };
}

async function runIntervalPass(ctx) {
  const fail = [];
  const pg = await ctx.newPage();
  const errors = errorsOf(pg);
  pg.on('pageerror', e => errors.push(String(e && e.message || e)));
  try {
    const url = baseUrl + '/conditioning-timer.html?id=' + INTERVAL_ROUTINE;
    await gotoPaced(pg, url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await pg.waitForTimeout(900);

    const intro = await pg.evaluate(() => {
      const box = s => { const e = document.querySelector(s); if (!e) return null;
        const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
      return { missing: !!document.querySelector('.iv-missing'),
        plan: document.querySelectorAll('.iv-plan-row').length,
        back: box('#ivBack'), start: box('.iv-start') };
    });
    if (intro.missing) { await pg.close();
      return { name: 'interval timer', skipped: 'routine "' + INTERVAL_ROUTINE + '" no longer carries a protocol' }; }
    if (!intro.plan) fail.push('the intro rendered no .iv-plan-row — the protocol did not reach the screen');
    if (intro.back && (intro.back.w < GUIDED_FLOOR || intro.back.h < GUIDED_FLOOR))
      fail.push('#ivBack is ' + intro.back.w + 'x' + intro.back.h + 'px, under the ' + GUIDED_FLOOR +
        'px floor — it is the only way off this screen before the run starts');
    if (!intro.start) fail.push('no .iv-start control — the run cannot be started');

    if (intro.start) {
      await pg.click('.iv-start');
      await pg.waitForTimeout(700);
      const run = await pg.evaluate(() => ({
        introHidden: getComputedStyle(document.getElementById('ivIntro')).display === 'none',
        runShown: getComputedStyle(document.getElementById('ivRun')).display !== 'none',
        stepN: (document.getElementById('ivStepN').textContent || '').trim(),
        step: (document.getElementById('ivStep').textContent || '').trim(),
        total: (document.getElementById('ivTotal').textContent || '').trim(),
        ctrls: ['ivPause', 'ivSkip', 'ivQuit'].map(id => {
          const r = document.getElementById(id).getBoundingClientRect();
          return { id, w: Math.round(r.width), h: Math.round(r.height) };
        }),
      }));
      if (!run.introHidden || !run.runShown) fail.push('Start did not swap the intro screen for the run screen');
      if (!/^1 \/ \d+$/.test(run.stepN)) fail.push('after Start the step counter reads "' + run.stepN + '", expected "1 / N"');
      if (!run.step) fail.push('after Start the current-station label is empty');
      run.ctrls.forEach(c => { if (c.w < GUIDED_FLOOR || c.h < GUIDED_FLOOR)
        fail.push('#' + c.id + ' is ' + c.w + 'x' + c.h + 'px, under the ' + GUIDED_FLOOR + 'px floor'); });

      // pause must FREEZE the total clock -- it is wall-clock arithmetic, so a
      // broken pause reads correct for the first second and drifts after
      await pg.click('#ivPause');
      const t1 = await pg.evaluate(() => document.getElementById('ivTotal').textContent);
      await pg.waitForTimeout(1600);
      const t2 = await pg.evaluate(() => document.getElementById('ivTotal').textContent);
      if (t1 !== t2) fail.push('the total clock ran from ' + t1 + ' to ' + t2 + ' while paused');
      await pg.click('#ivPause');
      await pg.waitForTimeout(300);

      // a reload mid-run must resume in place, not drop back to the intro
      await loadPaced(pg, () => pg.reload({ waitUntil: 'domcontentloaded' }), 'conditioning-timer.html (reload)');
      await pg.waitForTimeout(800);
      const after = await pg.evaluate(() => ({
        intro: getComputedStyle(document.getElementById('ivIntro')).display,
        run: getComputedStyle(document.getElementById('ivRun')).display,
        stepN: (document.getElementById('ivStepN').textContent || '').trim(),
      }));
      if (after.intro !== 'none' || after.run === 'none')
        fail.push('reloading mid-run dropped back to the intro screen — the sessionStorage snapshot did not restore');

      // walk to the end and assert the finish actually banks a result
      const n = Number((after.stepN.split('/')[1] || '0').trim()) || 0;
      for (let i = 0; i < n + 2; i++) {
        const done = await pg.evaluate(() => getComputedStyle(document.getElementById('ivDone')).display !== 'none');
        if (done) break;
        try { await pg.click('#ivSkip', { force: true, timeout: 1500 }); } catch (e) { break; }
        await pg.waitForTimeout(180);
      }
      const fin = await pg.evaluate(() => ({
        done: getComputedStyle(document.getElementById('ivDone')).display !== 'none',
        time: (document.getElementById('ivDoneTime').textContent || '').trim(),
        pb: (document.getElementById('ivDonePb').textContent || '').trim(),
        log: localStorage.getItem('mc_cond_log_v1'),
        snap: sessionStorage.getItem('mc_interval_snap'),
      }));
      if (!fin.done) fail.push('walking every station never reached the done screen');
      else {
        if (!/^\d+:\d\d$/.test(fin.time)) fail.push('the done screen shows "' + fin.time + '" as the total, expected M:SS');
        if (!fin.pb) fail.push('the done screen showed no personal-best line — MCCond did not report');
        let logged = 0;
        try { const a = JSON.parse(fin.log || '[]'); logged = a.filter(e => e && e.routineId === INTERVAL_ROUTINE).length; } catch (e) {}
        if (!logged) fail.push('finishing the run wrote no mc_cond_log_v1 entry for ' + INTERVAL_ROUTINE);
        if (fin.snap) fail.push('the resume snapshot survived the finish — a reload would re-enter a completed run');
      }
    }
  } catch (e) {
    fail.push('crashed: ' + e.message);
  }
  errors.slice(0, 3).forEach(e => fail.push('ERROR: ' + e));
  await pg.close();
  return { name: 'interval timer', failures: fail };
}

async function subsysContext(browser) {
  const ctx = await browser.newContext({
    viewport: SUBSYS_VIEWPORT, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route('**://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('**://cdn.jsdelivr.net/**', r => r.abort());
  await ctx.route('**://*.supabase.co/**', r => r.abort());
  return ctx;
}

function subsystemJobs(browser) {
  const one = run => async () => {
    const ctx = await subsysContext(browser);
    try { return await run(ctx); } finally { await ctx.close(); }
  };
  return GUIDED_PAGES.map(entry => one(ctx => runFocusPass(ctx, entry)))
    .concat([one(ctx => runIntervalPass(ctx))]);
}

/* ── pool ────────────────────────────────────────────────────────────────── */
// 4 matches check-touch-targets.js and check-set-rows.js: a CI runner has 4
// vCPUs, and every job here spends most of its time in a fixed settle wait.
const CONCURRENCY = Math.max(1, parseInt(val('--concurrency', '4'), 10) || 4);

async function journeyContext(browser, viewport) {
  const ctx = await browser.newContext({
    viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  // Third-party requests aren't reachable in CI and aren't the point.
  await ctx.route('**://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('**://cdn.jsdelivr.net/**', r => r.abort());
  return ctx;
}

/* GitHub Pages answers 429 Too Many Requests once one client has loaded enough
   pages, for about five minutes (#489: measured 17:03:33-17:08:18 by live-qa.yml's
   settle step, right after this gate's parallel passes). A page served as a 429
   is GitHub's error page, not the app, and a pass then reports a missing element
   as a defect. So every load goes through here: if the page or any file it loads
   came back 429, wait 15 s and load it again, for up to 10 minutes. It watches
   until the page's `load` event, not just the caller's domcontentloaded: a module
   added by script (mc-voice.js) is asked for after that, and its 429 read as a
   module that threw. And errors an abandoned load caused are dropped with it: the
   page that is tested is the one that loaded (both #599).
   Nothing changes when no 429 is seen, which is every run against CI's local server. */
const PAGE_ERRORS = new WeakMap();   // page -> the errors its pass has collected
function errorsOf(pg) {
  if (!PAGE_ERRORS.has(pg)) PAGE_ERRORS.set(pg, []);
  return PAGE_ERRORS.get(pg);
}
async function loadPaced(pg, load, what) {
  for (let i = 1; ; i++) {
    let limited = false;
    const errors = errorsOf(pg), before = errors.length;
    const seen = (r) => { if (r.status() === 429) limited = true; };
    pg.on('response', seen);
    let resp;
    try {
      resp = await load();
      // A page that never settles is the pass's own finding, not this one's.
      await pg.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
    } finally { pg.off('response', seen); }
    if (!limited && !(resp && resp.status() === 429)) return resp;
    if (i >= 40) throw new Error(what + ' still answered 429 after 10 minutes of waiting');
    console.log('  rate-limited (HTTP 429) loading ' + what + '; waiting 15 s (try ' + i + ')');
    await pg.waitForTimeout(15000);
    errors.length = before;
  }
}
const gotoPaced = (pg, url, opts) => loadPaced(pg, () => pg.goto(url, opts), url.replace(baseUrl, ''));

async function pool(jobs, n) {
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => {
    while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); }
  }));
  return out;
}

/* ── main ────────────────────────────────────────────────────────────────── */
(async () => {
  const vpNames = has('--all-viewports')
    ? Object.keys(VIEWPORTS)
    : [val('--viewport', 'iPhone 13')];
  for (const v of vpNames) {
    if (!VIEWPORTS[v]) { console.error('unknown viewport: ' + v +
      ' (known: ' + Object.keys(VIEWPORTS).join(', ') + ')'); process.exit(1); }
  }

  let budgets = {};
  if (fs.existsSync(BUDGET_FILE)) {
    try { budgets = JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8')); } catch (e) { budgets = {}; }
  }
  let chromeBudgets = {};
  if (fs.existsSync(CHROME_BUDGET_FILE)) {
    try { chromeBudgets = JSON.parse(fs.readFileSync(CHROME_BUDGET_FILE, 'utf8')); } catch (e) { chromeBudgets = {}; }
  }

  // Source-level guard first — it needs no browser, and a failure here means
  // every viewport below would have passed while a real phone stayed broken.
  const insetBad = checkInsetSource();
  if (insetBad.length && !UPDATE) {
    console.error('\ncheck-journey: SAFE-AREA — offsets measured from the session bar that do not carry the inset:');
    insetBad.forEach(b => console.error('    ::error file=mc-summary.css::SAFE-AREA: ' + b +
      ' is a flat pixel offset. The bar sits at top:env(safe-area-inset-top), so this is correct only where the inset is zero.'));
  }

  const browser = await chromium.launch(
    process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {}
  );
  // Every unit of work below gets its OWN browser context and runs in a pool
  // of CONCURRENCY. Serially this gate took ~3 min of a CI shard, almost all of
  // it fixed waitForTimeout() settles, which overlap cleanly. A page's journey
  // and its inset pass stay in one context, in that order, as they always ran;
  // what a context no longer carries is OTHER pages' storage, which no
  // assertion here ever depended on. Results are kept in their serial order.
  const tasks = [];
  const results = [];
  const insetResults = [];
  vpNames.forEach(vpName => PAGES.forEach(entry => tasks.push(async () => {
    const ctx = await journeyContext(browser, VIEWPORTS[vpName]);
    const r = await runJourney(ctx, entry, vpName);
    // One real-inset pass per page, at the baseline viewport only — the inset
    // is what this tests, not the width, so sweeping widths would just re-run
    // the same assertion four times.
    const ins = vpName === 'iPhone 13' ? await runInsetPass(ctx, entry) : null;
    await ctx.close();
    return { r, ins };
  })));
  const nJourneys = tasks.length;
  const chromeJobs = runChromeJobs(browser);
  chromeJobs.forEach(j => tasks.push(j));
  const nChrome = chromeJobs.length;
  subsystemJobs(browser).forEach(j => tasks.push(j));

  const done = await pool(tasks, CONCURRENCY);
  done.slice(0, nJourneys).forEach(({ r, ins }) => { results.push(r); if (ins) insetResults.push(ins); });
  const chromeMeasured = mergeChrome(done.slice(nJourneys, nJourneys + nChrome));
  const subsysResults = done.slice(nJourneys + nChrome);
  await browser.close();

  /* budgets: chrome coverage only. Everything else is a hard assertion — an
     unreachable control or a broken journey has no acceptable level. */
  const nextBudgets = {};
  let failed = 0;

  for (const r of results) {
    const key = r.page + ' @ ' + r.viewport;
    const line = [];
    if (r.atRest)    line.push('rest ' + r.atRest.coveredPct + '%');
    if (r.inSession) line.push('session ' + r.inSession.coveredPct + '%');

    if (r.atRest && r.inSession) {
      nextBudgets[key] = { atRest: r.atRest.coveredPct, inSession: r.inSession.coveredPct };
      const b = budgets[key];
      if (b && !UPDATE) {
        if (r.atRest.coveredPct > b.atRest * BUDGET_SLACK)
          r.failures.push('CHROME: at rest ' + r.atRest.coveredPct + '% vs budget ' + b.atRest + '%');
        if (r.inSession.coveredPct > b.inSession * BUDGET_SLACK)
          r.failures.push('CHROME: in session ' + r.inSession.coveredPct + '% vs budget ' + b.inSession + '%');
      }
    }
    for (const phase of ['atRest', 'inSession']) {
      const m = r[phase]; if (!m) continue;
      m.occluded.forEach(o => r.failures.push('OCCLUSION (' + phase + '): ' + o));
      m.tooSmall.forEach(t => r.failures.push('TOUCH (' + phase + '): ' + t + ' is under 48x48'));
      if (m.hOverflow > 0) r.failures.push('OVERFLOW (' + phase + '): page scrolls ' + m.hOverflow + 'px sideways');
    }
    if (r.sweep) {
      line.push('48/8/13 ' + r.sweep.small.length + '/' + r.sweep.tight.length + '/' + r.sweep.text.length +
        ' of ' + r.sweep.controls);
      r.sweep.small.forEach(t => r.failures.push('TOUCH-48: ' + t + ' is under ' + SWEEP_FLOOR + 'x' + SWEEP_FLOOR));
      r.sweep.tight.forEach(t => r.failures.push('SPACING-8: ' + t + ' apart'));
      r.sweep.text.forEach(t => r.failures.push('TEXT-13: ' + t));
    }
    r.errors.slice(0, 4).forEach(e => r.failures.push('ERROR: ' + e));

    if (r.failures.length) {
      failed++;
      console.error('\n✗ ' + key + '  [' + r.engine + ']  ' + line.join('  '));
      r.failures.forEach(f => console.error('    ::error file=' + r.page + '::' + f));
    } else {
      console.log('✓ ' + key.padEnd(44) + line.join('  '));
    }
  }

  // `failed` keeps accumulating below (chrome ratchet, subsystem pass, inset
  // pass). Snapshot the per-page count now, so the summary line can say how
  // many JOURNEYS were clean without counting a subsystem failure as one.
  const journeyFailed = failed;

  if (UPDATE) {
    fs.writeFileSync(BUDGET_FILE, JSON.stringify(nextBudgets, null, 2) + '\n');
    console.log('\nBudgets written — ' + Object.keys(nextBudgets).length + ' entr(ies) to ' + path.basename(BUDGET_FILE));
    const chromeOut = {};
    for (const [k, v] of Object.entries(chromeMeasured))
      chromeOut[k] = isTextWidth(k) ? { h: v.h } : v;
    fs.writeFileSync(CHROME_BUDGET_FILE, JSON.stringify(chromeOut, null, 2) + '\n');
    console.log('Chrome-control sizes written — ' + Object.keys(chromeMeasured).length +
      ' entr(ies) to ' + path.basename(CHROME_BUDGET_FILE));
    process.exit(0);
  }

  // fleet-wide chrome-control ratchet (W-I1) — a size below its last
  // recorded value is a real regression; a size at or above it (including
  // an entry chrome-budgets.json has never seen) is fine. Only a SHRINK
  // fails, which is what makes this safe to land before W-I2's fix and a
  // real floor once that fix crosses 44 on a given control.
  //
  // W-I2 note: two entries in chrome-budgets.json record `h` only. Their
  // widths come from their LABEL TEXT, and the W-I2 baseline was raised by
  // hand rather than with --update, because an agent sandbox cannot reach
  // fonts.googleapis.com (see premium-design-roadmap.md's P4) and a
  // fallback-font width would be a number CI never measures. `undefined`
  // makes the width comparison NaN, so it simply never fires; the height --
  // the half that was under the floor at 31px and 35px -- ratchets normally.
  // A --update run from real CI fills both back in.
  let chromeFailed = 0;
  for (const [key, size] of Object.entries(chromeMeasured)) {
    const prior = chromeBudgets[key];
    if (!prior) continue;
    const shrankW = !isTextWidth(key) && size.w < prior.w - CHROME_EPSILON;
    const shrankH = size.h < prior.h - CHROME_EPSILON;
    if (shrankW || shrankH) {
      chromeFailed++;
      console.error('\n✗ CHROME-CONTROL: ' + key);
      // an h-only prior (see the W-I2 note above) has no width to print
      const priorTxt = prior.w == null ? prior.h + 'px tall' : prior.w + 'x' + prior.h + 'px';
      console.error('    ::error::' + key + ' measured ' + size.w + 'x' + size.h +
        'px, smaller than the recorded ' + priorTxt + ' — a real regression, not drift.');
    }
  }
  if (chromeFailed) {
    failed += chromeFailed;
  } else if (Object.keys(chromeMeasured).length) {
    console.log('\ncheck-journey: chrome-control sizes hold or improved on all ' +
      Object.keys(chromeMeasured).length + ' measured control/viewport pairs.');
    // Reported against the owner's 48px standard (R6). Still a ratchet, not a
    // floor: these are page chrome on the visual ratchet's day-list baselines,
    // which only a CI --update can re-baseline (premium-design-roadmap P4).
    const stillUnder48 = Object.entries(chromeMeasured).filter(([, s]) => s.w < 48 || s.h < 48);
    if (stillUnder48.length) {
      console.log('    (' + stillUnder48.length + ' still under the 48px standard — tracked, not yet fixed: ' +
        stillUnder48.map(([k]) => k).join(', ') + ')');
    }
  }

  // subsystem pass (Phase 3.5) — hard assertions, not a ratchet. Every one of
  // these is clean on main today, so there is no "red from birth" problem the
  // chrome ratchet above has to work around.
  const subsysSkipped = subsysResults.filter(r => r.skipped);
  const subsysBad = subsysResults.filter(r => r.failures && r.failures.length);
  if (subsysBad.length) {
    subsysBad.forEach(r => {
      console.error('\n\u2717 subsystem: ' + r.name);
      r.failures.forEach(f => console.error('    ::error::SUBSYSTEM(' + r.name + '): ' + f));
    });
    failed += subsysBad.length;
  } else {
    console.log('\ncheck-journey: subsystem pass clean on ' +
      (subsysResults.length - subsysSkipped.length) + ' of ' + subsysResults.length +
      ' driven subsystem(s) (full-screen view, interval timer, voice injection).');
  }
  // A skip asserts nothing. Name it, for the same reason the inset pass does.
  subsysSkipped.forEach(r => console.log('    - skipped ' + r.name + ': ' + r.skipped));

  // real-inset pass
  const insetSkipped = insetResults.filter(r => r.skipped);
  const insetBadPages = insetResults.filter(r => r.failures.length);
  if (insetSkipped.length && insetSkipped.length === insetResults.length) {
    console.log('\ncheck-journey: real-inset pass SKIPPED — ' + insetSkipped[0].skipped);
  } else if (insetBadPages.length && !UPDATE) {
    insetBadPages.forEach(r => {
      console.error('\n\u2717 ' + r.page + '  @ safe-area inset ' + INSET_TOP + 'px');
      r.failures.forEach(f => console.error('    ::error file=' + r.page + '::SAFE-AREA(runtime): ' + f));
    });
    failed += insetBadPages.length;
  } else if (insetResults.length) {
    console.log('\ncheck-journey: real-inset pass clean on ' +
      (insetResults.length - insetSkipped.length) + ' page(s) at a ' + INSET_TOP + 'px inset.');
    // Name a PARTIAL skip. "clean on 8 page(s)" after nine were requested is
    // only readable if the ninth says why it dropped out.
    insetSkipped.forEach(r => console.log('    - skipped ' + r.page + ': ' + r.skipped));
  }

  console.log('\ncheck-journey: ' + (results.length - journeyFailed) + '/' + results.length +
    ' complete workout journeys clean across ' + vpNames.length + ' viewport(s)' +
    (insetBad.length ? '' : ', safe-area offsets all inset-aware'));
  if (insetBad.length) failed++;
  if (failed) {
    console.error('\ncheck-journey: ' + failed + ' check(s) failed. ' +
      'These are defects a resting page cannot show — re-run locally with ' +
      '`node tools/check-journey.js <url>` and drive the page yourself.');
    process.exit(1);
  }
})().catch(e => { console.error('::error::check-journey.js crashed — ' + e.message); process.exit(1); });
