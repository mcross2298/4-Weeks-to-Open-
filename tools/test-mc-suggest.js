#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mc-suggest.js — regression coverage for mc-suggest.js's real
   progression-increment math (Cable/Machine/Dumbbell/Barbell/Smith), run
   against the actual source file instead of a duplicated inline copy.

   Run: node tools/test-mc-suggest.js
   ========================================================================== */
const path = require('path');
const suggest = require(path.resolve(__dirname, '../mc-suggest.js'));

let fail = false;
function check(desc, actual, expected) {
  if (actual !== expected) {
    console.error(`::error::${desc} — expected ${expected}, got ${actual}`);
    fail = true;
  }
}

check('Cable step is 2.5 lb', suggest.computeIncrement('Lat Pulldown', 'Cable'), 2.5);
// Flagship readiness R4 / D-22: CLAUDE.md Task 3.3's "Cable/Machine ×0.5 step"
// — half the jump the same lift takes with free weight. A big machine lift
// (Leg Press) therefore steps 5, a small one (Lat Pulldown) 2.5.
check('Machine step is HALF the big-lift jump (Leg Press 10 -> 5)', suggest.computeIncrement('Leg Press', 'Machine'), 5);
check('Machine step is half a small-lift jump (Leg Curl 5 -> 2.5)', suggest.computeIncrement('Leg Curl', 'Machine'), 2.5);
check('a bench used as a PROP is not a big lift', suggest.computeIncrement('Reverse Incline Bench Concentration Curls', 'Barbell'), 5);
check('a real bench without "press" stays a big lift', suggest.computeIncrement('Close-Grip Barbell Bench', 'Barbell'), 10);
check('Dumbbell step is 5 lb', suggest.computeIncrement('DB Row', 'Dumbbell'), 5);
check('Barbell step is 5 lb for non-BIG lifts', suggest.computeIncrement('Barbell Curl', 'Barbell'), 5);
check('BIG barbell pattern steps 10 lb', suggest.computeIncrement('Barbell Squat', 'Barbell'), 10);
check('Cable face pull steps 2.5 lb', suggest.computeIncrement('Face Pull', 'Cable'), 2.5);

// Smith is a distinct catalog equipment value but isn't leverage-assisted like
// Cable/Machine — it must keep the full Barbell-style step, not the 2.5 lb discount.
check('Smith behaves like Barbell on a non-BIG lift — full 5 lb step', suggest.computeIncrement('Smith Row', 'Smith'), 5);
check('Smith on a BIG pattern still steps 10 lb, no discount', suggest.computeIncrement('Smith Squat', 'Smith'), 10);

// equipCat's catalog lookup path, including resolving Smith from real catalog data
global.window = {
  EXERCISES: [
    { name: 'Smith Machine Squat', equipment: 'Smith' },
    { name: 'Cable Row', equipment: 'Cable' }
  ]
};
check('equipCat resolves Smith from the catalog', suggest.equipCat('Smith Machine Squat'), 'Smith');
check('equipCat resolves Cable from the catalog', suggest.equipCat('Cable Row'), 'Cable');
check('equipCat falls back to keyword match for Dumbbell', suggest.equipCat('DB Bench Press'), 'Dumbbell');
delete global.window;

// ---- classifySession / detectPlateau (Phase 2: plateau/deload detection) ----
global.location = { pathname: '/test-page.html' };
global.window = { MCSetlogUtil: undefined };
// mc-suggest.js's store() always reads the single 'mc_setlog_v1' key, which
// holds an object keyed by "<page>|<exerciseId>" — mirror that shape here.
var setlogData = {};
global.localStorage = {
  getItem: function () { return JSON.stringify(setlogData); },
  setItem: function () {}
};

function session(d, sets) { return { d: d, sets: sets }; }
function loggedSet(w, r, rpe) { return { w: w, r: r, rpe: rpe }; }

// ---- R4 / D-21: per set, top of range, partial sessions hold ---------------
check('R4 topRep is the TOP of a range (4x10-12 -> 12)', suggest.topRep('4×10-12'), 12);
check('R4 a tempo is not a range (5x5 @ 4-0-1 -> 5)', suggest.topRep('5×5 @ 4-0-1'), 5);
check('R4 10,10,10,10 on 4x10-12 repeats (floor is not the target)',
  suggest.classifySession(session('Jan 1', { 1: loggedSet(100, 10), 2: loggedSet(100, 10), 3: loggedSet(100, 10), 4: loggedSet(100, 10) }), '4×10-12').status, 'repeat');
