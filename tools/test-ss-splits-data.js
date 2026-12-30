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
const { S, U, ssDay, ssTrained, NOV } = vm.runInNewContext('(function(){const PMC_SPLITS=(' + lit[1] + ');' + up[0] +
  ';return {S:PMC_SPLITS,U:SS_UPDATES,ssDay,ssTrained,NOV:SS_NOVICE};})()');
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
// A swap that names the lift already on that card changes its sets, not the lift.
const sameCard = (d, k, l) => { const e = d[parseInt(k, 10) - 1]; return (e.type === 'superset' ? e[k.slice(-1).toLowerCase()] : e) === l; };
const card = e => (e.type === 'superset' ? [e.a, e.b] : [e]);
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  const at = id + ' week ' + w, o = ssDay(id, w, false), r = ssDay(id, w, true);
  check('Original ' + at + ' has no updates', o === S[id].data[w]);
  const names = d => lifts(d).map(l => l.name).sort().join('|');
  const listed = (U[id] || {})[w], renames = !!listed && (!!listed.add || Object.keys(listed.swap || {}).some(k => listed.swap[k].name && lifts(o).every(l => l.name !== listed.swap[k].name || !sameCard(o, k, l))));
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
[1, 3, 5].forEach(w => at('back_shoulders', w, 3, 'Neutral-Grip Lat Pulldown 4×8–10'));
[1, 2, 4, 6].forEach(w => {
  has('cardio_calves', w, w === 4 ? 'Donkey Calf Raise 4×15' : 'Bodyweight Single-Leg Calf Raise ' + (w === 2 ? 3 : 4) + '×12');
  at('cardio_calves', w, 3, 'Bodyweight Calf Raise AMRAP (50–100 reps)');
});
has('chest', 2, '100-Rep Machine Chest Press 100 reps');
at('chest', 3, 2, 'Flat DB Flies 4×10–12');
at('chest', 4, 2, 'Slight Incline DB Flies 4×10–12');
check('Revised week 6 has one deadlift, on the back day', !rows('legs', 6, true).some(n => /^(Barbell )?Deadlift/.test(n)) &&
  rows('back_shoulders', 6, true)[2] === 'Barbell Deadlift 5×5');
// ---- anchors and the stretch finish (ironclad-roadmap.md) --------------------
// One main lift per body part opens the day, the same sets and reps every time:
// one set of anchors in the odd weeks, another in the even weeks.
const ANCHORS = {
  legs: [['Barbell Squat (shoulder width) 5×5'], ['Leg Press (medium stance) 6×4']],
  chest: [['Barbell Flat Bench 8,6,4,4'], ['Incline Barbell Bench 5×5']],
  back_shoulders: [['Barbell Pendlay Row 5×5', 'DB Shoulder Press 6×4'], ['Wide-Grip Lat Pulldown 5×5', 'Barbell Military Press 8,6,4,4']],
  arms_forearms: [['Bicep Curl (hands touching) 5×5', 'Close-Grip Barbell Bench 8,6,4,4'], ['Barbell Curl (wide grip) 8,6,4,4', 'Weighted Dips 6×4']],
  cardio_calves: [['Standing Calf Raise (Machine) 4×12'], ['Seated Calf Raise 4×12']]
};
check('every day has anchors', Object.keys(ANCHORS).sort().join() === Object.keys(S).sort().join());
const HOLD = /^Last set: hold the stretch 10 sec\b/;
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  ANCHORS[id][(w + 1) % 2].forEach((want, i) => at(id, w, i, want));
  const day = lifts(ssDay(id, w, true)), held = day.filter(l => HOLD.test(l.note));
  const where = 'Revised ' + id + ' week ' + w;
  check(where + ' has one stretch hold, none in the easy week', held.length === (w === 6 ? 0 : 1), held.map(l => l.name));
  // Never on a barbell, a press, a squat or an all-out finisher.
  held.forEach(l => check(where + ' holds a stretch on a safe lift', !/barbell|press(?! calf)|squat|deadlift/i.test(l.name) && !/AMRAP/.test(l.sets), l.name));
  check('Original ' + id + ' week ' + w + ' has no stretch hold', !lifts(ssDay(id, w, false)).some(l => HOLD.test(l.note)));
}));

