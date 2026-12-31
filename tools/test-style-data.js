#!/usr/bin/env node
'use strict';
/* test-style-data.js: every workout of a program in every training style, at every level and
   week (training-styles-roadmap.md). Reads the program's own files through the page's engine.

     1. same lifts, same order, same groups; the same sets, or one more in High volume
     2. drops, clusters, failure, warm-ups, tests and bodyweight work are as written
     3. each style does what it says (reps, small lifts never under 8, tempo mix, rest)
     4. no workout over 90 minutes, or longer than it is as written if that is more
     5. no note or badge names reps or a speed the lift no longer has
     6. As written, Novice, the owner's Original and an unreadable choice are untouched
     7. mc-style.js's own estimate of the time agrees with the one this repo is held to */
const L = require('./level-programs'), SL = require('../mc-setlog.js');
global.localStorage = { getItem: () => null, setItem() {} };
require('../mc-style.js');
const S = globalThis.MC_STYLE, STYLES = S.ORDER.slice(1);
let n = 0; const bad = [];
const ok = (what, pass, got) => { n++; if (!pass) bad.push(what + (got === undefined ? '' : ': ' + JSON.stringify(got))); };
const PROTECTED = /amrap|fail|max|drop|cluster|→|\+|ladder|back-off|\(test\)|\beach\b|\d sec\b(?! pause)|push-?up|pull-?up|fwd/i;
const SMALL = /raise|crunch|kickback|french press|\blateral(?! lunge)|pull-through|\bfl(y|ies)\b|curl|tricep(?! or close)|skull|extension|pushdown|shrug|face pull|straight.arm|pullover|wrist|twist|upright row|rear delt|good morning|crossover|pec+k? deck|calf|calves|abductor|adductor/i;
const reps = (s) => Array.from({ length: SL.setCount(s) }, (_, i) => +SL.repFor(s.replace(/ @.*/, ''), i));
// What a program keeps on top of the shared rules, said here apart from the page's own code.
const MAIN = { back_shoulders: 2, arms_forearms: 2 };
const KEEPS = { ss: (d, o, i, style) => i < (MAIN[d.id] || 1) + (MAIN[d.id] && / \(back-off\)/.test(d.groups[1].lifts[0].name) ? 1 : 0) ||
  d.groups.some((g) => /^[12]0 sec/.test(g.rest) && g.lifts.includes(o)) || (style === 'volume' && d.week === 6),
  pmc: (d, o) => /^Anchor lift| Anchor lift/.test(o.note) || d.groups.some((g) => /^20 sec/.test(g.rest) && g.lifts.includes(o)),
  btl: (d, o, i, style) => i < 3 || (d.week === 1 && i < 4) || d.week === 8 || (d.week === 7 && style === 'volume'),
  hv: (d, o) => d.groups.some((g) => g.kind === 'circuit' && g.lifts.includes(o)) };
// High-Volume's notes name the partner's sets, which may be what changed: only words may go.
const cut = (o, l) => /, paired with|static/.test(o.note) && l.note.split(' · ').every((t) => o.note.includes(t));
const flat = (d) => d.groups.reduce((a, g) => a.concat(g.lifts.map((l) => ({ l, g }))), []);
const same = (a, b) => JSON.stringify(a.map((d) => d.groups)) === JSON.stringify(b.map((d) => d.groups));
const report = [];

