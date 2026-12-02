#!/usr/bin/env node
// The browser gates run as parallel shards: tools/ci-browser-gates.sh defines
// them, .github/workflows/verify.yml's matrices run them. Moving a gate is
// how a sharded suite loses one without anyone noticing (a shard defined but
// never put in a matrix still "exists" and never runs), so this fails when:
//   - a shard the script lists is missing from verify.yml's matrices, or the
//     matrices name one the script does not list;
//   - a listed shard has no shard_<name> function, or no dispatcher entry;
//   - a gate file a shard runs does not exist;
//   - a full-tree gate runs in two shards (one copy is waste, and the next
//     rebalance tends to delete the wrong one).
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const sh = fs.readFileSync(path.join(root, 'tools/ci-browser-gates.sh'), 'utf8');
const yml = fs.readFileSync(path.join(root, '.github/workflows/verify.yml'), 'utf8');
const errors = [];

const listVar = (name) => {
  const m = sh.match(new RegExp('^' + name + '="([^"]*)"', 'm'));
  if (!m) { errors.push(`ci-browser-gates.sh: no ${name}="..." line`); return []; }
  return m[1].split(/\s+/).filter(Boolean);
};
const full = listVar('SHARDS');
const mini = listVar('MIN_SHARDS');
const listed = [...full, ...mini];

const inMatrix = [];
for (const m of yml.matchAll(/^\s+shard:\s*\[([^\]]*)\]/gm)) {
  inMatrix.push(...m[1].split(',').map((s) => s.trim()).filter(Boolean));
}
for (const s of listed) if (!inMatrix.includes(s)) errors.push(`shard "${s}" is defined in ci-browser-gates.sh but no verify.yml matrix runs it`);
for (const s of inMatrix) if (!listed.includes(s)) errors.push(`verify.yml's matrix names shard "${s}", which ci-browser-gates.sh does not list`);

const caseLine = (sh.match(/^\s*([a-z|-]+)\)\s*"shard_\$1"/m) || [])[1] || '';
const dispatch = caseLine.split('|');

const bodyOf = (s) => {
  const start = sh.indexOf(`shard_${s}() {`);
  if (start < 0) return null;
  const end = sh.indexOf('\n}\n', start);
  return sh.slice(start, end);
};

const seen = new Map();
for (const s of listed) {
  if (!dispatch.includes(s)) errors.push(`shard "${s}" is missing from the script's case dispatcher`);
  const body = bodyOf(s);
  if (body == null) { errors.push(`shard "${s}" has no shard_${s}() function`); continue; }
  const code = body.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  const files = [...code.matchAll(/((?:tools|GO_LIVE)\/[\w./-]+\.js)(?![\w.])/g)].map((m) => m[1]);
  if (!files.length) errors.push(`shard "${s}" runs no gate`);
  for (const f of new Set(files)) {
    if (!fs.existsSync(path.join(root, f))) errors.push(`shard "${s}" runs ${f}, which does not exist`);
    if (full.includes(s)) {
      if (seen.has(f)) errors.push(`${f} runs in both "${seen.get(f)}" and "${s}"`);
      else seen.set(f, s);
    }
  }
}

if (errors.length) {
  console.error('check-ci-shards: FAIL\n  ' + errors.join('\n  '));
  process.exit(1);
}
console.log(`check-ci-shards: OK — ${full.length} full-tree shards (${seen.size} gates, each once), ${mini.length} minified shards, all in verify.yml's matrices`);