WEEKS.forEach(w => check('Revised legs week ' + w + ' has no barbell good mornings', !rows('legs', w, true).some(n => /good morning/i.test(n))));
// Offered a change and kept by the owner.
has('back_shoulders', 2, 'Barbell Upright Row 4×12–15');
has('back_shoulders', 2, 'Smith Machine Bent-Over Row AMRAP (50–100 reps)');

// ---- the owner's own edits, each in one workout (flagship-titles-roadmap.md, phase 4) ----
[['legs', 1, 'Bodyweight Sissy Squats 4×AMRAP'], ['legs', 2, 'DB Walking Lunges 4×10–12'], ['legs', 2, 'Outer Thigh (Abductor) 4×12–15'],
  ['legs', 3, 'DB Step Back Lunges 4×10–12'], ['legs', 5, 'Barbell Step Back Lunges 4×8'], ['legs', 5, 'DB Goblet Squat (heels elevated, feet together) 4×12–15'],
  ['legs', 5, 'Single Leg Quad Extensions 4×10–12'], ['legs', 5, 'Quad Extensions (2 sec pause) 8,12,15,20'], ['legs', 6, 'Cossack Squat 4×8–10'],
  ['chest', 1, 'Incline Smith Machine Bench 5×5'], ['chest', 1, 'Barbell Floor Press 12,10,8,6'], ['chest', 1, 'Fly to Press 8,12,15,20'],
  ['chest', 2, 'Push-ups 4×AMRAP'], ['chest', 4, 'Barbell Floor Press 12,10,8,6'], ['chest', 6, 'Incline Pronated DB Flies 4×12–15'],
  ['back_shoulders', 1, 'Single-Arm DB Row 8,8,6,6'], ['back_shoulders', 1, 'DB Lateral Raise 4×15–20'], ['back_shoulders', 2, 'Bent-Over Barbell Row 4×6'],
  ['back_shoulders', 4, 'Smith Machine Upright Row 4×8–10'], ['back_shoulders', 6, 'Bent Over Rear Delt Flies 4×15–20'],
  ['arms_forearms', 1, 'DB Double-Arm Tricep Extension 4×12–15'], ['arms_forearms', 1, 'Zottman Curls 4×12–15'], ['arms_forearms', 1, 'Behind-the-Back Barbell Wrist Curls 3×12–15'],
  ['arms_forearms', 2, 'Spider Curl 4×12–15'], ['arms_forearms', 3, 'DB Floor Skullcrushers 4×12–15'], ['arms_forearms', 4, 'Rope Cable Hammer Curls 4×15–20'],
  ['arms_forearms', 6, 'Single-Arm Cable Tricep Kickbacks 4×15–20']].forEach(a => has(...a));
// To failure at Expert only, and a card never promises a number Advanced does not do.
[['legs', 1, 'Bodyweight Sissy Squats 3×15–20'], ['chest', 2, 'Push-ups 3×12–15']].forEach(([id, w, want]) => {
  const l = lifts(ssTrained(id, w, 'advanced')).find(x => x.name + ' ' + x.sets === want);
  check('Advanced ' + id + ' week ' + w + ' has ' + want, l && !/failure/.test(l.note), l);
});
check('the lunge finisher names no number', !/\d/.test(lifts(ssDay('legs', 4, true)).find(l => l.name === 'Walking Lunges').note));

