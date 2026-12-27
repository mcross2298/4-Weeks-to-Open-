#!/usr/bin/env node
'use strict';
/* ==========================================================================
   smoke-test-pages.js — headless render smoke test (Phase 3.4)
   --------------------------------------------------------------------------
   Loads a sample of pages spanning every distinct render engine in the app
   (the plain-HTML shell, the mc-pm-data.js-backed catalog pages touched in
   Phase 3.3, the mm-engine.js pages data-driven in Phase 3.2, and a few
   others) in a real headless browser and asserts each one produces zero
   console errors. This is intentionally a SAMPLE, not exhaustive coverage
   of the ~160+ HTML pages in the repo — it exists to catch the class of
   bug none of the other CI checks can (a page that fails to render at all,
   a script that throws on load), not to replace per-feature testing.

   CI-only tooling: Playwright is not a repo dependency (no package.json
   here, deliberately — see CLAUDE.md's "no build step" philosophy for the
   app itself). The workflow step installs it into a scratch prefix outside
   the repo and points NODE_PATH at it; this script just requires('playwright')
   and trusts it's resolvable.

   Usage: node tools/smoke-test-pages.js <baseUrl>
     e.g. node tools/smoke-test-pages.js http://localhost:8080
   Exit code 1 if any sampled page threw a console/page error.
   ========================================================================== */
const { chromium } = require('playwright');

const baseUrl = process.argv[2];
if (!baseUrl) {
  console.error('::error::usage: node tools/smoke-test-pages.js <baseUrl>');
  process.exit(1);
}

// One representative page per distinct render engine/pattern, plus the
// core shell — not every catalog/workout page (168 total; see Phase 3.5,
// deferred, for whether the wider fleet is worth data-driving at all).
const PAGES = [
  'index.html',
  'dashboard.html',
  'dashboard.html?tab=conditioning',
  'exercise-library.html',
  'program-guide.html',
  'stats.html',
  'quick-tour.html',
  'quick-tour-overview.html',
  // mc-pm-data.js-backed catalog pages (Phase 3.3)
  'cat-strength.html',
  'cat-pmc.html',
  'cat-mc.html',
  'cat-ks.html',
  'cat-mm.html',
  'cat-hv.html',
  'cat-btl.html',
  'btl-block.html',
  'btl-instructions.html',
  'pmc-workout.html',
  // mm-engine.js / mm-data.js pages (Phase 3.2)
  'mm-p1.html',
  'mm-p2.html',
  'mm-p3.html',
  // ks-engine.js shared render engine (audit LS-5) — covers the consolidated
  // Kitchen Sink family so a break in the shared engine fails CI. All 5 are
  // sampled (not just kitchen-sink.html) because the family's actual bug
  // class was per-page script-tag drift (s3-s6 silently missing modules
  // kitchen-sink.html had), which a shared-engine-only sample can't catch —
  // check-script-manifest.py's "kitchen-sink" family guards the manifest
  // shape, this catches an actual runtime/console break on each page.
  'kitchen-sink.html',
  'kitchen-sink-s3.html',
  'kitchen-sink-s4.html',
  'kitchen-sink-s5.html',
  'kitchen-sink-s6.html',
  // --- Phase L0.3: widen coverage to the remaining distinct page families ---
  // Standard 7-day 5-on-2-off layout page
  '5on-2off.html',
  // Program landing hubs (cat-mc.html covers the MC family; the legacy
  // mc-home.html / pmc-home.html are now redirect stubs — audit LS-2 W-04)
  'mc-home.html',
  // mc-s* split day-detail family
  'mc-s1-back.html',
  // pmc-s* split-index + day-detail families
  'pmc-split1.html',
  // Daily-pump family
  'chest-tri-pump.html',
  // Conditioning workout family
  'battle-ropes.html',
  // Progress / history surfaces (see launch-audit-findings.md F1)
  'workout-logs.html',
  'wrapped.html',
  // Max-out calculator
  'max-out.html',
  // Builder family
  'build-workout.html',
  // Collections
  'collections.html',
  // Additional cat-* render families not covered above
  'cat-gainz.html',
  'cat-stndr.html',
  // Runner shell
  'run-workout.html'
];

