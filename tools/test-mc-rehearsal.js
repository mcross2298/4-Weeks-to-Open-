#!/usr/bin/env node
'use strict';
/* test-mc-rehearsal.js — a made-up athlete's week, on real pages, with a stand-in
   cloud (tools/fake-cloud.js) under the app's real sync code. After each step the
   screen, the phone's record, the cloud's per-set rows and the synced copy have to
   tell the same story. Each case is a fault the full rehearsal found (value stream
   rows 22-32).

     node tools/test-mc-rehearsal.js <baseUrl> [--only case]                    */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const base = process.argv[2];
if (!base) { console.error('usage: node tools/test-mc-rehearsal.js <baseUrl> [--only case]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';

let pass = 0, fail = 0, browser;
const ok = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++; console.error('  ✗ ' + name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Poll for a value that arrives in its own time, and hand back the last one seen.
async function until(fn, want, ms) {
  const end = Date.now() + (ms || 6000); let v;
  do { v = await fn(); if (JSON.stringify(v) === JSON.stringify(want)) return v; await sleep(150); } while (Date.now() < end);
  return v;
}
const PREFS = { mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) };
const phone = (cloud, when) => cloud.device(browser, { base, at: when, seed: PREFS });
const ET = (d, t) => '2026-11-' + d + 'T' + (t || '18:00') + ':00-05:00';

async function start(d, prog) {
  const p = await d.open('dashboard.html');
  await p.evaluate((id) => { openProgSelect(); selectProg(id); confirmProg(); }, prog || 'mm');
  await sleep(500);
}
async function tick(d, n) {
  for (let i = 0; i < n; i++) {
    await d.page.evaluate(() => {
      for (const card of [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))) {
        const wrap = card.querySelector('.mcl-wrap');
        if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
        const ck = card.querySelector('.mcl-wrap .mcl-row:not(.mcl-carried) .mcl-ck:not(.done)');
        if (!ck) continue;
        [['.mcl-w', '50'], ['.mcl-r', '8']].forEach(([s, v]) => {
          const el = ck.closest('.mcl-row').querySelector(s);
          if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
        });
        ck.click(); return;
      }
    });
    await sleep(180);
  }
  await sleep(500);
}
// Log every set of one card (the nth with a logger, or a card's own index) at one weight and count.
async function fill(d, n, w, r) {   // w: one weight, or one per set
  await d.page.evaluate(async ([n, w, r]) => {
    const card = [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))[n];
    const wrap = card.querySelector('.mcl-wrap');
    if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
    for (const ck of card.querySelectorAll('.mcl-wrap .mcl-row .mcl-ck:not(.done)')) {
      const row = ck.closest('.mcl-row');
      [['.mcl-w', Array.isArray(w) ? w.length > 1 ? w.shift() : w[0] : w], ['.mcl-r', r]].forEach(([s, v]) => row.querySelectorAll(s).forEach((el) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }));
      ck.click(); await new Promise((z) => setTimeout(z, 200));
      const ask = document.querySelector('[data-mcsh-ok]'); if (ask) { ask.click(); await new Promise((z) => setTimeout(z, 200)); }
    }
  }, [n, w, r]);
  await sleep(400);
}
const setsOf = (d, n) => d.page.evaluate((n) => { const c = [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))[n]; if (!c.querySelector('.mcl-ck')) c.querySelector('.mcl-strip').click(); return c.querySelectorAll('.mcl-row .mcl-ck').length; }, n);
const feel = async (d, n, rpe) => {
  await d.page.evaluate(([n, rpe]) => [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))[n].querySelector('.mcl-effort-btn[data-rpe="' + rpe + '"]').click(), [n, rpe]);
  await sleep(400);
};
const undo = (d) => d.page.evaluate(() => { const a = [...document.querySelectorAll('.mcl-ck.done')]; a[a.length - 1].click(); });
const ticked = (d) => d.page.evaluate(() => document.querySelectorAll('.mcl-ck.done').length);
const push = async (d) => { await d.page.evaluate(() => MC_SYNC.push()); await sleep(300); };
const finish = async (d) => { await d.page.evaluate(() => _FW.confirm()); await sleep(900); };
const streak = (d) => d.page.evaluate(() => document.querySelector('#msStreak').innerText);
const hero = (d) => d.page.evaluate(() => document.querySelector('#dmHero').innerText.replace(/\s+/g, ' '));
const banners = (d) => d.page.evaluate(() => [...document.querySelectorAll('.mcr-lbl')].map((e) => e.innerText.toLowerCase()));
function setsOn(store, day) {
  let n = 0;
  Object.values(store || {}).forEach((l) => l.forEach((s) => { if (s.d === day) n += Object.keys(s.sets || {}).length; }));
  return n;
}