check('R4 12 on every set of 4x10-12 progresses',
  suggest.classifySession(session('Jan 1', { 1: loggedSet(100, 12), 2: loggedSet(100, 12), 3: loggedSet(100, 12), 4: loggedSet(100, 12) }), '4×10-12').status, 'progress');
check('R4 a pyramid is judged per set (8,8,8,8 on 12,10,8,8 repeats)',
  suggest.classifySession(session('Jan 1', { 1: loggedSet(135, 8), 2: loggedSet(135, 8), 3: loggedSet(135, 8), 4: loggedSet(135, 8) }), '12,10,8,8').status, 'repeat');
check('R4 a pyramid done as prescribed progresses',
  suggest.classifySession(session('Jan 1', { 1: loggedSet(135, 12), 2: loggedSet(135, 10), 3: loggedSet(135, 8), 4: loggedSet(135, 8) }), '12,10,8,8').status, 'progress');
check('R4 2 of 5 prescribed sets logged holds the weight',
  suggest.classifySession(session('Jan 1', { 1: loggedSet(60, 5), 2: loggedSet(60, 5) }), '5x5').status, 'repeat');
check('R4 a drop row after the working sets is never judged',
  suggest.classifySession(session('Jan 1', { 1: loggedSet(100, 10), 2: loggedSet(100, 10), 3: loggedSet(100, 10), 4: loggedSet(60, 6) }), '3×8-10, drop').status, 'progress');

check('classifySession: hold when 2+ sets are RPE>=9.5/F',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 8, 'F'), 1: loggedSet(135, 8, 'F'), 2: loggedSet(135, 8, 8) }), '3x8').status,
  'hold');

// mc-setlog.js's effort control (EN-7, roadmap Phase 4 step 4) writes 'rpe'
// onto exactly ONE row — the exercise's last set — since the redesign asks
// the effort question once per exercise, not once per set. A fixture with
// rpe on every row (like the one above) can never fail on a >=1 vs >=2
// threshold, so it would have stayed green through the live regression this
// covers: verified against the real source, `hardSets >= 2` classified a
// terminal-set-only "To failure" answer as 'progress' (add weight) instead
// of 'hold'.
check('classifySession: hold when ONLY the terminal set carries RPE F (the real UI shape)',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 4, undefined), 1: loggedSet(135, 4, undefined), 2: loggedSet(135, 4, undefined), 3: loggedSet(135, 4, 'F') }), '4x4').status,
  'hold');
check('classifySession: hold when the terminal set alone is RPE>=9.5 (numeric)',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 4, undefined), 1: loggedSet(135, 4, 9.5) }), '2x4').status,
  'hold');
check('classifySession: Easy (rpe 7) does not trigger hold and falls through to target check',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 8, undefined), 1: loggedSet(135, 8, '7') }), '2x8').status,
  'progress');
check('classifySession: Solid (rpe 8.5) does not trigger hold either',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 8, undefined), 1: loggedSet(135, 8, '8.5') }), '2x8').status,
  'progress');
check('classifySession: an Easy answer logged before the RIR remap (rpe 8) still reads as no hold',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 8, undefined), 1: loggedSet(135, 8, '8') }), '2x8').status,
  'progress');
check('classifySession: repeat when reps fall short of target',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 6, 8), 1: loggedSet(135, 6, 8) }), '2x8').status,
  'repeat');
check('classifySession: progress when every logged set hits the target',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(135, 8, 8), 1: loggedSet(135, 8, 8) }), '2x8').status,
  'progress');
check('classifySession: null for bodyweight/unweighted sets',
  suggest.classifySession(session('Jan 1', { 0: loggedSet(0, 12, 8) }), '1x12'),
  null);

// 4 non-progressing sessions in a row (newest first) → deload, not just a hold
setlogData['test-page|bench'] = [
  session('Jan 4', { 0: loggedSet(135, 6, 8), 1: loggedSet(135, 6, 8) }),
  session('Jan 3', { 0: loggedSet(135, 8, 'F'), 1: loggedSet(135, 8, 'F') }),
  session('Jan 2', { 0: loggedSet(135, 6, 8), 1: loggedSet(135, 6, 8) }),
  session('Jan 1', { 0: loggedSet(135, 6, 8), 1: loggedSet(135, 6, 8) })
];
var deload = suggest.detectPlateau('bench', '2x8');
check('detectPlateau: 4 non-progressing sessions in a row -> deload', deload && deload.level, 'deload');
check('detectPlateau: streak counted correctly', deload && deload.streak, 4);

