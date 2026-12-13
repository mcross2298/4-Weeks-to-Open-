#!/usr/bin/env node
/* ==========================================================================
   test-mc-swap-vs-override.js — today's swap wins over a PM name override
   --------------------------------------------------------------------------
   Usage:  node tools/test-mc-swap-vs-override.js http://localhost:8080

   App audit B1, finding B-04 (2026-12-01). Two modules write the same
   exercise-name element: program-overrides.js paints an owner's PM override
   (page-level name, from program-overrides.json, the program_overrides table
   or the owner's local mc_pm_overrides), and mc-replace.js paints today's
   substitute. program-overrides.js re-asserts its name on every MC_SCAN pass,
   so on a card carrying both, the card read the PM name under a REPLACED
   badge while mc-setlog.js saved its sets under the SUBSTITUTE
   (data-mc-swap-name): the screen and the history disagreed. Reproduced on
   hv-block.html on main.

   Owner decision: today's swap wins on the card. This drives both orders the
   two modules can meet in:
     AT-LOAD  the override is already present when the page loads;
     LATE     the override arrives after load (the published layer is fetched
              from Supabase, so it can land after mc-replace's own pass).
   In both, the card must end showing the substitute, with the badge, and with
   data-mc-swap-name naming the substitute — the name and the history agree.
   A CONTROL with the override and no swap must still show the PM name, so the
   fix cannot pass by simply switching overrides off.
   ========================================================================== */
