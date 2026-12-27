#!/usr/bin/env node
'use strict';
/* test-btl-data.js: Built to Last matches built-to-last-roadmap.md, and btl-coach.js
   suggests the weights the plan describes.      node tools/test-btl-data.js */
const B = require('../btl-data.js'), C = require('../btl-coach.js'), SL = require('../mc-setlog.js');
const catalog = {};
(() => { const w = {}; new Function('window', require('fs').readFileSync(__dirname + '/../exercise-catalog.js', 'utf8') + ';window.X=EXERCISES')(w); w.X.forEach((e) => { catalog[e.name] = e; }); })();
let pass = 0, fail = 0;
const ok = (name, good, got) => { if (good) pass++; else { fail++; console.error('  ✗ ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got))); } };
const sets = (s) => SL.setCount(SL.stripDrop(s));

const HEAVY = { expert: ['4×5', '5×5', '5×5', '6×4', '6×4', '6×4', '6×4'], advanced: ['3×5', '4×5', '4×5', '5×4', '5×4', '5×4', '5×4'] };
for (const level of ['expert', 'advanced']) {
  const weeks = B.weeks(level);
  ok(level + ': eight weeks of seven days', weeks.length === 8 && weeks.every((w) => w.days.length === 7));
  weeks.forEach((w, i) => {
    const at = level + ' week ' + (i + 1), lifting = w.days.filter((d) => d.exercises), prove = i === 7;
    ok(at + ': four lifting days, then conditioning, active rest, rest', w.days.map((d) => d.type).join() === 'training,training,conditioning,training,training,activerest,rest');
    const by = (kind) => lifting.map((d) => d.exercises.filter((e) => e.coach === kind));
    ok(at + ': a test on every main lift in weeks 1 and 8 only', by('test').every((t) => t.length === (i === 0 || prove ? 1 : 0) && t.every((e) => e.sets === (prove ? '1×5+' : '1×5-8'))));
    if (prove) ok(at + ': the day says which lift is tested, and names no light lift', lifting.every((d) => / test$/.test(d.focus) && !/heavy|light/.test(d.focus)), lifting.map((d) => d.focus));
    if (!prove) {
      ok(at + ': each main lift is heavy once and light once', ['heavy', 'light'].every((k) => by(k).map((l) => l[0].lift).sort().join() === B.LIFTS.map((l) => l.name).sort().join()));
      ok(at + ': heavy sets', by('heavy').every((l) => l[0].sets === HEAVY[level][i]), by('heavy').map((l) => l[0].sets));
    }
    lifting.forEach((d) => {
      const here = at + ' ' + d.session, ex = d.exercises;
      ok(here + ': ' + (prove ? 4 : 8) + ' lifts', d.exCount === (prove ? 4 : 8), d.exCount);
      ok(here + ': explosive work first', /Explosive|Jump/.test(ex[0].name));
      ok(here + ': one drop set, except in weeks 7 and 8', ex.filter((e) => SL.parseDrop('', e.sets).is).length === (i > 5 ? 0 : 1));
      ok(here + ': pairs come in twos', ex.filter((e) => e.group === 'Superset').length === 2 && ex.filter((e) => e.group === 'Short-rest block').length === (prove ? 0 : 2));
      ex.forEach((e) => ok(here + ': ' + e.name + ' is in the catalog', !!catalog[e.name.replace(/ \((light|test)\)$/, '')]));
      if (d.session === 'Lower 2 & Core' && !prove) ok(here + ': the block is abs', ex.slice(-2).every((e) => catalog[e.name].muscle === 'Core'), ex.slice(-2).map((e) => e.name));
    });
  });
}
// Advanced: one set fewer on every lift, the tests untouched, the same week 8.
const E = B.weeks('expert'), A = B.weeks('advanced');
E.forEach((w, i) => w.days.forEach((d, j) => (d.exercises || []).forEach((e, k) => {
  const a = A[i].days[j].exercises[k], same = i === 7 || e.coach === 'test';
  ok('Advanced week ' + (i + 1) + ' ' + d.session + ' ' + e.name, a.name === e.name && sets(a.sets) === sets(e.sets) - (same ? 0 : 1), [e.sets, a.sets]);
})));

// The weights. A store shaped the way mc-setlog.js writes one.
const L = B.LIFTS[0].name, store = {};
const log = (name, week, day, w, reps, sc) => {
  const k = 'btl-block|x-' + name.replace(/ /g, '-').toLowerCase(), s = { d: day, sets: {} };
  reps.forEach((r, i) => { s.sets[i + 1] = { w: String(w), r: String(r), sc: sc, wk: 'btl|' + week }; });
  (store[k] = store[k] || []).push(s);
};
const say = (kind, week, w, why) => { const a = C.advise(store, kind, L, week); ok(why, a.w === w, a); return a.text; };
say('heavy', 1, 0, 'nothing suggested before the test');
say('light', 2, 0, 'nor on a light day');
log(L + ' (test)', 1, '2026-01-05', 200, [7], '1×5-8');
say('heavy', 1, 180, 'week 1 is 90% of the test');
log(L, 1, '2026-01-05', 180, [5, 5, 5, 5], '4×5');
say('light', 1, 145, 'light is 80% of the heavy weight');
say('heavy', 2, 185, 'every rep hit: the smallest jump');
log(L, 2, '2026-01-12', 185, [5, 5, 5, 5, 4], '5×5');
say('heavy', 3, 185, 'a rep missed: the same weight');
log(L, 3, '2026-01-19', 185, [5, 5, 5, 5], '5×5');
say('heavy', 4, 200, 'week 4 starts at the test weight');
log(L, 4, '2026-01-26', 200, [4, 4, 4, 4, 4], '6×4');
say('heavy', 5, 200, 'a set left out is a miss');
log(L, 5, '2026-02-02', 200, [4, 4, 4, 4, 4, 4], '6×4');
say('heavy', 6, 205, 'then up again');
log(L, 6, '2026-02-09', 205, [4, 4, 4, 4, 4, 4], '6×4');
say('heavy', 7, 200, 'week 7 goes back to week 4');
ok('week 8 shows week 1', /200 lb × 7/.test(say('test', 8, 200, 'week 8 is week 1\'s weight')));
const result = (reps, w) => C.compare({ w: 200, r: 7 }, { w: w || 200, r: reps });
ok('two more reps is a clear sign', /clear sign/.test(result(9)) && !/clear sign/.test(result(8)));
ok('one more is not oversold', /1 more rep\. Two or more/.test(result(8)));
ok('the same and fewer are said plainly', /same as/.test(result(7)) && /Fewer/.test(result(6)));
ok('a different weight is not compared', /don't compare/.test(result(9, 205)));
log(L + ' (test)', 8, '2026-02-23', 200, [10], '1×5-8');
let r = C.results(store, B.LIFTS)[0];
ok('the table has both tests', r.was.r === 7 && r.now.r === 10, r);
// A second run starts over: last run's weeks must not feed it.
log(L + ' (test)', 1, '2026-03-02', 215, [6], '1×5-8');
say('heavy', 1, 195, 'a second run uses its own test');
say('heavy', 2, 195, 'and none of the first run\'s weeks');
r = C.results(store, B.LIFTS)[0];
ok('and its own week 8', r.was.w === 215 && !r.now, r);
ok('a broken store does not throw', C.advise({ 'btl-block|x-barbell-bench-press': 'x' }, 'heavy', L, 3).w === 0);

console.log(fail ? 'test-btl-data: ' + fail + ' FAILED of ' + (pass + fail) : 'test-btl-data: all ' + pass + ' checks passed');
process.exit(fail ? 1 : 0);
