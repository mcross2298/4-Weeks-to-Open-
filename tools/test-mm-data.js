#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mm-data.js: The Modality Matrix, held to the owner's approved revision
   (modality-matrix-revision-roadmap.md)
   --------------------------------------------------------------------------
   Runs the real mm-revision.js over mm-data.js, as an athlete and as the owner
   on Original. Every difference from the frozen original has to be approved.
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
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), got);

function load(store, data) {
  const win = {}, ctx = { window: win, document: { addEventListener() {} }, localStorage: { getItem: k => (k in store ? store[k] : null), setItem() {} } };
  vm.createContext(ctx);
  ['mc-program-version.js', data || 'mm-data.js', 'mc-log-read.js', 'mc-pm-data.js', 'mc-program-progress.js', 'mm-revision.js', 'mm-matrix.js'].forEach(f => vm.runInContext(read(f), ctx));
  return win;
}
const cells = data => {
  const o = {};
  Object.keys(data.PROGRAMS).forEach(id => data.PROGRAMS[id].days.forEach((d, di) => (d.exercises || []).forEach((e, i) =>
    e.w.forEach((x, w) => { o[[id, di + 1, i + 1, w + 1].join('|')] = { name: e.name, sets: x.sets, rest: x.rest, tag: x.tag, note: x.note }; }))));
  return o;
};
const diff = (a, b, f) => Object.keys(a).filter(k => a[k][f] !== b[k][f]);
const lifts = keys => Array.from(new Set(keys.map(k => k.split('|').slice(0, 3).join('|'))));

const V = '{"mm":"original"}';
const was = cells(load({}, 'docs/claude/originals/modality-matrix-original.js').MM_DATA);
const oriWin = load({ mc_program_version_v1: V, mc_pm_owner_seen: '1' });
const revWin = load({ mc_program_version_v1: V });                       // an athlete: the choice is ignored
check('Original changes nothing', oriWin.MC_MM_REVISION.apply(oriWin.MM_DATA) === false && !oriWin.MC_MM_REVISION.revised);
check('an athlete always gets Revised', revWin.MC_MM_REVISION.apply(revWin.MM_DATA) === true);
const ori = cells(oriWin.MM_DATA), rev = cells(revWin.MM_DATA);

// ---- fixes ----
same('fixed names', lifts(diff(was, ori, 'name')), ['p1|4|10']);
same('fixed sets', lifts(diff(was, ori, 'sets')), ['p1|4|10']);
same('fixes change no rest', diff(was, ori, 'rest'), []);
check('Superman counts reps', ori['p1|4|10|1'].sets === '3×AMRAP' && /2 sec/.test(ori['p1|4|10|1'].note));
[ori, rev].forEach((o, v) => {
  check('push press is driven fast, version ' + v, /drive up fast/.test(o['p2|4|2|3'].note));
  Object.keys(o).filter(k => /^p[12].*\|(2|8)\|5$/.test(k)).forEach(k => check('no pairing note ' + k, !/paired|superset the (21s )?working/.test(o[k].note), o[k].note));
});
[oriWin, revWin].forEach(w => Object.values(w.MM_DATA.PROGRAMS).forEach(p => check('stated time ' + p.id, !/^60/.test(p.estPerSession))));

// ---- updates ----
same('eight names change in Revised', lifts(diff(ori, rev, 'name')), ['p1|1|7', 'p1|2|6', 'p1|4|3', 'p1|4|4', 'p1|4|5', 'p1|4|8', 'p2|1|10', 'p3|2|3']);
same("the owner's names (flagship-titles-roadmap.md, phase 4)", ['p1|1|7', 'p1|2|6', 'p1|4|3', 'p1|4|4', 'p1|4|5'].map(k => rev[k + '|1'].name),
  ['DB Pullover', 'DB Concentration Curls', 'Incline Supported High DB Row', 'Prone Incline Rear Delt Flies', 'Prone Incline DB Shrugs']);
