#!/usr/bin/env node
'use strict';
/* test-mc-cond-update-hold.js — an app update must not wipe a running
   conditioning workout (#554).

   The 11 conditioning pages run their own clocks, which mc-sw-update.js could
   not see, so a deploy reloaded them mid-workout. A page now answers
   window.MC_SESSION_LIVE(). This starts each workout by tapping its own
   buttons, serves a new sw.js (a real deploy as the browser sees one) and
   checks the page was not reloaded, its clock still moves and the "Update
   available" banner is up.

   Then it taps that banner. A page that loses something on a reload must ask
   first, and say what: "Keep going" leaves the clock running, "Reload"
   reloads. A page that restores its whole session reloads without asking.

   The controls keep it honest: an IDLE page must reload for the same deploy,
   and so must a page whose workout was reset, or one that only has progress
   saved from another day. Without them a broken harness would read as a pass.

   Serves the working tree itself, because it has to change sw.js mid-run.
   Usage: NODE_PATH=<dir with playwright> node tools/test-mc-cond-update-hold.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const WAIT = 20000;

const on = (s) => `[onclick*="${s}"]`;
const PAGES = [
  { page: 'boxing-routine.html', tap: [on('ivStartOrPause')], clock: '#rndisp-jr' },
  { page: 'battle-ropes.html', tap: [on('CFG.pick('), '#cfgStart', on('ROPE.startOrPause')], clock: '#ropeDisp' },
  { page: '45-minute-burner.html', tap: [on("pickRope('10-5')"), on("pickCore('burpee')"), '#cfgStart', on('BURNER.timerToggle')], clock: '#cd-disp-treadmill' },
  { page: 'turn-and-burn.html', tap: [on('BURPEE.startOrPause')], clock: '#bpDisp' },
  { page: 'popeye.html', tap: [on('RICE.startOrPause')], clock: '#riceDisp' },
  { page: 'full-body-pyramid.html', tap: [on('PY.completeStep(0)'), on('PY.timerToggle(1)')], clock: '#cd-disp-1' },
  { page: 'the-500.html', tap: ['.step-head', on('ROPE.toggle(0)')], clock: '#ropeDisp-0', keeps: 'steps' },
  { page: 'hell-week.html', tap: [on('HELL.startRound')], clock: '#hellTime', keeps: 'steps' },
  { page: 'driveway-demolition.html', tap: [on('CORE.startCircuit')], clock: '#coreTime', keeps: 'steps' },
  { page: 'conditioning-timer.html?id=hell-week', tap: ['#ivStart'], clock: '#ivTime', keeps: 'all' },
  { page: 'boxing-camp.html', tap: ['[data-act="go"]'], clock: '[id^="rndisp-"]', keeps: 'all' },
  { page: 'boxing-routine.html', idle: 'nothing started' },
  { page: 'boxing-routine.html', tap: [on('ivStartOrPause')], reset: 'resetAllNow()', idle: 'started, then reset' },
  { page: 'the-500.html', idle: 'only progress saved another day',
    seed: { the500_state_v2: { rope: [{ min: 5, logged: true, done: true }, { min: 5, logged: true, done: false }, { min: 5, logged: true, done: false }], lunge: [{ reps: 100, done: false }, { reps: 100, done: false }, { reps: 100, done: false }], pushup: { started: false, set: 1, failedAt: null, finisher: false }, restCount: 0 } } }
];

let failures = 0, checks = 0;
function report(ok, name, why) {
  checks++;
  if (!ok) failures++;
  console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ' — ' + why));
}

function serve() {
  const state = { deploy: 0 };
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'dashboard.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    let body = fs.readFileSync(file);
    if (rel === 'sw.js') body = body + '\n// deploy ' + state.deploy + '\n';
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ state, server, url: 'http://127.0.0.1:' + server.address().port + '/' })));
}

async function run(browser, c) {
  const name = c.page + (c.idle ? ' (' + c.idle + ')' : '');
  const s = await serve();      // its own origin, so one page's deploy is only its own
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    if (c.seed) await ctx.addInitScript((o) => { for (const k in o) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(o[k])); }, c.seed);
    const page = await ctx.newPage();
    await page.goto(s.url + c.page, { waitUntil: 'load' });
    // Controlled by the first worker, then loaded again under it, as a returning athlete is.
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: WAIT });
    await page.reload({ waitUntil: 'load' });
    for (const sel of c.tap || []) await page.locator(sel).first().click({ timeout: 5000 });
    if (c.idle && c.reset) await page.evaluate(c.reset);
    await page.evaluate(() => { document.documentElement.dataset.same = '1'; });

    s.state.deploy++;
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    if (c.idle) {
      const ok = await page.waitForFunction(() => !document.documentElement.dataset.same, null, { timeout: WAIT }).then(() => true, () => false);
      return report(ok, name + ' updates itself', 'the page never reloaded for the new version');
    }
    await page.waitForFunction(() => { const b = document.getElementById('swUpdate'); return !document.documentElement.dataset.same || (b && b.classList.contains('show')); }, null, { timeout: WAIT });
    const before = await page.locator(c.clock).first().textContent().catch(() => null);
    await page.waitForTimeout(2300);
    await page.evaluate(() => dispatchEvent(new Event('focus')));   // the drain must hold too
    await page.waitForTimeout(500);
    const same = await page.evaluate(() => document.documentElement.dataset.same === '1');
    const after = await page.locator(c.clock).first().textContent().catch(() => null);
    report(same && !!before && before !== after, name + ' keeps its workout',
      same ? 'the clock stood still at ' + after : 'the page reloaded and the workout was lost');
    if (!same) return;

    const reloaded = () => page.waitForFunction(() => !document.documentElement.dataset.same, null, { timeout: 5000 }).then(() => true, () => false);
    const dialog = page.locator('.mcsh-overlay');
    await page.locator('#swUpdate').click({ timeout: 5000 });
    if (c.keeps === 'all') return report(await reloaded() && await dialog.count() === 0, name + ' reloads on a banner tap, session restored', 'it asked, or never reloaded');
    await dialog.waitFor({ timeout: 5000 });
    const said = await dialog.locator('.mcsh-msg').textContent();
    report(/steps are kept/.test(said) === (c.keeps === 'steps'), name + ' says what a reload costs', said);
    await dialog.locator('[data-mc-sheet-cancel]').click();
    const t1 = await page.locator(c.clock).first().textContent();
    await page.waitForTimeout(1300);
    const t2 = await page.locator(c.clock).first().textContent().catch(() => null);
    report(await dialog.count() === 0 && t1 !== t2, name + ' keeps going on Keep going', 'the clock stopped at ' + t2);
    await page.locator('#swUpdate').click({ timeout: 5000 });
    await dialog.locator('[data-mcsh-ok]').click();
    report(await reloaded(), name + ' reloads on Reload', 'nothing happened');
  } catch (e) {
    report(false, name, String(e.message).split('\n')[0]);
  } finally {
    // A worker still filling its cache can stall close(); the result is already in.
    await Promise.race([ctx.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    s.server.closeAllConnections();
    s.server.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.MC_CHROMIUM || undefined });
  const queue = PAGES.slice();
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(browser, queue.shift()); }));
  await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  console.log(failures ? `test-mc-cond-update-hold: ${failures} FAILED of ${checks}` : `test-mc-cond-update-hold: ${checks} passed`);
  process.exit(failures ? 1 : 0);
})();
