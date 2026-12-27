#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-ks-splits-data.js: the six Kitchen Sink splits, held to the owner's
   approved revision (kitchen-sink-revision-roadmap.md)
   --------------------------------------------------------------------------
   Loads each page's own DATA and runs the real ks-revision.js over it, once as
   an athlete and once as the owner on Original. The FIXES are the only
   differences allowed between a page and the frozen original; the UPDATES must
   show in Revised only.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const PAGES = ['kitchen-sink', 'iron-engine', 'kitchen-sink-s3', 'kitchen-sink-s4', 'kitchen-sink-s5', 'kitchen-sink-s6'];

let failed = 0;
function check(name, ok, got) {
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}

function pageData(f) {
  const src = read(f + '.html'), at = src.search(/(?:window\.DATA|const DATA)\s*=\s*\{/);
  const from = src.indexOf('{', at), to = src.indexOf('\n};', from) + 2;
  return vm.runInNewContext('(' + src.slice(from, to) + ')');
}
function revision(store) {
  const win = {};
  const ctx = { window: win, localStorage: { getItem: k => (k in store ? store[k] : null) } };
  vm.runInNewContext(read('mc-program-version.js'), ctx);
  vm.runInNewContext(read('ks-revision.js'), ctx);
  return win.MC_KS_REVISION;
}
const REV = revision({ mc_program_version_v1: '{"ks":"original"}' });                          // an athlete
const ORI = revision({ mc_program_version_v1: '{"ks":"original"}', mc_pm_owner_seen: '1' });    // the owner
check('an athlete always gets Revised', REV.revised);
check('only the owner can pick Original', !ORI.revised);
check('Original shows no warm-up card', ORI.warmCard({ exercises: [{ name: 'x' }] }) === '');
check('Revised names the first lift', /lighter sets of BB Back Squat/.test(REV.warmCard({ exercises: [{ name: 'BB Back Squat' }] })));

const was = vm.runInNewContext(read('docs/claude/originals/kitchen-sink-original.js') + ';KS_ORIGINAL');
const rows = D => {
  const o = [];
  D.weeks.forEach((w, wi) => w.days.forEach(d => (d.exercises || []).forEach((e, i) =>
    o.push({ week: wi + 1, day: d.session, slot: i + 1, e }))));
  return o;
};
const FIXED = {
  'kitchen-sink': ['3 Chest & Biceps 6 EZ-Bar Curl', '1 Legs 10 BW Squat', '4 Legs 6 Smith Machine Squat', '2 Legs 4 DB Calf Raise', '4 Shoulders & Triceps 10 Pike Push-Ups'],
  'iron-engine': ['4 Legs Day 6 Smith Machine Squat', '2 Legs Day 4 DB Calf Raise'],
  'kitchen-sink-s3': ['1 Legs 7 DB Sumo Deadlift', '5 Legs 7 DB Sumo Deadlift', '2 Legs 4 DB Calf Raise'],
  'kitchen-sink-s4': ['2 Legs — Quad Focus 5 DB Front Squat', '2 Legs — Glutes & Hamstrings 7 DB Stiff-Leg Deadlift',
    '2 Legs — Quad Focus 4 DB Calf Raise', '5 Legs — Quad Focus 4 DB Calf Raise', '2 Chest 7 DB Incline Fly', '3 Chest 7 DB Flat Fly', '5 Chest 7 DB Flat Fly', '3 Chest 5 BW Push-Up'],
  'kitchen-sink-s5': ['1 Upper Body 5 Cable Bicep Curl', '2 Lower Body 4 Leg Press Calf Raise'],
  'kitchen-sink-s6': ['2 Legs 4 Leg Press Calf Raise'].concat([1, 2, 3, 4, 5].map(w => w + ' Back 4 DB Chest-Supported Trap Raise'))
};
// Leg days that were another split's, lift for lift (flagship-titles-roadmap.md, phase 6): week -> slot -> lift.
const sumo = 'DB Sumo Squat', stiff = 'DB Stiff-Leg Deadlift', hack = 'Hack Squat Machine';
const LEGS = {
  2: { 1: { 5: sumo, 7: stiff }, 2: { 5: sumo, 7: stiff, 9: 'Seated Leg Curl' }, 3: { 5: sumo, 7: stiff, 9: 'Leg Extension (Drop)' }, 4: { 5: sumo, 7: stiff, 9: 'Seated Leg Curl' } },
  3: { 3: { 5: 'DB Goblet Squat', 7: 'DB Romanian Deadlift' } },
  6: { 1: { 5: sumo, 7: 'DB Reverse Lunge', 8: hack }, 2: { 8: hack }, 3: { 5: 'DB Goblet Squat', 7: stiff, 8: hack }, 4: { 5: sumo, 7: 'DB Walking Lunge', 8: hack }, 5: { 5: sumo, 7: 'DB Reverse Lunge', 8: hack } }
};
const legSwap = (split, x) => /^Legs( Day)?$/.test(x.day) && ((LEGS[split] || {})[x.week] || {})[x.slot];
const D_WEEKS = o => [...new Set(o.map(x => x.week))];
const base = n => n.replace(/ \(.*?\)| Machine/g, '');
const count = { workouts: 0, triset: 0, finisher: 0, clap: 0, hinge: 0, calf: 0, press: 0, swap6: 0, row6: 0, hold: 0, offbar: 0, lying: 0, heavy: 0, leg: 0 };

PAGES.forEach((f, p) => {
  const split = p + 1, O = pageData(f), R = pageData(f);
  check(f + ' stays as authored on Original', ORI.apply(O, split) === false && JSON.stringify(O) === JSON.stringify(pageData(f)));
  check(f + ' is revised for an athlete', REV.apply(R, split) === true);

  // ---- fixes ----
  const o = rows(O), a = rows(was[f]);
  check(f + ' lifts changed by the fixes', JSON.stringify(o.filter((x, i) => x.e.name !== a[i].e.name)
    .map(x => [x.week, x.day, x.slot, x.e.name].join(' ')).sort()) === JSON.stringify(FIXED[f].slice().sort()));
  o.forEach((x, i) => {
    const at = f + ' week ' + x.week + ' ' + x.day + ' ' + x.slot;
    if (x.slot === 5) check(at + ' rests 2 min, note and timer', x.e.rest === '2 min' && !/2-3 min/.test(x.e.note), x.e);
    if (x.e.name === a[i].e.name) check(at + ' sets untouched', x.e.sets === a[i].e.sets && x.e.tempo === a[i].e.tempo && x.e.tag === a[i].e.tag);
    if (x.slot < 8 || x.slot === 10) {
      // A repeat is allowed only as a cluster or drop set. A pause variation is its own lift.
      const twin = o.find(y => y !== x && y.week === x.week && y.day === x.day && y.slot !== 8 && y.slot !== 9 &&
        base(y.e.name) === base(x.e.name) && !/Pause/.test(x.e.name + y.e.name));
      check(at + ' is not a plain repeat', !twin, x.e.name);
    }
  });
  D_WEEKS(o).forEach(w => check(f + ' week ' + w + ' trains calves', o.some(x => x.week === w && /Calf Raise/.test(x.e.name))));
  check(f + ' Original has no stretch hold', !o.some(x => /hold the stretch/.test(x.e.note)));
  const html = read(f + '.html');
  check(f + ' states the corrected session', />~75 min</.test(html) && />~35 sets\/day</.test(html));

  // ---- updates ----
  const at0 = x => [x.week, x.day, x.slot].join('|'), before = {};
  o.forEach(x => { before[at0(x)] = x.e; });
  const r = rows(R);
  check(f + ' keeps every slot', r.length === o.length);
  r.forEach(x => {
    const at = 'Revised ' + f + ' week ' + x.week + ' ' + x.day + ' ' + x.slot + ' ' + x.e.name, b = before[at0(x)];
    const bar = /^(BB|Barbell|EZ-Bar)/.test(x.e.name), n = (x.e.sets.match(/\d+/g) || []).map(Number);
    if (x.slot === 1) count.workouts++;
    check(at + ' cuts no set', x.e.sets.replace('+', '') === b.sets.replace('+', ''), [b.sets, x.e.sets]);
    check(at + ' has no "+" on a bar', !(bar && /\+/.test(x.e.sets)), x.e.sets);
    if (!bar) check(at + ' keeps its "+"', x.e.sets === b.sets);
    if (bar && x.slot <= 2) check(at + ' does not ask for failure', !/failure/i.test(x.e.note), x.e.note);
    check(at + ' note reads clean', x.e.note === x.e.note.trim() && x.e.note.length > 3 && !/\.\s*[.,—]|^[.,—]|\s{2}/.test(x.e.note), x.e.note);
    if (/safe|Spotter/i.test(b.note)) check(at + ' keeps its safety note', /safe|Spotter/i.test(x.e.note), x.e.note);
    const heavy = n.filter(v => v <= 8).length >= n.length - 1;
    const want = x.slot <= 2 ? (heavy ? '120 sec' : '90 sec') : { 3: '—', 4: '—', 5: '2 min', 6: '—', 7: '120 sec', 8: '75 sec', 9: '90 sec', 10: '45 sec' }[x.slot];
    check(at + ' rest', x.e.rest === want, x.e.rest);
    if (x.slot <= 2 && heavy) count.heavy++;
    if (x.slot === 5) count.triset++;
    if (x.slot >= 3 && x.slot <= 7) check(at + ' note repeats no rest time', !/\brest\b/i.test(x.e.note), x.e.note);
    if (x.slot === 8) check(at + ' says to lower the weight', /Lower the weight enough to get every rep/.test(x.e.note));
    if (/hold the stretch/.test(x.e.note)) {
      count.hold++;
      check(at + ' holds a stretch only where it is safe', x.slot >= 3 && x.slot <= 7 && !bar && /^Last set: hold the stretch 10 sec\. /.test(x.e.note) &&
        !/Press|Squat|Lunge|Deadlift|Row|Push-Up/.test(x.e.name.replace(/.*Calf Raise/, '')) && r.filter(y => y.week === x.week && y.day === x.day && /hold the stretch/.test(y.e.note)).length === 1, x.e.note);
    }
    check(at + ' has no jumps', !/Jump|Burpee|Sprawl|Clap|Plyometric/.test(x.e.name));
    if (x.e.name === b.name) { check(at + ' gets its own leg lift', !legSwap(split, x)); return; }
    if (legSwap(split, x)) { count.leg++; check(at + ' is the approved leg lift', x.e.name === legSwap(split, x)); return; }
    const k = x.e.name === 'Lying Cable Bicep Curl' ? 'lying' : split === 6 && x.day === 'Legs & Back' && x.slot === 7 ? 'row6' : x.slot === 9 && /^BB (Close|Upright)/.test(b.name) ? 'offbar' : x.slot === 10 ? 'finisher' : /Clap/.test(b.name) ? 'clap' : x.slot === 4 ? 'calf'
      : split === 6 ? 'swap6' : x.slot === 8 ? 'press' : 'hinge';
    count[k]++;
    if (k === 'calf') check(at + ' is loaded', /^(Leg Press|Hack Squat) Calf Raise$/.test(x.e.name) && /^BW /.test(b.name));
    if (k === 'press') check(at, x.e.name === 'Leg Press' && x.day === 'Full Body');
    if (k === 'hinge') check(at, x.e.name === 'Seated Leg Curl' && x.slot === 9 && /Romanian/.test(b.name));
    if (k === 'lying') check(at + ' shares the row', b.name === 'Cable Bicep Curl' && before[[x.week, x.day, 6].join('|')].name === 'Cable Seated Row');
    if (k === 'row6') check(at, x.e.name === 'DB Chest-Supported Row' && b.name === 'DB Romanian Deadlift');
    if (k === 'offbar') check(at, x.e.name === (/Close/.test(b.name) ? 'Close-Grip DB Press' : 'Cable Upright Row') && /AMRAP/.test(x.e.sets));
    if (k === 'swap6') check(at, x.day === 'Chest & Triceps' && x.e.name === { 8: 'Cable Rope Pushdown', 9: 'Overhead Cable Rope Extension' }[x.slot]);
  });
  R.weeks.forEach(w => check('Revised ' + f + ' ' + w.id + ' week line asks for failure on drops only',
    split < 5 || !/failure on final/i.test(w.note), w.note));
  if (split === 5) R.weeks.forEach(w => {
    check('Revised Split 5 rests before deadlifts', w.days.map(d => d.session).join('|') === 'Upper Body|Lower Body|Rest Day|Full Body|Active Rest Day', w.days.map(d => d.session));
    check('Revised Split 5 days are numbered in order', w.days.every((d, i) => d.label === 'Day ' + (i + 1)));
  });
  if (split === 4) check('Split 4 Glutes keeps its deadlift drop set', r.filter(x => /Glutes/.test(x.day) && x.slot === 9 && /Deadlift/.test(x.e.name)).length === 4);
});
const expect = { workouts: 113, triset: 113, finisher: 25, clap: 3, hinge: 8, calf: 26, press: 5, swap6: 10, row6: 5, hold: 111, offbar: 3, lying: 1, leg: 26 };
Object.keys(expect).forEach(k => check('count of ' + k, count[k] === expect[k], count[k]));
check('some main lifts are heavy', count.heavy > 0);

// Kept, after the owner was offered a change.
check('Split 1 week 3 keeps three pushdowns', rows(pageData('kitchen-sink')).filter(x => x.week === 3 && /Shoulders/.test(x.day) && /Pushdown/.test(x.e.name)).length === 3);
check('Split 4 keeps the behind-neck press', rows(pageData('kitchen-sink-s4')).some(x => /Behind-Neck/.test(x.e.name)));

// ---- levels (levels-roadmap.md) ----
const sets = s => s.split('→')[0].split(',').length + (/AMRAP × 3/.test(s) ? 2 : 0);
const leveled = (lv, f) => { const D = pageData(f); revision({ mc_program_level_v1: JSON.stringify({ ks: lv }) }).apply(D, PAGES.indexOf(f) + 1); return D; };
PAGES.forEach(f => {
  const E = rows(leveled('expert', f)), A = rows(leveled('advanced', f)), plain = pageData(f);
  REV.apply(plain, PAGES.indexOf(f) + 1);
  check(f + ' Expert is the program as written', JSON.stringify(E) === JSON.stringify(rows(plain)));
  check(f + ' Advanced keeps every lift, in order', A.map(x => x.e.name + x.e.rest + x.e.tag).join() === E.map(x => x.e.name + x.e.rest + x.e.tag).join());
  A.forEach((x, i) => {
    const at = 'Advanced ' + f + ' week ' + x.week + ' ' + x.day + ' ' + x.slot + ' ' + x.e.name, s = x.e.sets, all = s + ' ' + x.e.note;
    check(at + ' has one set fewer', sets(s) === sets(E[i].e.sets) - 1, [E[i].e.sets, s]);
    check(at + ' fails where it should', (s.match(/AMRAP/g) || []).length === (x.slot >= 9 ? 1 : 0), s);
    if (x.slot < 9) check(at + ' never says to fail', !/AMRAP|failure/i.test(all.replace('short of failure', '')), all);
    if (x.slot === 8) check(at + ' keeps its mini-sets', s.split('→')[1] === E[i].e.sets.split('→')[1] && /2 base sets, then 3 mini-sets/.test(x.e.note), all);
    if (x.slot >= 8) check(at + ' note gives no old count', !/twice|3 rounds|each drop|each round|both|Total|4 base|3 base sets? ?[+(]/i.test(x.e.note), x.e.note);
    check(at + ' note reads clean', x.e.note === x.e.note.trim() && !/\s{2}|\.\s*[.,—]|^[.,—]/.test(x.e.note), x.e.note);
  });
});
const N = leveled('novice', 'kitchen-sink-s5'), nr = rows(N);
check('Novice is eight weeks of three days with a day off after each', N.weeks.length === 8 && N.weeks.every(w =>
  w.days.map(d => d.type === 'training' ? 'T' : '-').join('') === 'T-T-T--' && w.days.every((d, i) => d.label === 'Day ' + (i + 1))));
N.weeks.forEach((w, i) => w.days.filter(d => d.exercises).forEach(d => {
  const at = 'Novice week ' + (i + 1) + ' ' + d.session, x = d.exercises, tag = t => x.filter(e => e.tag === t).length, last = x[x.length - 1];
  check(at + ' sets', x.reduce((n, e) => n + sets(e.sets), 0) === (i < 2 ? 14 : 18));
  check(at + ' styles arrive two weeks apart', tag('SUPERSET') === 2 && tag('TRI-SET') === (i < 2 ? 0 : 3) && tag('CLUSTER') === (i < 4 ? 0 : 1) && / → 10$/.test(last.sets) === (i >= 6), x.map(e => e.tag + e.sets));
  check(at + ' keeps the week 1 lifts', N.weeks[0].days.find(y => y.session === d.session).exercises.every(e => x.some(z => z.name === e.name)));
}));
nr.forEach(x => {
  check('Novice ' + x.e.name + ' is no barbell lift', !/^(BB|Barbell|EZ|Smith)|Pull-Up|Dip/.test(x.e.name));
  check('Novice ' + x.e.name + ' has exact reps, short of failure', /^[\d, ]+( → (2×6|10))?$/.test(x.e.sets) && !/AMRAP|failure/i.test(x.e.note.replace('short of failure', '')), x.e);
});
check('a novice on another split gets Advanced', JSON.stringify(leveled('novice', 'kitchen-sink')) === JSON.stringify(leveled('advanced', 'kitchen-sink')));
{ const D = pageData('kitchen-sink-s5');
  revision({ mc_program_level_v1: '{"ks":"novice"}', mc_program_version_v1: '{"ks":"original"}', mc_pm_owner_seen: '1' }).apply(D, 5);
  check('the owner\'s Original has no level', JSON.stringify(D) === JSON.stringify(pageData('kitchen-sink-s5'))); }

// Nothing an athlete reads may say there is a second version.
PAGES.map(f => f + '.html').concat('cat-ks.html', 'cat-ie.html', 'ks-instructions.html').forEach(f => {
  const text = read(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  check(f + ' names no version', !/\bRevised\b|Program version|<strong>Original/.test(text));
});

// No two workouts are the same, sets and all.
{ const seen = {};
  PAGES.forEach((f, p) => { const R = pageData(f); REV.apply(R, p + 1); R.weeks.forEach((w, i) => w.days.forEach(d => { if (!d.exercises) return;
    const k = d.exercises.map(e => e.name + e.sets).join(), at = f + ' week ' + (i + 1) + ' ' + d.session; check(at + ' is its own workout', !seen[k], seen[k]); seen[k] = at; })); }); }

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('Kitchen Sink: every approved fix holds in both versions, updates in Revised only (' + count.workouts + ' workouts)');
