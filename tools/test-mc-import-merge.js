#!/usr/bin/env node
/*
  test-mc-import-merge.js — restoring an OLDER backup keeps everything newer
  on this device (fleet audit B-DB-004, 2026-12-12).

  R1 made workouts and sets merge-safe on import; every other store was still
  replaced by the file, so a bodyweight, conditioning session, macro day or
  max logged since the backup was erased. planImport() now merges each store
  by the rule mc-sync.js uses for a pull (MC_MERGE.strategyFor/mergeStore).
  Loads the REAL mc-log-read.js, mc-sync.js and mc-export.js into one vm.
*/
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) { if (cond) pass++; else { fail++; console.error('::error::' + name + (detail ? ' — ' + detail : '')); } }

function makeSandbox(seed) {
  const store = Object.assign({}, seed || {});
  const localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    key: (i) => Object.keys(store)[i] || null,
    get length() { return Object.keys(store).length; }
  };
  const sb = { localStorage, console, JSON, Date, Math, setTimeout, clearTimeout, setInterval: () => 0, store,
    document: { addEventListener() {} }, location: {} };
  sb.window = sb; sb.addEventListener = () => {};
  vm.createContext(sb);
  for (const f of ['mc-log-read.js', 'mc-sync.js', 'mc-export.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
  }
  return sb;
}
const J = JSON.stringify;
const device = {
  mc_body_v1: J([{ id: 'b1', date: '2026-11-01', w: 200, ts: 1 }, { id: 'b2', date: '2026-12-08', w: 198, ts: 5 }]),
  mc_cond_log_v1: J([{ id: 'c1', ts: 1 }, { id: 'c2', ts: 5 }]),
  mc_max_v1: J([{ id: 'bench', w: 235, ts: 9 }]),
  mc_daily_v1: J({ '2026-12-08|x': { ts: 5, kcal: 2400 } }),
  mc_ex_notes: J({ 'mm-p1.html': { Bench: 'new note' } }),
  mc_active_prog: J({ id: 'mm' }),
};
const backup = {
  mc_body_v1: [{ id: 'b1', date: '2026-11-01', w: 200, ts: 1 }],
  mc_cond_log_v1: [{ id: 'c1', ts: 1 }],
  mc_max_v1: [{ id: 'bench', w: 225, ts: 2 }, { id: 'squat', w: 315, ts: 2 }],
  mc_daily_v1: { '2026-11-01|x': { ts: 1, kcal: 2600 } },
  mc_ex_notes: { 'mm-p1.html': { Bench: 'old note', Row: 'row note' } },
  mc_active_prog: { id: 'ss' },
  mc_vitals_v1: [{ id: 'v1', ts: 1 }]
};
const sb = makeSandbox(device);
ok('MC_MERGE exposes strategyFor + mergeStore signed out', !!(sb.MC_MERGE && sb.MC_MERGE.strategyFor && sb.MC_MERGE.mergeStore));
ok('strategyFor reads the sync map', sb.MC_MERGE.strategyFor('mc_body_v1') === 'arrayByIdTs' && sb.MC_MERGE.strategyFor('mc_replacements|x.html') === 'dictBase');
const plan = sb.MCExport._planImport(backup, '2026-11-02T00:00:00Z');
const w = plan.writes;
const ids = (a) => (a || []).map((e) => e.id).sort().join(',');
ok('bodyweight logged since the backup survives', ids(w.mc_body_v1) === 'b1,b2', J(w.mc_body_v1));
ok('conditioning logged since the backup survives', ids(w.mc_cond_log_v1) === 'c1,c2', J(w.mc_cond_log_v1));
ok('the newer max wins; the backup adds one the device lacks',
  (w.mc_max_v1 || []).find((e) => e.id === 'bench').w === 235 && ids(w.mc_max_v1) === 'bench,squat', J(w.mc_max_v1));
ok('macro days: both days kept', w.mc_daily_v1 && w.mc_daily_v1['2026-12-08|x'] && w.mc_daily_v1['2026-11-01|x'], J(w.mc_daily_v1));
ok('exercise notes: the device\'s own note wins, and one it lacks comes back (merged lift by lift, F-027)',
  J(w.mc_ex_notes['mm-p1.html']) === J({ Bench: 'new note', Row: 'row note' }), J(w.mc_ex_notes));
ok('an older backup does not switch the active program', J(w.mc_active_prog) === J({ id: 'mm' }), J(w.mc_active_prog));
ok('every exportable store has a merge rule, so nothing falls back to replace',
  plan.replaced.every((k) => !device[k]));
ok('a store empty on the device is filled from the backup', ids(w.mc_vitals_v1) === 'v1' && plan.replaced.indexOf('mc_vitals_v1') >= 0);
const text = sb.MCExport._describe(plan);
ok('the confirm text says newer device data is kept', /keeping everything newer/.test(text) && !/Replaced with the backup/.test(text), text);

if (fail) { console.error(`\ntest-mc-import-merge: ${pass} passed, ${fail} FAILED`); process.exit(1); }
console.log(`test-mc-import-merge: all ${pass} assertions passed`);
