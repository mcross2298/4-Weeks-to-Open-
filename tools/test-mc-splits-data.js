#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mc-splits-data.js: Mike Cross' Favorite Splits, held to the owner's
   approved revision (mike-cross-revision-roadmap.md)
   --------------------------------------------------------------------------
   These are the FIXES: errors in the authored program that must never come
   back. Reads the real mc-data.js and runs mc-engine.js's own set counter.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let failed = 0;
function check(name, ok, got) {
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}

const ctx = vm.createContext({});
vm.runInContext(read('mc-data.js') + '\n;globalThis.S = MC_SPLITS;', ctx);
const S = ctx.S;
const engine = read('mc-engine.js');
const fn = /function setCount\(sets\)\{[\s\S]*?\n\}/.exec(engine);
if (!fn) { console.log('FAIL mc-engine.js has no setCount()'); process.exit(1); }
vm.runInContext(fn[0] + '\n;globalThis.setCount = setCount;', ctx);
const { setCount } = ctx;

const WEEKS = [1, 2, 3, 4];
const lifts = day => day.reduce((a, e) => a.concat(e.type === 'ss' ? [e.a, e.b] : [e]), []);
const each = f => Object.keys(S).forEach(id => WEEKS.forEach(w => f(id, w, S[id].data[w])));

check('23 workouts', Object.keys(S).length === 23, Object.keys(S).length);
each((id, w, day) => {
  const at = id + ' week ' + w;
  check(at + ' exists', Array.isArray(day) && day.length > 0);
  check(at + ' cards are numbered in order', day.every((e, i) => e.num === i + 1), day.map(e => e.num));
  const names = lifts(day).map(l => l.name);

  // CI-MC-001: shoulder work belongs to no leg day (Legs & Back may train rear delts).
  if (/legs/.test(id)) {
    const bad = names.filter(n => /lateral raise|face pull|shoulder press|rear delt/i.test(n));
    check(at + ' has no shoulder work', !bad.length || id === 's3-legs-back', bad);
  }
  // CI-MC-008: walking lunges leave leg days only as an unweighted finisher.
  else check(at + ' has no walking lunges', !names.some(n => /walking lunge/i.test(n)), names);

  // CI-MC-003: a second block of sets is its own card.
  lifts(day).forEach(l => check(at + ' ' + l.name + ' is one block of sets',
    !/\bthen\s+(\d+\s*x|\d+\s*,)/i.test(l.sets), l.sets));
});

const legs = w => lifts(S['s2-legs'].data[w]).map(l => l.name + ' ' + l.sets);
[3, 4].forEach(w => check('s2-legs week ' + w + ' is the approved leg day',
  JSON.stringify(legs(w)) === JSON.stringify([
    'Barbell Squat ' + (w === 3 ? '12,10,8,8' : '5x15'),
    'Quad Extensions 4x15', 'DB RDLs 4x12', 'Leg Press 4x12', 'Leg Press Calf Raises 4x15',
    'Seated Hamstring Curls 4x12', 'DB Walking Lunges ' + (w === 3 ? '4x10' : '3xfailure')
  ]), legs(w)));

[['s1-back', 'Wide Grip Lat Pulldowns', '5x5', '5x10'],
 ['s2-back', 'Incline DB Rows', '5x5', '5x10'],
 ['s3-back', 'Barbell Row', '5x5', '12,10,8,8'],
 ['s3-chest', 'Barbell Bench or DB Bench', '5x5', '5x12'],
 ['s4-shoulders', 'Side Lateral Raises (DBs outside thighs)', '12,10,8,8', '5x15']
].forEach(([id, name, heavy, back]) => {
  const l = S[id].data[1], i = l.findIndex(e => e.name === name);
  check(id + ' heavy card keeps its name and sets', i >= 0 && l[i].sets === heavy);
  check(id + ' back-off card follows it', !!l[i + 1] && l[i + 1].name === name + ' (back-off)' && l[i + 1].sets === back);
});

// CI-ALL-002: the squat is not taken to failure.
const sq = S['s4-legs'].data[2][0];
check('s4-legs week 2 squat: 5x12, no failure cue', sq.name === 'Barbell Squat' && sq.sets === '5x12' && !/failure/i.test(sq.note), sq);

// CI-MC-004: the summary is built from the open week, never typed by hand.
check('no hand-typed summary rows', Object.keys(S).every(id => !S[id].summary.rows && !S[id].summary.totals));
[['5x5', 5], ['12,10,8,8', 4], ['12,10,8,8 drop 15', 4], ['4x12 drop 20', 4], ['3xfailure', 3],
 ['12,10,8,8 then AMRAP', 5], ['5x12 then AMRAP', 6], ['4x10 each', 4], ['12,10,8,8 then 20', 5]
].forEach(([s, n]) => check('setCount("' + s + '")', setCount(s) === n, setCount(s)));
each((id, w, day) => lifts(day).forEach(l => {
  const n = setCount(l.sets);
  check(id + ' week ' + w + ' ' + l.name + ' has a plausible set count', n >= 2 && n <= 8, l.sets + ' -> ' + n);
}));

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('Mike Cross splits: every approved fix holds, 23 workouts x 4 weeks');