async function checkPage(context, path) {
  const page = await context.newPage();
  const errors = [];
  // pageerror (an uncaught exception) is always a real bug. console 'error'
  // is noisier — the browser logs every failed resource fetch that way too
  // (a blocked CDN/font route, a missing optional asset), which isn't what
  // this check is for, so only count console errors that don't look like a
  // bare resource-load failure.
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    if (/Failed to load resource/i.test(msg.text())) return;
    errors.push('console: ' + msg.text());
  });

  // Disabling serviceWorker registration avoids a known first-load reload
  // race (a fresh SW registration in a clean browser context can activate
  // and reload the page mid-check). mc-sw-update.js's own truthy guard
  // (`if (!navigator.serviceWorker) return;`, fixed in this same phase —
  // it used to be `!('serviceWorker' in navigator)`, which doesn't catch
  // a defined-but-undefined property) makes this a clean no-op rather than
  // a thrown error.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });
  });

  let navError = null;
  try {
    await page.goto(baseUrl.replace(/\/$/, '') + '/' + path, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(500);
  } catch (e) {
    navError = e.message;
  }

  // Duplicate-id check (roadmap M1). Runtime, not static: nearly every id on
  // this site is generated by a module at load time, so a source scan cannot
  // see them -- and the two real failures found in M1 were both invisible in
  // either file alone.
  //
  //   * cat-strength.html built its own .fw-bar with id="fwBar" in an inline
  //     script AND loaded mc-finish.js, which injects another. Two elements
  //     shared one id, two progress counters disagreed ("0 / 32 sets" above
  //     "0 / 0 sets"), and every getElementById('fwBar') in the tree silently
  //     resolved to whichever came first in document order.
  //
  //   * 25 pages carried a static <div id="timerFloat"> AND called
  //     buildTimerFloat() from an inline script ABOVE that markup. That
  //     function guards with getElementById('timerFloat') -- which finds
  //     nothing, because mid-parse the static div does not exist yet. A guard
  //     that is correct in isolation is not correct when the call runs during
  //     parsing.
  //
  // Runs after the same settle the error check uses, so module-injected
  // elements are present.
  let dupIds = [];
  if (!navError) {
    try {
      dupIds = await page.evaluate(() => {
        const seen = Object.create(null);
        document.querySelectorAll('[id]').forEach((el) => {
          if (!el.id) return;
          seen[el.id] = (seen[el.id] || 0) + 1;
        });
        return Object.keys(seen).filter((k) => seen[k] > 1).map((k) => k + ' \u00d7' + seen[k]);
      });
    } catch (e) { /* page torn down mid-eval; the error check already covers it */ }
  }

  await page.close();
  return { path, errors, navError, dupIds };
}

(async () => {
  // Honour MC_CHROMIUM like every other browser gate in tools/. Without it this
  // tool is the one page-render check that cannot run outside CI: a session's
  // pre-installed Chromium build id never matches what a freshly-installed
  // Playwright expects, so launch() fails on a browser that is sitting on disk.
  const browser = await chromium.launch(
    process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {}
  );
  const context = await browser.newContext();
  // Third-party requests aren't reachable in CI and aren't the point of
  // this check — block them so they don't register as noise.
  await context.route('**://fonts.googleapis.com/**', (r) => r.abort());
  await context.route('**://cdn.jsdelivr.net/**', (r) => r.abort());

  let anyFailed = false;
  for (const path of PAGES) {
    const result = await checkPage(context, path);
    if (result.navError) {
      console.error('::error::' + path + ': failed to load — ' + result.navError);
      anyFailed = true;
    } else if (result.errors.length) {
      result.errors.forEach((e) => console.error('::error::' + path + ': ' + e));
      anyFailed = true;
    } else if (result.dupIds && result.dupIds.length) {
      result.dupIds.forEach((d) => console.error(
        '::error::' + path + ': duplicate id in the rendered DOM — ' + d +
        '. A page element and a module-created one are sharing an id; ' +
        'getElementById() resolves to whichever comes first in document order.'));
      anyFailed = true;
    } else {
      console.log(path + ': OK');
    }
  }

  await browser.close();

  if (anyFailed) {
    console.error('\nsmoke-test-pages.js: one or more sampled pages had console/page errors');
    process.exit(1);
  }
  console.log('\nsmoke-test-pages.js: all ' + PAGES.length + ' sampled pages rendered with zero console errors');
})().catch((e) => { console.error('::error::smoke-test-pages.js crashed — ' + e.message); process.exit(1); });
