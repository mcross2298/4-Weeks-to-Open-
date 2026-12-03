#!/usr/bin/env node
/* tools/test-check-deploy-artifact.js — the Rolodex leak scan's verdicts.

   check-deploy-artifact.js asks, per scratch/licensed file, "is it served on
   the live site?". On 2026-11-15 a burst of 503s from GitHub Pages reported
   29 files as "reachable" and turned the deploy red, though nothing had been
   served; and a network error counted as "confirmed absent", so a scan that
   reached nothing would have passed. Only a 404 means absent and only a
   2xx/3xx means reachable; anything else is retried, then reported as
   unverified. No network: fetch is stubbed. */
const assert = require('assert');
const { absenceVerdict, checkAbsent, scanAbsent, exitCodeFor } = require('./check-deploy-artifact.js');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { execFile } = require('child_process');

let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' — ' + e.message); }
}
const seq = (list) => { let i = 0; const calls = []; const fn = async (u) => { calls.push(u); return list[Math.min(i++, list.length - 1)]; }; fn.calls = calls; return fn; };

(async () => {
  await t('404 is absent', () => assert.strictEqual(absenceVerdict(404), 'absent'));
  await t('200 is reachable', () => assert.strictEqual(absenceVerdict(200), 'reachable'));
  await t('a redirect is reachable', () => assert.strictEqual(absenceVerdict(301), 'reachable'));
  await t('503 is not a leak', () => assert.strictEqual(absenceVerdict(503), 'unknown'));
  await t('429 is not a leak', () => assert.strictEqual(absenceVerdict(429), 'unknown'));
  await t('a network error is not proof of absence', () => assert.strictEqual(absenceVerdict(null), 'unknown'));

  await t('a transient 503 that clears to 404 is absent', async () => {
    const f = seq([503, 503, 404]);
    const r = await checkAbsent('u', { attempts: 4, backoffMs: 0, fetchStatusFn: f });
    assert.deepStrictEqual(r, { verdict: 'absent', status: 404 });
    assert.strictEqual(f.calls.length, 3);
  });
  await t('a 503 that clears to 200 is still a leak', async () => {
    const r = await checkAbsent('u', { attempts: 4, backoffMs: 0, fetchStatusFn: seq([503, 200]) });
    assert.strictEqual(r.verdict, 'reachable');
  });
  await t('a persistent 503 is unverified, never absent or reachable', async () => {
    const f = seq([503]);
    const r = await checkAbsent('u', { attempts: 3, backoffMs: 0, fetchStatusFn: f });
    assert.deepStrictEqual(r, { verdict: 'unknown', status: 503 });
    assert.strictEqual(f.calls.length, 3);
  });
  await t('persistent network errors are unverified', async () => {
    const r = await checkAbsent('u', { attempts: 2, backoffMs: 0, fetchStatusFn: seq([null]) });
    assert.strictEqual(r.verdict, 'unknown');
  });
  await t('a 404 on the first try does not retry', async () => {
    const f = seq([404]);
    await checkAbsent('u', { attempts: 4, backoffMs: 0, fetchStatusFn: f });
    assert.strictEqual(f.calls.length, 1);
  });

  // #440: a scan whose only problem is unverified files exits 3, so the
  // workflow waits and re-checks them; a leak or any other failure is 1 and
  // is never waited on.
  await t('exit 0 when everything is verified absent', () => assert.strictEqual(exitCodeFor({}), 0));
  await t('exit 3 when the only problem is unverified files', () =>
    assert.strictEqual(exitCodeFor({ unverified: [{ f: 'a' }] }), 3));
  await t('a leak is exit 1 even beside unverified files', () =>
    assert.strictEqual(exitCodeFor({ reachable: [{ f: 'a' }], unverified: [{ f: 'b' }] }), 1));
  await t('another failure is exit 1 even when the scan itself was only unverified', () =>
    assert.strictEqual(exitCodeFor({ otherFailures: 1, unverified: [{ f: 'b' }] }), 1));
  await t('scanAbsent splits served from unverified and drops absent', async () => {
    const v = { '/a': 'absent', '/b': 'reachable', '/c': 'unknown' };
    const r = await scanAbsent(['a', 'b', 'c'], '', async (u) => ({ verdict: v[u], status: 7 }));
    assert.deepStrictEqual(r, { reachable: [{ f: 'b', status: 7 }], unverified: [{ f: 'c', status: 7 }] });
  });

  // The --recheck CLI, end to end against a local server. The one 503 path
  // takes the real backoff (about 14 s), because exit 3 is what the workflow
  // acts on and a stub would not prove the CLI reaches it.
  const srv = http.createServer((q, s) => { s.writeHead(q.url === '/leak.html' ? 200 : q.url === '/busy.html' ? 503 : 404); s.end(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-'));
  const run = (lines) => new Promise((res) => {
    const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, lines.join('\n') + '\n');
    execFile(process.execPath, [path.join(__dirname, 'check-deploy-artifact.js'), base, '--recheck', list,
      '--unverified-out', path.join(tmp, 'out.txt')], (e, out, err) => res({ code: e ? e.code : 0, out: out + err }));
  });
  await t('--recheck exits 0 when every listed file is now absent', async () => {
    const r = await run(['gone-a.html', 'gone-b.html']);
    assert.strictEqual(r.code, 0, r.out);
    assert.strictEqual(fs.readFileSync(path.join(tmp, 'out.txt'), 'utf8'), '');
  });
  await t('--recheck exits 1 at once when a listed file is served', async () => {
    const r = await run(['gone-a.html', 'leak.html']);
    assert.strictEqual(r.code, 1, r.out);
    assert.ok(/leak\.html is reachable/.test(r.out), r.out);
  });
  await t('--recheck exits 3 and lists the path when it is still unverified', async () => {
    const r = await run(['gone-a.html', 'busy.html']);
    assert.strictEqual(r.code, 3, r.out);
    assert.strictEqual(fs.readFileSync(path.join(tmp, 'out.txt'), 'utf8'), 'busy.html\n');
  });
  srv.close(); fs.rmSync(tmp, { recursive: true, force: true });

  console.log(`test-check-deploy-artifact: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
