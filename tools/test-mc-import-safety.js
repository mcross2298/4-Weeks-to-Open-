#!/usr/bin/env node
'use strict';
/* test-mc-import-safety.js: a shared program or workout is somebody else's text. Its names,
   icon, muscles and reps must show as words on every screen and never become part of a page.

   Imports one program and one workout through the real import page, with a harmless made-up tag
   in every text field. Trains both, one finished and one left open, then opens every page in the
   repo, and the pickers and sheets that list them, and fails if the tag became an element or
   broke out of a tap handler.

     node tools/test-mc-import-safety.js <baseUrl>                                            */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) { console.error('usage: node tools/test-mc-import-safety.js <baseUrl>'); process.exit(2); }
const ROOT = path.join(__dirname, '..');
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html') && !f.endsWith('.dc.html')).sort();
const BAD = `'"><x-z></x-z>`, SHORT = '<x-z>', ICON = '<x>';
const ex = (n) => ({ name: 'Row ' + n + BAD, muscle: BAD, sets: 2, reps: SHORT, rest: 60,
  tempo: BAD, drops: [BAD, SHORT], superset: n % 2 === 0, cluster: BAD, clusterRest: BAD });   // every field a link can carry (F-024)
const PROGRAM = { t: 'program', v: 1, d: { name: 'Prog' + BAD, icon: ICON, color: BAD, weeks: 2, days: [1, 2].map((n) => ({ name: 'Day' + n + BAD, exercises: [ex(1), ex(2)] })) } };
const WORKOUT = { t: 'workout', v: 1, d: { name: 'Work' + BAD, exercises: [ex(3), ex(4)] } };

