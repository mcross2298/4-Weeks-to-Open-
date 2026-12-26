#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-hv-data.js: the High-Volume Training Template, held to the owner's
   approved revision (high-volume-revision-roadmap.md)
   --------------------------------------------------------------------------
   Loads hv-block.html's own WEEKS and runs the real hv-revision.js over it, as
   an athlete and as the owner on Original. Every difference from the frozen
   original has to be one that was approved.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

let failed = 0;
function check(name, ok, got) {
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}
const page = read('hv-block.html');
function lit(name) {
  const at = page.indexOf('const ' + name + ' = ['), from = page.indexOf('[', at);
  return vm.runInNewContext(page.slice(from, page.indexOf('\n];', from) + 2));
}
function revision(store) {
  const win = {}, ctx = { window: win, localStorage: { getItem: k => (k in store ? store[k] : null) } };
  vm.runInNewContext(read('mc-program-version.js'), ctx);
  vm.runInNewContext(read('hv-revision.js'), ctx);
  return win.MC_HV_REVISION;
}
const REV = revision({ mc_program_version_v1: '{"hv":"original"}' });                         // an athlete
const ORI = revision({ mc_program_version_v1: '{"hv":"original"}', mc_pm_owner_seen: '1' });   // the owner
check('an athlete always gets Revised', REV.revised);
check('only the owner can pick Original', !ORI.revised);

const rows = W => {
  const o = {};
  W.forEach((w, wi) => w.days.forEach((d, di) => (d.exercises || []).forEach((e, i) => { o[[wi + 1, di + 1, i + 1].join('|')] = e; })));
  return o;
};
const diff = (a, b, f) => Object.keys(a).filter(k => a[k][f] !== b[k][f]).sort();
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want.slice().sort()), got);

const wasW = vm.runInNewContext(read('docs/claude/originals/high-volume-original.js') + ';WEEKS');
const was = rows(wasW), O = lit('WEEKS'), ori = rows(O), oMeta = lit('WEEK_META');
check('Original changes nothing', ORI.apply(O, oMeta) === false && JSON.stringify(O) === JSON.stringify(lit('WEEKS')));
check('Original has no warm-up card', ORI.warmCard(O[0].days[0]) === '');

// ---- fixes ----
same('fixed names', diff(was, ori, 'name'), ['1|5|2', '2|4|7']);
check('one overhead press became rear delts', ori['1|5|2'].name === 'Machine Rear Delt Fly');
check('the near-duplicate row became a pullover', ori['2|4|7'].name === 'DB Lat-Focus Pullover');
same('fixes change no sets', diff(was, ori, 'sets'), []);
const circuit = (o) => Object.keys(o).filter(k => o[k].tag === 'CIRCUIT');
check('four circuit days', circuit(ori).length === 32);
circuit(ori).forEach(k => check('circuit ' + k + ' rests only after the round', ori[k].rest === (/\|8$/.test(k) ? '2 min' : '—'), ori[k].rest));
same('fixes change rest on circuits only', diff(was, ori, 'rest'), circuit(ori));
check('nobody is told to use one pair for two weights', !/same dumbbells/.test(JSON.stringify(O)));

