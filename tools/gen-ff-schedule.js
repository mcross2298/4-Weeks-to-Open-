#!/usr/bin/env node
'use strict';
/* ==========================================================================
   gen-ff-schedule.js — Foundational Fitness: data checks + schedule record
   --------------------------------------------------------------------------
   ff-data.js (window.MC_FF) is the program. This tool does two things with it:

   1. HOLDS THE DATA TO THE OWNER'S PLAN (foundational-fitness-roadmap.md).
      The numbers that a typo would silently change are pinned here: the
      week -> block map, the per-week cardio and HIIT tables, 2 work sets on
      every lift, the per-block lift counts, rest by block, and the one rest
      position. A change to the plan changes this file too, deliberately.

   2. GENERATES the program's `schedule` record in mc-pm-data.js, between the
      GEN:schedule:ff markers (the same splice gen-schedules.js uses for
      ss/mm/hv). Home's day module, the streak and mc-program-day.js read that
      record; deriving it from ff-data.js means it cannot disagree with the
      page. Cardio and HIIT days are `ex: 0`, which defFromSchedule() turns
      into open days that a finished conditioning session completes.

     node tools/gen-ff-schedule.js            # write the block
     node tools/gen-ff-schedule.js --check    # CI: fail on drift or bad data

   Lives in tools/, which the Rolodex build never copies.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const CHECK = process.argv.includes('--check');

function die(msg) { console.error('gen-ff-schedule: FAIL — ' + msg); process.exit(1); }

function load(files) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  files.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); });
  return ctx.window;
}

const FF = load(['ff-data.js']).MC_FF;
if (!FF) die('ff-data.js did not define window.MC_FF');

// ---- 1. the plan ----------------------------------------------------------
const fails = [];
function eq(label, got, want) {
  if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(label + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
}
eq('weeks', FF.weeks, 10);
eq('blockOf', FF.blockOf, [1, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
eq('cardio.z2', FF.cardio.z2, [45, 50, 55, 60, 60, 65, 70, 70, 70, 70]);
eq('cardio.mod', FF.cardio.mod, [25, 25, 25, 30, 30, 30, 30, 30, 30, 30]);
eq('cardio.hiit', FF.cardio.hiit, [6, 7, 8, 8, 9, 10, 10, 11, 12, 12]);
eq('hiit work/rest', [FF.hiitWork, FF.hiitRest], [30, 10]);
eq('day order', FF.days.map(function (d) { return d.id; }), ['z2', 'legs', 'recovery', 'torso', 'mod', 'hiit', 'arms']);
eq('weekdays', FF.days.map(function (d) { return d.wd; }), ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']);
eq('positions', FF.days.map(function (d) { return d.pos; }), [1, 2, 3, 4, 5, 6, 7]);
eq('retest reads Block 1', FF.blocks[3].lifts, 1);

// Lifts per day and block, as the plan's sheets list them (neck included).
const COUNTS = { legs: { 1: 7, 2: 7 }, torso: { 1: 10, 2: 10 }, arms: { 1: 12, 2: 13 } };
Object.keys(COUNTS).forEach(function (day) {
  [1, 2].forEach(function (b) {
    const list = (FF.lifts[day] || {})[b] || [];
    eq(day + ' block ' + b + ' count', list.length, COUNTS[day][b]);
    list.forEach(function (ex) {
      const where = day + ' B' + b + ' "' + ex.name + '"';
      if (!/^2×/.test(ex.sets)) fails.push(where + ': every lift is 2 work sets, got "' + ex.sets + '"');
      const wantRest = ex.optional ? 60 : (b === 1 ? 90 : 150);
      if (ex.restSecs !== wantRest) fails.push(where + ': rest ' + ex.restSecs + 's, want ' + wantRest + 's');
      if (ex.hold && ex.sets !== '2×Max hold') fails.push(where + ': a hold is "2×Max hold"');
      if (!ex.group || !ex.type) fails.push(where + ': needs group and type');
      if (ex.optional && !/^Neck:/.test(ex.name)) fails.push(where + ': only neck work is optional');
    });
  });
});
// Retest weeks render exactly Block 1's lifts, so History lines up by name.
['legs', 'torso', 'arms'].forEach(function (day) {
  eq(day + ' week 9 = week 1', FF.liftsFor(9, day).map(function (e) { return e.name; }),
     FF.liftsFor(1, day).map(function (e) { return e.name; }));
});
// The Progress Summary's key lifts: the plan's 11, each a real lift name.
eq('key lift count', (FF.keyLifts || []).length, 11);
(function () {
  const names = new Set();
  ['legs', 'torso', 'arms'].forEach(function (d) { [1, 2].forEach(function (b) {
    ((FF.lifts[d] || {})[b] || []).forEach(function (e) { names.add(e.name); }); }); });
  (FF.keyLifts || []).forEach(function (n) { if (!names.has(n)) fails.push('key lift "' + n + '" is not in any lift list'); });
})();
if (fails.length) die('ff-data.js does not match the plan:\n  ' + fails.join('\n  '));

// ---- 2. the schedule record -----------------------------------------------
// Muscles come from the same three files a page loads (gen-schedules.js's
// reasoning: agreement is a property of loading the same files).
const MUS = load(['exercise-catalog.js', 'mc-classify.js', 'mc-muscle-map.js']).MC_MUSCLES;
function musclesFor(names) {
  const set = new Set();
  names.forEach(function (n) { const g = MUS.classify(n); if (g.id !== 'other') set.add(g.id); });
  return Array.from(set).sort();
}

const PHASES = [
  { weeks: 4, block: 1, prefix: 'ff-b1-', tag: 'Build' },
  { weeks: 4, block: 2, prefix: 'ff-b2-', tag: 'Strength' },
  { weeks: 2, block: 3, prefix: 'ff-rt-', tag: 'Retest' }
];
// The session that finishes each cardio day; another kind does not count for it.
const ROUTINES = { z2: ['ff-zone2'], mod: ['ff-moderate'], hiit: ['sprint-30-10'] };
const days = [], seen = {};
function addDay(rec) { if (!seen[rec.id]) { seen[rec.id] = 1; days.push(rec); } }
const phases = PHASES.map(function (ph) {
  const firstWeek = PHASES.slice(0, PHASES.indexOf(ph)).reduce(function (n, p) { return n + p.weeks; }, 0) + 1;
  const ids = [];
  FF.days.forEach(function (d) {
    if (d.kind === 'recovery') return;
    const href = 'foundational-fitness.html?day=' + d.pos;
    if (d.kind === 'lift') {
      const lifts = FF.liftsFor(firstWeek, d.id);
      const id = ph.prefix + d.id;
      ids.push(id);
      addDay({ id: id, title: d.name, icon: d.icon, tags: ['Foundational Fitness', ph.tag],
               ex: lifts.length, sets: lifts.length * 2,
               muscles: musclesFor(lifts.map(function (e) { return e.name; })), href: href });
    } else {
      const id = 'ff-' + d.id;
      ids.push(id);
      addDay({ id: id, title: d.name, icon: d.icon, tags: ['Foundational Fitness', 'Cardio'],
               ex: 0, sets: 0, muscles: [], routines: ROUTINES[d.kind], href: href });
    }
  });
  return { weeks: ph.weeks, days: ids };
});
const restPos = FF.days.filter(function (d) { return d.kind === 'recovery'; }).map(function (d) { return d.pos; });
const schedule = { weeks: FF.weeks, perWeek: 7, rest: restPos, deloadWeeks: [], phases: phases, days: days };
if (phases.reduce(function (n, p) { return n + p.weeks; }, 0) !== FF.weeks) die('phase weeks do not sum to ' + FF.weeks);

function render(obj, indent) {
  return JSON.stringify(obj, null, 2).split('\n')
    .map(function (l, i) { return i === 0 ? l : indent + l; }).join('\n');
}
function splice(src, block) {
  const open = '/* GEN:schedule:ff */', close = '/* /GEN:schedule:ff */';
  const i = src.indexOf(open), j = src.indexOf(close);
  if (i < 0 || j < 0) die('mc-pm-data.js is missing the ff markers (' + open + ' … ' + close + ')');
  const lineStart = src.lastIndexOf('\n', i) + 1;
  const indent = src.slice(lineStart, i).match(/^\s*/)[0];
  const body = open + '\n' + indent + 'schedule: ' + render(block, indent) + ',\n' + indent + close;
  return src.slice(0, i) + body + src.slice(j + close.length);
}

const PM = path.join(ROOT, 'mc-pm-data.js');
const before = fs.readFileSync(PM, 'utf8');
const after = splice(before, schedule);
if (CHECK) {
  if (after !== before) die('the ff schedule block in mc-pm-data.js is stale — run `node tools/gen-ff-schedule.js`');
  console.log('gen-ff-schedule: ff-data.js matches the plan (10 weeks, 3 blocks, ' + days.length + ' day records); the schedule block is current');
  process.exit(0);
}
fs.writeFileSync(PM, after);
console.log('gen-ff-schedule: wrote the ff schedule block (' + days.length + ' day records)');
