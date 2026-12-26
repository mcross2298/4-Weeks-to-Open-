#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-ss-splits-data.js: Strength & Supersets, held to the owner's approved
   revision (strength-supersets-revision-roadmap.md)
   --------------------------------------------------------------------------
   Reads PMC_SPLITS and the SS-UPDATES block out of cat-strength.html, as
   gen-schedules.js does. The FIXES are errors that must never come back, so
   they are checked in Original and in Revised. The UPDATES must show in
   Revised only.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'cat-strength.html'), 'utf8');

let failed = 0;
function check(name, ok, got) {
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}

const lit = src.match(/const PMC_SPLITS\s*=\s*(\{[\s\S]*?\n\});/);
if (!lit) { console.log('  FAIL cat-strength.html: no PMC_SPLITS'); process.exit(1); }
const up = src.match(/\/\* SS-UPDATES START[\s\S]*?SS-UPDATES END \*\//);
if (!up) { console.log('  FAIL cat-strength.html: no SS-UPDATES block'); process.exit(1); }
const { S, U, ssDay } = vm.runInNewContext('(function(){const PMC_SPLITS=(' + lit[1] + ');' + up[0] +
  ';return {S:PMC_SPLITS,U:SS_UPDATES,ssDay};})()');
const WEEKS = [1, 2, 3, 4, 5, 6];
const lifts = day => day.reduce((a, e) => a.concat(e.type === 'superset' ? [e.a, e.b] : [e]), []);

check('five workouts of six weeks', Object.keys(S).length === 5 &&
  Object.keys(S).every(id => WEEKS.every(w => Array.isArray(S[id].data[w]))), Object.keys(S));

const each = f => [false, true].forEach(rev => Object.keys(S).forEach(id => WEEKS.forEach(w =>
  f(id, w, ssDay(id, w, rev), rev, (rev ? 'Revised ' : 'Original ') + id + ' week ' + w))));

// ---- the fixes, in both versions -------------------------------------------
let short = 0;
each((id, w, day, rev, at) => {
  check(at + ' cards are numbered in order', day.every((e, i) => e.num === i + 1), day.map(e => e.num));
  lifts(day).forEach(l => {
    // A card's timer is the rest the card asks for.
    const says = /(\d+) sec rest/.exec(l.note || '');
    if (says) { short++; check(at + ' ' + l.name + ' timer matches its note', l.rest === says[1] + ' sec', l.rest); }
    if (l.sets === '10,12,15,20,20,15,12,10') { short++; check(at + ' ' + l.name + ' runs nonstop', l.rest === '10 sec', l.rest); }
    // One rep target per card.
    if (id === 'cardio_calves') check(at + ' ' + l.name + ' gives one rep target',
      /^AMRAP/.test(l.sets) || !/\d+–\d+ reps/.test(l.note), l.note);
  });
});
check('two 8×8s and two gauntlets, in both versions', short === 8, short);

// ---- the updates, in Revised only ------------------------------------------
const rows = (id, w, rev) => lifts(ssDay(id, w, rev)).map(l => l.name + ' ' + l.sets);
const card = e => (e.type === 'superset' ? [e.a, e.b] : [e]);
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  const at = id + ' week ' + w, o = ssDay(id, w, false), r = ssDay(id, w, true);
  check('Original ' + at + ' has no updates', o === S[id].data[w]);
  const names = d => lifts(d).map(l => l.name).sort().join('|');
  const listed = (U[id] || {})[w], renames = !!listed && (!!listed.add || Object.keys(listed.swap || {}).some(k => listed.swap[k].name));
  check('Revised ' + at + ' changes lifts only where approved', (names(o) !== names(r)) === renames);
  check('Revised ' + at + ' cuts nothing', lifts(r).length >= lifts(o).length);
  r.forEach(e => {
    if (e.type === 'superset') return;
    const m = /^\d+×(\d+)$/.exec(e.sets), calf = /calf/i.test(e.name);
    const want = /sec/.test(e.note || '') && /8×8/.test(e.sets) ? '20 sec' : e.sets === '10,12,15,20,20,15,12,10' ? '10 sec'
      : /^\d+,/.test(e.sets) ? '90 sec' : m && +m[1] <= 8 && !calf ? '120 sec' : null;
    check('Revised ' + at + ' ' + e.name + ' rest', want ? e.rest === want : /^(75|90) sec$/.test(e.rest), e.rest);
  });
  // Exact for heavy lifts, pyramids and calf raises; a range for volume lifts.
  lifts(r).forEach(l => {
    const m = /^\d+×(\d+)(–\d+)?$/.exec(l.sets);
    if (m) check('Revised ' + at + ' ' + l.name + ' reps', !!m[2] === (+m[1] >= 8 && l.sets.indexOf('×8') !== l.sets.length - 2 && !/calf/i.test(l.name)), l.sets);
  });
}));
const has = (id, w, want) => check('Revised ' + id + ' week ' + w + ' has ' + want, rows(id, w, true).indexOf(want) >= 0, rows(id, w, true));
const at = (id, w, i, want) => check('Revised ' + id + ' week ' + w + ' lift ' + (i + 1), rows(id, w, true)[i] === want, rows(id, w, true)[i]);
[2, 3, 4].forEach(w => { at('legs', w, 7, 'Seated Leg Curl 3×10–12'); });          // before the finisher
[1, 2, 3, 5].forEach(w => at('back_shoulders', w, 3, 'Neutral-Grip Lat Pulldown 4×8–10'));
[1, 2, 4, 6].forEach(w => {
  at('cardio_calves', w, 1, 'Bodyweight Sissy Squats ' + (w === 2 ? 3 : 4) + '×15–20');
  at('cardio_calves', w, 3, 'Bodyweight Calf Raise AMRAP (50–100 reps)');
});
at('cardio_calves', 1, 2, 'Seated Calf Raise 4×12');
at('cardio_calves', 6, 2, 'Seated Calf Raise 10,12,15,20');
has('chest', 2, '100-Rep Machine Chest Press 100 reps');
at('chest', 3, 0, 'Barbell Flat Bench 8,6,4,4');
at('chest', 3, 2, 'Flat DB Flies 4×10–12');
at('chest', 4, 2, 'Slight Incline DB Flies 4×10–12');
at('chest', 5, 0, 'Slight Incline DB Press 5×5');
at('chest', 5, 2, 'Barbell Flat Bench 8,6,4,4');
at('legs', 5, 0, 'Barbell Squat (shoulder width) 6×4');
at('back_shoulders', 3, 1, 'Barbell Pendlay Row 8,6,4,4');
check('Revised week 6 has one deadlift, on the back day', !rows('legs', 6, true).some(n => /^(Barbell )?Deadlift/.test(n)) &&
  rows('back_shoulders', 6, true)[0] === 'Barbell Deadlift 5×5');