const CASES = {
  // F-031: with auto rest off the app opens the next lift by itself, and a tap
  // meant for "Next exercise" landed on "Log set 1" and saved a set nobody did.
  async autonext() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10'), seed: { mc_prefs_v1: JSON.stringify({ autoRest: false }) } });
    await start(a); await a.open('mm-p1.html?day=1'); await sleep(900);
    const p = a.page, label = () => p.evaluate(() => { const b = document.querySelector('.mcf-log:not(.mcfr-skip)'); return b ? b.textContent : ''; });
    const done = () => p.evaluate(() => document.querySelectorAll('.mcl-ck.done').length);
    await p.locator('.mcl-strip:visible').first().click(); await sleep(600);
    let guard = 0;
    while (/Log/.test(await label()) && guard++ < 12) {
      await p.evaluate(() => { const r = [...document.querySelectorAll('.mcf-cur .mcl-row')].find((x) => !x.querySelector('.mcl-ck.done')); [['.mcl-w', '50'], ['.mcl-r', '8']].forEach(([s, v]) => { const e = r.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }); });
      await p.locator('.mcf-log:not(.mcfr-skip)').click(); await sleep(150);
    }
    ok('the button offers the next exercise', /Next/.test(await label()), true);
    const box = await p.locator('.mcf-log:not(.mcfr-skip)').boundingBox(), n = await done(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await p.waitForFunction(() => /Log/.test(document.querySelector('.mcf-log:not(.mcfr-skip)').textContent), null, { polling: 20, timeout: 5000 });
    for (const wait of [0, 300, 300]) { await sleep(wait); await p.mouse.click(x, y); }
    await sleep(200);
    ok('a tap as it becomes "Log set 1" saves nothing', await done(), n);
    await sleep(1100); await p.mouse.click(x, y); await sleep(400);
    ok('and a second later the button logs the set', await done(), n + 1);
  },
  // F-024: a shared workout lost its supersets, drops, clusters, tempo and rest, and its reps after 6 characters.
  async share() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10') }), p = a.page;
    const L = (name, o) => Object.assign({ name, muscle: 'Chest', sets: 3, reps: '10', tempo: '', rest: 60, drops: [], superset: false, cluster: '', clusterRest: '' }, o), flat = (l) => l.map((x) => Object.keys(x).sort().map((k) => k + '=' + x[k]).join(' '));
    const sent = [L('Barbell Bench Press', { sets: 4, reps: '12,10,8,6', tempo: '3:0:1:0', rest: 120 }), L('Push-Ups', { superset: true, rest: 0 }), L('Cable Crossover', { drops: ['8', 'AMRAP'] }), L('Leg Press', { cluster: '5+5+5', clusterRest: '20s' })];
    const opened = async (kind, item, store) => {
      await a.open('build-workout.html');
      const link = await p.evaluate(([k, x]) => new Promise((go) => { Object.defineProperty(navigator, 'share', { configurable: true, value: (s) => { go(s.url); return Promise.resolve(); } }); MCShare[k](x); }), [kind, item]);
      await a.open(link.split('/').pop(), 600);
      const told = await p.evaluate(() => document.querySelector('.imp-day-ex').textContent);
      await p.click('#impGo'); await sleep(700);
      return { told, got: (await a.get(store))[0] };
    };
    const w = await opened('shareWorkout', { name: 'Push', exercises: sent }, 'mc_custom_workouts_v1');
    ok('a shared workout arrives with every field', flat(w.got.exercises), flat(sent));
    ok('and the preview says so', w.told, 'Barbell Bench Press 4×12,10,8,6 @ 3:0:1:0 · Push-Ups 3×10 (superset) · Cable Crossover 3×10 drop 8, AMRAP · Leg Press 3×10 cluster 5+5+5');
    await a.open('run-workout.html?id=' + w.got.id, 900);
    ok('four sets of the lift with four rep targets', await p.evaluate(() => MCSetlogUtil.plannedSetCount(document.querySelector('.ss-ex'))), 4);
    ok('its pair is still a pair', await p.evaluate(() => document.querySelectorAll('.ss-card .ss-ex').length), 2);
    const prog = await opened('shareProgram', { name: 'Block', icon: '🧩', color: '#34d399', weeks: 4, days: [{ name: 'Push', exercises: sent }] }, 'mc_custom_programs_v1');
    ok('and so does a shared program', flat(prog.got.days[0].exercises), flat(sent));
    ok('no page errors', a.errors, []);
  },
  // F-001, F-045: two phones and the Nutrition tab, through the real buttons.
  // Total audit F-046: with the food reader down, the sheet blamed what was typed.
  // The AI features are hidden for now, so this turns the button on to look at it.
  async describe() {
    const cloud = new FakeCloud(), d = await cloud.device(browser, { base, at: ET('10') }), p = d.page;
    await d.open('dashboard.html?tab=nutrition', 1200);
    let answer = null;   // a status to refuse with, 'cut' for no answer, or the items it found
    await p.route((u) => u.pathname.endsWith('/parse-food'), (r) => answer === 'cut' ? r.abort() : typeof answer === 'number' ? r.fulfill({ status: answer, body: '{}' })
      : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ items: answer }) }));
    await p.evaluate(() => { MC_SB.aiOn = true; });
    await p.locator('.ntx-hr-add:visible').first().click(); await sleep(500);
    await p.locator('.nt-btn-describe').click(); await sleep(500);
    const says = async (a) => {
      answer = a; await p.locator('.nt-overlay.open textarea, .nt-overlay.open input[type=text]').last().fill('two eggs and toast');
      await p.getByText('Find foods', { exact: true }).click(); await sleep(900);
      return [await p.locator('.nt-overlay.open .nt-results-msg').last().textContent(), await p.getByText('Find foods', { exact: true }).isEnabled()];
    };
    const down = 'This isn\u2019t available right now. Your words are fine \u2014 use Search or Manual for now.';
    for (const [a, n] of [[503, 'the reader is down'], [401, 'the reader refuses the app'], ['cut', 'there is no answer']]) ok('when ' + n + ', it says so', await says(a), [down, true]);
    ok('when it answers that it found nothing, it asks for another way', await says([]), ['Couldn\u2019t make sense of that \u2014 try Search or Manual instead.', true]);
  },

  async food() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10') }), b = await cloud.device(browser, { base, at: ET('10') });
    const day = ET('10').slice(0, 10), food = (id, name) => ({ id, ts: Date.parse(ET('09')), at: Date.parse(ET('09')), name, source: 'manual', unit: 'serving', qty: 1, per: { kcal: 100, p: 5, f: 2, c: 10 } });
    await a.open('dashboard.html?tab=nutrition', 1200);
    await a.page.evaluate(([d, e]) => { localStorage.setItem('mc_macros_v1', JSON.stringify({ v: 1, ts: Date.now(), goals: {}, days: { [d]: { entries: e } } })); }, [day, [food('x1', 'Oats'), food('x2', 'Rice')]]);
    await push(a); await b.open('dashboard.html?tab=nutrition', 2500); await a.open('dashboard.html?tab=nutrition', 2500);
    const has = (d) => d.page.evaluate((k) => { const m = JSON.parse(localStorage.getItem('mc_macros_v1')); return [((m.days[k] || {}).entries || []).map((e) => e.name).sort().join(), (m.favorites || []).map((f) => f.name).join()]; }, day);
    ok('both phones hold both foods', [await has(a), await has(b)], [['Oats,Rice', ''], ['Oats,Rice', '']]);
    const open = async (d, n) => { await d.page.getByText(n, { exact: true }).locator('visible=true').last().click(); await sleep(500); };
    await open(a, 'Rice'); await a.page.locator('#ntFav').click(); await sleep(300);
    await push(a); await a.open('dashboard.html?tab=nutrition', 2500);
    ok('a favorite is there at the next open', (await has(a))[1], 'Rice');
    await open(a, 'Oats'); await a.page.locator('#ntDel').click(); await sleep(400);
    await push(a); await b.open('dashboard.html?tab=nutrition', 2500); await push(b); await a.open('dashboard.html?tab=nutrition', 2500);
    ok('a deleted food is gone on both, the favorite is on both', [await has(a), await has(b)], [['Rice', 'Rice'], ['Rice', 'Rice']]);
    ok('no page errors', a.errors.concat(b.errors), []);
  },
  // F-039: "Short on time?" keeps what each lift asks for. Every program's own day,
  // opened as the custom workout it becomes, prescribes the same work.
  async short() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10') }), p = a.page;
    const tap = async (url, min) => {
      await a.open(url, 1000);
      await p.locator('.mc-qp-trigger').first().click(); await p.locator('[data-qp="' + min + '"]').click();
      await p.waitForURL(/run-workout/); await p.waitForTimeout(900);
      return p.evaluate(() => JSON.parse(localStorage.getItem('mc_custom_workouts_v1'))[0].exercises);
    };
    // The Modality Matrix, day 1, from mm-data.js: 5 x 5 first, a tri-set, a 6+6+6 cluster.
    const ex = await tap('mm-p1.html?day=1', 45);
    ok('45 min: ten lifts stay ten', ex.length, 10);
    ok('the 5 x 5 is still fives', ex[0].reps, '5');
    ok('the tri-set keeps its third lift', ex.slice(2, 5).map((e) => [e.name, !!e.superset]), [['Decline DB Press', false], ['DB Hex Press (flat, DBs touching)', true], ['Incline DB Fly', true]]);
    ok('the cluster is still a cluster, 15 seconds apart', [ex[7].dropKind, ex[7].drops, ex[7].clusterRest], ['cluster', ['6', '6', '6'], '15s']);
    ok('and says so in the set rows', await p.evaluate(() => { const c = [...document.querySelectorAll('.ex-card')].find((x) => /Squeeze Press/.test(x.textContent)); MCSetlogUtil.ensureRowsBuilt(c); return [(c.querySelector('.mcl-amrap') || {}).textContent, (c.querySelector('.tb-cluster') || {}).textContent]; }), ['+ 3 CLUSTER', '🧩 Cluster 6/6/6 · 15s between']);
    ok('sets are what was cut', ex.reduce((t, e) => t + e.sets, 0) < 38, true);
    ok('30 min leaves out whole groups only', (await tap('mm-p1.html?day=1', 30)).map((e) => +!!e.superset).join(''), '0001101');
    let lifts = 0; const off = [];
    for (const u of ['mm-p2.html?week=2&day=4', 'mm-p3.html?week=3&day=2', 'hv-block.html?week=1&day=1', 'btl-block.html?week=1&day=1', 'cat-strength.html?day=legs&week=1', 'mc-s1-back.html?w=1', 'pmc-workout.html#split1_chest-w1', 'pmc-s7-giant.html', 'iron-engine.html?week=1&day=1', 'weeks-to-open.html?day=1', 'push-pull-legs.html?day=1', 'bro-split.html?day=1', 'psu-strength.html']) {
      await a.open('manifest.json', 100); await a.open(u, 1000);
      if (!await p.evaluate(() => !!window.MCQuickPump)) await p.addScriptTag({ url: 'mc-quick-pump.js' });
      const read = () => p.evaluate(() => MCQuickPump.readPage().map((b) => b.lifts.map((l, i) => [l.name, l.sets, l.reps.join('/'), l.drops.join('/'), l.dropKind, l.cluster, i === b.lifts.length - 1 ? l.rest : 0].join('|'))));
      const was = await read(); lifts += was.flat().length;
      await p.evaluate(() => {
        const all = []; MCQuickPump.readPage().forEach((b) => b.lifts.forEach((l, i) => all.push(Object.assign({ muscle: '', superset: i > 0 }, l, { reps: l.reps.every((r) => r === l.reps[0]) ? l.reps[0] : l.reps.join(',') }))));
        localStorage.setItem('mc_custom_workouts_v1', JSON.stringify([{ id: 'cw-all', name: 'All', exercises: all }]));
      });
      await a.open('run-workout.html?id=cw-all', 900);
      if (!await p.evaluate(() => !!window.MCQuickPump)) await p.addScriptTag({ url: 'mc-quick-pump.js' });
      const now = await read();
      if (!was.length || JSON.stringify(was) !== JSON.stringify(now)) off.push(u + ' ' + was.length + ' blocks');
    }
    ok('every program: each lift, set, rep, drop, cluster and rest arrives (' + lifts + ' lifts)', [off, lifts > 80], [[], true]);
    ok('no page errors', a.errors, []);
  },
  // F-041, F-044: a figure says what it means, or is not shown.
  async figures() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10') }), p = a.page;
    const daysAgo = (n) => new Date(Date.parse(ET('09')) - n * 864e5);
    const pulse = () => p.evaluate(() => (document.getElementById('weeklyPulseStrip') || {}).textContent || '');
    await a.open('dashboard.html', 1500);
    ok('no workouts yet, no "% ready"', /ready/.test(await pulse()), false);
    await a.open('stats.html', 1500);
    ok('no workouts yet, no recovery figures on Stats', await p.evaluate(() => { const c = document.getElementById('muscleCard'); return !!c && /100%/.test(c.textContent); }), false);
    // pinned five days ago; three workouts on another page, then one of its own
    const seed = (own) => p.evaluate(([at, days, mine]) => {
      const prog = Object.assign({}, MC_PM_DATA.program('mc'), { startedAt: at }); localStorage.setItem('mc_active_prog', JSON.stringify(prog));
      localStorage.removeItem('mc_program_progress_v1');
      const e = (id, page, d) => ({ id, pageId: page, workoutName: 'X', date: d, duration: '40 min', sets: [{ name: 'Bench Press', setNum: 1, weight: '100', reps: '8' }] });
      localStorage.setItem('mc_workout_log_v1', JSON.stringify(days.map((d, i) => e('b' + i, 'bonus-page', d)).concat(mine ? [e('m1', 'mc-s1-chest', days[0])] : [])));
    }, [daysAgo(5).toISOString(), [3, 2, 1].map((n) => daysAgo(n).toISOString()), own]);
    const count = () => p.evaluate(() => [heroDayCount(JSON.parse(localStorage.getItem('mc_active_prog'))).day, MC_LOG.readWorkoutLog().filter((e) => MC_LOG.inProgram && MC_LOG.inProgram(e, MC_PM_DATA.program('mc'))).length]);
    await a.open('dashboard.html', 1200); await seed(false); await a.open('dashboard.html', 1500);
    ok('workouts elsewhere are not days of this program', await count(), [1, 0]);
    ok('with workouts, Home shows the figure', /\d+% ready/.test(await pulse()), true);
    ok('no "undefined" on the program card', await p.evaluate(() => /undefined/.test((document.getElementById('yourProgSlot') || {}).textContent || '')), false);
    await seed(true); await a.open('dashboard.html', 1500);
    ok('its own workout is', await count(), [1, 1]);
    // the calorie nudge moves the carbs with it: 100 kcal is 25 g
    await p.evaluate(([days, now]) => {
      const m = { v: 1, ts: now, goals: { kcal: 2300, p: 180, f: 60, c: 260 }, days: {} };
      days.forEach((d) => { m.days[d.slice(0, 10)] = { entries: [{ id: d, name: 'X', qty: 1, per: { kcal: 2300, p: 1, f: 1, c: 1 } }] }; });
      localStorage.setItem('mc_macros_v1', JSON.stringify(m));
      localStorage.setItem('mc_macro_nudge_v1', JSON.stringify({ lastCheckTs: now, pending: { delta: -100, why: 'Flat.' } }));
    }, [[1, 2, 3, 4, 5].map((n) => daysAgo(n).toISOString()), Date.parse(ET('10'))]);
    await a.open('dashboard.html?tab=nutrition', 2000);
    ok('the offer names the carbs', await p.evaluate(() => (document.querySelector('.ntx-nudge-txt') || {}).textContent || ''), 'Adjust your calorie target?Flat. Try 2200 kcal (-100), 25 g fewer carbs.');
    await p.locator('.ntx-nudge-apply').click(); await sleep(400);
    const g = await p.evaluate(() => JSON.parse(localStorage.getItem('mc_macros_v1')).goals);
    ok('protein, fat and carbs add up to the new calories', [g.kcal, g.p, g.f, g.c, g.p * 4 + g.f * 9 + g.c * 4], [2200, 180, 60, 235, 2200]);
    ok('no page errors', a.errors, []);
  },
  // F-012 to F-015, F-017, F-023, F-038: what a card says matches what is under it,
  // and every control a workout needs can be reached.
  async screens() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10'), seed: { mc_prefs_v1: JSON.stringify({ autoMoveLog: true }), mc_program_style_v1: JSON.stringify({ ks: 'tempo' }) } }), p = a.page;
    await start(a, 'ks');
    // F-038: a stalled lift shows one weight, the one in the box.
    await a.open('mm-p1.html?week=1&day=1', 1300);
    await p.evaluate(() => {
      const c = document.querySelector('.ex-card'); MCSetlogUtil.ensureRowsBuilt(c);
      const n = c.querySelectorAll('.mcl-row').length, reps = [...c.querySelectorAll('.mcl-row .mcl-r')].map((e) => e.placeholder || e.value), key = MCSetlogUtil.histKey(MCSetlogUtil.exIdOf(c));
      const list = [1, 2, 3, 4, 5].map((k) => { const sets = {}; for (let i = 1; i <= n; i++) sets[i] = { w: '100', r: String(Math.max(1, (parseInt(reps[i - 1], 10) || 5) - 1)), t: Date.now() - k * 7 * 864e5 }; return { d: new Date(Date.now() - k * 7 * 864e5).toISOString().slice(0, 10), sets }; });
      const s = JSON.parse(localStorage.getItem('mc_setlog_v1') || '{}'); s[key] = list; localStorage.setItem('mc_setlog_v1', JSON.stringify(s));
    });
    await a.open('mm-p1.html?week=1&day=1', 1500);
    const w = await p.evaluate(() => { const c = document.querySelector('.ex-card'); MCSetlogUtil.ensureRowsBuilt(c); const t = c.querySelector('.mcl-toggle'); return { flag: !!t.querySelector('.mcl-plateau-deload'), said: [...new Set([...t.querySelectorAll('.mcl-suggest,.mcl-plateau')].flatMap((e) => (e.textContent.match(/[\d.]+(?= lb)/g) || [])))], box: c.querySelector('.mcl-w').value }; });
    ok('a stalled lift is flagged', w.flag, true);
    ok('one weight on the card, the one in the box', w.said, [w.box]);

    // F-012: a lift inside a group shows its whole tempo, in every week of Iron Engine.
    let seen = 0; const cut = [];
    for (const w of [1, 2, 3, 4]) for (const d of [1, 2, 3, 4, 5]) {
      await a.open('iron-engine.html?week=' + w + '&day=' + d, 500);
      const t = await p.evaluate(() => [...document.querySelectorAll('.ss-ex')].flatMap((c) => [...c.querySelectorAll('.a-ss-tempo')].map((e) => e.textContent.replace(/[^\dxX:\-–]/g, ''))).filter(Boolean));
      seen += t.length; t.forEach((x) => { if (!/^\d+[:\-–]\d+[:\-–][\dxX]/.test(x)) cut.push(w + '/' + d + ' ' + x); });
    }
    ok('grouped lifts with a tempo were looked at', seen > 0, true);
    ok('each shows the whole tempo', cut, []);

    // F-013: the real Undo, then every catalog name in it, on three widths.
    await a.open('pmc-workout.html#split1_chest-w1', 1300);
    await p.locator('.mc-meatball:visible').first().click(); await sleep(500);
    await p.locator('.mc-menu-overlay.open [data-act=replace]').click(); await sleep(600);
    await p.locator('[data-pick]').first().click(); await sleep(700);
    ok('a swap offers Undo', await p.locator('.mc-toast.show .mc-toast-btn').count(), 1);
    await p.evaluate((src) => new Promise((r) => { if (window.EXERCISES) return r(); const s = document.createElement('script'); s.src = src; s.onload = r; document.head.appendChild(s); }), base + '/exercise-catalog.js');
    for (const width of [320, 390, 430]) {
      await p.setViewportSize({ width, height: 844 });
      const r = await p.evaluate(() => {
        const names = EXERCISES.map((x) => x.name), t = document.createElement('div'); let off = 0;
        t.className = 'mc-toast show'; t.style.transition = 'none'; t.innerHTML = '<span class="mc-toast-msg"></span><button class="mc-toast-btn">Undo</button>'; document.body.appendChild(t);
        names.forEach((n) => { t.firstChild.textContent = n + ' — swapped for today'; const b = t.lastChild.getBoundingClientRect(), m = t.getBoundingClientRect(); if (b.right > innerWidth || m.left < 0 || b.height < 48) off++; });
        t.remove(); return [names.length > 500, off];
      });
      ok('Undo on screen and 48px for every name at ' + width, r, [true, 0]);
    }
    await p.setViewportSize({ width: 390, height: 844 });

    // F-014: a new order comes back as it was left, groups included.
    for (const u of ['cat-strength.html?day=chest&week=1', 'pmc-workout.html#split1_chest-w1', 'kitchen-sink.html?week=1&day=1', 'mm-p1.html?week=1&day=1', 'btl-block.html?week=1&day=1']) {
      await p.goto('about:blank'); await a.open(u, 1300);
      const names = () => p.evaluate(() => [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((e) => e.getClientRects().length && !e.querySelector('.ss-ex')).map((e) => e.querySelector('.ex-name,.ss-name,.a-name').textContent.trim()));
      const was = await names();
      await p.locator('.mc-meatball:visible').first().click(); await sleep(400);
      await p.locator('.mc-menu-overlay.open [data-act=reorder]').click(); await sleep(400);
      await p.locator('.mc-down:visible').first().click(); await sleep(300);
      await p.locator('.mc-rb-done').click(); await sleep(500);
      const moved = await names();
      await p.reload(); await sleep(1300);
      ok('moved, and the same after a refresh: ' + u, [moved.join() !== was.join(), await names()], [true, moved]);
    }

    // F-023: End workout in Reorder mode; the button that saves is on top.
    await tick(a, 1); await p.reload(); await sleep(1300);
    await p.locator('.mc-meatball:visible').first().click(); await sleep(400);
    await p.locator('.mc-menu-overlay.open [data-act=reorder]').click(); await sleep(400);
    await p.evaluate(() => _FW.confirm()); await sleep(700);
    ok('Log workout is not covered', await p.evaluate(() => { const b = [...document.querySelectorAll('.fw-confirm,#fwRecapSave')].find((e) => e.getClientRects().length); if (!b) return 'no sheet'; const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b.contains(e) ? 'free' : 'covered by ' + e.className; }), 'free');

    // F-015: the last set closes the lift; the rest is still counting somewhere.
    await a.open('cat-strength.html?day=legs&week=1', 1300);
    ok('the list is open, not the full screen', await p.evaluate(() => !document.querySelector('.mcf-cur') && !![...document.querySelectorAll('.mcl-ck')].find((e) => e.getClientRects().length)), true);
    await p.evaluate(async () => { const c = [...document.querySelectorAll('.mcl-ck')].find((e) => e.getClientRects().length).closest('.ex-card,.ex-item,.ss-ex'); for (const k of c.querySelectorAll('.mcl-ck:not(.done)')) { const w = k.closest('.mcl-row').querySelector('.mcl-w'); if (w) { w.value = '50'; w.dispatchEvent(new Event('input', { bubbles: true })); } k.click(); await new Promise((r) => setTimeout(r, 900)); } });
    await sleep(1200);
    const clock = await p.evaluate(() => ({ left: TMR.remaining() > 0, on: [...document.querySelectorAll('.mcfr-time,#mclRestVal,#mcsRestVal,#timerFloatTime,#tvTime')].filter((e) => { const r = e.getClientRects()[0]; return r && r.top < innerHeight && r.bottom > 0; }).length }));
    ok('a rest is running and one countdown is on screen', clock, { left: true, on: 1 });

    // F-017: PSU strength's headings, against the plan's own weekly columns.
    await a.open('psu-strength.html', 900);
    const psu = [];
    let heads = 0;
    for (const ph of [0, 1]) for (const d of [0, 1, 2, 3]) for (const w of [0, 1, 2]) {
      const r = await p.evaluate(async ([ph, d, w]) => {
        const z = () => new Promise((r) => setTimeout(r, 60));
        for (const [s, i] of [['[data-phase]', ph], ['[data-day]', d], ['[data-week]', w]]) { document.querySelectorAll(s)[i].click(); await z(); }
        return [...document.querySelectorAll('.lift-card.ex-card')].map((c) => [c.querySelector('.lift-name').textContent, (((c.querySelector('.lift-meta') || {}).textContent || '').match(/(\d+) sets/) || [])[1], c.querySelectorAll('.lift-target').length]).filter((x) => x[1] && x[2]);
      }, [ph, d, w]);
      heads += r.length; r.forEach((x) => { if (+x[1] !== x[2]) psu.push(x.join(' ')); });
    }
    ok('PSU headings were read', heads > 50, true);
    ok('each says the sets its week has', psu, []);
    ok('no page errors', a.errors, []);
  },
  // F-028, F-029, F-036: Program Manager edits. The set rows follow the edit, a new
  // name that is another catalog lift asks which it is, and an added drop set or
  // cluster can be logged.
  async pm() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10') }), p = a.page;
    await start(a); await p.evaluate(() => sessionStorage.setItem('mc_pm_active', '1')); await a.open('hv-block.html?week=1&day=1', 1500);
    const card = () => p.evaluate(() => { const c = document.querySelector('.ex-card'); MCSetlogUtil.ensureRowsBuilt(c); return { name: c.querySelector('.ex-name').textContent.trim(), key: MCSetlogUtil.exIdOf(c), rows: c.querySelectorAll('.mcl-row').length, reps: [...c.querySelectorAll('.mcl-row')].map((r) => r.querySelectorAll('.mcl-r').length).join() }; });
    const was = await card();
    const edit = async (o, answer) => {
      await p.evaluate(() => MC_PM.openEditor(document.querySelector('.ex-card'))); await sleep(200);
      for (const k of Object.keys(o)) await p.fill('#mcPm' + k, o[k]);
      await p.locator('.mc-pm-overlay.open .mc-pm-save:visible').first().click(); await sleep(900);
      const q = await p.evaluate(() => { const m = document.querySelector('.mcsh-msg'); return m ? m.textContent : ''; });
      if (q && answer) { await p.locator(answer).click(); await sleep(900); }
      return !!q;
    };
    ok('new sets: no question', await edit({ Sets: '3x7' }), false);
    ok('and the rows follow at once', (await card()).rows, 3);
    ok('a spelling fix: no question', await edit({ Name: was.name + ' (wide)' }), false);
    ok('and it keeps its history', (await card()).key, was.key);
    ok('a name that is another catalog lift asks', await edit({ Name: 'Leg Extension' }, '[data-mc-sheet-cancel]'), true);
    ok('same lift: the history it has', (await card()).key, was.key);
    ok('saved again unchanged: not asked twice', await edit({ Rest: '75 sec' }), false);
    await edit({ Name: was.name + ' (wide)' });
    ok('asked again for the new name', await edit({ Name: 'Leg Extension' }, '[data-mcsh-ok]'), true);
    ok('different lift: its own history', /leg-extension/.test((await card()).key), true);
    ok('still three rows', (await card()).rows, 3);
    // The pencil on the card itself asks the same thing, and an edit to the sets keeps the answer.
    await p.evaluate(() => { MC_PO.setLocal({}); }); await sleep(900);
    ok('edits taken back: the lift as it was', [(await card()).key, (await card()).rows], [was.key, was.rows]);
    await p.locator('.ex-card .mcpi-pencil').first().click(); await sleep(300);
    const box = p.locator('.mcpi-pop .mcpi-in');
    await box.nth(0).fill('Leg Extension'); await box.nth(0).blur(); await sleep(700);
    ok('the pencil asks too', await p.locator('.mcsh-msg').count(), 1);
    await p.locator('[data-mcsh-ok]').click(); await sleep(900);
    await box.nth(1).fill('4x6'); await sleep(1200);
    ok('a different lift, with its new sets', [/leg-extension/.test((await card()).key), (await card()).rows], [true, 4]);
    await p.locator('.mcpi-pop [data-x]').click();
    // Added work gets rows, and a set already ticked stays ticked.
    await p.evaluate(() => { MC_PO.setLocal({}); }); await sleep(900);
    await p.evaluate(() => { const c = document.querySelector('.ex-card'); MCSetlogUtil.ensureRowsBuilt(c); const r = c.querySelector('.mcl-row'); r.querySelector('.mcl-w').value = '50'; r.querySelector('.mcl-r').value = '8'; r.querySelector('.mcl-ck').click(); }); await sleep(500);
    const add = async (kind, detail) => { await p.evaluate((k) => MC_PM.openIntensifier(document.querySelector('.ex-card'), k), kind); await sleep(200); for (const k of Object.keys(detail)) await p.fill('#mcPmInt' + k, detail[k]); await p.locator('.mc-pm-overlay.open .mc-pm-save:visible').first().click(); await sleep(1000); };
    await add('drop', { Detail: '12, 8' });
    ok('a drop set adds its two rows', (await card()).rows, was.rows + 2);
    await add('cluster', { Reps: '3 × 3' });
    const now = await card();
    ok('a cluster splits each main set in three', now.reps, Array(was.rows).fill(3).concat(1, 1).join());
    ok('the ticked set is still ticked', await ticked(a), 1);
    await a.open('cat-strength.html?day=legs&week=1', 1500);
    ok('an added cluster badge is cyan', await p.evaluate(async () => { const c = [...document.querySelectorAll('.ex-card')].find((x) => x.querySelector('.a-badges')); MC_PO.setLocal({ pages: { [MC_PO.pagesKey()]: { [MC_PO.cardKey(c) + '@cluster']: { on: 1 } } } }); await new Promise((r) => setTimeout(r, 900)); return getComputedStyle(document.querySelector('.mcpo-ibadge-cluster')).color; }), 'rgb(34, 211, 238)');
    ok('no page errors', a.errors, []);
  },
  // F-035: Log workout with nothing ticked marked the day done and began a streak.
  async empty() {
    const cloud = new FakeCloud(), a = await cloud.device(browser, { base, at: ET('10') }), p = a.page;
    await start(a); await a.open('mm-p1.html?day=1', 900);
    const log = async () => (await a.get('mc_workout_log_v1') || []).length;
    const days = async () => Object.keys(((await a.get('mc_program_progress_v1') || {}).mm || {}).completed || {});
    const asked = async () => { await p.evaluate(() => { _FW.open(); _FW.confirm(); }); await sleep(500); return p.evaluate(() => !!document.querySelector('[data-mcsh-ok]')); };
    ok('an empty workout asks first', await asked(), true);
    ok('nothing is saved while it asks', await log(), 0);
    await p.locator('[data-mc-sheet-cancel]').click(); await sleep(400);
    ok('Go back saves nothing', await log(), 0);
    await asked(); await p.locator('[data-mcsh-ok]').click(); await sleep(900);
    ok('Save anyway puts it in History', await log(), 1);
    ok('and the day is not done', await days(), []);
    await a.open('dashboard.html', 1000);
    ok('no streak begins', await p.evaluate(() => MCActivity.get().streak), 0);
    await a.open('mm-p1.html?day=1', 900); await tick(a, 1);
    ok('one set logged: no question', await asked(), false);
    ok('and the day is done', await days(), ['1']);
    ok('no page errors', a.errors, []);
  },
  // 22: a set taken back after a reload or a killed app came back from the cloud.
  async undo() {
    const c = new FakeCloud(), a = await phone(c, ET('04', '21:00'));
    await start(a); await a.open('mm-p1.html?day=3', 1500); await tick(a, 4); await push(a);
    await a.kill(); await a.open('mm-p1.html?day=3', 2200);
    ok('a killed app keeps its ticks', await ticked(a), 4);
    await undo(a);
    ok('one undo leaves three rows in the cloud', await until(() => c.rows.length, 3), 3);
    await a.open('mm-p1.html?day=3', 2200);
    ok('the undone set stays undone after a reload', await ticked(a), 3);
    // 25: last night's page, opened next morning, ticked last night's sets for today.
    // 26: and Home still offered to resume the finished workout.
    await finish(a); await a.open('dashboard.html', 1000);
    ok('a finished workout is not offered for resuming', await banners(a), []);
    await a.at(ET('05', '07:00')); await a.open('mm-p1.html?day=3', 2500);
    ok('last night\'s page opens with nothing ticked', await ticked(a), 0);
    ok('nothing is logged for today', setsOn(await a.get('mc_setlog_v1'), '2026-11-05'), 0);
    ok('and today is not in progress', Object.keys(await a.get('mc_daily_v1') || {}).filter((k) => k.startsWith('2026-11-05')), []);
    ok('no page errors', a.errors, []);
  },
  // 24: a tick taken back on bad signal still reached the cloud.
  async offline() {
    const c = new FakeCloud(), a = await phone(c, ET('03'));
    await start(a); await a.open('mm-p1.html?day=2', 1500);
    a.signal = false; await tick(a, 3); await undo(a); await sleep(400);
    ok('two ticks left on the phone', await ticked(a), 2);
    // Signal back at once: the first tick's own upload may still be retrying.
    a.signal = true; await a.page.evaluate(() => window.dispatchEvent(new Event('online')));
    await sleep(6000);
    ok('back online, only those two arrive', c.rows.length, 2);
    await push(a);
    ok('and the synced copy agrees', setsOn(c.store('mc_setlog_v1'), '2026-11-03'), 2);
  },
  // 23: a phone left open uploaded its old copy over the other phone's sets.
  async phones() {
    const c = new FakeCloud(), a = await phone(c, ET('05'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 1); await push(a);
    const b = await phone(c, ET('05', '18:01')); await b.open('mm-p1.html?day=1', 2200);
    ok('the second phone shows the first one\'s set', await ticked(b), 1);
    await tick(b, 3); await push(b);
    await a.page.evaluate(() => {
      const card = [...document.querySelectorAll('.ex-card,.ss-ex')][8]; card.querySelector('.mcl-strip').click();
      const r = card.querySelector('.mcl-row'); r.querySelector('.mcl-w').value = '20'; r.querySelector('.mcl-r').value = '9'; r.querySelector('.mcl-ck').click();
    });
    await sleep(500); await push(a);
    ok('the synced copy holds both phones\' sets', setsOn(c.store('mc_setlog_v1'), '2026-11-05'), 5);
    ok('as do the cloud\'s rows', c.rows.length, 5);
  },
  // 28: a workout picked up on another phone showed nothing ticked, and Finish
  // there saved only the sets done on it.
  async pickup() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 4); await push(a);
    const b = await phone(c, ET('02', '18:20')); await b.open('dashboard.html', 1600);
    ok('the other phone is offered the workout', await banners(b), ['resume — from your other device']);
    await b.open('mm-p1.html?day=1', 2400);
    ok('it opens with the four sets ticked', await ticked(b), 4);
    await tick(b, 2); await finish(b);
    ok('finishing there saves all six', ((c.store('mc_workout_log_v1') || [])[0] || { sets: [] }).sets.length, 6);
  },
  // 27: a discarded workout came back from the synced copy, kept its day in the
  // streak, and never offered the restore its own dialog promised.
  async discard() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 3); await push(a);
    const b = await phone(c, ET('02', '18:05')); await b.open('dashboard.html', 1500);
    await a.page.evaluate(() => { _FW._discardNow(); });
    await a.page.waitForURL(/dashboard/); await sleep(1500);
    ok('Home offers the discarded workout back, and nothing to resume', await banners(a), ['discarded workout']);
    ok('the day is no longer a trained day', await streak(a), '');
    ok('its rows are gone from the cloud', await until(() => c.rows.length, 0), 0);
    await b.at(ET('02', '18:30')); await b.open('dashboard.html', 2200);
    ok('the other phone drops the day too', [await streak(b), setsOn(await b.get('mc_setlog_v1'), '2026-11-02')], ['', 0]);
    await a.page.locator('.mcr-restore').click(); await a.page.waitForURL(/mm-p1/); await sleep(1800);
    ok('restoring brings back the three sets', await ticked(a), 3);
  },
  // 29: The Modality Matrix's and the Hypertrophy Block's Start opened their
  // landing page, which has no workout on it.
  async start() {
    await Promise.all([['mm', 1, 'p1-1'], ['mm', 36, 'p2-1'], ['hv', 9, 'hv-w2-2'], ['ss', 1, 'legs']].map(async ([id, day, want]) => {
      const c = new FakeCloud(), a = await phone(c, ET('02'));
      await start(a, id);
      await a.page.evaluate(([i, n]) => { const P = MC_PROGRAM_PROGRESS; P.setCursor(i, n, P.defFromSchedule(MC_PM_DATA.program(i).schedule)); }, [id, day]);
      await a.open('dashboard.html', 1200);
      await a.page.locator('.mdh-btn-primary').click();
      await a.page.getByRole('button', { name: 'Begin' }).click();
      await sleep(2200); await tick(a, 1); await finish(a);
      const done = Object.values(((await a.get('mc_program_progress_v1') || {})[id] || {}).completed || {}).map((x) => x.workoutId);
      ok(id + ' day ' + day + ': Start, one set, Finish completes that day', done, [want]);
    }));
  },
  // 30: The Modality Matrix's conditioning day opened an empty card.
  async conditioning() {
    const c = new FakeCloud(), a = await phone(c, ET('05'));
    await start(a); await a.open('mm-p1.html?day=4', 1200); await tick(a, 1); await finish(a);
    await a.page.evaluate(() => { const P = MC_PROGRAM_PROGRESS, d = P.defFromSchedule(MC_PM_DATA.program('mm').schedule); P.setCursor('mm', 6, d); });
    await a.at(ET('07', '10:00')); await a.open('mm-p1.html?day=6&week=1', 1200);
    ok('the conditioning day offers a way in', await a.page.locator('.cond-link-row').isVisible(), true);
    await a.open('45-minute-burner.html', 900); await a.page.evaluate(() => { MCCond.log('45-minute-burner', 2700); });
    await sleep(500); await a.open('dashboard.html', 1300);
    ok('a logged session finishes the day', /Day 7 /.test(await hero(a)), true);
    ok('and the synced copy has it', (c.store('mc_workout_log_v1') || []).length, 2);
  },
  async reorder() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 1); await finish(a);
    await a.open('cat-mm.html', 900);
    await a.page.evaluate(() => { const P = MC_PROGRAM_PROGRESS; P.reorderWeek('mm', 1, ['p1-1', 'p1-3', 'p1-2', 'p1-4', 'p1-6', 'p1-7'], P.defFromSchedule(MC_PM_DATA.program('mm').schedule)); });
    await a.at(ET('03')); await a.open('dashboard.html', 1300);
    ok('Home follows the new order', /Day 2 .*Legs/.test(await hero(a)), true);
    await a.page.locator('.mdh-btn-primary').click();
    await a.page.getByRole('button', { name: 'Begin' }).click();
    await sleep(2200); await tick(a, 1); await finish(a); await a.open('dashboard.html', 1300);
    ok('and moves on after it', /Day 3 .*Arms/.test(await hero(a)), true);
    const b = await phone(c, ET('03', '19:00')); await b.open('dashboard.html', 2200);
    ok('the other phone agrees', /Day 3 .*Arms/.test(await hero(b)), true);
    ok('two days trained, on both', [await streak(a), await streak(b)], ['2-workout streak', '2-workout streak']);
  },
  // Total audit F-034: answering "How did that feel?" saved the last set again
  // from scratch, so a hold's seconds became reps (60 lb x 45 counted as 2,700 lb
  // lifted) and a new best lost its mark. A page that refreshed from the cloud
  // lost the mark with no answer at all.
  async effort() {
    const key = (st, re) => Object.keys(st || {}).find((k) => re.test(k));
    const last = async (re) => { const st = await a.get('mc_setlog_v1'), sets = st[key(st, re)][0].sets; return sets[Object.keys(sets).sort((x, y) => x - y).pop()]; };
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a, 'ss'); await a.open('cat-strength.html?day=arms_forearms&week=5', 2000);
    const skip = a.page.getByText('Skip, use the full program');
    if (await skip.count() && await skip.first().isVisible()) { await skip.first().click(); await sleep(1200); }
    const hold = await a.page.evaluate(() => [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip')).findIndex((c) => /DB Holds/.test(c.innerText)));
    ok('a timed hold is on the page', hold >= 0, true);
    if (hold >= 0) {
      await fill(a, hold, '60', '45');
      const before = await last(/holds$/);
      ok('the hold is kept in seconds', [before.w, before.r, before.u], ['60', '45', 'sec']);
      await feel(a, hold, 'F');
      const after = await last(/holds$/);
      ok('an answer adds the answer and changes nothing else', after, Object.assign({}, before, { rpe: 'F' }));
      await feel(a, hold, 'F');
      ok('taking the answer back leaves the set as it was', await last(/holds$/), before);
      await feel(a, hold, '7'); await push(a); await finish(a);
      const w = (await a.get('mc_workout_log_v1'))[0], set = w.sets.filter((x) => /holds/i.test(x.name || x.key || '')).pop();
      ok('the finished workout has 45 seconds, not 45 reps', [set.reps || '', String(set.time || '')], ['', '45 sec']);
    }
    // A new best, then an answer, then a refresh.
    const d = await phone(new FakeCloud(), ET('02'));
    await start(d); await d.open('mm-p1.html?day=1', 1500); await fill(d, 0, '50', '8'); await finish(d);
    await d.at(ET('09')); await d.open('mm-p1.html?day=1', 1800); await fill(d, 0, ['50', '50', '50', '50', '60'].slice(-(await setsOf(d, 0))), '8');
    const marks = () => d.page.evaluate(() => document.querySelectorAll('.mcl-pr-line').length);
    const m0 = await marks();
    ok('beating last week marks a new best', m0 > 0, true);
    const bests = async () => { const st = await d.get('mc_setlog_v1'); return Object.values(st).reduce((n, l) => n + Object.values((l[0] || {}).sets || {}).filter((x) => x.pr != null).length, 0); };
    const n0 = await bests();
    await feel(d, 0, '7');
    ok('the answer keeps the mark', [await marks(), n0 > 0, await bests()], [m0, true, n0]);
    await push(d); await d.open('mm-p1.html?day=1', 3500);
    ok('and so does a refresh from the cloud', [await marks(), await bests()], [m0, n0]);
  },
  // Total audit F-027: notes, order, tempo and added drop sets were one value per
  // page, so two phones that each changed a different lift kept one phone's work.
  async notes() {
    const c = new FakeCloud(), a = await phone(c, ET('02')), b = await phone(c, ET('02', '18:05'));
    const set = (d, k, page, name, v) => d.page.evaluate(([k, page, name, v]) => {
      const o = JSON.parse(localStorage.getItem(k) || '{}'); o[page] = o[page] || {};
      if (v == null) delete o[page][name]; else o[page][name] = v; localStorage.setItem(k, JSON.stringify(o));
    }, [k, page, name, v]);
    const KEYS = { mc_ex_notes: ['seat 4', 'elbows in'], mc_ex_tempo: ['3:0:1:0', '4:0:1:0'], mc_ex_order: [['x', 'y'], ['q', 'p']], mc_personal_intensifiers: [{ drop: { on: 1 } }, { cluster: { on: 1, reps: '5/5/5' } }] };
    await start(a); await a.open('dashboard.html', 1500); await b.open('dashboard.html', 1500);
    for (const k in KEYS) { await set(a, k, 'mm-p1', 'Old lift', KEYS[k][0]); }
    await push(a); await b.open('dashboard.html', 2000);
    // Now both change the same page before either has seen the other.
    for (const k in KEYS) {
      await set(a, k, 'mm-p1', 'Lift one', KEYS[k][0]);
      await set(b, k, 'mm-p1', 'Lift two', KEYS[k][1]);
      await set(b, k, 'mm-p1', 'Old lift', null);
    }
    await push(a); await push(b);
    await a.open('dashboard.html', 2200); await b.open('dashboard.html', 2200); await a.open('dashboard.html', 1800);
    for (const k in KEYS) {
      const want = { 'Lift one': KEYS[k][0], 'Lift two': KEYS[k][1] }, sorted = (o) => o && Object.fromEntries(Object.entries(o).sort());
      ok(k + ': both phones keep both changes, and what one removed stays removed',
        [sorted((await a.get(k))['mm-p1']), sorted((await b.get(k))['mm-p1']), sorted(c.store(k)['mm-p1'])], [want, want, want]);
    }
  },
  // Leaving an account: a phone asked to remove everything removes everything, and
  // never something the account does not have yet.
  async signout() {
    const c = new FakeCloud(), a = await phone(c, ET('02'));
    await start(a); await a.open('mm-p1.html?day=1', 1500); await tick(a, 3); await finish(a);
    const done = async (d) => ((await d.get('mc_workout_log_v1')) || []).length;
    // Forty more stores, to check the sweep is complete.
    await a.open('dashboard.html', 1500);
    await a.page.evaluate(() => { for (let i = 0; i < 40; i++) localStorage.setItem('mc_probe_' + (i * 7919 % 101) + '_' + i, 'MARK'); });
    await a.at(ET('03')); await a.open('dashboard.html', 1500); a.signal = false;
    await a.open('mm-p1.html?day=2', 1800); await tick(a, 2); await finish(a); await sleep(3000);   // Finish waits up to 2.5 s for the other phone's sets

    const leave = async (d, label) => {
      await d.page.evaluate(() => MC_ACCOUNT.open());
      await sleep(700); await d.page.locator('#acctSignout').click(); await sleep(500);
      await d.page.getByRole('button', { name: label }).click(); await sleep(2500);
    };
    await a.open('dashboard.html', 1500);
    ok('two workouts on the phone, one in the account', [await done(a), (c.store('mc_workout_log_v1') || []).length], [2, 1]);
    await leave(a, 'Remove from phone');
    ok('with no signal, nothing is removed', await done(a), 2);
    ok('and it says why', /hasn.t reached|haven.t reached/.test(await a.page.evaluate(() => document.body.innerText)), true);
    a.signal = true;
    await a.open('dashboard.html', 2500); await push(a);
    await leave(a, 'Remove from phone');
    ok('with a signal, the account has both workouts first', (c.store('mc_workout_log_v1') || []).length, 2);
    const left = await a.page.evaluate(() => Object.keys(localStorage).filter((k) => /^mc_/.test(k) && (localStorage[k] === 'MARK' || /workout_log|setlog|session|summary|program_progress/.test(k)) && !/^(\[\]|\{\}|null)?$/.test(localStorage[k])));
    ok('and nothing of theirs is left on the phone', left, []);
  },
};

(async () => {
  browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const names = Object.keys(CASES).filter((k) => !only || k === only);
  const worker = async () => {
    while (names.length) {
      const k = names.shift();
      try { await CASES[k](); } catch (e) { fail++; console.error('  ✗ ' + k + ' stopped: ' + e.message.split('\n')[0]); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
  console.log(fail ? 'test-mc-rehearsal: ' + fail + ' FAILED of ' + (pass + fail) : 'test-mc-rehearsal: all ' + pass + ' checks passed');
  process.exit(fail ? 1 : 0);
})();
