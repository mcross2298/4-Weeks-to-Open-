#!/usr/bin/env node
/* tools/check-deploy-artifact.js — R-I2 (VOC/VOA Kaizen audit).

   MC-Training-Rolodex is force-pushed by market-deploy.yml with ZERO
   verification of the thing a user actually loads: no `.github/workflows`
   directory exists there at all, so nothing checks the deployed artifact —
   a defect introduced by the EXTRACTION (build-market.py, the strip step,
   GitHub Pages propagation itself) rather than the source would reach
   real users unopposed, and 4-Weeks-to-Open-'s own green CI proves nothing
   about it.

   This is a minimal post-deploy smoke test, run as a job in
   market-deploy.yml AFTER the force-push: the shell boots (a real browser,
   not just an HTTP status), zero console errors, a real precached asset
   resolves, and a leak re-scan against content-manifest.json's own
   'scratch' + 'licensed' lists — re-verified against the LIVE deployed
   artifact, not the local extraction build-market.py --check already
   proved clean before the push.

   Usage:
     node tools/check-deploy-artifact.js <baseUrl> [--timeout-ms N] [--poll-ms N]
                                         [--unverified-out FILE]
     node tools/check-deploy-artifact.js <baseUrl> --recheck FILE

   Exit codes (#440):
     0  every check passed.
     1  a real failure: a file is served that must not be (a leak), the shell
        did not boot, or a precached asset is missing. Never waited on.
     3  nothing failed, but some files could not be verified absent (the
        site kept answering 5xx/429/network errors). With --unverified-out
        their paths are written to FILE, one per line, so the workflow can
        wait and re-check only those.
   --recheck FILE re-scans only the paths in FILE (nothing else): 0 if all
   are now absent, 1 if any is served, 3 if any is still unverified. */

const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const baseUrl = (argv[0] || '').replace(/\/$/, '');
function opt(name, dflt) {
  const i = argv.indexOf('--' + name);
  return i === -1 || i === argv.length - 1 ? dflt : argv[i + 1];
}
// GitHub Pages propagation after a force-push isn't instant — poll rather
// than assume a fixed sleep is either long enough or not wastefully long.
const TIMEOUT_MS = parseInt(opt('timeout-ms', '300000'), 10);
const POLL_MS = parseInt(opt('poll-ms', '10000'), 10);
const UNVERIFIED_OUT = opt('unverified-out', null);
const RECHECK = opt('recheck', null);

const ROOT = path.join(__dirname, '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'content-manifest.json'), 'utf8'));
const SCRATCH = MANIFEST.scratch || [];
const LICENSED = Object.values(MANIFEST.licensed || {}).flatMap((s) => s.files || []);
// build-market.py's own extract() WRITES a market-facing README.md into the
// output (see its docstring point 6) — a same-named but different-content
// file it generates itself, even though the source repo's README.md is
// separately scratch-listed. A blind 404 check on every scratch name would
// permanently fail here on a file that's SUPPOSED to be live. Found by
// actually running this against a real extraction, not by reading the code.
const REGENERATED_BY_EXTRACT = new Set(['README.md']);

async function fetchStatus(url) {
  try {
    const res = await fetch(url, { redirect: 'manual' });
    return res.status;
  } catch (e) {
    return null; // network error — treated like "not up yet" by the caller
  }
}

// The leak scan asks one question per file: is it served? Only a 404 says
// no, and only a 2xx/3xx says yes. Anything else — a 5xx, a 429, a network
// error — answers neither, so it is retried and, if it persists, reported as
// UNVERIFIED rather than guessed. Before this, a 503 burst from Pages on
// 2026-11-15 reported 29 files as "reachable" (nothing was served), and a
// network error counted as "confirmed absent", which passed a scan that had
// checked nothing.
function absenceVerdict(status) {
  if (status === 404) return 'absent';
  if (status !== null && status >= 200 && status < 400) return 'reachable';
  return 'unknown';
}

async function checkAbsent(url, { attempts = 4, backoffMs = 2000, fetchStatusFn = fetchStatus } = {}) {
  let status = null;
  for (let i = 0; i < attempts; i++) {
    status = await fetchStatusFn(url);
    const v = absenceVerdict(status);
    if (v !== 'unknown') return { verdict: v, status };
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, backoffMs * 2 ** i));
  }
  return { verdict: 'unknown', status };
}

// One leak pass over `files`: which are served (a leak) and which could not
// be verified either way. Split out so the re-check runs exactly this.
async function scanAbsent(files, base, check = checkAbsent) {
  const reachable = [], unverified = [];
  for (const f of files) {
    const { verdict, status } = await check(base + '/' + f);
    if (verdict === 'reachable') reachable.push({ f, status });
    else if (verdict === 'unknown') unverified.push({ f, status });
  }
  return { reachable, unverified };
}

// A leak or any other failure is 1 and is never waited on; only a scan whose
// one problem is files it could not verify is 3, which the workflow re-checks.
function exitCodeFor({ otherFailures = 0, reachable = [], unverified = [] }) {
  if (otherFailures || reachable.length) return 1;
  return unverified.length ? 3 : 0;
}

function unverifiedLine(u) {
  return `${u.f} could not be verified absent: the live site kept answering ${u.status === null ? 'with a network error' : u.status} after retries`;
}

