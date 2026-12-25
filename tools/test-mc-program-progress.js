#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mc-program-progress.js — regression coverage for mc-program-progress.js,
   the per-program day-progression state layer (program-day-view-roadmap.md D0).

   Loads the ACTUAL source in a mocked window/localStorage (it's a browser
   IIFE, not a CommonJS module) — same vm technique as test-mc-bridge.js and
   test-mc-sync-merge.js, so the assertions run against shipped code rather
   than a transcribed copy.

   What matters here is the day model: continuous day numbers across a block,
   rest positions as DATA (a renderer must never hardcode 5-on 2-off), the
   training-position ranking that maps a day number onto the right workout
   under ANY rest pattern, automatic advance onto rest days, and per-week
   reorder that leaves other weeks alone.

   Run: node tools/test-mc-program-progress.js
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.resolve(__dirname, '../mc-program-progress.js'), 'utf8');

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.error('::error::' + name); } }
function eq(name, a, b) {
  const good = JSON.stringify(a) === JSON.stringify(b);
  if (!good) console.error('   got ' + JSON.stringify(a) + '  want ' + JSON.stringify(b));
  ok(name, good);
}

function load(seed) {
  const store = Object.assign({}, seed);
  const sandbox = {
    window: {},
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox);
  return { P: sandbox.window.MC_PROGRAM_PROGRESS, store };
}

// The real Strength & Supersets definition: 6 weeks, 5 training days, the
// Weekly Layout Standard's 5-on 2-off rest pattern.
const SS = {
  weeks: 6, perWeek: 7,
  order: ['legs', 'chest', 'back_shoulders', 'arms_forearms', 'cardio_calves'],
  rest: [6, 7]
};

// ── 1. day model ────────────────────────────────────────────────────────────
{
  const { P } = load({});
  const rec = P.ensure('ss', SS);

  eq('1a block length is weeks x perWeek', P.totalDays(rec), 42);
  eq('1b day 1 is week 1', P.weekOf(rec, 1), 1);
  eq('1c day 7 is still week 1', P.weekOf(rec, 7), 1);
  eq('1d day 8 is week 2 (the reference UI\'s "Day 8")', P.weekOf(rec, 8), 2);
  eq('1e day 8 is position 1 of its week', P.positionOf(rec, 8), 1);
  eq('1f day 42 is the last day of week 6', P.weekOf(rec, 42), 6);

  ok('1g position 6 is rest', P.isRest(rec, 6));
  ok('1h position 7 is rest', P.isRest(rec, 7));
  ok('1i position 1 is not rest', !P.isRest(rec, 1));
  ok('1j day 13 (week 2 pos 6) is rest', P.isRest(rec, 13));

  eq('1k day 1 -> first workout', P.workoutFor(rec, 1), 'legs');
  eq('1l day 5 -> fifth workout', P.workoutFor(rec, 5), 'cardio_calves');
  eq('1m rest day -> no workout', P.workoutFor(rec, 6), null);
  eq('1n day 8 restarts the order in week 2', P.workoutFor(rec, 8), 'legs');
  eq('1o day 12 is week 2 pos 5', P.workoutFor(rec, 12), 'cardio_calves');
  eq('1p day 36 (week 6 pos 1)', P.workoutFor(rec, 36), 'legs');
}

// ── 2. rest pattern is DATA, not a hardcoded 5-on 2-off ────────────────────
// The reference screenshot's own week reads DAY/DAY/DAY/REST/DAY/DAY/REST —
// rest at positions 4 and 7, not 6 and 7. Under that pattern the training
// positions are 1,2,3,5,6 and must still index the order array 0..4 in
// sequence; this is the ranking rule, and it is the thing most likely to be
// re-broken by someone assuming rest always sits at the end of the week.
{
  const { P } = load({});
  P.ensure('alt', { weeks: 2, perWeek: 7, order: SS.order, rest: [4, 7] });
  const rec = P.get('alt');

  ok('2a position 4 is rest', P.isRest(rec, 4));
  ok('2b position 6 trains under this pattern', !P.isRest(rec, 6));
  eq('2c pos 1 -> order[0]', P.workoutFor(rec, 1), 'legs');
  eq('2d pos 3 -> order[2]', P.workoutFor(rec, 3), 'back_shoulders');
  eq('2e pos 5 -> order[3] (rest at 4 does not consume a slot)', P.workoutFor(rec, 5), 'arms_forearms');
  eq('2f pos 6 -> order[4]', P.workoutFor(rec, 6), 'cardio_calves');
  eq('2g week 2 pos 1 restarts the order', P.workoutFor(rec, 8), 'legs');
}

