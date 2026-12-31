#!/usr/bin/env node
/* ==========================================================================
   check-tap-intent.js — one tap, one intent; dialogs above all fixed chrome
   --------------------------------------------------------------------------
   Usage:  node tools/check-tap-intent.js http://localhost:8080

   QA collision audit (2026-10-28, qa-collision-audit.md). Two classes of
   defect that every other gate here misses, because each needs a TAP and then
   a look at something other than the thing tapped:

   1. MULTI-INTENT TAPS. Many program pages give an exercise card (or a
      superset member, or a row) its own "tap the card to check it off"
      listener. Each kept a private ignore list that predated the set logger,
      so on 51 of 79 logging pages a tap on the rest chip, the coaching-note
      button or the Log Sets strip ALSO toggled the card's .checked — the
      struck-through, dimmed "done" state mc-summary.js counts — and a second
      tap on the chip un-did it. Every handler now reads mc-setlog.js's
      MC_CARD_TAP_IGNORE. This pass drives one page per handler FAMILY (each
      family is one implementation, so one page proves it) and taps every
      in-card control: the card's .checked must not move. It also checks that
      stndr-checkoff.js no longer overwrites the logger's own completion, and
      that a control inside a superset member never starts the hop countdown.

   2. A DIALOG UNDER FIXED CHROME. --z-modal sat at 110, under the bottom nav
      (140), and the superset hop buffer sat at a literal 1000. End workout is
      on screen before the first tick, while the nav still is, so the recap's
      Cancel / Log workout were under the nav; inside a hop they were under the
      buffer. And Session Complete did not scroll: at 320x568 its title sat
      264px above the screen. This pass hit-tests every control of the open
      dialog with elementFromPoint, which is what a finger hits.

   The exercise NAME is tapped too: a card carrying the set logger is
   completed by its sets only (owner decision, 2026-10-28; mc-setlog.js marks
   such a card .mcl-host, which MC_CARD_TAP_IGNORE names).

   Also: the End workout recap's "Total sets" must count ticked sets (it read
   0 after three were logged, and emphasised Exit & discard because of it).

   Cycle 2 (2026-10-31) adds two passes:

   3. GHOST TAPS. A fast second tap (120ms, same spot) used to land on
      whatever the first tap put under the finger: Log workout's second tap
      hit Session Complete's Done and closed it unread; Skip's hit the next
      exercise's set check (a phantom set); the ⋯ menu's hit Replace exercise
      and left the page. mc-sheet.js swallows a second tap that lands on a
      DIFFERENT control within 450ms and 24px. A set check ticked then
      unticked also used to leave the rest it auto-started running.

   4. LIGHT THEME INSIDE DIALOGS. The contrast ratchet measures pages at
      rest, with every dialog closed. Session Complete kept the dark card's
      ink on base.css's cream card: its title measured 1.12:1.

   Not a ratchet: every assertion here is a hard pass/fail, and every one was
   seen failing on the pre-fix tree before this file landed.
   ========================================================================== */
'use strict';
const { chromium } = require('playwright');

const baseUrl = (process.argv[2] || '').replace(/\/$/, '');
if (!baseUrl) { console.error('usage: node tools/check-tap-intent.js <baseUrl>'); process.exit(2); }

// One page per tap-to-check handler family.
const FAMILIES = [
  { page: 'pmc-workout.html#split1_back-w1', family: 'inline PMC handler' },
  { page: 'mc-s1-back.html?day=1',     family: 'mc-engine.js' },
  { page: 'mc-s1-bis-tris.html?day=1', family: 'mc-group-split.js' },
  { page: 'chest-tri-pump.html?day=1', family: 'inline pump page handler' },
  { page: 's3-back-traps.html?day=1',  family: 'inline s3/s4 page handler' },
  { page: 'bro-split.html?day=1',      family: 'stndr-checkoff.js' },
  { page: '2on-1off.html?day=1',       family: 'mc-freq-engine.js' },
];
// In-card controls that have a job of their own, plus the exercise NAME: on a
// card that carries the set logger, ticking its sets is the only thing that
// completes it (owner decision, 2026-10-28), so the old "tap the card body"
// gesture is gone there too. .mcl-ck is not here: ticking the last set
// legitimately completes the card.
const CTRLS = ['.mcl-strip', '.mc-meatball', '.a-info', '.mcl-inp', '.rest-timer', '.mcl-rest-adj',
               '.ex-name', '.ss-name'];
