#!/usr/bin/env node
'use strict';
/* test-mc-fleet.js — what the 11-program rehearsal found and the owner decided
   (value stream rows 36-45): every prescribed lift can be logged, a swap in a
   superset holds, an edit is kept, a rest day is not a workout, a cardio day is
   finished by its own kind, and Home names a workout that exists.

     node tools/test-mc-fleet.js <baseUrl> [--only case]                       */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const base = process.argv[2];
if (!base) { console.error('usage: node tools/test-mc-fleet.js <baseUrl> [--only case]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';

let pass = 0, fail = 0, browser;
const ok = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++; console.error('  ✗ ' + name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PREFS = { mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) };
const phone = (when, seed) => new FakeCloud().device(browser, { base, at: when || ET('02'), seed: Object.assign({}, PREFS, seed) });
const ET = (d, t) => '2026-11-' + d + 'T' + (t || '18:00') + ':00-05:00';
const UNITS = '.ex-card,.ss-ex,.ex-item';
const run = (d, fn, arg) => d.page.evaluate(fn, arg).then((v) => sleep(900).then(() => v));
const names = (d) => d.page.evaluate((u) => [...document.querySelectorAll(u)].filter((c) => c.querySelector('.mcl-strip'))
  .map((c) => c.querySelector('.ss-name,.ex-name,.lift-name').textContent.trim()), UNITS);
const rows = (d, i) => d.page.evaluate(([u, k]) => [...document.querySelectorAll(u)].filter((c) => c.querySelector('.mcl-strip'))[k].querySelectorAll('.mcl-row').length, [UNITS, i]);
const tick = (d, i) => run(d, ([u, k]) => {
  const card = [...document.querySelectorAll(u)].filter((c) => c.querySelector('.mcl-strip'))[k];
  const wrap = card.querySelector('.mcl-wrap');
  if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
  const row = card.querySelector('.mcl-row:not(.done-row)');
  [['.mcl-w', '50'], ['.mcl-r', '8']].forEach(([s, v]) => { const el = row.querySelector(s); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } });
  row.querySelector('.mcl-ck').click();
}, [UNITS, i || 0]);
const finish = async (d) => { await d.page.evaluate(() => _FW.confirm()); await sleep(1100); };
const start = async (d, prog) => {
  const p = await d.open('dashboard.html');
  await p.evaluate((id) => { openProgSelect(); selectProg(id); confirmProg(); }, prog); await sleep(500);
};
const home = async (d) => { const p = await d.open('dashboard.html', 900); return p.evaluate(() => { const t = document.getElementById('heroTap'); return [t.textContent.trim(), activeProgramHref()]; }); };

const CASES = {
  // Lifts that had no way to be logged.
  async train() {
    const a = await phone();
    for (const id of ['split5_core', 'split6_abs']) {
      await a.open('cat-pmc.html', 800); await run(a, (x) => showWorkout(x), id);
      const n = await a.page.evaluate((x) => MC_PMC_DATA.splits[x].data.length, id);
      ok(id + ': every lift can be logged', (await names(a)).length, n);
      ok(id + ': the program banner steps aside', await a.page.evaluate(() => { const h = document.getElementById('programHero'); return h.offsetHeight; }), 0);
    }
    await a.open('cat-pmc.html', 800);
    await a.page.evaluate(() => { showWorkout('split7_ugee'); }).catch(() => {}); await sleep(1500);
    ok('UGEE opens the page that logs', a.page.url().split('/').pop(), 'pmc-s7-giant.html');
    await a.open('psu-strength.html', 1200);
    const cards = await a.page.evaluate(() => document.querySelectorAll('.lift-card').length);
    ok('all lifts of a strength day have sets to log', [cards, (await names(a)).length], [8, 8]);
    ok('no lift carries a preset weight, on any day or week', await a.page.evaluate(() =>
      Object.values(PROGRAM).flatMap((p) => Object.values(p.days)).flatMap((d) => d.lifts).flatMap((l) => l.sets.flat()).filter((c) => !/^(|—|\(\d+X\)|\d+X\d+)$/.test(c))), []);
    ok('a 4X8 lift has four rows', await run(a, () => { const c = [...document.querySelectorAll('.lift-card')].find((x) => /^Pull-ups/.test(x.querySelector('.lift-name').textContent)); c.querySelector('.mcl-strip').click(); }).then(() => a.page.evaluate(() => [...document.querySelectorAll('.lift-card')].find((x) => /^Pull-ups/.test(x.querySelector('.lift-name').textContent)).querySelectorAll('.mcl-row').length)), 4);
    await a.open('bis-tris-pump.html', 1200);
    ok('12, 12, 10, 10, 8, 8 is six rows', await a.page.evaluate(async () => {
      for (let i = 0; i < document.querySelectorAll('.tab').length; i++) {
        document.querySelectorAll('.tab')[i].click(); await new Promise((r) => setTimeout(r, 700));
        const c = [...document.querySelectorAll('.ex-card')].find((x) => /12, 12, 10, 10, 8, 8/.test((x.querySelector('.ex-sets') || {}).textContent || ''));
        if (c) { c.querySelector('.mcl-strip').click(); await new Promise((r) => setTimeout(r, 400)); return c.querySelectorAll('.mcl-row').length; }
      } return -1; }), 6);
    await a.open('bro-split.html', 800);
    for (const day of [1, 2, 4]) {
      await run(a, (n) => { openDayIdx = n - 1; render(); }, day);
      const list = await names(a);
      ok('Bro Split day ' + day + ': no lift is called a pairing', list.filter((n) => /paired|×/.test(n)), []);
      if (day === 4) ok('and the lunges have their own sets', list.some((n) => /^Walking DB Lunges$/.test(n)), true);
    }
    await a.open('hv-block.html?week=2&day=3', 1200); await run(a, () => switchWeek(0));
    ok('a week tab never blanks the screen', await a.page.evaluate(() => document.querySelectorAll('.day-card').length > 0), true);
    await a.open('mm-p2.html?day=1&week=5', 1500);
    ok('week 5 keeps its two supersets apart', await a.page.evaluate(() => [...document.querySelectorAll('.ss-card')].map((c) => c.querySelectorAll('.ss-ex').length)), [2, 2]);
    ok('no page errors', a.errors, []);
  },
  // A substitute inside a superset or tri-set.
  async swaps() {
    const a = await phone();
    for (const page of ['kitchen-sink.html?day=1', 'mm-p3.html?day=3']) {
      await a.open(page, 1500);
      const first = await a.page.evaluate(() => document.querySelector('.ss-ex .ss-name').textContent.trim());
      await run(a, () => {
        const el = document.querySelector('.ss-ex .ss-name'), from = el.textContent.trim(), card = el.closest('.ss-ex');
        const m = MC_REPLACE.todayMap(); m[from.toLowerCase()] = 'Pec Deck'; MC_REPLACE.writeTodayMap(m); MC_REPLACE.apply(); MCSetlogUtil.rekeyCard(card);
      });
      const i = (await names(a)).indexOf('Pec Deck'); await tick(a, i);
      await a.page.reload(); await sleep(2000);
      const list = await names(a);
      ok(page + ': the substitute is still there after a reload', [list.includes('Pec Deck'), list.includes(first)], [true, false]);
      ok('with its set', await a.page.evaluate(() => [...document.querySelectorAll('.ss-ex')].filter((c) => c.querySelector('.ss-name').textContent.trim() === 'Pec Deck')[0].querySelectorAll('.mcl-ck.done').length), 1);
    }
    ok('Replace never offers a lift the workout already has', await a.page.evaluate(() => {
      const all = MCBiomech.alternatives('Leg Press').map((x) => x.name || x);
      const left = MCBiomech.alternatives('Leg Press', { exclude: all.slice(0, 5) }).map((x) => x.name || x);
      return left.filter((n) => all.slice(0, 5).includes(n));
    }), []);
  },
  // "Tap any field to edit".
  async edits() {
    const a = await phone();
    for (const page of ['weeks-to-open.html?day=1', 'kitchen-sink.html?day=1', 'iron-engine.html?day=1', 'hv-block.html?week=1&day=1', 'mm-p1.html?day=1']) {
      await a.open(page, 1500);
      const old = (await names(a))[0]; await tick(a, 0);
      const edit = (field, v) => run(a, ([f, val]) => {
        const el = [...document.querySelectorAll('.ex-card')].filter((c) => c.querySelector('.mcl-strip'))[0].querySelector('.editable[data-field="' + f + '"]');
        el.click(); const inp = document.querySelector('.edit-input'); inp.value = val; inp.dispatchEvent(new Event('blur'));
      }, [field, v]);
      await edit('name', 'My Own Press');
      const seen = () => a.page.evaluate(() => { const c = [...document.querySelectorAll('.ex-card')].filter((x) => x.querySelector('.mcl-strip'))[0]; return [c.querySelector('.ex-name').textContent.trim(), c.querySelectorAll('.mcl-ck.done').length]; });
      ok(page + ': the set stays with the renamed lift', await seen(), ['My Own Press', 1]);
      await edit('rest', '75 sec');
      await a.page.reload(); await sleep(2000);
      ok(page + ': and both are there after a reload', await seen(), ['My Own Press', 1]);
      ok(page + ': the rest too', await a.page.evaluate(() => [...document.querySelectorAll('.ex-card')].filter((x) => x.querySelector('.mcl-strip'))[0].querySelector('[data-field="rest"]').textContent), '75 sec');
      await tick(a, 0);
      ok('filed under one history', await a.page.evaluate((n) => Object.keys(JSON.parse(localStorage.mc_setlog_v1)).filter((k) => /my-own-press/.test(k)).length, old), 0);
      await edit('name', ''); ok('cleared, the program\'s own name is back', (await seen())[0], old);
    }
    ok('no page errors', a.errors, []);
  },
  // Rest days, cardio days, dates and deletes.
  async days() {
    const a = await phone();
    await a.open('mens-shred.html?day=3', 1200);
    ok('a rest day has nothing to log', await a.page.evaluate(() => [document.querySelectorAll('.mcl-strip,.rest-timer').length, !!document.querySelector('.mc-rest-list')]), [0, true]);
    await a.open('5on-2off.html?day=1', 1200); ok('a training day still does', (await names(a)).length > 5, true);
    await start(a, 'ff');
    const bank = (type) => a.page.evaluate((id) => {
      const def = MC_PROGRAM_PROGRESS.defFromSchedule(MC_PM_DATA.program('ff').schedule);
      for (let d = 1; d <= 4; d++) if (!MC_PROGRAM_PROGRESS.dayInfo('ff', d, def).rest) MC_PROGRAM_PROGRESS.complete('ff', d, { ts: Date.now() - 6e6 }, def);
      MC_LOG.appendWorkout({ id: id + '|x', pageId: id, type: 'conditioning', date: new Date().toISOString(), sets: [], timeSec: 600 });
      MC_PROGRAM_PROGRESS.reconcileFromLog('ff', def);
      return MC_PROGRAM_PROGRESS.dayInfo('ff', 5, def).complete;
    }, type);
    ok('HIIT does not finish a moderate cardio day', await bank('sprint-30-10'), false);
    ok('moderate cardio does', await bank('ff-moderate'), true);
    ok('two sessions on one day both stay', await a.page.evaluate(() => {
      const def = MC_PROGRAM_PROGRESS.defFromSchedule(MC_PM_DATA.program('ff').schedule);
      MC_PROGRAM_PROGRESS.complete('ff', 5, { logId: 'second', also: true }, def);
      const c = MC_PROGRAM_PROGRESS.get('ff', def).completed['5']; return [c.logId, c.more];
    }), ['second', ['ff-moderate|x']]);
    await a.open('foundational-fitness.html', 900);
    ok('no two rows share a day number, a moved rest included', await a.page.evaluate(() => {
      const def = progDef(), rec = progRec();
      rec.weekRest = { 1: [2, 7] };
      const real = MC_PROGRAM_PROGRESS.get; MC_PROGRAM_PROGRESS.get = () => rec;
      const n = FF.days.map((d) => dayNo(1, d.pos)); MC_PROGRAM_PROGRESS.get = real;
      return new Set(n).size;
    }), 7);
    const b = await phone(ET('02')); await start(b, 'mm'); await b.open('mm-p1.html?day=1', 1500); await tick(b, 0); await finish(b);
    await b.at(ET('03', '07:00')); await b.open('dashboard.html', 800);
    const day1 = () => b.page.evaluate(() => { const def = MC_PROGRAM_PROGRESS.defFromSchedule(MC_PM_DATA.program('mm').schedule); return [MC_PROGRAM_PROGRESS.dayInfo('mm', 1, def).complete, MC_PROGRAM_PROGRESS.currentDay('mm', def), MC_PROGRAM_PROGRESS.stats('mm', 2, def).daysSinceLast]; });
    ok('yesterday evening is one day ago', await day1(), [true, 2, 1]);
    await b.open('workout-logs.html', 900);
    await run(b, () => { deleteFinished(MC_LOG.readAllWorkouts()[0].id); undoDelete(); }); ok('Undo leaves the day done', (await day1())[0], true);
    await run(b, () => { deleteFinished(MC_LOG.readAllWorkouts()[0].id); commitPending(); }); ok('a deleted workout\'s day is owed again', (await day1()).slice(0, 2), [false, 1]);
    await b.open('dashboard.html', 800);
    ok('the deload week shows its own size', await b.page.evaluate(() => { const d = MC_PM_DATA.program('mm').schedule.days.find((x) => x.id === 'p3-1'); return [MC_PM_DATA.daySize(d, 15).sets < d.sets / 1.5, MC_PM_DATA.daySize(d, 11).sets === d.sets]; }), [true, true]);
    ok('no page errors', a.errors.concat(b.errors), []);
  },
  // The four small ones left after the fleet run (value stream row 45).
  async small() {
    const a = await phone();
    // an added set stays through a swap and its undo
    await a.open('kitchen-sink.html?day=1', 1500);
    const card0 = () => a.page.evaluate((u) => { const c = [...document.querySelectorAll(u)].filter((x) => x.querySelector('.mcl-strip'))[0]; return c.querySelectorAll('.mcl-row:not(.mcl-carried)').length; }, UNITS);
    await tick(a, 0); const planned = await card0();
    await run(a, (u) => { [...document.querySelectorAll(u)].filter((x) => x.querySelector('.mcl-strip'))[0].querySelector('[data-mcl-act="add"]').click(); }, UNITS);
    ok('+ Set adds a row', await card0(), planned + 1);
    const total = () => a.page.evaluate((u) => MCSetlogUtil.plannedSetCount([...document.querySelectorAll(u)].filter((x) => x.querySelector('.mcl-strip'))[0]), UNITS);
    const before = await total();
    await run(a, (u) => { const c = [...document.querySelectorAll(u)].filter((x) => x.querySelector('.mcl-strip'))[0]; c.setAttribute('data-mc-swap-name', 'Hack Squat'); MCSetlogUtil.rekeyCard(c); }, UNITS);
    ok('and it is still there after a swap', await total(), before);
    await run(a, (u) => { const c = [...document.querySelectorAll(u)].filter((x) => x.querySelector('.mcl-strip'))[0]; c.removeAttribute('data-mc-swap-name'); MCSetlogUtil.rekeyCard(c); }, UNITS);
    ok('and after undoing it', await total(), before);

    // a drop to another exercise gets its row
    await a.open('s4-push.html', 1500);
    await run(a, () => [...document.querySelectorAll('.tab')].find((t) => /W3/.test(t.textContent)).click());
    ok('a drop to another exercise gets its own row', await a.page.evaluate(() => MCSetlogUtil.plannedSetCount([...document.querySelectorAll('.ex-card')].find((c) => /^Decline Push-Up/.test(c.querySelector('.ex-name').textContent)))), 4);

    // one lift, two spellings
    const set = (w) => ({ w: String(w), r: '8', t: 1 });
    const b = await phone(ET('02'), {
      mc_setlog_v1: JSON.stringify({ 'cat-strength|x-leg-press-calf-raises': [{ d: '2026-10-26', sets: { 1: set(200), 2: set(200) } }], 'cat-strength|x-leg-press': [{ d: '2026-10-26', sets: { 1: set(500) } }] }),
      mc_workout_log_v1: JSON.stringify([{ id: 'cat-strength|a', pageId: 'cat-strength', name: 'Legs', date: '2026-10-26T18:00:00-05:00', sets: [{ name: 'Leg Press Calf Raises', key: 'x-leg-press-calf-raises', setNum: 1, weight: '200', reps: '8' }] }]),
    });
    await b.open('cat-strength.html', 1200);
    ok('last time is found under the other spelling, and only for that lift', await b.page.evaluate(() => {
      const h = MC_LOG.liftHistory(JSON.parse(localStorage.mc_setlog_v1), 'cat-strength|x-leg-press-calf-raise'); return [h.length, h[0].sets['1'].w];
    }), [1, '200']);
    ok('a heavier set under the other spelling is a PR, a lighter one is not', await b.page.evaluate(() => {
      const pr = (w) => { const s = JSON.parse(localStorage.mc_setlog_v1); s['hv-block|x-leg-press-calf-raise'] = [{ d: '2026-11-02', sets: { 1: { w: String(w), r: '8', t: 2 } } }]; return MC_LOG.sessionSets(s, 'hv-block', '2026-11-02').map((x) => x.pr); };
      return [pr(210), pr(190)];
    }), [[true], [false]]);
    ok('a renamed lift keeps its history, by name and by key', await b.page.evaluate(() => [['Floor Press', 'Barbell Floor Press'], ['Behind-the-Back Barbell Curls', 'Behind-the-Back Barbell Wrist Curls'], ['Seated Leg Extension', 'Quad Extensions'], ['Goblet Squat (cannonball) [COMPOUND SUB]**', 'Goblet Squat (cannonball)'], ['Barbell Deadlift or Barbell RDLs [COMPOUND SUB]**', 'Barbell Deadlift or Barbell RDLs**'], ['DB Pullover (supine on flat bench)', 'DB Pullover'], ['Prone Incline DB Trap Shrug (face down on incline bench)', 'Prone Incline DB Shrugs']].filter(p => { const k = n => 'x-' + n.replace(/ /g, '-').toLowerCase(); return MC_LOG.liftKey(p[0]) !== MC_LOG.liftKey(p[1]) || MC_LOG.liftKey(k(p[0])) !== MC_LOG.liftKey(k(p[1])); })), []);
    ok('names that are different lifts stay apart', await b.page.evaluate(() => ['Leg Press', 'Triceps Dips', 'DB RDLs'].map(MC_LOG.liftKey)), ['leg press', 'tricep dip', 'db rdl']);

    // a deleted workout stops counting as a trained day
    const c = await phone(ET('02')); await c.open('5on-2off.html?day=1', 1500); await tick(c, 0); await finish(c);
    const day = () => c.page.evaluate(() => !!MC_LOG.trainedDays((JSON.parse(localStorage.mc_activity || '{}')).days)['2026-11-02']);
    const del = () => c.page.evaluate(() => { deleteFinished(MC_LOG.readAllWorkouts()[0].id); commitPending(); });
    await c.open('workout-logs.html', 900); ok('a finished day counts', await day(), true);
    await del(); ok('deleted, it does not', await day(), false);
    ok('its sets still feed last time', await c.page.evaluate(() => Object.keys(JSON.parse(localStorage.mc_setlog_v1)).length > 0), true);
    await c.open('kitchen-sink.html?day=1', 1500); await tick(c, 0); await c.open('workout-logs.html', 900);
    ok('training again that day counts', await day(), true);
    const e = await phone(ET('02')); await e.open('5on-2off.html?day=1', 1500); await tick(e, 0); await finish(e);
    await e.open('kitchen-sink.html?day=1', 1500); await tick(e, 0); await finish(e);
    await e.open('workout-logs.html', 900);
    await e.page.evaluate(() => { deleteFinished(MC_LOG.readAllWorkouts()[0].id); commitPending(); });
    ok('one of two deleted: the day still counts', await e.page.evaluate(() => !!MC_LOG.trainedDays((JSON.parse(localStorage.mc_activity || '{}')).days)['2026-11-02']), true);
    ok('no page errors', a.errors.concat(b.errors, c.errors, e.errors), []);
  },
  // Home and the landing name the workout after the one last finished.
  async next() {
    const ALL = [
      ['mc', 'mc-s1-legs.html?w=2', /Next up: Split 1 · Chest & Shoulders/, /mc-s1-chest-shoulders\.html\?w=2$/],
      ['ks', 'kitchen-sink.html?day=1', /Next up: .*Shoulders & Triceps/, /^kitchen-sink\.html\?resume=/],
      ['stndr', 'arnold-legacy.html?day=1', /Next up: .*Shoulders & Arms/, /^arnold-legacy\.html\?resume=/],
      ['gainz', 'mens-shred.html?day=2', /Next up: .*Chest, Tris & Abs/, /^mens-shred\.html\?resume=/],
      ['psu', 'psu-strength.html', /Next up: Phase 1 · Week 11 · Day 2/, /^psu-strength\.html\?resume=/],
      ['pump', 'bis-tris-pump.html', /^Choose a workout/, /^cat-pump-new4\.html$/],
    ];
    const lane = async (list) => { for (const [prog, page, want, lands] of list) {
      const a = await phone(); await start(a, prog);
      ok(prog + ': nothing finished yet', (await home(a))[0], 'Choose a workout →');
      await a.open(page, 1400); await tick(a, 0); await finish(a);
      const [text, href] = await home(a);
      ok(prog + ': what is next (' + text + ')', [want.test(text), lands.test(href)], [true, true]);
      if (href.includes('resume')) {
        const p = await a.open(href, 1500);
        ok(prog + ': and it opens that workout', await p.evaluate(() => (document.querySelector('.day-card.open .day-session, .day-tab.active, .workout-title') || {}).textContent || ''), prog === 'psu' ? await p.evaluate(() => document.querySelectorAll('.day-tab')[1].textContent) : text.replace(/^Next up: /, '').replace(/ →$/, '').split(' · ').pop());
      }
      ok(prog + ': no page errors', a.errors, []); await a.ctx.close();
    } };
    await Promise.all([lane(ALL.slice(0, 3)), lane(ALL.slice(3))]);
    const a = await phone(); await start(a, 'pmc'); await a.open('cat-pmc.html', 800); await run(a, () => showWorkout('split1_legs', 1)); await tick(a, 0); await finish(a);
    const [text, href] = await home(a);
    ok('pmc: next in the same split (' + text + ')', /Next up: Split 1 · Week 1 · Back/.test(text), true);
    const p = await a.open(href, 1500); ok('pmc: and it opens', await p.evaluate(() => currentWorkoutId), 'split1_back');
  },
};

(async () => {
  browser = await chromium.launch();
  const list = Object.keys(CASES).filter((k) => !only || k === only);
  await Promise.all(list.map(async (k) => { try { await CASES[k](); } catch (e) { fail++; console.error('  ✗ ' + k + ' stopped: ' + String(e.message).split('\n')[0]); } }));
  await browser.close();
  console.log('test-mc-fleet: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
