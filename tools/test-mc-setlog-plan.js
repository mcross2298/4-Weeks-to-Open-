#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mc-setlog-plan.js — regression coverage for mc-setlog.js's prescription
   parser: how many logging rows a `sets:` string renders, and what rep target
   each row carries (workout-ui-state-audit W0/W1).

   Runs against the ACTUAL source via mc-setlog.js's Node export hook — the
   same convention as test-mc-sync-merge.js — so these assertions exercise
   shipped code, not a transcribed copy.

   THE CONTRACT UNDER TEST
   -----------------------
   Row count and rep target come from ONE resolution of the prescription, so
   `setCount(s)` rows always carry `repFor(s, 0..n-1)` targets drawn from that
   same string. They used to be two independent parsers over the same input
   and they disagreed: "25/20/20/15/12" built EIGHT rows, every one of them
   asking for 25 reps, for a five-step descending pyramid.

   '/' is overloaded four ways in the authored data, and the ORDER of the
   parser's branches is what keeps the two that were always correct correct.
   Every one of those four meanings is pinned below, with the two that were
   broken marked, so a future rewrite cannot quietly restore either bug:

     N x multiplier   "4x10 / 12 per side"       4 rows   (was already right)
     cluster clause   "4x6, + Cluster 6/6/6"     4 working rows (+3 appended cluster rows)
     leg separator    "12, 12, 10 / 10, 10, 8"   3 rows   (was 5 — FIXED)
     set separator    "25/20/20/15/12"           5 rows   (was 8 — FIXED)

   Two more families are pinned for the same reason: the per-ROUND form
   ("12/12, 10/10, 8/8" — 4 slash segments but 3 rounds) is why the leg rule
   is bounded at 3 segments and cannot simply count slashes, and a leading
   number is a set count only when the prose says "sets" — "100-200 reps" is a
   rep prescription that named no set count and used to render 8 rows.

   Run: node tools/test-mc-setlog-plan.js
   ========================================================================== */