// ── 3. completion + automatic progression ───────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);

  eq('3a fresh program opens on day 1', P.currentDay('ss', SS), 1);

  P.complete('ss', 1, { logId: 'cat-strength|iso-1', workoutId: 'legs' }, SS);
  eq('3b completing day 1 advances the cursor to day 2', P.currentDay('ss', SS), 2);
  ok('3c day 1 reads complete', P.dayInfo('ss', 1, SS).complete);
  eq('3d the banked log id is retained for "View log"', P.dayInfo('ss', 1, SS).logId, 'cat-strength|iso-1');
  ok('3e day 2 is not complete', !P.dayInfo('ss', 2, SS).complete);

  // The spec is explicit: progression lands ON a rest day, it does not skip it.
  [2, 3, 4].forEach(d => P.complete('ss', d, {}, SS));
  P.complete('ss', 5, {}, SS);
  eq('3f finishing the week\'s last training day advances onto rest', P.currentDay('ss', SS), 6);
  ok('3g and that day really is a rest day', P.dayInfo('ss', 6, SS).rest);

  // A rest hero needs to name the next training day without moving the cursor.
  const rec = P.get('ss', SS);
  eq('3h next training day after rest day 6 is day 8', P.nextTrainingFrom(rec, 6), 8);
  eq('3i cursor is unchanged by peeking', P.currentDay('ss', SS), 6);

  eq('3j last day of the block has no next day', P.nextDayFrom(rec, 42), null);
}

// ── 4. cursor jumps + un-complete ───────────────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);
  P.complete('ss', 1, {}, SS);

  P.setCursor('ss', 12, SS);
  eq('4a tapping a day pill jumps the cursor', P.currentDay('ss', SS), 12);
  P.setCursor('ss', 99, SS);
  eq('4b a cursor past the block clamps to the last day', P.currentDay('ss', SS), 42);
  P.setCursor('ss', -3, SS);
  eq('4c a cursor before day 1 clamps to 1', P.currentDay('ss', SS), 1);

  P.uncomplete('ss', 1, true, SS);
  ok('4d un-completing clears the record', !P.dayInfo('ss', 1, SS).complete);
  eq('4e ...and rewinds the cursor when asked', P.currentDay('ss', SS), 1);
}

// ── 5. per-week reorder ─────────────────────────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);

  P.reorderWeek('ss', 2, ['chest', 'legs', 'back_shoulders', 'arms_forearms', 'cardio_calves'], SS);
  eq('5a week 2 day 1 uses the reordered list', P.workoutFor(P.get('ss', SS), 8), 'chest');
  eq('5b week 2 day 2 follows it', P.workoutFor(P.get('ss', SS), 9), 'legs');
  eq('5c week 1 is untouched', P.workoutFor(P.get('ss', SS), 1), 'legs');
  eq('5d week 3 is untouched', P.workoutFor(P.get('ss', SS), 15), 'legs');

  // Storing an override identical to the program order would silently go stale
  // the day the program's own order changes, so it is dropped instead.
  P.reorderWeek('ss', 3, SS.order.slice(), SS);
  eq('5e a no-op reorder stores no override', P.get('ss', SS).weekOrder['3'], undefined);

  P.reorderWeek('ss', 2, null, SS);
  eq('5f clearing an override restores the program order', P.workoutFor(P.get('ss', SS), 8), 'legs');
}
{
  // A finished day keeps its workout; the open days move around it.
  const { P } = load({});
  P.ensure('ss', SS);
  const wk = () => P.orderForWeek(P.get('ss', SS), 1).join();
  const done = (d) => P.dayInfo('ss', d, SS).workoutId;
  P.complete('ss', 1, {}, SS);
  P.complete('ss', 3, {}, SS);
  const was1 = done(1), was3 = done(3), flat = SS.order;
  eq('5g the finished slots are named', P.finishedSlots(P.get('ss', SS), 1).join(), '0,2');
  P.reorderWeek('ss', 1, [flat[1], flat[0], flat[2], flat[3], flat[4]], SS);
  eq('5h moving a finished day changes nothing', wk(), flat.join());
  P.reorderWeek('ss', 1, [flat[4], flat[3], flat[2], flat[1], flat[0]], SS);
  eq('5i open days take the asked order around the finished ones', wk(), [flat[0], flat[4], flat[2], flat[3], flat[1]].join());
  ok('5j both finished days keep their workout', done(1) === was1 && done(3) === was3);
  P.complete('ss', 2, {}, SS);
  P.reorderWeek('ss', 1, null, SS);
  eq('5k a reset keeps a day finished under the new order', wk(), [flat[0], flat[4], flat[2], flat[1], flat[3]].join());
}

