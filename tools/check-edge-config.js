#!/usr/bin/env node
/* check-edge-config.js — fleet audit FLEET-SB-004, B-SEC-003, B-SB-003.

   1. supabase/config.toml states verify_jwt for every function directory in
      supabase/functions/, and names no function that is not there. A missing
      entry is how a redeploy silently flips a cron function to the CLI's
      default (true) or leaves an open one open.
   2. The two anon-key functions (food, parse-food) are verify_jwt = true and
      call allowed() before doing anything, with the same allowed() block, so
      the guard cannot drift between them. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fail = 0;
const bad = (m) => { fail++; console.log('FAIL ' + m); };

const toml = fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');
const cfg = {};
let cur = null;
toml.split('\n').forEach((line) => {
  const t = line.replace(/#.*/, '').trim();
  const sec = t.match(/^\[functions\.([a-z0-9-]+)\]$/);
  if (sec) { cur = sec[1]; cfg[cur] = cfg[cur] || {}; return; }
  if (/^\[/.test(t)) { cur = null; return; }
  const kv = t.match(/^verify_jwt\s*=\s*(true|false)$/);
  if (kv && cur) cfg[cur].verify_jwt = kv[1] === 'true';
});

const fnDir = path.join(ROOT, 'supabase/functions');
const fns = fs.readdirSync(fnDir).filter((d) => !d.startsWith('_') && fs.existsSync(path.join(fnDir, d, 'index.ts')));
fns.forEach((f) => { if (!cfg[f] || typeof cfg[f].verify_jwt !== 'boolean') bad(f + ': no verify_jwt in supabase/config.toml'); });
Object.keys(cfg).forEach((f) => { if (fns.indexOf(f) < 0) bad(f + ': in supabase/config.toml but no supabase/functions/' + f + '/index.ts'); });

const blockOf = (src) => {
  const a = src.indexOf('const ANON_KEY'), b = src.indexOf('Deno.serve(');
  return a >= 0 && b > a ? src.slice(a, b).trim() : '';
};
const guarded = ['food', 'parse-food'];
const blocks = guarded.map((f) => {
  const src = fs.readFileSync(path.join(fnDir, f, 'index.ts'), 'utf8');
  if (!cfg[f] || cfg[f].verify_jwt !== true) bad(f + ': must be verify_jwt = true');
  if (!/Deno\.serve\(async \(req\) => \{\s*\n\s*if \(req\.method === "OPTIONS"\)[^\n]*\n\s*if \(!allowed\(req\.headers\)\) return/.test(src)) bad(f + ': allowed() is not the first check after OPTIONS');
  const b = blockOf(src);
  if (!/export function allowed\(/.test(b)) bad(f + ': no allowed() guard');
  return b;
});
if (blocks[0] !== blocks[1]) bad('food and parse-food carry different allowed() blocks');

console.log(fail ? '\ncheck-edge-config: ' + fail + ' problem(s)' : 'check-edge-config: OK — ' + fns.length + ' functions, each with a stated verify_jwt; the anon-key guard matches in food and parse-food');
process.exit(fail ? 1 : 0);
