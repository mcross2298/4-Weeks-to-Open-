#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-pmc-data.js: Project Muscle Confusion, held to the owner's approved
   revision (project-muscle-confusion-revision-roadmap.md)
   --------------------------------------------------------------------------
   Runs the real pmc-revision.js over pmc-data.js, as an athlete and as the
   owner on Original. Every difference from the frozen original has to be
   approved.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const SL = require('../mc-setlog.js');

let failed = 0;
function check(name, ok, got) {
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), got);

function load(store, files) {
  const win = {}, on = {};
  const ctx = { window: win, console, Date, document: { addEventListener(t, f) { (on[t] = on[t] || []).push(f); }, querySelector: () => null },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem(k, v) { store[k] = v; } } };
  vm.createContext(ctx);
  (files || ['mc-program-version.js', 'pmc-s7-data.js', 'pmc-data.js', 'mc-log-read.js', 'pmc-revision.js']).forEach(f => vm.runInContext(read(f), ctx));
  win.fire = (t, e) => (on[t] || []).forEach(f => f(e));
  return win;
}
const D = w => w.MC_PMC_DATA;
const std = w => Object.keys(D(w).splits).filter(id => D(w).splits[id].type === 'standard');
const sides = ex => (ex.type === 'superset' ? [['a', ex.a], ['b', ex.b]] : [['', ex]]);
const wk = (w, id, k) => D(w).getWeekData(D(w).splits[id], k).exercises;
// Every lift as shown: 'id|week|slot|side' -> lift
const lifts = w => {
  const o = {};
  std(w).forEach(id => [1, 2, 3, 4].forEach(k => wk(w, id, k).forEach((ex, i) => sides(ex).forEach(s => {
    o[[id, k, i, s[0]].join('|')] = Object.assign({}, s[1], { shown: ex.rest || '' });
  }))));
  return o;
};
const diff = (a, b, f) => Object.keys(a).filter(k => !b[k] || JSON.stringify(a[k][f]) !== JSON.stringify(b[k][f]));

const V = '{"pmc":"original"}';
const wasWin = load({}, ['docs/claude/originals/project-muscle-confusion-original.js']);
const oriWin = load({ mc_program_version_v1: V, mc_pm_owner_seen: '1' });
const revWin = load({ mc_program_version_v1: V });                       // an athlete: the choice is ignored
check('the owner can train the original', !oriWin.MC_PMC_REVISION.revised);
check('an athlete always gets Revised', revWin.MC_PMC_REVISION.revised);
const was = lifts(wasWin), ori = lifts(oriWin), rev = lifts(revWin), R = revWin.MC_PMC_REVISION, P = D(revWin);

// ---- fixes, in both versions ----
[oriWin, revWin].forEach((w, v) => {
  check('Split 2 day 4 is named for its lifts, version ' + v, D(w).splits.split2_cst.title === 'Chest, Shoulders & Tris');
  const l = lifts(w);
  Object.keys(l).forEach(k => {
    const x = l[k], n = +k.split('|')[1], b = x.badges || [];
    if (n > 2 && D(w).isBig(x.name)) check('a big barbell lift never rotates to max reps or 20s ' + v + ' ' + k, !/AMRAP|×20/.test(x.sets), x);
    if (/^(21s|15s)/.test(x.name)) check('a named method keeps its reps ' + v + ' ' + k, x.sets === (/^21s/.test(x.name) ? '4x21' : '4x15'), x.sets);
    check('AMRAP states its sets ' + v + ' ' + k, x.sets !== 'AMRAP');
    if (b.indexOf('tb-minrest') >= 0) check('a 20 sec rest lift rests 20 sec ' + v + ' ' + k, x.shown === '20 sec', x.shown);
    if (/^5×15/.test(x.sets)) check('the note agrees with the reps ' + v + ' ' + k, !/\b20\+? reps/.test(x.note), x.note);
    if (/each/.test((l[k.replace(/\|[34]\|/, m => '|' + (m[1] - 2) + '|')] || {}).sets || '')) check('one leg at a time survives the rotation ' + v + ' ' + k, /each/.test(x.sets), x.sets);
  });
});
// Supermans train the lower back, so they left the shoulder day (tools/test-day-muscles.js).
const named = diff(was, ori, 'name'), tagged = named.filter(k => /COMPOUND SUB/.test(was[k].name));
same('fixes rename one lift', named.filter(k => tagged.indexOf(k) < 0), ['split4_shoulders|1|2|b', 'split4_shoulders|3|2|b']);
check('and take [COMPOUND SUB] off four more', tagged.length === 8 && tagged.every(k => was[k].name.replace(/ \[COMPOUND SUB\](\*\*)/, '$1').replace(/^(Goblet Squat \(cannonball\))\*\*$/, '$1') === ori[k].name) && !Object.keys(ori).some(k => /COMPOUND/.test(ori[k].name)), tagged);
check('fixes leave weeks 1 and 2 alone but for one typo', diff(was, ori, 'sets').filter(k => /^\w+\|[12]\|/.test(k)).join() === 'split1_leghams|1|5|', diff(was, ori, 'sets').filter(k => /^\w+\|[12]\|/.test(k)));

