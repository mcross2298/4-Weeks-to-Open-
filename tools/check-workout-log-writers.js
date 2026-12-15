#!/usr/bin/env node
'use strict';
/* ==========================================================================
   check-workout-log-writers.js — one writer for mc_workout_log_v1
   --------------------------------------------------------------------------
   Flagship readiness R1 (D-38, D-24). Five places appended to the workout log
   with their own copy of read-unshift-slice-write, and two more deleted from
   it. The copies drifted the way copies do: three conditioning pages skipped
   the storage-full warning, none of them stamped the id mc-sync.js dedupes
   on, run-workout.html banked zero sets through a key Phase 2.1 had retired,
   and a delete left nothing behind for a sync to respect, so the next pull
   brought the workout straight back.

   mc-log-read.js now owns every write: appendWorkout(), deleteWorkouts(),
   clearWorkouts() and writeWorkoutLog() (the import merge). This gate fails
   on any other file that writes the store directly — setItem, removeItem or
   the shared writeStore() — whether it names the key as a literal or through
   a variable bound to it (`var WL_KEY = 'mc_workout_log_v1'`).

   Not counted, deliberately: mc-sync.js writes every synced store through one
   generic writeVal(key, ...) and never names this key at a write site — that
   is the merge path, and it applies the same deletion records (see its
   mergeWorkoutLog()). A generic loop over a key LIST is likewise invisible to
   a static check, which is why mc-export.js routes this store through
   writeWorkoutLog() explicitly rather than relying on the gate.

   Run: node tools/check-workout-log-writers.js
   ========================================================================== */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const KEY = 'mc_workout_log_v1';
const OWNER = 'mc-log-read.js';

