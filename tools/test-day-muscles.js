#!/usr/bin/env node
'use strict';
/* test-day-muscles.js: a day trains only the muscles in its name (owner, 2026-12-27,
   ironclad-roadmap.md). Reads every flagship workout at every level, and the owner's
   Original, and fails on a lift that belongs to another day, or a muscle in the name that
   nothing trains.

   Two calls are the owner's: rear delts and traps count for back AND shoulder days, and
   a close-grip press or push-up counts for chest AND triceps. A day named for no muscle
   (Full Body, or the Modality Matrix's Squat, Bench, Pull and Press days) is not held. */
const fs = require('fs'), path = require('path');
const { load, loadOriginal, LEVELS } = require('./level-programs');
const PROGRAMS = Object.keys(LEVELS);

// What a lift trains. The first pattern that matches decides, so the order matters.
const LIFTS = [
  [/calf/i, 'calves'],
  [/superman/i, 'lower back'],
  // Whole-body conditioning, on the owner's Original only: no day's muscle in particular.
  [/burpee|broad jump/i, 'conditioning'],
  [/plank|dead bug|crunch|usa twists?|v-sit|in & outs|woodchop|core rotation|sit-?up|leg raise|knee raise|ab wheel|kettlebell twist|around the worlds|heels to heaven/i, 'core'],
  [/wrist|forearm|behind-the-back barbell curl|plate pinch|DB holds|DB twists/i, 'forearms'],
  [/shrug|upright row|trap raise|face pull|rear[- ]delt|reverse delt|reverse (incline )?(db |cable )?fl(y|ies)|reverse pec|pelican/i, 'rear delts and traps'],
  [/leg press|leg curl|hamstring|long jump|leg extension|quad extension|squat|lunge|step-?up|glute|hip thrust|RDL|romanian|stiff-leg|good morning|abductor|adductor|(inner|outer) thigh|donkey kick|frog pump|hyperextension|wall sit|pull-through|sumo/i, 'legs'],
  [/deadlift/i, 'back or legs'],
  [/(?<!iso-)\blateral|front raise|side raise|DB raises|overhead (barbell )?press|shoulder press|arnold|military|\bOHP\b|pike|push press|landmine|behind-neck|palms facing|seated (db )?press|standing barbell pin press|alternating press/i, 'shoulders'],
  [/close[- ]grip.*(press|bench|push)|diamond|\bdips?\b/i, 'chest or triceps'],
  [/lat pulldown|pulldowns?\b(?! \(tri)(?<!tricep pulldowns?)|\brows?\b|pull-?ups?|chin-?up|\bT-bar/i, 'back'],
  [/pullover/i, 'back or chest'],
  [/tricep|skull|kickback|pushdown|french press|overhead (cable |rope |db |dumbbell )*(single-arm )?extension|lying .*extension|JM press/i, 'triceps'],
  [/curls?\b|21.?s|15s/i, 'biceps'],
  [/press|bench|fl(y|ies)\b|push-?ups?|crossover|pec+k? deck/i, 'chest']
];
const CORE = { arms: ['biceps', 'triceps'], bis: ['biceps'], tris: ['triceps'], biceps: ['biceps'], triceps: ['triceps'], forearms: ['forearms'], calves: ['calves'],
  chest: ['chest'], back: ['back', 'lower back', 'rear delts and traps'], traps: ['rear delts and traps'], rear: ['rear delts and traps'], shoulders: ['shoulders', 'rear delts and traps'], delts: ['shoulders', 'rear delts and traps'],
  abs: ['core'], leg: ['legs', 'calves'], legs: ['legs', 'calves'], lower: ['legs', 'calves'], core: ['core'],
  push: ['chest', 'shoulders', 'triceps', 'rear delts and traps'], pull: ['back', 'lower back', 'biceps', 'rear delts and traps'],
  upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'rear delts and traps'] };
