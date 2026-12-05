#!/usr/bin/env node
// History redesign H1 (history-redesign-roadmap.md): the split a finished
// workout trained. Drives the real mc-log-read.js -- splitOf() against a fake
// window for each of its three paths, and splitTitle()'s display cleanup.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const L = require('../mc-log-read.js');

// mc-program-progress.js is a browser IIFE: run the real source in a sandbox
// with its own window/localStorage (the test-mc-program-progress.js technique).
const store = {};
const sandbox = { window: {}, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
sandbox.window.localStorage = sandbox.localStorage;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'mc-program-progress.js'), 'utf8'), sandbox);
const PP = sandbox.window.MC_PROGRAM_PROGRESS;

let fails = 0;
function check(name, ok, got) {
  if (ok) { console.log('  ok   ' + name); return; }
  fails++; console.log('  FAIL ' + name + (got !== undefined ? '  got: ' + JSON.stringify(got) : ''));
}

// ---- splitTitle --------------------------------------------------------------
console.log('splitTitle');
check('saved split wins', L.splitTitle({ split: 'Chest', workoutName: 'The Modality Matrix' }) === 'Chest');
check('MC prefix', L.splitTitle({ workoutName: 'MC — Biceps & Triceps' }) === 'Biceps & Triceps');
check('PMC en-dash prefix', L.splitTitle({ workoutName: 'PMC – Back' }) === 'Back');
check('Split #N prefix', L.splitTitle({ workoutName: 'Split #3 – Back & Traps' }) === 'Back & Traps');
check('Split #N suffix', L.splitTitle({ workoutName: 'Push — Chest / Shoulders / Triceps · Split #4 TUT' }) === 'Push — Chest / Shoulders / Triceps');
const ks = L.splitTitle({ workoutName: 'Split 3 — Everything Under the Kitchen Sink' }, 'Everything Under the Kitchen Sink');
check('cleanup never leaves only the program', ks === 'Split 3 — Everything Under the Kitchen Sink', ks);
check('any short all-caps code prefix', L.splitTitle({ workoutName: 'ABCDE — Arnold Legacy' }) === 'Arnold Legacy');
check('plain name untouched', L.splitTitle({ workoutName: 'Iron Engine' }) === 'Iron Engine');
check('no name', L.splitTitle({}) === 'Workout');
check('not an object', L.splitTitle(null) === 'Workout');

// ---- splitOf -----------------------------------------------------------------
console.log('splitOf');
const schedule = {
  weeks: 2, perWeek: 7, rest: [6, 7],
  days: [{ id: 'a', title: 'Legs' }, { id: 'b', title: 'Chest' }, { id: 'c', title: 'Back' },
         { id: 'd', title: 'Shoulders' }, { id: 'e', title: 'Arms' }]
};
function doc(sessions) {
  return { querySelectorAll: sel => sel === '.day-card.open .day-session' ? sessions.map(t => ({ textContent: t })) : [] };
}
function win(opts) {
  return {
    document: doc(opts.sessions || []),
    MC_PM_DATA: { program: id => (id === 'x' ? { schedule } : null) },
    MC_PROGRAM_PROGRESS: PP,
    MC_PROGRAM_DAY: opts.day ? {
      current: () => opts.day,
      dayNumber: () => (opts.day.week - 1) * 7 + opts.day.position
    } : undefined
  };
}
let r = L.splitOf(win({ day: { prog: 'x', week: 1, position: 2 }, sessions: ['Ignored'] }));
check('schedule title from the open program day', r && r.split === 'Chest' && r.prog === 'x' && r.week === 1 && r.day === 2, r);
r = L.splitOf(win({ day: { prog: 'x', week: 2, position: 3 } }));
check('week 2 day 3 -> Back, day 10', r && r.split === 'Back' && r.day === 10, r);
r = L.splitOf(win({ day: { prog: 'nope', week: 1, position: 1 }, sessions: ['Push Day'] }));
check('no schedule record -> the open day card', r && r.split === 'Push Day' && !r.prog, r);
r = L.splitOf(win({ sessions: ['  Chest &\n Arms ', 'Chest & Arms', 'Legs'] }));
check('day cards: trimmed, de-duplicated, joined', r && r.split === 'Chest & Arms + Legs', r);
r = L.splitOf(win({}));
check('nothing open -> null, never a guess', r === null, r);
r = L.splitOf({ MC_PROGRAM_DAY: { current: () => { throw new Error('boom'); } } });
check('a throwing resolver and no document -> null', r === null, r);

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall passed');
