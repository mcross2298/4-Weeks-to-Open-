#!/usr/bin/env node
'use strict';
/* test-coach-answers.js: the coach against answers worked out by hand.

     node tools/test-coach-answers.js

   Every line of tools/coach-answers.txt is a workout somebody could log, and the
   next weight, one-rep max or calories it should give. Lines are read and compared
   here; none of the app's own reading of a plan is used to decide what is right.
   The planted faults at the end prove it would notice a coach that is wrong.       */
const fs = require('fs'), path = require('path'), Module = require('module');
const root = path.join(__dirname, '..');
const FLOOR = 125;   // fewer answers checked than this is a failure, not a smaller pass

const kv = {};
global.localStorage = { getItem: (k) => (k in kv ? kv[k] : null), setItem: (k, v) => { kv[k] = String(v); }, removeItem: (k) => { delete kv[k]; } };
global.location = { pathname: '/answers.html' };

// A module of the app, with a fault put in it when `fault` is given.
function load(file, fault) {
  const f = path.join(root, file);
  if (!fault) return require(f);
  const src = fs.readFileSync(f, 'utf8');
  if (!src.includes(fault[0])) throw new Error('the planted fault no longer fits ' + file + ': ' + fault[0]);
  const m = new Module(f, module);
  m.filename = f; m.paths = Module._nodeModulePaths(root);
  m._compile(src.replace(fault[0], () => fault[1]), f);
  return m.exports;
}

const lines = fs.readFileSync(path.join(__dirname, 'coach-answers.txt'), 'utf8').split('\n')
  .map((t, i) => ({ n: i + 1, t: t.trim() })).filter((x) => x.t && x.t[0] !== '#')
  .map((x) => ({ n: x.n, f: x.t.split('|').map((s) => s.trim()) }));

const readSet = (t) => {
  const m = t.match(/^([\d.]+|-)x([\d+]+|-)(!?)$/);
  if (!m) throw new Error('cannot read the set "' + t + '"');
  return { w: m[1] === '-' ? '' : m[1], r: m[2] === '-' ? '' : m[2], rpe: m[3] ? 'F' : undefined };
};
const WORD = { progress: 'up', repeat: 'same', hold: 'hold', match: 'match' };

function run(suggest, strain, log) {
  const wrong = [], n = { next: 0, max: 0, kcal: 0 };
  lines.forEach(({ n: line, f }) => {
    let want, got;
    if (f[0] === 'max') {
      n.max++;
      const s = readSet(f[2]);
      want = +f[3]; got = log.e1rm(s.w, s.r, f[1]);
      if (got !== want) wrong.push(`line ${line}: ${f[1]} ${f[2]} is a max of ${want}, the app says ${got}`);
    } else if (f[0] === 'kcal') {
      n.kcal++;
      const m = f[3].match(/^(\d+) of (\S+)$/), s = readSet(m[2]);
      const sets = Array.from({ length: +m[1] }, () => ({ name: 'Barbell Curl', weight: s.w, reps: s.r }));
      got = strain.session({ duration: f[1] + ' min', sets }, +f[2]).kcal;
      if (!(got >= +f[4] - 1 && got <= +f[5] + 1)) wrong.push(`line ${line}: ${f[1]} min of ${f[3]} at ${f[2]} lb is ${f[4]} to ${f[5]} calories, the app says ${got}`);
    } else {
      n.next++;
      const sets = {};
      f[2].split(/\s+/).map(readSet).forEach((s, i) => { sets[i + 1] = s; });
      kv.mc_setlog_v1 = JSON.stringify({ 'answers|x': [{ d: '2020-01-06', ts: Date.UTC(2020, 0, 6), sets }] });
      const plan = f[1].replace(/(\d)x/g, '$1×');
      const a = suggest.suggestFor('x', f[0], plan);
      got = a ? WORD[a.status] + ' ' + a.w + (/goal/.test(f[3]) ? ' goal ' + (a.r || []).join(',') : '') : 'nothing';
      want = f[3];
      if (got !== want) wrong.push(`line ${line}: ${f[0]} ${f[1]}, last time ${f[2]}: should be "${want}", the app says "${got}"`);
    }
  });
  return { wrong, n };
}

// The modules load as plain functions only while there is no window.
const setlog = load('mc-setlog.js'), log = load('mc-log-read.js');
const suggest = load('mc-suggest.js'), strain = load('mc-strain.js');
const win = { MCSetlogUtil: Object.assign({}, setlog, { histKey: (id) => 'answers|' + id }), MC_LOG: log };
global.window = win;

const real = run(suggest, strain, log);
const total = real.n.next + real.n.max + real.n.kcal;
console.log(`coach answers: ${real.n.next} next weights, ${real.n.max} maxes, ${real.n.kcal} calorie figures; ${real.wrong.length} wrong`);
real.wrong.forEach((w) => console.log('  ✗ ' + w));
let bad = real.wrong.length > 0;
if (total < FLOOR) { console.log(`  ✗ only ${total} answers were checked; at least ${FLOOR} are expected`); bad = true; }

// The check has to notice these. Each is a fault the app has had, or one like it.
[
  ['a set left empty counts as done', 'mc-suggest.js', ['return !isNaN(r) && r >= targets[i];', 'return isNaN(r) || r >= targets[i];']],
  ['a missed set still earns more weight', 'mc-suggest.js', ["if (working.length < targets.length) return { status: 'repeat', w: W };", '']],
  ['dumbbells go up 10 a hand', 'mc-suggest.js', ["if (equip === 'Dumbbell') inc = Math.min(inc, 5);", '']],
  ['calories run to 9 METs', 'mc-strain.js', ['var MET_MAX = 6.0;', 'var MET_MAX = 9.0;']],
].forEach(([name, file, fault]) => {
  delete global.window;
  const broken = load(file, fault);
  global.window = win;
  const r = file === 'mc-suggest.js' ? run(broken, strain, log) : run(suggest, broken, log);
  if (r.wrong.length > real.wrong.length) console.log(`  ✓ planted: ${name} (${r.wrong.length} answers wrong)`);
  else { console.log(`  ✗ planted, and not noticed: ${name}`); bad = true; }
});
process.exit(bad ? 1 : 0);
