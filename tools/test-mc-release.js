#!/usr/bin/env node
/* test-mc-release.js — the update message and the App version row are TRUE
   (mc-release.js, 2026-12-31).

   It deploys twice, the way pages.yml does (tools/build-sw.py --version, then
   the minifier when terser is installed), to a copy of the tree served by its
   own server, with the REAL service worker, and reads what the phone says.
   Home must say "Updated" once per build with news, list only what is new, and
   never move Start. Settings must say "latest" only when the server's build
   and this phone's files are the same one build.

   Needs Playwright. Usage: node tools/test-mc-release.js [--minified]
   --minified fails, instead of testing the plain files, without terser. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { athlete } = require('./fixture-athlete.js');
const ROOT = path.join(__dirname, '..');
const TREE = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-release-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let fails = 0, passes = 0;
function check(name, ok, saw) {
  if (ok) { passes++; console.log('  ok   ' + name); }
  else { fails++; console.log('  FAIL ' + name + ' -- saw: ' + JSON.stringify(saw)); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let terser = null;
for (const m of ['terser', '/tmp/min-ci/node_modules/terser']) { try { terser = terser || require(m); } catch (e) {} }
if (!terser && process.argv.includes('--minified')) { console.error('FAIL --minified was asked for and terser is not installed'); process.exit(1); }

for (const f of fs.readdirSync(ROOT)) {
  if (/\.(html|js|css|json|svg|png)$/.test(f)) fs.copyFileSync(path.join(ROOT, f), path.join(TREE, f));
}
const SRC = fs.readFileSync(path.join(ROOT, 'mc-release.js'), 'utf8');
const newest = +(/\{ n: (\d+),/.exec(SRC) || [])[1];
// extra: notes put on top of the real list, as a later PR would.
async function deploy(version, extra) {
  fs.writeFileSync(path.join(TREE, 'mc-release.js'), SRC.replace(/var NOTES = \[/, m => m + (extra || []).map(x => JSON.stringify(x) + ',').join('')));
  fs.copyFileSync(path.join(ROOT, 'sw.js'), path.join(TREE, 'sw.js'));
  execFileSync('python3', [path.join(ROOT, 'tools/build-sw.py'), '--version', version, '--root', TREE]);
  if (terser) for (const f of ['mc-release.js', 'sw.js']) {
    const p = path.join(TREE, f);
    fs.writeFileSync(p, (await terser.minify(fs.readFileSync(p, 'utf8'), { ecma: 2018, compress: { passes: 1 }, mangle: { toplevel: false } })).code);
  }
}
let down = false;
const server = http.createServer((q, s) => {
  if (down) { q.socket.destroy(); return; }
  const p = path.join(TREE, path.basename(q.url.split('?')[0]) || 'dashboard.html');
  if (!fs.existsSync(p)) { s.writeHead(404); s.end(); return; }
  // GitHub Pages' own cache time: an update has to get past it.
  s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/plain', 'Cache-Control': 'max-age=600' });
  s.end(fs.readFileSync(p));
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch(Object.assign(
    // Outside hosts hit a dead port. Not ctx.route(): routing switches the
    // browser's own cache off, and that cache is part of what is tested.
    { proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost' } },
    process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {}));
  async function phone(data) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, serviceWorkers: 'allow' });
    const p = await ctx.newPage();
    await p.goto(base + 'manifest.json');
    await p.evaluate(d => { Object.keys(d).forEach(k => localStorage.setItem(k, d[k])); }, data);
    return p;
  }
  // An update may reload the page while it is being read.
  async function ask(p, fn, arg) {
    for (let i = 0; ; i++) {
      try { return await p.evaluate(fn, arg); }
      catch (e) { if (i > 8 || !/destroyed|navigat/i.test(e.message)) throw e; await sleep(500); }
    }
  }
  async function until(p, fn, ms, arg) {
    const end = Date.now() + (ms || 15000);
    let v;
    do { v = await ask(p, fn, arg); if (v) return v; await sleep(200); } while (Date.now() < end);
    return v;
  }
  const go = async (p, page) => { for (let i = 0; ; i++) { try { return await p.goto(base + page); } catch (e) { if (i > 3 || !/ERR_ABORTED|interrupted/.test(e.message)) throw e; await sleep(800); } } };
  const row = p => ask(p, () => { const e = document.getElementById('updNote'); return e && e.offsetParent ? e.innerText.replace(/\s+/g, ' ') : ''; });
  const startTop = p => ask(p, () => { const e = document.querySelector('#dmHero .mdh-btn-primary'); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; });
  const version = async p => { await until(p, () => !/Checking/.test(document.getElementById('wsVersionState').textContent)); return ask(p, () => document.getElementById('wsVersion').innerText.replace(/\s+/g, ' ')); };
  const onBuild = (p, b) => until(p, b => caches.keys().then(k => k.length > 0 && k.filter(x => !/(fonts|carry)-v1$/.test(x)).join() === 'mc-training-' + b && !!navigator.serviceWorker.controller), 30000, b);

  try {
    console.log('deploys are ' + (terser ? 'minified, as pages.yml ships them' : 'NOT minified (terser not installed)'));
    await deploy('ci-100');
    check('the deploy stamps the build into both files',
      /mc-build=ci-100=20\d\d-/.test(fs.readFileSync(path.join(TREE, 'mc-release.js'), 'utf8')) && /mc-training-ci-100/.test(fs.readFileSync(path.join(TREE, 'sw.js'), 'utf8')), 'no stamp');

    let p = await phone(athlete());
    await go(p, 'dashboard.html');
    await sleep(1200);
    check('someone already training is told once', /Updated [A-Z][a-z]{2} \d+/.test(await row(p)), await row(p));
    const withRow = await startTop(p);
    check('it stands in for the greeting, not beside it', await ask(p, () => !document.getElementById('greeting').offsetParent), 'both showing');
    await onBuild(p, 'ci-100');
    await go(p, 'dashboard.html'); await sleep(1200);
    check('it stays until it is opened or closed', /Updated/.test(await row(p)), await row(p));
    await ask(p, () => document.getElementById('updOpen').click());
    const list = await until(p, () => { const m = document.querySelector('.mcsh-msg'); return m && m.textContent; });
    check('a tap lists what changed', /What changed/.test(list) && /•/.test(list), list);
    await ask(p, () => document.querySelector('[data-mcsh-ok]').click());
    await go(p, 'dashboard.html'); await sleep(1200);
    check('then it is gone', (await row(p)) === '', await row(p));
    const without = await startTop(p);
    check('Start is in the same place with the message and without it', withRow !== null && withRow === without, { withRow, without });

    await go(p, 'workout-settings.html');
    let v = await version(p);
    check('Settings names the build and says latest', /build 100\b/.test(v) && /latest version/.test(v), v);

    // A second deploy, found while something is running that must not reload.
    await p.context().addInitScript(() => { if (localStorage.getItem('test_hold')) window.MC_SESSION_LIVE = () => !!localStorage.getItem('test_hold'); });
    await ask(p, () => localStorage.setItem('test_hold', '1'));
    await go(p, 'workout-settings.html'); await version(p);
    const NEW = { n: newest + 1, date: '2027-01-02', text: 'A made-up change.' };
    await deploy('ci-101', [NEW]);
    await ask(p, () => window.dispatchEvent(new Event('focus')));
    v = await until(p, () => { const t = document.getElementById('wsVersion').innerText; return /newer/.test(t) && t; });
    check('with a newer build out, Settings says so', !!v && /build 100\b/.test(v), await version(p));
    // The new cache exists beside the old one: a mixed phone is not "updated".
    await until(p, () => caches.keys().then(k => k.indexOf('mc-training-ci-101') > -1 && k.indexOf('mc-training-ci-100') > -1), 30000);
    // sw.js refreshes files in the background, so the old cache can already hold
    // a new one. Put it there, as that refresh does.
    await ask(p, () => fetch('mc-release.js?fresh=1', { cache: 'no-store' }).then(r => caches.open('mc-training-ci-100').then(c => c.put('mc-release.js', r))).then(() => true));
    // In a new tab: this one may still have the script in memory.
    const q0 = p; p = await q0.context().newPage(); await go(p, 'dashboard.html'); await q0.close(); await sleep(1500);
    check('(and this page really did load the new build’s file)', await ask(p, () => MC_RELEASE.build) === 'ci-101', await ask(p, () => MC_RELEASE.build));
    check('Home does not claim an update that is still installing', (await row(p)) === '', await row(p));
    await ask(p, () => { localStorage.removeItem('test_hold'); window.dispatchEvent(new Event('focus')); });
    check('the update lands once nothing is running', await onBuild(p, 'ci-101'), await ask(p, () => caches.keys()));
    await go(p, 'dashboard.html'); await sleep(1500);
    check('Home then says Updated', /Updated/.test(await row(p)), await row(p));
    const news = await ask(p, () => MC_RELEASE.unseen().map(x => x.n));
    check('and lists only what is new', news.length === 1 && news[0] === NEW.n, news);
    const saved = await ask(p, () => caches.open('mc-training-ci-101').then(c => c.match('mc-release.js')).then(r => r.text()).then(t => /mc-build=ci-101=/.test(t)));
    check('the update saved this build’s files, not the browser’s 10-minute copy', saved === true, saved);
    await ask(p, () => document.getElementById('updClose').click());
    await go(p, 'dashboard.html'); await sleep(1000);
    check('✕ closes it for good', (await row(p)) === '', await row(p));
    await go(p, 'workout-settings.html');
    v = await version(p);
    check('Settings says latest again, on the new build', /build 101\b/.test(v) && /latest version/.test(v), v);

    const asked = await ask(p, () => caches.open('mc-training-ci-101').then(c => c.keys()).then(k => k.filter(r => /fresh=/.test(r.url)).length));
    check('asking which build is live leaves nothing in the cache', asked === 0, asked);

    // Self-test: a phone whose saved files are another build must not say latest.
    await ask(p, () => caches.open('mc-training-ci-099'));
    await go(p, 'workout-settings.html');
    v = await version(p);
    check('files left from another build are never called latest', !/latest version/.test(v), v);
    await ask(p, () => caches.delete('mc-training-ci-099'));

    down = true;
    await go(p, 'workout-settings.html');
    v = await version(p);
    check('with no signal it says it can’t check', /Can.t check/.test(v), v);
    down = false;

    const q = await phone({});
    await go(q, 'dashboard.html'); await sleep(1200);
    check('a brand-new phone is told nothing', (await row(q)) === '', await row(q));
  } catch (e) { fails++; console.log('  FAIL the test itself stopped: ' + (e.stack || e)); }
  await browser.close(); server.close();
  fs.rmSync(TREE, { recursive: true, force: true });
  if (passes + fails < 21) { fails++; console.log('  FAIL only ' + (passes + fails - 1) + ' checks ran, expected 21'); }
  console.log(fails ? '\nFAIL ' + fails : '\nPASS test-mc-release: ' + passes + ' checks');
  process.exit(fails ? 1 : 0);
})();