const bad = new Set(), shown = new Set(); let looked = 0;
// Runs in the page before its scripts, so a tag that is drawn and then replaced still counts.
const WATCH = () => {
  sessionStorage.setItem('mc_launched', '1');
  window.__hits = [];
  const look = () => {
    document.querySelectorAll('x-z,x').forEach((e) => {
      if (e.__seen) return; e.__seen = 1;
      const up = e.parentElement && e.parentElement.closest('[id],[class]');
      window.__hits.push('a name became part of the page in ' + (up ? up.tagName.toLowerCase() + (up.id ? '#' + up.id : '.' + String(up.className).split(' ')[0]) : 'body'));
    });
    document.querySelectorAll('[onclick*="x-z"],[onchange*="x-z"],[onkeydown*="x-z"]').forEach((e) => {
      const code = e.getAttribute('onclick') || e.getAttribute('onchange') || e.getAttribute('onkeydown');
      if (!e.__seen && /(^|[^\\])'"><x-z/.test(code)) { e.__seen = 1; window.__hits.push('a name breaks out of a tap handler on .' + e.className); }
    });
  };
  new MutationObserver(look).observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', look);
};
async function check(p, what) {
  const r = await p.evaluate(() => ({ hits: window.__hits.splice(0), shown: document.documentElement.textContent.includes('<x-z>') }));
  looked++;
  if (r.shown) shown.add(what);
  r.hits.forEach((h) => bad.add(what + ': ' + h));
}

(async () => {
  const b = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route((u) => u.origin !== new URL(base).origin, (r) => r.abort());
  await ctx.addInitScript(WATCH);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const go = async (u, ms) => { await p.goto('about:blank'); await p.goto(base + '/' + u, { waitUntil: 'load' }); await p.waitForTimeout(ms || 500); };
  const step = async (what, fn) => { try { await fn(); } catch (e) { bad.add('COULD NOT RUN ' + what + ': ' + e.message.split('\n')[0]); } await check(p, what); };
  const load = async (pkg) => {
    await go('import.html#' + Buffer.from(JSON.stringify(pkg)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    await check(p, 'import, ' + pkg.t);
    await p.click('#impGo'); await p.waitForTimeout(600); await check(p, 'after importing a ' + pkg.t);
  };
  const tick = async (n) => { for (let i = 0; i < n; i++) { await p.evaluate((k) => { const c = document.querySelectorAll('.mcl-ck')[k]; if (c && c.getAttribute('aria-checked') !== 'true') c.click(); }, i); await p.waitForTimeout(80); } };

  await load(PROGRAM);
  await load(WORKOUT);
  const id = await p.evaluate(() => ({ prog: JSON.parse(localStorage.getItem('mc_custom_programs_v1'))[0].id, work: JSON.parse(localStorage.getItem('mc_custom_workouts_v1'))[0].id }));
  const DAY = 'run-program.html?prog=' + id.prog + '&d=1&w=1', CW = 'run-workout.html?id=' + id.work;

  await step('Home, choosing the program', async () => {
    await go('dashboard.html');
    await p.evaluate(() => openProgSelect()); await p.waitForTimeout(200);
    await p.evaluate((i) => document.getElementById('psc-cprog-' + i).click(), id.prog);
    await p.evaluate(() => confirmProg());
    await p.waitForTimeout(400);
    if (!(await p.evaluate(() => activeProg && /^cprog-/.test(activeProg.id)))) throw new Error('the program did not become the active one');
  });
  await step('the workout, started', async () => { await go(CW, 900); await tick(2); await p.waitForTimeout(500); });
  await step('History, an unfinished workout', async () => {
    await go('workout-logs.html');
    if (!(await p.evaluate(() => { if (!DAILY.length) return false; DAILY.forEach((_, i) => openDetail('daily', i)); return true; }))) throw new Error('no unfinished workout is listed');
  });
  await step('the workout, finished', async () => {
    await go(CW, 900); await tick(4);
    await p.evaluate(() => _FW.open()); await p.waitForTimeout(500);
    await check(p, 'Finish sheet');
    await p.evaluate(() => _FW.confirm()); await p.waitForTimeout(900);
    if (!(await p.evaluate(() => (JSON.parse(localStorage.getItem('mc_workout_log_v1') || '[]')).length))) throw new Error('nothing was saved to History');
  });
  await step('a program day, left open', async () => { await go(DAY, 900); await tick(1); await p.waitForTimeout(500); });

  // Every page, at rest, with all of that saved on the phone.
  const jobs = PAGES.concat(['dashboard', 'programs', 'conditioning', 'nutrition', 'library'].map((t) => 'dashboard.html?tab=' + t),
    'cat-custom.html?prog=' + id.prog, DAY, CW, 'build-program.html?edit=' + id.prog, 'build-workout.html?edit=' + id.work, 'lift.html?name=' + encodeURIComponent(ex(3).name));
  const seen = await p.evaluate(() => (JSON.parse(localStorage.getItem('mc_workout_log_v1')) || [{}])[0].id);
  jobs.push('workout-detail.html?id=' + encodeURIComponent(seen));
  let at = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    const q = await ctx.newPage();
    while (at < jobs.length) { const u = jobs[at++]; try { await q.goto(base + '/' + u, { waitUntil: 'load' }); await q.waitForTimeout(350); await check(q, u.replace(id.prog, 'ID').replace(id.work, 'ID')); } catch (e) { bad.add('COULD NOT OPEN ' + u + ': ' + e.message.split('\n')[0]); } }
    await q.close();
  }));

  await step('Home, the program list', async () => { await go('dashboard.html'); await p.evaluate(() => openProgSelect()); await p.waitForTimeout(300); });
  // Every button on the screens that list a program or workout, one after another.
  const PRESS = ['workout-logs.html', 'cat-custom.html?prog=' + id.prog, 'build-program.html?edit=' + id.prog, 'build-workout.html?edit=' + id.work, 'collections.html', 'stats.html', CW, DAY];
  const saved = await p.evaluate(() => Object.assign({}, localStorage));
  at = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    // Its own copy of the phone, so a Delete pressed on one page cannot empty another.
    while (at < PRESS.length) {
      const u = PRESS[at++], name = u.split('?')[0], c2 = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await c2.route((x) => x.origin !== new URL(base).origin, (r) => r.abort());
      await c2.addInitScript(WATCH); await c2.addInitScript((s) => { if (!localStorage.length) Object.keys(s).forEach((k) => localStorage.setItem(k, s[k])); }, saved);
      const q = await c2.newPage(); let pressed = 0;
      try {
        await q.goto(base + '/' + u); await q.waitForTimeout(700);
        const n = Math.min(60, await q.evaluate(() => document.querySelectorAll('button,[role=button]').length));
        for (let i = 0; i < n; i++) {
          pressed += await q.evaluate((k) => { const e = document.querySelectorAll('button,[role=button]')[k]; if (!e || !e.offsetParent) return 0; e.click(); return 1; }, i).catch(() => 0);
          await q.waitForTimeout(50);
          if (!q.url().includes(name)) { await q.goto(base + '/' + u); await q.waitForTimeout(400); }
          await check(q, 'buttons on ' + name).catch(() => {});
        }
        if (!pressed) bad.add('no button could be pressed on ' + name);
      } catch (e) { bad.add('COULD NOT RUN buttons on ' + name + ': ' + e.message.split('\n')[0]); }
      await c2.close();
    }
  }));
  await b.close();

  // A page that never shows the names proves nothing, so the ones that must show them are named.
  ['dashboard.html', 'workout-logs.html', 'Home, the program list', 'History, an unfinished workout', 'Finish sheet'].forEach((s) => { if (!shown.has(s)) bad.add('the imported names were not on screen, so nothing was tested: ' + s); });
  if (jobs.length < 150) bad.add('only ' + jobs.length + ' addresses were opened');
  bad.forEach((x) => console.log('  FAIL ' + x));
  console.log((bad.size ? 'FAIL' : 'PASS') + ' import safety: ' + jobs.length + ' addresses, ' + looked + ' looks, the names showed on ' + shown.size + ' screens');
  process.exit(bad.size ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
