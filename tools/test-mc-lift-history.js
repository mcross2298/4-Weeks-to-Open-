#!/usr/bin/env node
// History redesign H4 (history-redesign-roadmap.md): each lift on a History
// card compared with the same program day last time, and the three named PRs.
// Drives the real mc-lift-history.js.
'use strict';
const H = require('../mc-lift-history.js');

let fails = 0;
function check(name, ok, got) {
  if (ok) { console.log('  ok   ' + name); return; }
  fails++; console.log('  FAIL ' + name + (got !== undefined ? '  got: ' + JSON.stringify(got) : ''));
}
const L = { workoutKey: e => e.id };
function w(id, day, split, lifts, prog) {
  const sets = [];
  lifts.forEach(([name, pairs]) => pairs.forEach(([weight, reps], i) => sets.push({ name, setNum: i + 1, weight, reps })));
  return { id, pageId: 'p', prog: prog || 'mm', split, date: new Date(2026, 10, day, 18).toISOString(), sets };
}

const log = [
  w('a', 2, 'Chest', [['Press', [[60, 8], [60, 8], [55, 8]]], ['Fly', [[30, 12]]]]),
  w('b', 4, 'Legs',  [['Squat', [[70, 10]]], ['Press', [[50, 10]]]]),
  w('c', 9, 'Chest', [['Press', [[65, 8], [60, 8]]], ['Fly', [[30, 14]]], ['Curl', [[30, 12]]]]),
  w('d', 11, 'Legs', [['Squat', [[70, 10], [70, 10], [70, 10]]]]),
  w('e', 16, 'Chest', [['Press', [[65, 8], [65, 8]]], ['Fly', [[25, 12]]], ['Curl', [[30, 12]]]]),
  w('f', 18, 'Arms', [['Curl', [[30, 12]]]], 'other')
];
const out = H.annotate(log.slice().reverse(), L);   // order of input must not matter

console.log('first appearance');
check('no ref, no direction, no PR', out.a.ref === null && out.a.lifts.press.dir === null && out.a.lifts.press.prs.length === 0, out.a.lifts.press);

console.log('same program day');
check('c compares with a (Chest -> Chest), not b', out.c.ref && out.c.ref.id === 'a' && out.c.refKind === 'day');
check('heavier top set is up, +5', out.c.lifts.press.dir === 'up' && out.c.lifts.press.dw === 5 && out.c.lifts.press.vsDay);
check('weight PR beats every earlier weight', out.c.lifts.press.prs.indexOf('weight') >= 0, out.c.lifts.press.prs);
check('same weight, more reps is up, +2 reps', out.c.lifts.fly.dir === 'up' && out.c.lifts.fly.dr === 2);
check('rep PR: more reps at a weight than ever at it or heavier', out.c.lifts.fly.prs.indexOf('reps') >= 0, out.c.lifts.fly.prs);
check('lighter top set is down', out.e.lifts.fly.dir === 'down' && out.e.lifts.fly.dw === -5);
check('a lighter set is not a rep PR', out.e.lifts.fly.prs.length === 0, out.e.lifts.fly.prs);

console.log('fallback to the last time the lift was done');
check('Curl in c had no earlier workout: no ref', out.c.lifts.curl.dir === null);
check('Curl in f (other program) compares with e, not by day', out.f.ref === null && out.f.lifts.curl.vs.id === 'e' && !out.f.lifts.curl.vsDay);
check('equal top set is same', out.f.lifts.curl.dir === 'same');
check('equal set, equal volume: no PR', out.f.lifts.curl.prs.length === 0);

console.log('volume');
check('same top weight, more sets: volume PR, not a weight PR', out.d.lifts.squat.prs.join() === 'volume', out.d.lifts.squat.prs);
check('volume delta carried', out.d.lifts.squat.dv === 1400, out.d.lifts.squat.dv);
check('press in e: +40 lb on c, but under a\'s 1,400: no volume PR', out.e.lifts.press.dir === 'same' && out.e.lifts.press.dv === 40 && out.e.lifts.press.prs.length === 0, out.e.lifts.press.prs);
check('workoutVolume sums weight x reps', H.workoutVolume(log[0]) === 60*8*2 + 55*8 + 30*12);

console.log('shapes');
check('no split -> no day key', H.dayKeyOf({ pageId: 'x' }) === '');
check('bad entries are skipped', Object.keys(H.annotate([null, 5, { id: 'z', sets: 'no' }], L)).join() === 'z');
check('bodyweight sets compare by reps', (() => {
  const o = H.annotate([w('p', 1, 'X', [['Push-up', [[0, 20]]]]), w('q', 8, 'X', [['Push-up', [[0, 25]]]])], L);
  return o.q.lifts['push-up'].dir === 'up' && o.q.lifts['push-up'].prs.join() === 'reps';
})());