for (const prog of Object.keys(S.PROGRAMS)) for (const level of L.LEVELS[prog]) {
  // As written, with every rest filled in as the page shows it (level-programs.js).
  const plain = L.loadStyle(prog, level, 'written'), bare = (days) => days.map((d) => ({ groups: d.groups.map((g) => g.lifts) }));
  ok(prog + ' ' + level + ': a choice nobody offers is as written', same(plain, L.loadStyle(prog, level, 'no-such-style')));
  ok(prog + ' ' + level + ': As written is as written', same(bare(L.load(prog, level)), bare(plain)));
  // Forearms & Core is timed work no style touches, and mc-style.js never times it.
  plain.filter((d) => d.id !== 'split5_core').forEach((d) => ok(prog + ' ' + level + ' ' + d.id + ' week ' + d.week + ': the two time estimates agree', Math.abs(S.minutes(d.groups) - L.minutes(d)) < 1.5, [S.minutes(d.groups), L.minutes(d)]));
  for (const style of STYLES.filter((s) => s !== S.PROGRAMS[prog].without)) {
    const days = L.loadStyle(prog, level, style); let changed = 0, all = 0, still = 0, longest = 0, extra = 0;
    if (level === 'novice') { ok(prog + ' novice is as written in ' + style, same(plain, days)); continue; }
    days.forEach((d, i) => {
      const at = [prog, level, style, d.id, 'week', d.week].join(' '), was = flat(plain[i]), now = flat(d), m = L.minutes(d), m0 = L.minutes(plain[i]); let here = 0, both = 0;
      longest = Math.max(longest, m); extra += m - m0;
      ok(at + ': same lifts in the same groups', JSON.stringify(plain[i].groups.map((g) => [g.kind, g.lifts.map((l) => l.name)])) === JSON.stringify(d.groups.map((g) => [g.kind, g.lifts.map((l) => l.name)])));
      ok(at + ': 90 minutes or less', m <= Math.max(90, m0), m);
      now.forEach(({ l, g }, j) => {
        const o = was[j].l, a = reps(o.sets), b = reps(l.sets), it = at + ', ' + l.name + ' (' + o.sets + ' -> ' + l.sets + ')', sm = SMALL.test(l.name); all++;
        if (PROTECTED.test(o.sets + ' ' + o.name) || (KEEPS[prog] && KEEPS[prog](plain[i], o, j, style))) return ok(it + ' is as written', JSON.stringify(o) === JSON.stringify(prog === 'hv' && cut(o, l) ? Object.assign({}, l, { note: o.note }) : l));
        if (style === 'highreps' && /deadlift|\bRDL/i.test(l.name)) return ok(it + ': High reps leaves deadlifts, and their rest, as written', JSON.stringify(o) === JSON.stringify(l) && g.rest === was[j].g.rest);
        ok(it + ': its sets', style === 'volume' ? b.length - a.length === 0 || b.length - a.length === 1 : b.length === a.length);
        if (o.sets === l.sets) return ok(it + ': an untouched lift keeps its note', o.note === l.note ||
(prog === 'hv' && cut(o, l)), [o.note, l.note]);
        ok(it + ': the note is words', !/\$|undefined|null/.test(l.note), l.note);
        changed++; here++;
        ok(it + ': the note is words', !/\$|undefined|null/.test(l.note), l.note);
        ok(it + ': reads as reps', b.every((x) => x > 0));
        ok(it + ': no small lift goes under 8', !sm || Math.min(...b) >= Math.min(8, ...a), b);
        const top = Math.max(...b), low = Math.min(...b), tempo = / @ (\d)-(\d)-1$/.exec(l.sets);
        if (style === 'low') { ok(it + ': low reps', sm ? top <= 12 : top <= 6); ok(it + ': no more reps than written', b.every((x, k) => x <= Math.max(a[k], a[a.length - 1 - k])), b); if (!sm) ok(it + ': 2 minutes of rest', L.secs(g.rest) >= 120, g.rest); }
        if (style === 'pyramid') ok(it + ': fewer reps each step', b[0] > b[b.length - 1] && b.every((x, k) => !k || x <= b[k - 1]), b);
        if (style === 'tempo') { ok(it + ': a tempo, same reps', !!tempo && JSON.stringify(a) === JSON.stringify(b)); if (tempo && tempo[1] === '3' && tempo[2] === '2') { both++; ok(it + ': slow and paused only on small lifts', sm || /calf/i.test(l.name)); } ok(it + ': the note says how', tempo && (tempo[1] === '3') === /^(⚡[^·]* · |REVERSE PYRAMID — )?3 sec down/.test(l.note) && (tempo[2] === '2') === /2 sec pause at the bottom/.test(l.note), l.note); }
        if (style === 'volume') ok(it + ': the extra set is one more of the last', b[b.length - 1] === a[a.length - 1] && JSON.stringify(b.slice(0, -1)) === JSON.stringify(a));
        if (style === 'highreps') ok(it + ': high reps', top === low && (top === 15 || top === 20), b);
        if (style === 'heavylight') ok(it + ': sets of 5 or 15', top === low && (top === 5 || top === 15), b);
        if (style !== 'tempo' && style !== 'volume') {
          ok(it + ': no note about other reps', !/\d reps\b|\b(low|high) reps?\b|pyramid|high sets|\bheav(y|iest)\b/i.test(l.note.replace(/^REVERSE PYRAMID — /, '')), l.note);
          let want = top !== low ? 'tb-pyramid' : top <= 6 ? 'tb-lowrep' : top >= 15 ? 'tb-highrep' : b.length >= 5 && prog === 'mc' ? 'tb-highset' : 'tb-midset';   // 5 sets or more is High Set (owner, 2026-12-30)
          if (prog === 'ss' || prog === 'pmc') want = { 'tb-midset': '', 'tb-highrep': top === 20 ? 'tb-highrep20' : 'tb-highrep12' }[want] || (want === 'tb-midset' ? '' : want);
          if (!['ks', 'hv', 'mm', 'btl'].includes(prog)) ok(it + ': its badge', l.badges.filter((x) => /lowrep|midset|highrep|pyramid|highset/.test(x)).join() === want, l.badges);
        }
        if (style === 'tempo') ok(it + ': no second speed', (l.note.match(/\d sec(?! rest)/g) || []).length === (tempo[1] === '3') + (tempo[2] === '2') && !/slow|explosive|\d:\d/i.test(l.note), l.note);
      });
      ok(at + ': two lifts at most are slow and paused', both <= 2, both);
      if (!here) still++;
    });
    report.push([prog, level, style.padEnd(10), Math.round(changed / all * 100) + '% of lifts', (extra / days.length >= 0 ? '+' : '') + (extra / days.length).toFixed(1) + ' min', 'longest ' + longest.toFixed(0), still + ' of ' + days.length + ' workouts unchanged'].join('  '));
    if (process.argv[2] === '--show' && process.argv[3] === style) days.forEach((d, i) => { console.log('\n' + level + ' ' + d.id + ' w' + d.week + ' ' + L.minutes(d).toFixed(0) + ' min'); flat(d).forEach(({ l, g }, j) => console.log('  ' + l.name + ' | ' + flat(plain[i])[j].l.sets + ' -> ' + l.sets + ' | ' + g.rest + ' | ' + l.note + ' | ' + l.badges)); });
  }
}
report.forEach((r) => console.log('  ' + r));
bad.slice(0, 40).forEach((b) => console.error('  ✗ ' + b));
console.log('test-style-data: ' + (bad.length ? bad.length + ' FAILED of ' + n : 'all ' + n + ' checks passed'));
process.exit(bad.length ? 1 : 0);
