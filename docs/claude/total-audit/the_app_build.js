#!/usr/bin/env node
'use strict';
/* the_app_build.js: writes THE-APP.md from THE-APP.template.md and inventory.json, so no total
   or table in it is typed by hand. {{n:<total>}} is a total; {{t:<name>}} is a table below.
     node docs/claude/total-audit/the_app_build.js */
const fs = require('fs'), D = __dirname + '/', I = JSON.parse(fs.readFileSync(D + 'inventory.json', 'utf8'));
const num = (n) => n.toLocaleString('en-US'), row = (a) => '| ' + a.map((x) => String(x == null ? '' : x).replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ') + ' |', table = (h, rows) => [row(h), row(h.map(() => '---'))].concat(rows.map(row)).join('\n');
const LV = ['novice', 'advanced', 'expert', 'original'], tot = Object.fromEntries(I.totals.map((t) => [t.what, t.n])), plain = (h) => String(h || '').replace(/<[^>]+>/g, '');
const vs = (id) => I.versions.filter((v) => v[0] === id), dayCount = (l) => new Set(l.map((v) => [v[3], v[4], v[5]].join('|'))).size;
const col = Object.fromEntries((I.colors || []).map((c) => [c.id, c])), use = {}; I.versions.forEach((v) => { const seen = new Set(); I.workouts[v[7]].forEach((g) => g[3].forEach((l) => (I.lifts[l][3] || []).forEach((b) => seen.add(b)))); seen.forEach((b) => { (use[b] = use[b] || { n: 0, p: new Set() }).n++; use[b].p.add(v[0]); }); });
const tables = {
  totals: () => table(['What', 'How many', 'How it was counted'], I.totals.map((t) => [t.what, num(t.n), t.how])),
  programs: () => table(['Program', 'As the app describes it', 'Splits or blocks', 'Kind'], I.programs.map((p) => [p.name, p.meta, (p.splits || []).join(', '), p.tier === 'flagship' ? 'Yours' : 'Licensed, stripped from the public Rolodex build'])),
  flagships: () => table(['Program', 'Novice days', 'Advanced days', 'Expert days', 'Original days', 'Longest block, weeks', 'Versions as written', 'Versions in training styles'], I.programs.filter((p) => p.tier === 'flagship').map((p) => { const v = vs(p.id), w = v.filter((x) => x[2] === 'written'); return [p.name].concat(LV.map((l) => dayCount(w.filter((x) => x[1] === l)) || 'none'), Math.max(...w.map((x) => +x[6])), num(w.length), num(v.length - w.length)); })),
  licensed: () => table(['Program', 'Pages with workouts', 'Workout lists'], I.programs.filter((p) => p.tier !== 'flagship').map((p) => { const w = I.licensed.filter((x) => x.program === p.id && x.sections.some((s) => s.lifts.length)); return [p.name, new Set(w.map((x) => x.page)).size, w.length]; })),
  badges: () => table(['Badge', 'On screen', 'Dark', 'Light', 'Flagship versions that show it', 'Programs'], I.badges.filter((b) => /^tb-/.test(b.id)).map((b) => { const u = use[b.id], c = col[b.id] || {}; return ['`' + b.id + '`', b.label || I.programs && ({ 'tb-midset': '💪 Mid Set', 'tb-highrep': '🔥 High Rep', 'tb-highset': '⚡ High Set' })[b.id] || 'custom workouts only', c.dark || '', c.light || '', u ? num(u.n) : 0, u ? [...u.p].join(', ') : '']; })),
  settypes: () => table(['Set type', 'Dark', 'Light'], (I.colors || []).filter((c) => /:/.test(c.id)).map((c) => [c.id, c.darkUnstyled ? 'no colour of its own' : c.dark, c.lightUnstyled ? 'no colour of its own' : c.light])),
  shared: () => table(['Theme', 'Color', 'Used for'], (I.sharedColors || []).map((c) => [c.theme, c.color, c.shared.join(', ')])),
  conditioning: () => table(['Routine', 'Kind', 'What it is', 'What a best means'], I.conditioning.flatMap((c) => c.routines || []).map((r) => [r.name, r.kind || '', plain(r.meta), r.best || 'none'])),
  functions: () => table(['Server function', 'Needs a signed-in person', 'Called from'], I.functions.map((f) => [f.name, f.verify_jwt, (f.calledFrom || []).join(', ') || 'nothing in the app'])),
  automations: () => table(['Automation', 'When it runs'], I.automations.workflows.map((w) => ['GitHub: ' + (w.name || w.file), w.triggers.join(', ') + (w.crons.length ? ' (UTC: ' + w.crons.join('; ') + ')' : '')]).concat(I.automations.databaseCrons.map((c) => ['Database: ' + (c.name || JSON.stringify(c)), c.schedule || '']), I.automations.agents.map((a) => ['Claude: ' + a.name, a.when + '. ' + a.does]))),
};
let md = fs.readFileSync(D + 'THE-APP.template.md', 'utf8'); const bad = [];
md = md.replace(/\{\{(n|t):([^}]+)\}\}/g, (m, k, name) => { if (k === 'n' && name in tot) return num(tot[name]); if (k === 't' && tables[name]) return tables[name](); bad.push(m); return m; });
if (bad.length) { console.error('unknown: ' + bad.join(' ')); process.exit(1); }
fs.writeFileSync(D + 'THE-APP.md', md); console.log('THE-APP.md', md.length, 'characters');