console.log('liftReport (H5, the lift page)');
const Le = Object.assign({}, L, { e1rm: (w, r) => (r <= 1 ? w : Math.round(w * (1 + Math.min(r, 12) / 30))) });
const rp = H.liftReport(log, 'press', Le);
check('found by name, any case; display name from the sets', rp && rp.name === 'Press', rp && rp.name);
check('sessions newest first', rp.sessions.map(x => x.entry.id).join() === 'e,c,b,a', rp.sessions.map(x => x.entry.id));
check('heaviest: 65 x 8', rp.heaviest.w === 65 && rp.heaviest.r === 8);
check('most reps: 10 (at 50, in b)', rp.mostReps.r === 10 && rp.mostReps.w === 50 && rp.mostReps.entry.id === 'b');
check('best volume: a, 1,400', rp.bestVol.vol === 1400 && rp.bestVol.entry.id === 'a');
check('rep max: 8 reps -> 65, 10 reps -> 50, 12 -> none', rp.repMax[8] === 65 && rp.repMax[10] === 50 && rp.repMax[12] === null && rp.repMax[1] === 65, rp.repMax);
check('estimate per session, best set', rp.sessions[0].e1rm === Math.round(65 * (1 + 8 / 30)));
check('PR timeline newest first: weight PR in c, rep PR in b (50 x 10 beat 8 reps at 55-60)', rp.prs.map(p => p.type + p.entry.id).join() === 'weightc,repsb' && rp.prs[1].w === 50 && rp.prs[1].r === 10, rp.prs.map(p => p.type + p.entry.id));
const rf = H.liftReport(log, 'Fly', Le);
check('rep PR names the set that set it (30 x 14)', rf.prs.some(p => p.type === 'reps' && p.w === 30 && p.r === 14), rf.prs);
check('a lift never logged -> null', H.liftReport(log, 'Deadlift', Le) === null);
check('a tied record is dated to the first time', (() => { const t = H.liftReport([w('t1', 1, 'X', [['Row', [[50, 8]]]]), w('t2', 8, 'X', [['Row', [[50, 8]]]])], 'Row', Le); return t.heaviest.entry.id === 't1' && t.bestVol.entry.id === 't1' && t.mostReps.entry.id === 't1'; })());
check('no name -> null', H.liftReport(log, '', Le) === null);
check('15-rep sets give no estimate', H.liftReport([w('z', 1, 'X', [['Raise', [[20, 15]]]])], 'Raise', Le).sessions[0].e1rm === 0);

console.log('programWeek (H6, planned vs done)');
const days = [
  { day: 8, position: 1, rest: false, workoutId: 'c' }, { day: 9, position: 2, rest: false, workoutId: 'a' },
  { day: 10, position: 3, rest: false, workoutId: 'l' }, { day: 11, position: 4, rest: false, workoutId: 'z2' },
  { day: 12, position: 5, rest: true, workoutId: null }];
const defs = [{ id: 'c', title: 'Chest', sets: 12 }, { id: 'a', title: 'Arms', sets: 10 }, { id: 'l', title: 'Legs', sets: 15 }, { id: 'z2', title: 'Zone 2', sets: 0 }];
function pw(id, day, lifts, prog, week) { const e = w(id, day, 'X', lifts, prog || 'mm'); e.week = week || 2; e.day = day; return e; }
const ents = [
  pw('w1', 8, [['Press', [[60, 8], [60, 8]]], ['Curl', [[30, 12]]]]),
  pw('w2', 10, [['Squat', [[70, 10], [70, 10], [70, 10]]]]),
  pw('other-prog', 9, [['Curl', [[30, 12]]]], 'ss'),
  pw('other-week', 9, [['Curl', [[30, 12]]]], 'mm', 1),
  w('no-week', 9, 'Arms', [['Curl', [[30, 12]]]])];
const cls = n => ({ Press: 'Chest', Curl: 'Biceps', Squat: 'Legs' })[n] || 'Other';
const P = H.programWeek({ entries: ents, prog: 'MM', week: 2, days, dayDefs: defs, classify: cls, L });
check('lift days: 3 with planned sets (Zone 2 and rest excluded)', P.liftDays === 3, P.liftDays);
check('lift days done: 2', P.liftDaysDone === 2, P.liftDaysDone);
check('planned sets 37, done 6', P.plannedSets === 37 && P.doneSets === 6, [P.plannedSets, P.doneSets]);
check('only this program and week count', P.days[1].logged === false && P.days[1].done === 0);
check('day rows carry title, planned, done', P.days[0].title === 'Chest' && P.days[0].planned === 12 && P.days[0].done === 3 && P.days[4].title === 'Rest');
check('muscles: done sets, most first', JSON.stringify(P.muscles) === JSON.stringify([{ label: 'Legs', sets: 3 }, { label: 'Chest', sets: 2 }, { label: 'Biceps', sets: 1 }]), P.muscles);
check('nothing given -> an empty week, no throw', H.programWeek().days.length === 0);

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall passed');
