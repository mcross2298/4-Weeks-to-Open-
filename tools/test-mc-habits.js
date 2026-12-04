#!/usr/bin/env node
'use strict';
/* test-mc-habits.js — mc-habits.js's store and math, and the sync rule it
   relies on. Runs the real module in a vm with a stub localStorage, and the
   real mergeDictByTs from mc-sync.js through MCSync's test exports. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

let pass = 0, fail = 0;
function ok(cond, label) { if (cond) pass++; else { fail++; console.error('  ✗ ' + label); } }

function sandbox(now) {
  const store = {};
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(now); }
    static now() { return now; }
  }
  const events = [];
  const ctx = {
    Date: FakeDate,
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    document: { addEventListener() {}, dispatchEvent(e) { events.push(e); }, querySelector() { return null; } },
    CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
    JSON, Math, isFinite, parseFloat, Object, Array, String
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'mc-habits.js'), 'utf8'), ctx, { filename: 'mc-habits.js' });
  return { H: ctx.MC_HABITS, store, events };
}

// Noon, local time, Thursday 2026-12-03.
const NOW = new Date(2026, 11, 3, 12, 0, 0).getTime();
const { H, store, events } = sandbox(NOW);

// 1. The day key is the LOCAL date, padded.
ok(H.dayKey() === '2026-12-03', 'dayKey is the local date');
ok(H.dayKey(new Date(2026, 0, 5)) === '2026-01-05', 'dayKey pads month and day');

// 2. An empty day reads as all-off, never throws.
let r = H.get();
ok(!r.creatine && !r.protein && r.meals.join() === '0,0,0' && r.walkMin === 0, 'empty day reads as all off');
store.mc_habits_v1 = '{not json';
ok(H.get().creatine === false, 'corrupt store reads as empty');
store.mc_habits_v1 = '[]';
ok(H.get().creatine === false, 'an array store reads as empty');
delete store.mc_habits_v1;

// 3. set() patches, stamps ts and announces the change.
H.set(null, { creatine: true });
r = H.get();
ok(r.creatine === true && r.ts === NOW, 'set stamps ts');
ok(events.some(e => e.type === 'mc:habits-changed'), 'set dispatches mc:habits-changed');
H.set(null, { proteinG: 180, protein: true, meals: [1, 0, 1] });
r = H.get();
ok(r.creatine && r.protein && r.proteinG === 180, 'a later patch keeps earlier fields');

// 4. Walking: 5 min per after-meal walk plus extra minutes; bad input is 0.
ok(H.walkMinutes(r) === 10, 'two meal walks = 10 min');
H.set(null, { walkMin: 22 });
ok(H.walkMinutes(H.get()) === 32, 'extra minutes add on');
ok(H.walkMinutes({ meals: [1, 1, 1], walkMin: 'abc' }) === 15, 'non-numeric extra minutes count as 0');
ok(H.walkMinutes({ meals: [1], walkMin: -5 }) === 5, 'negative extra minutes count as 0');

// 5. doneCount: creatine, protein, and all three meal walks.
ok(H.doneCount(H.get()) === 2, 'walks count only when all three are done');
H.set(null, { meals: [1, 1, 1] });
ok(H.doneCount(H.get()) === 3, 'three of three');

// 6. Zone 2 over the last 7 local days: walking + logged cardio of the named
//    routines only, and nothing older than 7 days.
const all = JSON.parse(store.mc_habits_v1);
all['2026-11-28'] = { meals: [1, 1, 0], walkMin: 30, ts: 1 };   // 6 days ago: counts (40)
all['2026-11-26'] = { meals: [1, 1, 1], walkMin: 60, ts: 1 };   // 7 days ago: outside
store.mc_habits_v1 = JSON.stringify(all);
store.mc_cond_log_v1 = JSON.stringify([
  { routineId: 'ff-zone2', date: new Date(2026, 11, 1, 7).toISOString(), timeSec: 3000 },  // 50 min, counts
  { routineId: 'ff-moderate', date: new Date(2026, 11, 2, 7).toISOString(), timeSec: 1800 }, // not Zone 2
  { routineId: 'ff-zone2', date: new Date(2026, 10, 25, 7).toISOString(), timeSec: 3600 }  // too old
]);
const z = H.zone2Week({ zone2Routines: ['ff-zone2'] });
ok(z.walk === 15 + 22 + 40, 'walking sums the last 7 days only (got ' + z.walk + ')');
ok(z.cardio === 50, 'cardio counts only the named routines inside the window (got ' + z.cardio + ')');
ok(z.total === z.walk + z.cardio, 'total = walking + cardio');
ok(H.zone2Week({}).cardio === 0, 'no routines named = no cardio counted');
store.mc_cond_log_v1 = '{"bad":1}';
ok(H.zone2Week({ zone2Routines: ['ff-zone2'] }).cardio === 0, 'a non-array cond log is ignored');

// 7. weekSoFar: from the open program week's first day, or the last 7.
{
  const S = sandbox(new Date(2026, 11, 10, 12).getTime());   // Thu Dec 10
  S.store.mc_habits_v1 = JSON.stringify({
    '2026-12-03': { creatine: true, protein: true, meals: [1, 0, 0] },  // before this window
    '2026-12-07': { creatine: true, meals: [1, 0, 0] },
    '2026-12-08': { protein: true, walkMin: 10 },
    '2026-12-10': { creatine: true, protein: true }
  });
  let w = S.H.weekSoFar({ weekFrom: '2026-12-08' });
  ok(w.inProgram && w.days === 3, 'program week from Dec 8: day 3 (got ' + w.days + ')');
  ok(w.creatine === 1 && w.protein === 2 && w.walk === 1, 'counts only Dec 8-10 (got ' + [w.creatine, w.protein, w.walk] + ')');
  w = S.H.weekSoFar({ weekFrom: '2026-12-01' });
  ok(w.inProgram && w.days === 10, 'a stretched week (a missed day) counts past 7 (got ' + w.days + ')');
  w = S.H.weekSoFar({});
  ok(!w.inProgram && w.days === 7 && w.creatine === 2 && w.walk === 2, 'no open week: the last 7 days (got ' + [w.days, w.creatine, w.walk] + ')');
  w = S.H.weekSoFar({ weekFrom: '2026-12-20' });
  ok(!w.inProgram && w.days === 7, 'a week starting in the future falls back to the last 7 days');
  ok(S.H.weekSoFar({ weekFrom: 'nope' }).days === 7, 'a bad date falls back to the last 7 days');
}

// 7b. Back-filling a missed day: up to 6 days back, never before the start.
{
  const S = sandbox(new Date(2026, 11, 10, 12).getTime());   // Thu Dec 10
  ok(S.H.maxBack({}) === 6, 'no start: 6 days back');
  ok(S.H.maxBack({ startedAt: new Date(2026, 11, 8, 18).toISOString() }) === 2, 'started Dec 8: back to Dec 8 only (2 days)');
  ok(S.H.maxBack({ startedAt: new Date(2026, 10, 1).toISOString() }) === 6, 'an old start: still 6 days');
  ok(S.H.maxBack({ startedAt: new Date(2026, 11, 10, 9).toISOString() }) === 0, 'started today: no back-fill');
  ok(S.H.maxBack({ startedAt: 'nope' }) === 6, 'a bad start: 6 days');
  S.H.set('2026-12-08', { creatine: true });
  ok(S.H.get('2026-12-08').creatine && !S.H.get('2026-12-10').creatine, 'a back-filled day is written under its own date, not today');
}

// 8. Sync: the store is dictByTs in mc-sync.js, and that merge keeps the later
//    edit of each day while keeping days only one device has.
const syncSrc = fs.readFileSync(path.join(ROOT, 'mc-sync.js'), 'utf8');
ok(/'mc_habits_v1':\s*'dictByTs'/.test(syncSrc), "mc-sync.js syncs mc_habits_v1 with 'dictByTs'");
const exportSrc = fs.readFileSync(path.join(ROOT, 'mc-export.js'), 'utf8');
ok(/'mc_habits_v1'/.test(exportSrc), 'mc-export.js backs mc_habits_v1 up');
const m = syncSrc.match(/function mergeDictByTs\(local, remote\) \{[\s\S]*?\n  \}/);
ok(!!m, 'found mergeDictByTs in mc-sync.js');
if (m) {
  const mergeDictByTs = vm.runInNewContext('(' + m[0] + ')');
  const phone = { '2026-12-03': { creatine: true, ts: 200 }, '2026-12-02': { protein: true, ts: 50 } };
  const tablet = { '2026-12-03': { creatine: false, protein: true, ts: 100 }, '2026-12-01': { sauna: true, ts: 10 } };
  const out = mergeDictByTs(phone, tablet);
  ok(out['2026-12-03'].ts === 200 && out['2026-12-03'].creatine === true, 'the later edit of a day wins');
  ok(out['2026-12-02'] && out['2026-12-01'], 'days on one device only are kept');
  ok(mergeDictByTs(tablet, phone)['2026-12-03'].ts === 200, 'merge order does not change the winner');
}

console.log('mc-habits tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