// ── 6. rest-pattern edits (Workout schedule) ────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);

  // The number of rest days is the program's; the athlete picks which
  // (value-stream-roadmap.md). A third rest day used to drop the week's last
  // workout, and one fewer left a day with none.
  P.setRest('ss', [5, 6, 7], SS);
  eq('6a a third rest day is refused', P.restForWeek(P.get('ss', SS), 1), [6, 7]);
  P.setRest('ss', [7], SS);
  eq('6b one rest day fewer is refused', P.restForWeek(P.get('ss', SS), 1), [6, 7]);

  P.setRest('ss', [3, 7], SS);
  const rec = P.get('ss', SS), wk = w => [1, 2, 3, 4, 5, 6, 7].map(p => P.workoutFor(rec, (w - 1) * 7 + p));
  eq('6c day 3 rests and every workout is still there, in order', wk(1),
    ['legs', 'chest', null, 'back_shoulders', 'arms_forearms', 'cardio_calves', null]);
  eq('6d the weeks after follow', wk(4), wk(1));
  P.setRest('ss', [7, 7, 9, 0, 6], SS);
  eq('6e positions are deduped, sorted and range-checked', P.restForWeek(P.get('ss', SS), 1), [6, 7]);
  eq('6f back to the program\'s own days stores nothing', P.get('ss', SS).weekRest, {});

  // Finished days keep what they were.
  [1, 2, 3].forEach(d => P.complete('ss', d, {}, SS));
  P.setRest('ss', [2, 7], SS, 1);
  eq('6g a move that relabels a finished day is refused', P.restForWeek(P.get('ss', SS), 1), [6, 7]);
  P.setRest('ss', [4, 7], SS, 1);
  eq('6h one after the finished days is fine', P.restForWeek(P.get('ss', SS), 1), [4, 7]);
  P.setRest('ss', [1, 7], SS, 2);
  eq('6i an earlier week keeps its days', P.restForWeek(P.get('ss', SS), 1), [4, 7]);

  // A record the old free switches left with three rest days.
  const old = load({ mc_program_progress_v1: JSON.stringify({ ss: { startedAt: '2026-12-01', weeks: 6, perWeek: 7, rest: [5, 6, 7], completed: {} } }) }).P;
  eq('6j an old extra rest day no longer hides the last workout', old.workoutFor(old.get('ss', SS), 5), 'cardio_calves');

  // Rest days that differ by week: only the week in hand moves.
  const HV = { weeks: 2, perWeek: 7, rest: [3, 6], phases: [{ weeks: 1, order: ['a1', 'a2', 'a3', 'a4', 'a5'], rest: [3, 6] }, { weeks: 1, order: ['b1', 'b2', 'b3', 'b4', 'b5'], rest: [6, 7] }] };
  const h = load({}).P; h.ensure('hv', HV); h.setRest('hv', [2, 6], HV, 1);
  const hr = h.get('hv', HV);
  eq('6k a phased block takes the move, that week only', [h.restForWeek(hr, 1), h.restForWeek(hr, 2), h.workoutFor(hr, 3)], [[2, 6], [6, 7], 'a2']);
  eq('6l dayFor finds a workout by its own week\'s rest days', h.dayFor(hr, 2, 'b3'), 10);
}

