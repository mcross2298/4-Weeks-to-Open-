#!/usr/bin/env node
/* Finishing a conditioning workout saves it, once, everywhere
   (conditioning-revision-roadmap.md, C1-C7).

     node tools/test-mc-conditioning.js http://localhost:8080

   Six of these ten workouts used to save nothing and three reached History
   only, with every other gate green: none of them ever finished one. */
'use strict';
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let fails = 0, passes = 0;
function check(ok, what) { if (ok) passes++; else { fails++; console.log('  FAIL  ' + what); } }

const tap = (label) => `(() => { const b = [...document.querySelectorAll('button')].find(x => ${label}.test(x.textContent) && x.offsetParent && !x.disabled); if (b) b.click(); return !!b; })()`;
// [page, routine id, finish it, what the saved entry must hold]
const WORKOUTS = [
  ['the-500.html', 'the-500', `S.rope.forEach(r => r.done = true); S.lunge.forEach(l => l.done = true); S.pushup = { started: true, set: 19, failedAt: null, finisher: true }; recompute(); ${tap('/Finish Workout/')}; _FW.confirm()`, { lunges: 300, pushups: 200 }],
  ['driveway-demolition.html', 'driveway-demolition', `S.ladder = { started: true, set: 19, failedAt: null, finisher: true }; _FW.confirm()`, { reps: 200 }],
  ['hell-week.html', 'hell-week', `switchTab('advanced'); _FW.confirm(); _FW.confirm()`, { variant: 'Advanced' }],
  ['turn-and-burn.html', 'turn-and-burn', `ROPE.pick && ROPE.pick('A'); BURPEE.startOrPause(); BURPEE.counts[0] = 12; finishSession(); finishSession()`, { reps: 12 }],
  ['full-body-pyramid.html', 'full-body-pyramid', `PY.finishWorkout()`, { variant: 'Timed' }],
  ['45-minute-burner.html', '45-minute-burner', `CFG.pickRope('10-5'); CFG.pickCore('burpee'); document.getElementById('cfgStart').click(); BURPEE.counts[0] = 20; BURNER.finish()`, { variant: 'Burpees', reps: 20 }],
  ['popeye.html', 'popeye', `RICE.startOrPause(); POP.finish()`, {}],
  ['boxing-routine.html', 'boxing-routine', `BOX.finish()`, {}],
  ['battle-ropes.html', 'battle-ropes', `CFG.pick(4); document.getElementById('cfgStart').click(); BR.finish()`, { variant: 'Advanced L3' }],
  ['boxing-camp.html', 'boxing-camp', `document.getElementById('log-pu').value = 41; MC_BOXING_CAMP_UI.steps().forEach(s => { s.done = true; }); document.querySelector('.log-input'); 0`, null],
];

const stores = () => ({
  hist: JSON.parse(localStorage.mc_workout_log_v1 || '[]'),
  cond: JSON.parse(localStorage.mc_cond_log_v1 || '[]'),
  days: Object.keys((JSON.parse(localStorage.mc_activity || '{}')).days || {}).length,
});

