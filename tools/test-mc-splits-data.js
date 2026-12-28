#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mc-splits-data.js: Mike Cross' Favorite Splits, held to the owner's
   approved revision (mike-cross-revision-roadmap.md)
   --------------------------------------------------------------------------
   The FIXES are errors in the authored program that must never come back, so
   they are checked in Original and in Revised. The UPDATES must show in
   Revised only. Runs the real mc-data.js and mc-engine.js.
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

const store = {};
const ctx = vm.createContext({
  window: {}, location: { search: '' }, URLSearchParams, buildTimerFloat() {},
  localStorage: { getItem: k => (k in store ? store[k] : null) }
});
vm.runInContext(read('mc-data.js') + read('mc-engine.js').replace("'use strict';", '') +
  '\n;globalThis.T = { S: MC_SPLITS, U: MC_SPLIT_UPDATES, H: MC_SPLIT_HEAVY, setCount, dayOf, isRevised, trainedDay, warmupOf, levelNow, NOV: MC_SPLIT_NOVICE, week(w) { activeWeek = w; } };', ctx);
const { S, U, H, setCount, dayOf, isRevised } = ctx.T;

const WEEKS = [1, 2, 3, 4];
const lifts = day => day.reduce((a, e) => a.concat(e.type === 'ss' ? [e.a, e.b] : [e]), []);
// The rule card dayOf() adds after the first 5x5, Revised weeks 2 to 4 (ironclad-roadmap.md).
const ruleCard = l => / \(back-off\)$/.test(l.name) && l.sets === '1x12';
const each = f => [false, true].forEach(rev => Object.keys(S).forEach(id =>
  WEEKS.forEach(w => f(id, w, dayOf(id, w, rev), rev))));

// 23 authored, plus the back workout Split 4 never had (cross-program-roadmap.md, XP-07).
check('24 workouts', Object.keys(S).length === 24, Object.keys(S).length);
check('the added one is Revised only', Object.keys(S).filter(id => S[id].revisedOnly).join() === 's4-back');
check('Split 4 trains the back every week', WEEKS.every(w => lifts(dayOf('s4-back', w, true)).filter(l => /row|pull/i.test(l.name) && !ruleCard(l)).length === 6));
check('only the Revised split leads to it', S['s4-chest-tris'].nextRevised.href === 'mc-s4-back.html' && S['s4-chest-tris'].nextWorkout.href === 'mc-s4-shoulders.html');
each((id, w, day, rev) => {
  const at = (rev ? 'Revised ' : 'Original ') + id + ' week ' + w;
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
  check(id + ' week ' + w + ' ' + l.name + ' has a plausible set count', (ruleCard(l) ? n === 1 : n >= 2) && n <= 8, l.sets + ' -> ' + n);
}));

// ---- the updates, and the switch -------------------------------------------
const plain = d => JSON.stringify(lifts(d).filter(l => !ruleCard(l)).map(l => [l.name, l.sets, l.note]));
const rowOf = (id, w, rev) => lifts(dayOf(id, w, rev)).map(l => l.name + ' ' + l.sets);
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  check('Original ' + id + ' week ' + w + ' has no updates', dayOf(id, w, false) === S[id].data[w]);
  const changed = !!(U[id] && U[id][w]);
  check('Revised ' + id + ' week ' + w + ' changes lifts only where approved',
    (plain(dayOf(id, w, true)) !== plain(dayOf(id, w, false))) === changed);
  check('Revised ' + id + ' week ' + w + ' cuts nothing', lifts(dayOf(id, w, true)).length >= lifts(dayOf(id, w, false)).length);
  dayOf(id, w, true).forEach(e => {
    const want = e.type === 'ss' ? [90, 120] : [60, 75, 90, 120];
    check('Revised ' + id + ' week ' + w + ' card ' + e.num + ' rest', want.indexOf(parseInt(e.rest, 10)) >= 0, e.rest);
    const five = (e.type === 'ss' ? [e.a, e.b] : [e]).some(l => /^5x5/.test(l.sets));
    check('Revised ' + id + ' week ' + w + ' card ' + e.num + ' 5x5 rests 2 minutes', !five || e.rest === '120 sec', e.rest);
  });
}));
check('weeks changed', Object.keys(U).reduce((n, id) => n + Object.keys(U[id]).length, 0) === 40,
  Object.keys(U).reduce((n, id) => n + Object.keys(U[id]).length, 0));
// No two workouts share every lift (flagship-titles-roadmap.md, phase 6).
{ const seen = {};
  Object.keys(S).forEach(id => WEEKS.forEach(w => {
    const k = [...new Set(lifts(dayOf(id, w, true)).filter(l => !ruleCard(l)).map(l => l.name.toLowerCase()))].sort().join();
    check('Revised ' + id + ' week ' + w + ' has its own lifts', !seen[k] || seen[k][0] === id, seen[k]);
    seen[k] = seen[k] || [id, w];
  })); }