check('the Phase 3 tri-set stays at one column (ALL-008)', [1, 2, 3, 4, 5].every(w => rev['p3|2|3|' + w].name === 'Single-Arm Kneeling Cable Row (same column)' && /each arm/.test(rev['p3|2|3|' + w].note)));
check('Phase 1 rows instead of the upright row (XP-08)', [1, 2, 3, 4, 5].every(w => /^Single-Arm DB Row/.test(rev['p1|4|8|' + w].name) && !/elbows drive high|shoulder pump/.test(rev['p1|4|8|' + w].note)));
check('no jump squats', rev['p2|1|10|1'].name === 'Bodyweight Squat (finisher)');
same('tags never change', diff(was, rev, 'tag'), []);
check('Phase 1 keeps its sets and rests', diff(ori, rev, 'sets').concat(diff(ori, rev, 'rest')).every(k => !/^p1/.test(k)));
check('only lifts 2, 5, 6 and 8 change sets', diff(ori, rev, 'sets').every(k => /^p[23]\|\d\|(2|5|6|8)\|/.test(k)));
const COUNT = [5, 5, 3, 3, 3, 4, 4, 4, 4, 3];
const setsOf = s => { const m = /^(\d+)×/.exec(s); return m ? +m[1] : s.split(',').filter(x => !/AMRAP|Cluster/.test(x)).length; };
Object.keys(rev).forEach(k => check('set count ' + k, setsOf(rev[k].sets) === COUNT[k.split('|')[2] - 1], rev[k].sets));
const col = (id, slot) => [1, 2, 3, 4, 5].map(w => rev[id + '|1|' + slot + '|' + w].sets);
same('the approved Phase 2 numbers', col('p2', 2), ['8, 6, 5, 5, 4', '10, 8, 6, 5, 4', '5×6 @ 4-0-1', '5×12', '5×8']);
same('the approved Phase 3 numbers', col('p3', 2), ['10, 8, 8, 6, 6', '20, 15, 12, 10, 8', '5×12 @ 4-0-1', '5×20', '5×15, + 2×AMRAP']);
Object.keys(rev).forEach(k => {
  const [id, , s, w] = k.split('|');
  const n = parseInt(rev[k].rest, 10) || 0;
  if (id === 'p2') check('Phase 2 rest ' + k, n === { 1: 120, 2: 120, 3: 0, 4: 0, 5: 90, 6: 0, 7: 90, 8: 90, 9: 60, 10: 60 }[s], n);
  if (id === 'p3') check('Phase 3 rest ' + k, n === { 1: 90, 2: 60, 3: 0, 4: 0, 5: 60, 6: 0, 7: 60, 8: 60, 9: 45, 10: 45 }[s], n);
  if (id !== 'p1' && s === '2') {
    if (w === '3') check('tempo shows ' + k, /@/.test(rev[k].sets));
    if (id === 'p2') check('no burnout on the bar ' + k, !/AMRAP/.test(rev[k].sets));
  }
  if (s === '8') check('cluster wording ' + k, /lower the weight/.test(rev[k].note));
});

// ---- warm-up, signature lifts, grid ----
Object.values(revWin.MM_DATA.PROGRAMS).forEach(p => p.days.forEach(d => check('warm-up ' + p.id + ' ' + d.session, !!revWin.MC_MM_REVISION.warmCard(d) === !!d.exercises)));
const R = revWin.MC_MM_REVISION;
['p1', 'p2', 'p3'].forEach(id => Object.keys(R.SIGNATURE[id]).forEach(at => {
  const [d, s] = at.split('|');
  check('signature lift ' + id + ' ' + at, revWin.MM_DATA.PROGRAMS[id].days[d].exercises[s].name === R.LIFTS[id][R.SIGNATURE[id][at]]);
}));
const logged = load({ mc_setlog_v1: JSON.stringify({ 'mm-p1|x-incline-db-press': [
  { d: '2026-10-05', sets: { 1: { w: '70', r: '5' }, 2: { w: '75', r: '4' } } }, { d: '2026-10-01', sets: { 1: { w: '75', r: '5' } } }] }) });
check('Phase 2 bench shows the best Phase 1 press', /Phase 1: Incline DB Press, best 75 lb × 5/.test(logged.MC_MM_REVISION.signature('p2', 0, 1)), logged.MC_MM_REVISION.signature('p2', 0, 1));
check('nothing logged claims nothing', !/best/.test(R.signature('p2', 0, 1)) && /Incline DB Press/.test(R.signature('p2', 0, 1)));
check('other lifts carry no line', R.signature('p2', 2, 1) === '');
check('Original shows none of it', oriWin.MC_MM_REVISION.signature('p2', 0, 1) === '' && oriWin.MC_MM_REVISION.warmCard(oriWin.MM_DATA.PROGRAMS.p1.days[0]) === '');

