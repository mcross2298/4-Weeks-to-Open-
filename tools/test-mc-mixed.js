#!/usr/bin/env node
'use strict';
/* test-mc-mixed.js: random workouts, on one phone and on two (total audit G-H, G-I).

     node tools/test-mc-mixed.js <baseUrl> [--seeds 1-12] [--steps 24] [--self-test] [--known]

   Every other journey does things in an order somebody thought of. This one logs sets,
   takes them back, changes them, reloads, leaves and returns, loses the signal, kills the
   app and swaps phones in an order nobody chose. Beside the app it keeps its own list of
   what the athlete did, and after every step the screen has to agree with that list: no set
   lost, none doubled, every weight and count as typed. When both phones have been online
   the two screens and the cloud have to agree as well, and Finish has to save exactly that
   list, once. The later of two changes to the same set is the one that counts.

   Known faults this test found and leaves out until the owner decides (KNOWN below). They are
   printed on every run, and --known puts them back in, so a fix is proved by turning that on.

   A failure prints its seed and its steps, so it can be run again. It uses the app's real
   sync code against tools/fake-cloud.js. It is Chromium, not a phone. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const args = process.argv.slice(2), base = (args[0] || '').replace(/\/$/, '');
if (!/^http/.test(base)) { console.error('usage: node tools/test-mc-mixed.js <baseUrl> [--seeds 1-12] [--steps 24] [--self-test]'); process.exit(2); }
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [from, to] = String(opt('seeds', '1-12')).split('-').map(Number), STEPS = +opt('steps', 24), LOUD = args.includes('--loud');
const ALL = args.includes('--known');
const KNOWN = [
  'F-047 a set taken back on the phone that did not log it stays ticked on the phone that did',
  'F-048 a set taken back in the first 1.3 seconds after a workout opens can come back ticked',
  'F-049 a second phone can finish one workout as two (Modality Matrix, High-Volume, Strength & Supersets, Built to Last)',
  'F-050 the same set logged on two phones with no signal keeps two different answers',
  'F-051 with sets logged in one Project Muscle Confusion workout, the menu opens that one whatever is tapped',
  'F-052 a set corrected on one phone is missing from the workout when the other phone finishes it'
];
const WAIT = ALL ? 1100 : 1700;
// Copies of the app with one line broken, to prove this test sees it (--self-test).
const FAULTS = [
  { name: 'a set taken back is never recorded', seed: 1, find: '    recordUntick(rec);', put: '', and: [/function unsave\(exId, sn\) \{/, 'function unsave(exId, sn) { return;'] },
  { name: 'every set is saved with 8 reps', seed: 3, find: 'var entry = { w: w, r: r };', put: "var entry = { w: w, r: '8' };" },
  { name: 'a set taken back stays in the cloud', seed: 1, find: 'MC_SB.unlogSet({', put: '(function () {})({' },
  { name: 'two phones: one phone’s sets never leave it', seed: 8, find: "'mc_setlog_v1':          'setlog',", put: '', rows: true },
  { name: 'Finish leaves a set out', seed: 7, find: 'g.sets.push(e);', put: 'if (g.sets.length !== 1) g.sets.push(e);' }
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// One page of each kind of workout screen.
const PAGES = [
  { prog: 'mm', url: 'mm-p1.html?day=1', other: 'mm-p1.html?day=2' },
  { prog: 'mc', url: 'mc-s1-back.html?w=1', other: 'mc-s1-legs.html?w=1' },
  { prog: 'ss', url: 'cat-strength.html?day=legs&week=1', other: 'cat-strength.html?day=chest&week=1' },
  { prog: 'ks', url: 'iron-engine.html?week=1&day=1', other: 'iron-engine.html?week=1&day=2' },
  { prog: 'hv', url: 'hv-block.html?day=1', other: 'hv-block.html?day=2' },
  { prog: 'btl', url: 'btl-block.html?week=1&day=1', other: 'btl-block.html?week=1&day=2' },
  { prog: 'pmc', url: 'pmc-workout.html#split1_chest-w1', other: 'pmc-workout.html#split1_legs-w1' }
];
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const CARDS = '.ex-card,.ss-ex,.ex-item';
// What the screen says: every ticked set, by lift and set number, with its boxes.
const LOOK = (sel) => {
  const out = {}, lifts = [];
  [...document.querySelectorAll(sel)].filter((c) => c.querySelector('.mcl-strip')).forEach((c, i) => {
    if (c.offsetParent === null && !c.classList.contains('mcl-folded') && !document.querySelector('.mcf-cur')) return;   // a finished lift folds away
    if (window.MCSetlogUtil && MCSetlogUtil.ensureRowsBuilt) MCSetlogUtil.ensureRowsBuilt(c);
    const rows = [...c.querySelectorAll('.mcl-wrap .mcl-row')].filter((r) => r.querySelector('.mcl-ck'));
    lifts.push([i, rows.length]);
    rows.forEach((r, n) => { if (r.querySelector('.mcl-ck').classList.contains('done')) out[i + ':' + n] = [...r.querySelectorAll('input')].map((e) => e.value).join('x'); });
  });
  return { out, lifts };
};
const ACT = async ([sel, i, n, w, r, want]) => {
  const c = [...document.querySelectorAll(sel)].filter((x) => x.querySelector('.mcl-strip'))[i], wrap = c.querySelector('.mcl-wrap');
  if (!wrap || !wrap.classList.contains('open')) { c.querySelector('.mcl-strip').click(); await new Promise((z) => setTimeout(z, 80)); }
  const row = [...c.querySelectorAll('.mcl-wrap .mcl-row')].filter((x) => x.querySelector('.mcl-ck'))[n], ck = row.querySelector('.mcl-ck');
  if (want) [...row.querySelectorAll('input')].forEach((e, k) => { e.value = k ? r : (row.querySelector('.mcl-w') === e ? w : r); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  const said = [...row.querySelectorAll('input')].map((e) => e.value).join('x');
  if (ck.classList.contains('done') !== want) ck.click();
  await new Promise((z) => setTimeout(z, 220));
  const ask = document.querySelector('[data-mcsh-ok]'); if (ask) { ask.click(); await new Promise((z) => setTimeout(z, 220)); }
  return said;
};

async function run(browser, seed, fault) {
  let planted = 0;
  const rand = rng(seed * 7919), pick = (a) => a[Math.floor(rand() * a.length)], two = seed % 2 === 0, P = PAGES[seed % PAGES.length];
  const cloud = new FakeCloud(), steps = [], bad = [];
  const mk = async (name) => { const d = await cloud.device(browser, { base, at: '2026-11-10T18:00:00-05:00', seed: { mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) } }); d.name = name;
    if (fault) await d.ctx.route(/\.js(\?|$)/, async (route) => {
      const file = path.join(__dirname, '..', path.basename(new URL(route.request().url()).pathname));
      if (!fs.existsSync(file)) return route.fallback();
      const was = fs.readFileSync(file, 'utf8'); let now = was.split(fault.find).join(fault.put); if (fault.and && now !== was) now = now.replace(fault.and[0], fault.and[1]);
      if (now === was) return route.fallback();
      planted++; await route.fulfill({ contentType: 'text/javascript', body: now });
    });
    return d; };
  const A = await mk('A'), B = two ? await mk('B') : null, all = B ? [A, B] : [A];
  // What the athlete did. Each phone knows its own changes and, after a sync, the other's.
  let clock = 0; const known = new Map(all.map((d) => [d, new Map()]));
  const tickers = {};   // which phones ever logged a set
  const put = (d, k, v) => { known.get(d).set(k, { v, t: ++clock }); if (v !== null) (tickers[k] = tickers[k] || new Set()).add(d); };
  const want = (d) => Object.fromEntries([...known.get(d)].filter(([, x]) => x.v !== null).map(([k, x]) => [k, x.v]).sort());
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort());
  const look = (d) => d.page.evaluate(LOOK, CARDS);
  const differ = (got, w) => { const g = sorted(got); return JSON.stringify(g) === JSON.stringify(w) ? '' : [...new Set(Object.keys(g).concat(Object.keys(w)))].filter((k) => g[k] !== w[k]).map((k) => 'set ' + k + ': screen ' + (g[k] || 'not ticked') + ', done ' + (w[k] || 'not ticked')).join('; '); };
  const check = async (d, why) => {
    let x = ''; for (let i = 0; i < 12; i++) { x = differ((await look(d)).out, want(d)); if (!x) return true; await sleep(250); }
    bad.push('phone ' + d.name + ' after "' + why + '": ' + x); return false;
  };
  const open = async (d) => { if (!ALL && two) await d.open('dashboard.html', 700); else await d.open('manifest.json', 0); await d.open(P.url, WAIT); };
  const learn = () => { const m = new Map(); all.forEach((d) => known.get(d).forEach((x, k) => { if (!m.has(k) || m.get(k).t < x.t) m.set(k, x); })); all.forEach((d) => known.set(d, new Map(m))); };
  const push = async (d) => { await d.page.evaluate(() => MC_SYNC.push()); await sleep(350); };
  const sync = async () => {
    all.forEach((d) => { d.signal = true; });
    for (const d of all.concat(all)) { await open(d); await push(d); }
    await open(A); learn();
  };
  const note = (d, t) => { steps.push(d.name + ' ' + t); if (LOUD) console.log(seed, d.name, t); };

  await A.open('dashboard.html');
  await A.page.evaluate((id) => { openProgSelect(); selectProg(id); confirmProg(); }, P.prog); await sleep(400); await push(A);
  if (B) await B.open('dashboard.html');
  for (const d of all) await open(d);
  const lifts = (await look(A)).lifts.filter((x) => x[1]);
  if (lifts.length < 3) bad.push('only ' + lifts.length + ' lifts were found on ' + P.url);

  const DO = {
    async log(d) { const [i, n] = pick(lifts), k = pick([...Array(n).keys()]), w = 20 + 5 * Math.floor(rand() * 40), r = 4 + Math.floor(rand() * 12); if (want(d)[i + ':' + k]) return DO.undo(d);
      if (!ALL && all.some((o) => want(o)[i + ':' + k])) return;
      note(d, 'logs lift ' + i + ' set ' + k + ' at ' + w + ' x ' + r); put(d, i + ':' + k, await d.page.evaluate(ACT, [CARDS, i, k, String(w), String(r), true])); },
    async undo(d) { const k = pick(Object.keys(want(d)).filter((x) => ALL || [...tickers[x]].every((o) => o === d))); if (!k) return; const [i, n] = k.split(':').map(Number); note(d, 'takes back lift ' + i + ' set ' + n); await d.page.evaluate(ACT, [CARDS, i, n, '', '', false]); put(d, k, null); },
    async change(d) { const k = pick(Object.keys(want(d)).filter((x) => ALL || all.every((o) => o === d || !known.get(o).has(x)))); if (!k) return; const [i, n] = k.split(':').map(Number), w = 20 + 5 * Math.floor(rand() * 40); note(d, 'changes lift ' + i + ' set ' + n + ' to ' + w + ' x 7');
      await d.page.evaluate(ACT, [CARDS, i, n, '', '', false]); put(d, k, await d.page.evaluate(ACT, [CARDS, i, n, String(w), '7', true])); },
    async reload(d) { note(d, 'reloads'); await d.page.reload({ waitUntil: 'load' }); await sleep(WAIT); },
    async leave(d) { note(d, 'opens Home and comes back'); await d.open('dashboard.html', 700); await open(d); },
    async history(d) { note(d, 'opens History and comes back'); await d.open('workout-logs.html', 600); await open(d); },
    async other(d) { if (!ALL && P.prog === 'pmc') return; note(d, 'looks at another day and comes back'); await d.open('manifest.json', 0); await d.open(P.other, 700); const x = (await look(d)).out; if (Object.keys(x).length) bad.push('the other day shows ticked sets: ' + JSON.stringify(x)); await open(d); },
    async signal(d) { d.signal = !d.signal; note(d, d.signal ? 'gets the signal back' : 'loses the signal'); },
    async kill(d) { note(d, 'has the app killed'); await sleep(1600); await d.kill(); await open(d); },
    async sync() { note(A, 'and the other phone sync'); await sync(); for (const d of all) await check(d, 'both synced'); }
  };
  const bag = ['log', 'log', 'log', 'log', 'log', 'log', 'undo', 'change', 'change', 'reload', 'leave', 'history', 'other', 'signal', 'kill'].concat(two ? ['sync', 'sync'] : []);
  // A phone that pulls in the middle learns the other's sets on its own, which is right but
  // cannot be foretold; so the phones only hear of each other at a sync.
  const hush = (d) => { if (two) d.signal = false; };
  all.forEach(hush);
  for (let s = 0; s < STEPS && !bad.length; s++) {
    const a = pick(two ? bag.filter((x) => x !== 'signal') : bag), d = pick(all);
    await DO[a](d);
    if (a === 'sync') all.forEach(hush);
    if (!bad.length) await check(d, steps[steps.length - 1] || a);
  }
  if (!bad.length) {
    await sync(); for (const d of all) await check(d, 'the last sync');
    const w = want(A), n = Object.keys(w).length;
    if (!n) await DO.log(A), await sync();
    const done = Object.keys(want(A)).length, d = pick(all);
    const rows = await (async () => { for (let i = 0; i < 20; i++) { if (cloud.rows.length === done) break; await sleep(250); } return cloud.rows.length; })();
    if (rows !== done) bad.push('the cloud holds ' + rows + ' sets, ' + done + ' were done');
    note(d, 'finishes');
    await d.page.evaluate(() => _FW.confirm()); await sleep(600);
    await d.page.evaluate(() => { const b = document.querySelector('#fwRecapSave,.fw-confirm'); const ask = document.querySelector('[data-mcsh-ok]'); if (ask) ask.click(); return !!b; }); await sleep(500); await push(d);
    const log = (await d.get('mc_workout_log_v1')) || [], sets = [].concat(...log.map((l) => l.sets)), halves = !ALL && two && /^(mm|hv|ss|btl)$/.test(P.prog);
    if (log.length !== 1 && !halves) bad.push(log.length + ' workouts in History, 1 was done');
    else if (sets.length !== done) bad.push('the finished workout has ' + sets.length + ' sets, ' + done + ' were done');
    for (const o of all) { await o.open('dashboard.html', 900); const l = (await o.get('mc_workout_log_v1')) || []; if (l.length !== log.length) bad.push('phone ' + o.name + ' has ' + l.length + ' workouts after the finish'); }
  }
  all.forEach((d) => d.errors.forEach((e) => bad.push('page error on ' + d.name + ': ' + e)));
  for (const d of all) await d.ctx.close();
  return { seed, page: P.url, two, steps, bad, planted };
}

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const self = args.includes('--self-test'), jobs = self ? FAULTS.map((f) => [f.seed, f]) : Array.from({ length: to - from + 1 }, (_, i) => [from + i]), count = jobs.length, res = [];
  await Promise.all(Array.from({ length: +process.env.MIXED_WORKERS || 4 }, async () => { while (jobs.length) { const [s, f] = jobs.shift(); let r; try { r = await run(browser, s, f); } catch (e) { r = { seed: s, bad: ['stopped: ' + e.message.split('\n')[0]], steps: [], stopped: true }; } r.f = f; res.push(r); } }));
  await browser.close();
  if (self) {
    const caught = res.filter((r) => r.planted && r.bad.length && !r.stopped);
    res.forEach((r) => console.log((caught.includes(r) ? '  caught: ' : '  ✗ ' + (r.planted ? 'MISSED: ' : 'NEVER PLANTED: ')) + r.f.name + (r.bad.length ? ' (' + r.bad[0].slice(0, 110) + ')' : '')));
    console.log('mixed actions self-test: ' + caught.length + ' of ' + FAULTS.length + ' planted faults caught'); process.exit(caught.length === FAULTS.length ? 0 : 1);
  }
  const wrong = res.filter((r) => r.bad.length), n = res.reduce((t, r) => t + r.steps.length, 0);
  wrong.forEach((r) => { console.error('  ✗ seed ' + r.seed + ' on ' + r.page + (r.two ? ', two phones' : '')); r.bad.slice(0, 4).forEach((b) => console.error('      ' + b)); console.error('      steps: ' + r.steps.slice(-14).join(' > ')); });
  if (!ALL) KNOWN.forEach((k) => console.log('  left out, not fixed yet: ' + k));
  console.log('mixed actions: ' + (res.length - wrong.length) + ' of ' + count + ' workouts came out as done (' + n + ' steps, ' + res.filter((r) => r.two).length + ' on two phones, ' + new Set(res.map((r) => r.page)).size + ' programs)');
  if (n < count * 4) { console.error('  ✗ too few steps were taken for this to mean anything'); process.exit(1); }
  process.exit(wrong.length || res.length !== count ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