// ── 6b. a rest day lasts one calendar day ───────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);
  const fri = new Date(2026, 11, 18, 20).getTime(), on = d => P.currentDayFrom(P.get('ss', SS), new Date(2026, 11, d, 9).getTime());
  [1, 2, 3, 4, 5].forEach(d => P.complete('ss', d, { ts: fri }, SS));
  eq('6m Fri, Sat: day 6; Sun: day 7; Mon and later: day 8', [18, 19, 20, 21, 28].map(on), [6, 6, 7, 8, 8]);
  const all = load({}).P; all.ensure('ss', SS);
  all.complete('ss', 40, { ts: fri }, SS);
  eq('6n the last rest days of the block are not passed off its end', all.currentDayFrom(all.get('ss', SS), fri + 90 * 864e5), 42);
  P.setCursor('ss', 13, SS);
  const now = new Date(), later = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 9).getTime();
  eq('6o a rest day the athlete picked is today', [0, 1, 2].map(n => P.currentDayFrom(P.get('ss', SS), later(n))), [13, 14, 15]);
}

// ── 7. restart ──────────────────────────────────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);
  [1, 2, 3].forEach(d => P.complete('ss', d, {}, SS));
  P.setCursor('ss', 20, SS);

  P.restart('ss', SS);
  eq('7a restart returns to day 1', P.currentDay('ss', SS), 1);
  eq('7b restart clears completion', Object.keys(P.get('ss', SS).completed).length, 0);
  ok('7c restart re-stamps startedAt', !!P.get('ss', SS).startedAt);
}

// ── 8. one program's progress never touches another's ───────────────────────
// This is exactly why the store is a dict keyed by program id merged with
// mc-sync.js's per-key 'dictBase' strategy rather than a scalar.
{
  const { P, store } = load({});
  P.ensure('ss', SS);
  P.ensure('mm', { weeks: 15, perWeek: 7, order: ['d1', 'd2', 'd3', 'd4'], rest: [5, 6, 7] });
  P.complete('ss', 1, {}, SS);

  eq('8a the other program is unaffected', P.currentDay('mm'), 1);
  eq('8b both programs coexist in one store', Object.keys(JSON.parse(store['mc_program_progress_v1'])).sort(), ['mm', 'ss']);
  eq('8c each keeps its own block length', P.totalDays(P.get('mm')), 105);
}

// ── 9. rest-hero stats ──────────────────────────────────────────────────────
{
  const { P } = load({});
  P.ensure('ss', SS);
  eq('9a nothing completed -> no days-since', P.stats('ss', 1, SS).daysSinceLast, null);

  P.complete('ss', 1, {}, SS);
  P.complete('ss', 2, {}, SS);
  const s = P.stats('ss', 6, SS);
  eq('9b days since a just-now completion is 0', s.daysSinceLast, 0);
  eq('9c this week\'s completed count', s.completedThisWeek, 2);
  eq('9d training days per week derives from the rest pattern', s.trainingDaysPerWeek, 5);
  eq('9e block training total', s.totalTrainingDays, 30);

  // Completions in a different week must not inflate this week's count.
  P.complete('ss', 8, {}, SS);
  eq('9f week 1 count excludes week 2', P.stats('ss', 1, SS).completedThisWeek, 2);
  eq('9g week 2 count excludes week 1', P.stats('ss', 8, SS).completedThisWeek, 1);
  eq('9h total spans weeks', P.stats('ss', 1, SS).completedTotal, 3);
}

// ── 10. persistence + malformed-store tolerance ─────────────────────────────
{
  const seed = {};
  const a = load(seed);
  a.P.ensure('ss', SS);
  a.P.complete('ss', 1, { logId: 'x' }, SS);

  // Reload from the same backing store, as a page reload would.
  const b = load(a.store);
  eq('10a completion survives a reload', b.P.dayInfo('ss', 1, SS).complete, true);
  eq('10b cursor survives a reload', b.P.currentDay('ss', SS), 2);

  const c = load({ 'mc_program_progress_v1': '{{{ not json' });
  eq('10c a corrupt store degrades to a fresh record', c.P.currentDay('ss', SS), 1);

  // A record written before the program gained a week must pick the new
  // length up from the caller's definition rather than need a migration.
  const d = load({ 'mc_program_progress_v1': JSON.stringify({ ss: { completed: { '1': { ts: 1 } } } }) });
  eq('10d an older record inherits the current definition', d.P.totalDays(d.P.get('ss', SS)), 42);
  ok('10e ...while keeping its completion history', d.P.dayInfo('ss', 1, SS).complete);
}