// ---- updates ----
const R = lit('WEEKS'), meta = lit('WEEK_META');
check('an athlete gets the updates', REV.apply(R, meta) === true);
const rev = rows(R);
same('updated names', diff(ori, rev, 'name'), ['1|4|2', '2|3|5', '3|5|3', '4|1|5', '4|1|8', '4|5|5', '4|5|8']);
['1|4|2', '2|3|5', '3|5|3'].forEach(k => check('hinge on leg day ' + k, rev[k].name === 'DB Romanian Deadlift' && rev[k].sets === '15, 15, 12, 12'));
const nOf = s => { const m = /^(\d+)×/.exec(s); return m ? +m[1] : s.split(',').filter(x => !/Drop|Cluster/.test(x)).length; };
const top = s => Math.max.apply(null, (s.match(/\d+/g) || []).map(Number));
const HEAVY = /^(Barbell (Bench Press|Back Squat|Row)|Incline Barbell Bench|Standing Overhead)/;
const BAR = /^(Barbell|Incline Barbell|Wide-Grip Barbell|Standing Overhead Barbell|Close-Grip Bench|EZ Bar|Skull)/;
let heavy = 0;
Object.keys(rev).forEach(k => {
  const [w, , s] = k.split('|').map(Number), e = rev[k], n = nOf(e.sets), before = nOf(ori[k].sets);
  const cap = w === 2 ? 5 : w === 3 ? (s <= 2 ? 5 : 4) : 99;
  check('sets ' + k + ' ' + e.name, n === Math.min(before, cap), [before, n]);
  if (HEAVY.test(e.name)) { heavy++; check('heavy bar ' + k + ' starts at 15 or less', top(e.sets) <= 15, e.sets); }
  else if (/Drop|Cluster/.test(e.sets)) check('intensifier ' + k + ' untouched', e.sets === ori[k].sets);
  if (w < 4) {
    const paired = w === 2 || /superset/.test(ori[k].rest);
    check('rest ' + k + ' ' + e.name, parseInt(e.rest, 10) === (paired ? 75 : BAR.test(e.name) ? 90 : 60), e.rest);
  }
});
check('nine heavy barbell lifts', heavy === 9, heavy);
check('no text still names the old rest', !/120 sec/.test(JSON.stringify(R) + JSON.stringify(meta)));
R.forEach((w, i) => w.days.filter(d => d.exercises).forEach(d => {
  check('warm-up week ' + (i + 1) + ' ' + d.session, /5 easy minutes/.test(REV.warmCard(d)));
}));

// ---- the owner's limit: 90 minutes ----
function reps(e) {
  const m = /^(\d+)×(\d+)?/.exec(e.sets);
  const list = m ? Array(+m[1]).fill(+m[2] || 20) : e.sets.split(',').filter(x => !/Drop|Cluster/.test(x)).map(x => parseInt(x, 10));
  return list.map(r => (/sec/.test(e.sets) ? (/each/.test(e.sets) ? r * 2 : r) / 3 : /each$/.test(e.sets) ? r * 2 : r));
}
const extra = e => { const c = /Cluster (\d+)/.exec(e.sets); return c ? 3 * (c[1] * 3 + 15) : /Drop/.test(e.sets) ? 46 : 0; };
const rest = e => (/min/.test(e.rest) ? 60 : 1) * (parseInt(e.rest, 10) || 0);
function minutes(d) {
  let t = 7 * 60;
  const x = d.exercises;
  for (let i = 0; i < x.length;) {
    const size = x[i].tag === 'CIRCUIT' ? x.length : x[i].tag === 'SUPERSET' ? 2 : 1, g = x.slice(i, i + size);
    const rounds = Math.max.apply(null, g.map(e => reps(e).length));
    t += 120 + (rounds - 1) * rest(g[size - 1]) + rounds * (size - 1) * 10;
    g.forEach(e => { t += reps(e).reduce((a, r) => a + r * 3, 0) + extra(e); });
    i += size;
  }
  return t / 60;
}
const mins = R.map(w => w.days.filter(d => d.exercises).map(d => Math.round(minutes(d))));
mins.forEach((w, i) => w.forEach(m => check('week ' + (i + 1) + ' is under 90 minutes', m <= 90, m)));

// Nothing an athlete reads may say there is a second version.
['hv-block.html', 'cat-hv.html', 'hv-instructions.html'].forEach(f => {
  const text = read(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  check(f + ' names no version', !/\bRevised\b|Program version|<strong>Original/.test(text));
});

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('High-Volume: every approved fix holds in both versions, updates in Revised only; estimated minutes ' +
  mins.map(w => Math.min.apply(null, w) + '–' + Math.max.apply(null, w)).join(' / '));