const path = require('path');
const SL = require(path.resolve(__dirname, '../mc-setlog.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.error('::error::' + name + (extra ? '  — ' + extra : ''));
}
function eq(name, got, want) {
  const good = JSON.stringify(got) === JSON.stringify(want);
  ok(name, good, good ? '' : `got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`);
}

// The row targets a prescription actually renders, read the way build() does.
function targets(scheme) {
  const n = SL.setCount(scheme);
  const out = [];
  for (let i = 0; i < n; i++) out.push(SL.repFor(scheme, i));
  return out;
}
// planFor()'s split: working sets, then appended drop rows. Mirrored through
// the logger's own parseDrop/stripDrop so the two cannot drift.
function totalRows(scheme) {
  const drop = SL.parseDrop('', scheme);
  const work = drop.is ? SL.stripDrop(scheme) : scheme;
  return SL.setCount(work) + (drop.is ? drop.drops.length : 0);
}

// ── 1. the N x multiplier settles the count before '/' is ever looked at ─────
// These two families were always correct. They are pinned FIRST because the
// fix for the other two must not reach them: the multiplier branch has to
// keep running ahead of every slash rule.
{
  eq('1a plain multiplier',            SL.setCount('4×12'), 4);
  eq('1b … targets its own reps',      targets('4×12'), ['12', '12', '12', '12']);
  eq('1c per-side reps after a slash', SL.setCount('4×10 / 12 per side'), 4);
  eq('1d … target is the rep, not the side count', targets('4×10 / 12 per side'),
     ['10', '10', '10', '10']);
  eq('1e spaced multiplier',           SL.setCount('3 × 10 fwd / 10 back'), 3);
  eq('1f "each" suffix',               SL.setCount('5x12 each'), 5);
  eq('1g failure reps',                SL.setCount('3xfailure'), 3);
  eq('1h ascii x, two legs',           SL.setCount('4×10 / 4×4'), 4);

  // The multiplier settles the WORKING count at 4 before the cluster clause is
  // looked at (its micro-sets are appended rows — see 9n). The rep target must
  // be the working rep (6), not the digits of "4×6" run together — which is
  // what a comma-split-first parser produced.
  eq('1i cluster row count',   SL.setCount('4×6, + Cluster 6/6/6'), 4);
  eq('1j cluster rep target',  targets('4×6, + Cluster 6/6/6'), ['6', '6', '6', '6']);
  eq('1k tempo is not a rep',  targets('4×8 @ 4-0-1, + Cluster 10/10/10'),
     ['8', '8', '8', '8']);
}

// ── 2. '/' as SET separator — the reported pyramid bug ──────────────────────
{
  eq('2a five-step pyramid',   SL.setCount('25/20/20/15/12'), 5);
  eq('2b … descends',          targets('25/20/20/15/12'), ['25', '20', '20', '15', '12']);
  eq('2c four steps',          SL.setCount('20/20/15/15'), 4);
  eq('2d six steps',           SL.setCount('25/25/20/20/15/15'), 6);
  eq('2e six, mixed',          SL.setCount('15/15/15/12/12/12'), 6);
  eq('2f ascending',           targets('12/12/15/20/25'), ['12', '12', '15', '20', '25']);
  eq('2g three steps',         SL.setCount('8/10/12'), 3);
  eq('2h reverse pyramid',     targets('15/15/20/20/25'), ['15', '15', '20', '20', '25']);
}

// ── 3. '/' as LEG separator — one card, two stations, shared rounds ─────────
{
  eq('3a two legs of three',   SL.setCount('12, 12, 10 / 10, 10, 8'), 3);
  eq('3b … targets one leg, never digits spanning both',
     targets('12, 12, 10 / 10, 10, 8'), ['12', '12', '10']);
  eq('3c three legs of three', SL.setCount('8,8,8 / 10,10,10 / 12,12,12'), 3);
  eq('3d three legs of two',   SL.setCount('12,12 / 10,10 / 8,8'), 2);
  eq('3e two legs of four',    SL.setCount('12, 10, 8, 6 / 10, 8, 6, 4'), 4);
  eq('3f AMRAP leg',           SL.setCount('AMRAP / 3, 3, 3'), 3);
  eq('3g multiplier inside a leg', SL.setCount('8, 8 / 2× AMRAP'), 2);
  eq('3h a leg that is one token', SL.setCount('15, 12, 10 / 12, 12, 10 / AMRAP'), 3);

  // Irregular authoring: a 4-set leg paired with a 3-set leg. Take the LONGER
  // leg — dropping a prescribed set is worse than showing one spare row.
  eq('3i mismatched leg lengths take the longer',
     SL.setCount('10, 8, 20, 15 / 20, 20, 15'), 4);
}

// ── 4. per-ROUND slashes — why the leg rule is bounded at 3 segments ────────
// Here the COMMA is the outer separator and each slash pairs the two legs'
// reps within one round. Counting slash segments would give 4/5/6 rounds for
// prescriptions of 3/4/5. This is the case that stops the leg rule from
// simply counting slashes, so it is pinned explicitly.
{
  eq('4a three rounds, both legs per round', SL.setCount('12/12, 10/10, 8/8'), 3);
  eq('4b four rounds',  SL.setCount('12/12, 10/10, 8/8, 8/8'), 4);
  eq('4c five rounds',  SL.setCount('12/12, 10/10, 8/8, 10/10, 12/12'), 5);
}

// ── 5. round-labelled circuits — each segment is a whole round ──────────────
{
  const g = 'G1: 10 FS, 12 OCE, 10 FS, AMRAP OCE / G2: 10 FS, 12 OCE, AMRAP OCE'
          + ' / G3: 12 OCE, AMRAP OCE';
  eq('5a three labelled rounds, not seven exercises', SL.setCount(g), 3);
}

// ── 6. a leading number is a set count only when the prose says "sets" ──────
{
  eq('6a plain declaration',      SL.setCount('4 sets'), 4);
  eq('6b five',                   SL.setCount('5 sets'), 5);
  eq('6c with a qualifier',       SL.setCount('3 sets to failure'), 3);
  eq('6d a range declares its floor', SL.setCount('4–5 sets'), 4);
  eq('6e open-ended',             SL.setCount('1+ sets'), 1);

  // These name a REP target and no set count at all. Reading the rep number
  // as a set count clamped it to 8 — a hundred-rep finisher rendered eight
  // logging rows.
  // Owner, 2026-12-25: a rep total or one stretch of time is ONE row.
  eq('6f a rep total is one row', SL.setCount('100–200 reps'), 1);
  eq('6g … ascii hyphen too',           SL.setCount('100-200 reps'), 1);
  eq('6h single rep target',            SL.setCount('200 reps'), 1);
  eq('6i prose after the reps',         SL.setCount('100 reps as quick as possible'), 1);
  eq('6j one stretch of time is one row', SL.setCount('30 sec each side'), 1);
  eq('6j … in minutes too', SL.setCount('15–20 min'), 1);
  eq('6j … and against a clock', SL.setCount('AMRAP in 2 min'), 1);
  eq('6j timed sets keep their count', targets('5×45 sec hold'), ['45', '45', '45', '45', '45']);
  eq('6j a small rep count is not a total', SL.setCount('10 reps at each angle'), 3);
  eq('6j units', ['5×45 sec hold', '15–20 min', '90, 90, 90 sec', '12, 10, 2× Drop (15 sec break)', 'AMRAP in 2 min', '4×12'].map(SL.unitOf), ['sec', 'min', 'sec', '', '', '']);
  eq('6k … and neither is "21s"',        SL.setCount('21s'), 3);
  eq('6l the rep target survives',       targets('100–200 reps'), ['100']);
}

// ── 7. no information at all falls back to three rows ───────────────────────
{
  eq('7a bare AMRAP',  SL.setCount('AMRAP'), 3);
  eq('7b empty',       SL.setCount(''), 3);
  eq('7c null',        SL.setCount(null), 3);
  eq('7d undefined',   SL.setCount(undefined), 3);
}

// ── 8. plain comma lists — the majority of the tree, unchanged ──────────────
{
  eq('8a four sets',   SL.setCount('12,10,8,8'), 4);
  eq('8b … targets',   targets('12,10,8,8'), ['12', '10', '8', '8']);
  eq('8c spaced',      SL.setCount('15, 12, 10'), 3);
  eq('8d … targets',   targets('15, 12, 10'), ['15', '12', '10']);
}

// ── 9. drop rows are APPENDED, never folded into the working count ──────────
// planFor()'s split, which mc-finish.js sizes the whole workout from.
{
  eq('9a drop adds one row',        totalRows('4×8, Drop AMRAP'), 5);
  eq('9b numeric drop',             totalRows('12,10,8,8 drop 15'), 5);
  eq('9c arrow drops add two',      totalRows('12, 10, 8, 8 → AMRAP, AMRAP'), 6);
  eq('9d cluster-round notation',   totalRows('15, 12, 12 → 3×10'), 6);
  eq('9e working sets parse clean under a drop',
     targets(SL.stripDrop('12,10,8,8 drop 15')), ['12', '10', '8', '8']);
}

// ── 9b. every appended set a prescription names is a row of its own ─────────
// Each of these undercounted before: the extra sets were either dropped
// entirely (a chained or slash drop counted one row; "+ Cluster 6/6/6" and
// "then 5×10" counted none), or folded into the WORKING list as one row with
// a wrong target ("2× Drop (15 sec break)" asked for 15 reps). Every
// performed set that has no row can never be logged, and shrinks
// mc-finish.js's completion denominator by the same amount.
{
  eq('9f comma drop list',          totalRows('12,10,8,8 drop 10,10'), 6);
  eq('9g chained drops',            totalRows('10, 8, 6, 6 drop 8 drop 10 drop 12'), 7);
  eq('9h … same as the comma form', SL.parseDrop('', '10, 8, 6, 6 drop 8 drop 10 drop 12').drops,
     SL.parseDrop('', '10, 8, 6, 6 drop 8, 10, 12').drops);
  eq('9i slash-separated drops',    totalRows('4×4 drop 6/8'), 6);
  eq('9j multiplier drop, no target', totalRows('10, 10, 10 + 2× Drop'), 5);
  eq('9k … targets AMRAP',          SL.parseDrop('', '10, 10, 10 + 2× Drop').drops, ['AMRAP', 'AMRAP']);
  eq('9l plural "Drops"',           totalRows('12, 12, 10, 8, 2× Drops'), 6);
  eq('9m a break is not a rep target', targets(SL.stripDrop('15, 12, 10, 2× Drop (15 sec break)')),
     ['15', '12', '10']);
  eq('9n trailing cluster list',    totalRows('4×6, + Cluster 6/6/6'), 7);
  eq('9o … pyramid form agrees',    totalRows('12, 10, 8, 6, + Cluster 8/10/12'), 7);
  eq('9p … cluster targets',        SL.parseDrop('', '4×6, + Cluster 6/6/6').drops, ['6', '6', '6']);
  eq('9q N× cluster at R reps',     totalRows('12, 10, 8, 3× Cluster at 6 reps'), 6);
  eq('9r N× cluster, listed reps',  SL.parseDrop('', '15, 12, 10, 3× Cluster 8-6-4 reps').drops, ['8', '6', '4']);
  eq('9s N× cluster, no reps',      totalRows('20, 15, 15, 12, 2× Cluster'), 6);
  eq('9t lone working set before a cluster is ONE set', totalRows('12 + 6× Cluster at 12 reps'), 7);
  eq('9u cluster kind is reported', SL.parseDrop('', '4×6, + Cluster 6/6/6').kind, 'cluster');
  eq('9v "then N×M" block',         totalRows('5x5 then 5x10'), 10);
  eq('9w back-off set',             totalRows('8, 6, 4, 4 + 1× back-off 12 reps'), 5);
  // data-mc-cluster (bubbles inside every working row) is a different thing
  // and must stay row-neutral — no clause in the string, no extra rows.
  eq('9x no clause, no extras',     SL.parseDrop('', '4×6').is, false);
}

// ── 10. every row target is drawn from its own prescription ────────────────
// The invariant tools/check-set-schemes.js enforces fleet-wide, pinned here
// on the shapes that used to violate it by concatenating digits across a
// comma part or across two legs.
{
  const provenance = [
    '4×6, + Cluster 6/6/6', '12, 12, 10 / 10, 10, 8', '10, 12, 15 / 12, 10, 8',
    '8, 8 / 2× AMRAP', '8,8,8 / 10,10,10 / 12,12,12', '25/20/20/15/12',
    '12, 10, 8, 6, + Cluster 8/10/12', '4×15, + Cluster 15/15/20'
  ];
  provenance.forEach(s => {
    const tokens = new Set((s.match(/\d+/g) || []));
    const bad = targets(s).filter(t => t !== '' && !tokens.has(String(t)));
    ok('10 · every target appears in ' + JSON.stringify(s),
       bad.length === 0, bad.length ? 'invented ' + JSON.stringify(bad) : '');
  });
}

/* ==========================================================================
   Phase 2.3 — open-ended work, and prescriptions that state no set count
   (audit P2-09, P2-12). Every string quoted below is authored in this tree.
   ========================================================================== */

// P2-09: the reps sit after an N× multiplier, and when they are open-ended
// there is no rep target at all — the multiplier is not one. Twelve authored
// prescriptions used to ask each row for as many reps as there were sets, so
// "3×failure" prescribed 3 reps and "5×AMRAP" prescribed 5.
[['4×AMRAP', 4], ['3×failure', 3], ['5×AMRAP', 5], ['4× AMRAP', 4],
 ['3xfailure each', 3], ['3×AMRAP reps', 3], ['4xfailure', 4]].forEach(c => {
  ok('P2-09 "' + c[0] + '" renders ' + c[1] + ' rows', SL.setCount(c[0]) === c[1], 'got ' + SL.setCount(c[0]));
  ok('P2-09 "' + c[0] + '" prescribes NO rep target',
     String(SL.repFor(c[0], 0) || '') === '', 'got "' + SL.repFor(c[0], 0) + '"');
});

// Same defect through a different door: an open-ended prescription with a
// number somewhere in its prose. "AMRAP in 2 min" asked for 2 reps.
['AMRAP in 2 min', 'AMRAP (50–100 reps)', 'AMRAP (target 100–200 reps)', 'AMRAP × 3'].forEach(str => {
  ok('P2-09 "' + str + '" prescribes NO rep target',
     String(SL.repFor(str, 0) || '') === '', 'got "' + SL.repFor(str, 0) + '"');
});

// A trailing "sets" makes the number a set count, never a rep target.
ok('P2-09 "10–12 each motion × 3 sets" does not prescribe 3 reps',
   String(SL.repFor('10–12 each motion × 3 sets', 0) || '') === '',
   'got "' + SL.repFor('10–12 each motion × 3 sets', 0) + '"');

// The half that proves the fix narrowed nothing it should not have.
[['4x10', '10'], ['4×10 / 12 per side', '10'], ['21s', '21'], ['100–200 reps', '100'],
 ['12 + 6× Cluster at 12 reps', '12']].forEach(c => {
  ok('"' + c[0] + '" still targets ' + c[1], String(SL.repFor(c[0], 0)) === c[1],
     'got "' + SL.repFor(c[0], 0) + '"');
});
// A leg carrying real numbers still supplies the targets when the OTHER leg is
// open-ended: the AMRAP is a second station, not this card's prescription.
ok('"15, 12, 10 / 3× AMRAP" still targets 15 on row 1',
   String(SL.repFor('15, 12, 10 / 3× AMRAP', 0)) === '15');

// P2-12: which prescriptions declare a set count at all. When one does not,
// the row list is this file's 3-row DEFAULT — surfaced on the logger, and
// refused by mc-suggest.js as a progression input.
[['4x10', true], ['12,10,8,8', true], ['3 sets', true], ['25/20/20/15/12', true],
 ['AMRAP, AMRAP, AMRAP, AMRAP', true], ['4×AMRAP', true],
 ['100–200 reps', true], ['AMRAP in 2 min', true], ['21s', false],
 ['Pyramid', false], ['—', false], ['', false]].forEach(c => {
  ok('P2-12 statesSetCount("' + c[0] + '") is ' + c[1], SL.statesSetCount(c[0]) === c[1],
     'got ' + SL.statesSetCount(c[0]));
});

// R4 / D-12: mc-setlog.js pins the 24-character prefixes the catalog's names
// share (SHARED_LEGACY), because its one-time key migration runs before the
// catalog reaches most pages. A history bucket under one of those prefixes may
// hold several lifts, so it is never carried forward. Re-derive the list from
// exercise-catalog.js itself so a catalog edit cannot leave it stale.
(function () {
  const fs = require('fs');
  const src = fs.readFileSync(path.resolve(__dirname, '../mc-setlog.js'), 'utf8');
  const m = src.match(/var SHARED_LEGACY = \[([\s\S]*?)\];/);
  ok('R4 SHARED_LEGACY is declared in mc-setlog.js', !!m);
  if (!m) return;
  const pinned = eval('[' + m[1] + ']').slice().sort();
  const saved = global.window; global.window = {};
  require(path.resolve(__dirname, '../exercise-catalog.js'));
  const E = global.window.EXERCISES || [];
  global.window = saved;
  const g = {};
  E.forEach(e => {
    const f = e.name.trim().replace(/\s+/g, '-').toLowerCase();
    (g[f.slice(0, 24)] = g[f.slice(0, 24)] || new Set()).add(f);
  });
  const derived = Object.keys(g).filter(b => g[b].size > 1).sort();
  ok('R4 SHARED_LEGACY matches the catalog (' + derived.length + ' shared prefixes)',
     JSON.stringify(pinned) === JSON.stringify(derived),
     'pinned ' + JSON.stringify(pinned) + ' vs catalog ' + JSON.stringify(derived));
  ok('R4 the catalog has 500+ exercises to derive from', E.length > 500, 'got ' + E.length);
})();

// fleet audit B-TAP-500: the weight a ticked set may be saved with.
(function () {
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.resolve(__dirname, '../mc-setlog.js'), 'utf8');
  const start = src.indexOf('  var MAX_SET_LB');
  const fnAt = src.indexOf('function weightOutlier(', start);
  let i = src.indexOf('{', fnAt), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  const lib = new Function(src.slice(start, i + 1) + '; return { checkWeight: checkWeight, checkReps: checkReps, weightOutlier: weightOutlier };')();
  const checkWeight = lib.checkWeight, checkReps = lib.checkReps, weightOutlier = lib.weightOutlier;
  const r = (v) => JSON.stringify(checkWeight(v));
  ok('B-TAP-500 an empty weight is a bodyweight set', r('') === '{"ok":true,"value":""}', r(''));
  ok('B-TAP-500 a negative weight is refused', checkWeight('-5').ok === false, r('-5'));
  ok('B-TAP-500 a fat-finger weight is refused', checkWeight('9999').ok === false, r('9999'));
  ok('B-TAP-500 an unreadable weight is refused', checkWeight('abc').ok === false, r('abc'));
  ok('B-TAP-500 exponent form is stored as it reads', checkWeight('1e3').value === '1000', r('1e3'));
  ok('B-TAP-500 a real weight passes, trailing zeros dropped', checkWeight('12.50').value === '12.5' && checkWeight('225').value === '225', r('12.50'));
  ok('B-TAP-500 the tick path checks the weight before saving',
     /var wChk = [^\n]*checkWeight\(wVal\);\s*if \(!wChk\.ok\)[^\n]*return;/.test(src) &&
     src.indexOf(': checkWeight(wVal);') < src.indexOf('save(exId, sn, wVal, rVal'));
  // Beyond the fixes D4: reps, a text-holding box, and the outlier question.
  const rr = (v) => JSON.stringify(checkReps(v));
  ok('D4 empty reps pass', checkReps('').ok && checkReps('').value === '', rr(''));
  ok('D4 whole reps pass, leading zeros dropped', checkReps('08').value === '8', rr('08'));
  for (const bad of ['-4', '2.5', 'abc', '201', '1e2', '5+-1', '5++5'])
    ok('D4 reps "' + bad + '" are refused', checkReps(bad).ok === false, rr(bad));
  ok('D4 a cluster "5+5+6" passes part by part', checkReps('5 + 5 + 6').value === '5+5+6', rr('5 + 5 + 6'));
  ok('D4 a text-holding weight box is refused before checkWeight',
     /w\.validity && w\.validity\.badInput\) \? \{ ok: false/.test(src));
  const wo = (w, b) => JSON.stringify(weightOutlier(w, b));
  ok('D4 a slipped digit up asks with the likely number', weightOutlier(1350, 135).suggest === 135, wo(1350, 135));
  ok('D4 a slipped digit down asks with the likely number', weightOutlier(13.5, 135).suggest === 135, wo(13.5, 135));
  ok('D4 a big jump with no digit slip suggests the best', weightOutlier(500, 135).suggest === 135, wo(500, 135));
  ok('D4 a normal progression is not questioned', weightOutlier(145, 135) === null && weightOutlier(300, 135) === null, wo(300, 135));
  ok('D4 light lifts are not questioned for going lighter', weightOutlier(2.5, 15) === null, wo(2.5, 15));
  ok('D4 no history: only over 1000 lb asks', weightOutlier(900, 0) === null && weightOutlier(1200, 0).suggest === null, wo(1200, 0));
  ok('D4 the outlier question runs before the save',
     src.indexOf('weightOutlier(parseFloat(wVal)') > 0 && src.indexOf('weightOutlier(parseFloat(wVal)') < src.indexOf('save(exId, sn, wVal, rVal'));
})();

console.log(`test-mc-setlog-plan: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