// ── 11. authored phases (roadmap F5) ────────────────────────────────────────
// The Modality Matrix is ONE 15-week program made of three 5-week phases that
// each run a completely different day set. A flat `order` cannot say that, so
// `def.phases` carries the authored content -- and must stay separate from
// weekOrder, which is the athlete's own reorder.
{
  const MM = {
    weeks: 15, perWeek: 7, rest: [5],
    order: ['p1a', 'p1b', 'p1c', 'p1d', 'p1cond1', 'p1cond2'],
    phases: [
      { weeks: 5, order: ['p1a', 'p1b', 'p1c', 'p1d', 'p1cond1', 'p1cond2'] },
      { weeks: 5, order: ['p2a', 'p2b', 'p2c', 'p2d', 'p2cond1', 'p2cond2'] },
      { weeks: 5, order: ['p3a', 'p3b', 'p3c', 'p3d', 'p3cond1', 'p3cond2'] }
    ]
  };
  const { P } = load({});
  const rec = P.ensure('mm', MM);

  eq('11a a 15-week block is 105 days', P.totalDays(rec), 105);
  eq('11b week 5 is the last week of phase 1', P.phaseForWeek(rec, 5).order[0], 'p1a');
  eq('11c week 6 is the FIRST week of phase 2', P.phaseForWeek(rec, 6).order[0], 'p2a');
  eq('11d week 11 is the first week of phase 3', P.phaseForWeek(rec, 11).order[0], 'p3a');
  eq('11e week 15 is still phase 3', P.phaseForWeek(rec, 15).order[0], 'p3a');
  eq('11f a week past the block has no phase', P.phaseForWeek(rec, 16), null);

  eq('11g week 1 runs the phase-1 day set', P.orderForWeek(rec, 1)[1], 'p1b');
  eq('11h week 6 runs the phase-2 day set', P.orderForWeek(rec, 6)[1], 'p2b');
  eq('11i week 11 runs the phase-3 day set', P.orderForWeek(rec, 11)[1], 'p3b');

  // Day 36 = week 6 position 1 (5 weeks x 7 = 35 days behind it), which is
  // phase 2's first workout -- the arithmetic the whole contract turns on.
  eq('11j day 36 is week 6', P.weekOf(rec, 36), 6);
  eq('11k day 36 is position 1', P.positionOf(rec, 36), 1);
  eq('11l day 36 prescribes phase 2, not phase 1', P.workoutFor(rec, 36), 'p2a');
  eq('11m day 1 still prescribes phase 1', P.workoutFor(rec, 1), 'p1a');
  eq('11n day 71 (week 11) prescribes phase 3', P.workoutFor(rec, 71), 'p3a');

  // Position 5 is the block's rest slot in EVERY phase.
  ok('11o position 5 is rest in phase 1', P.isRest(rec, 5));
  ok('11p position 5 is rest in phase 2', P.isRest(rec, 40));

  // An athlete reordering one week must beat the authored phase for THAT week
  // only -- and must not leak into the phase's other weeks.
  const r2 = P.reorderWeek('mm', 6, ['p2c', 'p2a', 'p2b', 'p2d', 'p2cond1', 'p2cond2'], MM);
  eq('11q a reorder wins over the authored phase', P.orderForWeek(r2, 6)[0], 'p2c');
  eq('11r ...for that week only', P.orderForWeek(r2, 7)[0], 'p2a');
  eq('11s ...and never touches another phase', P.orderForWeek(r2, 1)[0], 'p1a');

  // Phase content is AUTHORED: re-derived from def on every read, never
  // persisted. A record stored without it still resolves phases correctly.
  const bare = load({ 'mc_program_progress_v1': JSON.stringify({ mm: { completed: { '36': { ts: 1 } } } }) });
  eq('11t phases come from the definition, not the store',
     bare.P.workoutFor(bare.P.get('mm', MM), 36), 'p2a');
  ok('11u ...while the stored completion survives', bare.P.dayInfo('mm', 36, MM).complete);

  // A program with no phases is unchanged -- the flat order still governs.
  const flat = load({});
  const frec = flat.P.ensure('ss', SS);
  eq('11v a program with no phases uses its flat order', flat.P.orderForWeek(frec, 3)[0], 'legs');
  eq('11w ...and has no phase for any week', flat.P.phaseForWeek(frec, 3), null);
}