// ---- ironclad-roadmap.md ------------------------------------------------------
// Fixes, so in both versions: no week of a split goes without direct rear delts,
// and Split 3 week 1 trains calves.
const has = (rev, ids, w, re) => ids.some(id => lifts(dayOf(id, w, rev)).some(l => re.test(l.name)));
const inSplit = n => Object.keys(S).filter(id => id.indexOf('s' + n + '-') === 0);
[false, true].forEach(rev => {
  [1, 2, 3, 4, 5].forEach(n => WEEKS.forEach(w => check((rev ? 'Revised' : 'Original') + ' split ' + n + ' week ' + w + ' trains rear delts',
    has(rev, inSplit(n), w, /rear delt|face pull|reverse (db|pec|cable) fl/i))));
  check((rev ? 'Revised' : 'Original') + ' split 3 week 1 trains calves', has(rev, inSplit(3), 1, /calf/i));
});
// The back-off set: once, right after the first 5x5 done on its own, weeks 2 to 4.
let offs = 0;
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  const o = dayOf(id, w, false), d = dayOf(id, w, true), i = d.findIndex(e => e.type === 'single' && e.sets === '5x5');
  check('Original ' + id + ' week ' + w + ' has no added back-off', !lifts(o).some(ruleCard));
  const n = lifts(d).filter(ruleCard).length;
  offs += n;
  check('Revised ' + id + ' week ' + w + ' back-off set', n === (w > 1 && i >= 0 ? 1 : 0) &&
    (!n || (ruleCard(d[i + 1]) && d[i + 1].name === d[i].name + ' (back-off)')), d.map(e => e.name));
}));
check('25 workouts end their 5x5 with a back-off set', offs === 25, offs);
// CI-MC-006: every leg day trains hamstrings directly, weeks 2 to 4.
['s1-legs', 's1-legs2', 's2-legs', 's2-legs2', 's3-legs', 's4-legs', 's5-legs'].forEach(id => [2, 3, 4].forEach(w =>
  check('Revised ' + id + ' week ' + w + ' has a hamstring curl', rowOf(id, w, true).some(n => /hamstring curl/i.test(n)), rowOf(id, w, true))));
// CI-MC-009: Split 4 Legs is not Split 3 Legs.
[3, 4].forEach(w => check('Revised s4-legs week ' + w + ' squat and press',
  rowOf('s4-legs', w, true).filter(r => !/\(back-off\)/.test(r)).slice(0, 2).join('|') === 'Barbell Squat 5x5|Leg Press (feet together) 4x15', rowOf('s4-legs', w, true)));
// CI-MC-007: a seated cable row never shares a superset with another cable.
Object.keys(S).forEach(id => [2, 3, 4].forEach(w => dayOf(id, w, true).forEach(e => {
  if (e.type !== 'ss') return;
  const n = [e.a.name, e.b.name];
  check('Revised ' + id + ' week ' + w + ' card ' + e.num + ' is one station',
    !(n.some(x => /seated cable row/i.test(x)) && n.some(x => /pulldown|cable curl/i.test(x))), n);
})));
// ---- flagship-strength-roadmap.md: Expert's heavy squats, and a 5x5 out of its superset ----
let squats = 0, alone = 0;
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  const at = 'Expert ' + id + ' week ' + w, was = dayOf(id, w, true), now = dayOf(id, w, true, true);
  const sq = (H.squat[id] || []).indexOf(w) >= 0, al = (H.alone[id] || []).indexOf(w) >= 0;
  if (!sq && !al) return check(at + ' is unchanged', JSON.stringify(now) === JSON.stringify(was));
  check(at + ' cards are numbered in order', now.every((e, i) => e.num === i + 1), now.map(e => e.num));
  const names = d => lifts(d).filter(l => !ruleCard(l)).map(l => l.name).sort().join('|');
  check(at + ' keeps every lift', names(now) === names(was), names(now));
  if (sq) {
    squats++;
    check(at + ' opens with a 5x5 squat, 2 minutes', now[0].name === 'Barbell Squat' && now[0].sets === '5x5' && now[0].rest === '120 sec', now[0]);
    check(at + ' then its back-off set', now[1].name === 'Barbell Squat (back-off)' && now[1].sets === '1x12');
    check(at + ' changes nothing else', JSON.stringify(lifts(now).slice(2).map(l => [l.name, l.sets, l.note])) === JSON.stringify(lifts(was).slice(1).map(l => [l.name, l.sets, l.note])));
  } else {
    alone++;
    check(at + ' has one card more, no superset with a 5x5', now.length === was.length + 1 && !now.some(e => e.type === 'ss' && /^5x5/.test(e.a.sets + ' ' + e.b.sets) ), now.map(e => e.name));
    const set = d => lifts(d).map(l => l.name + ' ' + l.sets).sort().join('|');
    check(at + ' keeps every set and rep', set(now) === set(was));
    const pair = was.find(e => e.type === 'ss' && [e.a, e.b].some(l => l.sets === '5x5')), five = pair.a.sets === '5x5' ? pair.a : pair.b, i = now.findIndex(e => e.name === five.name);
    check(at + ' does the 5x5 alone, then its partner', i === pair.num - 1 && now[i].type === 'single' && now[i].rest === '120 sec' && now[i + 1].name === (five === pair.a ? pair.b : pair.a).name);
    check(at + ' notes name no shared station', !/same (incline|barbell|cable|bench)|pre-staged/i.test(now[i].note + now[i + 1].note), [now[i].note, now[i + 1].note]);
  }
}));
check('6 heavy squats, 11 supersets split', squats === 6 && alone === 11, [squats, alone]);
WEEKS.slice(2).forEach(w => [1, 2, 3, 4, 5].forEach(n => check('split ' + n + ' week ' + w + ' has a 5x5 squat', inSplit(n).some(id => lifts(dayOf(id, w, true, true)).some(l => /squat/i.test(l.name) && l.sets === '5x5')))));
[[undefined, true], ['{}', true], ['{"mc":"revised"}', true], ['{"mc":"original"}', false], ['not json', true], ['null', true]
].forEach(([v, want]) => {
  if (v === undefined) delete store.mc_program_version_v1; else store.mc_program_version_v1 = v;
  delete store.mc_pm_owner_seen;
  check('athlete, switch ' + v, isRevised());
  store.mc_pm_owner_seen = '1';
  check('switch ' + v, isRevised() === want);
});

