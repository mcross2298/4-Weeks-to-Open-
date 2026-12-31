#!/usr/bin/env node
'use strict';
/* test-program-rules.js: written rules for the flagship lifts that no other check held.

     node tools/test-program-rules.js

   Ab work      none is added to any flagship (owner, 2026-12-27). What is there was written
                or approved by name, and is listed here; a new one fails.
   MM Phase 2   Smith lifts only at positions 8 and 9, two a day, never grouped, and the first
                two lifts, the heavy barbell ones, never paired (CLAUDE.md).
   MM Phase 3   plate-loaded machines only at positions 1, 8 and 9, three a day; positions 3
                to 7 are all cable, on one column (CLAUDE.md).

   Read at every level and week, and on the owner's Original. A training style never moves a
   lift (test-style-data.js holds that). Every run also plants each fault and must catch it. */
const { load, loadOriginal, LEVELS } = require('./level-programs');
const { LIFTS } = require('./test-day-muscles');

const isCore = (n) => { const h = LIFTS.find((x) => x[0].test(n)); return !!h && h[1] === 'core'; };
// Days named for abs or core, then lifts approved on other days.
const CORE_DAY = { pmc: /^split5_core$|^split6_abs$/, hv: /^Core/, btl: /^Lower 2 & Core$/ };
const APPROVED = {
  'mm novice': /^(Dead Bug|Cable Crunch)$/, 'ks novice': /^Cable Crunch$/,   // levels-roadmap.md
  'ks advanced': /^Cable (Woodchop|Core Rotation)/, 'ks expert': /^Cable (Woodchop|Core Rotation)/, 'ks original': /^Cable (Woodchop|Core Rotation)/   // the program as written
};
const COUNT = { 'mm novice': 12, 'ks novice': 6, 'ks advanced': 2, 'ks expert': 2, 'ks original': 2 };

function rules(read) {
  const bad = [], core = {}; let days = 0;
  Object.keys(LEVELS).forEach((p) => LEVELS[p].concat(p === 'btl' ? [] : 'original').forEach((l) => read(p, l).forEach((d) => {
    days++;
    const at = [p, l, d.id, 'week ' + d.week, d.day].join(' '), list = d.groups.reduce((a, g) => a.concat(g.lifts.map((x) => ({ g, name: x.name }))), []);
    if (!(CORE_DAY[p] && CORE_DAY[p].test(p === 'pmc' ? d.id : d.day))) list.filter((x) => isCore(x.name)).forEach((x) => {
      const k = p + ' ' + l; core[k] = (core[k] || 0) + 1;
      if (!APPROVED[k] || !APPROVED[k].test(x.name)) bad.push(at + ': ab work nobody approved, ' + x.name);
    });
    if (p !== 'mm' || l === 'novice' || d.id === 'p1') return;
    const spots = (re) => list.map((x, i) => (re.test(x.name) ? i + 1 : 0)).filter(Boolean).join();
    if (list.length !== 10) bad.push(at + ': ' + list.length + ' lifts, not 10');
    const kinds = d.groups.map((g) => g.lifts.length).join();
    const smith = spots(/smith/i), plate = spots(/plate-loaded|hammer strength/i);
    if (d.id === 'p2') {
      if (smith !== '8,9') bad.push(at + ': Smith lifts at ' + (smith || 'none') + ', not 8 and 9');
      list.slice(0, 2).forEach((x, i) => { if (!/^Barbell/.test(x.name) || x.g.lifts.length > 1) bad.push(at + ': position ' + (i + 1) + ' is not a barbell lift on its own, ' + x.name); });
      list.filter((x) => /smith/i.test(x.name) && x.g.lifts.length > 1).forEach((x) => bad.push(at + ': a Smith lift is grouped, ' + x.name));
    } else {
      if (plate !== '1,8,9') bad.push(at + ': plate-loaded lifts at ' + (plate || 'none') + ', not 1, 8 and 9');
      list.slice(2, 7).forEach((x, i) => { if (!/cable/i.test(x.name)) bad.push(at + ': position ' + (i + 3) + ' is not a cable lift, ' + x.name); });
      d.groups.filter((g) => g.lifts.length > 1).forEach((g) => g.lifts.slice(1).forEach((x) => { if (!/same column/.test(x.name)) bad.push(at + ': does not say same column, ' + x.name); }));
    }
    if (!/^1,1,(3|1,2),2,1,1,1$/.test(kinds)) bad.push(at + ': grouped as ' + kinds);
  })));
  Object.keys(COUNT).forEach((k) => { if (core[k] !== COUNT[k]) bad.push(k + ': ' + (core[k] || 0) + ' approved ab lifts, ' + COUNT[k] + ' expected'); });
  if (days < 1300) bad.push('only ' + days + ' workouts were read');
  return { bad, days };
}
const real = (p, l) => (l === 'original' ? loadOriginal(p) : load(p, l));
const plant = (p, l, fn) => (a, b) => { const ds = real(a, b); if (a === p && b === l) fn(ds); return ds; };
const mm = (ds, id) => ds.find((d) => d.id === id);
const FAULTS = {
  'a plank on a Mike Cross leg day': plant('mc', 'expert', (ds) => ds[0].groups.push({ kind: 'single', lifts: [{ name: 'Plank', sets: '3x30 sec' }] })),
  'a Smith lift moved to position 1': plant('mm', 'expert', (ds) => { mm(ds, 'p2').groups[0].lifts[0].name = 'Smith Machine Squat'; }),
  'a third Smith lift, inside a tri-set': plant('mm', 'original', (ds) => { mm(ds, 'p2').groups[2].lifts[0].name = 'Smith Machine Row'; }),
  'the heavy barbell lifts paired': plant('mm', 'advanced', (ds) => { const g = mm(ds, 'p2').groups; g[0].lifts.push(g[1].lifts[0]); g.splice(1, 1); }),
  'a machine in the cable tri-set': plant('mm', 'expert', (ds) => { mm(ds, 'p3').groups[2].lifts[1].name = 'Plate-Loaded Row'; }),
  'a dumbbell in the cable superset': plant('mm', 'expert', (ds) => { mm(ds, 'p3').groups[3].lifts[1].name = 'DB Hammer Curl'; }),
  'a plate-loaded lift swapped out': plant('mm', 'advanced', (ds) => { mm(ds, 'p3').groups[0].lifts[0].name = 'Cable Chest Press'; })
};

const now = rules(real), missed = Object.keys(FAULTS).filter((k) => !rules(FAULTS[k]).bad.length);
now.bad.slice(0, 40).forEach((b) => console.error('  ✗ ' + b));
missed.forEach((k) => console.error('  ✗ this check no longer catches ' + k));
if (now.bad.length || missed.length) { console.error('\n' + (now.bad.length + missed.length) + ' problem(s)'); process.exit(1); }
console.log('Program rules: ' + now.days + ' workouts hold; ' + Object.keys(FAULTS).length + ' of ' + Object.keys(FAULTS).length + ' planted faults caught');
