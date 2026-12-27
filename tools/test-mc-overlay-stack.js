#!/usr/bin/env node
/* test-mc-overlay-stack.js — the three overlay collisions from the owner's
   2026-10-27 phone screenshots, driven on iron-engine.html (the page in them).

   Every other gate measures one surface at a time. These defects only exist
   when two surfaces are on screen together, which is why none of them saw it:

   1. TAP COLLISION. A tap on a collapsed superset row's body (since R3, how
      an athlete opens it) was mc-group-split.js's "tap to check off" gesture
      AND mc-superset-hop.js's fallback hop trigger: the row was marked done
      and a round rest started with no set logged. The Finish sheet then read
      "0 sets" under a "Round rest · next round" bar.
   2. Z-ORDER: the superset hop buffer was a bare z-index 1000 and covered
      the Finish sheet's Exit / Log buttons.
   3. Z-ORDER: --z-modal (110) sat under the bottom nav (140), so the nav
      covered the Session Complete card's Done button.
   4. Z-ORDER: the conditioning bar (mc-cond.js) under a two-row Finish bar
      on The 500, Driveway Demolition and Hell Week (fleet audit B-TAP-002).
   5. CONTRACT: three hand-rolled sheets outside mc-sheet.js (B-TAP-007).

   Each check is a hit test at the control's centre (elementFromPoint), not a
   computed-style read: a control is reachable when the topmost element at
   the point the athlete taps is that control.

   Usage: node tools/test-mc-overlay-stack.js http://localhost:8080
*/
'use strict';
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require(path.join('/tmp/pw-ci/node_modules', 'playwright'))); }

const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let fails = 0, passes = 0;
function check(ok, msg) { if (ok) { passes++; console.log('  ok   ' + msg); } else { fails++; console.log('  FAIL ' + msg); } }

// Is the topmost element at the centre of `sel` that element (or inside it)?
async function reachable(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'missing' };
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (y < 0 || y > innerHeight) return { ok: false, why: 'off screen at y=' + Math.round(y) };
    const top = document.elementFromPoint(x, y);
    const ok = !!top && (top === el || el.contains(top));
    return { ok, why: ok ? '' : 'covered by ' + (top ? (top.className || top.tagName) : 'nothing') };
  }, sel);
}