'use strict';
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const PAGE = 'hv-block.html';
const URL = BASE + '/' + PAGE + '?day=1';
const PM = 'PM Renamed Lift', SUB = 'Substitute Lift';
let failed = 0, passed = 0;
function check(ok, msg) { if (ok) { passed++; console.log('  ok    ' + msg); } else { failed++; console.log('  FAIL  ' + msg); } }

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
async function firstName(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(URL); await p.waitForTimeout(1500);
  const n = await p.evaluate(() => { const c = document.querySelector('.ex-card'); return c && c.querySelector('.ex-name').textContent.trim(); });
  await ctx.close();
  return n;
}
async function cardState(p) {
  return p.evaluate(() => {
    const c = document.querySelector('.ex-card');
    return { shown: c.querySelector('.ex-name').textContent.trim(), badge: !!c.querySelector('.replaced-badge'), swap: c.getAttribute('data-mc-swap-name') };
  });
}

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const orig = await firstName(browser);
  if (!orig) { console.error('TOOL FAULT: no exercise card on ' + URL); process.exit(2); }
  const overrides = JSON.stringify({ pages: { [PAGE]: { [orig]: { name: PM } } } });
  // The trigger keys a swap by the name on screen, which is the PM name.
  const swaps = JSON.stringify({ d: today(), pages: { [PAGE]: { [PM.toLowerCase()]: SUB } } });

  // CONTROL — override, no swap: the PM name shows.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((o) => { try { localStorage.setItem('mc_pm_overrides', o); } catch (e) {} }, overrides);
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(2500);
    const s = await cardState(p);
    check(s.shown === PM && !s.badge && !s.swap, 'CONTROL: an override with no swap shows the PM name — ' + JSON.stringify(s));
    await ctx.close();
  }
  // AT-LOAD — both present before the page loads.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([o, s]) => { try { localStorage.setItem('mc_pm_overrides', o); localStorage.setItem('mc_swaps_today_v1', s); } catch (e) {} }, [overrides, swaps]);
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(2500);
    const s = await cardState(p);
    check(s.shown === SUB && s.badge && s.swap === SUB, 'AT-LOAD: the card shows the substitute its sets are saved under — ' + JSON.stringify(s));
    await ctx.close();
  }
  // LATE — the swap is there at load, the override lands afterwards.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((s) => { try { localStorage.setItem('mc_swaps_today_v1', s); } catch (e) {} }, swaps);
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(1500);
    await p.evaluate((o) => { localStorage.setItem('mc_pm_overrides', o); window.MC_SCAN && window.MC_SCAN.schedule(); }, overrides);
    await p.waitForTimeout(1500);
    const s = await cardState(p);
    check(s.shown === SUB && s.badge && s.swap === SUB, 'LATE: an override arriving after load does not take the card back from the swap — ' + JSON.stringify(s));
    await ctx.close();
  }

  // Fleet audit B-ENG-001: a PM REPLACE (picked from the catalog) is a
  // different lift, so a set ticked on it is filed under the new name; a PM
  // RENAME (typed by hand) keeps the original's history.
  async function tickedKey(entry) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const o = JSON.stringify({ pages: { [PAGE]: { [orig]: entry } } });
    await ctx.addInitScript((v) => { try { localStorage.setItem('mc_pm_overrides', v); } catch (e) {} }, o);
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => {
      const c = document.querySelector('.ex-card');
      const ck = c && c.querySelector('.mcl-ck');
      if (!ck) return { err: 'no set checkbox' };
      ck.click();
      return { lift: c.getAttribute('data-mc-pm-lift') };
    });
    await p.waitForTimeout(800);
    const keys = await p.evaluate(() => { try { return Object.keys(JSON.parse(localStorage.getItem('mc_setlog_v1') || '{}')); } catch (e) { return []; } });
    await ctx.close();
    return Object.assign(r, { keys });
  }
  const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  {
    const r = await tickedKey({ name: PM, replace: true });
    check(!r.err && r.lift === PM && r.keys.some((k) => k.indexOf(slug(PM)) >= 0) && !r.keys.some((k) => k.indexOf(slug(orig)) >= 0),
      'REPLACE: a set on a PM-replaced lift is filed under the new lift — ' + JSON.stringify(r));
  }
  {
    const r = await tickedKey({ name: PM });
    check(!r.err && !r.lift && r.keys.some((k) => k.indexOf(slug(orig)) >= 0) && !r.keys.some((k) => k.indexOf(slug(PM)) >= 0),
      'RENAME: a set on a PM-renamed lift keeps the original\'s history — ' + JSON.stringify(r));
  }

  // Fleet audit B-TRUTH-001: today's swap is listed under Stats > My
  // Substitutions with a Revert (the tour says every active one is).
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('mc_swaps_today_v1', s); } } catch (e) {} }, swaps);
    const p = await ctx.newPage(); await p.goto(BASE + '/stats.html'); await p.waitForTimeout(1500);
    const listed = await p.evaluate(() => (document.getElementById('subsCard') || {}).innerText || '');
    check(listed.indexOf(SUB) >= 0 && /Today on/.test(listed), 'SUBS: today\'s swap is listed in My Substitutions — ' + JSON.stringify(listed));
    await p.evaluate(() => { const b = document.querySelector('#subsCard .subs-revert'); if (b) b.click(); });
    const after = await p.evaluate(() => localStorage.getItem('mc_swaps_today_v1'));
    check(after === null, 'SUBS: Revert clears today\'s swap — ' + after);
    await ctx.close();
  }

  // Fleet audit B-ENG-004: a pick in the Exercise Library is today's swap on
  // the page it came from, like the substitute sheet's; and the legacy
  // all-pages key moves once into mc_replacements_global instead of being
  // copied into every page and coming back after it is removed.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.goto(BASE + '/exercise-library.html?replace=' + encodeURIComponent('Wide Grip Lat Pulldowns') + '&from=mc-s1-back.html');
    await p.waitForSelector('.pickable', { state: 'attached' });
    await p.evaluate(() => document.querySelector('.pickable').click());
    await p.waitForURL(/mc-s1-back/); await p.waitForTimeout(800);
    const st = await p.evaluate(() => ({ today: localStorage.getItem('mc_swaps_today_v1'), kept: localStorage.getItem('mc_replacements|mc-s1-back.html') }));
    check(!!st.today && /mc-s1-back/.test(st.today) && !st.kept, 'LIBRARY: a library pick is today-only — ' + JSON.stringify(st));
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('mc_replacements', JSON.stringify({ 'wide grip lat pulldowns': 'DB 21s' })); });
    await p.goto(BASE + '/mc-s1-back.html'); await p.waitForTimeout(800);
    const moved = await p.evaluate(() => ({ g: localStorage.getItem('mc_replacements_global'), legacy: localStorage.getItem('mc_replacements'), page: localStorage.getItem('mc_replacements|mc-s1-back.html') }));
    check(!!moved.g && !moved.legacy && !moved.page, 'LIBRARY: the legacy key moves once to the global key — ' + JSON.stringify(moved));
    await p.evaluate(() => localStorage.removeItem('mc_replacements_global'));
    await p.goto(BASE + '/mc-s2-back.html'); await p.reload(); await p.waitForTimeout(800);
    const left = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('mc_replacements') === 0));
    check(left.length === 0, 'LIBRARY: a removed legacy swap stays removed — ' + JSON.stringify(left));
    await ctx.close();
  }

  await browser.close();
  console.log('\ntest-mc-swap-vs-override: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('TOOL FAULT:', e); process.exit(2); });
