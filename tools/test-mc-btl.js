#!/usr/bin/env node
'use strict';
/* test-mc-btl.js: one lift through all eight weeks of Built to Last, on the real pages:
   the test, the suggested weight each week, the swap, and the result in week 8.
     node tools/test-mc-btl.js <baseUrl>                                          */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) { console.error('usage: node tools/test-mc-btl.js <baseUrl>'); process.exit(2); }
let pass = 0, fail = 0;
const ok = (name, good, got) => { if (good) pass++; else { fail++; console.error('  ✗ ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got))); } };
const day = (w) => new Date(Date.UTC(2026, 10, 2 + 7 * (w - 1), 23)).toISOString();

(async () => {
  const browser = await chromium.launch();
  const d = await new FakeCloud().device(browser, { base, at: day(1), seed: { mc_program_level_v1: '{"btl":"expert"}', mc_prefs_v1: '{"autoRest":false,"autoMoveLog":false}' } });
  const p = d.page;
  const go = async (w) => { await d.at(day(w)); await d.open('btl-block.html?week=' + w + '&day=1', 300); await p.waitForSelector('[data-btl-coach] .mcl-strip', { state: 'attached' }); await p.waitForTimeout(900); };
  // A card builds its rows when it is opened, as it does for a thumb.
  const card = async (kind) => {
    await p.evaluate((k) => { const c = document.querySelector('[data-btl-coach="' + k + '"]'); if (!c.querySelector('.mcl-wrap.open')) c.querySelector('.mcl-strip').click(); }, kind);
    await p.waitForTimeout(350);
    return p.evaluate((k) => { const c = document.querySelector('[data-btl-coach="' + k + '"]'), v = (s) => [...c.querySelectorAll('.mcl-row ' + s)].map((x) => x.value); return { w: v('.mcl-w'), r: v('.mcl-r'), done: c.querySelectorAll('.mcl-ck.done').length, says: c.querySelector('.btl-coach').textContent }; }, kind);
  };
  const tick = async (kind, w, r) => {
    await card(kind);
    await p.evaluate(([k, w, r]) => {
      const c = document.querySelector('[data-btl-coach="' + k + '"]'), put = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      [...c.querySelectorAll('.mcl-row')].forEach((row) => { if (w) put(row.querySelector('.mcl-w'), w); if (r) put(row.querySelector('.mcl-r'), r); row.querySelector('.mcl-ck').click(); });
    }, [kind, w, r]);
    await p.waitForTimeout(400);
  };
  const every = (c, w) => c.w.length > 0 && c.w.every((x) => x === String(w));

  await go(1);
  let c = await card('test');
  ok('the test card has one set, no reps filled in', c.w.length === 1 && c.r[0] === '', c);
  await tick('test', '185', '');
  c = await card('test');
  ok('a test with no reps is not logged, and says why', c.done === 0 && /Type the reps/.test(c.says), c);
  await tick('test', '185', '7');
  c = await card('heavy');
  ok('week 1 heavy fills in at 90% after the test', every(c, 165), c);
  await tick('heavy');
  ok('the suggested sets tick as they stand', (await card('heavy')).done === 4);
  await p.evaluate(() => _FW.confirm()); await p.waitForTimeout(700);
  for (const [w, want] of [[2, 170], [3, 175], [4, 185], [5, 190], [6, 195], [7, 185]]) {
    await go(w); c = await card('heavy');
    ok('week ' + w + ' suggests ' + want, every(c, want), c);
    if (w === 7) { ok('week 7 is four sets, not six', c.w.length === 4, c.w.length); }
    if (w === 5) {   // A weight typed in stays.
      await p.evaluate(() => { const x = document.querySelector('[data-btl-coach="heavy"] .mcl-w'); x.value = '150'; x.dispatchEvent(new Event('input', { bubbles: true })); MC_BTL_COACH.paint(); });
      ok('a typed weight is never replaced', (await card('heavy')).w[0] === '150'); await p.evaluate(() => { const x = document.querySelector('[data-btl-coach="heavy"] .mcl-w'); x.value = '190'; x.dispatchEvent(new Event('input', { bubbles: true })); });
    }
    await tick('heavy'); await p.evaluate(() => _FW.confirm()); await p.waitForTimeout(700);
  }
  await go(8);
  c = await card('test');
  ok('week 8 is week 1\'s weight, reps left blank', c.w[0] === '185' && c.r[0] === '' && /185 lb × 7/.test(c.says), c);
  await tick('test', '', '10');
  c = await card('test');
  ok('and the card says what changed', /7 in week 1, 10 now\. 3 more reps/.test(c.says), c.says);
  await d.open('cat-btl.html', 1200);
  const row = await p.evaluate(() => [...document.querySelectorAll('.btl-res tbody tr')].map((t) => t.innerText.replace(/\s+/g, ' ')));
  ok('the program page has all four lifts, week 1 beside week 8', row.length === 4 && /185 lb × 7 185 lb × 10/.test(row[0]) && /Not yet/.test(row[1]), row);
  // Another lift in its place: the bench numbers must not follow it.
  await go(2);
  await p.evaluate(() => { document.querySelector('[data-btl-coach="heavy"]').setAttribute('data-mc-swap-name', 'DB Bench Press'); MC_BTL_COACH.paint(); });
  ok('a swapped lift gets no bench advice', await p.evaluate(() => { const x = document.querySelector('[data-btl-coach="heavy"]'); return !x.hasAttribute('data-mc-coach') && x.querySelector('.btl-coach').hidden; }));
  for (const [n, sel] of [[3, '.btl-cond'], [6, '.btl-row'], [7, '.btl-row']]) {
    await d.open('btl-block.html?day=' + n, 700);
    ok('day ' + n + ' opens with nothing to log', await p.evaluate((s) => !!document.querySelector(s) && !document.querySelector('.mcl-strip, .rest-timer'), sel));
  }
  ok('no page errors', !d.errors.length, d.errors);
  await browser.close();
  console.log(fail ? 'test-mc-btl: ' + fail + ' FAILED of ' + (pass + fail) : 'test-mc-btl: all ' + pass + ' checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
