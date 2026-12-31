#!/usr/bin/env node
'use strict';
/* check-escapes.js: a bug that got past the checks gets a check (total audit, docs/claude/ESCAPES.md).

     node tools/check-escapes.js               the log: every row whole, every check real and run in CI
     node tools/check-escapes.js --self-test   made-up logs and pull requests, right and wrong

   On a pull request it also asks that a change to the app adds a row, or that the description
   says "Escapes: none, because ...". It reads the pull request as it is now, so after editing
   the description, run the job again. If it cannot read the pull request it fails and says so. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), LOG = 'docs/claude/ESCAPES.md';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const rowsOf = (text) => text.split('\n').filter((l) => /^\| (?!Id )[^-]/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
function log(text, ci, exists) {
  const bad = [], seen = {}, rows = rowsOf(text);
  rows.forEach((r) => {
    const [id, what, where, check] = r;
    if (r.length !== 4 || !id || !what || !/#\d+/.test(where || '')) return bad.push((id || '?') + ': a row needs an id, what broke, the pull request and the check');
    if (seen[id]) bad.push(id + ' is listed twice'); seen[id] = 1;
    const none = /^none:\s*(.*)$/.exec(check), file = (/^`([^`]+)`$/.exec(check) || [])[1];
    if (none) { if (none[1].split(/\s+/).length < 4) bad.push(id + ': say why no check can catch it'); return; }
    if (!file) return bad.push(id + ': the check is not a file name in backticks, or "none: why"');
    if (!exists(file)) bad.push(id + ': ' + file + ' does not exist');
    else if (!ci.includes(file)) bad.push(id + ': ' + file + ' does not run in CI');
  });
  if (!rows.length) bad.push('the log has no rows');
  return { bad, n: rows.length };
}
// What a visitor's phone runs, or the server behind it.
const isApp = (f) => (/^[^/]+\.(js|html|css|json)$/.test(f) && !/^(sw\.js|workout-core\.js|workout-logger\.js|content-manifest\.json|store-registry\.json)$/.test(f)) || /^supabase\//.test(f);
function pull({ files, body }) {
  const app = files.filter((f) => isApp(f.filename)).map((f) => f.filename);
  if (!app.length) return '';
  const entry = files.find((f) => f.filename === LOG);
  if (entry && rowsOf(String(entry.patch || '').split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n')).length) return '';
  if (/^\s*Escapes:\s*none,?\s*because\s+\S+\s+\S+/im.test(body || '')) return '';
  return 'this pull request changes the app (' + app.slice(0, 3).join(', ') + (app.length > 3 ? ' and ' + (app.length - 3) + ' more' : '') + '). If it fixes a bug, add a row to ' + LOG +
    '. If not, put "Escapes: none, because ..." on its own line in the description and run this job again.';
}
const ciText = () => ['.github/workflows/verify.yml', 'tools/ci-browser-gates.sh'].map(read).join('\n').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

async function live() {
  if (!/^pull_request/.test(process.env.GITHUB_EVENT_NAME || '')) return null;
  const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), url = ev.pull_request.url;
  const get = async (u) => { const r = await fetch(u, { headers: Object.assign({ accept: 'application/vnd.github+json' }, process.env.GITHUB_TOKEN ? { authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {}) }); if (!r.ok) throw new Error('GitHub answered ' + r.status + ' for the pull request'); return r.json(); };
  const files = []; for (let p = 1; p < 31; p++) { const l = await get(url + '/files?per_page=100&page=' + p); files.push(...l); if (l.length < 100) break; }
  return { files, body: (await get(url)).body };
}

function selfTest() {
  const has = (f) => f !== 'tools/gone.js', row = (c) => '| Id | a |\n|---|---|\n| F-1 | It broke | #1 | ' + c + ' |';
  const app = { filename: 'mc-setlog.js' }, add = { filename: LOG, patch: '@@\n+| F-9 | It broke | #9 | `tools/a.js` |' };
  const cases = [
    ['a whole row', log(row('`tools/a.js`'), 'node tools/a.js', has).bad.length === 0], ['a check that is not there', log(row('`tools/gone.js`'), 'tools/gone.js', has).bad.length === 1],
    ['a check CI never runs', log(row('`tools/a.js`'), '', has).bad.length === 1], ['none with no reason', log(row('none: hard'), '', has).bad.length === 1],
    ['none with a reason', log(row('none: only a real iPhone shows it'), '', has).bad.length === 0], ['an empty log', log('', '', has).bad.length === 1],
    ['app change, nothing said', !!pull({ files: [app], body: 'Fixes it' })], ['app change with a row', !pull({ files: [app, add], body: '' })],
    ['the log touched but no row added', !!pull({ files: [app, { filename: LOG, patch: '@@\n+Some words' }], body: '' })], ['app change with a reason', !pull({ files: [app], body: 'x\nEscapes: none, because it adds a screen' })],
    ['a reason left blank', !!pull({ files: [app], body: 'Escapes: none, because' })], ['only tools changed', !pull({ files: [{ filename: 'tools/a.js' }], body: '' })],
    ['a server change', !!pull({ files: [{ filename: 'supabase/functions/x/index.ts' }], body: '' })]
  ];
  const bad = cases.filter(([, ok]) => !ok); bad.forEach(([n]) => console.error('  ✗ ' + n));
  console.log('check-escapes self-test: ' + (cases.length - bad.length) + ' of ' + cases.length); process.exit(bad.length ? 1 : 0);
}
module.exports = { pull };
if (require.main !== module) { /* a test is reading the rule */ } else if (process.argv.includes('--self-test')) selfTest();
else (async () => {
  const { bad, n } = log(read(LOG), ciText(), (f) => fs.existsSync(path.join(ROOT, f)));
  const pr = await live(), said = pr ? pull(pr) : '';
  if (said) bad.push(said);
  bad.forEach((b) => console.error('  ✗ ' + b));
  console.log('check-escapes: ' + (bad.length ? bad.length + ' FAILED, ' : 'OK, ') + n + ' bugs logged' + (pr ? ', pull request read (' + pr.files.length + ' files)' : ', not a pull request'));
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('  ✗ check-escapes could not finish: ' + e.message); process.exit(1); });
