#!/usr/bin/env node
'use strict';
/* test-other-titles.js: the workout pages outside the flagships say what they train
   (flagship-titles-roadmap.md, phase 6). A title that promises abs has abs, a lift sits on a
   day that names its muscle, and no workout lists the same lift twice.

   node tools/test-other-titles.js

   The pages come from content-manifest.json, so a new one is held without being listed here.
   A page this cannot read fails, rather than passing unread. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { LIFTS, CORE } = require('./test-day-muscles');

const WORDS = Object.assign({}, CORE, { quads: ['legs'], hams: ['legs'], hamstrings: ['legs'], glutes: ['legs'], adductors: ['legs'], lats: ['back'], shoulder: CORE.shoulders,
  arm: CORE.arms, neck: ['neck'], posterior: ['legs', 'back'] });
// Words these pages use and the flagships do not, looked up first.
const MORE = [[/^neck:/i, 'neck'], [/hammer strength.*row/i, 'back'], [/shoulder press/i, 'shoulders'], [/leg curl|hip thrust/i, 'legs'], [/diamond push/i, 'chest or triceps'], [/dead hang/i, 'forearms'], [/l-sit/i, 'core'], [/leg extension/i, 'legs'], [/hyperextension|back extension|good morning/i, 'legs or lower back'],
  [/face pull|commerford|pull[- ]apart/i, 'rear delts and traps'], [/reverse cable crossover|rear delt/i, 'rear delts and traps'],
  [/wrist/i, 'forearms'], [/hammer curl|reverse.*curl|^\d+ hammers/i, 'biceps or forearms'], [/shoulder cable press|pin press|(front|barbell|cable|lateral|side|db) raises?|(lean|single).*cable raises/i, 'shoulders'],
  [/cable press \(d grip\)/i, 'shoulders'], [/pressdown|press down|kick ?(back|out)|(overhead|rope|db|bar|rack) extension|cross face/i, 'triceps'],
  [/pull ?-?downs?\b|lat pull|pull ?-?ups?|chin ?-?ups?|inverted row|rack pull|high row/i, 'back'], [/pull[- ]?over/i, 'back or chest'],
  [/push ?-?ups?|cross ?over|hammer strength|^(db|barbell) (incline|decline)$|(incline|decline).*(db|smith|flat)$|^(high |slight )?(incline|decline|flat)( db)?$/i, 'chest'], [/adduction|abduction|nordic/i, 'legs'],
  [/concentration|preacher|chicken wing/i, 'biceps'], [/hanging leg|leg raises?/i, 'core'], [/box jump/i, 'legs']];
const CARDIO = /cardio|full rest|active rest|cycle restarts|rower|warm-?up|broomstick|^rest|repeat|bike|sprint|jog|walk\b/i;
const muscles = (n) => { const h = MORE.concat(LIFTS).find((x) => x[0].test(n)); return h ? h[1].split(' or ') : null; };
const words = (t) => String(t || '').toLowerCase().split(/[^a-z]+/).filter((w) => WORDS[w]);
// "Curl / Pushdown" and "Curl × Pushdown" are two lifts, a slash inside brackets is not.
const parts = (n) => n.split(/\s+[/×]\s+(?![^(]*\))/).map((s) => s.replace(/^\*/, '').trim());
const same = (n) => n.toLowerCase().replace(/[^a-z0-9½¼ ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/s$/, '')).sort().join(' ');

// The page's own data, read without running the page.
function literal(src) {
  const m = /(?:const|var)\s+(?:DATA|WORKOUTS|PROGRAM|PAGE_EXERCISES)\s*=\s*/.exec(src);
  if (!m) return null;
  const from = m.index + m[0].length;
  for (let to = src.indexOf(';', from); to > 0; to = src.indexOf(';', to + 1)) {
    try { return vm.runInNewContext('(' + src.slice(from, to) + ')'); } catch (e) { /* not the end yet */ }
  }
  return null;
}
const isLift = (x) => x && typeof x === 'object' && typeof x.name === 'string' && (x.sets !== undefined || x.scheme !== undefined);
function workouts(v, name, out) {
  if (!v || typeof v !== 'object') return out;
  if (Array.isArray(v)) { if (v.some(isLift)) out.push({ name, secs: [['', v]] }); else v.forEach((x) => workouts(x, name, out)); return out; }
  const t = v.session || (v.exercises || v.lifts || v.sections ? v.title || v.name || v.label : v.title) || '', at = [v.label !== t && v.label, t].filter(Boolean).join(' '), here = [name, at].filter(Boolean).join(' > ');
  const secs = v.sections ? v.sections.map((s) => [s.label, s.exercises]) : Object.keys(v).filter((k) => Array.isArray(v[k]) && v[k].some(isLift)).map((k) => [/^(exercises|lifts)$/.test(k) ? '' : k, v[k]]);
  if (secs.length) out.push({ name: here, title: t, type: v.type, secs }); else Object.keys(v).forEach((k) => workouts(v[k], here, out));
  return out;
}