const files = execSync('git ls-files "*.js" "*.html"', { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(Boolean)
  // generated copies of their members (tools/bundles.json, flagship readiness J)
  .filter(f => !require('./bundle-outputs').isBundle(f))
  // tools/ seed fixtures into the store on purpose; GO_LIVE/ is scratch-listed
  // evidence. Both are excluded by every other gate in this tree.
  .filter(f => !f.startsWith('tools/') && !f.startsWith('GO_LIVE/'));

// Same comment stripper as check-log-readers.js: a header that QUOTES an old
// write to explain what it replaced is not a live write. Newlines are kept so
// the line numbers in the report are real.
function decomment(src) {
  return src.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/[^\n]*/g,
    (mm, pre) => (pre || '') + mm.slice((pre || '').length).replace(/[^\n]/g, ' '));
}
function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

const offenders = [];
let scanned = 0;
for (const f of files) {
  if (f === OWNER) continue;
  let src;
  try { src = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { continue; }
  if (src.indexOf(KEY) === -1) continue;
  scanned++;
  src = decomment(src);
  const names = ["'" + KEY + "'", '"' + KEY + '"'].map(esc);
  const bind = /(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*['"]mc_workout_log_v1['"]/g;
  let b;
  while ((b = bind.exec(src))) names.push(esc(b[1]) + '\\b');
  const write = new RegExp('\\b(setItem|removeItem|writeStore)\\s*\\(\\s*(?:' + names.join('|') + ')\\s*[,)]', 'g');
  let m;
  while ((m = write.exec(src))) {
    const line = src.slice(0, m.index).split('\n').length;
    offenders.push(`${f}:${line} ${m[1]}()`);
  }
}

if (offenders.length) {
  console.error('check-workout-log-writers: FAIL — ' + offenders.length + ' direct write(s) to ' + KEY + ':');
  offenders.forEach(o => console.error('  ' + o));
  console.error('\nRoute it through ' + OWNER + ': MC_LOG.appendWorkout(entry), MC_LOG.deleteWorkouts(keys),');
  console.error('MC_LOG.clearWorkouts() or MC_LOG.writeWorkoutLog(arr). See flagship-readiness-roadmap.md R1.');
  process.exit(1);
}
// ---- the Finish path's other athlete-data writes (fleet audit B-WIRE-005) --
// A full device used to lose the session summary, the set-log cleanup and the
// streak's activity mark with no message: each was a bare setItem inside an
// empty catch. In these files every localStorage.setItem must either be the
// fallback inside a writeStore-first helper (a writeStore within the 4 lines
// above it) or write one of the device-only UI flags named here.
const FINISH_PATH = ['mc-finish.js', 'mc-cond.js'];
const UI_FLAGS = ['PUSH_ASKED_KEY', "'mc_storage_persist_asked'"];
const silent = [];
for (const f of FINISH_PATH) {
  const lines = decomment(fs.readFileSync(path.join(ROOT, f), 'utf8')).split('\n');
  lines.forEach((ln, i) => {
    const m = /localStorage\.setItem\s*\(\s*([^,]+),/.exec(ln);
    if (!m) return;
    if (UI_FLAGS.includes(m[1].trim())) return;
    if (lines.slice(Math.max(0, i - 4), i + 1).some(l => /writeStore/.test(l))) return;
    silent.push(`${f}:${i + 1} setItem(${m[1].trim()}, …)`);
  });
}
if (silent.length) {
  console.error('check-workout-log-writers: FAIL — ' + silent.length + ' Finish-path write(s) bypass MC_LOG.writeStore:');
  silent.forEach(o => console.error('  ' + o));
  console.error('\nWrite through putStore() (mc-finish.js) or MC_LOG.writeStore(), so a full device shows the');
  console.error('storage-full banner and records it in Diagnostics. A device-only UI flag goes in UI_FLAGS.');
  process.exit(1);
}

// ---- every synced store, app-wide (fleet audit B-WIRE-005, rest) ---------
// A synced store is athlete data that follows the account (store-registry.json
// `sync`). Written with a bare setItem in an empty catch, a full device drops
// it with no banner and no Diagnostics line. So a write of one must go through
// MC_LOG.writeStore (a writeStore within the 4 lines above it, which covers
// the `window.MC_LOG && MC_LOG.writeStore ? … : localStorage.setItem(…)` shape
// used where mc-log-read.js may not be loaded), or be one of the sites below
// that already tell the athlete themselves. Keys are resolved from a string
// literal or a `var/const/let NAME = 'mc_…'` in the same file; a key built at
// runtime is not seen.
const REG = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-registry.json'), 'utf8')).stores;
const SYNCED = new Set(Object.keys(REG).filter(k => REG[k].sync && REG[k].storage !== 'session'));
const HANDLED = {
  'build-workout.html mc_custom_workouts_v1': 'setSaved() returns false and records MC_ERRLOG; the caller keeps the draft',
  'import.html mc_custom_workouts_v1': 'a failed save shows "out of storage space" and stays on the page',
  'mc-habits.js mc_habits_v1': 'the catch records MC_ERRLOG storage',
  'workout-settings.html mc_notify_v1': 'Save changes shows "Could not save — this device is out of storage."',
};
const appFiles = execSync("git ls-files '*.js' '*.html'", { cwd: ROOT }).toString().trim().split('\n')
  .filter(f => !/^(tools|GO_LIVE|docs|supabase|tests)\//.test(f) && !require('./bundle-outputs').isBundle(f));
const rawSynced = [];
for (const f of appFiles) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const vars = {};
  for (const m of src.matchAll(/(?:var|const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*['"](mc_[\w|]+)['"]/g)) vars[m[1]] = m[2];
  const lines = src.split('\n');
  lines.forEach((ln, i) => {
    for (const m of ln.matchAll(/localStorage\.setItem\(\s*([^,]+?)\s*,/g)) {
      const a = m[1].trim(), lit = /^['"](mc_[\w|]+)['"]$/.exec(a);
      const key = lit ? lit[1] : vars[a];
      if (!key || !SYNCED.has(key) || HANDLED[f + ' ' + key]) continue;
      if (lines.slice(Math.max(0, i - 4), i + 1).some(l => /writeStore/.test(l))) continue;
      rawSynced.push(`${f}:${i + 1} setItem(${key}, …)`);
    }
  });
}
if (rawSynced.length) {
  console.error('check-workout-log-writers: FAIL — ' + rawSynced.length + ' write(s) of a synced store bypass MC_LOG.writeStore:');
  rawSynced.forEach(o => console.error('  ' + o));
  console.error('\nWrite it as (window.MC_LOG && MC_LOG.writeStore) ? MC_LOG.writeStore(k, v) : localStorage.setItem(k, v),');
  console.error('so a full device shows the storage-full banner. A site that already tells the athlete goes in HANDLED, with how.');
  process.exit(1);
}

console.log('check-workout-log-writers: OK — ' + scanned + ' files reference ' + KEY + ', none writes it outside ' + OWNER);
