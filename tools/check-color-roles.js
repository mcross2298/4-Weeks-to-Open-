#!/usr/bin/env node
'use strict';
/* ==========================================================================
   check-color-roles.js — a number is ink, never identity or action colour
   --------------------------------------------------------------------------
   UX improvement #4 (docs/ux-review/UX-IMPROVEMENTS.md) gave colour three
   jobs and the owner chose the hybrid rule:
     identity = a program's own colour (mc-pm-data.js), for marks ABOUT the
                program: the card edge, rail tile, chip, current-program glow;
     action   = the accent / gold, for the one primary control and the
                current tab;
     status   = success / amber / danger, the same in every palette.
   A FIGURE (a set count, a weight, a stat, kcal) is data. Painting it in the
   program's colour or the accent makes it read as a control or as program
   chrome, and under program-adaptive accents (mc-theme.js) the same number
   changed colour with the program you had pinned. #464 fixed Stats and
   History by hand; nothing stopped the next page doing it again.

   This is a SOURCE check, for the reason check-topbar-inset.js gives: a
   number in the wrong colour renders, throws nothing and reads as
   deliberate. It reads every tracked .css file and every <style> block in a
   tracked .html file, and counts rules that
     (a) select a figure: the LAST compound of a selector carries a class
         whose name marks a number (stat-v, -num, -val, -figure, -weight,
         tonnage, -volume, -kcal, -reps), and
     (b) set `color` to an identity or action value: the accent, gold, a
         program-colour variable, or one of mc-pm-data.js's program hexes.
   Timers and rest countdowns are status, not data, and are exempt by name.

   It is a RATCHET, like check-design-tokens.js: the tree already holds such
   rules, and failing all of them on day one would only get the gate turned
   off. tools/color-role-budget.json pins today's count; the number may only
   go down. `--verbose` lists every hit; `--update` re-seeds the budget, and
   is only for a deliberate decrease.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BUDGET = path.join(__dirname, 'color-role-budget.json');
const args = process.argv.slice(2);
const VERBOSE = args.includes('--verbose');
const UPDATE = args.includes('--update');

// A class that names a figure.
const DATA_CLASS = /\.[\w-]*(?:stat-v\b|stat-val|stat-num|-num\b|-val\b|-value\b|-figure|-weight|tonnage|-volume|-kcal|-reps\b)[\w-]*/i;
// Status readouts that legitimately take a status/accent colour, and ordinal
// MARKERS (an exercise's, day's or section's position number), which label a
// row rather than measure anything and so are chrome, not data.
const EXEMPT_CLASS = /timer|rest|countdown|clock|elapsed|interval|round|\.(?:ex|sec|dl|step|idx|day|pos)-num\b/i;

function programHexes() {
  const src = fs.readFileSync(path.join(ROOT, 'mc-pm-data.js'), 'utf8');
  const out = new Set();
  const re = /\bcolor:\s*'(#[0-9a-f]{6})'/gi;
  let m;
  while ((m = re.exec(src))) out.add(m[1].toLowerCase());
  return out;
}
const PROG_HEX = programHexes();
const ROLE_VAR = /var\(\s*--(?:accent|gold|o-gold|prog[\w-]*|mdh-accent|cur-c|mwb-accent|role-identity|role-action)\b/i;

function forbiddenColor(value) {
  const v = value.trim().toLowerCase();
  if (ROLE_VAR.test(v)) return true;
  const hex = v.match(/#[0-9a-f]{6}\b/);
  return !!(hex && PROG_HEX.has(hex[0]));
}

function stripComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }

function cssOf(file) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  if (file.endsWith('.css')) return stripComments(text);
  const blocks = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(text))) blocks.push(m[1]);
  return stripComments(blocks.join('\n'));
}

function hitsIn(file) {
  const css = cssOf(file);
  const hits = [];
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = rule.exec(css))) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith('@')) continue;
    const colorDecl = m[2].match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i);
    if (!colorDecl || !forbiddenColor(colorDecl[1])) continue;
    const figureSel = sel.split(',').map(s => s.trim()).filter(s => {
      const last = s.split(/[\s>+~]+/).pop() || '';
      return DATA_CLASS.test(last) && !EXEMPT_CLASS.test(last);
    });
    if (figureSel.length) hits.push(figureSel.join(', ') + '  { color: ' + colorDecl[1].trim() + ' }');
  }
  return hits;
}

const BUNDLES = new Set(['workout-core.js', 'workout-logger.js']);
const files = execSync('git ls-files "*.css" "*.html"', { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(Boolean)
  .filter(f => !f.startsWith('docs/') && !f.startsWith('GO_LIVE/') && !f.endsWith('.dc.html') && !BUNDLES.has(f));

let total = 0;
const perFile = {};
for (const f of files) {
  const h = hitsIn(f);
  if (!h.length) continue;
  perFile[f] = h;
  total += h.length;
}

if (UPDATE) {
  fs.writeFileSync(BUDGET, JSON.stringify({
    _comment: 'check-color-roles.js ratchet: rules that colour a figure with an identity or action colour. May only go down; re-seed with --update after a deliberate decrease.',
    total: total
  }, null, 2) + '\n');
  console.log('check-color-roles: budget written — ' + total + ' rule(s).');
  process.exit(0);
}

const budget = fs.existsSync(BUDGET) ? JSON.parse(fs.readFileSync(BUDGET, 'utf8')).total : 0;
if (VERBOSE || total > budget) {
  for (const f of Object.keys(perFile).sort()) {
    console.log(f);
    perFile[f].forEach(h => console.log('   ' + h));
  }
}
if (total > budget) {
  console.error('check-color-roles: FAIL — ' + total + ' rule(s) colour a figure with an identity or action colour; budget ' + budget + '.\n' +
    '  A number is ink: use the text colour (or a status colour for a state). See the header of tools/check-color-roles.js.');
  process.exit(1);
}
console.log('check-color-roles: OK — ' + total + ' rule(s) colour a figure with an identity/action colour (budget ' + budget + ')' +
  (total < budget ? '; improved, lower the budget with --update' : '') + '. ' + files.length + ' files read.');
