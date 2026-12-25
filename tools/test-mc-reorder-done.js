#!/usr/bin/env node
'use strict';
/* test-mc-reorder-done.js — reordering a half-finished week never changes what
   a finished day was (value-stream-roadmap.md, row 21). Drives the real sheet
   on a program page: its arrows, a drag and Reset.

   Usage: NODE_PATH=<dir with playwright> node tools/test-mc-reorder-done.js <baseUrl> */
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let pass = 0, fail = 0;
function check(ok, name, why) { ok ? pass++ : fail++; console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ' — ' + why)); }

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route((u) => !BASE.includes(u.host), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  await p.goto(BASE + '/cat-strength.html', { waitUntil: 'load' });
  // Two days finished, with an open day between them.
  await p.evaluate(() => {
    const P = MC_PROGRAM_PROGRESS, def = P.defFromSchedule(MC_PM_DATA.programs.find((x) => x.id === 'ss').schedule);
    P.ensure('ss', def);
    const days = P.week('ss', 1, def).filter((d) => !d.rest);
    P.complete('ss', days[0].day, {}, def);
    P.complete('ss', days[2].day, {}, def);
  });
  await p.reload({ waitUntil: 'load' });
  await p.getByRole('tab', { name: 'Program list' }).click();
  await p.locator('[data-mpt-act="reorder"]').click();
  await p.waitForSelector('.mpm-list');

  const order = () => p.evaluate(() => [...document.querySelectorAll('.mpm-list .mpm-row')].map((r) => r.dataset.id));
  const same = (a, b) => a.join() === b.join();
  const start = await order();
  check(start.length >= 5, 'the sheet lists the week', start.join());
  check(await p.locator('.mpm-row', { hasText: 'Done' }).count() === 2 &&
    await p.locator('.mpm-row', { hasText: 'Done' }).locator('.mpm-move').count() === 0,
    'finished days say Done and have no arrows', 'they can be moved');

  // The first open day moves down: past the finished day, not into it.
  await p.locator('.mpm-row').nth(1).locator('.mpm-move[data-dir="1"]').click();
  let now = await order();
  check(now[0] === start[0] && now[2] === start[2], 'an arrow leaves finished days where they were', now.join());
  check(now[1] === start[3] && now[3] === start[1], 'and swaps the two open days', now.join());

  await p.locator('.mpm-row').nth(4).dragTo(p.locator('.mpm-row').nth(0));
  now = await order();
  check(now[0] === start[0] && now[2] === start[2], 'a drag onto a finished day leaves it alone', now.join());
  check(now[1] === start[4], 'and puts the dragged day in the first open place', now.join());

  await p.locator('[data-mpm-act="reorder-reset"]').click();
  check(same(await order(), start), 'Reset brings the program order back', (await order()).join());
  await browser.close();
  console.log('test-mc-reorder-done: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
