#!/usr/bin/env node
'use strict';
/* test-badges.js: a badge says what the lift's own sets say (owner, 2026-12-30).

     node tools/test-badges.js

   Low Rep   every main set is 8 reps or fewer      12-15 Reps   every main set is in that range
   Mid Set   up to 4 sets                           20-30 Reps   the same
   High Set  5 sets or more                         Pyramid      the reps change from set to set

   Every flagship workout is checked: every level and week, the owner's Original, and every
   training style. The sets are read here, not by the app's own reader, so a fault in that
   reader cannot hide one. High Rep has no number written down, so it is not checked. */
const { load, loadOriginal, loadStyle, LEVELS } = require('./level-programs');
const STYLES = ['low', 'pyramid', 'tempo', 'volume', 'highreps', 'heavylight'];

// "5x5", "4×8 each leg", "15, 12, 10, 8", "3×12 drop 8" -> the reps of each main set.
// null when the sets do not say a number (failure, seconds, "100 total").
function reps(text) {
  const t = String(text).replace(/×/g, 'x').replace(/ @.*$/, '').replace(/\s*(,?\s*\bdrop|\+|→|then).*$/i, '').trim();
  const m = t.match(/^(\d+)\s*x\s*(.+)$/i), list = (m ? m[2] : t).match(/\d+(?:\s*[-–]\s*\d+)?/g);
  if (!m) {   // "12, 12, 12, failure" is four sets, the last with no number
    const sets = t.split(/[,/]/);
    return sets.length < 2 || !list ? null : { n: sets.length, r: list.map(span), open: /amrap|fail|max/i.test(t) };
  }
  const n = +m[1], weight = /pyramid/i.test(m[2]), open = /amrap|fail|sec|min|max/i.test(m[2]) || !list;
  return { n, weight, r: open ? null : list.length === 1 ? Array(n).fill(span(list[0])) : list.map(span) };
}
const span = (s) => { const a = s.split(/[-–]/).map(Number); return [a[0], a[a.length - 1]]; };
const within = (lo, hi) => (x) => !x.r || x.r.every((s) => s[0] >= lo && s[1] <= hi);
const RULES = {
  'tb-lowrep': ['Low Rep', (x) => !!x.r && !x.open && x.r.every((s) => s[1] <= 8)],
  'tb-midset': ['Mid Set', (x) => x.n <= 4],
  'tb-highset': ['High Set', (x) => x.n >= 5],
  'tb-highrep12': ['12-15 Reps', within(12, 15)],
  'tb-highrep20': ['20-30 Reps', within(20, 30)],
  'tb-pyramid': ['Pyramid', (x) => x.weight || (!!x.r && new Set(x.r.map(String)).size > 1)]
};
function check(lift) {
  const x = reps(lift.sets), bad = [];
  (lift.badges || []).forEach((b) => { if (RULES[b] && x && !RULES[b][1](x)) bad.push(RULES[b][0]); });
  return bad;
}

const count = {}, wrong = {};
let badges = 0, unread = 0;
// The owner's Original, as hand-written, and seen by nobody else. Listed so that a new
// one still fails; the owner decides about these.
const ORIGINAL = { 'ss original: 20-30 Reps on 8,12,15,20': 24, 'ss original: 12-15 Reps on 3 × 10 fwd / 10 back': 1, 'pmc original: 12-15 Reps on 12,10,8,8': 1,
  'pmc original: Low Rep on 12,10,8,8': 1, 'pmc original: 12-15 Reps on 4x21': 2 };
function look(where, days) {
  days.forEach((d) => d.groups.forEach((g) => g.lifts.forEach((l) => {
    (l.badges || []).filter((b) => RULES[b]).forEach(() => { badges++; count[where] = (count[where] || 0) + 1; if (!reps(l.sets)) unread++; });
    check(l).forEach((b) => { const k = where + ': ' + b + ' on ' + l.sets; (wrong[k] = wrong[k] || []).push(d.id + ' week ' + d.week + ', ' + l.name); });
  })));
}
Object.keys(LEVELS).forEach((p) => {
  if (p !== 'btl') look(p + ' original', loadOriginal(p));
  LEVELS[p].forEach((l) => {
    look(p + ' ' + l, load(p, l));
    if (l !== 'novice') STYLES.filter((s) => p !== 'ks' || s !== 'pyramid').forEach((s) => look([p, l, s].join(' '), loadStyle(p, l, s)));
  });
});
let failed = 0, known = 0;
Object.keys(ORIGINAL).forEach((k) => { if ((wrong[k] || []).length === ORIGINAL[k]) { known += ORIGINAL[k]; delete wrong[k]; } });
Object.keys(wrong).forEach((k) => { failed += wrong[k].length; console.log('  ✗ ' + k + ' (' + wrong[k].length + ', such as ' + wrong[k][0] + ')'); });
const FLOOR = 9000;
console.log(`badges: ${badges} read in ${Object.keys(count).length} versions, ${failed} wrong, ${known} in the Original left for the owner, ${unread} on sets with no number to compare`);
if (badges < FLOOR) { failed++; console.log('  ✗ fewer than ' + FLOOR + ' badges were read'); }
// Planted: each rule has to notice a badge that is wrong.
[['tb-lowrep', '10,8,8,6'], ['tb-midset', '5x10'], ['tb-highset', '4×12'], ['tb-highrep12', '3x10'], ['tb-highrep20', '4x15'], ['tb-pyramid', '5x5']].forEach(([b, sets]) => {
  if (!check({ sets, badges: [b] }).length) { failed++; console.log('  ✗ planted and not noticed: ' + b + ' on ' + sets); }
});
process.exit(failed ? 1 : 0);
