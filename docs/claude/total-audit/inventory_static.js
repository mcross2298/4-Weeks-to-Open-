#!/usr/bin/env node
'use strict';
/* inventory_static.js: the part of the inventory that is read from source, no browser.
     node docs/claude/total-audit/inventory_static.js <repo> <out dir>
   Writes programs.json (every version of every workout) and app.json (pages, modules,
   storage, functions, automations). Nothing here is typed by hand: a page or module this
   cannot place shows up in `orphans`, not in silence. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const R = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || '.');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const git = (...a) => execFileSync('git', ['-C', R, ...a], { encoding: 'utf8' }).split('\n').filter(Boolean);
const save = (f, o) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(o, null, 1) + '\n');
const hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 12);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');

// ---- programs -------------------------------------------------------------
const pmw = { localStorage: { getItem: () => null, setItem() {} } }; pmw.window = pmw;
vm.runInNewContext(read('mc-pm-data.js'), pmw);
const PM = pmw.MC_PM_DATA;
// level-programs.js leaves Project Muscle Confusion's optional Walking Lunges out; the app shows them, so load it without that filter.
const L = (() => {
  const file = path.join(R, 'tools/level-programs.js'), src = fs.readFileSync(file, 'utf8'), cut = ".filter((e) => e.name !== 'Walking Lunges')";
  if (src.split(cut).length !== 2) throw new Error('level-programs.js no longer drops Walking Lunges this way: check this loader');
  const m = { exports: {} }; new Function('require', 'module', 'exports', '__dirname', '__filename', src.replace(/^#!.*/, '').replace(cut, ''))(require('module').createRequire(file), m, m.exports, path.dirname(file), file); return m.exports;
})();
require(path.join(R, 'mc-style.js')); const S = globalThis.MC_STYLE;
const contents = {}, versions = [];
function add(program, level, style, d) {
  const groups = d.groups.map((g) => ({ kind: g.kind, rest: g.rest || '', rounds: g.rounds, lifts: g.lifts.map((l) => ({ name: l.name, sets: l.sets, note: l.note || '', badges: (l.badges || []).map((b) => (typeof b === 'string' ? b : b.id || b.c || b.cls || JSON.stringify(b))) })) }));
  // tools/level-programs.js reports 90 s for a superset that states no rest; the page shows 2 minutes
  // (checked on screen 2026-12-30: cat-strength, mc-s1-*, pmc-workout). The screen is what counts here.
  if (style === 'written' && (program === 'ss' || level === 'original' && (program === 'mc' || program === 'pmc'))) groups.forEach((g) => { if (g.kind === 'superset' && g.rest === '90 sec') { g.rest = '120 sec'; g.restUnstated = true; } });
  const h = hash(groups); contents[h] = groups;
  versions.push({ program, split: d.id, day: d.day, n: d.n, week: d.week, level, style, content: h });
}
for (const p of Object.keys(L.LEVELS)) {
  for (const l of L.LEVELS[p]) {
    L.load(p, l).forEach((d) => add(p, l, 'written', d));
    if (l !== 'novice') S.ORDER.slice(1).filter((s) => s !== S.PROGRAMS[p].without).forEach((s) => L.loadStyle(p, l, s).forEach((d) => add(p, l, s, d)));
  }
  if (p !== 'btl') L.loadOriginal(p).forEach((d) => add(p, 'original', 'written', d));
}