// exactly 3 in a row → plateau (not yet escalated to deload)
setlogData['test-page|squat'] = [
  session('Jan 3', { 0: loggedSet(225, 6, 8) }),
  session('Jan 2', { 0: loggedSet(225, 6, 8) }),
  session('Jan 1', { 0: loggedSet(225, 6, 8) })
];
var plateau = suggest.detectPlateau('squat', '1x8');
check('detectPlateau: exactly 3 non-progressing sessions -> plateau, not deload', plateau && plateau.level, 'plateau');

// below the 3-session threshold → no flag at all
setlogData['test-page|row'] = [
  session('Jan 2', { 0: loggedSet(95, 6, 8) }),
  session('Jan 1', { 0: loggedSet(95, 6, 8) })
];
check('detectPlateau: below the 3-session threshold -> no flag', suggest.detectPlateau('row', '1x8'), null);

// a progress session anywhere in the streak (even the 2nd-most-recent) breaks it —
// only a continuous run counting back from the most recent session counts
setlogData['test-page|curl'] = [
  session('Jan 4', { 0: loggedSet(45, 6, 8) }),
  session('Jan 3', { 0: loggedSet(45, 12, 8) }),
  session('Jan 2', { 0: loggedSet(45, 6, 8) }),
  session('Jan 1', { 0: loggedSet(45, 6, 8) })
];
check('detectPlateau: a progress session breaks the streak', suggest.detectPlateau('curl', '1x12'), null);

// ---- carry-forward planned loads (Phase 0 item 0.2) ----
setlogData['test-page|press'] = [
  session('Jan 2', { 0: loggedSet(135, 8, 8), 1: loggedSet(135, 8, 8) })
];
var prog = suggest.suggestFor('press', 'Overhead Press', '2x8');
check('suggestFor: progress carries its status', prog && prog.status, 'progress');
check('suggestFor: progress adds the BIG increment', prog && prog.w, 145);
check('suggestFor: base preserves last top weight for pyramid-safe prefill', prog && prog.base, 135);

// ---- Phase T1.8: a scheduled deload week -----------------------------------
// The deload session itself (fewer sets, `dl` on its sets) must not be judged
// as a stall: the week after reads the session before it.
setlogData['test-page|dlpress'] = [
  session('2026-03-08', { 1: { w: 135, r: 8, dl: 1 }, 2: { w: 135, r: 8, dl: 1 } }),
  session('2026-03-01', { 1: loggedSet(135, 8), 2: loggedSet(135, 8), 3: loggedSet(135, 8) })
];
check('T1.8 completedSessions reads past the deload session',
  suggest.completedSessions('dlpress')[0].d, '2026-03-01');
var after = suggest.suggestFor('dlpress', 'Overhead Press', '3x8');
check('T1.8 the week after a deload progresses from the session before it', after && after.status, 'progress');
check('T1.8 ... from that session\'s load', after && after.w, 145);
setlogData['test-page|dlonly'] = [session('2026-03-08', { 1: { w: 95, r: 8, dl: 1 } })];
check('T1.8 a history of only deload sessions is still used', suggest.completedSessions('dlonly').length, 1);
// During the deload week itself, a session that earned a step does not add weight.
global.window.MCSetlogUtil = { deloadNow: function () { return true; } };
var during = suggest.suggestFor('press', 'Overhead Press', '2x8');
check('T1.8 a deload week keeps the last load', during && during.w, 135);
check('T1.8 a deload week carries no rep goals', during && during.r, undefined);
global.window.MCSetlogUtil = undefined;
check('T1.8 off the deload week the same history progresses again', suggest.suggestFor('press', 'Overhead Press', '2x8').w, 145);

var kv = {};
global.localStorage = {
  getItem: function (k) { return k === 'mc_setlog_v1' ? JSON.stringify(setlogData) : (kv[k] || null); },
  setItem: function (k, v) { kv[k] = v; }
};
suggest.writeTarget('press', prog);
var targets = JSON.parse(kv['mc_plan_targets_v1'] || '{}');
check('writeTarget persists the planned load to mc_plan_targets_v1',
  targets['test-page|press'] && targets['test-page|press'].w, 145);
