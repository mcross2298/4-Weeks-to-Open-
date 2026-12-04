#!/usr/bin/env node
'use strict';
/* test-ff-progress.js — ff-progress.js (Foundational Fitness Progress tab)
   against a seeded history: Set 1 by week, the retest delta, BW sets,
   volume / cardio per week, habit windows, and entries that must NOT count.
   Lives in tools/, which the Rolodex build never copies. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

const ctx = { window: {} };
vm.createContext(ctx);
['ff-data.js', 'ff-progress.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const FF = ctx.window.MC_FF, P = ctx.window.MC_FF_PROGRESS;

let pass = 0, fail = 0;
function ok(c, label) { if (c) pass++; else { fail++; console.error('  ✗ ' + label); } }

const set = (name, setNum, weight, reps) => ({ name, setNum, weight: String(weight), reps: String(reps) });
const W = (id, sets, extra) => Object.assign({ id, pageId: 'foundational-fitness', date: '2026-12-05T15:00:00Z', sets }, extra || {});

const workouts = [
  // week 1 legs (day 2): squat set 1 = 135x10, set 2 = 135x9
  W('legs-w1', [set('Barbell Back Squat', 1, 135, 10), set('Barbell Back Squat', 2, 135, 9), set('Leg Press', 1, 200, 12)]),
  // week 3 legs (day 16): squat 155x10
  W('legs-w3', [set('Barbell Back Squat', 2, 150, 8), set('Barbell Back Squat', 1, 155, 10)]),
  // week 1 torso: pull-up with no weight
  W('torso-w1', [set('Pull-Up (assisted if needed)', 1, '', 8)]),
  // week 9 legs (day 58): squat 170x11 -> +15 over the W1-4 best (155)
  W('legs-w9', [set('Barbell Back Squat', 1, 170, 11)]),
  // cardio: week 1 zone 2 (50 min) and HIIT (6 rounds ~ 4 min)
  { id: 'ff-zone2|a', type: 'conditioning', timeSec: 3000, sets: [] },
  { id: 'sprint-30-10|b', type: 'conditioning', timeSec: 240, sets: [] },
  // a squat session NOT banked to a program day: must not appear anywhere
  W('elsewhere', [set('Barbell Back Squat', 1, 315, 1)]),
  // a cluster set: reps "5+5+6" = 16
  W('arms-w5', [set('Seated Dumbbell Overhead Press', 1, 50, '5+5+6')])
];

const rec = {
  startedAt: new Date(2026, 11, 4, 9).toISOString(),     // Fri Dec 4, local
  completed: {
    1: { week: 1, logId: 'ff-zone2|a' },
    2: { week: 1, logId: 'legs-w1' },
    4: { week: 1, logId: 'torso-w1' },
    6: { week: 1, logId: 'sprint-30-10|b' },
    16: { week: 3, logId: 'legs-w3' },
    58: { logId: 'legs-w9' },                 // no week field: ceil(58/7) = 9
    35: { week: 5, logId: 'arms-w5' },
    9: { week: 2, logId: 'missing-entry' },   // History entry gone: ignored
    10: { week: 2 }                           // no logId: ignored
  }
};

const habits = {
  '2026-12-04': { meals: [1, 0, 0], protein: true },    // week 1: walk + protein
  '2026-12-06': { walkMin: 20 },                         // week 1: walk
  '2026-12-10': { protein: true, meals: [0, 0, 0] },     // week 1 (day 7): protein only
  '2026-12-11': { meals: [1, 1, 1], protein: true },     // week 2
  '2026-12-03': { meals: [1, 1, 1], protein: true }      // before the start: nowhere
};

const NOW = new Date(2026, 11, 20, 12).getTime();   // Sun Dec 20: weeks 1-3 have begun
const out = P.build({ FF, rec, workouts, habits, now: NOW });
const lift = n => out.lifts.find(l => l.name === n);
const sq = lift('Barbell Back Squat');

ok(out.lifts.length === 11, '11 key lifts');
ok(sq.cells[0] && sq.cells[0].weight === 135 && sq.cells[0].reps === 10, 'W1 squat = Set 1 (135 × 10), not set 2');
ok(sq.cells[2] && sq.cells[2].weight === 155, 'W3 squat picks set 1 even when set 2 is listed first');
ok(sq.cells[1] === null, 'W2 squat blank (nothing banked)');
ok(sq.cells[8] && sq.cells[8].weight === 170 && sq.cells[8].delta === 15, 'W9 retest shows +15 vs the W1-4 best');
ok(sq.cells.every(c => !c || c.weight !== 315), 'a session not banked to a program day is not counted');
ok(sq.cells[0].delta === undefined, 'no delta outside the retest weeks');
const pu = lift('Pull-Up (assisted if needed)');
ok(pu.cells[0] && pu.cells[0].weight === 0 && pu.cells[0].reps === 8, 'a set with no weight keeps its reps (BW)');
ok(lift('Seated Dumbbell Overhead Press').cells[4].reps === 16, 'cluster reps are summed');

const w1 = out.summary[0], w2 = out.summary[1], w5 = out.summary[4];
ok(w1.volume === 135 * 10 + 135 * 9 + 200 * 12, 'W1 volume = weight × reps over banked lift days (got ' + w1.volume + ')');
ok(w1.cardio === 54, 'W1 cardio = 50 + 4 min (got ' + w1.cardio + ')');
ok(w1.walkDays === 2 && w1.proteinDays === 2, 'W1 habit window: 2 walk days, 2 protein days (got ' + w1.walkDays + '/' + w1.proteinDays + ')');
ok(w2.walkDays === 1 && w2.proteinDays === 1 && w2.volume === 0, 'W2: habits only; a missing History entry is ignored');
ok(w5.volume === 50 * 16, 'W5 volume counts cluster reps');
ok(out.summary.length === 10 && out.summary[8].block, '10 summary rows with a block name');
ok(w1.from === '2026-12-04' && out.summary[1].from === '2026-12-11', 'habit windows start at startedAt + 7 × (week − 1)');

// Habit totals (owner follow-up): creatine days, protein average grams over
// days with an amount, walking minutes, sauna sessions.
const H2 = {
  '2026-12-04': { creatine: true, protein: true, proteinG: 160, meals: [1, 1, 0], sauna: true },
  '2026-12-05': { creatine: true, protein: true },                 // no grams: not in the average
  '2026-12-06': { protein: true, proteinG: 200, walkMin: 30 },
  '2026-12-07': { sauna: true, walkMin: -4 }                       // negative minutes: 0
};
const t = P.build({ FF, rec, workouts, habits: H2, now: NOW }).summary[0];
ok(t.creatineDays === 2, 'creatine days (got ' + t.creatineDays + ')');
ok(t.proteinDays === 3 && t.proteinAvgG === 180, 'protein 3/7, average over the 2 days with grams = 180 (got ' + t.proteinDays + ', ' + t.proteinAvgG + ')');
ok(t.walkMin === 40 && t.walkDays === 2, 'walking 10 + 30 = 40 min on 2 days (got ' + t.walkMin + ', ' + t.walkDays + ')');
ok(t.saunaDays === 2, 'sauna sessions (got ' + t.saunaDays + ')');

ok(out.summary[2].hasHabitWindow && !out.summary[3].hasHabitWindow, 'a week not yet begun has no habit numbers (W3 begun Dec 18, W4 not)');

const empty = P.build({ FF, rec: {}, workouts: [], habits: {} });
ok(empty.lifts.every(l => l.cells.every(c => c === null)), 'no record: every cell blank');
ok(empty.summary.every(r => !r.hasHabitWindow), 'no startedAt: no habit window');
ok(P.build({ FF, rec: { startedAt: 'garbage' }, workouts: [], habits }).summary[0].hasHabitWindow === false, 'a bad startedAt is ignored');

console.log('ff-progress tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
