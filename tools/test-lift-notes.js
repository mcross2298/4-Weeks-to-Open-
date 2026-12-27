'use strict';
/* test-lift-notes.js: a note describes the lift it is on (flagship-titles-roadmap.md, phase 3).
   Notes copied from one lift to another shipped as "anterior delt" on a leg press and "heels
   elevated" on a cable row. Each rule names words that only make sense on some lifts, and is
   held on every flagship workout, at every level and on Original.

   node tools/test-lift-notes.js */
const P = require('./level-programs.js');
const LEG = /Squat|Lunge|Leg Press|Leg Ext|Quad|Leg Curl|Hamstring|Calf|RDL|Deadlift|Step-Up|Hip Thrust|Glute|Thigh|Good Morning|Pull-Through|Wall Sit|Inverted Row/i;
const RULES = [
  // [what is wrong, words in the note, lifts they may be on]
  ['a delt cue on another muscle', /(anterior|front|side|rear|lateral) delt/i, /Raise|Press|Fly|Flies|Face Pull|Upright|Pelican|Pec Deck|Shrug|Row|Push-Up|Pull-Apart/i],
  ['a forearm cue on another muscle', /forearm squeeze/i, /Wrist|Forearm|Pinch|Grip|Roller/i],
  ['a squat stance cue on an upper-body lift', /heels (?:slightly )?(?:elevated|flat|on)\b/i, LEG],
  ['a hamstring cue on another muscle', /hamstring stretch/i, LEG],
  ['a barbell cue on another lift', /(?<!lats )drive the bar\b/i, /Barbell|\bBB\b|Bench|T-Bar|Military|Squat|Deadlift|Press|Pendlay|Smith/i],
  ['the name of another lift', /^Leg Press heavy/i, /Leg Press/],
  ['underhand on a neutral grip', /underhand/i, /^(?!.*V[- ]Grip)/i],
  ['a low pulley on an overhead curl', /low pulley/i, /^(?!Overhead Cable Curl)/i],
  ['the bottom stretch at the top', /stretch at top/i, /^(?!.*(Barbell Row|Pull-Up|Deadlift|RDL|Bent-Over))/i]
];
const bad = {}; let lifts = 0;
function look(where, day) {
  day.groups.forEach((g) => g.lifts.forEach((l) => {
    lifts++;
    const say = (why) => { const k = why + ': ' + l.name + ' | ' + l.sets + ' | ' + l.note; (bad[k] = bad[k] || []).push(where + ' ' + day.id + ' ' + day.day + ' week ' + day.week); };
    RULES.forEach(([why, words, on]) => { if (words.test(l.note) && !on.test(l.name)) say(why); });
    // "was AMRAP" is history; what follows the arrow is what the sets must be.
    if (/→[^→]*AMRAP/.test(l.note) && /🔀/.test(l.note) && !/AMRAP|failure/i.test(l.sets)) say('an AMRAP the sets do not have');
    // Dumbbells wait at the machine the pair is on.
    const at = /pre-staged at (?:the )?(hack squat|leg press|leg extension|extension machine|T-bar)/i.exec(l.note), pair = g.lifts.map((x) => x.name).join(' + ');
    if (at && g.lifts.length > 1 && !new RegExp({ 'extension machine': 'extension' }[at[1].toLowerCase()] || at[1], 'i').test(pair)) say('pre-staged at a machine the pair is not on (' + pair + ')');
  }));
}
Object.keys(P.LEVELS).forEach((p) => {
  P.LEVELS[p].forEach((lv) => P.load(p, lv).forEach((d) => look(p + ' ' + lv, d)));
  P.loadOriginal(p).forEach((d) => look(p + ' original', d));
});
const keys = Object.keys(bad);
keys.forEach((k) => console.log('FAIL ' + k + '\n     ' + bad[k][0] + (bad[k].length > 1 ? ' and ' + (bad[k].length - 1) + ' more' : '')));
if (keys.length) { console.log(keys.length + ' notes describe another lift'); process.exit(1); }
console.log('PASS ' + lifts + ' notes match their lift');