check('writeTarget records the status alongside the load',
  targets['test-page|press'] && targets['test-page|press'].status, 'progress');

// ---- Phase S4: double progression — reps climb inside a range, then load ----
var J = function (a) { return JSON.stringify(a); };
check('S4 repFloors reads the BOTTOM of a range (3x8-12 -> 8,8,8)', J(suggest.repFloors('3×8-12')), J([8, 8, 8]));
check('S4 repFloors equals the target on a fixed scheme (5x5)', J(suggest.repFloors('5×5')), J([5, 5, 5, 5, 5]));
var s10 = session('Jan 1', { 1: loggedSet(100, 10), 2: loggedSet(100, 9), 3: loggedSet(100, 8) });
check('S4 repeat: one more rep per set (10,9,8 -> 11,10,9)',
  J(suggest.repGoals(s10, '3×8-12', 'repeat')), J([11, 10, 9]));
var s12 = session('Jan 1', { 1: loggedSet(100, 12), 2: loggedSet(100, 12), 3: loggedSet(100, 11) });
check('S4 repeat: a set already at the top is capped there (12 stays 12)',
  J(suggest.repGoals(s12, '3×8-12', 'repeat')), J([12, 12, 12]));
check('S4 progress: reps reset to the bottom once the load steps',
  J(suggest.repGoals(s12, '3×8-12', 'progress')), J([8, 8, 8]));
var s6 = session('Jan 1', { 1: loggedSet(100, 6), 2: loggedSet(100, 6), 3: loggedSet(100, 6) });
check('S4 repeat: a set under the floor is asked for the floor, not floor+1',
  J(suggest.repGoals(s6, '3×8-12', 'repeat')), J([8, 8, 8]));
check('S4 hold: near max asks for what was done, no more',
  J(suggest.repGoals(s10, '3×8-12', 'hold')), J([10, 9, 8]));
check('S4 a fixed target has no range to climb (5x5 -> nulls)',
  J(suggest.repGoals(session('Jan 1', { 1: loggedSet(200, 4), 2: loggedSet(200, 5), 3: loggedSet(200, 5), 4: loggedSet(200, 5), 5: loggedSet(200, 5) }), '5×5', 'repeat')),
  J([null, null, null, null, null]));
check('S4 a pyramid has no range to climb', J(suggest.repGoals(s10, '12,10,8', 'repeat')), J([null, null, null]));
check('S4 open-ended work has no goals', suggest.repGoals(s10, '3×AMRAP', 'repeat').some(function (g) { return g != null; }), false);
check('S4 cluster reps are summed before +1 (4+4+3 = 11 -> 12 of 9-12)',
  J(suggest.repGoals(session('Jan 1', { 1: { w: 100, r: '4+4+3' } }), '1×9-12', 'repeat')), J([12]));

// Board decision: the box never pre-fills more reps than were done.
check('S4 ghost on repeat is last session\'s reps, not the goal',
  J(suggest.repGhosts(s10, suggest.repGoals(s10, '3×8-12', 'repeat'), 'repeat')), J([10, 9, 8]));
check('S4 ghost after a load step is the bottom of the range',
  J(suggest.repGhosts(s12, suggest.repGoals(s12, '3×8-12', 'progress'), 'progress')), J([8, 8, 8]));
check('S4 no goal, no ghost',
  J(suggest.repGhosts(s10, suggest.repGoals(s10, '12,10,8', 'repeat'), 'repeat')), J([null, null, null]));

// ---- value-stream-roadmap.md: a stall is a run the newest session has not beaten ----
var run = function (id, rows) {
  setlogData['test-page|' + id] = rows.map(function (r, i) {
    return session('Feb ' + (20 - i), { 1: loggedSet(r[0], r[1]), 2: loggedSet(r[0], r[1]) });
  });
  return suggest.detectPlateau(id, '2×8-12');
};
check('VS reps climbing 8, 9, 10, 11 at one load is not a plateau', run('vs1', [[50, 11], [50, 10], [50, 9], [50, 8]]), null);
check('VS load climbing short of the target is not a plateau', run('vs2', [[70, 9], [65, 9], [60, 9], [55, 9]]), null);
var flat = run('vs3', [[50, 9], [50, 9], [50, 9], [50, 8]]);
check('VS three equal sessions after a gain are a plateau of 3', flat && flat.level + flat.streak, 'plateau3');
var stuck = run('vs4', [[50, 9], [50, 9], [50, 9], [50, 9]]);
check('VS four equal sessions still deload', stuck && stuck.level, 'deload');
check('VS a deload is lighter than the load (25 lb dumbbells -> 20)', suggest.deloadWeight(25, 'DB Curl'), 20);
check('VS no lighter step within a quarter: no deload (10 lb)', suggest.deloadWeight(10, 'DB Lateral Raise'), null);

