'use strict';
/* level-programs.js: every flagship workout at every level, in one shape, read from the
   programs' own files (levels-roadmap.md). Each program stores its lifts differently, so
   a rule meant for all of them needs one place that reads them.

     load('mm', 'novice') -> [{ week, id, n, day, groups: [{ kind, rest, rounds, lifts: [{ name, sets, note }] }] }]

   `n` is the day's number in its week, for the programs whose address takes ?day=.
   A group is what is done back to back before resting; a lift on its own is a group of one. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LEVELS = { mc: ['novice', 'advanced', 'expert'], ss: ['novice', 'advanced', 'expert'], ks: ['novice', 'advanced', 'expert'],
  mm: ['novice', 'advanced', 'expert'], pmc: ['advanced', 'expert'], hv: ['advanced', 'expert'], btl: ['advanced', 'expert'] };
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const pick = (l) => ({ name: l.name, sets: l.sets, note: l.note || '', badges: l.badges || l.b || [] });

let original = false, style = '';
function world(prog, level, files, extra) {
  const store = Object.assign({ mc_program_level_v1: JSON.stringify({ [prog]: level }) }, style ? { mc_program_style_v1: JSON.stringify({ [prog]: style }) } : {},
    original ? { mc_pm_owner_seen: '1', mc_program_version_v1: JSON.stringify({ [prog]: 'original' }) } : {}), win = {};
  const ctx = vm.createContext(Object.assign({ window: win, console, location: { search: '' }, URLSearchParams, buildTimerFloat() {},
    document: { addEventListener() {}, querySelector: () => null }, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem() {} } }, extra));
  (files || []).forEach((f) => vm.runInContext(read(f).replace("'use strict';", ''), ctx));
  return { win, ctx };
}
function literal(file, name, end) {
  const src = read(file), at = src.search(new RegExp('(?:window\\.|const )' + name + '\\s*=\\s*[\\[{]'));
  if (at < 0) throw new Error(file + ' has no ' + name);
  const from = src.slice(at).search(/[\[{]/) + at;
  return vm.runInNewContext('(' + src.slice(from, src.indexOf('\n' + end + ';', from) + 2) + ')');
}
// Lifts in a flat list are grouped by their tag; a tri-set is three, a superset two.
function byTag(list) {
  const out = [];
  for (let i = 0; i < list.length;) {
    const tag = list[i].tag || '', n = tag === 'CIRCUIT' ? list.length : tag === 'TRI-SET' ? 3 : tag === 'SUPERSET' ? 2 : 1, g = list.slice(i, i + n);
    // A superset's second lift may carry its own style (High-Volume's drops).
    if (g.length < n || (n > 2 && g.some((x) => x.tag !== tag))) throw new Error('a ' + tag + ' is not ' + n + ' lifts: ' + g.map((x) => x.name + ' ' + x.tag).join(', '));
    out.push({ kind: n === 1 ? 'single' : tag.toLowerCase(), rest: g[n - 1].rest, lifts: g.map(pick) });
    i += n;
  }
  return out;
}
const pairs = (list) => list.map((e) => ({ kind: e.type === 'single' || !e.a ? 'single' : 'superset', rest: e.rest || (e.b && e.b.rest) || (e.type === 'single' ? '' : '90 sec'), lifts: (e.a ? [e.a, e.b] : [e]).map(pick) }))
  // The superset states no rest, so the 90 above is only for the time estimate. Hidden from JSON: the lock's record must not move.
  .map((g, i) => (g.kind === 'superset' && !list[i].rest && !(list[i].b && list[i].b.rest) ? Object.defineProperty(g, 'unstated', { value: true }) : g));

const LOAD = {
  mc(level) {
    const { ctx } = world('mc', level);
    vm.runInContext(read('mc-style.js'), ctx);
    vm.runInContext(read('mc-data.js') + read('mc-engine.js').replace("'use strict';", '') +
      '\n;globalThis.T = { S: MC_SPLITS, NOV: MC_SPLIT_NOVICE, trainedDay, week(w) { activeWeek = w; } };', ctx);
    const { S, NOV, trainedDay, week } = ctx.T, out = [];
    Object.keys(S).forEach((id) => { S[id].id = id; });
    Object.keys(level === 'novice' ? NOV : S).forEach((id) => range(4).forEach((w) => { week(w); out.push({ week: w, id, day: id, groups: pairs(trainedDay(S[id])) }); }));
    return out;
  },
  ss(level) {
    const src = read('cat-strength.html'), lit = src.match(/const PMC_SPLITS\s*=\s*(\{[\s\S]*?\n\});/), up = src.match(/\/\* SS-UPDATES START[\s\S]*?SS-UPDATES END \*\//);
    const T = vm.runInNewContext('(function(){const PMC_SPLITS=(' + lit[1] + ');' + up[0] + ';return {S:PMC_SPLITS,ssTrained,ssStyled,NOV:SS_NOVICE};})()'), out = [], MS = style && world('ss', level, ['mc-style.js']).win.MC_STYLE;
    // In a style run a superset carries the 2 minutes the page shows (as written it states none).
    const day = (id, w) => { const d = T.ssTrained(id, w, level); return !style ? d : (level === 'novice' ? d : T.ssStyled(d, id, w, MS.get('ss'), MS)).map((e) => e.type === 'superset' && !e.rest ? Object.assign({}, e, { rest: '120 sec' }) : e); };
    Object.keys(level === 'novice' ? T.NOV : T.S).forEach((id) => range(6).forEach((w) => out.push({ week: w, id, day: id, groups: pairs(original ? T.S[id].data[w] : day(id, w)) })));
    return out;
  },
  ks(level) {
    const out = [];
    [['kitchen-sink', 1], ['iron-engine', 2], ['kitchen-sink-s3', 3], ['kitchen-sink-s4', 4], ['kitchen-sink-s5', 5], ['kitchen-sink-s6', 6]].forEach(([f, n]) => {
      if (level === 'novice' && n !== 5) return;
      const D = literal(f + '.html', 'DATA', '}');
      const { win } = world('ks', level, ['mc-program-version.js', 'ks-revision.js'].concat(style ? ['mc-style.js'] : [])), R = win.MC_KS_REVISION, S = win.MC_STYLE;
      R.apply(D, n);
      // A style's tempo is a field of its own here, as on the page; the shared checks read it after the sets.
      const day = (d) => (!style || level === 'novice' ? d.exercises : R.styled(d.exercises, S.get('ks', n), S).map((e, i) => (e.tempo && e.tempo !== d.exercises[i].tempo ? Object.assign({}, e, { sets: e.sets + ' @ ' + e.tempo }) : e)));
      D.weeks.forEach((w, i) => w.days.forEach((d, n) => { if (d.exercises) out.push({ week: i + 1, id: f, n: n + 1, day: d.session, groups: byTag(day(d)) }); }));
    });
    return out;
  },
  mm(level) {
    const { win } = world('mm', level, ['mc-program-version.js', 'mm-data.js', 'mc-log-read.js', 'mc-pm-data.js', 'mc-program-progress.js', 'mm-revision.js'].concat(style ? ['mc-style.js'] : [])), out = [];
    win.MC_MM_REVISION.apply(win.MM_DATA);
    Object.keys(win.MM_DATA.PROGRAMS).forEach((id) => win.MM_DATA.PROGRAMS[id].days.forEach((d, n) => { if (d.exercises) d.exercises[0].w.forEach((_, w) => { const list = !style || level === 'novice' ? d.exercises : win.MC_MM_REVISION.styled(d.exercises, w, win.MC_STYLE.get('mm', id[1]), win.MC_STYLE);
      out.push({ week: w + 1, id, n: n + 1, day: d.session, groups: byTag(list.map((e) => Object.assign({ name: e.name }, e.w[w], { tag: /SET$/.test(e.w[w].tag || e.tag || '') && /TRI|SUPER/.test(e.w[w].tag || e.tag) ? e.w[w].tag || e.tag : '' }))) }); }); }));
    return out;
  },
  pmc(level) {
    const { win } = world('pmc', level, ['mc-program-version.js', 'pmc-s7-data.js', 'pmc-data.js', 'mc-log-read.js', 'pmc-revision.js'].concat(style ? ['mc-style.js'] : [])), D = win.MC_PMC_DATA, out = [];
    const week = (id, w) => { const l = D.getWeekData(D.splits[id], w).exercises; return style ? win.MC_PMC_REVISION.styled(l, win.MC_STYLE.get('pmc', id[5]), win.MC_STYLE) : l; };
    Object.keys(D.splits).filter((id) => D.splits[id].type === 'standard').forEach((id) => range(4).forEach((w) =>
      out.push({ week: w, id, day: id, groups: pairs(week(id, w).filter((e) => e.name !== 'Walking Lunges')) })));   // lunges are optional
    // Forearms & Core and Abs / Calves / Forearms are plain lists, the same every week.
    Object.keys(D.splits).filter((id) => D.splits[id].type === 'blocks' && D.splits[id].data.length).forEach((id) =>
      out.push({ week: 1, id, day: id, groups: D.splits[id].data.map((e) => ({ kind: 'single', rest: '', lifts: [pick(e)] })) }));
    out.push({ week: 1, id: 'split7', day: 'giant sets', groups: win.PMC_S7.giants.map((g) => ({ kind: 'giant', rest: g.rest || '2 min', rounds: win.PMC_S7.rounds,
      lifts: g.exercises.map((e) => ({ name: e.name, sets: e.sets || win.PMC_S7.rounds + '×' + (e.reps || '15'), note: e.note || '' })) })) });
    return out;
  },
  hv(level) {
    const W = literal('hv-block.html', 'WEEKS', ']'), M = literal('hv-block.html', 'WEEK_META', ']'), out = [];
    const { win } = world('hv', level, ['mc-program-version.js', 'hv-revision.js'].concat(style ? ['mc-style.js'] : [])), R = win.MC_HV_REVISION, S = win.MC_STYLE;
    R.apply(W, M);
    const day = (d) => (!style ? d.exercises : R.styled(d.exercises, S.get('hv'), S).map((e) => (e.tempo ? Object.assign({}, e, { sets: e.sets + ' @ ' + e.tempo }) : e)));
    W.forEach((w, i) => w.days.forEach((d, n) => { if (d.exercises) out.push({ week: i + 1, id: 'hv', n: n + 1, day: d.session, groups: byTag(day(d)) }); }));
    return out;
  },
  btl(level) {
    const out = [];
    const B = require('../btl-data.js'), S = style && world('btl', level, ['mc-style.js']).win.MC_STYLE;
    B.weeks(level).forEach((w, i) => w.days.forEach((d, n) => { if (d.exercises) out.push({ week: i + 1, id: 'btl', n: n + 1, day: d.session, groups: byTag(style ? B.styled(d.exercises, i + 1, S.get('btl'), S) : d.exercises) }); }));
    return out;
  }
};
const load = (prog, level) => LOAD[prog](level);
// The owner's Original, for the programs that lay their updates over the page's data.
function loadOriginal(prog) { original = true; try { return load(prog, 'expert'); } finally { original = false; } }
// The same program in a training style (mc-style.js).
function loadStyle(prog, level, s) { style = s; try { return load(prog, level); } finally { style = ''; } }

// How long a day takes, by estimate: 3 seconds a rep unless a tempo says otherwise, the
// written rest, 2 minutes to set up each block and a 7-minute warm-up.
const SL = require('../mc-setlog.js');
function work(l) {
  const t = /@ (\d)-(\d)-(\d)/.exec(l.sets), per = t ? +t[1] + +t[2] + +t[3] : 3, each = /each/.test(l.sets) ? 2 : 1;
  const s = l.sets.replace(/ @ [\d-]+/, ''), d = SL.parseDrop(l.name, s), core = SL.stripDrop(s), n = SL.setCount(core);
  if (/ladder/.test(s)) { const top = +/(\d+)\D*$/.exec(s)[1]; return { n: 1, secs: top * (top + 1) / 2 * per }; }
  let secs = 0;
  for (let i = 0; i < n; i++) { const r = String(SL.repFor(core, i)); secs += (parseInt(r, 10) || 15) * (/sec/.test(s) ? 1 : per) * each; }
  if (d.is) d.drops.forEach((r) => { secs += 15 + (parseInt(r, 10) || 12) * 3 * each; });
  return { n, secs };
}
const rest = (r) => (parseInt(r, 10) || 0) * (/min/.test(r) ? 60 : 1);
function minutes(d) {
  return d.groups.reduce((t, g) => {
    const x = g.lifts.map(work), n = Math.max(...x.map((y) => y.n));
    return t + 120 + (n - 1) * rest(g.rest) + n * (g.lifts.length - 1) * 10 + x.reduce((a, y) => a + y.secs, 0);
  }, 7 * 60) / 60;
}
module.exports = { load, loadOriginal, loadStyle, minutes, LEVELS, secs: rest };
if (require.main === module) load(process.argv[2], process.argv[3]).forEach((d) => {
  console.log(d.id + ' w' + d.week + ' ' + d.day);
  d.groups.forEach((g) => console.log('  ' + g.kind + ' [' + g.rest + '] ' + g.lifts.map((l) => l.name + ' ' + l.sets).join(' + ')));
});