WEEKS.forEach(w => check('Revised legs week ' + w + ' has no barbell good mornings', !rows('legs', w, true).some(n => /good morning/i.test(n))));
// Offered a change and kept by the owner.
has('legs', 2, 'Outer Thigh (Abductor) 4×15–20');
has('back_shoulders', 2, 'Barbell Upright Row 4×12–15');
has('back_shoulders', 2, 'Smith Machine Bent-Over Row AMRAP (50–100 reps)');

// The choice counts only on the owner's device; an athlete always gets Revised.
// ---- the switch --------------------------------------------------------------
const store = {}, win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'mc-program-version.js'), 'utf8'),
  { window: win, localStorage: { getItem: k => (k in store ? store[k] : null) } });
[[undefined, true], ['{}', true], ['{"ss":"revised"}', true], ['{"ss":"original"}', false], ['{"mc":"original"}', true], ['not json', true], ['null', true]
].forEach(([v, want]) => {
  if (v === undefined) delete store.mc_program_version_v1; else store.mc_program_version_v1 = v;
  delete store.mc_pm_owner_seen;
  check('athlete, switch ' + v, win.MC_PROGRAM_VERSION.isRevised('ss'));
  store.mc_pm_owner_seen = '1';
  check('switch ' + v, win.MC_PROGRAM_VERSION.isRevised('ss') === want);
});

// Nothing an athlete reads may say there is a second version.
['cat-mc.html', 'cat-strength.html', 'mc-instructions.html', 'ss-instructions.html', 'quick-tour-data.js'].forEach(f => {
  const text = fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  check(f + ' names no version', !/\bRevised\b|Program version|<strong>Original/.test(text));
});

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('Strength & Supersets: every approved fix holds in both versions, updates in Revised only');