// ---- themed weeks: judged only against the same sets and reps -------------
(function () {
  const L = {}; const keep = global.window;
  const vm = require('vm'), fs = require('fs');
  const sb = { window: {}, localStorage: global.localStorage, document: undefined, console };
  vm.createContext(sb); vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../mc-log-read.js'), 'utf8'), sb);
  global.window = { MC_LOG: sb.window.MC_LOG };
  const s = (d, w, reps, sc) => ({ d, sets: Object.fromEntries(reps.map((r, i) => [i + 1, { w, r, sc }])) });
  const LOW = '8, 6, 5, 5, 4', PYR = '15, 12, 10, 8, 6';
  setlogData['test-page|theme'] = [s('2026-02-08', 85, [8, 6, 5, 5, 4], LOW)];
  check('VS a scheme never done has no suggested load', suggest.suggestFor('theme', 'DB Bench', PYR), null);
  setlogData['test-page|theme'] = [s('2026-02-08', 85, [8, 6, 5, 5, 4], LOW), s('2026-02-01', 55, [15, 12, 10, 8, 6], PYR)];
  check('VS it builds on the last time at that scheme, not on last week', suggest.suggestFor('theme', 'DB Bench', PYR).base, 55);
  check('VS dash and spacing are not another scheme', suggest.suggestFor('theme', 'DB Bench', '15,12, 10,8,6').base, 55);
  setlogData['test-page|theme'] = [s('2026-02-08', 85, [8, 6, 5, 5, 4])];
  check('VS a session from before schemes were recorded still counts', suggest.suggestFor('theme', 'DB Bench', LOW).base, 85);
  setlogData['test-page|theme'] = [s('2026-02-22', 40, [9, 9], '2×20'), s('2026-02-15', 50, [9, 9], '2×12'), s('2026-02-08', 60, [9, 9], '2×10')];
  check('VS different schemes week to week are not a plateau', suggest.detectPlateau('theme', '2×20'), null);
  const K = global.window.MC_LOG.keepSessions, days = ['A', 'B', 'C', 'D', 'E', 'F', 'A', 'B'].map((x, i) => s('2026-02-' + (28 - i), 50, [5], x));
  check('VS the newest of each scheme is kept past five', K(days).length, 6);
  check('VS one scheme still keeps five', K(days.map(x => s(x.d, 50, [5], 'A'))).length, 5);
  // training-styles-roadmap.md, weight fix 2: ten styled workouts since the last as-written one.
  const styled = days.concat(days.slice(0, 2)).map((x, i) => { const y = s('2026-03-' + (28 - i), 50, [5], 'S' + i); Object.values(y.sets).forEach((e) => { e.st = 'low'; }); return y; });
  check('VS a run of styled workouts never pushes out one trained as written', K(styled.concat(days)).filter((x) => !Object.values(x.sets).some((e) => e.st)).map((x) => x.d).join(), K(days).map((x) => x.d).join());
  check('VS styled workouts have their own limit', K(styled).length, 8);
  global.window = keep;
})();

// ---- deloadWeight (Phase 2.1: auto-deload) ----
check('deloadWeight: -10% off 200 lb barbell rounds to nearest 5 lb', suggest.deloadWeight(200, 'Barbell Squat'), 180);
check('deloadWeight: -10% off 135 lb barbell rounds to nearest 5 lb', suggest.deloadWeight(135, 'Barbell Row'), 120);
check('deloadWeight: Cable/Machine rounds to nearest 2.5 lb', suggest.deloadWeight(100, 'Leg Press'), 90);
check('deloadWeight: Cable/Machine rounds a non-round result to nearest 2.5 lb', suggest.deloadWeight(95, 'Cable Row'), 85);

delete global.window;
delete global.location;
delete global.localStorage;

if (fail) {
  console.error('\nFix: mc-suggest.js\'s computeIncrement/equipCat/classifySession/detectPlateau no longer match expected progression behavior.');
  process.exit(1);
}
console.log('mc-suggest.js progression-math regression tests passed');