(async () => {
  const launch = process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {};
  const browser = await chromium.launch(launch);
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    console.log(`\niron-engine.html @ ${vp.width}x${vp.height}`);
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(BASE + '/iron-engine.html?day=1');
    await page.waitForSelector('.ss-ex[data-type="ssex"] .mcl-wrap', { state: 'attached', timeout: 15000 });
    await page.waitForTimeout(600);

    // ── 1. a body tap on a collapsed superset row ──
    const row = page.locator('.ss-ex[data-type="ssex"].mcl-collapsed').first();
    const hasCollapsed = await row.count();
    check(hasCollapsed > 0, 'a superset row rests collapsed (the R3 shape the tap lands on)');
    if (hasCollapsed) {
      await row.scrollIntoViewIfNeeded();
      const bb = await row.boundingBox();
      // the far right of the row's top band: the row itself, not its strip button
      await page.mouse.click(bb.x + bb.width - 24, bb.y + 6);
      await page.waitForTimeout(500);
      const st = await page.evaluate(() => ({
        hop: !!document.querySelector('.sshop-buffer.show'),
        ticks: document.querySelectorAll('.mcl-ck.done').length,
        checked: document.querySelectorAll('.ss-ex.checked').length,
      }));
      check(!st.hop, 'a body tap starts no hop / round rest (got ' + (st.hop ? 'a hop' : 'none') + ')');
      check(st.checked === 0, 'a body tap marks no lift done with nothing logged (' + st.checked + ' marked)');
      check(st.ticks === 0, 'and logs no set (' + st.ticks + ')');
    }

    // ── 2. the hop buffer vs the Finish sheet ──
    // A real tick on a superset member is what starts a real hop.
    const ticked = await page.evaluate(() => {
      const m = document.querySelector('.ss-ex[data-type="ssex"]');
      const strip = m && m.querySelector('.mcl-strip');
      if (m && m.classList.contains('mcl-collapsed') && strip) strip.click();
      return !!m;
    });
    await page.waitForTimeout(300);
    const ck = page.locator('.ss-ex[data-type="ssex"] .mcl-ck:not(.done)').first();
    if (ticked && await ck.count()) { await ck.scrollIntoViewIfNeeded(); await ck.click(); }
    await page.waitForTimeout(700);
    const hopShown = await page.evaluate(() => !!document.querySelector('.sshop-buffer.show'));
    check(hopShown, 'ticking a superset set shows the hop buffer (precondition)');
    // The bar only exists mid-superset, so no gate that measures a page at rest sees it.
    const bar = await page.evaluate(() => { const k = document.querySelector('.sshop-skip'), l = document.querySelector('.sshop-lead');
      // Focus mode hides the bar; measure it as the plain page shows it.
      const f = document.body.classList.contains('mcf-on'); document.body.classList.remove('mcf-on');
      const m = k && l && [Math.round(k.getBoundingClientRect().height), parseFloat(getComputedStyle(l).fontSize)];
      if (f) document.body.classList.add('mcf-on'); return m; });
    check(bar && bar[0] >= 48 && bar[1] >= 13, `the hop buffer's Skip is 48px and its label 13px (${bar})`);
    await page.evaluate(() => window._FW && window._FW.open());
    await page.waitForSelector('#fwRecap.open, #fwModal.open', { timeout: 5000 });
    await page.waitForTimeout(500);
    for (const sel of ['#fwRecapSave', '#fwRecapCancel']) {
      const r = await reachable(page, sel);
      check(r.ok, `Finish sheet ${sel} is tappable with the hop buffer up${r.why ? ' — ' + r.why : ''}`);
    }

    // ── 3. the bottom nav vs Session Complete ──
    await page.click('#fwRecapSave');
    await page.waitForSelector('#fwDone.open', { timeout: 5000 });
    await page.waitForTimeout(500);
    const navShown = await page.evaluate(() => {
      const n = document.querySelector('nav.mc-nav');
      return !!n && getComputedStyle(n).display !== 'none';
    });
    // Force the nav on if this run hid it: the screenshot's state (a session
    // with no ticked set never hides it) must be covered either way.
    if (!navShown) await page.evaluate(() => document.body.classList.remove('mc-in-session'));
    const r = await reachable(page, '#fwDone .fw-confirm');
    check(r.ok, `Session Complete Done is tappable over the bottom nav${r.why ? ' — ' + r.why : ''}`);

    check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await page.close();
  }
  // ── 4. the conditioning bar vs a tall Finish bar (fleet audit B-TAP-002/503) ──
  // mc-cond.js lifted its bar a fixed 74px; a Finish bar with a progress line
  // is taller, and covered Log result on these three pages.
  for (const pg of ['the-500.html', 'driveway-demolition.html', 'hell-week.html']) {
    console.log(`\n${pg} @ 390x844`);
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(BASE + '/' + pg);
    await page.waitForSelector('.mcc-bar .mcc-log', { timeout: 15000 });
    await page.waitForTimeout(1500);
    for (const sel of ['.mcc-bar .mcc-log']) {
      const r = await reachable(page, sel);
      check(r.ok, `${sel} is tappable above the Finish bar${r.why ? ' — ' + r.why : ''}`);
    }
    await page.close();
  }

  // ── 5. hand-rolled sheets are under the mc-sheet contract (fleet audit B-TAP-007) ──
  // Back used to leave the page (dropping an unsaved build) and Escape did nothing.
  for (const [pg, id] of [['build-program.html', 'pkOverlay'], ['build-workout.html', 'trayOverlay'], ['dashboard.html', 'psOverlay']]) {
    for (const how of ['Back', 'Escape']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
      await page.goto(BASE + '/program-guide.html');
      await page.goto(BASE + '/' + pg);
      await page.waitForTimeout(1200);
      await page.evaluate((i) => document.getElementById(i).classList.add('open'), id);
      await page.waitForTimeout(300);
      await page.evaluate(() => window.MC_SHEET && MC_SHEET.check());
      if (how === 'Back') await page.goBack().catch(() => {}); else await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
      const st = await page.evaluate((i) => ({ page: location.pathname.split('/').pop(), open: !!document.getElementById(i) && document.getElementById(i).classList.contains('open') }), id).catch(() => ({ page: '?' }));
      check(st.page === pg && st.open === false, `${pg} #${id}: ${how} closes the sheet and stays on the page — ${JSON.stringify(st)}`);
      await page.close();
    }
  }

  // ── 6. Escape and Back on "Finish and log workout?" keep the session (fleet audit B-TAP-005) ──
  // mc-sheet.js closes a sheet by clicking its backdrop, then its cancel
  // control; the recap had no backdrop close, so its cancel control,
  // "Exit & discard", was what Escape and Back pressed.
  for (const how of ['Escape', 'Back']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(BASE + '/program-guide.html');
    await page.goto(BASE + '/mm-p1.html?day=1');
    await page.waitForSelector('.ex-card .mcl-row', { timeout: 15000 });
    await page.waitForTimeout(800);
    const row = page.locator('.ex-card').first().locator('.mcl-row').first();
    await row.scrollIntoViewIfNeeded();
    const inp = row.locator('input');
    await inp.nth(0).fill('135'); await inp.nth(1).fill('5');
    await row.locator('.mcl-ck').click();
    await page.waitForTimeout(500);
    await page.evaluate(() => window._FW && window._FW.open());
    await page.waitForSelector('#fwRecap.open', { timeout: 5000 });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.MC_SHEET && MC_SHEET.check());
    if (how === 'Back') await page.goBack().catch(() => {}); else await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    const st = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('mc_setlog_v1') || '{}');
      const sets = Object.keys(s).reduce((n, k) => n + (s[k] || []).reduce((m, x) => m + (x && x.sets ? Object.keys(x.sets).length : 0), 0), 0);
      const recap = document.getElementById('fwRecap');
      return { page: location.pathname.split('/').pop(), recapOpen: !!recap && recap.classList.contains('open'),
        discardAsked: !!document.querySelector('.mcsh-overlay [role="alertdialog"], .mcsh-overlay[role="alertdialog"]'),
        sets, ticked: document.querySelectorAll('.mcl-ck.done').length };
    }).catch(() => ({ page: '?' }));
    check(st.page === 'mm-p1.html' && st.recapOpen === false && !st.discardAsked && st.sets === 1 && st.ticked === 1,
      `mm-p1.html: ${how} on "Finish and log workout?" closes it and keeps the session — ${JSON.stringify(st)}`);
    await page.close();
  }

  // ── 7. the update and offline banners stay off the bars pinned at the top (issue #557) ──
  for (const pg of ['hv-block.html?day=1', 'mm-p1.html?day=1', 'pmc-workout.html#split1_back-w1']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } }).catch(() => {});
    await page.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    await page.goto(BASE + '/' + pg);
    await page.waitForSelector('.mcl-strip', { state: 'attached', timeout: 15000 });
    await page.waitForTimeout(800);
    await ctx.setOffline(true);
    await page.waitForSelector('#mcOfflineBar.show', { timeout: 5000 });
    for (const y of [0, 900]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(400);
      const under = await page.evaluate(() => {
        const b = document.getElementById('mcOfflineBar').getBoundingClientRect();
        return [...document.querySelectorAll('.prog-bar-wrap, .topbar, .tabs-bar, .week-tabs, .week-selector, .phase-tabs')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.height > 3 && getComputedStyle(e).visibility !== 'hidden' && r.top < b.bottom && r.bottom > b.top;
        }).map((e) => e.className);
      });
      check(under.length === 0, `${pg} scrolled ${y}: the banner covers no top bar — ${JSON.stringify(under)}`);
    }
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
