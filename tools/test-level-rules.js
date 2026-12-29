#!/usr/bin/env node
'use strict';
/* test-level-rules.js: the owner's rules for every flagship workout, at every level, held
   by one test (levels-roadmap.md). Each program's own test checks what was approved for
   that program; nothing compared all of them against the rules they share:

     1. a superset, tri-set or giant set stays at one station
     2. Novice has no barbell, no failure and no drop; the exceptions are listed here
     3. no more all-out sets than the level allows
     4. no workout over 90 minutes, by estimate, and a lower level is never longer
     5. a Novice week trains the whole body

   The estimate is the one the program tests use: 3 seconds a rep unless a tempo says
   otherwise, the written rest, 2 minutes to set up each block and a 7-minute warm-up.
   It is not a measured time.                                                          */
const { load, LEVELS } = require('./level-programs');
const SL = require('../mc-setlog.js');

let failed = 0, checks = 0;
function check(name, ok, got) {
  checks++;
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}

// ---- a rep badge says what the main sets say -------------------------------
const REP_BADGE = { 'tb-highrep12': [12, 15], 'tb-highrep20': [20, 30] };
['ss', 'pmc'].forEach((p) => ['advanced', 'expert'].forEach((l) => load(p, l).forEach((d) => d.groups.forEach((g) => g.lifts.forEach((x) => (x.badges || []).forEach((b) => {
  const r = REP_BADGE[b], reps = String(x.sets).split(/ drop /)[0].replace(/\d+\s*[×x]\s*/g, '').match(/\d+/g) || [];
  if (r) check([p, l, d.id, 'week ' + d.week, x.name, b].join(' '), reps.every((n) => +n >= r[0] && +n <= r[1]), x.sets);
}))))));

