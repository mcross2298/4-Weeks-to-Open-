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

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall passed');