// Pages that hold their workouts as a literal: the licensed programs.
function literal(src) {
  const m = /(?:const|var)\s+(?:DATA|WORKOUTS|PROGRAM|PAGE_EXERCISES)\s*=\s*/.exec(src);
  if (!m) return null;
  const from = m.index + m[0].length;
  for (let to = src.indexOf(';', from); to > 0; to = src.indexOf(';', to + 1)) { try { return vm.runInNewContext('(' + src.slice(from, to) + ')'); } catch (e) { /* not the end */ } }
  return null;
}
const isLift = (x) => x && typeof x === 'object' && typeof x.name === 'string' && (x.sets !== undefined || x.scheme !== undefined);
function walk(v, name, out) {
  if (!v || typeof v !== 'object') return out;
  if (Array.isArray(v)) { if (v.some(isLift)) out.push({ name, sections: [{ label: '', lifts: v }] }); else v.forEach((x, i) => walk(x, name + '[' + i + ']', out)); return out; }
  const t = v.session || v.title || v.name || v.label || '', here = [name, t].filter(Boolean).join(' > ');
  const secs = v.sections ? v.sections.map((s) => ({ label: s.label, lifts: s.exercises || [] })) : Object.keys(v).filter((k) => Array.isArray(v[k]) && v[k].some(isLift)).map((k) => ({ label: k, lifts: v[k] }));
  if (secs.length) out.push({ name: here, type: v.type, sections: secs }); else Object.keys(v).forEach((k) => walk(v[k], here, out));
  return out;
}
const manifest = JSON.parse(read('content-manifest.json')), licensed = [];
const files = git('ls-files'), root = files.filter((f) => !f.includes('/'));
const pages = root.filter((f) => /\.html$/.test(f)), js = root.filter((f) => /\.js$/.test(f)), css = root.filter((f) => /\.css$/.test(f));
const owner = {}; Object.keys(manifest.licensed).forEach((k) => manifest.licensed[k].files.forEach((f) => { owner[f] = k; }));
const unread = [];
Object.keys(owner).filter((f) => /\.html$/.test(f) && !/^cat-|instructions/.test(f)).forEach((f) => {
  const src = read(f);
  if (/ff-data\.js/.test(src)) {
    const win = {}; vm.runInNewContext(read('ff-data.js'), { window: win }); const F = win.MC_FF;
    F.days.forEach((d) => (d.kind === 'lift' ? Object.keys(F.lifts[d.id]).forEach((b) => licensed.push({ program: 'ff', page: f, name: d.name + ' block ' + b, sections: [{ label: '', lifts: F.lifts[d.id][b] }] })) : licensed.push({ program: 'ff', page: f, name: d.name, type: d.kind, sections: [] })));
    return;
  }
  const D = literal(src), list = D ? walk(D, '', []) : [];
  if (!list.length) unread.push(f);
  list.forEach((w) => licensed.push(Object.assign({ program: owner[f], page: f }, w)));
});
const C = vm.runInNewContext(read('conditioning-data.js') + '\n;CONDITIONING', { window: {} });
const cat = { window: {} }; cat.window = cat; vm.runInNewContext(read('exercise-catalog.js'), cat);
const catalogKey = Object.keys(cat).find((k) => Array.isArray(cat[k]) && cat[k].length > 400) || '';
save('programs.json', {
  programs: PM.programs.map((p) => ({ id: p.id, tier: p.tier, name: p.name, meta: p.meta, color: p.color, href: p.href, splits: p.splits, schedule: p.schedule ? { weeks: p.schedule.weeks, perWeek: p.schedule.perWeek, deloadWeeks: p.schedule.deloadWeeks, days: p.schedule.days.map((d) => ({ id: d.id, name: d.name || d.title, href: d.href })) } : null,
    levels: L.LEVELS[p.id] || [], styles: S.PROGRAMS[p.id] ? S.ORDER.filter((s) => s !== S.PROGRAMS[p.id].without) : [] })),
  badgeLabels: PM.badges, styles: S.ORDER, versions, contents, licensed, licensedUnread: unread, conditioning: C.subcategories, catalogSize: catalogKey ? cat[catalogKey].length : 0 });

