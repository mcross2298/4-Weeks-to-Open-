#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-ss-splits-data.js: Strength & Supersets, held to the owner's approved
   revision (strength-supersets-revision-roadmap.md)
   --------------------------------------------------------------------------
   Reads PMC_SPLITS out of cat-strength.html, as gen-schedules.js does, and
   checks the FIXES: errors that must never come back.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'cat-strength.html'), 'utf8');

let failed = 0;
function check(name, ok, got) {
  if (ok) return;
  failed++;
  console.log('  FAIL ' + name + (got === undefined ? '' : ': ' + JSON.stringify(got)));
}

const lit = src.match(/const PMC_SPLITS\s*=\s*(\{[\s\S]*?\n\});/);
if (!lit) { console.log('  FAIL cat-strength.html: no PMC_SPLITS'); process.exit(1); }
const S = vm.runInNewContext('(' + lit[1] + ')');
const WEEKS = [1, 2, 3, 4, 5, 6];
const lifts = day => day.reduce((a, e) => a.concat(e.type === 'superset' ? [e.a, e.b] : [e]), []);

check('five workouts of six weeks', Object.keys(S).length === 5 &&
  Object.keys(S).every(id => WEEKS.every(w => Array.isArray(S[id].data[w]))), Object.keys(S));

// A card's timer is the rest the card asks for.
let short = 0;
Object.keys(S).forEach(id => WEEKS.forEach(w => lifts(S[id].data[w]).forEach(l => {
  const at = id + ' week ' + w + ' ' + l.name;
  const says = /(\d+) sec rest/.exec(l.note || '');
  if (says) { short++; check(at + ' timer matches its note', l.rest === says[1] + ' sec', l.rest); }
  if (l.sets === '10,12,15,20,20,15,12,10') { short++; check(at + ' runs nonstop', l.rest === '10 sec', l.rest); }
  // One rep target per card.
  if (id === 'cardio_calves') check(at + ' gives one rep target', !/\d+–\d+ reps/.test(l.note), l.note);
})));
check('two 8×8s and two gauntlets', short === 4, short);

if (failed) { console.log('\n' + failed + ' check(s) failed'); process.exit(1); }
console.log('Strength & Supersets: every approved fix holds');