// ---- the levels (levels-roadmap.md) ----------------------------------------
{
  const { trainedDay, warmupOf, levelNow, NOV, week } = ctx.T;
  const logger = require('../mc-setlog.js');
  const lv = v => { Object.keys(store).forEach(k => delete store[k]); if (v) store.mc_program_level_v1 = JSON.stringify({ mc: v }); };
  Object.keys(S).forEach(id => { S[id].id = id; });
  const fails = d => lifts(d).filter(l => /failure|AMRAP/i.test(l.sets));

  lv(''); check('no choice is Expert', levelNow() === 'expert');
  lv('x'); check('a bad value is Expert', levelNow() === 'expert');
  Object.keys(S).forEach(id => WEEKS.forEach(w => {
    week(w); const at = id + ' week ' + w;
    lv('expert'); const full = trainedDay(S[id]);
    check('Expert ' + at + ' is the program as written', JSON.stringify(full) === JSON.stringify(dayOf(id, w, true, true)));
    lv('advanced'); const adv = trainedDay(S[id]), a = lifts(adv), plan = dayOf(id, w, true), f = lifts(plan);
    check('Advanced ' + at + ' keeps every lift', a.length === f.length && a.every((l, i) => f[i].name.indexOf(l.name) === 0));
    a.forEach((l, i) => {
      check('Advanced ' + at + ' ' + l.name + ' is one set fewer', setCount(l.sets) === Math.max(1, setCount(f[i].sets) - 1), f[i].sets + ' -> ' + l.sets);
      if (/failure/.test(l.sets)) check('Advanced ' + at + ' ' + l.name + ' has a row per set', logger.setCount(l.sets) === setCount(l.sets), l.sets);
      check('Advanced ' + at + ' ' + l.name + ' note fits the sets', !/undefined|2 sets (each|out)|each set to|failure (each|set)/i.test(l.sets + l.note), l.note);
    });
    check('Advanced ' + at + ' rests as Expert does', adv.every((e, i) => e.rest === plan[i].rest));
    check('Advanced ' + at + ' keeps one failure set', fails(adv).length === Math.min(1, fails(plan).length), fails(adv));
    fails(adv).forEach(l => check('Advanced ' + at + ' ends on it', /^\d.*, failure$/.test(l.sets), l.sets));
    check('Advanced ' + at + ' warm-up is easy', !/AMRAP|max/i.test(JSON.stringify(warmupOf(S[id]) || '')));
  }));
  lv('novice');
  check('Novice is Split 5', Object.keys(NOV).join() === 's5-push,s5-pull,s5-legs');
  Object.keys(NOV).forEach(id => [1, 8].forEach(w => {
    week(w); const d = trainedDay(S[id]), n = lifts(d).reduce((t, l) => t + setCount(l.sets), 0);
    check('Novice ' + id + ' is 14 or 15 sets, 6 lifts', (n === 14 || n === 15) && lifts(d).length === 6, n);
    check('Novice ' + id + ' has no barbell, failure or drop', lifts(d).every(l => !/barbell|smith|failure|AMRAP|drop/i.test(l.name + l.sets)));
    check('Novice ' + id + ' has one superset', d.filter(e => e.type === 'ss').length === 1);
    check('Novice ' + id + ' has no max pull-ups', warmupOf(S[id]) === null);
  }));
  store.mc_pm_owner_seen = '1'; store.mc_program_version_v1 = '{"mc":"original"}';
  check('the owner\'s Original has no level', levelNow() === 'expert');
  lv('');
}

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('Mike Cross splits: every approved fix holds in both versions, updates in Revised only');