// ---- pages, modules, links ------------------------------------------------
const bundles = JSON.parse(read('tools/bundles.json')).bundles;
const loads = {}, linksOut = {}, info = {};
const REF = /[A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:html|js|css|json)\b/g;
const src = {}; pages.concat(js, css).forEach((f) => { src[f] = strip(read(f)); });
pages.forEach((f) => {
  const s = src[f];
  loads[f] = [...new Set([...s.matchAll(/<script[^>]*\ssrc=["']([^"'?]+)/g)].map((m) => m[1]).concat([...s.matchAll(/<link[^>]*href=["']([^"'?]+\.css)/g)].map((m) => m[1])))];
  info[f] = { title: ((/<title>([^<]*)/.exec(s) || [])[1] || '').trim(), licensed: owner[f] || null, bytes: Buffer.byteLength(read(f)) };
});
const mentions = {}; Object.keys(src).forEach((f) => { mentions[f] = [...new Set((src[f].match(REF) || []))].filter((x) => x !== f && (src[x] !== undefined || root.includes(x))); });
const linkedBy = (t) => Object.keys(mentions).filter((f) => mentions[f].includes(t));
const progHref = JSON.stringify(PM);
const outPages = pages.map((f) => ({ file: f, title: info[f].title, licensed: info[f].licensed, bytes: info[f].bytes, redirect: (/http-equiv=["']refresh["'] content=["']0; ?url=([^"']+)/.exec(src[f]) || [])[1], loads: loads[f], mentions: mentions[f].filter((x) => /\.html$/.test(x)), mentionedBy: linkedBy(f).filter((x) => x !== 'mc-offline-prefetch.js' && x !== 'sw.js') }));
const loadedBy = (m) => { const via = Object.keys(bundles).filter((b) => bundles[b].includes(m)); return { pages: pages.filter((p) => loads[p].includes(m) || via.some((b) => loads[p].includes(b))).length, bundle: via[0] || null, dynamic: Object.keys(src).filter((f) => f !== m && (f !== 'sw.js' || /importScripts/.test(src[f]) && new RegExp('importScripts\\([^)]*' + m.replace(/\./g, '\\.')).test(src[f])) && !loads[f] && !bundles[f] && mentions[f].includes(m)).concat(pages.filter((p) => !loads[p].includes(m) && mentions[p].includes(m))) }; };
const modules = js.concat(css).map((f) => { const h = /\/\*+([\s\S]*?)\*\//.exec(read(f)); return Object.assign({ file: f, about: h ? h[1].replace(/[\s*=-]*\n[\s*]*/g, ' ').trim().slice(0, 220) : '' }, loadedBy(f)); });

// ---- storage ---------------------------------------------------------------
const reg = JSON.parse(read('store-registry.json')), used = {};
Object.keys(src).filter((f) => !bundles[f]).forEach((f) => (src[f].match(/\b(?:mc|hv|pmc|ks|mm|ss|btl|ff)_[a-z0-9_]+/g) || []).forEach((k) => { (used[k] = used[k] || new Set()).add(f); }));
const storage = Object.keys(reg.stores).map((k) => Object.assign({ key: k }, reg.stores[k], { usedBy: [...(used[k] || [])] }));

// ---- badges and set-type styles --------------------------------------------
const allSrc = Object.keys(src).filter((f) => !bundles[f]);
const cls = (re) => { const o = {}; allSrc.forEach((f) => (src[f].match(re) || []).forEach((k) => { (o[k] = o[k] || { css: new Set(), used: new Set() }); const styled = new RegExp('\\.' + k + '(?![\\w-])').test(src[f]), plain = new RegExp('(?<![.\\w-])' + k + '(?![\\w-])').test(src[f]); if (styled) o[k].css.add(f); if (plain) o[k].used.add(f); })); return Object.keys(o).sort().map((k) => ({ id: k, label: (PM.badges.card[k] || PM.badges.legend[k] || null), styledIn: [...o[k].css], usedIn: [...o[k].used] })); };
const badges = cls(/\b(?:tb|lb)-[a-z0-9]+\b/g);
const data = {}; Object.values(contents).forEach((g) => g.forEach((x) => x.lifts.forEach((l) => l.badges.forEach((b) => { data[b] = (data[b] || 0) + 1; }))));

// ---- automations ------------------------------------------------------------
const wf = files.filter((f) => /^\.github\/workflows\/.*\.yml$/.test(f)).map((f) => { const s = read(f), on = /^on:\s*\n([\s\S]*?)^\S/m.exec(s) || /^on:(.*)$/m.exec(s); return { file: f, name: (/^name:\s*(.*)$/m.exec(s) || [])[1], triggers: [...new Set((on ? on[1] : '').match(/^\s{2}([a-z_]+):/gm) || [])].map((x) => x.trim().replace(':', '')), crons: (s.match(/cron:\s*['"][^'"]+/g) || []).map((x) => x.replace(/cron:\s*['"]/, '')), jobs: (s.slice(s.search(/^jobs:/m)).match(/^  ([a-zA-Z0-9_-]+):\s*$/gm) || []).map((x) => x.trim().replace(':', '')) }; });
const sql = files.filter((f) => /^supabase\/.*\.sql$/.test(f)), toml = read('supabase/config.toml');
const crons = sql.filter((f) => /cron\.schedule\(/.test(read(f).replace(/--.*$/gm, ''))).map((f) => ({ file: f, job: (/cron\.schedule\(\s*'([^']+)',\s*'([^']+)'/.exec(read(f)) || []).slice(1, 3) }));
const triggers = sql.flatMap((f) => [...read(f).replace(/--.*$/gm, '').matchAll(/create\s+(?:or\s+replace\s+)?trigger\s+(\w+)[\s\S]{0,120}?\bon\s+([\w.]+)/gi)].map((m) => ({ file: f, trigger: m[1], table: m[2] })));
const fnNames = [...new Set(files.filter((f) => /^supabase\/functions\/[^/]+\//.test(f)).map((f) => f.split('/')[2]))];
const others = files.filter((f) => /\.(ya?ml|sql|ts|js|html)$/.test(f) && !/^GO_LIVE|^docs\/|\.md$/.test(f));
const functions = fnNames.map((n) => ({ name: n, verify_jwt: (new RegExp('\\[functions\\.' + n + '\\][^\\[]*?verify_jwt\\s*=\\s*(\\w+)').exec(toml) || [])[1] || 'unset', calledFrom: others.filter((f) => !f.startsWith('supabase/functions/' + n + '/') && (!/^tools\//.test(f) || f === 'tools/field-reports-sync.js') && !bundles[f] && new RegExp("(functions/v1/|invoke\\(['\"]|FN[A-Z_]*\\s*=\\s*['\"])" + n + '(?![\\w-])').test(read(f))) }));

// ---- orphans ----------------------------------------------------------------
const known = new Set(Object.keys(reg.stores)), pref = Object.keys(reg.prefixes);
const orphans = {
  pagesNothingMentions: outPages.filter((p) => !p.mentionedBy.length && !p.redirect && !progHref.includes(p.file) && p.file !== 'index.html').map((p) => p.file),
  modulesNothingLoads: modules.filter((m) => !m.pages && !m.dynamic.length).map((m) => m.file),
  badgesUsedWithNoStyle: badges.filter((b) => b.usedIn.length && !b.styledIn.length).map((b) => b.id),
  badgesStyledNeverUsed: badges.filter((b) => b.styledIn.length && !b.usedIn.length).map((b) => b.id),
  badgesInWorkoutsWithNoLabel: Object.keys(data).filter((b) => !PM.badges.card[b]),
  labelsNoWorkoutUses: Object.keys(PM.badges.card).filter((b) => !data[b] && !badges.some((x) => x.id === b && x.usedIn.filter((f) => f !== 'mc-pm-data.js').length)),
  storesNothingUses: storage.filter((s) => !s.usedBy.length).map((s) => s.key),
  functionsNothingCalls: functions.filter((f) => !f.calledFrom.length).map((f) => f.name) };
save('app.json', { commit: git('rev-parse', 'HEAD')[0], pages: outPages, modules, storage, prefixes: reg.prefixes, badges, badgeUseInFlagships: data, workflows: wf, databaseCrons: crons, databaseTriggers: triggers, functions, bundles, orphans });
const byProg = {}; versions.forEach((v) => { const b = byProg[v.program] = byProg[v.program] || { versions: 0, c: new Set(), locked: 0 }; b.versions++; b.c.add(v.content); if (v.style === 'written') b.locked++; });
console.log(Object.fromEntries(Object.entries(byProg).map(([k, b]) => [k, [b.versions, b.c.size, b.locked]])), { versions: versions.length, distinct: Object.keys(contents).length, licensed: licensed.length, unread, pages: pages.length, js: js.length, css: css.length, stores: storage.length, badges: badges.length, catalogKey, cat: catalogKey && cat[catalogKey].length });
console.log(JSON.stringify(orphans, null, 1)); console.log(data);
console.log(functions.map((f) => [f.name, f.verify_jwt, f.calledFrom.join()]).join('\n')); console.log(JSON.stringify(wf.map((w) => [w.file.split('/')[2], w.triggers, w.crons, w.jobs.length]))); console.log(crons, triggers);