// ---- the levels (levels-roadmap.md) ----------------------------------------
const logger = require('../mc-setlog.js');
const long = l => /^(AMRAP|\d+ reps|1 set|8×8$|10,12,15,20,20)/.test(l.sets);
Object.keys(S).forEach(id => WEEKS.forEach(w => {
  const x = ssTrained(id, w, 'expert'), a = ssTrained(id, w, 'advanced'), where = id + ' week ' + w;
  // Expert alone gets the back-off sets (flagship-strength-roadmap.md); the rest is the program.
  const plan = ssDay(id, w, true), want = id === 'cardio_calves' || w === 6 ? 0 : w < 3 ? 1 : 2;
  const rest = want ? [x[0]].concat(x.slice(2)) : x, unnumbered = d => JSON.stringify(d.map(e => Object.assign({}, e, { num: 0 })))
    .replace(/,?"tb-highrep(12|20)"/g, '').replace(/\[,/g, '[');   // dropped where the sets are not those reps (test-level-rules.js)
  check('Expert ' + where + ' is the program', unnumbered(rest) === unnumbered(plan));
  check('Expert ' + where + ' cards are numbered in order', x.every((e, i) => e.num === i + 1));
  const backs = [x, a, S[id].data[w]].map(d => lifts(d).filter(l => / \(back-off\)$/.test(l.name)).length);
  check(where + ' has back-off sets at Expert only', backs.join() === (want ? '1,0,0' : '0,0,0'), backs);
  if (want) {
    check('Expert ' + where + ' backs off its first lift', x[1].type === 'single' && x[1].name === x[0].name + ' (back-off)' && x[1].sets === want + '×5', x[1]);
    check('Expert ' + where + ' back-off rests and says how light', x[1].rest === '120 sec' && /^10–15% lighter/.test(x[1].note), x[1]);
  }
  const X = lifts(rest), A = lifts(a);
  check('Advanced ' + where + ' keeps every lift', X.length === A.length && X.every((l, i) => l.name === A[i].name || long(l)), A.map(l => l.name));
  X.forEach((l, i) => {
    const got = logger.setCount(A[i].sets), was = logger.setCount(l.sets), off = w === 6 && l.sets === '6×4' ? 2 : 1;
    if (!long(l)) check('Advanced ' + where + ' ' + l.name + ' is one set fewer', got === was - off, [l.sets, A[i].sets]);
    else if (l.sets !== 'AMRAP') check('Advanced ' + where + ' ' + l.name + ' is a shorter finisher',
      A[i].sets !== l.sets && !(l.sets.indexOf('100–200') < 0 ? /50–100/ : /100–200/).test(A[i].sets + A[i].note) && !/\b(200|8×8|8 sets|1→18)/.test(A[i].name + A[i].sets + A[i].note), A[i]);
  });
}));
const adv = (id, w) => lifts(ssTrained(id, w, 'advanced')).map(l => l.name + ' ' + l.sets);
[['legs', 1, 'Lying Hamstring Curls AMRAP (25–50 reps)'], ['legs', 4, 'Walking Lunges 100 reps'],
  ['legs', 6, 'Bodyweight Walking Lunges AMRAP (target 50–100 reps)'], ['chest', 1, '1–12 Push-up Ladder 1 set · 1→12 ladder'],
  ['chest', 2, '50-Rep Machine Chest Press 50 reps'], ['chest', 3, 'DB Pullover AMRAP (target 25 reps)'],
  ['chest', 6, 'Decline Machine Press 4×8'], ['arms_forearms', 6, 'Spider Curl (gauntlet set) 10,12,15,20']
].forEach(([id, w, want]) => check('Advanced ' + id + ' week ' + w + ' has ' + want, adv(id, w).indexOf(want) >= 0, adv(id, w)));
check('three Novice days', Object.keys(NOV).join() === 'full-a,full-b,full-c', Object.keys(NOV));
Object.keys(NOV).forEach(id => WEEKS.forEach(w => {
  const L = lifts(ssTrained(id, w, 'novice'));
  check(id + ' week ' + w + ' is 14 sets', L.reduce((n, l) => n + logger.setCount(l.sets), 0) === 14);
  L.forEach(l => check(id + ' ' + l.name + ' is exact, with no barbell or failure', /^\d×\d+$/.test(l.sets) && !/barbell|smith|fail|amrap/i.test(l.name + l.sets + l.note), l));
}));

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
