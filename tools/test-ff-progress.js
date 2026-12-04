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
['mc-program-progress.js', 'ff-data.js', 'ff-progress.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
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

// No completion carries a time here, so week 1 runs from the start and week 2
// opens 7 days later and stays open to "today" (Dec 20); week 3 has not begun.
ok(out.summary[1].hasHabitWindow && out.summary[1].days === 10 && !out.summary[2].hasHabitWindow, 'habit weeks follow the workouts: W2 open Dec 11-20 (10 days), W3 not begun (got ' + out.summary[1].days + ')');
// Times on the completions: week 2's first workout came 2 days late, so
// week 1's habit window is 9 days long.
const late = P.build({ FF, rec: Object.assign({}, rec, { completed: Object.assign({}, rec.completed, {
  2: { week: 1, logId: 'legs-w1', ts: new Date(2026, 11, 5, 10).getTime() },
  9: { week: 2, logId: 'missing-entry', ts: new Date(2026, 11, 13, 10).getTime() } }) }), workouts, habits, now: NOW }).summary;
ok(late[0].days === 9 && late[0].to === '2026-12-12' && late[1].from === '2026-12-13', 'a late week stretches the one before it (got ' + late[0].days + ' ' + late[0].to + ')');

const empty = P.build({ FF, rec: {}, workouts: [], habits: {} });
ok(empty.lifts.every(l => l.cells.every(c => c === null)), 'no record: every cell blank');
ok(empty.summary.every(r => !r.hasHabitWindow), 'no startedAt: no habit window');
ok(P.build({ FF, rec: { startedAt: 'garbage' }, workouts: [], habits }).summary[0].hasHabitWindow === false, 'a bad startedAt is ignored');

// ---- period(): Day / Week / Month picker --------------------------------
const at = (y, m, d, h) => new Date(y, m, d, h || 12).toISOString();   // local
const PW = [
  W('p-legs-w1', [set('Barbell Back Squat', 2, 140, 8), set('Barbell Back Squat', 1, 135, 10), set('Leg Press', 1, 200, 12)], { date: at(2026, 11, 5) }),
  { id: 'p-z2', pageId: 'ff-zone2', type: 'conditioning', timeSec: 3000, sets: [], date: at(2026, 11, 5, 18), workoutName: 'Zone 2' },
  W('p-legs-w2', [set('Barbell Back Squat', 1, 145, 10)], { date: at(2026, 11, 14) }),   // day 9, banked late
  W('p-jan', [set('Barbell Back Squat', 1, 160, 9)], { date: at(2027, 0, 8) }),
  W('p-other', [set('Barbell Back Squat', 1, 405, 1)], { date: at(2026, 11, 5, 9) })      // not banked
];
const PR = { startedAt: at(2026, 11, 4, 9), completed: {
  2: { week: 1, logId: 'p-legs-w1', ts: Date.parse(at(2026, 11, 5)) }, 1: { week: 1, logId: 'p-z2', ts: Date.parse(at(2026, 11, 5, 18)) },
  9: { week: 2, logId: 'p-legs-w2', ts: Date.parse(at(2026, 11, 14)) }, 30: { week: 5, logId: 'p-jan', ts: Date.parse(at(2027, 0, 8)) } } };
const PH = {
  '2026-12-03': { creatine: true },                                // before the start
  '2026-12-04': { creatine: true, proteinG: 150, protein: true },
  '2026-12-05': { creatine: true, meals: [1, 1, 1], sauna: true },
  '2026-12-31': { creatine: true },
  '2027-01-08': { protein: true, proteinG: 170 }
};
const PNOW = new Date(2027, 0, 10, 12).getTime();
const per = (kind, key) => P.period({ FF, rec: PR, workouts: PW, habits: PH, now: PNOW }, { kind, key });

const d5 = per('day', '2026-12-05');
ok(d5.sessions.length === 2 && d5.sessions.every(s => s.day !== undefined), 'Day: both banked sessions on Dec 5, not the unbanked one');
ok(d5.volume === 140 * 8 + 135 * 10 + 200 * 12 && d5.cardio === 50, 'Day: volume and cardio (got ' + d5.volume + ', ' + d5.cardio + ')');
ok(d5.keyLifts.length === 1 && d5.keyLifts[0].weight === 135, 'Day: squat Set 1 = 135 even when set 2 is listed first');
ok(d5.habits.days === 1 && d5.habits.creatineDays === 1 && d5.habits.walkMin === 15 && d5.habits.saunaDays === 1, 'Day: that day\'s habits');
ok(per('day', '2026-12-03').hasHabitWindow === false, 'Day before the start: no habit numbers');
ok(per('day', '2027-02-01').hasHabitWindow === false, 'Day after today: no habit numbers');

const pw2 = per('week', 2);
ok(pw2.sessions.length === 1 && pw2.sessions[0].day === 9 && pw2.volume === 1450, 'Week: program week 2 = the day-9 session, by its banked week');
ok(pw2.from === '2026-12-14' && pw2.habits.days === 25, 'Week: habits over the week\'s own window (Dec 14 - Jan 7: weeks 3-4 were never banked) (got ' + pw2.from + ', ' + pw2.habits.days + ')');
const pw1 = per('week', 1);
ok(pw1.habits.creatineDays === 2 && pw1.habits.proteinAvgG === 150, 'Week 1: Dec 3 is before the start and not counted');
ok(per('week', 11) === null && per('week', 0) === null, 'Week out of range: null');

const dec = per('month', '2026-12');
ok(dec.sessions.length === 3 && dec.liftDays === 2, 'Month: December holds 3 banked sessions, 2 lift days');
ok(dec.keyLifts[0].weight === 135, 'Month: Set 1 is from the earliest session (135), not the heaviest');
ok(dec.habits.days === 28 && dec.habits.creatineDays === 3, 'Month: habit days run from the start date (Dec 4-31 = 28), creatine 3 (got ' + dec.habits.days + ', ' + dec.habits.creatineDays + ')');
const jan = per('month', '2027-01');
ok(jan.sessions.length === 1 && jan.habits.days === 10 && jan.habits.proteinAvgG === 170, 'Month: January stops at today (10 days)');
ok(per('month', 'nope') === null && per('year', 2026) === null, 'Bad key or kind: null');

const ms = P.months(PR, PNOW);
ok(ms.length === 2 && ms[0] === '2026-12' && ms[1] === '2027-01', 'months(): start month through this month');
ok(P.months({}, PNOW).length === 1, 'months() with no start: this month only');

// ---- export: CSV + PDF -----------------------------------------------------
{
  const csv = P.toCSV(out, FF.weeks);
  const lines = csv.split('\r\n');
  ok(lines[0] === 'Key lift (Set 1),W1,W2,W3,W4,W5,W6,W7,W8,W9,W10', 'CSV: key-lift header');
  ok(lines.some(l => l.startsWith('Barbell Back Squat,135 x 10,,155 x 10,') && l.includes('170 x 11 (+15)')), 'CSV: squat row with the retest delta');
  ok(lines.some(l => l.startsWith('"Pull-Up (assisted if needed)",BW x 8') || l.startsWith('Pull-Up (assisted if needed),BW x 8')), 'CSV: a no-weight set reads BW');
  ok(lines.some(l => l.startsWith('Week,Block,From,To,Days,')), 'CSV: summary header');
  ok(lines.filter(l => /^\d+,/.test(l)).length === 10, 'CSV: 10 summary rows');
  const evil = P.toCSV({ lifts: [{ name: '=HYPERLINK("x")', cells: [] }], summary: [] }, 0);
  ok(evil.split('\r\n')[1] === '"\'=HYPERLINK(""x"")"', 'CSV: a formula-like cell is defused and quoted (got ' + evil.split('\r\n')[1] + ')');
  const calls = [];
  const doc = new Proxy({}, { get: (_, k) => (...a) => { calls.push([k].concat(a)); return doc; } });
  P.toPdf(doc, out, { title: 'T' });
  ok(calls[0][0] === 'cover' && calls.filter(c => c[0] === 'h3').length === 10, 'PDF: cover, then one heading per week');
  ok(calls.some(c => c[0] === 'p' && /W9 170 x 11 \(\+15\)/.test(c[1])), 'PDF: squat line carries the retest delta');
}

console.log('ff-progress tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