// ── 12. deload weeks (roadmap Phase 4 step 3, audit PG-2) ───────────────────
{
  const { P } = load({});
  const withDeload = Object.assign({}, SS, { deloadWeeks: [6] });
  const rec = P.get('ss', withDeload);

  eq('12a the declared deload week is carried onto the record', rec.deloadWeeks.join(), '6');
  ok('12b and reads back as a deload', P.isDeloadWeek(rec, 6));
  ok('12c an ordinary week does not', !P.isDeloadWeek(rec, 5));
  ok('12d nor does week 1', !P.isDeloadWeek(rec, 1));

  // A program that declares none must never have one INVENTED for it — the
  // F1b lesson: normalizing an absent schedule once rendered a 7-day 2-rest
  // week as a real prescription.
  const plain = P.get('ss', SS);
  eq('12e a program with no declared deload has none', plain.deloadWeeks.length, 0);
  ok('12f ...and no week reads as one', !P.isDeloadWeek(plain, 6));

  // Out-of-range entries are dropped rather than answered for.
  const silly = P.get('ss', Object.assign({}, SS, { deloadWeeks: [0, 6, 99] }));
  eq('12g out-of-range deload weeks are dropped', silly.deloadWeeks.join(), '6');

  // AUTHORED, like phases: a stored record must not be able to contradict the
  // program's own prescription, so the list is re-derived on every read.
  const stored = load({ 'mc_program_progress_v1': JSON.stringify({ ss: { deloadWeeks: [2], completed: {} } }) });
  const back = stored.P.get('ss', withDeload);
  eq('12h a stored list never overrides the definition', back.deloadWeeks.join(), '6');
  ok('12i ...so the athlete cannot move the program\'s deload', !stored.P.isDeloadWeek(back, 2));

  // Multi-phase blocks answer the same way — the list is weeks of the BLOCK.
  const mm = P.get('mm', {
    weeks: 15, perWeek: 7, rest: [5], deloadWeeks: [15],
    order: ['p1a'], phases: [{ weeks: 15, order: ['p1a'] }]
  });
  ok('12j the last week of a 15-week block is its deload', P.isDeloadWeek(mm, 15));
  ok('12k ...and week 10, the end of a phase, is not', !P.isDeloadWeek(mm, 10));
}

