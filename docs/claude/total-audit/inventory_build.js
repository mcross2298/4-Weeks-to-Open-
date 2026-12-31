#!/usr/bin/env node
'use strict';
/* inventory_build.js: joins the static and crawled halves into inventory.json, with every
   total and the query behind it.
     node docs/claude/total-audit/inventory_build.js <work dir> <inventory.json>
   <work dir> holds programs.json, app.json (inventory_static.js), crawl*.json
   (inventory_crawl.js), colors.json (inventory_colors.js) and agents.json (the scheduled Claude tasks, read from the account). */
const fs = require('fs'), path = require('path');
const [D, OUT] = process.argv.slice(2), j = (f) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const P = j('programs.json'), A = j('app.json'), crawl = {};
fs.readdirSync(D).filter((f) => /^crawl\d*\.json$/.test(f)).forEach((f) => Object.assign(crawl, j(f).pages));
const C = fs.existsSync(path.join(D, 'colors.json')) ? j('colors.json') : { colors: [], shared: [] };
const agents = fs.existsSync(path.join(D, 'agents.json')) ? j('agents.json') : [];
// Lifts and workouts are stored once and pointed at by number.
const lifts = [], li = {}, workouts = [], wi = {};
const lift = (l) => { const r = [l.name, l.sets, l.note, l.badges], k = JSON.stringify(r); if (!(k in li)) { li[k] = lifts.length; lifts.push(r); } return li[k]; };
const versions = P.versions.map((v) => { if (!(v.content in wi)) { wi[v.content] = workouts.length; workouts.push(P.contents[v.content].map((g) => [g.kind, g.rest, g.rounds || 0, g.lifts.map(lift)])); } return [v.program, v.level, v.style, v.split, v.day, v.n || 0, v.week, wi[v.content]]; });
const uniq = (a) => [...new Set(a)], T = [], total = (what, n, how) => T.push({ what, n, how });
const written = versions.filter((v) => v[2] === 'written'), flagshipLifts = uniq(lifts.map((l) => l[0].toLowerCase()));
const licLifts = P.licensed.flatMap((w) => w.sections.flatMap((s) => s.lifts)), routines = P.conditioning.flatMap((c) => (c.routines || []).map((r) => Object.assign({ group: c.name }, r)));
const bare = (w) => JSON.stringify(workouts[w].map((g) => [g[0], g[1], g[2], g[3].map((i) => lifts[i].slice(0, 3))]));
const day = (v) => [v[0], v[3], v[4], v[5]].join('|');
total('programs', P.programs.length, 'MC_PM_DATA.programs.length in mc-pm-data.js');
total('flagship programs', P.programs.filter((p) => p.tier === 'flagship').length, "programs with tier 'flagship'");
total('licensed programs', P.programs.filter((p) => p.tier !== 'flagship').length, "programs with any other tier");
total('flagship training days at Expert', uniq(versions.filter((v) => v[1] === 'expert' && v[2] === 'written').map(day)).length, 'distinct program + split + day at level expert, as written, whatever the week');
total('flagship workout versions, as written', written.length, "versions whose style is 'written' (every level, week and the owner's Original)");
total('flagship workout versions, training styles', versions.length - written.length, "versions whose style is not 'written'");
total('flagship workout versions, all', versions.length, 'versions.length');
total('distinct flagship workouts, all', uniq(versions.map((v) => bare(v[7]))).length, 'distinct lifts, order, sets, rest and notes over all versions, badges ignored');
total('distinct flagship workouts, as written', uniq(written.map((v) => bare(v[7]))).length, 'the same over as-written versions');
total('licensed workout lists', P.licensed.filter((w) => w.sections.some((s) => s.lifts.length)).length, 'workout literals with at least one lift on the licensed pages');
total('conditioning routines', routines.length, "routines in conditioning-data.js");
total('conditioning reference moves', P.conditioning.reduce((n, c) => n + (c.exercises || []).length, 0), "exercises in conditioning-data.js");
total('exercises in the library', P.catalogSize, 'EXERCISES.length in exercise-catalog.js');
total('distinct flagship lift names', flagshipLifts.length, 'distinct names over all versions, case ignored');
total('distinct licensed lift names', uniq(licLifts.map((l) => String(l.name).toLowerCase())).length, 'distinct names on the licensed pages, case ignored');
const dc = A.pages.filter((p) => /\.dc\.html$/.test(p.file)).length, redirects = A.pages.filter((p) => p.redirect).length;
total('pages', A.pages.length, "git ls-files '*.html' at the root");
total('pages an athlete can use', A.pages.length - dc - redirects, 'the same, less ' + dc + ' design comps the deploy strips and ' + redirects + ' redirect stubs');
let ck = 0, cs = 0, tapped = 0; const all = [];
Object.keys(crawl).forEach((pg) => crawl[pg].controls.forEach((c) => [c].concat(c.reveals || []).forEach((x) => { ck++; cs += x.count; const d = x.did || []; if (!/^(tapped on another|link, not|takes typing|gone the second)/.test(d[0] || '')) tapped++; all.push([pg, x, c === x ? '' : c.control]); })));
total('addresses crawled', Object.keys(crawl).length, 'keys of crawl: every page, plus workout pages opened at a workout');
total('kinds of control seen', ck, 'control kinds over all addresses, the ones a first tap reveals included; the same button on two pages counts twice');
total('controls seen', cs, 'the same, counting each repeat of a kind');
total('kinds of control tapped', tapped, 'kinds actually tapped; the rest were tapped on another page, take typing, are plain links in a list, or did not come back');
total('distinct kinds of control', uniq(all.map((a) => a[1].kind + '|' + (a[1].act || '') + '|' + (a[1].labels ? '' : a[1].control.replace(/\d+/g, '#')))).length, 'the same kind and label counted once over the whole app');
total('JavaScript files', A.modules.filter((m) => /\.js$/.test(m.file)).length, "git ls-files '*.js' at the root");
total('stylesheets', A.modules.filter((m) => /\.css$/.test(m.file)).length, "git ls-files '*.css' at the root");
total('storage keys', A.storage.length, 'stores in store-registry.json'); total('storage keys that sync', A.storage.filter((s) => s.sync).length, 'stores with a sync rule');
total('badge classes', A.badges.filter((b) => /^tb-/.test(b.id)).length, 'tb-* class names in root html, js and css');
total('edge functions', A.functions.length, 'folders in supabase/functions');
total('GitHub workflows', A.workflows.length, '.github/workflows/*.yml'); total('workflow schedules', A.workflows.reduce((n, w) => n + w.crons.length, 0), 'cron lines in those files');
total('database schedules', A.databaseCrons.length, 'cron.schedule() calls in supabase/*.sql'); total('scheduled Claude agents for this app', agents.length, 'agents.json, read from the account on 2026-12-30');
const nothing = all.filter((a) => (a[1].did || [])[0] === 'nothing seen').map((a) => [a[0], a[2], a[1].control, a[1].kind]);
const covered = all.filter((a) => ['covered', 'not tappable'].includes((a[1].did || [])[0])).map((a) => [a[0], a[2], a[1].control, a[1].kind, a[1].did[0]]);
const errors = Object.keys(crawl).filter((p) => crawl[p].errors.length || crawl[p].failed).map((p) => [p, crawl[p].errors, crawl[p].failed]);
const names = new Set(A.pages.map((p) => p.file)), dead = [];
all.forEach((a) => { const h = (a[1].href || '').split(/[?#]/)[0]; if (h && !/^(https?:|mailto:|javascript:)/.test(h) && !names.has(h.replace(/^\.?\//, '')) && h !== './') dead.push([a[0], a[1].control, a[1].href]); });
const sections = { about: { commit: A.commit, made_by: 'inventory_static.js, inventory_crawl.js, inventory_build.js in this folder', read: 'versions = [program, level, style, split, day, day number, week, workout]; workouts[n] = [[kind, rest, rounds, [lift numbers]]]; lifts[n] = [name, sets, note, badges]' },
  totals: T, programs: P.programs, styles: P.styles, badgeLabels: P.badgeLabels, badges: A.badges, colors: C.colors, sharedColors: C.shared, licensed: P.licensed, conditioning: P.conditioning, pages: A.pages, controls: crawl, storage: A.storage, storagePrefixes: A.prefixes, modules: A.modules, bundles: A.bundles, functions: A.functions,
  automations: { workflows: A.workflows, databaseCrons: A.databaseCrons, databaseTriggers: A.databaseTriggers, agents }, orphans: Object.assign({}, A.orphans, { controlsThatDidNothing: nothing, controlsNotReachable: covered, pagesWithErrors: errors, linksToNoPage: dead }), lifts, workouts, versions };
// One record a line: a change to one lift is one changed line.
const line = (k, v) => JSON.stringify(k) + ':' + (Array.isArray(v) ? '[\n' + v.map((x) => JSON.stringify(x)).join(',\n') + '\n]' : v && typeof v === 'object' ? '{\n' + Object.keys(v).map((q) => JSON.stringify(q) + ':' + JSON.stringify(v[q])).join(',\n') + '\n}' : JSON.stringify(v));
fs.writeFileSync(OUT, '{\n' + Object.keys(sections).map((k) => line(k, sections[k])).join(',\n') + '\n}\n'); JSON.parse(fs.readFileSync(OUT, 'utf8'));
T.forEach((t) => console.log(String(t.n).padStart(6), t.what)); console.log({ nothing: nothing.length, covered: covered.length, errors: errors.length, dead: dead.length, bytes: fs.statSync(OUT).size });
