#!/usr/bin/env node
'use strict';
process.env.TZ = 'America/New_York';   // a zone with clock changes
/* ==========================================================================
   test-mc-normal.js — "what's normal" (command-center-roadmap.md PR 3).
   Runs the real mc-log-read.js and mc-recap.js in a vm sandbox and checks
   MC_RECAP.weekNormal(): the average of the up to six calendar weeks before
   a week that have training in them, an empty week left out, nothing older
   than six weeks counted, and null until there are three weeks to go on.
   Run: node tools/test-mc-normal.js
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let pass = 0, fail = 0;
function eq(name, a, b) {
  const good = JSON.stringify(a) === JSON.stringify(b);
  if (good) pass++; else { fail++; console.error('::error::' + name + '\n   got ' + JSON.stringify(a) + '  want ' + JSON.stringify(b)); }
}
const SRC = f => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');

// Wednesday noon, `weeksBack` calendar weeks before this one (Mon-Sun).
function wedOf(weeksBack) {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 2 - 7 * weeksBack);
  return d.toISOString();
}
function session(weeksBack, n, sets) {
  const set = { name: 'Bench Press', weight: 100, reps: 10 };
  return { id: 'w' + weeksBack + '-' + n, date: wedOf(weeksBack), sets: Array.from({ length: sets }, () => Object.assign({}, set)) };
}
function load(log, now) {
  class At extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return new Date(now).getTime(); } }
  const store = { mc_workout_log_v1: JSON.stringify(log) };
  const sb = {
    window: {}, Date: now ? At : Date,
    document: { readyState: 'complete', getElementById() { return null; }, addEventListener() {} },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    }
  };
  vm.createContext(sb);
  vm.runInContext(SRC('mc-log-read.js'), sb);
  sb.window.MC_MUSCLES = { classify: n => (/squat/i.test(n) ? { id: 'legs', label: 'Legs' } : { id: 'chest', label: 'Chest' }) };
  vm.runInContext(SRC('mc-recap.js'), sb);
  return sb.window.MC_RECAP;
}

{
  const R = load([
    session(0, 1, 7),                                  // this week: not part of its own normal
    session(1, 1, 10), session(1, 2, 10),               // 2 sessions, 20 sets
    session(2, 1, 10), session(2, 2, 10), session(2, 3, 10),
    session(4, 1, 5),                                   // week 3 is empty
    session(7, 1, 40)                                   // older than six weeks
  ]);
  const n = R.weekNormal(0);
  eq('weeks with training only', n.weeks, 3);
  eq('sessions averaged', n.sessions, 2);
  eq('sets averaged', n.sets, Math.round(55 / 3));
  eq('tonnage averaged (weight x reps)', n.tonnage, Math.round(55000 / 3));
  eq('this week is the same arithmetic', R.statsForWeek(0).sets, 7);
  eq('a past week has its own normal (offset 1: weeks 2..7, three with training)', R.weekNormal(1).weeks, 3);
}

{
  const R = load([session(1, 1, 10), session(2, 1, 10)]);
  eq('fewer than three weeks: no normal yet', R.weekNormal(0), null);
}

{
  // value-stream-roadmap.md: weeks run Monday 00:00 to Monday 00:00 through a
  // clock change. Meaningful in a zone that has one, so CI pins TZ below.
  for (const [now, back] of [['2026-11-04T12:00:00', 1], ['2027-03-17T12:00:00', 1]]) {
    const w = load([], now).statsForWeek(back), at = t => [new Date(t).getDay(), new Date(t).getHours()];
    eq('week bounds before ' + now, [at(w.start), at(w.end)], [[1, 0], [1, 0]]);
  }
  // Older than the newest 200: still counted, from the archive.
  const L = [session(3, 1, 4)], arch = load([]);
  eq('no archive, no week', arch.statsForWeek(3).sessions, 0);
  eq('three weeks back is counted', load(L).statsForWeek(3).sessions, 1);
  const src = SRC('mc-recap.js') + SRC('dashboard.html');
  eq('Home and the pulse strip show the Monday week', [/const s=MC_RECAP\.statsForWeek\(0\)/.test(src), /var wk = statsForWeek\(0\);\s+var hasReady/.test(src)], [true, true]);
}

{
  const R = load([]);
  eq('no history: no normal', R.weekNormal(0), null);
}

// stats-tiles-roadmap.md: the week by muscle. The differences must add up to
// the week's own difference, a muscle trained only in the normal weeks included.
{
  const squat = (wk, n, sets) => { const w = session(wk, n, sets); w.sets.forEach(s => { s.name = 'Back Squat'; s.weight = 200; }); return w; };
  const R = load([session(1, 1, 12), session(2, 1, 9), squat(3, 1, 6), session(4, 1, 9)]);
  const rows = R.weekByMuscle(1), n = R.weekNormal(1), w = R.statsForWeek(1);
  const sum = f => rows.reduce((t, r) => t + f(r), 0);
  const legs = rows.find(r => r.id === 'legs');
  eq('a muscle missed that week is still a row', [legs.sets, legs.tonnage, legs.normalSets, legs.normalTonnage], [0, 0, 2, 4000]);
  eq('tonnage differences add up to the week’s', Math.round(sum(r => r.tonnage - r.normalTonnage)), w.tonnage - n.tonnage);
  eq('sets add up to the week’s', sum(r => r.sets), w.sets);
  eq('no normal yet: sets only, normals null', load([session(0, 1, 3)]).weekByMuscle(0).map(r => [r.sets, r.normalSets]), [[3, null]]);
}

{
  // One PR per lift per workout, counted when shown (owner decision).
  const e = session(1, 1, 4, { prs: 3 }); e.sets.forEach((s, i) => { s.pr = i < 3; });
  const w = load([e]).statsForWeek(1);
  eq('three sets over the old best of one lift are one PR', w.prs, 1);
}

console.log('test-mc-normal: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