// ---- the anchors ----
const HEAVY = ['10,8,8,6,6', '8,8,6,6,5', '8,6,5,5,4', '6,5,4,3,3'], ARMS = ['12,10,10,8,8', '10,10,8,8,6', '10,8,8,6,6', '8,8,6,6,6'];
const ARM_DAYS = ['split1_bistris', 'split4_bistris', 'split6_deltsarms'], LIFT = {};
same('27 lifting workouts', std(revWin).length, 27);
std(revWin).forEach(id => [1, 2, 3, 4].forEach(k => {
  const a = [], list = wk(revWin, id, k);
  list.forEach((ex, i) => { check('numbered in order ' + id + k, ex.num === i + 1); sides(ex).forEach(s => { if (s[1].anchor) a.push([s[1], ex, i]); }); });
  check('one anchor in ' + id + ' week ' + k, a.length === 1, a.length);
  if (!a[0]) return;
  LIFT[id] = LIFT[id] || a[0][0].name;
  check('the same anchor all 4 weeks ' + id + ' ' + k, a[0][0].name === LIFT[id], a[0][0].name);
  same('anchor reps ' + id + ' ' + k, a[0][0].sets, (ARM_DAYS.indexOf(id) >= 0 ? ARMS : HEAVY)[k - 1]);
  check('anchor rests 2 min ' + id + ' ' + k, a[0][1].rest === '120 sec', a[0][1].rest);
  check('anchor never drops ' + id, !/drop/.test(a[0][0].sets));
  check('the anchor is on the card once ' + id + ' ' + k, list.filter(ex => sides(ex).some(s => s[1].name === LIFT[id])).length === 1);
  if (k < 3) check('week ' + k + ' and ' + (k + 2) + ' share their lifts ' + id, list.map(ex => sides(ex).map(s => s[1].name)).join() === wk(revWin, id, k + 2).map(ex => sides(ex).map(s => s[1].name)).join());
}));
// Expert does the heavy anchor first (flagship-strength-roadmap.md); arm days keep their order.
std(revWin).forEach(id => [1, 2, 3, 4].forEach(k => {
  const at = wk(revWin, id, k).findIndex(ex => sides(ex).some(s => s[1].anchor));
  if (ARM_DAYS.indexOf(id) < 0) check('the anchor comes first ' + id + ' ' + k, at === 0, at);
  else check('the arm anchor stays where it was ' + id + ' ' + k, at === R.ANCHORS[id][k % 2 ? 'w1' : 'w2'], at);
}));
same('the odd ones the owner picked', [LIFT.split3_back, LIFT.split4_shoulders, LIFT.split4_legs2], ['Barbell Row', 'Barbell or DB Shoulder Press', 'Barbell Squat (neutral stance)']);

