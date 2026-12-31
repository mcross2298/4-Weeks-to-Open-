#!/usr/bin/env node
'use strict';
/* content-lock.js: the workouts outside the flagships cannot change by accident.
   original-lock.js does this for the seven flagships. This one holds every licensed and
   bonus workout, every conditioning workout and the conditioning exercise lists, in plain
   text, so a change shows as an ordinary before and after in the pull request.

     node tools/content-lock.js              check against tools/content-lock.txt
     node tools/content-lock.js --update     record again, and print what changed
     node tools/content-lock.js --self-test  plant changes in every page, up to 10 each, and expect every catch (--all: up to 40)

   --update is only for a change the owner approved, in the pull request that makes it.
   It says a page still says what it said. It does not say the workout is a good one. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), FILE = path.join(__dirname, 'content-lock.txt');
const disk = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LOGS = /mc-setlog\.js|workout-logger\.js/;
// Pages that log sets and are not recorded here, and why.
const ELSEWHERE = {
  flagship: /^(mc-s\d|mm-p\d|hv-block|btl-block|iron-engine|kitchen-sink|pmc-s7-giant|pmc-workout|cat-strength|cat-pmc)/,   // original-lock.js
  runner: /^(run-program|run-workout|workout-logs|cat-gainz)\.html$/   // menus and players, which hold no workout of their own
};

const isLeaf = (v) => v === null || typeof v !== 'object';
// Every value in a page's data: a line for each lift with all its fields, a heading for what holds it.
function flat(v, at, out) {
  if (isLeaf(v)) { out.push(at + ': ' + v); return out; }
  const keys = Object.keys(v), own = keys.filter((k) => isLeaf(v[k]) && v[k] !== undefined && typeof v[k] !== 'function');
  if (Array.isArray(v) && own.length === keys.length) { out.push(at + ': ' + JSON.stringify(v)); return out; }
  if (own.length) out.push(at + ': ' + own.map((k) => k + ' ' + JSON.stringify(v[k])).join(', '));
  keys.filter((k) => !isLeaf(v[k]) && typeof v[k] !== 'function').forEach((k) => flat(v[k], at ? at + ' > ' + k : k, out));
  return out;
}
// A page's workout data, read without running the page.
function data(src) {
  const re = /(?:const|var|let)\s+(DATA|WORKOUTS|PROGRAM|PAGE_EXERCISES)\s*=\s*/g, out = [];
  for (let m; (m = re.exec(src));) {
    const from = m.index + m[0].length;
    for (let to = src.indexOf(';', from); to > 0; to = src.indexOf(';', to + 1)) {
      let v; try { v = vm.runInNewContext('(' + src.slice(from, to) + ')'); } catch (e) { continue; }
      flat(v, m[1], out); break;
    }
  }
  return out;
}
const plain = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').trim();
// A conditioning workout is written in the page's words and in its script: what it says,
// and every number its timers and counters are given.
function words(src) {
  const body = src.slice(Math.max(0, src.indexOf('<body'))), scripts = [];
  const html = body.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[^>]*>([\s\S]*?)<\/script>/g, (_, s) => { scripts.push(s); return ' '; }).replace(/<style[\s\S]*?<\/style>/g, ' ');
  const out = html.split(/<\/(?:div|p|li|button|h\d|strong)>/).map(plain).filter(Boolean).map((t) => 'says: ' + t);
  scripts.forEach((s) => {
    s = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    s.split('\n').forEach((line) => {
      if (/createOscillator|frequency|gain|setTimeout|setInterval|buzz\(|style\.|\.vibrate/.test(line)) return;   // sound and looks
      const said = [...line.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map((m) => plain(m[1] || m[2] || '').replace(/^[^<]*>|<[^>]*$/g, '')).filter((t) => /[A-Za-z]{2}.* |\d/.test(t) && !/[{};]|^\.|^#|\dpx|rgba|^[MLZz][\d ]/.test(t));
      const code = line.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''");
      const nums = [...code.matchAll(/([A-Za-z_$][\w$.]*)?\s*([:=(,[?*/]|[<>]=?|===?)\s*(\d+(?:\.\d+)?)\b(?!px)/g)].filter((m) => +m[3] > 1).map((m) => (m[1] || '') + m[2] + m[3]);
      if (said.length || nums.length) out.push('script: ' + said.concat(nums).join(' | '));
    });
  });
  return out;
}

function pages(read) {
  const lic = JSON.parse(read('content-manifest.json')).licensed, out = {}, holes = [], list = {};
  const licensed = new Set(); Object.values(lic).forEach((k) => (k.files || []).forEach((f) => licensed.add(f)));
  fs.readdirSync(ROOT).filter((f) => /\.html$/.test(f)).sort().forEach((f) => {
    const src = read(f);
    if (!LOGS.test(src) || ELSEWHERE.flagship.test(f) || ELSEWHERE.runner.test(f)) return;
    if (/ff-data\.js/.test(src)) { const win = {}; vm.runInNewContext(read('ff-data.js'), { window: win }); out[f] = flat(JSON.parse(JSON.stringify(win.MC_FF)), 'plan', []); }
    else out[f] = data(src).length ? data(src) : words(src);
    if (out[f].length < 5) holes.push(f + ' logs sets, and this check cannot read its workout');
    list[f] = licensed.has(f) ? 'licensed or bonus' : 'cardio';
  });
  const C = vm.runInNewContext(read('conditioning-data.js') + ';CONDITIONING', { window: {} });
  out['conditioning-data.js'] = flat(JSON.parse(JSON.stringify(C)), 'conditioning', []);
  C.subcategories.forEach((s) => (s.routines || []).forEach((r) => {
    const f = (r.href || '').split('?')[0]; if (!f || r.protocol) return;
    if (!fs.existsSync(path.join(ROOT, f))) return holes.push('no page for ' + r.name);
    out[f] = words(read(f)); list[f] = 'conditioning';
    if (out[f].length < 15) holes.push(f + ' is a conditioning workout this check cannot read');
  }));
  const box = { window: {}, module: { exports: {} } }; vm.runInNewContext(read('boxing-camp-data.js'), box);
  out['boxing-camp-data.js'] = flat(JSON.parse(JSON.stringify(box.window.MC_BOXING_CAMP || box.module.exports)), 'camp', []);
  return { out, holes, list };
}
const text = (o) => Object.keys(o).sort().map((f) => '## ' + f + '\n' + o[f].join('\n') + '\n').join('\n');
const parse = (t) => Object.fromEntries(t.split(/^## /m).slice(1).map((b) => { const l = b.trimEnd().split('\n'); return [l[0], l.slice(1)]; }));
function diff(was, now) {
  const out = [];
  [...new Set(Object.keys(was).concat(Object.keys(now)))].sort().forEach((f) => {
    if (!was[f]) return out.push(f + ' is new and not recorded'); if (!now[f]) return out.push(f + ' is gone');
    const count = (l) => l.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map()), a = count(was[f]), b = count(now[f]);
    const gone = was[f].filter((x) => (b.get(x) || 0) < a.get(x)), added = now[f].filter((x) => (a.get(x) || 0) < b.get(x));
    gone.forEach((x) => out.push(f + '  was  ' + x)); added.forEach((x) => out.push(f + '  now  ' + x));
    if (!gone.length && !added.length && was[f].join('\n') !== now[f].join('\n')) out.push(f + ' has the same lines in another order');
  });
  return out;
}

const mode = process.argv[2], now = pages(disk);
if (now.holes.length) { now.holes.forEach((h) => console.error('  ✗ ' + h)); process.exit(1); }
const files = Object.keys(now.out), lines = files.reduce((n, f) => n + now.out[f].length, 0);
if (mode === '--update') {
  const was = fs.existsSync(FILE) ? parse(fs.readFileSync(FILE, 'utf8')) : {};
  fs.writeFileSync(FILE, text(now.out)); const d = Object.keys(was).length ? diff(was, now.out) : [];
  d.forEach((x) => console.log(x)); console.log('recorded ' + files.length + ' files, ' + lines + ' lines, ' + d.length + ' changed');
} else if (mode === '--self-test') {
  // Every number that is part of a recorded page's workout, one at a time.
  const missed = []; let tried = 0;
  Object.keys(now.list).forEach((f) => {
    const src = f === 'foundational-fitness.html' || /ff-data\.js/.test(disk(f)) ? 'ff-data.js' : f, body = disk(src), base = JSON.stringify(now.out[f]);
    const re = now.list[f] === 'conditioning' || !data(body).length && src === f ? /(?:reps|rounds?|sets|secs?|total|min|goal|target)\s*:\s*(\d{1,4})|>[^<>{}]*?(\d+)[^<>{}]*?</gi : /(?:sets|reps|rest|scheme)["']?\s*:\s*["'`][^"'`]*?(\d+)/g;
    const hits = [...body.slice(body.indexOf('<body') > 0 ? body.indexOf('<body') : 0).matchAll(re)], off = body.indexOf('<body') > 0 ? body.indexOf('<body') : 0;
    const step = Math.max(1, Math.floor(hits.length / (process.argv.includes('--all') ? 40 : 10))); let caught = 0, here = 0;
    for (let i = 0; i < hits.length; i += step) {
      const m = hits[i], n = m[1] || m[2]; if (+n < 2) continue;
      const at = off + m.index + m[0].lastIndexOf(n), bad = body.slice(0, at) + (+n + 7) + body.slice(at + n.length);
      const lineOf = body.slice(body.lastIndexOf('\n', at) + 1, body.indexOf('\n', at)); if (/^\s*(\/\/|\*|\/\*|<!--)|<svg|viewBox/.test(lineOf)) continue;
      here++; let got; try { got = JSON.stringify(pages((x) => (x === src ? bad : disk(x))).out[f]); } catch (e) { got = 'error'; }
      if (got !== base) caught++; else missed.push(f + ': ' + lineOf.trim().slice(0, 150));
    }
    tried += here; if (!here) missed.push(f + ': nothing could be planted');
  });
  missed.forEach((m) => console.error('  ✗ not caught, ' + m));
  console.log('content-lock self-test: ' + (tried - missed.length) + ' of ' + tried + ' planted changes caught on ' + Object.keys(now.list).length + ' pages');
  process.exit(missed.length ? 1 : 0);
} else {
  const bad = diff(parse(fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : ''), now.out), kinds = {};
  Object.values(now.list).forEach((k) => { kinds[k] = (kinds[k] || 0) + 1; });
  if (bad.length) { bad.slice(0, 60).forEach((b) => console.error('  ✗ ' + b)); console.error(bad.length + ' line(s) differ. If the owner approved the change, run: node tools/content-lock.js --update'); process.exit(1); }
  console.log('content-lock: ' + Object.keys(now.list).length + ' pages as recorded (' + Object.keys(kinds).map((k) => kinds[k] + ' ' + k).join(', ') + '), ' + lines + ' lines');
}