// ---- 1. stations ------------------------------------------------------------
// The one fixed piece of equipment a lift needs, or '' when it comes to you. A light
// fixed or EZ bar can be carried to a bench (archetype B); a loaded bar cannot.
const STATION = [
  [/smith/i, 'smith'],
  [/leg press/i, 'leg press'], [/hack squat/i, 'hack squat'], [/(leg|quad) extension/i, 'leg extension'],
  [/lying (leg|hamstring) curl/i, 'lying leg curl'], [/(leg|hamstring) curl/i, 'seated leg curl'],
  [/adductor|abductor/i, 'thigh machine'], [/pec+k? deck|chest fly machine/i, 'pec deck'],
  [/seated calf raise(?!.*bench)|seated calf raises/i, 'seated calf'], [/standing calf raise \(machine\)/i, 'standing calf'],
  // A seated row needs its own low pulley and foot plate. A standing one does not.
  [/^standing cable row|kneeling cable row|single-arm standing cable row/i, 'cable'],
  // A lying curl is done at the seated row, on its low pulley.
  [/lying cable bicep curl|seated cable row|cable seated row|cable rows?$|close-grip cable row/i, 'seated row'],
  [/dumbbell|\bDBs?\b|goblet|kettlebell|plate (shoulder|press|front)|front plate/i, ''],
  [/cable|pulldown|pushdown|rope|\bface pulls?$|face pull \(rope\)|tricep kickbacks \(cable/i, 'cable'],
  [/machine|hammer strength|plate-loaded|t-bar/i, 'machine'],
  [/ez[- ]?bar|barbell (curl|spider|front|incline face|upright|floor skull|wrist)|behind-the-back barbell|standing or incline supported barbell/i, ''],
  [/barbell|good morning|floor press$/i, 'bar']
];
const MOBILE = new RegExp(['push-?up', 'bodyweight', '\\bBW\\b', 'curl', 'skull', 'raise', 'fl(y|ies)', 'shrug', 'kickback', 'extension', 'twist', 'press', 'lunge', 'squat', 'glute bridge',
  'plank', 'sit-?up', 'v-sit', 'in & outs', 'ab wheel', 'dead bug', 'superman', 'incline face pull', '21s', '15s', 'dips?', 'step', 'row'].join('|'), 'i');
const KNOWN = {
  // A seated row beside another cable (audit ALL-008). The owner kept this one
  // (2026-12-27); don't raise it again. This list may only get shorter.
  'hv | Straight Arm Pulldown + Seated Cable Row (Cable, Seated, Close)': 1
};
const seen = {};
function station(name) {
  const hit = STATION.find((s) => s[0].test(name));
  if (hit) return hit[1];
  check('the station rule knows "' + name + '"', MOBILE.test(name));
  return '';
}

// ---- 2 and 3 -----------------------------------------------------------------
const BARBELL = /barbell|\bBB\b|smith|ez-bar|pull-?up|chin-?up|\bdips?\b/i;
// To failure, or a drop with no rep target. A drop that names its reps is not all-out.
const allOut = (l) => /AMRAP|∞|failure|\bdrop\b(?!\s*(set )?\d)/i.test(l.sets);
// All-out sets in one workout. Expert has no limit: finishing to failure is the program.
const LIMIT = { novice: 0, advanced: 2 };

// ---- 4 -----------------------------------------------------------------------
function work(l) {
  const t = /@ (\d)-(\d)-(\d)/.exec(l.sets), per = t ? +t[1] + +t[2] + +t[3] : 3, each = /each/.test(l.sets) ? 2 : 1;
  const s = l.sets.replace(/ @ [\d-]+/, ''), d = SL.parseDrop(l.name, s), core = SL.stripDrop(s), n = SL.setCount(core);
  if (/ladder/.test(s)) { const top = +/(\d+)\D*$/.exec(s)[1]; return { n: 1, secs: top * (top + 1) / 2 * per }; }
  let secs = 0;
  for (let i = 0; i < n; i++) { const r = String(SL.repFor(core, i)); secs += (parseInt(r, 10) || 15) * (/sec/.test(s) ? 1 : per) * each; }
  if (d.is) d.drops.forEach((r) => { secs += 15 + (parseInt(r, 10) || 12) * 3 * each; });
  return { n, secs };
}
const rest = (r) => (parseInt(r, 10) || 0) * (/min/.test(r) ? 60 : 1);
function minutes(d) {
  return d.groups.reduce((t, g) => {
    const x = g.lifts.map(work), n = Math.max(...x.map((y) => y.n));
    return t + 120 + (n - 1) * rest(g.rest) + n * (g.lifts.length - 1) * 10 + x.reduce((a, y) => a + y.secs, 0);
  }, 7 * 60) / 60;
}

// ---- 5 -----------------------------------------------------------------------
const BODY = {
  quads: /squat|leg press(?! calf)|leg extension|step-?up/i, hamstrings: /deadlift|RDL|leg curl|hamstring curl|pull-through|hinge/i,
  chest: /chest press|bench press|DB (flat|incline)|(flat|incline) (DB )?press|incline DB press|push-?up|flat db/i, back: /\brow\b|pulldown/i,
  shoulders: /shoulder press|overhead press|lateral raise|seated DB press/i, arms: /(?<!leg |hamstring )curl|pushdown|tricep|skull/i
};

const summary = [];
Object.keys(LEVELS).forEach((prog) => {
  const byLevel = {};
  LEVELS[prog].forEach((level) => {
    const days = load(prog, level), mins = [];
    check(prog + ' ' + level + ' has workouts', days.length > 0);
    days.forEach((d) => {
      const at = prog + ' ' + level + ' ' + d.id + ' week ' + d.week + ' ' + d.day, lifts = d.groups.reduce((a, g) => a.concat(g.lifts), []);
      d.groups.forEach((g) => {
        if (g.lifts.length < 2) return;
        const used = [...new Set(g.lifts.map((l) => station(l.name)).filter(Boolean))], key = prog + ' | ' + g.lifts.map((l) => l.name).join(' + ');
        if (used.length < 2) return;
        seen[key] = used;
        check(at + ' keeps "' + key.split(' | ')[1] + '" at one station', KNOWN[key], used);
      });
      lifts.forEach((l) => check(at + ' ' + l.name + ' says its sets', /\d|AMRAP|failure/.test(l.sets || ''), l.sets));
      // The same lift twice in a workout (owner, 2026-12-27). A "(back-off)", "(light)" or "(Drop)" says it is on purpose. Word order does not hide one.
      const same = lifts.map((l) => l.name.toLowerCase().replace(/[^a-z0-9/ -]/g, '').split(' ').map((x) => x.replace(/s$/, '')).sort().join(' '));
      check(at + ' has no lift twice', new Set(same).size === same.length, same.filter((n, i) => same.indexOf(n) !== i));
      if (level === 'novice') lifts.forEach((l) => {
        // The Modality Matrix's second month teaches the bar on purpose (owner, 2026-12-26).
        if (!(prog === 'mm' && d.id === 'p2')) check(at + ' ' + l.name + ' is no barbell lift', !BARBELL.test(l.name));
        check(at + ' ' + l.name + ' never goes to failure', !/AMRAP|(?<!short of )failure/i.test(l.sets + ' ' + l.note), [l.sets, l.note]);
      });
      if (level in LIMIT) {
        const hard = lifts.filter(allOut);
        check(at + ' has ' + LIMIT[level] + ' all-out sets at most', hard.length <= LIMIT[level], hard.map((l) => l.name + ' ' + l.sets));
      }
      d.min = Math.round(minutes(d)); mins.push(d.min);
      check(at + ' is 90 minutes or less', d.min <= 90, d.min);
    });
    if (level === 'novice') [...new Set(days.map((d) => d.id === 'p1' || d.id === 'p2' || d.id === 'p3' ? d.id + d.week : d.week))].forEach((w) => {
      const names = days.filter((d) => (prog === 'mm' ? d.id + d.week : d.week) === w).reduce((a, d) => a.concat(d.groups.reduce((b, g) => b.concat(g.lifts.map((l) => l.name)), [])), []);
      Object.keys(BODY).forEach((m) => check(prog + ' novice week ' + w + ' trains ' + m, names.some((n) => BODY[m].test(n)), names));
    });
    byLevel[level] = { days, mins };
    summary.push(prog + ' ' + level + ' ' + Math.min(...mins) + '–' + Math.max(...mins));
  });
  const E = byLevel.expert.days, A = byLevel.advanced.days;
  check(prog + ' Advanced and Expert have the same workouts', A.map((d) => d.id + d.week + d.day).join() === E.map((d) => d.id + d.week + d.day).join());
  A.forEach((d, i) => check(prog + ' Advanced is never longer than Expert, ' + d.id + ' week ' + d.week + ' ' + d.day, d.min <= E[i].min, [d.min, E[i].min]));
});
Object.keys(KNOWN).forEach((k) => check('still an exception, or take it off the list: ' + k, seen[k]));

if (failed) { console.log('\n' + failed + ' of ' + checks + ' check(s) failed'); process.exit(1); }
console.log('Level rules: ' + checks + ' checks. Estimated minutes: ' + summary.join(', '));