function grid(store) { const w = load(store), el = { innerHTML: '' }; w.MC_MM_MATRIX.mount(el); return el.innerHTML; }
const empty = grid({});
check('15 squares, each a week', (empty.match(/class="mmx-c/g) || []).length === 15 && /mm-p3\.html\?week=5/.test(empty) && !/mmx-c is-(done|now)"/.test(empty));
const done = {};
[1, 2, 3, 4, 6, 7, 8].forEach(d => { done[d] = { ts: '2026-10-0' + d, workoutId: 'x', week: d > 7 ? 2 : 1, logId: 'l' + d }; });
const some = grid({ mc_program_progress_v1: JSON.stringify({ mm: { startedAt: '2026-10-01T00:00:00Z', weeks: 15, perWeek: 7, rest: [5], completed: done, cursor: 9 } }) });
check('a finished week fills', (some.match(/ is-done"/g) || []).length === 1 && /Week 1, Dumbbell, Low-rep, done/.test(some));
check('the open week is marked and counted', /mmx-c is-now" href="mm-p1\.html\?week=2"/.test(some) && />1\/6</.test(some), some.slice(-1500));
check('no grid on Original', grid({ mc_program_version_v1: V, mc_pm_owner_seen: '1' }) === '');

// ---- the owner's limit: 90 minutes ----
function work(s) {
  const t = /@ (\d)-(\d)-(\d)/.exec(s), per = t ? +t[1] + +t[2] + +t[3] : 3, each = /each/.test(s) ? 2 : 1;
  const core = s.replace(/ @ [\d-]+/, ''), m = /^(\d+)×(\d+)?/.exec(core), c = /Cluster ([\d/]+)/.exec(s);
  const reps = m ? Array(+m[1]).fill(+m[2] || 15) : core.split(',').filter(x => !/AMRAP|Cluster/.test(x)).map(x => parseInt(x, 10));
  const sets = reps.map(r => r * per * each);
  if (/\+ 2×AMRAP/.test(s)) sets.push(36, 36);
  return { sets, extra: (c ? c[1].split('/').reduce((a, r) => a + 15 + r * 3 * each, 0) : 0) + (/Drop AMRAP/.test(s) ? 46 : 0) };
}
function minutes(d, w) {
  let t = 7 * 60;
  [[0], [1], [2, 3, 4], [5, 6], [7], [8], [9]].forEach(g => {
    const x = g.map(i => work(d.exercises[i].w[w].sets)), n = Math.max.apply(null, x.map(y => y.sets.length));
    t += 120 + (n - 1) * parseInt(d.exercises[g[g.length - 1]].w[w].rest, 10) + n * (g.length - 1) * 10;
    x.forEach(y => { t += y.sets.reduce((a, b) => a + b, 0) + y.extra; });
  });
  return t / 60;
}
const range = Object.values(revWin.MM_DATA.PROGRAMS).map(p => {
  const m = [];
  p.days.forEach(d => { if (d.exercises) for (let w = 0; w < 5; w++) m.push(Math.round(minutes(d, w))); });
  m.forEach(x => check(p.id + ' is under 90 minutes', x <= 90, x));
  return Math.min.apply(null, m) + '–' + Math.max.apply(null, m);
});

// ---- levels (levels-roadmap.md) ----
const at = (lv, more) => { const w = load(Object.assign({ mc_program_level_v1: JSON.stringify({ mm: lv }) }, more)); w.MC_MM_REVISION.apply(w.MM_DATA); return w; };
const advWin = at('advanced'), adv = cells(advWin.MM_DATA), novWin = at('novice'), nov = cells(novWin.MM_DATA);
check('Expert is the program as written', JSON.stringify(cells(at('expert').MM_DATA)) === JSON.stringify(rev));
same('the owner\'s Original has no level', cells(at('novice', { mc_program_version_v1: V, mc_pm_owner_seen: '1' }).MM_DATA), ori);
same('Advanced keeps every lift, rest and style', diff(rev, adv, 'name').concat(diff(rev, adv, 'rest'), diff(rev, adv, 'tag')), []);
Object.keys(adv).forEach(k => {
  const slot = +k.split('|')[2], s = adv[k].sets, note = adv[k].note, was = rev[k].sets;
  check('Advanced has one set fewer ' + k, (slot === 10 ? s.split(',').length : setsOf(s)) === COUNT[slot - 1] - 1, [was, s]);
  check('Advanced fails only on the drop and the last round ' + k, (s.match(/AMRAP/g) || []).length === (slot >= 9 ? 1 : 0), s);
  if (slot < 9) check('Advanced never says to fail ' + k, !/AMRAP|(?<!short of )failure/.test(note), note);
  if (slot === 8) check('Advanced keeps its mini-sets ' + k, /Cluster (.*)$/.exec(s)[1] === /Cluster (.*)$/.exec(was)[1], s);
  if (/@/.test(was)) check('Advanced keeps the tempo ' + k, /@ (\S+?)(,|$)/.exec(s)[1] === /@ (\S+?)(,|$)/.exec(was)[1], s);
  check('Advanced note reads clean ' + k, note === note.trim() && !/· ·|\S·|  |double-drop|strip|max reps|each set, /.test(note), note);
  check('Advanced note gives no old count ' + k, !/\b(5×5|5×6|3×10|4×12|4 working|3 sets)/.test(note), note);
});
Object.values(advWin.MM_DATA.PROGRAMS).forEach(p => check('Advanced week notes ' + p.id, p.themes.length === 5 && p.themes.every(t => !/AMRAP|5×5|everything/.test(t.text))));
const NP = novWin.MM_DATA.PROGRAMS;
Object.values(NP).forEach(p => {
  check('Novice ' + p.id + ' is three days with a day off after each', p.days.map(d => d.type === 'training' ? 'T' : '-').join('') === 'T-T-T--' && p.days.every((d, i) => d.label === 'Day ' + (i + 1)));
  check('Novice ' + p.id + ' is four weeks', p.themes.length === 4 && p.days.every(d => (d.exercises || []).every(e => e.w.length === 4)));
  p.days.filter(d => d.exercises).forEach(d => check('Novice ' + p.id + ' ' + d.session + ' is 16 sets', d.exercises.length === 6 && d.exercises.reduce((n, e) => n + setsOf(e.w[0].sets), 0) === 16));
});
Object.keys(nov).forEach(k => check('Novice has exact reps and no failure ' + k, /^[23]×\d+( each)?$/.test(nov[k].sets) && !nov[k].tag && !/AMRAP|failure/.test(nov[k].note), nov[k]));
same('the approved novice Full Body A', ['p1', 'p2', 'p3'].map(id => NP[id].days[0].exercises.map(e => e.name.replace(/ \([^)]*\)$/, '') + ' ' + e.w[0].sets)), [
  ['DB Goblet Squat 3×10', 'Flat DB Press 3×10', 'Single-Arm DB Row 3×10', 'DB Romanian Deadlift 3×10', 'Seated DB Shoulder Press 2×10', 'DB Hammer Curl 2×12'],
  ['Barbell Back Squat 3×8', 'Barbell Bench Press 3×8', 'Barbell Bent-Over Row 3×8', 'Barbell RDL 3×8', 'Barbell Overhead Press 2×8', 'EZ-Bar Curl 2×10'],
  ['Plate-Loaded Leg Press 3×12', 'Plate-Loaded Chest Press 3×12', 'Lat Pulldown 3×12', 'Cable Pull-Through 3×12', 'Plate-Loaded Shoulder Press 2×12', 'Cable Bicep Curl 2×15']]);
Object.keys(NP).forEach(id => Object.keys(novWin.MC_MM_REVISION.SIGNATURE[id]).forEach(x => {
  const [d, s] = x.split('|');
  check('Novice signature lift ' + id + ' ' + x, NP[id].days[d].exercises[s].name === novWin.MC_MM_REVISION.LIFTS[id][novWin.MC_MM_REVISION.SIGNATURE[id][x]]);
}));
const novGrid = grid({ mc_program_level_v1: '{"mm":"novice"}' });
check('a novice grid has 12 weeks', (novGrid.match(/class="mmx-c/g) || []).length === 12 && /Week 12, Cable, Week 4/.test(novGrid) && !/Pyramid/.test(novGrid));
// The time each level states, by the same estimate as above.
const stated = p => /(\d+)–(\d+)/.exec(p.estPerSession).slice(1).map(Number);
const spans = {};
Object.values(advWin.MM_DATA.PROGRAMS).forEach(p => p.days.forEach(d => { if (d.exercises) for (let w = 0; w < 5; w++) {
  const m = Math.round(minutes(d, w)); (spans.advanced = spans.advanced || []).push(m);
  check('Advanced ' + p.id + ' ' + d.session + ' takes the time it states', m >= stated(p)[0] - 2 && m <= stated(p)[1] + 2, m);
} }));
Object.values(NP).forEach(p => p.days.forEach(d => { if (d.exercises) {
  const m = Math.round((7 * 60 + d.exercises.reduce((t, e) => { const x = work(e.w[0].sets).sets; return t + 120 + (x.length - 1) * parseInt(e.w[0].rest, 10) + x.reduce((a, b) => a + b, 0); }, 0)) / 60);
  (spans.novice = spans.novice || []).push(m);
  check('Novice ' + p.id + ' ' + d.session + ' takes the time it states', m >= stated(p)[0] - 2 && m <= stated(p)[1] + 2, m);
} }));
const span = l => Math.min.apply(null, spans[l]) + '–' + Math.max.apply(null, spans[l]);

// Nothing an athlete reads may say there is a second version.
['mm-p1.html', 'cat-mm.html', 'mm-instructions.html'].forEach(f => {
  const text = read(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  check(f + ' names no version', !/\bRevised\b|Program version|<strong>Original/.test(text));
});

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('The Modality Matrix: every approved fix holds in both versions, updates in Revised only; estimated minutes by phase ' + range.join(' / ') + ', Advanced ' + span('advanced') + ', Novice ' + span('novice'));