// ── 13. open (conditioning) days bank from a finished routine ───────────────
// Council audit fix 1. The Modality Matrix rests at position 5 and prescribes
// "Conditioning Corner" at 6 and 7 -- training positions no lift page can
// finish. Shaped like the real generated record: defFromSchedule() derives
// openDays from the days with ex: 0.
{
  const MM_SC = {
    weeks: 15, perWeek: 7, rest: [5], deloadWeeks: [15],
    days: [
      { id: 'p1-1', ex: 10 }, { id: 'p1-2', ex: 10 }, { id: 'p1-3', ex: 10 }, { id: 'p1-4', ex: 10 },
      { id: 'p1-6', ex: 0 }, { id: 'p1-7', ex: 0 }
    ],
    phases: [{ weeks: 15, days: ['p1-1', 'p1-2', 'p1-3', 'p1-4', 'p1-6', 'p1-7'] }]
  };
  const T0 = Date.parse('2026-11-01T10:00:00Z');
  const H = 3600000;
  const cond = (n, h) => ({ id: 'the-500|' + n, type: 'conditioning', date: new Date(T0 + h * H).toISOString() });

  const { P } = load({});
  const def = P.defFromSchedule(MM_SC);
  eq('13a openDays are the days that prescribe no exercises', def.openDays, ['p1-6', 'p1-7']);
  eq('13b ss-shaped schedules (every day has exercises) have none',
     P.defFromSchedule({ weeks: 6, perWeek: 7, rest: [6, 7], days: [{ id: 'legs', ex: 8 }, { id: 'cardio', ex: 3 }] }).openDays, []);

  // Never started: nothing is owed, so nothing banks.
  eq('13c an unstarted program banks nothing', P.reconcileOpen('mm', def, [cond(1, 1)]), 0);

  // Day 1 starts the program at T0; finish days 1-4 at T0+1..4h.
  const rec0 = P.ensure('mm', def);
  const started = Date.parse(rec0.startedAt);
  [1, 2, 3, 4].forEach((d, i) => P.complete('mm', d, { ts: started + (i + 1) * H }, def));
  eq('13d meta.ts is the completion time when given',
     P.get('mm', def).completed['4'].ts, started + 4 * H);

  // A routine finished BEFORE day 4 does not count toward day 6.
  const early = { id: 'hell-week|early', type: 'conditioning', date: new Date(started + 2.5 * H).toISOString() };
  eq('13e a session before the furthest completion is not claimed', P.reconcileOpen('mm', def, [early]), 0);

  // A non-conditioning entry never banks an open day.
  const lift = { id: 'mm-p1|x', date: new Date(started + 5 * H).toISOString() };
  eq('13f a lift entry never banks a conditioning day', P.reconcileOpen('mm', def, [lift]), 0);

  // Two routines after day 4 bank days 6 and 7, in order, one each.
  const a = { id: 'the-500|a', type: 'conditioning', date: new Date(started + 30 * H).toISOString() };
  const b = { id: 'popeye|b', type: 'conditioning', date: new Date(started + 54 * H).toISOString() };
  eq('13g two sessions bank the two conditioning days', P.reconcileOpen('mm', def, [b, early, a, lift]), 2);
  const r = P.get('mm', def);
  eq('13h day 6 is banked with the earlier session', r.completed['6'].logId, 'the-500|a');
  eq('13i day 7 with the later one', r.completed['7'].logId, 'popeye|b');
  eq('13j ...anchored at the session time, not the reconcile time', r.completed['7'].ts, started + 54 * H);
  ok('13k the rest day stays unbanked', !r.completed['5']);
  eq('13l the cursor moves on to week 2 day 1', P.currentDayFrom(r), 8);

  // Idempotent: running again finds nothing owed and reuses nothing.
  eq('13m a second reconcile banks nothing', P.reconcileOpen('mm', def, [a, b]), 0);

  // Next week: one session banks only day 13 (position 6) once days 8-11 are done.
  [8, 9, 10, 11].forEach((d, i) => P.complete('mm', d, { ts: started + (100 + i) * H }, def));
  const c = { id: 'the-500|c', type: 'conditioning', date: new Date(started + 120 * H).toISOString() };
  eq('13n one session banks one day', P.reconcileOpen('mm', def, [a, b, c]), 1);
  ok('13o ...the first owed conditioning day', !!P.get('mm', def).completed['13'] && !P.get('mm', def).completed['14']);

  // When a lift day is owed, a conditioning session does not jump over it.
  const { P: P2 } = load({});
  const d2 = P2.defFromSchedule(MM_SC);
  P2.ensure('mm', d2);
  P2.complete('mm', 1, {}, d2);
  eq('13p a lift day owed blocks the bank', P2.reconcileOpen('mm', d2, [cond('z', 9999)]), 0);

  // Bad shapes are ignored, not thrown on.
  eq('13q junk entries are ignored', P2.reconcileOpen('mm', d2, [null, 7, 'x', { type: 'conditioning' }, { id: 'q', type: 'conditioning', date: 'never' }]), 0);
  eq('13r a non-array log is ignored', P2.reconcileOpen('mm', d2, { not: 'an array' }), 0);
  eq('13s no openDays means a no-op', P2.reconcileOpen('mm', { weeks: 1, perWeek: 7 }, [cond('y', 1)]), 0);
}