// ---- nothing is cut, and every new lift is an approved one ----
// Slots move when an anchor does, so compare each workout's lifts as a list.
const names = (w, id, k) => wk(w, id, k).reduce((a, ex) => a.concat(sides(ex).map(s => s[1].name)), []);
const NEW = Object.keys(R.LIFT).map(k => R.LIFT[k][0]);
const picks = (id, k) => Object.keys(R.PICKS[id] || {}).filter(x => +x[0] === k).map(x => R.PICKS[id][x]);
let swapped = 0;
std(revWin).forEach(id => [1, 2].forEach(k => {
  const a = names(oriWin, id, k), b = names(revWin, id, k), nSwap = Object.keys(R.SWAPS[id] || {}).filter(x => +x[0] === k).length;
  swapped += nSwap;
  same('lift count ' + id + ' ' + k, b.length, a.length + (id === 'split4_shoulders' && k === 1 ? 1 : 0));
  const added = b.slice(); a.forEach(n => { const i = added.indexOf(n); if (i >= 0) added.splice(i, 1); });
  added.forEach(n => check('approved lift ' + id + ' ' + k, n === LIFT[id] || NEW.indexOf(n) >= 0 || picks(id, k).indexOf(n) >= 0 || (id === 'split2_cst' && n === 'Machine Shoulder Press'), n));
  check('only the approved swaps ' + id + ' ' + k, added.length <= nSwap + picks(id, k).length + 2, added);
}));
same('28 superset lifts change', swapped, 28);
same("the owner's picks (flagship-titles-roadmap.md, phase 4)", R.PICKS, {
  split1_legs: { '1|2': 'Seated Hamstring Curl', '2|1': 'DB Sumo Goblet Squat', '2|3': 'Quad Extensions' },
  split1_bistris: { '1|6': 'DB Hammer Curls' },
  split5_legs: { '2|4': 'Seated Hamstring Curl' },
  split6_backtraps: { '1|5|b': 'Close Grip Lat Pulldowns', '2|5|b': 'Close Grip Lat Pulldowns' }
});
same('two drops to failure, week 4 only', [1, 2, 3, 4].map(k => wk(revWin, 'split1_legs', k).filter(ex => ex.sets === '12,10,8 drop AMRAP, AMRAP').map(ex => ex.name).join()), ['', '', '', 'Quad Extensions']);
[1, 2].forEach(k => check('a shoulder press on the shoulder day ' + k, names(revWin, 'split2_cst', k).indexOf('Machine Shoulder Press') === 3 && names(revWin, 'split2_cst', k).indexOf('Incline Machine Press') < 0));
Object.keys(R.SWAPS).forEach(id => Object.keys(R.SWAPS[id]).forEach(at => {
  const [k, i, s] = at.split('|'), before = ori[[id, k, i, s].join('|')], i2 = wk(revWin, id, +k).findIndex(ex => ex.type === 'superset' && ex[s].name === R.LIFT[R.SWAPS[id][at]][0]);
  check('the swap is there ' + id + ' ' + at, i2 >= 0);
  if (i2 >= 0) check('a swap keeps sets and reps ' + id + ' ' + at, wk(revWin, id, +k)[i2][s].sets === before.sets && !/undefined/.test(wk(revWin, id, +k)[i2][s].note));
}));