(async () => {
  const browser = await chromium.launch();
  const open = async (page, seed) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com|supabase\.co/, (r) => r.abort());
    if (seed) await ctx.addInitScript((s) => { if (!localStorage.__seeded) { localStorage.__seeded = 1; Object.keys(s).forEach((k) => localStorage.setItem(k, s[k])); } }, seed);
    const pg = await ctx.newPage();
    pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message));
    await pg.goto(BASE + '/' + page);
    await pg.waitForFunction(() => window.MCCond || document.querySelector('.mc-cond-suggest-chip, .iv-start, .day-card'), null, { timeout: 20000 });
    await pg.waitForTimeout(700);
    return pg;
  };

  const finishOne = async ([page, id, how, want]) => {
    const pg = await open(page);
    check(await pg.locator('.mcc-go').count() === 0, page + ': no Guided timer button (C3)');
    if (want === null) { await pg.context().close(); return; }   // the camp: driven below
    await pg.evaluate(how);
    await pg.waitForTimeout(300);
    const s = await pg.evaluate(stores);
    check(s.hist.length === 1 && s.cond.length === 1 && s.days === 1, `${page}: finishing saves once to History, the conditioning log and the day (got ${s.hist.length}/${s.cond.length}/${s.days})`);
    const h = s.hist[0] || {}, c = s.cond[0] || {};
    check(c.routineId === id && h.type === 'conditioning' && h.id === c.id && h.pageId === id, page + ': the same conditioning entry in both');
    Object.keys(want).forEach((k) => check((k in c ? c[k] : h[k]) === want[k], `${page}: ${k} is ${want[k]} (got ${k in c ? c[k] : h[k]})`));
    check(await pg.locator('.mcc-log').isDisabled(), page + ': Log result is off once it is saved, so it cannot log twice');
    check(!pg.errs.length, page + ': no page errors ' + pg.errs.join(' | '));
    if (/the-500|driveway|hell-week/.test(page)) {
      await pg.reload(); await pg.waitForTimeout(700);
      check(await pg.evaluate(() => !window.MC_SESSION_LIVE() && JSON.stringify(savedProgress(S)) === JSON.stringify(savedProgress(DEFAULT_STATE))), page + ': the next visit starts fresh');
    }
    await pg.context().close();
  };

  const camp = async () => {
    const pg = await open('boxing-camp.html');
    check(await pg.locator('.bc-wk').count() === 4, 'camp: four week buttons');
    await pg.click('[data-week="4"]');
    check(/Test\./.test(await pg.locator('.bc-focus').innerText()), 'camp: week 4 is Test');
    await pg.reload(); await pg.waitForTimeout(700);
    check(await pg.locator('[data-week="4"]').getAttribute('aria-pressed') === 'true', 'camp: the week is remembered');
    // Skip every round to the end, typing a push-up count on the way.
    await pg.evaluate(() => {
      for (let i = 0; i < 200; i++) {
        const st = MC_BOXING_CAMP_UI.steps().find((s) => !s.done); if (!st) break;
        const inp = document.getElementById('log-' + st.key); if (inp && !inp.value) inp.value = st.key === 'pu' ? 41 : 10;
        const el = [...document.querySelectorAll('[data-key="' + st.key + '"]')];
        const b = el.find((x) => x.getAttribute('data-act') === 'skip' && x.offsetParent && !x.disabled)
          || el.find((x) => /done|complete/i.test(x.getAttribute('data-act')) && !x.disabled)
          || el.find((x) => x.getAttribute('data-act') === 'go');
        if (!b) break; b.click();
      }
    });
    await pg.waitForTimeout(400);
    const s = await pg.evaluate(stores);
    check(s.hist.length === 1 && s.cond.length === 1, `camp: a finished session saves once (got ${s.hist.length}/${s.cond.length})`);
    check(((s.cond[0] || {}).drills || {}).pu === 41, 'camp: the push-up count is saved');
    check((s.hist[0] || {}).week === 4, 'camp: the week is saved');
    await pg.reload(); await pg.waitForTimeout(700);
    check(/Best 41/.test(await pg.locator('#timelineMount').innerHTML()), 'camp: the number to beat shows next time');
    check(!pg.errs.length, 'camp: no page errors ' + pg.errs.join(' | '));
    await pg.context().close();
  };

  const ropes = async () => {
    const pg = await open('battle-ropes.html');
    const r = await pg.evaluate(() => {
      const L = LEVELS.find((l) => l.id === 'adv3');
      ROPE.reset(L); ROPE.betweenEmom = true;
      let n = 0; for (ROPE.idx = 0; ROPE.idx < ROPE.total; ROPE.idx++) if (ROPE._isEmomOff()) n++;
      return { n, per: LEVELS.slice(0, 2).map((l) => l.emom.reps) };
    });
    check(r.n === 15, 'ropes: Advanced works in all 15 breaks (got ' + r.n + ')');
    check(r.per.join() === '15,20', 'ropes: 15 then 20 push-ups a minute');
    await pg.context().close();
    const o = await open('battle-ropes.html', { mc_pm_owner_seen: '1', mc_program_version_v1: '{"cond":"original"}' });
    check(await o.evaluate(() => LEVELS.slice(0, 2).map((l) => l.emom.reps).join()) === '25,25', 'ropes: the owner can go back to 25');
    await o.context().close();
  };

  const bests = async () => {
    const pg = await open('hell-week.html');
    const r = await pg.evaluate(() => {
      const go = (variant, reps, timeSec, routineId) => document.dispatchEvent(new CustomEvent('mc:cond-session-done', { detail: { routineId: routineId || 'hell-week', variant, reps, timeSec } }));
      go('Basic', 300, 2000); go('Basic', 280, 1000); go('Advanced', 100, 3000);
      go('', 0, 900, 'popeye'); go('', 0, 700, 'popeye');
      go('', 0, 2900, 'the-500'); go('', 0, 2700, 'the-500');
      const b = (i, v) => MCCond.best(i, v) || {};
      return [b('hell-week', 'Basic').reps, b('hell-week', 'Advanced').reps, b('popeye').timeSec || 0, b('the-500').timeSec];
    });
    check(r.join() === '300,100,0,2700', 'bests: most reps per level, none for a fixed-length workout, fastest for The 500 (got ' + r + ')');
    await pg.context().close();
  };

  const suggest = async (url) => {
    const pg = await open(url);
    await pg.waitForTimeout(1500);
    const t = await pg.evaluate(() => [...document.querySelectorAll('.mc-cond-suggest-chip')].map((c) => c.textContent));
    check(!t.some((x) => /500|Hell Week|Pyramid|Driveway|Camp/.test(x)), url + ': never suggests a challenge or lunge-heavy workout (got ' + t.join() + ')');
    check(t.length > 0, url + ': still suggests something');
    await pg.context().close();
  };
  const oldLink = async () => {
    const pg = await open('conditioning-timer.html?id=the-500');
    check(/the-500\.html/.test(pg.url()), 'an old guided-timer link opens the workout itself');
    await pg.context().close();
  };

  const jobs = WORKOUTS.map((w) => () => finishOne(w)).concat([camp, ropes, bests, oldLink, () => suggest('kitchen-sink.html?day=5'), () => suggest('cat-mm.html')]);
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { fails++; console.log('  FAIL  ' + String(e.message).slice(0, 300)); } }
  }));
  await browser.close();
  console.log(`test-mc-conditioning: ${fails ? 'FAIL' : 'OK'} — ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