// ── 14. weekWindows: habit weeks follow the workouts ────────────────────────
{
  const { P } = load({});
  const at = (m, d, h) => new Date(2026, m, d, h || 10).getTime();
  const iso = (m, d) => new Date(2026, m, d, 9).toISOString();
  const rec = { weeks: 3, perWeek: 7, startedAt: iso(11, 4), completed: {
    1: { ts: at(11, 4), week: 1 }, 2: { ts: at(11, 5), week: 1 }, 5: { ts: at(11, 9), week: 1 },
    8: { ts: at(11, 13), week: 2 },   // week 2 began 2 days late
    10: { ts: at(11, 16) }             // no week field: derived (week 2)
  } };
  const W = P.weekWindows(rec, at(11, 17, 20));
  eq('14a week 1 runs start -> day before week 2 began', W[0], { from: '2026-12-04', to: '2026-12-12', days: 9 });
  eq('14b the latest started week runs to today', W[1], { from: '2026-12-13', to: '2026-12-17', days: 5 });
  eq('14c a week not reached has no window', W[2], null);

  // Week 3 not banked yet: opens 7 days after week 2 began (Dec 20), not before.
  eq('14d next week waits for 7 days after the last start', P.weekWindows(rec, at(11, 19))[2], null);
  const W2 = P.weekWindows(rec, at(11, 21));
  eq('14e next week opens on day 8', W2[2], { from: '2026-12-20', to: '2026-12-21', days: 2 });
  eq('14f ... and closes the week before it', W2[1].to, '2026-12-19');

  // Final week: 7 days, or to its last completion when later; never past today.
  const fin = { weeks: 1, perWeek: 7, startedAt: iso(11, 4), completed: { 1: { ts: at(11, 4) }, 6: { ts: at(11, 14) } } };
  eq('14g final week stretches to its last completion', P.weekWindows(fin, at(11, 30))[0], { from: '2026-12-04', to: '2026-12-14', days: 11 });
  eq('14h ... and never past today', P.weekWindows(fin, at(11, 6))[0].days, 3);
  eq('14i nothing banked, no start: no windows', P.weekWindows({ weeks: 2, perWeek: 7 }, at(11, 6)), [null, null]);
  eq('14j a junk record is safe', P.weekWindows(null, at(11, 6)), []);
  eq('14k currentWeekWindow is the open week', P.currentWeekWindow(rec, at(11, 17, 20)), { from: '2026-12-13', to: '2026-12-17', days: 5 });
  eq('14l ... a week waiting on its successor stays open (Dec 19)', P.currentWeekWindow(rec, at(11, 19)).from, '2026-12-13');
  eq('14m ... null with nothing started', P.currentWeekWindow({ weeks: 2, perWeek: 7 }, at(11, 6)), null);
}

// value-stream-roadmap.md: a missed day done late keeps your place.
{
  const { P } = load({});
  P.ensure('ss', SS);
  [1, 3, 4].forEach(d => P.complete('ss', d, {}, SS));
  P.complete('ss', 2, {}, SS);
  eq('15a finishing missed day 2 after 3 and 4 goes to day 5', P.currentDay('ss', SS), 5);
  [5, 8, 10].forEach(d => P.complete('ss', d, {}, SS));
  P.complete('ss', 9, {}, SS);
  eq('15b ... and day 9 after 10 goes to 11', P.currentDay('ss', SS), 11);
  const b = load({}).P; b.ensure('ss', SS);
  [1, 2, 3, 4, 8].forEach(d => b.complete('ss', d, {}, SS));
  b.complete('ss', 5, {}, SS);
  eq('15c rest days already trained past are not returned to', b.currentDay('ss', SS), 9);
  const c = load({}).P; c.ensure('ss', SS);
  [1, 2, 3, 4, 5].forEach(d => c.complete('ss', d, {}, SS));
  eq('15d a rest day ahead is still a stop', c.currentDay('ss', SS), 6);
  const d2 = load({}).P; d2.ensure('ss', SS);
  d2.complete('ss', 42, {}, SS);
  eq('15e the last day of the block stays put', d2.currentDay('ss', SS), 42);
}

console.log((fail ? '✗' : '✓') + ' mc-program-progress: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