async function recheck(file) {
  const files = fs.readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  console.log('re-checking ' + files.length + ' unverified file(s): ' + files.join(', '));
  const { reachable, unverified } = await scanAbsent(files, baseUrl);
  for (const r of reachable) console.error(`  - ${r.f} is reachable on the live Rolodex site (status ${r.status}) — should be scratch/licensed-excluded`);
  for (const u of unverified) console.error('  - ' + unverifiedLine(u));
  if (UNVERIFIED_OUT) fs.writeFileSync(UNVERIFIED_OUT, unverified.map((u) => u.f).join('\n') + (unverified.length ? '\n' : ''));
  const code = exitCodeFor({ reachable, unverified });
  if (!code) console.log('OK — all ' + files.length + ' re-checked file(s) are confirmed unreachable.');
  process.exit(code);
}

async function waitUntilLive(url, timeoutMs, pollMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await fetchStatus(url);
    if (last === 200) return;
    await new Promise((r) => setTimeout(r, pollMs));
  }
  throw new Error(
    `${url} never returned 200 within ${timeoutMs}ms (last status: ${last === null ? 'network error' : last})`
  );
}

async function main() {
  if (!baseUrl || baseUrl.startsWith('--')) {
    console.error('usage: node tools/check-deploy-artifact.js <baseUrl> [--timeout-ms N] [--poll-ms N] [--unverified-out FILE] | --recheck FILE');
    process.exit(1);
  }
  if (RECHECK) return recheck(RECHECK);
  const { chromium } = require('playwright');
  const failures = [];
  const dashboardUrl = baseUrl + '/dashboard.html';

  console.log('waiting for ' + dashboardUrl + ' to go live...');
  await waitUntilLive(dashboardUrl, TIMEOUT_MS, POLL_MS);
  console.log('  live.');

  /* ---- shell boots, zero console errors, in a real browser ------------- */
  const browser = await chromium.launch(
    process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {}
  );
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(dashboardUrl, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);

  // The page may reload itself once here (a new service worker taking over), which
  // destroys the context mid-question: ask again. Any other error still throws.
  let booted;
  for (let i = 0; booted === undefined; i++) {
    try { booted = await page.evaluate(() => !!document.querySelector('.topbar, #scr-dashboard')); }
    catch (e) {
      if (i >= 3 || !/Execution context was destroyed|navigation/i.test(String(e))) throw e;
      await page.waitForLoadState('load').catch(() => {});
      await page.waitForTimeout(1500);
    }
  }
  if (!booted) failures.push('dashboard.html loaded but the shell never rendered (.topbar/#scr-dashboard missing)');
  if (errors.length) failures.push('console/page errors on load:\n    ' + errors.join('\n    '));

  await browser.close();

  /* ---- a real precached asset resolves ---------------------------------- */
  const swUrl = baseUrl + '/sw.js';
  const swRes = await fetch(swUrl);
  if (swRes.status !== 200) {
    failures.push(`${swUrl} returned ${swRes.status}, expected 200`);
  } else {
    const swText = await swRes.text();
    const block = swText.split('AUTOGEN:URLS START')[1];
    const urls = block ? Array.from(block.matchAll(/'([^']+)'/g)).map((m) => m[1]) : [];
    const sample = urls.filter((u) => u !== './').slice(0, 5);
    if (!sample.length) {
      failures.push(`${swUrl} has no parseable precache URLs between the AUTOGEN markers`);
    } else {
      for (const u of sample) {
        const assetUrl = baseUrl + '/' + u.replace(/^\.\//, '');
        const status = await fetchStatus(assetUrl);
        if (status !== 200) failures.push(`precached asset 404s on the live site: ${assetUrl} (${status})`);
      }
    }
  }

  /* ---- leak re-scan against the LIVE artifact --------------------------- */
  // build-market.py --check already proved the local extraction clean before
  // the push landed — this re-checks the thing that's actually reachable now,
  // catching a defect the extraction step or Pages propagation itself could
  // introduce (a stale cache serving a pre-strip commit, a strip regression).
  const mustBeAbsent = [...new Set([...SCRATCH, ...LICENSED])]
    .filter((f) => !f.includes('/') && !REGENERATED_BY_EXTRACT.has(f));
  const { reachable, unverified } = await scanAbsent(mustBeAbsent, baseUrl);
  const otherFailures = failures.length;
  for (const r of reachable) failures.push(`${r.f} is reachable on the live Rolodex site (status ${r.status}) — should be scratch/licensed-excluded`);
  for (const u of unverified) failures.push(unverifiedLine(u));
  if (UNVERIFIED_OUT) fs.writeFileSync(UNVERIFIED_OUT, unverified.map((u) => u.f).join('\n') + (unverified.length ? '\n' : ''));

  const code = exitCodeFor({ otherFailures, reachable, unverified });
  if (failures.length) {
    console.error('\nFAILURES (' + failures.length + '):');
    for (const f of failures) console.error('  - ' + f);
    if (code === 3) console.error('\nOnly unverified files: nothing leaked. Exit 3, so the workflow re-checks them later.');
    process.exit(code);
  }
  console.log(`\nOK — shell boots clean, ${mustBeAbsent.length} scratch/licensed files confirmed unreachable, precache sample resolves.`);
}

if (require.main === module) {
  main().catch((e) => {
    console.error('check-deploy-artifact.js crashed: ' + (e && e.stack || e));
    process.exit(1);
  });
}

module.exports = { absenceVerdict, checkAbsent, scanAbsent, exitCodeFor };
