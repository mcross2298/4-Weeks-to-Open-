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
same('updated names', diff(ori, rev, 'name'), ['1|4|2', '2|3|5', '2|5|2', '3|5|3', '4|1|5', '4|1|8', '4|5|5', '4|5|8']);
check('one DB shrug a workout', rev['2|5|2'].name === 'Prone Incline DB Shrugs' && rev['2|5|8'].name === 'DB Shrug' && rev['2|5|2'].sets === ori['2|5|2'].sets);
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
  else if (/Drop/.test(e.sets)) check('drops build ' + k, e.sets === ori[k].sets.replace('Drop', w === 1 ? 'Drop' : w + '× Drop') && (w === 1 || e.note.indexOf(w + ' drops: strip ~30%') > 0 && (e.note.match(/strip/g) || []).length === 1), [e.sets, e.note]);
  else if (/Cluster/.test(e.sets)) check('intensifier ' + k + ' untouched', e.sets === ori[k].sets);
  if (w < 4) {
    const paired = w === 2 || /superset/.test(ori[k].rest);
    check('rest ' + k + ' ' + e.name, parseInt(e.rest, 10) === (paired ? 75 : BAR.test(e.name) ? 90 : 60), e.rest);
  }
});
check('nine heavy barbell lifts', heavy === 9, heavy);
const drops = s => /Drop/.test(s) ? +((/(\d)× Drop/.exec(s) || [])[1] || 1) : 0;
same('one, two, then three drops on every day of weeks 1 to 3', R.slice(0, 3).map(w => w.days.filter(d => d.exercises).map(d => d.exercises.map(e => drops(e.sets)).filter(Boolean).join('+')).join(' ')), ['1 1 1 1 1', '2 2 2 2 2', '3 3 3 3 3']);
// The stretch finish: one a workout, and only where it is safe.
const holds = R.map(w => w.days.filter(d => d.exercises).map(d => d.exercises.filter(e => /hold the stretch/.test(e.note)).length));
check('one stretch hold a workout at most', JSON.stringify(holds) === '[[1,0,0,1,1],[1,1,1,1,1],[0,1,1,1,1],[0,0,1,0,0,1]]', holds);
Object.keys(rev).filter(k => /hold the stretch/.test(rev[k].note)).forEach(k => {
  const e = rev[k];
  check('stretch hold ' + k + ' is safe', /^Last set: hold the stretch 10 sec\. /.test(e.note) && /Fl(y|ies)|Extension \(two|Calf Raise|Pulldown|Incline DB Curl|Leg Curl/.test(e.name) &&
    !BAR.test(e.name) && !/Drop|Cluster/.test(e.sets) && e.tag !== 'CIRCUIT', [e.name, e.sets]);
});
check('Original has neither', !/hold the stretch|\d× Drop/.test(JSON.stringify(O)));
check('no text still names the old rest', !/120 sec/.test(JSON.stringify(R) + JSON.stringify(meta)));
R.forEach((w, i) => w.days.filter(d => d.exercises).forEach(d => {
  check('warm-up week ' + (i + 1) + ' ' + d.session, /5 easy minutes/.test(REV.warmCard(d)));
}));

// ---- the owner's limit: 90 minutes ----
function reps(e) {
  const m = /^(\d+)×(\d+)?/.exec(e.sets);
  const list = m ? Array(+m[1]).fill(+m[2] || 20) : e.sets.split(',').filter(x => !/Drop|Cluster/.test(x)).map(x => parseInt(x, 10) || 20);
  return list.map(r => (/sec/.test(e.sets) ? (/each/.test(e.sets) ? r * 2 : r) / 3 : /each$/.test(e.sets) ? r * 2 : r));
}
const extra = e => { const c = /Cluster (\d+)/.exec(e.sets); return c ? 3 * (c[1] * 3 + 15) : 46 * drops(e.sets); };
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

// ---- Advanced (levels-roadmap.md): one set fewer, the drop and the cluster stay ----
const at = l => { const W = lit('WEEKS'), M = lit('WEEK_META'), V = revision({ mc_program_level_v1: JSON.stringify({ hv: l }) }); V.apply(W, M); return { W: W, M: M, V: V, rows: rows(W) }; };
const A = at('advanced'), adv = A.rows;
check('Expert is the program as written', JSON.stringify([at('expert').W, at('expert').M]) === JSON.stringify([R, meta]));
check('a novice level changes nothing here', JSON.stringify(at('novice').W) === JSON.stringify(R));
check('the owner\'s Original has no level', revision({ mc_program_version_v1: '{"hv":"original"}', mc_pm_owner_seen: '1', mc_program_level_v1: '{"hv":"advanced"}' }).level === 'expert');
['name', 'rest', 'tag'].forEach(f => same('Advanced keeps every ' + f, diff(rev, adv, f), []));
const SL = require('../mc-setlog.js'), logged = s => SL.setCount(SL.stripDrop(s));
Object.keys(adv).forEach(k => {
  const e = adv[k], old = rev[k], was = old.sets, note = String(e.note || '');
  check('Advanced has one set fewer ' + k + ' ' + e.name, logged(e.sets) === logged(was) - 1, [was, e.sets]);
  check('the drop and the cluster stay ' + k, (/, (\d× Drop|Drop|\+ Cluster).*$/.exec(e.sets) || [''])[0] === (/, (\d× Drop|Drop|\+ Cluster).*$/.exec(was) || [''])[0], e.sets);
  if (/^\d+, /.test(was)) check('a pyramid keeps both ends ' + k, e.sets.split(', ')[0] === was.split(', ')[0] && e.sets.split(', ').pop() === was.split(', ').pop(), [was, e.sets]);
  if (HEAVY.test(e.name) && was === '15, 12, 10, 10, 8') check('the approved barbell sets ' + k, e.sets === '15, 12, 10, 8', e.sets);
  check('the note agrees with the sets ' + k, !/5×\d|\b5-set|\b4 low-volume/.test(note), note);
});
check('sit-ups go all out once', ['4|2|5', '4|6|5'].every(k => adv[k].sets === '15, 15, 15, AMRAP' && /last round only/.test(adv[k].note)));
check('four circuit rounds, no old sets in the week text', A.V.rounds === 4 && REV.rounds === 5 && !/5×/.test(JSON.stringify(A.M)));
// Drop sets count one and clusters three, as the owner was shown.
const total = w => w.days.reduce((n, d) => n + (d.exercises || []).reduce((a, e) => a + logged(e.sets) + (/Cluster/.test(e.sets) ? 3 : drops(e.sets)), 0), 0);
check('weekly sets, Expert then Advanced', JSON.stringify([R.map(total), A.W.map(total)]) === '[[161,212,200,238],[131,172,160,190]]', [R.map(total), A.W.map(total)]);
const advMins = A.W.map(w => w.days.filter(d => d.exercises).map(d => Math.round(minutes(d))));
advMins.forEach((w, i) => w.forEach((m, j) => check('Advanced is shorter, week ' + (i + 1), m < mins[i][j], [m, mins[i][j]])));

// Nothing an athlete reads may say there is a second version.
['hv-block.html', 'cat-hv.html', 'hv-instructions.html'].forEach(f => {
  const text = read(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  check(f + ' names no version', !/\bRevised\b|Program version|<strong>Original/.test(text));
});

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('High-Volume: every approved fix holds in both versions, updates in Revised only; estimated minutes ' +
  [mins, advMins].map(x => x.map(w => Math.min.apply(null, w) + '–' + Math.max.apply(null, w)).join(' / ')).join(', Advanced '));