// ---- the smart rotation, rests, notes ----
const ANCHOR_REST = {};
Object.keys(rev).forEach(k => { if (rev[k].anchor) ANCHOR_REST[k.split('|').slice(0, 3).join('|')] = 1; });
Object.keys(rev).forEach(k => {
  const x = rev[k], [id, w, , side] = k.split('|'), low = Math.min.apply(null, (x.sets.replace(/ @.*| drop.*/g, '').replace(/^\d+[×x]/, '').match(/\d+/g) || [99]).map(Number));
  if (+w > 2 && P.isSmall(x.name) && !x.anchor) check('a small lift stays at 8 or more ' + k, low >= 8, x.sets);
  const rest = x.badges.indexOf('tb-minrest') >= 0 ? '20 sec' : ANCHOR_REST[k.split('|').slice(0, 3).join('|')] ? '120 sec' : side ? '90 sec' : '75 sec';
  check('rest ' + k, x.shown === rest, x.shown);
  if (x.badges.indexOf('tb-tempo') >= 0) check('tempo says go lighter ' + k, /lighter weight/.test(x.note), x.note);
  if (/drop/.test(x.sets) && /Bench$|Bench \(1\.5/.test(x.name) && /Barbell/.test(x.name)) check('no plate stripping ' + k, /no plate stripping/.test(x.note), x.note);
  if (x.name === 'Walking Lunges') check('lunges are optional and bodyweight ' + k, x.badges.join() === 'tb-optional' && /bodyweight only/.test(x.note) && x.sets === '100–200 reps');
  const n = SL.setCount(SL.stripDrop(x.sets));
  check('the logger reads ' + k, n >= 1 && n <= 8 || x.name === 'Walking Lunges', x.sets);
  check('no lift is described as itself ' + k, !/was (.+) → \1$/.test(x.note), x.note);
});
Object.keys(ori).filter(k => /failure/.test(ori[k].sets)).forEach(k => {
  const id = k.split('|')[0];
  [1, 2, 3, 4].forEach(w => { if (names(revWin, id, w).indexOf(ori[k].name) >= 0) check('sets to failure stay ' + id + ' ' + w, wk(revWin, id, w).some(ex => sides(ex).some(s => s[1].name === ori[k].name && /failure/.test(s[1].sets)))); });
});
['split6_chest', 'split6_deltsarms', 'split6_legs', 'split6_backtraps'].forEach(id => {
  same('Split 6 week 2 keeps every lift ' + id, names(revWin, id, 2), names(revWin, id, 1));
  wk(revWin, id, 1).forEach((ex, i) => sides(ex).forEach(s => {
    const y = wk(revWin, id, 2)[i]; const z = s[0] ? y[s[0]] : y;
    if (!z.anchor && !/failure/.test(z.sets)) check('and changes its style ' + id + ' ' + z.name, z.sets !== s[1].sets, z.sets);
  }));
});

// ---- Split 7 ----
same('three rounds, every lift', [revWin.PMC_S7.rounds, revWin.PMC_S7.giants.reduce((n, g) => n + g.exercises.length, 0)], [3, 24]);
same('Split 7 rows with dumbbells, not at a second cable (ALL-008)', [oriWin, revWin].map(w => w.PMC_S7.giants[2].exercises[3].name), ['Wide Grip Cable Rows', 'Wide DB Row']);
same('five on Original', oriWin.PMC_S7.rounds, 5);

// ---- the Chaos card ----
let differ = 0, tries = 0;
std(revWin).forEach(id => [1, 2, 3, 4].forEach(k => {
  const plain = wk(revWin, id, k), hand = l => l.reduce((a, ex) => a.concat(sides(ex).map(s => (s[1].badges || []).filter(P.isBase)[0])), []).sort().join();
  for (let seed = 1; seed < 40; seed++) {
    const d = R.deal(plain, seed); tries++;
    if (JSON.stringify(d) !== JSON.stringify(plain)) differ++;
    d.forEach((ex, i) => sides(ex).forEach(s => {
      const x = s[1], y = s[0] ? plain[i][s[0]] : plain[i];
      check('the shuffle moves no lift ' + id, x.name === y.name);
      if (y.anchor) check('the shuffle leaves the anchor alone ' + id, x.sets === y.sets);
      if (x.sets === y.sets) return;
      check('same number of sets ' + id + ' ' + x.name, SL.setCount(SL.stripDrop(x.sets)) === SL.setCount(SL.stripDrop(y.sets)), [y.sets, x.sets]);
      if (P.isBig(x.name)) check('the shuffle is safe ' + id + ' ' + x.name, !/AMRAP|×20/.test(x.sets), x.sets);
      if (P.isSmall(x.name)) check('small lifts stay at 8 ' + id + ' ' + x.name, !/×[4-7]\b/.test(x.sets), x.sets);
    }));
    if (seed === 1) check('the workout keeps its hand of styles ' + id + k, hand(d).length && hand(d) === hand(plain));
  }
}));
check('a shuffle always changes something', differ === tries, [differ, tries]);
const store = {}, cw = load(store), day = new Date(), pad = n => ('0' + n).slice(-2), today = day.getFullYear() + '-' + pad(day.getMonth() + 1) + '-' + pad(day.getDate());
const before = JSON.stringify(wk(cw, 'split1_legs', 1));
store.mc_pmc_chaos_v1 = JSON.stringify({ d: today, k: 'split1_legs|1', n: 7 });
check('shuffled today', JSON.stringify(wk(cw, 'split1_legs', 1)) !== before && /Put it back/.test(cw.MC_PMC_REVISION.chaosCard('split1_legs', 1)));
check('another week is not', !/Put it back/.test(cw.MC_PMC_REVISION.chaosCard('split1_legs', 2)));
store.mc_pmc_chaos_v1 = JSON.stringify({ d: '2020-01-01', k: 'split1_legs|1', n: 7 });
check('yesterday is over', JSON.stringify(wk(cw, 'split1_legs', 1)) === before);

// ---- anchor line, warm-up, Original ----
const ago = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const bench = LIFT.split1_back, logged = load({ mc_setlog_v1: JSON.stringify({
  ['pmc-workout|x-' + bench.replace(/\s+/g, '-').toLowerCase()]: [
    { d: ago(7), sets: { 1: { w: '185', r: '6', wk: 'page:pmc-workout|1' }, 2: { w: '185', r: '8', wk: 'page:pmc-workout|1' } } },
    { d: ago(1), sets: { 1: { w: '225', r: '5', wk: 'page:pmc-workout|2' } } },
    { d: ago(60), sets: { 1: { w: '315', r: '5', wk: 'page:pmc-workout|1' } } }] }) });
const line = (w, k) => { const ex = wk(w, 'split1_back', k)[0]; return w.MC_PMC_REVISION.anchorLine(ex, k); };
check('the anchor shows the best earlier week of this split', /best so far 185 lb × 8 in week 1/.test(line(logged, 2)), line(logged, 2));
check('and moves on', /225 lb × 5 in week 2/.test(line(logged, 3)));
check('nothing logged claims nothing', !/best/.test(line(revWin, 2)));
std(revWin).forEach(id => [1, 2, 3, 4].forEach(k => check('warm-up ' + id, R.warmCard(id, k).indexOf(LIFT[id].replace(/\*+$/, '')) > 0, R.warmCard(id, k))));
const O = oriWin.MC_PMC_REVISION;
check('Original shows none of it', O.warmCard('split1_back', 1) === '' && O.chaosCard('split1_back', 1) === '' && O.anchorLine({ anchor: 'heavy', name: 'x' }, 2) === '');

// ---- the owner's limit: 90 minutes, by estimate ----
function secs(s) {
  const t = /@ (\d)-(\d)-(\d)/.exec(s), per = t ? +t[1] + +t[2] + +t[3] : 3, each = /each/.test(s) ? 2 : 1;
  const core = s.replace(/ @ [\d-]+/, '').replace(/ drop.*/, ''), m = /^(\d+)[×x](\d+)?/.exec(core);
  const reps = m ? Array(+m[1]).fill(+m[2] || 15) : /,/.test(core) ? core.split(',').map(Number) : [100];
  const d = /drop (\d+)/.exec(s);
  return { n: reps.length, work: reps.reduce((a, r) => a + r * per * each, 0) + (d ? 10 + d[1] * 3 : 0) };
}
const mins = {};
std(revWin).forEach(id => [1, 2, 3, 4].forEach(k => {
  let t = 7 * 60;
  wk(revWin, id, k).forEach(ex => {
    if (ex.name === 'Walking Lunges') return;                 // optional
    const x = sides(ex).map(s => secs(s[1].sets)), n = Math.max.apply(null, x.map(y => y.n));
    t += 120 + (n - 1) * parseInt(ex.rest, 10) + (x.length > 1 ? n * 10 : 0) + x.reduce((a, y) => a + y.work, 0);
  });
  const m = Math.round(t / 60), s = id.slice(5, 6);
  check(id + ' week ' + k + ' is under 90 minutes', m <= 90, m);
  (mins[s] = mins[s] || []).push(m);
}));

// ---- Advanced (levels-roadmap.md): one set fewer, two all-out sets at most ----
const L = lv => ({ mc_program_level_v1: JSON.stringify({ pmc: lv }) });
const advWin = load(L('advanced')), adv = lifts(advWin), count = s => SL.setCount(SL.stripDrop(s));
// Advanced keeps the anchor where it was, so Expert is lined up with it slot by slot.
const lined = {};
std(revWin).forEach(id => [1, 2, 3, 4].forEach(k => {
  const list = wk(revWin, id, k), a = R.ANCHORS[id], to = k % 2 ? a.w1 : a.w2;
  if (!a.arm) list.splice(to, 0, list.shift());
  list.forEach((ex, i) => sides(ex).forEach(s => { lined[[id, k, i, s[0]].join('|')] = Object.assign({}, s[1], { shown: ex.rest || '' }); }));
}));
same('Expert is the program as written', lifts(load(L('expert'))), rev);
same('a novice level changes nothing here', lifts(load(L('novice'))), rev);
same('the owner\'s Original has no level', lifts(load(Object.assign({ mc_program_version_v1: V, mc_pm_owner_seen: '1' }, L('advanced')))), ori);
same('Advanced keeps every lift and rest', diff(lined, adv, 'name').concat(diff(lined, adv, 'shown')), []);
Object.keys(adv).forEach(k => {
  const x = adv[k], was = lined[k];
  if (x.name === 'Walking Lunges') return check('the optional lunges stay ' + k, x.sets === was.sets);
  check('Advanced has one set fewer ' + k, count(x.sets) === count(was.sets) - 1, [was.sets, x.sets]);
  if (x.anchor) check('the anchor skips its last set ' + k, was.sets.indexOf(x.sets + ',') === 0, x.sets);
  const drop = / drop /.test(x.sets), max = /AMRAP|failure/.test(x.sets), b = x.badges || [];
  check('Advanced badges agree ' + k, (drop || b.indexOf('tb-drop') < 0) && (max || b.indexOf('tb-amrap') < 0), [x.sets, b]);
  if (!drop) check('Advanced mentions no drop it took off ' + k, !/drop(?! set (?:→|\+))/i.test(x.note.replace(/was .* → /, '')), x.note);
  if (!max) check('Advanced says to fail only where it does ' + k, !/(?<!short of )failure|max reps|AMRAP/i.test(x.note.replace(/was .* → /, '')), x.note);
  check('Advanced note reads clean ' + k, !/· ·|^ ·|· ?$|undefined|\d sets? (to|·)|each set\b.*lunges|after each set/.test(x.note), x.note);
});
let two = 0;
std(advWin).forEach(id => [1, 2, 3, 4].forEach(k => {
  const list = wk(advWin, id, k), x = list.reduce((a, ex) => a.concat(sides(ex).map(s => s[1])), []);
  const old = wk(revWin, id, k).reduce((a, ex) => a.concat(sides(ex).map(s => s[1])), []);
  const d = x.filter(y => / drop /.test(y.sets)).length, m = x.filter(y => /AMRAP|failure/.test(y.sets));
  check('at most one drop ' + id + k, d === Math.min(1, old.filter(y => / drop /.test(y.sets)).length), d);
  check('at most one max set ' + id + k, m.length === Math.min(1, old.filter(y => /AMRAP|failure/.test(y.sets.replace(/ drop .*/, ''))).length) && m.every(y => /, (AMRAP|failure)( drop \d+)?$/.test(y.sets)), m.map(y => y.sets));
  x.filter(y => / drop /.test(y.name)).forEach(y => check('a lift named for its drop keeps it ' + id + k, / drop /.test(y.sets)));
  if (d + m.length === 2) two++;
}));
check('some workouts have both', two > 0, two);
same('the approved Chest & Shoulders', wk(advWin, 'split1_chest', 1).reduce((a, ex) => a.concat(sides(ex).map(s => s[1].sets)), []), ['3×15', '3×15', '10,8,8,6', '12,10,8 drop 15', '3×12', '3×20', '3×20', '3×15']);
same('Split 7 is two rounds, every lift', [advWin.PMC_S7.rounds, advWin.PMC_S7.giants.reduce((n, g) => n + g.exercises.length, 0)], [2, 24]);
same('core and abs', D(advWin).splits.split6_abs.data.map(x => x.sets), ['2x30 (10 at each angle)', '2x20', '2x20 each side', '2x20', '2x20', '2x15', '2x15', '2x15', '2x15']);
const shuf = load(Object.assign({ mc_pmc_chaos_v1: JSON.stringify({ d: today, k: 'split6_deltsarms|4', n: 7 }) }, L('advanced')));
check('a shuffled Advanced workout keeps its limits', wk(shuf, 'split6_deltsarms', 4).reduce((a, ex) => a.concat(sides(ex).map(s => s[1].sets)), []).filter(s => /AMRAP|failure| drop /.test(s)).length <= 2);

// Nothing an athlete reads may say there is a second version, or two weeks.
['pmc-workout.html', 'cat-pmc.html', 'pmc-instructions.html', 'pmc-split1.html', 'pmc-split7.html', 'pmc-s7-giant.html'].forEach(f => {
  const text = read(f).replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  check(f + ' names no version', !/\bRevised\b|Program version|<strong>Original/.test(text));
  check(f + ' says four weeks', !/2[- ]weeks?\b|Calves, Shoulders/i.test(text));
});
Object.entries({ 'pmc-legs-quad': 'split1_legs', 'pmc-back': 'split1_back', 'pmc-chest-shoulders': 'split1_chest', 'pmc-bis-tris': 'split1_bistris', 'pmc-legs-hams': 'split1_leghams' })
  .forEach(([f, id]) => check(f + ' opens the real workout', read(f + '.html').indexOf("location.replace('pmc-workout.html#" + id + "-w1')") > 0));

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('Project Muscle Confusion: every approved fix holds in both versions, updates in Revised only; estimated minutes by split ' +
  Object.keys(mins).map(s => Math.min.apply(null, mins[s]) + '–' + Math.max.apply(null, mins[s])).join(' / '));
