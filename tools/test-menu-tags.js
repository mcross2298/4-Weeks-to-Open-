#!/usr/bin/env node
'use strict';
/* test-menu-tags.js: the muscle labels on a flagship workout are trained every week
   (flagship-titles-roadmap.md, phase 6). Reads the tags on the Strength & Supersets and
   Project Muscle Confusion menus and the line under a Mike Cross title, and fails when one
   names a muscle some week leaves out: "Calves" on a leg day with no calf raise.

   node tools/test-menu-tags.js */
const fs = require('fs'), path = require('path');
const P = require('./level-programs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const BACK = /row|pull|chin-?up|deadlift/i, SHOULDERS = /press|raise|delt|military/i, TRIS = /tricep|skull|push-?down|dip|close[- ]grip|diamond|extension/i;
const TRAINS = { quads: /squat|leg press|leg ext|quad|lunge|step-?up/i, hamstrings: /hamstring|leg curl|rdl|romanian|deadlift|good morning/i, calves: /calf|calves/i,
  glutes: /glute|hip thrust|rdl|romanian|squat|lunge|step-?up/i, traps: /shrug|upright|face pull|trap/i, back: BACK, lats: BACK, 'mid back': BACK, 'upper back': BACK,
  biceps: /curl/i, bis: /curl/i, triceps: TRIS, tris: TRIS, forearms: /wrist|forearm|reverse.*curl|pinch|hold/i, shoulders: SHOULDERS, delts: SHOULDERS,
  chest: /press|fly|flies|push-?up|bench|pec/i, abs: /crunch|raise|plank|sit-?up|knee/i };
let failed = 0, labels = 0;
function hold(where, d, words) {
  const lifts = d.groups.reduce((o, g) => o.concat(g.lifts.map((l) => l.name)), []);
  words.forEach((w) => { const rx = TRAINS[w.toLowerCase()]; if (!rx) return; labels++;
    if (!lifts.some((n) => rx.test(n))) { failed++; console.log('  FAIL ' + where + ' ' + d.id + ' week ' + d.week + ' is labelled ' + w + ' and trains none'); } });
}
[['ss', 'cat-strength.html'], ['pmc', 'cat-pmc.html']].forEach(([prog, page]) => {
  const src = read(page), days = P.load(prog, 'expert');
  [...new Set(days.map((d) => d.id))].forEach((id) => {
    const m = new RegExp("\\{id:'" + id + "',[^\\n]*?tags:\\[([^\\]]*)\\]").exec(src);
    if (m) days.filter((d) => d.id === id).forEach((d) => hold(prog, d, m[1].split(',').map((t) => t.trim().replace(/'/g, ''))));
  });
});
const mc = read('mc-data.js');
P.load('mc', 'expert').forEach((d) => {
  const from = mc.indexOf('"' + d.id + '": {'), line = /subtitle: "([^"]+)"/.exec(mc.slice(from));
  hold('mc', d, line[1].split(' · '));
});
if (labels < 400) { failed++; console.log('  FAIL only ' + labels + ' labels were read'); }
if (failed) { console.log('\n' + failed + ' label(s) name a muscle the workout does not train'); process.exit(1); }
console.log('Menu labels: ' + labels + ' muscle labels, each trained in the week it is shown');