// What a whole-body word promises; every other word promises its own muscle.
const EACH = { arms: ['biceps', 'triceps'], push: ['chest', 'shoulders', 'triceps'], pull: ['back', 'biceps'], upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps'] };
// Built to Last shares its upper lifts over two numbered days, and its last week is only
// the test. A Kitchen Sink novice's first two weeks curl on the Full Body day.
function promises(prog, version, d, w) {
  if (prog === 'btl' && w === 'upper') return [['chest'], ['back']];
  if (prog === 'btl' && d.week === 8 && w === 'core') return [];
  const all = EACH[w] ? EACH[w].map((m) => [m]) : [CORE[w]];
  return prog === 'ks' && version === 'novice' && d.week < 3 ? all.filter((m) => m[0] !== 'biceps') : all;
}
const OPEN = /full body|giant sets|^(Squat|Bench|Deadlift \/ Pull|Overhead Press)$/i;

// Some programs know a workout by its id; the name an athlete reads is on the page.
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pmc = read('pmc-data.js'), ss = read('cat-strength.html');
function title(prog, d) {
  if (/full-/.test(d.id)) return 'Full Body';
  if (prog === 'mc') return /<title>MC — ([^<]+)/.exec(read('mc-' + d.id + '.html'))[1];
  if (prog === 'pmc') return d.id === 'split7' ? 'giant sets' : new RegExp("id:\\s*['\"]" + d.id + "['\"][\\s\\S]*?title:\\s*['\"]([^'\"]+)").exec(pmc)[1];
  if (prog === 'ss') return { legs: 'Legs', chest: 'Chest', back_shoulders: 'Back & Shoulders', arms_forearms: 'Arms & Forearms', cardio_calves: 'Calves & Cardio' }[d.id];
  return d.day;
}

module.exports = { LIFTS, CORE };   // test-other-titles.js reads the other pages with the same list
const main = require.main === module;

let failed = 0, lifts = 0, days = 0;
function fail(s) { failed++; console.log('  FAIL ' + s); }
function hold(prog, version, list) {
  list.forEach((d) => {
    const name = title(prog, d);
    if (!name) return fail(prog + ' ' + d.id + ' has no day name');
    if (OPEN.test(name)) return;
    const ok = new Set();
    name.toLowerCase().split(/[^a-z]+/).forEach((w) => (CORE[w] || []).forEach((m) => ok.add(m)));
    if (!ok.size) return fail(prog + ' day "' + name + '" names no muscle this test knows');
    days++;
    const seen = new Set();
    d.groups.forEach((g) => g.lifts.forEach((l) => {
      lifts++;
      const hit = LIFTS.find((x) => x[0].test(l.name)), at = [prog, version, d.id, 'week ' + d.week, '"' + name + '":', l.name].join(' ');
      if (!hit) return fail(at + ' is a lift this test does not know');
      if (hit[1] === 'conditioning' && version === 'original') return;
      hit[1].split(' or ').forEach((m) => seen.add(m));
      if (!hit[1].split(' or ').some((m) => ok.has(m))) fail(at + ' trains ' + hit[1]);
    }));
    // And the other way round: a muscle the title names is trained.
    name.toLowerCase().split(/[^a-z]+/).filter((w) => CORE[w]).forEach((w) => promises(prog, version, d, w).forEach((any) => {
      if (!any.some((m) => seen.has(m))) fail([prog, version, d.id, d.day, 'week ' + d.week, '"' + name + '"'].join(' ') + ' has no ' + any[0]);
    }));
  });
}
(!main ? [] : process.argv[2] ? [process.argv[2]] : PROGRAMS).forEach((prog) => {
  LEVELS[prog].forEach((level) => hold(prog, level, load(prog, level)));
  if (prog !== 'btl') hold(prog, 'original', loadOriginal(prog));   // Built to Last has one version
});
if (failed) { console.log('\n' + failed + ' lift(s) on the wrong day'); process.exit(1); }
if (main) console.log('Day muscles: ' + lifts + ' lifts on ' + days + ' named days, each on a day that names it, and every muscle named is trained');