const SCOPES = ['.ss-ex', '.ex-card:not(.ss-card)', '.ex-item'];

const HIT = (rootSel) => {
  const d = e => e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') +
    (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '') : 'null';
  const root = [...document.querySelectorAll(rootSel)].find(r => getComputedStyle(r).display !== 'none');
  if (!root) return { open: false, bad: [] };
  const bad = [];
  for (const c of root.querySelectorAll('button,a,input,select,textarea')) {
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(c).visibility === 'hidden') continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (y < 0 || y > innerHeight) continue;   // scrolled out of a scrollable sheet: reachable
    const t = document.elementFromPoint(x, y);
    if (!t || !root.contains(t)) bad.push(d(c) + ' under ' + d(t));
  }
  return { open: true, bad };
};

let failed = 0, passed = 0;
const check = (ok, msg) => { if (ok) { passed++; console.log('  ✓ ' + msg); } else { failed++; console.log('  ✗ ' + msg); } };

(async () => {
  const browser = await chromium.launch(
    process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const open = async (url, vp = { width: 390, height: 844 }) => {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    p.on('dialog', d => d.dismiss());
    await p.goto(baseUrl + '/' + url, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    return { ctx, p };
  };
  const tick = async (p, scope, n) => {
    for (let i = 0; i < n; i++) {
      const ck = p.locator(scope + ' .mcl-ck[aria-checked="false"]:visible').first();
      if (!(await ck.count())) return i;
      await ck.scrollIntoViewIfNeeded(); await ck.tap(); await p.waitForTimeout(300);
    }
    return n;
  };

  console.log('TAP-INTENT — an in-card control never also checks the card off');
  for (const f of FAMILIES) {
    const { ctx, p } = await open(f.page);
    let tested = 0; const moved = [];
    for (const sel of CTRLS) for (const scope of SCOPES) {
      const loc = p.locator(`${scope} ${sel}:visible`).first();
      if (!(await loc.count())) continue;
      await loc.evaluate(el => { const c = el.closest('.ss-ex,.ex-card,.ex-item'); window.__c = c; window.__b = c.classList.contains('checked'); });
      try { await loc.scrollIntoViewIfNeeded({ timeout: 3000 }); await loc.tap({ timeout: 3000 }); } catch (e) { continue; }
      tested++;
      await p.waitForTimeout(300);
      if (await p.evaluate(() => window.__c.classList.contains('checked') !== window.__b)) {
        moved.push(`${scope} ${sel}`);
        await p.evaluate(() => window.__c.classList.toggle('checked'));
      }
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    }
    check(tested >= 3 && !moved.length,
      `${f.page} (${f.family}): ${tested} controls tapped` + (moved.length ? ` — toggled the card: ${moved.join(', ')}` : ''));
    await ctx.close();
  }

  console.log('HOP — a control inside a superset member never starts the hop');
  for (const sel of ['.mcl-inp', '.rest-timer', '.mc-meatball', '.ss-name']) {
    const { ctx, p } = await open('mc-s1-bis-tris.html?day=1');
    const loc = p.locator('.ss-ex ' + sel + ':visible').first();
    if (await loc.count()) {
      await loc.scrollIntoViewIfNeeded(); await loc.tap(); await p.waitForTimeout(400);
      check(!(await p.evaluate(() => !!document.querySelector('.sshop-buffer.show'))), `tap ${sel} in a superset member: no hop`);
    } else check(false, `tap ${sel} in a superset member: control not found`);
    await ctx.close();
  }

  console.log('STNDR — logging every set completes the card');
  {
    const { ctx, p } = await open('bro-split.html?day=1');
    const card = p.locator('.ex-card:not(.ss-card):visible').filter({ has: p.locator('.mcl-ck') }).first();
    const n = await card.locator('.mcl-ck').count();
    for (let i = 0; i < n; i++) {
      const ck = card.locator('.mcl-ck[aria-checked="false"]').first();
      if (!(await ck.count())) break;
      await ck.scrollIntoViewIfNeeded(); await ck.tap(); await p.waitForTimeout(300);
    }
    await p.waitForTimeout(1000);
    check(n > 0 && await card.evaluate(c => c.classList.contains('checked')),
      `bro-split.html: ${n}/${n} sets ticked -> card reads done`);
    await ctx.close();
  }

  // CLOSE (owner decision, 2026-10-31): an open card folds back to its strip
  // from a tap on its header or from Hide — and from nothing else in the
  // card. Hide used to leave the card half open (header and notes up, set
  // rows gone). Where the exercise NAME is an inline rename field
  // (.editable, ~10 page families), the name keeps renaming and the rest of
  // the header closes. Taps are 500ms apart: mc-sheet.js swallows a second
  // touch on a different control inside 450ms (GHOST, below).
  console.log('CLOSE — a tap on an open card\'s header, or Hide, folds it to its strip');
  for (const page of ['mm-p1.html?day=1', 'pmc-workout.html#split1_back-w1', '2on-1off.html?day=1']) {
    const { ctx, p } = await open(page);
    const U = '.ex-card:not(.ss-ex),.ex-item';
    const state = () => p.evaluate(U => {
      const c = document.querySelectorAll(U)[1];
      return { open: !c.classList.contains('mcl-collapsed'), done: c.querySelectorAll('.mcl-ck.done').length };
    }, U);
    const nth = sel => p.locator(`:is(${U}) >> nth=1`).locator(sel).first();
    // A control that is not on screen fails the check it belongs to rather
    // than throwing, so the pass reports every outcome on a broken tree.
    const tapIn = async sel => {
      const l = nth(sel);
      if (!(await l.count()) || !(await l.isVisible())) return false;
      await l.scrollIntoViewIfNeeded(); await l.tap(); await p.waitForTimeout(500); return true;
    };
    await tapIn('.mcl-strip');
    await tapIn('.mcl-ck');
    // The tick starts a rest, and in the full-screen view the rest takes the
    // screen (fullscreen-session-roadmap F2). Show sets is the athlete's way
    // back to the card's own controls while it runs: take it, and hold it to
    // revealing the card.
    if (await p.evaluate(() => document.body.classList.contains('mcf-take'))) {
      await p.locator('#mcfRest .mcfr-peek').tap(); await p.waitForTimeout(500);
      check(!(await p.evaluate(() => document.body.classList.contains('mcf-take'))),
        `${page}: Show sets lifts the rest takeover off the card`);
    }
    const before = await state();
    const stay = [];
    for (const sel of ['.a-info', '.mcl-inp']) {
      if (!(await nth(sel).count()) || !(await nth(sel).isVisible())) continue;
      await tapIn(sel); if (!(await state()).open) stay.push(sel);
      await p.keyboard.press('Escape');
    }
    check(before.open && !stay.length, `${page}: open card stays open through its own controls${stay.length ? ' (closed by ' + stay.join(', ') + ')' : ''}`);
    const hdr = (await nth('.a-idx').count()) ? '.a-idx' : '.ex-name';
    await tapIn(hdr);
    const afterHdr = await state();
    check(!afterHdr.open, `${page}: tapping the header (${hdr}) closes the card`);
    await tapIn('.mcl-strip');
    const re = await state();
    check(re.open && re.done === before.done, `${page}: reopening keeps its ${before.done} logged set(s) (${re.done})`);
    await tapIn('.mcl-toggle');
    check(!(await state()).open, `${page}: Hide closes the whole card, not just its set rows`);
    if (await nth('.ex-name .editable').count()) {
      await tapIn('.mcl-strip');
      await tapIn('.ex-name .editable');
      const r = await p.evaluate(U => ({
        renaming: !!document.querySelectorAll(U)[1].querySelector('input.edit-input'),
        open: !document.querySelectorAll(U)[1].classList.contains('mcl-collapsed') }), U);
      check(r.renaming && r.open, `${page}: an editable name still renames and does not close (rename ${r.renaming}, open ${r.open})`);
    }
    await ctx.close();
  }

  console.log('LAYER — the open dialog is what a finger hits');
  {
    // End workout before the first tick: the bottom nav is still on screen.
    for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
      const { ctx, p } = await open('kitchen-sink.html?day=1', vp);
      const navUp = await p.evaluate(() => { const n = document.querySelector('.mc-nav'); return !!n && getComputedStyle(n).display !== 'none'; });
      await p.locator('#mcsEnd').tap(); await p.waitForTimeout(600);
      const r = await p.evaluate(HIT, '.fw-recap-overlay');
      check(navUp && r.open && !r.bad.length, `End workout with the nav up @${vp.width}: recap controls reachable` + (r.bad.length ? ' — ' + r.bad.join('; ') : ''));
      await ctx.close();
    }
    // End workout while the superset hop buffer is showing.
    {
      const { ctx, p } = await open('hv-block.html?day=1');
      // a member's logger rests collapsed to its strip unless it is the active card
      if (!(await p.locator('.ss-ex[data-type="ssex"] .mcl-ck:visible').count())) {
        const strip = p.locator('.ss-ex[data-type="ssex"] .mcl-strip:visible').first();
        await strip.scrollIntoViewIfNeeded(); await strip.tap(); await p.waitForTimeout(300);
      }
      await tick(p, '.ss-ex[data-type="ssex"]', 1);
      await p.waitForTimeout(500);
      const hop = await p.evaluate(() => !!document.querySelector('.sshop-buffer.show'));
      await p.locator('#mcsEnd').tap(); await p.waitForTimeout(600);
      const r = await p.evaluate(HIT, '.fw-recap-overlay');
      check(hop && r.open && !r.bad.length, 'End workout during a superset hop: recap controls reachable' +
        (!hop ? ' — the hop never showed' : '') + (r.bad.length ? ' — ' + r.bad.join('; ') : ''));
      await ctx.close();
    }
    // Session Complete on a small phone: inside the screen, and scrolls.
    {
      const { ctx, p } = await open('kitchen-sink.html?day=1', { width: 320, height: 568 });
      await tick(p, '', 3);
      await p.locator('#mcsEnd').tap(); await p.waitForTimeout(600);
      const recap = await p.evaluate(() => document.querySelector('.fw-recap-overlay.open .fw-stat-val:last-of-type, .fw-recap-overlay.open .fw-stats-row') ? document.querySelector('.fw-recap-overlay.open .fw-stats-row').innerText : '');
      check(/\b3 sets\b/.test(recap), `End workout recap counts ticked sets: "${recap.replace(/\s+/g, ' ').trim()}"`);
      await p.locator('#fwRecapSave').tap(); await p.waitForTimeout(1500);
      // Either the card scrolls inside itself or the overlay scrolls around
      // it (the merged layout since #385): what matters is that the card's
      // top is on screen at rest and its bottom is reachable by scrolling.
      const m = await p.evaluate(() => {
        const card = document.querySelector('.fw-modal-overlay.open .fw-modal');
        if (!card) return null;
        const ov = card.closest('.fw-modal-overlay');
        ov.scrollTop = 0; card.scrollTop = 0;
        const top = card.getBoundingClientRect().top;
        ov.scrollTop = ov.scrollHeight; card.scrollTop = card.scrollHeight;
        const last = card.lastElementChild.getBoundingClientRect();
        return { top, lastBottom: last.bottom, vh: innerHeight };
      });
      check(!!m && m.top >= 0 && m.lastBottom <= m.vh,
        'Session Complete @320x568: its top is on screen and scrolling reaches its end' +
        (m ? ` (top ${Math.round(m.top)}, end ${Math.round(m.lastBottom)} of ${m.vh} after scroll)` : ' — not found'));
      await ctx.close();
    }
  }

  console.log('GHOST — a fast second tap never lands on what the first one opened');
  {
    const centre = async (p, loc) => {
      await loc.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400);
      const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const dbl = async (p, xy) => { await p.touchscreen.tap(xy[0], xy[1]); await p.waitForTimeout(120); await p.touchscreen.tap(xy[0], xy[1]); await p.waitForTimeout(900); };
    const ticked = p => p.evaluate(() => document.querySelectorAll('.mcl-ck[aria-checked="true"]').length);
    {
      const { ctx, p } = await open('hv-block.html?day=1');
      await dbl(p, await centre(p, p.locator('.mc-meatball:visible').first()));
      const r = await p.evaluate(() => ({ page: location.pathname.split('/').pop(), menu: !!document.querySelector('.mc-menu-overlay.open') }));
      check(r.page === 'hv-block.html' && r.menu, `double-tap ⋯: the menu stays open on the page (${r.page}, menu ${r.menu})`);
      await ctx.close();
    }
    {
      const { ctx, p } = await open('hv-block.html?day=1');
      const skip = p.locator('.mcl-actions button:visible', { hasText: 'Skip' }).first();
      if (await skip.count()) {
        await dbl(p, await centre(p, skip));
        const n = await ticked(p);
        check(n === 0, `double-tap Skip: no set is ticked by the second tap (${n} ticked)`);
      } else check(false, 'double-tap Skip: Skip not found');
      await ctx.close();
    }
    {
      // The full-screen Log button is one element whose job moves on: A set 1,
      // then B set 1. With auto-rest off it does so on every lift.
      for (const [name, group, autoRest] of [['superset', true, true], ['single lift, auto-rest off', false, false]]) {
        const { ctx, p } = await open('mm-p1.html?day=1');
        if (!autoRest) await p.evaluate(() => localStorage.setItem('mc_prefs_v1', JSON.stringify({ autoRest: false })));
        await p.evaluate(g => {
          const c = [...document.querySelectorAll(g ? '.ss-card' : '.ex-card:not(.ss-card)')]
            .find(c => c.offsetParent && c.querySelector('.mcl-strip'));
          if (g) c.querySelector('.mcl-strip').click(); else MC_FOCUS.open(c);
        }, group);
        await p.waitForTimeout(700);
        const log = p.locator('#mcfActs .mcf-log');
        const b = await log.boundingBox();
        if (!b) { check(false, `double-tap Log, ${name}: the Log button is not on screen`); await ctx.close(); continue; }
        const xy = [b.x + b.width / 2, b.y + b.height / 2];
        await dbl(p, xy);
        const once = await ticked(p);
        check(once === 1, `double-tap Log, ${name}: one set is logged (${once} logged)`);
        await p.evaluate(() => { if (TMR.isRunning()) TMR.stop(); }); await p.waitForTimeout(500);
        await p.touchscreen.tap(xy[0], xy[1]); await p.waitForTimeout(500);
        const next = await ticked(p);
        check(next === once + 1, `double-tap Log, ${name}: the next tap still logs the next set (${next} logged)`);
        await ctx.close();
      }
    }
    {
      const { ctx, p } = await open('kitchen-sink.html?day=1');
      await tick(p, '', 1);
      await p.locator('#mcsEnd').tap(); await p.waitForTimeout(600);
      await dbl(p, await centre(p, p.locator('#fwRecapSave')));
      const done = await p.evaluate(() => !!document.querySelector('.fw-modal-overlay.open .fw-done-title'));
      check(done, 'double-tap Log workout: Session Complete stays open');
      await ctx.close();
    }
    {
      const { ctx, p } = await open('kitchen-sink.html?day=1');
      const ck = p.locator('.mcl-ck[aria-checked="false"]:visible').first();
      await ck.scrollIntoViewIfNeeded(); await ck.tap(); await p.waitForTimeout(400);
      const started = await p.evaluate(() => typeof TMR !== 'undefined' && TMR.isRunning());
      await p.locator('.mcl-ck[aria-checked="true"]:visible').first().tap(); await p.waitForTimeout(400);
      const still = await p.evaluate(() => typeof TMR !== 'undefined' && TMR.isRunning());
      check(started && !still, `tick then untick a set: the rest it started stops (started ${started}, running after ${still})`);
      await ctx.close();
    }
  }

  console.log('LIGHT — dialog text is readable on the light theme');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('mc_theme_mode', 'light'); } catch (e) {} });
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(baseUrl + '/kitchen-sink.html?day=1', { waitUntil: 'load' }); await p.waitForTimeout(1200);
    await tick(p, '', 1);
    await p.locator('#mcsEnd').tap(); await p.waitForTimeout(600);
    await p.locator('#fwRecapSave').tap(); await p.waitForTimeout(1500);
    const rows = await p.evaluate(() => {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const bgOf = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0)) { stack.push(c); if (c[3] === undefined || c[3] >= 1) break; } }
        let out = [255, 255, 255]; for (let i = stack.length - 1; i >= 0; i--) { const c = stack[i], a = c[3] === undefined ? 1 : c[3]; out = out.map((v, k) => c[k] * a + v * (1 - a)); } return out; };
      return ['.fw-done-title', '.fw-done-sub', '.fw-done-lbl', '.fw-muscle-save', '.fw-refuel-sub', '.fw-modal-overlay.open .fw-confirm'].map(sel => {
        const el = document.querySelector('.fw-modal-overlay.open ' + sel.replace('.fw-modal-overlay.open ', ''));
        if (!el || !el.offsetParent) return { sel, ratio: null };
        const a = lum(rgb(getComputedStyle(el).color)), b = lum(bgOf(el));
        return { sel, ratio: +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2), need: sel === '.fw-done-title' ? 3 : 4.5 };
      });
    });
    const theme = await p.evaluate(() => document.documentElement.dataset.theme);
    for (const r of rows) {
      if (r.ratio == null) continue; // a section this session has no content for
      check(theme === 'light' && r.ratio >= r.need, `light Session Complete ${r.sel}: ${r.ratio}:1 (needs ${r.need})`);
    }
    check(rows.some(r => r.sel === '.fw-done-title' && r.ratio != null), 'light Session Complete: the title was measured');
    await ctx.close();
  }
  // The in-app confirm (MC_SHEET) kept dark ink on its primary button while
  // light theme's --accent turns darker: 3.29:1. Measured on the open sheet,
  // which check-contrast.js never sees.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('mc_theme_mode', 'light'); } catch (e) {} });
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(baseUrl + '/kitchen-sink.html?day=1', { waitUntil: 'load' }); await p.waitForTimeout(1000);
    await p.evaluate(() => { window.MC_SHEET.confirm('Discard this workout?', { ok: 'Discard', cancel: 'Keep' }); });
    await p.waitForTimeout(400);
    const ratio = await p.evaluate(() => {
      const el = document.querySelector('.mcsh-btn.ok');
      if (!el || !el.offsetParent) return null;
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const a = lum(rgb(getComputedStyle(el).color)), b = lum(rgb(getComputedStyle(el).backgroundColor));
      return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2);
    });
    check(ratio != null && ratio >= 4.5, `light confirm sheet OK button: ${ratio}:1 (needs 4.5)`);
    await ctx.close();
  }
  // Nutrition's body-appended sheets turn cream in light theme (dashboard.html),
  // but mc-macros.js kept their dark-sheet ink: the add-food sheet's
  // "Describe what you ate" read 1.04:1 and a food's macro % lines 1.13-1.84:1
  // (live QA, 2026-W50). The made-up athlete supplies a logged food to open.
  {
    const { athlete } = require('./fixture-athlete.js');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await ctx.addInitScript(d => { try { Object.keys(d).forEach(k => localStorage.setItem(k, d[k])); localStorage.setItem('mc_theme_mode', 'light'); } catch (e) {} }, athlete());
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)|supabase\.co/, r => r.abort());
    await p.goto(baseUrl + '/dashboard.html?tab=nutrition', { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const ratios = sel => p.evaluate(sel => {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0)) { st.push(c); if (c[3] === undefined || c[3] >= 1) break; } }
        let o = [255, 255, 255]; for (let i = st.length - 1; i >= 0; i--) { const c = st[i], a = c[3] === undefined ? 1 : c[3]; o = o.map((v, k) => c[k] * a + v * (1 - a)); } return o; };
      return [...document.querySelectorAll('.nt-overlay.open ' + sel)].filter(e => e.offsetParent && e.textContent.trim()).map(e => {
        const a = lum(rgb(getComputedStyle(e).color)), b = lum(bgOf(e)); return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2); });
    }, sel);
    const add = p.locator('.ntx-hr-add:visible').first();
    await add.scrollIntoViewIfNeeded(); await add.tap(); await p.waitForTimeout(600);
    const off = await p.evaluate(() => ({ on: MC_SB.aiOn, sheet: !!document.querySelector('.nt-overlay.open .nt-btn'), describe: document.querySelectorAll('.nt-btn-describe').length, coach: document.getElementById('coachSection').style.display }));
    check(off.sheet && (off.on ? off.describe === 1 && off.coach === '' : off.describe === 0 && off.coach === 'none'), `the AI features show only while they are on: ${JSON.stringify(off)}`);
    if (!off.on) {   // measured switched on, so the day they return they are readable
      await p.goto(baseUrl + '/dashboard.html?tab=nutrition', { waitUntil: 'load' }); await p.waitForTimeout(1200);
      await p.evaluate(() => { MC_SB.aiOn = true; });
      await add.scrollIntoViewIfNeeded(); await add.tap(); await p.waitForTimeout(600);
    }
    const d = await ratios('.nt-btn-describe');
    check(d.length === 1 && d[0] >= 4.5, `light add-food sheet "Describe what you ate": ${d}:1 (needs 4.5)`);
    await p.goto(baseUrl + '/dashboard.html?tab=nutrition', { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const food = p.locator('.ntx-fcard:visible').first();
    await food.scrollIntoViewIfNeeded(); await food.tap(); await p.waitForTimeout(600);
    const pct = await ratios('.nt-ring-pct');
    check(pct.length >= 3 && pct.every(r => r >= 4.5), `light food sheet macro % lines: ${pct.join(', ')}:1 (each needs 4.5)`);
    await ctx.close();
  }
  // The active week tab on these pages kept its bright dark-theme hue on the
  // cream bar (1.9:1 amber, 2.5:1 orange). The contrast ratchet counted it but
  // allows one finding over budget, so it could never fail on it.
  for (const page of ['iron-engine.html', 'kitchen-sink.html', 'kitchen-sink-s3.html', 'kitchen-sink-s4.html', 'kitchen-sink-s5.html', 'kitchen-sink-s6.html', 'bro-split.html', 'weeks-to-open.html']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('mc_theme_mode', 'light'); } catch (e) {} });
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(baseUrl + '/' + page, { waitUntil: 'load' }); await p.waitForTimeout(800);
    const ratio = await p.evaluate(() => {
      const el = document.querySelector('.tabs-bar .tab.active');
      if (!el || !el.offsetParent) return null;
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      let bg = [255, 255, 255];
      for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] >= 1)) { bg = c; break; } }
      const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg);
      return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2);
    });
    check(ratio != null && ratio >= 4.5, `light ${page} active week tab: ${ratio}:1 (needs 4.5)`);
    await ctx.close();
  }
  // The exercise-progress sheet is a hardcoded dark card in both themes; its
  // empty-state line read 4.0:1. Opened from the card's ⋯ for a lift with no
  // history, which check-contrast.js (sheets closed) never sees.
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(t => { try { localStorage.setItem('mc_theme_mode', t); } catch (e) {} }, theme);
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(baseUrl + '/kitchen-sink.html?day=1', { waitUntil: 'load' }); await p.waitForTimeout(1000);
    const m = p.locator('.mc-meatball:visible').first();
    await m.scrollIntoViewIfNeeded(); await m.tap(); await p.waitForTimeout(500);
    await p.locator('[data-act="trends"]:visible').first().tap(); await p.waitForTimeout(800);
    const ratio = await p.evaluate(() => {
      const el = document.querySelector('.mct-overlay.open .mct-empty');
      if (!el || !el.offsetParent) return null;
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      let bg = [255, 255, 255];
      for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] >= 1)) { bg = c; break; } }
      const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg);
      return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2);
    });
    check(ratio != null && ratio >= 4.5, `${theme} exercise-progress sheet empty text: ${ratio}:1 (needs 4.5)`);
    await ctx.close();
  }

  // Live QA 2026-W49: program-guide.html keeps a dark top bar, hero and
  // program cards in light theme, but its text took light theme's dark ink:
  // the bar's "Program Guide" read 1.14:1 in Sand, and Day High contrast
  // (mc_look_v1, #470) took the card descriptions to 1.27:1. check-contrast.js
  // seeds only mc_theme_mode, so no gate ever rendered a High contrast look.
  for (const look of [null, { mode: 'day', day: 'hc', night: 'onyx' }]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(l => { try { localStorage.setItem('mc_theme_mode', 'light'); if (l) localStorage.setItem('mc_look_v1', JSON.stringify(l)); } catch (e) {} }, look);
    const p = await ctx.newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(baseUrl + '/program-guide.html', { waitUntil: 'load' }); await p.waitForTimeout(800);
    const rows = await p.evaluate(() => {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      // The hero is a gradient: measure against every stop and keep the worst.
      const bgs = el => {
        for (let e = el; e; e = e.parentElement) {
          const cs = getComputedStyle(e), c = rgb(cs.backgroundColor);
          if (c.length >= 3 && (c[3] === undefined || c[3] >= 1)) return [c];
          const stops = (cs.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(rgb);
          if (stops.length) return stops;
        }
        return [[255, 255, 255]];
      };
      return [['.topbar-title', 4.5], ['.topbar-sub', 4.5], ['.hero-title', 3], ['.hero-sub', 3],
        ['.prog-card .prog-name', 4.5], ['.prog-card .prog-meta', 4.5], ['.prog-card .prog-arrow', 3]].map(([sel, need]) => {
        const el = document.querySelector(sel);
        if (!el || !el.offsetParent) return { sel, ratio: null, need };
        const a = lum(rgb(getComputedStyle(el).color));
        const ratio = Math.min(...bgs(el).map(c => { const b = lum(c); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }));
        return { sel, ratio: +ratio.toFixed(2), need };
      });
    });
    const name = look ? 'Day High contrast' : 'Sand';
    for (const r of rows) check(r.ratio != null && r.ratio >= r.need, `${name} program-guide.html ${r.sel}: ${r.ratio}:1 (needs ${r.need})`);
    await ctx.close();
  }

  // Live QA 2026-W48: the global search's input is flex:1 with no
  // min-width:0, so it kept its intrinsic width and pushed ✕ Close past the
  // right edge at 320 (309-345px of a 320px screen). On an installed iPhone
  // there is no Back, so that sliver was the only way out of the overlay.
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const { ctx, p } = await open('dashboard.html', vp);
    await p.evaluate(() => window.MC_GLOBAL_SEARCH && MC_GLOBAL_SEARCH.open()); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const ov = document.querySelector('.mcgs-overlay.open'), c = document.getElementById('mcgsClose');
      if (!ov || !c) return null;
      const b = c.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { inside: b.left >= 0 && b.right <= innerWidth, hit: !!hit && (hit === c || c.contains(hit)),
        w: Math.round(b.width), h: Math.round(b.height), overflow: ov.scrollWidth - innerWidth };
    });
    let closed = false;
    if (r && r.hit) { await p.locator('#mcgsClose').tap(); await p.waitForTimeout(400); closed = !(await p.locator('.mcgs-overlay.open').count()); }
    check(!!r && r.inside && r.hit && r.w >= 48 && r.h >= 48 && r.overflow <= 0 && closed,
      `global search @${vp.width}x${vp.height}: ✕ Close is on screen, 48px, and closes it — ${JSON.stringify(r)} closed=${closed}`);
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${passed + failed} checks: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