let failed = 0, lifts = 0, days = 0, pages = 0;
const fail = (s) => { failed++; console.log('  FAIL ' + s); };
function hold(page, list) {
  list.forEach((w) => {
    const all = w.secs.reduce((o, s) => o.concat(s[1].map((l) => [s[0], l.name])), []), title = words(w.title).length ? w.title : words(w.name).length ? w.name : w.page;
    // A strength day named for its job, not its muscles.
    const open = !words(title).length || /power|overhead|^upper body$/i.test(title);
    const rest = /rest|repeat/i.test(w.title || '') || w.type === 'rest';
    const ok = new Set(words(title).reduce((o, x) => o.concat(WORDS[x]), [])), seen = new Set(), names = {};
    if (!rest) days++;
    all.forEach(([sec, name]) => {
      // A mixed list keeps every lift under one heading; the title still holds.
      const inSec = words(sec), mixed = w.secs.filter((s) => s[1].length).length === 1;
      if (!CARDIO.test(name)) { const k = same(name); if (names[k]) fail(page + ' "' + w.name + '" lists ' + name + ' twice'); names[k] = 1; }
      parts(name).forEach((p) => {
        if (CARDIO.test(p) || /you pick|abdominals|clean|^high pull$|^bicep$|ir\/er|ghd/i.test(p)) return;
        const m = muscles(p); lifts++;
        if (!m) return /^(reg|full|front|side lat|high|cable|dumbbell|wide|shoulder width|.*\)|\d.*|.*grip|¼.*)$/i.test(p) ? 0 : fail(page + ' "' + w.name + '" has a lift this test does not know: ' + p);
        m.forEach((x) => seen.add(x));
        if (!open && !rest && !m.some((x) => ok.has(x))) fail(page + ' "' + w.name + '": ' + p + ' trains ' + m.join(' or '));
        if (!mixed && inSec.length && !inSec.some((s) => m.some((x) => WORDS[s].includes(x)))) fail(page + ' "' + w.name + '" has ' + p + ' under ' + sec);
      });
    });
    if (!rest && !open) words(title).forEach((x) => { if (!WORDS[x].some((m) => seen.has(m))) fail(page + ' "' + w.name + '" has no ' + x); });
  });
}

const M = JSON.parse(read('content-manifest.json')).licensed;
Object.keys(M).forEach((k) => (M[k].files || []).filter((f) => /\.html$/.test(f) && !/^cat-|instructions/.test(f)).forEach((f) => {
  const src = read(f);
  if (!/mc-setlog\.js|workout-logger\.js/.test(src)) return;
  let list;
  if (/ff-data\.js/.test(src)) {   // each lift sits under its own muscle heading, so extras are labelled
    const win = {}; vm.runInNewContext(read('ff-data.js'), { window: win });
    const F = win.MC_FF; list = [];
    F.days.filter((d) => d.kind === 'lift').forEach((d) => Object.keys(F.lifts[d.id]).forEach((b) => list.push({ name: d.name + ' block ' + b, title: d.name, secs: [['', F.lifts[d.id][b].filter((l) => d.name.includes(l.group) || !/^(Neck|Core|Forearms)$/.test(l.group))]] })));
  } else { const D = literal(src); list = D ? workouts(D, '', []) : []; }
  if (!list.length) return fail(f + ' has workouts this test cannot read');
  const h1 = (/<title>([^<]*)/.exec(src) || [])[1]; list.forEach((w) => { w.page = h1; });
  pages++; hold(f, list);
}));
if (pages < 30) fail('only ' + pages + ' pages were read');
if (failed) { console.log('\n' + failed + ' problem(s)'); process.exit(1); }
console.log('Other titles: ' + lifts + ' lifts on ' + days + ' workouts across ' + pages + ' pages, each where its title says');
