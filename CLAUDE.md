# Project notes for Claude

## Planning rule — artifact/roadmap authorizes implementation

**The executive-summary wait-for-approval gate is deprecated.** For new
features or UI additions, development phases, multi-file refactors,
schema/pipeline changes, new HTML pages, and exercise-data structural
changes: produce a discovery artifact and/or a roadmap entry covering the
objective, scope, and phases of the change before writing code. **Creating
that artifact/roadmap is itself sufficient evidence and direction to proceed
directly to implementation** — no separate "approved" / "go" reply is
required before writing or editing any file.

This replaces the old rule ("draft an executive summary and wait for
explicit approval before writing or editing any file"), including step 1 of
the New Program Creation Workflow below and the planning-gate language in the
Active Development Plan section. Historical "shipped" log entries elsewhere
in this file that describe approvals granted under the old rule are a record
of what already happened and are left as-is.

**Skip the artifact/roadmap for:** isolated bug fixes contained to 1–2 files,
single-line corrections, copy/wording tweaks, and trivial CSS adjustments —
same scope guidance as before, just without the approval wait.

For **multi-phase work**, still pause between phases with `AskUserQuestion`
to confirm the owner wants to continue before starting the next one — that
mid-project check-in is a separate mechanism from the deprecated pre-code
approval gate and stays in place.

---

## Architecture & tech stack

Deliberately no framework and no build step:

- **Frontend:** plain multi-page HTML + `base.css` + a shared set of
  `mc-*.js` vanilla-JS modules (~90 files, one page per workout/split/tool).
  No bundler, no `package.json` — CI installs Playwright into a scratch
  prefix outside the repo (`/tmp/pw-ci`) only when a job needs a headless
  browser. Two committed, generated bundles (`workout-core.js`,
  `workout-logger.js`, from `tools/bundles.json` via
  `tools/build-bundles.js`) carry the 24 modules most workout pages load.
- **Data:** `mc-pm-data.js` (10 programs — 6 flagship, 4 licensed-influencer)
  and `exercise-catalog.js` (580 deduplicated exercises, each tagged
  `equipment` + `movement`) are the two catalog sources of truth.
- **Browser storage:** `store-registry.json` declares every `mc_*` localStorage
  /sessionStorage key once — its owning module, whether it syncs (and with
  which `mc-sync.js` merge strategy) and whether it belongs in a manual
  backup. `tools/check-store-coverage.js` enforces it against `mc-sync.js`'s
  `STORES` and `mc-export.js`'s `KEYS`, and fails CI when code uses a key the
  registry doesn't declare. **Adding a store means adding it there in the same
  change.** A key may be export-only: backing one up costs nothing, while
  syncing it needs a merge rule (audit G-01/G-02).
- **Backend:** Supabase — accounts/auth, PM-mode publish + inline edits
  (`mc-pm-inline.js`, `mc-program-pub.js`), backup status
  (`mc-backup-status.js`), food-macro lookups (`mc-foodapi.js`), and a
  scheduled Edge Function (`weekly-checkin`, fired by
  `.github/workflows/weekly-checkin.yml` every Sunday 14:00 UTC) that pushes
  a check-in to trainees who haven't opened the app that day.
- **PWA/offline:** `manifest.json` + a single versioned service worker
  (`sw.js`, stale-while-revalidate) — precaches the app shell, caches every
  other page network-first-with-fallback on first visit.
- **Cross-app bridge:** `mc-bridge.js` is a read-only, byte-identical-with-
  Mikes-Cookbook view (`todaysMeals`/`todaysWorkout`/`macroTargets`/
  `recentActivity`/`today`) consumed by `mc-macros.js`'s "Today's Planned
  Meals" card. See the Active Development Plan section below
  (`cookbook-bridge-roadmap.md`) for the full cross-app history.

---

## Build, test & CI

No test framework — every check is a plain `node`/`python3` script run
against the real source. Local gates before every PR (all of these also run
in CI — see below):

```bash
# JS syntax (every tracked .js file)
for f in $(git ls-files '*.js'); do node --check "$f"; done

node tools/test-naming.js              # resolver/precedence unit tests
python3 tools/validate-overrides.py    # program-overrides.json shape
node tools/test-mc-suggest.js          # weight-suggestion math
node tools/test-mc-maxout.js           # 1RM/Epley math
node tools/test-mc-strain.js           # session-kcal + 0-21 daily-strain math
node tools/test-mc-readiness.js        # per-muscle recovery-curve math
node tools/test-mc-quick-pump.js       # history-aware selection incl. mc-readiness.js integration
node tools/test-mc-quick-pump-catalog.js  # compound-anchor selection vs. the real catalog (audit F-05)
node tools/test-mc-bridge.js           # cross-app bridge read layer
node tools/test-mc-sync-merge.js       # mc-sync.js merge logic
node tools/test-mc-archive.js          # workouts past the newest 200 are archived, not dropped; CSV export; backup nudge (R7)
node tools/test-mc-error-beacon.js     # field errors sent once, signed-in only, spaced, trimmed (E / D-35)
node tools/test-mc-report.js           # Report a problem: queued first, only accepted rows leave, fingerprints match the beacon (FB1)
node tools/test-field-reports-sync.js  # report/crash -> redacted GitHub issue, de-duplicated; labels/PRs/close -> status (FB2, FB5)
NODE_PATH=... node tools/test-ops-signals.js   # phase18 SQL executed in PGlite: producer, RLS, grants, cascade (#421); needs @electric-sql/pglite
node tools/test-mc-program-progress.js # per-program day model (continuous days, rest-as-data)
node tools/test-mc-program-tabs.js     # program-landing list model (adaptive depth, day numbers)
node tools/test-mc-sw.js               # service-worker fetch strategy (L1, L3, L4, L5)
node tools/test-mc-sw-update.js        # SW update lifecycle + offline banner (L2, U4)
node tools/test-mc-offline-prefetch.js # program prefetch: Save-Data/2G + real-success check (L8); cache-version record + verify() (R3)
node tools/test-mc-outbox.js           # per-set cloud writes made offline are queued and replayed (R3 / D-19)
node tools/test-mc-sync-runtime.js     # mc-sync.js real pull/push/reload cycle (S1-S5)
node tools/test-mc-persist.js          # storage-persistence request, mc-finish.js (L6 partial)
node tools/check-gesture-contract.js   # overscroll-behavior + touch-action on hot tap targets (U1, U3)
node tools/test-mc-numeric-guards.js   # every exported calculation is finite + non-negative (FIX-03, L-03..L-06)
node tools/test-mc-pmc-confusion.js    # PMC week-3/4 intensifier rotation (Phase 2.5, PG-1/PG-3/PG-4)
node tools/test-mc-cluster-reps.js     # cluster sets are summed, not truncated (Phase 2.3, P2-08)
node tools/test-mc-classify.js         # one equipment resolver + the progression arithmetic on it (Phase 2.4)
node tools/test-mc-muscle-classify.js  # one muscle taxonomy, catalog-first (Phase 2.2, DB-*/P2-14)
node tools/test-mc-biomech.js          # substitute-picker movement-pattern coverage + catalog-master fallback (audit F-02)
node tools/test-mc-catalog-integrity.js # exercise-catalog.js equipment/master field corrections (audit F-08)
node tools/test-mc-day-key.js          # dated set-log day key + the legacy-label upgrade (Phase 5.1, FIX-06)
# these need a static server + Playwright (see verify.yml)
node tools/test-mc-exercise-identity.js http://localhost:8080   # history keys name the exercise, not its position (Phase 2.1, EN-1/EN-8); whole-name keys, readable History, planned-load prefill (R4)
node tools/test-mc-pr-scope.js http://localhost:8080            # a PR belongs to the LIFT, not the page it was logged on (go-live assessment)
node tools/test-mc-overlay-stack.js http://localhost:8080      # two surfaces at once: hop buffer vs Finish sheet, nav vs Session Complete, row tap vs hop (collision review)
node tools/test-mc-setlog-concurrency.js http://localhost:8080  # two-tab set-log durability (FIX-01, L-01)
node tools/test-mc-store-resilience.js http://localhost:8080    # corrupt-store shapes, 5 pages (FIX-04, L-03)
node tools/test-mc-crash-recovery.js http://localhost:8080      # process kill + cloud rehydrate (FIX-02, L-02)
node tools/test-mc-crash-journal.js http://localhost:8080       # SIGKILL 300 ms after a tick/untick: the IndexedDB journal puts it back (R1 step 9, T2.2)
node tools/test-mc-session-durability.js http://localhost:8080  # week round trip, mid-rest refresh, focused draft, untick, Finish, import, wake lock, rest-end bar, add set/skip, reorder, sheets, Back (flagship readiness R1/R2/R5)
node tools/check-tap-intent.js http://localhost:8080          # an in-card control never also checks the card off; dialogs above nav/hop bar; Session Complete fits 320x568 (QA collision audit)
node tools/check-touch-targets.js http://localhost:8080      # every page x dark 390/430 + Sand 390: controls under 48px, icon-only controls under 3:1; ratchet in tools/touch-budgets.json (UX review #3)
node tools/check-set-rows.js http://localhost:8080            # every logger page at 320: weight/reps boxes >= 44px, every logger control on screen (app audit B-02)
node tools/test-mc-swap-vs-override.js http://localhost:8080   # PM name override + today's swap: the card shows the swap its sets are saved under, at load and when the override lands late (app audit B-04)
node GO_LIVE/flagship-audit/scenarios/fa-repro.js http://localhost:8080   # the 23 flagship-readiness journeys (R1-R5)
node GO_LIVE/flagship-audit/scenarios/fa-engines.js                       # progression/max math + deletion-record merge (R1/R4)
node GO_LIVE/flagship-audit/scenarios/fa-offline-sw.js          # the REAL service worker, served as the production origin: offline screens, deploys (R3); starts its own HTTPS server
# needs a direct Postgres URL; SKIPS without one rather than failing
SUPABASE_DB_URL=... pytest tests/test_rls.py   # 7 cross-user attacks + the phase-12 constraints (TEST 5)
                                              # plus the Phase 5.4 world-readable leak scan
python3 tools/build-sw.py --check      # committed sw.js matches the tree
node tools/build-bundles.js --check    # workout-core.js / workout-logger.js match their members (J / D-40)
python3 tools/check-script-manifest.py --check   # clone pages load identical module lists
node tools/gen-schedules.js --check    # mm/hv schedule records match mm-data.js + hv-block.html
node tools/test-mc-gen-schedules.js    # deload-week eligibility rule — no block's own peak week gets flagged (audit F-03)
python3 tools/apply-head-contract.py --check     # canonical <head> block + PWA tags on every page
node tools/test-head-boot-guard.js     # real generated head-boot script: cold-launch guard + error capture (L7, S6)
node tools/check-program-colors.js     # mc-pm-data.js vs dashboard.html vs mc-theme.js
python3 tools/gen-program-css.py --check  # dashboard.html .cat-card/.rail-card CSS vs mc-pm-data.js
node tools/check-day-colors.js         # governed training-day palette
node tools/validate-programs.js        # multi-week intensifier coverage (mm-p1/p2/p3.html)
node tools/check-set-schemes.js        # rendered set/rep scheme vocabulary
node tools/test-mc-setlog-plan.js      # planned-set count derived from the prescription
node tools/test-mc-streak.js           # one streak, counting prescribed training days (Phase 4.1)
node tools/test-mc-macrocalc.js        # nutrition goal calculator vs published Mifflin-St Jeor / Atwater
node tools/check-exports.js            # global-namespace convention (MC_SNAKE / MCPascal)
node tools/check-program-data.js       # note-field + day-type vocabulary, fleet-wide
node tools/check-one-timer.js          # no orphan/duplicate/missing rest-timer implementation
node tools/check-single-impl.js        # declared shared functions exist exactly once tree-wide
node tools/check-dangling-refs.js      # no element id or global is read but provided nowhere (post-audit CI addendum)
node tools/check-log-readers.js        # every parse of mc_workout_log_v1 — and every read of an entry's own .sets — guards its shape (L-03)
node tools/check-workout-log-writers.js # every write to mc_workout_log_v1 goes through mc-log-read.js (flagship readiness R1, D-38/D-24)
node tools/check-push-chain.js         # the notification opt-in chain is reachable end to end (Phase 1.1)
node tools/test-mc-push.js             # a subscription made under an old VAPID key is replaced on load (key rotation, 2026-10-26)
node tools/test-check-deploy-artifact.js # the Rolodex leak scan: only a 404 is absent, a 5xx/network error is retried then 'unverified' (live QA, 2026-11-19)
node tools/check-docs-currency.js      # the tour renders; every non-licensed program has its guide; module list pinned
node tools/check-store-coverage.js     # store-registry.json vs mc-sync.js STORES / mc-export.js KEYS
node tools/check-topbar-inset.js       # sticky .topbar pins at top:0, absorbs the inset as padding, opaque
node tools/check-design-tokens.js      # font-weight on-scale; radius/size/hex ratchets; no cool dark neutral; no glob-closed CSS comment
node tools/check-fixture.js [url]      # the made-up athlete: declared stores, MC_LOG reads it, key pages render it (SP4)
node tools/test-mc-push-route.js       # where a tapped push opens; every sender's type and mute (SP1, SP2)
python3 tools/build-market.py --check  # no licensed content leaks into the Rolodex build
```

`tools/dom-parity.js`, `tools/ks-parity.js`, `tools/extract-shared-modules.py`,
`tools/measure-first-visit.js` (first-visit cost on emulated Slow 3G, J)
and `tools/add-pwa-meta.py` are manual / one-off tools — not wired into any
workflow below, so a green CI run does not exercise them.

**Workflows** (`.github/workflows/`):
- **`verify.yml`** — the canonical gate list (everything above, plus a
  headless-Chromium render smoke test, a contrast ratchet
  (`tools/check-contrast.js`, light-mode budgets in `tools/contrast-budgets.json`;
  `--dark` runs the same probe against dark's own `tools/contrast-budgets-dark.json`,
  informational-only until that file is seeded from a real CI run — W-I3, see
  the file's own header for why an agent sandbox can't seed it), a
  runtime performance budget (`tools/measure-session.js --check`, audit
  K-3.1/A-15 — 3 probe pages, budgets in `tools/perf-budgets.json`; the S1
  −99.5% runtime win can never silently regress again the way S5c-0 nearly
  did), and a kitchen-sink screenshot-diff visual ratchet
  (`tools/check-visual-ratchet.js`, audit DG-9 — baselines in
  `tools/visual-baselines/`), and a **complete-workout journey gate**
  (`tools/check-journey.js`, roadmap M5 — budgets in
  `tools/journey-budgets.json`). All ratchets re-baseline with their own
  `--update`/`--update-check` flag when a change is deliberate.

  **The journey gate exists because everything else inspects the app at rest.**
  Nothing else in this list ever logs a set. Three defects shipped through the
  full gate list green and were caught only by driving a session: two controls
  in the session toolbar under the 44pt floor (including the button that *ends*
  a workout), and a card strip permanently occluded by the superset hop buffer
  — that last one not a bug in any single file, but two independently-correct
  changes colliding on the one engine family neither was tested against. It
  drives one page per card engine and asserts the session can be completed, no
  control is unreachable at any scroll position, nothing overflows sideways, and
  the controls the session shell owns clear 44×44. Its safe-area check is
  deliberately a **source** check, not a runtime one: `env(safe-area-inset-top)`
  is 0 headlessly, so an inset-aware `calc(54px + env(...))` and an inset-blind
  `54px` are indistinguishable at runtime — the first version of that check
  passed on known-broken CSS because it was testing its own override.
  **Phase 3.5 added a subsystem pass** to the same tool, for three features
  that ship on real pages and were driven by nothing in this list: guided mode,
  the conditioning interval timer, and the voice module's injection. It found
  three defects on its first run and a fourth on its first CI-shaped run —
  guided mode was silently unreachable on eight pages (its step selector named
  `.ex-card, .ss-card` while `mc-setlog.js`'s own unit selector is
  `.ex-card, .ss-ex, .ex-item`, so those pages got a working set logger and no
  entry button, with no error), and four controls sat under the 44px floor,
  every one of them the only way OUT of something: guided mode's exit (32px)
  and entry (39px), the interval timer's back button (17×24) and its three run
  controls (43px). Voice is deliberately a load-and-publish assertion, not a
  drive — `mountButton()` is an intentional no-op and `SpeechRecognition` does
  not exist headlessly, so driving it would test a stub.
  Called by both `pr.yml` and `pages.yml` so a PR runs exactly what the
  deploy runs. `cross-repo-drift` (the Mikes-Cookbook shared-module
  byte-identity check) is deploy-only by design — it fails by construction
  between a shared-module PR merging here and the matching cookbook PR
  landing there, so it must not gate pull requests.
- **`pr.yml`** — runs `verify.yml` on every pull request.
- **`pages.yml`** — on push to `main`: runs `verify.yml` (with
  `cross-repo-drift: true`), regenerates `sw.js` with a run-scoped cache
  version, strips `*.dc.html` design comps from the deploy artifact,
  **minifies the artifact's JavaScript** (`tools/minify-deploy.js`, terser
  pinned at 5.36.0 in a scratch prefix — Phase T2.3), and publishes to GitHub
  Pages. The repository is never minified; `verify.yml`'s `minified` job builds
  the same minified tree from a copy and drives the smoke, journey, durability,
  crash-journal, identity and flagship-scenario gates against it, so the code
  that deploys is code those gates ran. Bump terser in both files together.
  The Rolodex build (`market-deploy.yml`) is not minified.
- **`market-deploy.yml`** — on push to `main`: extracts the licensed-
  content-free tree (`tools/build-market.py`, driven by
  `content-manifest.json`) and force-pushes it to `MC-Training-Rolodex` as a
  single fresh commit.
- **`weekly-checkin.yml`** — Sunday 14:00 UTC cron that calls the
  `weekly-checkin` Supabase Edge Function.

---

## Documentation currency rule — keep Quick Tour & Program Guides current

**Permanent rule.** Any time a change adds or meaningfully alters a
**user-facing feature** — something a trainee needs to discover or learn how
to use — update the matching onboarding doc in the same piece of work:

- **App-wide feature** (dashboard, Conditioning Corner, calendar, macros
  search, substitute picker, etc.) → update **`quick-tour-data.js`** (the
  tour's slides live there now, not in `quick-tour.html` — see the section
  below) and/or **`quick-tour-overview.html`**.
- **Program-specific feature** (a new day type, a new intensifier, a change to
  how a specific program's split/structure works) → update that program's own
  **`<id>-instructions.html`** guide (e.g. `mc-instructions.html`,
  `mm-instructions.html`), and add an entry in **`program-guide.html`** if the
  program itself is new (see the New Program Creation Workflow below, step 4,
  for the required `dashboard.html` + `mc-pm-data.js` wiring that makes a new
  program discoverable in the first place).

**A guide page is edited in place — there is no embed to regenerate.**
Roadmap `F6` retired that pipeline: `tools/build-instructions.py`, the nine
committed `<id>-instructions.gen.js` artifacts and the `--check` gate are gone.
A program landing's Overview tab links to `<id>-instructions.html` rather than
inlining its body, so the guide page is both the authored source and the thing
the reader sees, and the two cannot drift because there is only one copy.
Editing a guide is now a one-file change. (It was inlined by `F2`'s decision
10; that made Overview 384–838 words longer than it needed to be and is why
`F6` reversed it.)

Purely internal changes (refactors, data-only additions with no user-visible
behavior change, bug fixes restoring already-documented behavior, CSS/copy
tweaks) don't require a doc update. If a feature is removed or changed enough
that existing guide copy is now wrong, update or remove that section rather
than leaving stale copy. This is independent of the planning rule above —
even a change small enough to skip the artifact/roadmap still needs its
guide entry if it's user-facing.

---

## Quick Tour & Executive Summary — the three files behind them

`quick-tour.html` is the step tour, `quick-tour-overview.html` the Executive
Summary. Two files now sit under them:

- **`quick-tour-data.js`** (`window.MC_TOUR`) — the `SLIDES` array **and**
  `slideBodyHTML(s)`, the one function that turns a slide into markup. Data and
  renderer ship together because the renderer is the only reader of a slide's
  shape; a field added to one and not the other is the drift worth preventing.
  **Correction (go-live assessment, 2026-09-15): the two CI gates this section
  used to claim read the tour's prose do not exist.** It named
  `tools/check-tour-coverage.js` (feature keywords) and tour claims inside
  `tools/check-docs.js`; neither file is in the tree and `git log --all` shows
  neither ever was, so no workflow references them. The reasoning was sound —
  a gate that reads only `quick-tour.html` would have broken the moment the
  prose moved into `quick-tour-data.js` — but the gate was never written.
  **`tools/check-docs-currency.js` (2026-09-20) closes that hole**, in three
  passes and deliberately not as a keyword grep:

  1. **Tour integrity, executed rather than inspected.** This file's own header
     says data and renderer ship together because "a field added to one and not
     the other is the drift worth preventing" — and nothing tested that. The
     gate loads `quick-tour-data.js` in a `vm` (the `test-mc-bridge.js`
     technique), asserts every slide carries the fields the renderer reads, and
     then RUNS `slideBodyHTML()` over all 18. A renderer that throws on a real
     slide is the drift, and only executing it finds that. It corrected its own
     first draft on contact with the data: the closing slide has no `steps`,
     because it carries `finish` instead, so the rule is "one or the other".
  2. **Program guide coverage.** `program-guide.html` builds its links at
     runtime (`href="' + p.id + '-instructions.html"`), so there is no static
     list to compare and the only thing that can be wrong is a missing FILE —
     the page renders a link straight to a 404. Licensed programs are scoped
     out by reading `content-manifest.json`'s own `licensed` keys, the same
     reasoning `tests/test_rls.py` records for reading that file directly: a
     second copy of the list is free to drift from the one the build enforces,
     and a brand term hardcoded into a shared tool is what
     `build-market.py --check` exists to catch.
  3. **A new-module tripwire, not a classifier.** A gate that tried to decide
     which of the 95 `mc-*.js` modules are user-facing would be guessing, and a
     wrong guess silently exempts a real feature forever. So it does not guess:
     it pins the list, and a module appearing or disappearing fails with one
     instruction — decide whether it is user-facing, update the tour if it is,
     then update the list. That is the only part of "remember to update the
     docs" a static gate can honestly enforce.

  Proven to fail on five shapes before landing: a slide missing a required
  field, a renderer that throws, `window.MC_TOUR` renamed away, a new shared
  module, and a flagship program losing its guide page.
- **`quick-tour.css`** — the 184 lines of layout that were inline in
  `quick-tour.html`, so the step tour and the one-page view cannot look like
  different products.
- **`quick-tour-full.html`** — every slide as one scrollable document, with a
  contents list. One step at a time is right for a first open and wrong for
  looking something up later. Linked from the tour's top beside the Executive
  Summary link, and from the Summary's foot.

**Leaving the inline `<style>` put 184 lines in front of
`tools/check-design-tokens.js` for the first time**, which is worth knowing
before moving any other page's CSS out: the gate scans tracked `.css` files
only, so every inline block in this tree is unmeasured. It found two real cool
dark neutrals (a bespoke blue-biased gradient on the scene frame, the same
shape `premium-design-roadmap.md`'s `P5` found on the card surface), now
remapped onto `--ink-*` by measured luminance. 22 `font-size` and 3
`border-radius` literals had exact `--fs-*`/`--r-*` equivalents and were
converted with zero pixels moved; the remaining 7 sizes, 10 radii and 2 hexes
have no token and **raised the ratchet** (`tools/design-token-budgets.json`:
90/147/84 → 97/149/94). That increase is previously-unscanned CSS entering the
gate's view, not new declarations — tokenizing the rest is its own change.

**The bigger find: the tour had no light theme at all.** Its own `:root`
declares `--bg`/`--text`/`--muted`/`--gold`, which outranks `base.css`'s
`html[data-theme="light"]` token flip, so on the Sand ground it kept handing
out white text, slate captions and the brand gold — which `base.css`'s own
`--accent` comment measures at **1.88:1** on cream. It survived because only
ONE slide is on screen at a time: `check-contrast.js` counted 7 findings and
the budget was 6. Rendering all 18 at once turned the same defect into **105**.
Both pages now carry a light block (`quick-tour-overview.html` had one that
never covered its own `--gold` or its slate body text). Measured three times,
stable: `quick-tour.html` 7 → **0**, `quick-tour-overview.html` 15 → **0**,
`quick-tour-full.html` **0**, and all three budgets are lowered to 0 by hand —
not with `--update`, which `P4` records as untrustworthy from an agent sandbox.

- **`mc-pdf.js`** (`window.MC_PDF`) — a hand-rolled PDF 1.4 writer behind the
  Executive Summary's **Export PDF** button. No library, no build step, the two
  Core-14 fonts every reader already has, so nothing is embedded or fetched and
  it works with zero signal from the SW cache. It reads the page off the **live
  DOM** rather than re-describing it: that page is hand-authored prose that
  changes whenever the app does (the Documentation currency rule above), and a
  second copy inside a generator is exactly the drift that rule prevents.
  `.no-pdf` opts an element out; a per-call `styles` map says which class is a
  heading, and `skip` drops chrome. Two things to know before changing it: text
  is written as **WinAnsi bytes**, so anything outside that encoding is folded
  or dropped (`FOLD` — this app's copy is full of emoji, and a dropped glyph
  beats a byte a reader rejects); and the xref offsets are counted in **string
  length**, which is only also the byte length because every character is ≤ 0xFF
  by then — a UTF-8 `Blob` would silently invalidate all of them.

---

## New Program Creation Workflow

Whenever asked to **create a new program**, follow this pipeline exactly:

1. **Plan first** — produce an artifact/roadmap entry covering the objective,
   scope, and phases; creating it is sufficient to proceed directly to code
   (see the Planning rule above) — no separate approval wait required.
2. **Build the program HTML page** — follow the 7-day layout standard and
   station-anchoring constraints documented below. All new programs use
   `5-on 2-off` and the 7-card day structure. **Then run
   `python3 tools/apply-head-contract.py`** so the new page picks up the
   canonical `<head>` block (manifest link, install meta, theme-color, the
   before-first-paint theme + PWA cold-launch boot) and the `mc-sw-update.js`
   tail tag. Never hand-write those tags — `--check` runs in CI and the block
   is regenerated, so a hand-added copy is drift, not a contribution. The page
   still needs `<html lang>`, `<meta charset>` and a `viewport-fit=cover`
   viewport of its own; the tool verifies those but won't write them.
3. **Register in `mc-pm-data.js`** — add a new entry to the flagship programs
   array (before the `MARKET:STRIP` block) unless the program uses licensed
   influencer content, in which case place it inside the MARKET:STRIP section.
   Required fields: `id`, `icon`, `name`, `meta`, `color`, `desc`, `href`, `splits`.
4. **Add the program's bespoke look to `dashboard.html`** — `#flagGrid`, the
   Home screen's `.prog-rail`, and `.influencer-grid` all render their markup
   automatically at runtime from `MC_PM_DATA.programs` (`renderProgramCards()`,
   top of the big inline `<script>` in `dashboard.html`) — a new entry in
   `mc-pm-data.js` with `tier: 'flagship'` or `tier: 'influencer'` is enough to
   make the card and (for flagship) its rail tile appear with no HTML to hand-write.
   Two things still need a matching hand-added block per new `id`, since they're
   bespoke per program and not derivable from data alone:
   - **CSS** — add `.cat-card.<id>` / `.rail-card.<id>` (background gradient,
     border-top, `.cat-tag` color) inside the `#scr-programs` / `#scr-dashboard`
     scoped rule groups, next to the existing per-id blocks. `border-top`'s hex
     is what `tools/check-program-colors.js` enforces against `mc-pm-data.js`'s
     `color` field for *both* the grid and rail blocks — keep it in sync. That
     same gate also enforces `mc-theme.js`'s `FALLBACK` map, so a new program
     needs an entry there too — it is the only copy of the color used on pages
     that never load `mc-pm-data.js`; everywhere else `mc-theme.js` derives the
     palette from the data file at call time (audit G-01). Do
     **not** add a `.cat-designer` color rule — `#scr-programs .cat-designer`
     is set to `display:none`, so flagship/influencer cards never show it; only
     the separate "Your Programs" / "Published Programs" tiers render that line.
   - **Icon** — add an entry to the `PROGRAM_ICONS` map inside `renderProgramCards()`
     (stroke/fill/path or circles) keyed by the new `id`; it's shared by the
     rail (19px) and grid (18px/15px) renders, so there's exactly one icon
     definition per program, not two. For an **influencer** program, add the
     entry inside the map's existing `MARKET:STRIP influencer-icons` comment
     block, alongside the other influencer ids, not above it with the
     flagship entries — anything outside that block ships in the public
     Rolodex build. A per-program dynamic UI hook (like the live-streak badge
     on one of the influencer cards) belongs on the *data* object as a plain
     boolean flag (see `liveBadge` in `mc-pm-data.js`) rather than an
     `if (p.id === '<name>')` check in `dashboard.html` — a literal influencer
     name/id comparison in shared, unwrapped code is exactly what
     `tools/build-market.py --check`'s brand-term scan is there to catch.
   The `.topbar-sub` program count is computed from the rendered `#flagGrid`
   cards at runtime — no manual count to update.
5. **Commit and push to a feature branch in `4-Weeks-to-Open-`.**
6. **Create a draft PR targeting `main` of `4-Weeks-to-Open-`.**
7. **Merge to main** → the deploy pipeline auto-propagates all changes to
   `MC-Training-Rolodex`. Never push directly to the Rolodex repo.

## Repository relationship & deploy pipeline (IMPORTANT)

`4-Weeks-to-Open-` is the **master repository**. `MC-Training-Rolodex` is a
**downstream deploy target**, not a place to push directly.

- There is an automatic deploy function: once changes are pushed to
  `4-Weeks-to-Open-`, they are propagated/applied to `MC-Training-Rolodex`
  automatically (the Rolodex is the market/public build, with licensed
  influencer content stripped via the `MARKET:STRIP` markers).
- **Do all work in `4-Weeks-to-Open-` and push there.** Do NOT manually push
  to `MC-Training-Rolodex` (its `main` has an unrelated history and is managed
  by the deploy pipeline). Manually overwriting Rolodex `main` would be
  destructive and is never the right move.

## Active Development Plan — launch-roadmap.md

> **The governing plan is now [`launch-roadmap.md`](launch-roadmap.md)**
> (approved 2026-07-12): a phased launch-readiness roadmap (L0–L6) driving
> the app to a finished product — installable PWA + commercial layer, with
> L6 as the definition of done. Each phase gets its own artifact/roadmap
> entry before code (per the Planning rule above — phases through L4 were
> gated by the now-deprecated executive-summary approval instead, since they
> predate this rule change), and an AskUserQuestion gate before the next
> phase. The section below is the previous plan, kept as a historical
> record; its two open closeout items (Task 3.2, `exercisedata.json`
> retirement) are absorbed into roadmap Phase L0.

> **Companion cross-app plan:** [`cookbook-bridge-roadmap.md`](cookbook-bridge-roadmap.md)
> (approved 2026-07-15) governs the two-way data bridge between this app and
> Mike's Cookbook, toward a joint launch as two linked PWAs (B0–B5). Its final
> phase folds into launch-roadmap.md L6. Same gate discipline: each phase
> needs its own artifact/roadmap entry before code (see the Planning rule
> above — B0–B5 were gated by the now-deprecated executive-summary approval
> instead, since they predate this rule change). Scratch-listed
> (`content-manifest.json`), so it never ships to the public Rolodex build.
>
> **B0 shipped (2026-07-15):** `mc-sync.js` gained a `CONSUME` map that pulls
> `mc-cookbook:mealplan` read-only from Mike's Cookbook (never pushed — one
> writer per store); `mc-bridge.js` is the shared, read-only cross-app view
> (`todaysMeals`/`todaysWorkout`/`macroTargets`/`recentActivity`/`today`),
> **byte-identical to the copy in Mikes-Cookbook** and gated by
> `tools/test-mc-bridge.js`. Macro targets come from the already-shared
> `mc_macros_v1.goals`, not a workout-only store.
>
> **B1 shipped (2026-07-15):** `mc-macros.js` (dashboard's Nutrition tab)
> gained a "Today's Planned Meals" card built on `mc-bridge.js` — lists today's
> cookbook-planned meals (title/icon/macros denormalized onto each meal entry
> by the cookbook, since this app never loads `recipes-data.js`), a one-tap
> **Log** button that writes into the shared `mc_macros_v1` (never back into
> the cookbook-owned plan store), and a plan-vs-target readout. `mc-bridge.js`
> now loads immediately before `mc-macros.js` (not near `mc-sync.js`) so
> `window.MCBridge` exists at first render.
>
> **B2 shipped (2026-07-15):** `mc-bridge.js` gained `likelyTrainingDays()` — a
> real historical weekday-training pattern from `mc_workout_log_v1` (this app's
> own store), consumed by the cookbook to bias its Smart Week / Macro Smart
> Generator toward higher protein on likely training days. Also fixed a real
> bug from B0/B1: `perServingMacros()`'s fallback used the wrong macro field
> names (`kcal/p/f/c` instead of the cookbook's real `calories/protein_g/
> fat_g/carbs_g`), which would have logged zero macros for any real planned
> meal — now normalizes correctly. Also: any pulled `CONSUME`-store change now
> arms `mc-sync.js`'s one-shot reload (previously only owned-store pulls did),
> since consumer stores have real rendered surfaces now.
>
> **B3 shipped (2026-07-15):** a real architecture correction — the two apps
> are actually **same-origin** (`mcross2298.github.io`, different path, not
> two separate origins as B0 assumed), so same-device `localStorage` (and the
> Supabase session, since both apps use the same project ref/default storage
> key) is already shared by the browser; the sync bridge remains the
> cross-device/partitioned-storage safety net, not made redundant by this.
> `dashboard.html` gained a compact cross-app "Today" strip
> (`populateTodayStrip()`, near the momentum strip) summarizing today's
> cookbook-planned meals + macro goal, hidden with no bridge data. The
> Rolodex-only one-way cookbook nav icon is now paired with an always-visible
> standalone-build link (absolute URL, `MARKET:STRIP`-gated so the Rolodex
> build still gets its own relative-path version) — first persistent,
> two-way nav between the apps.
>
> **B4 shipped (2026-07-15):** `mc-account.js`'s sign-in copy now mentions
> Mike's Cookbook (the cookbook's already mentioned the workout app). A real
> defect from B3 was found and fixed here too, on the cookbook side: its new
> workout-nav button silently overlapped the pre-existing account button at
> the same position slot. `mc-install.js` and `mc-backup-status.js` (this
> repo's originals) are now shared, byte-identical modules with the cookbook
> — `mc-backup-status.js` was adjusted to re-query its DOM element on every
> render rather than cache it once, since the cookbook's SPA rebuilds Home's
> DOM on every visit and a cached reference would go stale there.
>
> **B5 shipped (2026-07-16) — session-verifiable half only; owner sign-off is
> the remaining gate:** `mc-sync.js`'s merge functions (browser-only IIFE, not
> `require()`-able) now have a `module.exports` hook exploiting function-decl
> hoisting, tested against the real source via `tools/test-mc-sync-merge.js`
> (vm-sandboxed, same technique as `test-mc-bridge.js`) — 24 real
> conflicting-fixture assertions. A real CI gap was found and closed: neither
> repo's `pages.yml` ran the bridge/sync tests before now, and Mikes-Cookbook
> had no copy of `test-mc-bridge.js` at all despite owning a byte-identical
> `mc-bridge.js` — both fixed. A full cross-app QA loop was verified
> headlessly end-to-end for the first time (prior phases only tested in
> isolation) — 7 checkpoints, zero console errors. Offline/SW verified live
> where the environment allows; this app's `sw.js` has a pre-existing
> (predates this roadmap) hardcoded production-origin guard in its fetch
> handler, so true offline-reload is only observable on the real deployed
> origin, not localhost — documented, not silently skipped. `mc-export.js`
> reconfirmed to already exclude CONSUME-only stores correctly. **Not done,
> and can't be from this environment:** the real-device QA matrix (iOS
> Safari, Android Chrome, installed-PWA), and confirming actual Supabase
> reconciliation across two signed-in physical devices — both are the
> owner's to close before B5/L6 can be called truly complete. Full
> breakdown in `cookbook-bridge-roadmap.md`'s B5 section.

> **Companion program-view plan:** [`program-day-view-roadmap.md`](program-day-view-roadmap.md)
> (opened 2026-08-23) refactors the **Strength & Supersets** (`ss`,
> `cat-strength.html`) view from a static split picker into a day-by-day
> module: paginated weekly schedule bar, stateful day hero, automatic
> progression, rest-day recovery state, program context drawer (`D0–D3`).
> Four decisions locked there via `AskUserQuestion`. Scratch-listed
> (`content-manifest.json`), so it never ships to the public Rolodex build.
>
> **D0–D3 shipped (2026-08-23).** The finding that shaped the whole design:
> **day-level completion cannot be derived from history on a multi-day SPA
> page.** `cat-strength.html` serves all five training days and all six weeks
> from one page and does not set `MC_PID_OVERRIDE`, so `mc-finish.js`,
> `mc-setlog.js`, `mc-session.js` and `mc-summary.js` all resolve the same
> `pageId` (`cat-strength`) for Legs Week 1 and Arms Week 6 — and the log
> entry's only other identifying field, `workoutName`, is `document.title`, a
> constant. `MC_PID_OVERRIDE` is not the fix either: every consumer captures
> it at **module load**, so setting it when a view opens would be read by
> nobody. So `mc-program-progress.js` / `mc_program_progress_v1` records the
> prescribed-day identity explicitly at completion time, keeping the banked
> entry's `logId` so a completed day still deep-links to
> `workout-detail.html`. **No Supabase migration** — there are no
> `user_programs`/`program_days` tables and none were added; cross-device
> coverage rides the existing sync layer under `dictBase`, the per-key
> strategy `mc_weekly_overrides_v1` already uses. Day numbers are continuous
> across the block (Day 8 = week 2 pos 1) and **rest positions are data**: a
> training day is ranked among the week's non-rest positions, so a program
> resting mid-week maps onto its order with no renderer change (68 assertions
> in `tools/test-mc-program-progress.js`, vm-sandboxed against the real
> source). `mc-finish.js`'s `_FW.confirm()` — its one completion point — now
> emits `mc:workout-finished`; inert on the 77 other pages that load it.
> Two defects came from **driving the page, not reading it**: the drawer
> originally used `data-act` with the same values (`reorder`, `cancel`) as
> `mc-card-actions.js`'s own sheet sitting hidden in the same document, so a
> document-wide query opened the wrong sheet (now `data-mpm-act`); and the
> hero art band hardcoded `#101011` as its gradient end, rendering a muddy
> grey slab on the cream light-theme card (now a token). A pre-existing bug
> was fixed in passing: `resumeLastWorkout()` set `activeWeek` and then had
> it overwritten with 1 by `showWorkout()`, so resuming a Week 4 session
> always reopened Week 1. The Onyx landing hero (`mc-program-hero.js`) is
> removed from this page only — the day module supersedes it; every other
> `cat-*.html` still mounts it.
>
> **Known, not fixed here:** `.mc-surprise-btn` (`mc-surprise.css`) and
> `.inst-header-link` render ~35px tall, under the app's 44pt touch floor,
> on every page that carries them. Raised to 44px scoped to this page's
> `.pd-links` block; the fleet-wide shortfall is pre-existing, is caught by
> no gate today (`check-journey.js` only measures session-shell controls on
> 6 pages), and wants its own change.

> **Successor plan:** [`program-flow-roadmap.md`](program-flow-roadmap.md)
> (opened 2026-08-23, `F0–F5`) corrects **where** the day module lives, gives
> the program page a real landing, and ends the multi-day accordion. It exists
> because `D0–D3` put the week bar + day hero on `cat-strength.html`, which is
> the *landing*, not the home screen — comparing the reference app's two screen
> sets shows they are two different screens, and the program-identity half lost.
> Ten decisions locked across two `AskUserQuestion` rounds. Scratch-listed
> (`content-manifest.json`), so it never ships to the public Rolodex build.
>
> **F0 shipped (2026-08-23):** the day module moved to `dashboard.html`'s Home,
> keyed to `mc_active_prog`, so it is instantiated **once** instead of once per
> program and per-program work collapses to supplying a record —
> `mc-pm-data.js`'s `ss` entry gained a `schedule` block (weeks/perWeek/rest +
> one entry per training day; `ex`/`sets`/`min` are **week 1** figures on
> purpose, since duplicating 30 per-week triples would drift from the authored
> prescription in `cat-strength.html`). Custom and owner-published programs
> fall through to the old `#heroCard` (decision 4) — they have no declared rest
> pattern and inventing one is out of scope. `cat-strength.html` got its Onyx
> hero back plus a `?day=&week=` deep link for the "Start Day N" CTA to land
> on. A **real touch-floor violation** was measured, not assumed: inside the
> dashboard's padded `.hero-wrap` the week pills came out 43.72px at 390,
> 39.42 at 360 and 33.72 at 320 — seven 44px cells cannot fit 320px, so no
> padding tweak fixes it; the row became `flex:1 0 44px` + `overflow-x:auto`.
>
> **F1a shipped (2026-08-23):** `mc-program-tabs.js` (`MC_PROGRAM_TABS`) +
> `mc-program-tabs.css` — the landing's `Overview | Program list` tabs, mounted
> on `cat-strength.html`. A pure renderer over `mc-program-progress.js`, with
> its list model split out and covered by `tools/test-mc-program-tabs.js` (50
> vm-sandboxed assertions against the real source), so **adaptive depth** —
> one group renders days directly, several render a group level and drill in —
> is data, and `F1b` supplies config rather than code. Three defects came from
> **driving the page, not reading it**: rows pinned to the authored order made
> reordering renumber in place and appear to do nothing; an unweighted
> equipment row came back as all seven categories `MCBiomech` knows, which is
> true and useless (now counted and frequency-ordered); and the full hero
> variant duplicated the week strip and block shape that Overview now renders
> from the real record, so the hero dropped to `variant:'trimmed'`. Two things
> were fixed rather than worked around: `mc-surprise.js`'s `isEnabled()`
> required an `onclick` attribute and so excluded every delegated-listener
> control (Surprise Me would have silently hidden itself), and
> `mc-program-menu.js` gained a `view` option so "Reorder days" opens straight
> into the sheet — reorder itself is **not** reimplemented. A CI gap was closed
> on the way: `tools/test-mc-program-progress.js` shipped with `D0–D3` and was
> never wired into a workflow, so its 68 assertions had never run in CI.
>
> **F1b shipped (2026-08-23):** the other nine landings, plus the Onyx hero
> rollout pending since `program-landing-handoff.md` — every `cat-*.html` is
> now one pattern. Three decisions were taken with the owner first, because
> the measured shape of the nine was not what the roadmap assumed: only `ss`
> has a `schedule` record (so the other nine list workouts with no day
> numbers or ticks until `F5`), two landings link to exactly ONE workout each
> (so they get Overview alone, `list:false`), and the hero rollout rides
> along. **Every landing turned out to be a flat list of destinations** — the
> drill-in lives one page further in for most programs — so only three pages
> have a real group level: one from its own authored section headings, and
> `cat-pmc` plus one licensed landing built from the page's own data, so
> config and markup cannot drift. **Two accordion layers vanish as a side
> effect**: a licensed landing's five collapsible modules and the `<details>`
> "other splits" drawers on five pages, which hid most of each program behind
> a disclosure. `mount()` now builds **no** progress record when no `def` is
> passed, rather than letting `normalize()` invent a 7-day 2-rest week and
> render it as the program's real schedule. Bugs caught before shipping: all
> four flat pages (and then all three group-level pages, for a different
> reason) carried an `MC_SURPRISE` selector that would have silently hidden
> Surprise Me; `cat-ks` actually lists **six** splits, not five, because Split
> 2 is `cat-ie.html`, which a "not a `cat-*` page" filter dropped; one program
> has no guide page at all; and `cat-pmc` carried both the hero and its own
> `<h1>`.

> **`F3` gate cleared + `F3-0` shipped (2026-08-24).** `F3` (drop the
> accordion) required its own `AskUserQuestion` gate; it is closed. The
> accordion becomes **a tappable day list that drills into the exercise
> cards** — a page opens as a list of its days, tapping one renders that day,
> Back returns to the list, and `?day=N` skips the list for an entry point that
> already knows the day. Rejected: enumerating each page's days in `cat-*.html`
> config, which would duplicate day names and order across 23 pages.
>
> **Scoping corrected four numbers the roadmap was carrying.** **13 of the 23
> pages carry licensed content, not 4** — the second licensed program's whole
> eight-page frequency family was missed — so `build-market.py --check` gates
> nearly every step of the phase rather than only its last one, and the public
> build only ever sees 10 of the 23. The **"free" finish-bar denominator win is
> already banked** by `S5c-0`: `mm-p1.html` reads `0/43` on `main` today, and
> the 26-day licensed page reads `0/33`, not `0/172` — so `F3` stands on UX and
> DOM weight alone. `check-journey.js` covered **3** of the 23, not 6. And one
> licensed workout page is attributed to one program in `content-manifest.json`
> while being linked only from the other program's landing — one of the two is
> wrong, and it wants its own change (both are stripped, so neither build is
> affected).
>
> **What the measurement found.** All 23 pages share one DOM contract
> (`.day-card > .day-header`) and **every one already has exactly one day
> `.open` at load** — the defect is not that other days are shown, it is that
> they are fully *built*: **83% of day-card DOM belongs to days the athlete is
> not training** (47,761 nodes, 8,306 in the open day; the largest page holds
> 243 set rows, 17 of them live). There are **three** day-opening mechanisms,
> not one — the eight-page frequency family already re-renders on every toggle
> and carries **no set logger at all** (`.ex-item` rows, zero `.sl-ck`), which
> is why sequencing was reordered to take that family first rather than third.
> `F3` also collides with `A-14`: rendering one day means `mc-setlog` builds
> only that day's loggers, inheriting the restore-on-build problem `S5c-0` left
> open — so the day list must stay in the DOM as rows, which the chosen design
> gives for free.
>
> **`F3-0`** extends `check-journey.js` first, before any page changes: its
> table now covers **shapes, not engines**, adding the three hand-written
> day-opening mechanisms no engine represents — `iron-engine.html` (which
> stands in for a five-page clone family of near-identical toggle bodies, and
> is the only unlicensed member of it), `hv-block.html` (inline `onclick`) and
> the largest page in the tree (re-render, 26 days / 163 exercise cards).
> 6 → 9 pages, 9/9 journeys clean. **A real hole was found in the tool while
> verifying it**: the runtime safe-area pass bailed on an unrevealable page by
> returning `skipped: null`, which the summary counts as **clean** — a page
> asserting nothing reported "inset pass clean". Harmless until now (the main
> pass fails loudly on an unrevealable page), but `F3` changes exactly that
> reveal path on 23 pages. It now bails as a named skip.
>
> **`F3-1` shipped (2026-08-24) — the eight frequency pages, `F3`'s first
> family.** `mc-freq-engine.js` renders a day **list** (tappable rows, no
> exercise row built) and opening a day renders that day alone with an
> `← All days` button; `?day=N` deep-links past the list. Each page's own
> `render()` is untouched — `renderDay()` returns a row in list mode and `""`
> for days that are not open — so the eight pages needed two one-line edits
> each. New CSS went into the stylesheet exactly those eight pages load, so no
> file was added (decision 8).
>
> **A correction the step forced:** the `F3` gate notes above say this family
> "carries no set logger at all". **That is wrong** — `mc-setlog.js`'s unit
> selector includes `.ex-item`, so it builds a strip on every row here;
> `.sl-ck` measured 0 only because strips render collapsed. The family did
> carry the restore risk.
>
> **Two defects, both from driving rather than reading.** `?day=99` rendered a
> **completely blank screen** — no rows, no day, no way back — because the
> guard checked only the lower bound, while its own comment claimed it fell
> back to the list; now clamped to the real day count. And **the session
> stopped being recorded at all**: `mc-session.js`'s `init()` returns early
> when no exercise card exists at load ("not a workout page"), which a day list
> satisfies, so its observer never wired and `save()` never ran — sets reached
> `mc_setlog_v1` while `mc_session_v1` stayed empty, costing the dashboard its
> resume banner too. **That is the `A-14` hazard `S5c-0` flagged, arriving
> through `F3`'s door on the very first family**, and it will recur on every
> remaining step, so it was fixed generally: a page that HAS day cards but has
> not rendered one yet is now **deferred, not rejected**, re-running `init()`
> off `MC_SCAN` when the first card appears. Pages with neither cards nor day
> cards still return immediately, so the other ~70 pages are unaffected.
>
> **It fixed a pre-existing bug as a side effect**, measured against `main`:
> log a set and reload, and on `main` the day reopens with the set **gone**
> (`0/38`); here reopening the day restores it (`1/38`) — the cards now render
> *after* session init, so `restoreSets()`'s poll finds the rows. Verified on
> all eight pages at 320 and 390 (rows ≥70px, Back exactly 44px, no overflow,
> zero console errors); list-mode DOM ~237 nodes, down from ~830.
> `check-journey` 9/9; the converted probe page's at-rest chrome drops
> 13.4% → 6.9% because the session toolbar correctly no longer shows on a
> picker screen, and its budget is re-baselined to match.
>
> **`F3-2` shipped (2026-08-24) — the Modality Matrix trio.** `mm-engine.js`
> (`mm-p1/p2/p3`) converted: same day list + one-workout-per-screen shape as
> `F3-1`, different mechanism underneath (this engine toggled `display:none` on
> a **pre-built** panel and drives real `.ex-card` markup through the full
> `mc-setlog` logger, not the lighter `.ex-item` rows).
>
> **The Back control and row treatment moved into `base.css`** as
> `.mc-day-back` / `.mc-day-row`. `F3-1` put them in the stylesheet its eight
> pages exclusively share — right for one family, wrong for five, since `F3`
> needs this control on 23 pages across every engine. Defined once now,
> accent-neutral (reads `--accent`), with the first family's sheet keeping only
> its brand-colour token overrides. Same reasoning `check-single-impl.js`
> enforces for shared JS helpers.
>
> **A defect found by driving, whose cause was not where it looked.** The day
> list overflowed horizontally (395px in a 390px viewport) and the overflowing
> element was PROGRAM SUMMARY — which this change never touched.
> `mc-summary.css` hides `.sum-section` behind `body.mcs-stat-active`, a class
> `mc-summary.js` only adds once it finds exercise cards; on a day list there
> are none, so the rule never applied and the block summary rendered **fully
> expanded**, exposed purely because the cards moved. Now hidden on the list
> and left alone in day mode, where that class governs it as before.
> **This is the same shape as `F3-1`'s `mc-session.js` bug** — a module keying
> off "are there cards at load" — and it is the **third** such module found
> (`mc-session.js`, `mc-summary.js`, plus `mc-finish.js`'s already-fixed
> counter scoping). Any remaining `F3` step should look for a fourth rather
> than assume there isn't one.
>
> Rest days stay informational rows (never a destination); conditioning days
> open their panel; the week tabs stay on both screens on purpose — decision 9
> rejects an in-page DAY switcher, and a week is the same day's prescription,
> verified live re-rendering an open session onto a new scheme. `?day=N`
> (clamped, rest days rejected) and `?week=N` deep-link. Verified on all three
> pages at 320/390/430, session round trip intact on `F3-1`'s `MC_SCAN`
> deferral with no further change. `check-journey` 9/9. **Runtime measured:**
> DOM 2082 → 313 elements on the list / 761 in an open day, `querySelectorAll`
> 302 → 122/s.
>
> **Known, not fixed (pre-existing, verified on `main`):**
> `tools/measure-session.js` reports `timer confirmed running: false` on
> `mm-p1.html` — its rest-timer probe never starts a timer there, so that
> column measures idle rather than the load it names. Identical on `main`, so
> `F3` did not cause it, but the perf gate is weaker on that page than it looks.
>
> **`F3-3` shipped (2026-08-24) — the five Kitchen Sink pages.** `ks-engine.js`
> converted: same day list + one-workout-per-screen shape, and the third
> distinct mechanism — this engine already rebuilt `#app` on every week-tab
> change, so the list/day split rides the render path it already had.
>
> **Every day type is a destination here**, unlike the Modality Matrix trio
> where a rest day is a list-only card. That is a difference in the **data**,
> not a change of mind: these rest and active-rest days carry three authored
> recovery rows each (the Weekly Layout Standard's info-card panels), so there
> is something to open. The four day types' session name, icon and colour were
> four separate literals inside `renderDay()`'s branches; a row and the card it
> opens now both read one `dayChrome(day)` table, so they cannot drift apart.
>
> **The fourth "cards at load" module — found, and fixed once for the fleet.**
> The `F3-2` note above said to look for a fourth rather than assume there
> wasn't one. There was: `mc-summary.js` again, through a different door. These
> five pages carry a **pre-authored** `.sum-section` in their HTML (the trio
> builds its own at runtime), so on the day list it rendered fully expanded and
> cost **631px** of page height. Rather than patch a third engine, the rule now
> lives in the module that owns the summary — `recompute()` hides
> `.sum-section` when no exercise cards exist and restores it when a day opens.
> That covers pre-authored and auto-built sections alike, fixes `F3-2`'s case
> generally, and **`F3-2`'s engine-level workaround was deleted**; verified with
> no flash, sampling at 600ms as well as settled. Every remaining `F3` family
> gets it for free.
>
> Verified on all five pages at 320/390/430 (rows ≥70px, Back exactly 44px, no
> overflow, zero errors), every day type opened individually, a session round
> trip restored (`1/40`, strip `1/4 Sets`), and an occlusion pass that scrolled
> every row to centre and hit-tested it — zero occluded. `check-journey` 9/9;
> `kitchen-sink-s3` at-rest chrome 13.4% → 6.5%, budget re-baselined. **The
> visual ratchet re-baselined** — these five pages are its baselines, and page
> height went 2973 → 1108px (−63%); the diff was inspected before
> re-baselining, not after.
>
> **`F3-4` shipped (2026-08-24) — the three hand-written shapes.**
> `iron-engine.html`, `hv-block.html` and one licensed page — the three pages
> no shared engine covers. **19 of 23 done.** Each took the transformation its shape
> already matched, which is the payoff of doing the engines first: one is the
> Kitchen Sink lineage (three day types, all with authored panels, so all are
> destinations, and its per-branch chrome literals collapsed into one
> `dayChrome(day)` table), the other two are the Modality Matrix lineage (a
> pre-built panel toggled by an inline `onclick` or a bound header, and a bare
> rest card that stays list-only because there is nothing behind it). No new
> patterns, no engine touched.
>
> **No fifth "cards at load" module appeared.** `F3-3` moved that rule into
> `mc-summary.js` and these three inherited it with no per-page work — the
> first `F3` step where the class of bug that bit `F3-1`, `F3-2` and `F3-3` did
> not recur.
>
> **One pre-existing defect fixed in passing:** one page overflowed
> horizontally at 320 (324px in a 320px viewport) because its four week tabs
> are `flex:1` with no `min-width:0`, so the row floored at its text's
> intrinsic width. Verified identical on `main`, so `F3` did not cause it;
> fixed as a one-rule change since the page was in hand. `check-journey` runs
> at 390, where the row fits, so no gate would have caught it.
>
> Verified on all three at 320/390/430 (rows ≥70px, Back exactly 44px, no
> overflow, zero errors), an occlusion pass hit-testing every row — zero
> occluded, session round trips restoring on all three, and every
> session-shell control clearing 44×44 in day mode. `check-journey` 9/9;
> both converted probe pages' at-rest chrome drops (13.4% → 6.5% and 6.9%)
> and their budgets are re-baselined, since a ratchet left at the old value
> would let the chrome regress back to it and still pass.
>
> **`F3-5` shipped (2026-10-31) — the remaining STNDR pages, closing out `F3`
> at 23/23.** An alignment check found this phase's own status board stale —
> `weeks-to-open.html`, `push-pull-legs.html`, `arnold-legacy.html` and
> `legacy-prep.html` (the four pages deliberately deferred past `F3-4`/`F4`/`F5`
> since they all belong to `stndr`, which gets no schedule record) were still
> on the pre-`F3` accordion, verified by diffing their `renderDay()` against
> `bro-split.html`'s own two-mode split rather than trusting the roadmap's
> "deferred" note at face value. All four took the same transformation `F3-4`
> already proved. **One real latent bug caught before shipping:** three of the
> four read `--day-rgb` from a CSS custom property their old JS set on open and
> the F3 rewrite (matching `bro-split`'s own pattern) does not — their
> `.day-card.open` rule had no fallback value, unlike `bro-split`'s and
> `push-pull-legs`'s own rule, so removing the setter would have left the open
> day's border glow computing to nothing. Fixed with the same `var(--day-rgb,
> 212,175,55)` fallback shape those two pages already carry (their resolved
> gold accent); `legacy-prep` keeps its per-day dynamic `--day-rgb` inline
> instead, since its template already supplied it directly. Verified by
> driving all four in real headless Chromium: list/day-mode split, Back,
> `?day=N`/`?week=N`/`?phase=N` deep links, the `?day=9999` clamp, and
> touch-floor all hold; `check-journey` stays 9/9 (`legacy-prep` was already
> one of its 9 probe pages), and its two `back link` CHROME-CONTROL findings
> reproduce identically with these four changes stashed out — a pre-existing
> sandbox Chromium-build artifact, not caused here.
> `check-dangling-refs`/`check-single-impl`/`check-design-tokens`/
> `check-docs-currency`/`check-program-data`/`build-market.py --check` all
> green. `stndr-instructions.html` was checked and found to describe no
> per-page navigation mechanism at all, so there was no stale copy to correct;
> a separate, pre-existing gap found in passing and left unfixed — its program
> list and `mc-pm-data.js`'s own `meta` field both still say 4 STNDR programs
> against 5 real workout pages (Arnold Legacy is the missing one).
>
> **`F4` shipped (2026-08-24) — the day-identity contract.** `mc-program-day.js`
> (`MC_PROGRAM_DAY`) publishes `current() → {prog, week, position}` plus
> `dayNumber()`/`bank()`, covered by 39 vm-sandboxed assertions in
> `tools/test-mc-program-day.js` (wired into `verify.yml`).
>
> **Taken before `F3-5` on purpose:** the four pages left in `F3-5` all belong
> to one licensed program, while `F5`'s named targets (`hv`, `mm`) are already
> 100% converted — so the biggest build is not on the critical path.
>
> **What was wrong:** the attribution arithmetic (rank among the week's
> non-rest positions → continuous day number → `complete()`) lived **inline in
> `cat-strength.html`** and worked only because that page serves its workouts
> in-page. Every other program puts workouts on separate pages, so finishing
> there attributed nothing. That block is deleted; the page keeps only a
> resolver saying which day it has open. Pages report `position` directly when
> their day array includes rest entries, or `rank` when they list only
> trainable workouts — the rank→position conversion lives once, because a
> per-page copy gets mid-week rest patterns wrong silently.
>
> **It never invents a schedule** — banking is refused unless the program
> carries a real `schedule` record, so `mm`/`hv` register now and are correctly
> declined until `F5`. `F1b`'s `mount()` lesson applied up front.
>
> **A silent failure fixed by design.** `mm-engine.js` registers from inside
> its IIFE, which runs when that file loads — and the contract's `<script>` tag
> sat below it, so the existence guard was false, registration never happened,
> and **nothing threw**. The module now reads its resolver lazily (`provide()`
> or `window.MC_PROGRAM_DAY_RESOLVER`) so a mis-ordered page works rather than
> failing quietly — the failure mode that got `A-17` dropped. A second bug came
> from the unit test: the module read `window.MC_PM_DATA` then a bare
> `MC_PM_DATA`, identical in a browser but not in a vm sandbox.
>
> Verified end to end through the real `_FW.confirm()` on `cat-strength.html`:
> the second workout resolves `{ss, week 1, position 2}` and finishing banks
> `completed:["2"]`, cursor advancing to 3 — identical to the old inline
> behaviour, from one implementation.
>
> **`F5` shipped (2026-08-24) — the fleet rollout, `mm` + `hv`.** Three
> decisions taken with the owner: **only `mm` and `hv` get records** (their
> metas say "15 Weeks · 3 Phases" and "4-Week Block"; the other five describe
> collections — "4 Programs", "10 Workouts", "8 Programs", "7 Splits · 2 Weeks
> Each" — and keep the picker), **`mm` is ONE 15-week record** rather than
> three, and **the records are generated** with a `--check` gate. This is also
> why `F3-5` never gated `F5`: its remaining pages all belong to a program that
> gets no record.
>
> `tools/gen-schedules.js` reads each program's own data (`mm-data.js`, and the
> `WEEKS` literal in its page) and writes the `schedule` blocks into
> `mc-pm-data.js` between per-program markers. Hand-typed they are a second
> copy of the authored prescription, free to drift; derived they cannot
> disagree with the page they describe — the reasoning behind `build-sw.py`,
> `build-sw.py` and `gen-program-css.py`. **`ss` is deliberately not
> regenerated** (hand-authored in `F0`, differently shaped page data).
>
> **The record shape had to grow twice, and real data forced both — the
> generator's own assertions found them, not review.** (1) A flat `order`
> cannot express `mm`'s three phases of entirely different lifts, so
> `def.phases` carries them, re-derived from the definition on every read and
> **never persisted** — deliberately separate from `weekOrder`, which is
> ATHLETE state written by `reorderWeek()`; carrying authored content there
> would let a reorder of week 6 overwrite phase 2's real prescription, and
> `restart()` would wipe the program's own definition. (2) The 4-week block is
> neither one repeating day set nor one rest pattern — it rests at **[3,6],
> [6,7], [3,7], [4]** across its four weeks — so it is four phases of one week
> each carrying its own rest, and every rest-aware read goes through one
> `restForWeek()`.
>
> **Verified live end to end:** a phase-2 page's week 1 resolves to block
> **week 6, day 36** and a real `_FW.confirm()` banked `completed:["36"]`,
> cursor advancing to 37 — a completion attributed to nothing at all before
> `F4`+`F5`. The dashboard week strip pages the four different rest patterns,
> proving they reach the UI and not just the record.
> `mc-program-progress.js` grew 68 → **91 assertions**.

> **Companion card-layer plan:** [`card-integration-roadmap.md`](card-integration-roadmap.md)
> (opened 2026-08-19) merges two audits taken the same day against the same
> page — a TIMWOODS runtime waste audit (`A-1…A-17`) and a card UX council
> report (`R1…R5`) — into one dependency-ordered sequence `S0–S6`. They are the
> same subject on two axes (work per second vs pixels per exercise) and seven
> of their proposals collide, so they cannot be shipped independently. Four
> decisions are locked there; `mc-setlog.js` is edited in five of the six code
> steps, so it runs as one serial chain, one PR at a time. S4 carries an
> `AskUserQuestion` gate and S5 needs explicit sign-off (it reverses
> `base.css`'s recorded no-accordion decision). Scratch-listed
> (`content-manifest.json`), so it never ships to the public Rolodex build.
>
> **S0 + S1 shipped (2026-08-19):** `tools/measure-session.js` is the committed
> replacement for the two throwaway harnesses the audits used — runtime
> counters and layout metrics in one tool, counting mutation records *as
> delivered to the app's own observers*. Then the storm itself: with a rest
> timer running, mutation records fell 2983.8/s → 35/s (−99%),
> `querySelectorAll` 1061.6 → 289.9 (−73%), `localStorage` reads 1927.3 → 26
> (−99%), and all five sub-44pt controls now clear the touch floor.
> `mc-rep-progress.js`'s "clean slate then re-apply" was the amplifier — it was
> landed and measured alone first (−98% on its own) rather than assumed.
> `A-3` rewrote two persistence-key functions and was verified byte-identical
> against the old algorithm on 216 cards across 9 pages before landing. The
> active card grew 24 px, which `R5` spends by design and later steps repay.
>
> **S2 shipped (2026-08-20):** the reload-correctness step, and the gate for
> `R3`/S5. `restoreSets()` now calls the same `updateCount()` derivation a
> real check does (exposed as `window.MCSetlogUtil.updateCountByCard()`) —
> verified live: log 2 of 5, reload, badge reads `2/5` (was `0/5`). A typed-
> but-unchecked value now survives a reload too (`mc_setlog_pending_v1`), and
> the suggested-fill mechanism became a visible, ghosted value (muted color +
> italic + dashed border, not opacity, so R5's touch targets stay legible)
> that solidifies on the first keystroke or on check — verified live end to
> end including the untouched-ghost-never-persists case the ordering (A-10
> before ghosting) exists to guarantee. "Exit & discard" (D-2, the app's most
> destructive control, previously zero-confirmation and no-undo) now confirms
> naming the exact set count and snapshots the removed session to
> `mc_discard_snapshot_v1`; `mc-resume.js` (already the dashboard's session-
> banner module) offers "Restore discarded workout" from it, dropped silently
> if a newer session already exists for that page. Verified live as a full
> round trip: discard → dashboard banner → Restore → both stores byte-
> identical to what was removed. The local/cloud divergence D-2 also named is
> closed with `MC_SB.deleteSessionLog()`, scoped to the discarding page-
> load's session id. `mc-live-tracker.js`'s wake lock and catch-up alert now
> key off a new `TMR.isRunning()` instead of a CSS class only ever set under
> the List rest view, fixing Video view's screen-stays-asleep gap.
> `currentUser()` now prefers the already-cached `auth.getSession()` (as four
> other call sites already did) over a network-validating `auth.getUser()`,
> and the PR check's max-weight lookup became a page-lifetime local cache —
> together turning "4 round trips per checked set" into one insert per set
> after the first check of each exercise. Runtime numbers hold at S1's level
> (0% delta on all four counters) — S2 touches none of the mutation/scan/
> storage paths S1 fixed, by design.
>
> **S3 shipped (2026-08-20):** `.mcl-row` padding 6px → 1px and the
> SET/WEIGHT/REPS/RPE column-header row deleted entirely — active card
> 624px → 551px, no touch target shrinks. `setActiveCard()` now opens a
> card's logger the moment it becomes active, and the existing 600ms
> auto-collapse timer was extended to find and activate the next unfinished
> exercise (collapse, promote, scroll into view) — the "Log Sets" tap is now
> only needed to open a card out of order. The open card persists in
> `mc_session_v1.activeCard` and restores across a reload, including
> re-opening its day via a simulated header click (no single shared
> "open this day" function exists across the ~9 rendering engines, so a
> real click works regardless of which one wired it). A real bug surfaced
> by testing the superset case specifically, not just the common one: the
> first handoff implementation always skipped straight past a superset's
> second leg instead of promoting it — fixed and re-verified before
> shipping. Runtime holds at 0% delta; this step is presentation-only.
>
> **S4a shipped (2026-08-20):** S4 was gated and split — engines first, the
> hand-written pages second. Scoping that split corrected a plan assumption:
> there are **5** card engines, not 2 (`mm-`, `mc-pmc-`, `mc-`, `mc-s3-`,
> `ks-`), covering **39 pages**, and only **17** pages hand-write `.a-top`,
> with zero overlap — not the "~80" the roadmap carried (that was the count
> of pages loading `mc-card-actions.js`, a larger and different set). S4a
> ships the consolidated `.a-hdr` header as a shared component plus all five
> engines; the old `.a-top` rules are untouched so unmigrated pages are
> unaffected, and the new markup opts in via an `.a-hdr-card` marker.
> **R4's wireframe did not survive the real data:** it put the prescription
> inline as a compact `4×10` pill, but real prescriptions render as
> `12·10·8·8→∞·∞` and a fixed right-hand column starved `.a-head` into a
> **320px** header on kitchen-sink.html — caught by the harness, fixed by
> giving the prescription its own row. A second bug from the same pass:
> `.a-head` at `flex-basis:auto` pushed ⓘ onto a third line, since flexbox
> breaks lines on hypothetical main size; fixed with `flex:1 1 0` plus
> floating ⓘ beside the ⋯ meatball. Headers now measure 68–78px across every
> engine. Also fixed a live regression **S1 introduced**: `.mc-meatball` went
> 36→44px but `.a-top`'s `padding-right:calc(42px * var(--density))` was not
> updated with it, so at `--density:0.82` the meatball overlapped the
> exercise name by ~16px; both headers now use a fixed 54px, since they clear
> a fixed-size element. Active card 551 → 470px, full day 3868 → 3165px,
> runtime 0% delta.
>
> **S5a shipped (2026-08-20):** the owner signed off on S5, and `A-13` landed
> alone before `A-14`/`R3` per the serial rule. `A-13` turned out **not to need
> a new contract**: the audit proposed inventing `mc:cards-rendered`, but
> `program-overrides.js` already publishes `MC_SCAN` — one shared debounced
> body observer with `subscribe()`/`schedule()` — and three modules were
> already on it. So A-13 became a migration onto existing infrastructure (no
> new module, no manifest churn, removes observers rather than adding one),
> and `MC_SCAN.schedule()` *is* the "cards just rendered" signal `A-14` needs.
> Six modules moved off their private body observer + retry ladder;
> 7 of 9 ladders gone (the two left wait on the finish bar, not cards).
> `mc-rep-progress`'s observer was doing two unrelated jobs and is now split
> correctly; `mc-readiness`'s observer had **no debounce at all** (audit O-6),
> fixed as a side effect. Boot `querySelectorAll` fell 42%/19%/36% across three
> probe pages, and removing six observers cut steady-state records a further
> 57% (35 → 15/s) — cumulative **2983.8 → 15/s, −99.5%**. Also fixed a silent
> bug S4b introduced: five pages rendered `.a-notes` with no ⓘ, so the
> coaching cue was permanently unreachable (S4b's transformer keyed on a named
> `noteHtml` variable; these five render it inline). Verified live, not by
> inspection.
>
> **S5b shipped (2026-08-20) — `R3` only; `A-14` split out to S5c.** Scoping
> `A-14` first showed the two are not a sequence: `mc-finish.js` derives
> completion from a **DOM count** (`getTotalSets()` counts `.sl-ck,.set-check`
> in the document), so building loggers lazily collapses that denominator from
> **172 to 5** on `mm-p1.html` — measured — and `done >= total` would fire the
> Finish Workout modal one exercise into the session. `A-14` therefore needs
> completion accounting moved onto the prescription data first (**S5c**), and
> `R3` was not held behind it. `R3` makes `.mcl-strip` — the 48px summary row a
> card already collapsed to when finished — the **resting state of every
> card**, so a day reads as a list and exactly one exercise is expanded. That
> inverts the strip's meaning, which is the whole change: it was green (it
> only ever appeared on finished cards, so every unstarted exercise would have
> read as logged — the green moved behind `.is-done`); its dot was a hard-coded
> `✓` (now the exercise's position, swapped for `✓` on completion); and its
> `aria-label` **overrode its own text**, so the `2/5 Sets` span inside the
> button was never announced — the label is now rebuilt on every
> `updateCount()` and carries the count. Two edges found by testing:
> `setActiveCard()` collapses the others (so S3's automatic handoff is what
> closes the previous card), and `updateCount()`'s "not all done → expand"
> branch had to be narrowed to the **done→not-done transition** — unguarded it
> re-expanded all ten cards on every pass, since "not finished" is now the
> normal resting condition. Resting card 272.5 → **71.2px (−74%)**, full day
> 3165 → **1353px (−57%)**, active card unchanged, runtime **0% delta**.
> `totalSetsInDom` stays 172 through all five checkpoints — the assertion that
> proves completion accounting is untouched, and the reason `R3` is safe while
> `A-14` is not.
>
> **S4b shipped (2026-08-20):** all 17 hand-written pages migrated onto the
> `.a-hdr` markup and the old `.a-top` rule deleted — one card header in the
> tree now, not two. Five template syntaxes were involved, so 15 pages went
> through a structural transformer and the two string-concat pages were
> hand-edited (in concat form the captured `.a-reps` fragment must be
> re-entered into string context; the transformer got that wrong and would
> have shipped a syntax error). Verified in a browser on **all 17**, not
> sampled — five needed driving into a card-rendering state first
> (`run-program`/`run-workout` want a seeded custom program/workout;
> `cat-pmc`/`cat-strength`/`pmc-workout` are pickers). Headers 53–92px, zero
> console errors, no meatball overlap, all 45 inline scripts re-parsed clean.
>
> **S5c-0 shipped (2026-08-20) — a live bug the audits had not found.**
> Sizing `A-14` meant re-measuring `mc-finish.js`'s DOM-derived completion
> count on `main`, which showed it is **already wrong today**: every day of a
> multi-day block sits in the DOM at once, so `getTotalSets()` counted the
> whole block. Finishing all 43 sets of a training day on `mm-p1.html` read
> **`43 / 172 sets`**, and the auto-open completion recap — gated on
> `done >= total` — could not fire without training all four days in one
> sitting. **23 of the 78 pages** loading the module render more than one day;
> the worst holds 767 set rows across 26. Single-day pages were always correct,
> which is why it survived. The fix derives the denominator from the
> prescription (`MCSetlogUtil.plannedSetCount()`, the same `planFor()` that
> `build()` uses, so the two cannot drift — verified equal on 751 cards across
> 14 pages) and scopes both counters to the open day(s). Two findings came from
> measuring, not reading: some pages **re-render** their day cards on open, so
> no attribute mutation is ever delivered and the day-change had to come from
> `MC_SCAN`; and that subscription instantly re-created the write→observe→write
> feedback loop this roadmap exists to remove (**15 → 53.9 records/s**,
> `querySelectorAll` **291.7 → 927.1**) because `updateProgress()` wrote
> `textContent` unconditionally — fixed with A-2's write-on-change rule, final
> runtime delta 0%. `A-14` is unblocked on the total but still needs
> restore-on-build, since `restoreSets()` finds rows by `getElementById`.
>
> **Correction (2026-09-20): `A-14` (S5c) and all three `S6` items shipped
> long ago; the roadmap table was three rows stale.** `A-14`'s lazy build AND
> its restore-on-build both landed 2026-08-22 in commit `029d56c4` — titled for
> `A-16`, and carrying `S5c` with it. `mc-setlog.js` publishes
> `MCSetlogUtil.ensureRowsBuilt(card)`, and `mc-session.js`'s `restoreSets()`
> calls it for the owning card **before** `getElementById(rowId)`.
> **Verified by driving, not by reading:** `s3-back-traps.html` loads with 9
> cards and rows built for one (`[5,0,0,0,0,0,0,0,0]`); logging a set on
> **card 8** and reloading takes that card 0 → 5 rows with one restored tick
> and the badge at `1/5`, zero console errors — while `rowsInDom` stays 5, so
> card 0 is still unbuilt and the restore targets only the card that needs it.
> `S6` likewise: `A-15` is `measure-session.js --check` over three probe pages
> in `verify.yml`, `A-16` is the per-page-row delta sync in `mc-sync.js`, and
> `A-12` shipped as the Kaizen audit's `F-I2` — `supabase-vendor.js` vendored
> same-origin, injected on demand by `mc-supabase.js`'s `loadSDK()`, and held
> out of the eager precache by `build-sw.py`'s `LAZY_ASSETS`. Nothing needed
> fixing; the table did. Recorded rather than quietly ticked, because "blocked"
> is what kept `A-14` on an open work list a month after it shipped.
>
> **`A-17` (the `defer` sweep) is blocked and was pulled out of S4b.** Its
> premise — "the modules all self-initialise on `DOMContentLoaded`, so
> `defer` preserves order" — is true module-to-module and ignores inline
> scripts, which are never deferred and jump ahead of every deferred module.
> **53 pages carry a bare top-level call to a shared-module function in an
> inline `<script>`** (typically `buildTimerFloat();` immediately after
> `<script src="mc-timer.js">`), so deferring would throw a `ReferenceError`
> on load. Verified against real source, not inferred. The fix is to wrap
> those calls in `DOMContentLoaded` first — its own step, best done after S5,
> which is likely to touch the same inline bootstrap code.
>
> **`A-17` investigated in full and DROPPED (2026-08-21, roadmap Wave 5 /
> K-2.3).** The "wrap the 53 bare calls, then sweep" plan above was actually
> attempted. The wrap half completed clean — but on the mechanically
> re-derived, not estimated, real count: **66 pages / 72 call-sites**, wider
> than 53 in two ways the original count missed (a "first file wins"
> ownership model silently dropped multi-owner functions like `renderDay`,
> declared separately in both `ks-engine.js` and `mc-freq-engine.js`; and
> namespace calls like `MM.init('p1')` are exactly as unsafe as a bare
> function call but a different shape entirely). The sweep half is what
> broke: applying `defer` and live-testing every touched page surfaced THREE
> further hazard shapes no static read of "bare calls" would find — a
> page-local `render()` that's safe by name but transitively calls a hazard
> function deep in its own body; a top-level `const X = window.NS.prop;`
> declaration (wrapping it is unsafe — later code could read that binding
> before a wrapper runs); and a page's `window.MC_SURPRISE = {...}`
> config silently getting clobbered by its owning module's own same-named
> assignment once the module's relative execution order shifts later than
> the page's. None of the three is a `ReferenceError` a console-error sweep
> catches by accident — each needed deliberate live verification to find.
> Decision: drop `A-17` (roadmap's own option 3) rather than keep excavating
> — service-worker caching already makes repeat visits cheap, and the audit
> rated this item its lowest severity. All exploratory edits were reverted;
> nothing partial shipped. Full writeup: `card-integration-roadmap.md`'s
> "`A-17` — investigated in full ... and DROPPED" section.

> **Companion design-system plan:** [`premium-design-roadmap.md`](premium-design-roadmap.md)
> (opened 2026-08-24, `P0–P4`) answers a brief posed with two screenshots of a
> commercial training app: *what would it take to install that "4K" feel while
> keeping the style, themes and colours this app owns?* **It is not a resolution
> question** — neither reference screen contains anything this app cannot
> render. Measured across every stylesheet, the whole gap sat in the token
> layer. Four decisions locked via `AskUserQuestion`: full-refit foundation,
> landing + session first, **stay typographic** (no photography, so `F6`'s
> deletion of the `.pl-imgband` placeholder stands), and one accent per screen.
> Scratch-listed (`content-manifest.json`), so it never ships to the public
> Rolodex build.
>
> **What the measurement found.** **266 `font-weight` declarations, 264 of them
> ≥ 600** — two at 500, **zero at 400**: `--fw-medium:600` was the scale's
> *lightest* token, so body copy, taglines and running prose were all set in a
> display weight. **Two incompatible neutral families** — a blue Tailwind slate
> ramp in dark, a warm stone/cream ramp in light, under a *warm* gold accent.
> **21 distinct `border-radius` px literals** with no token to check a new one
> against, and **28 hardcoded `font-size` literals** on top of the 11-step
> `--fs-*` scale.
>
> **`P0`–`P3` shipped (2026-08-24/25, PRs #308–#310).** `tools/check-design-tokens.js`
> was written **before** any token change and proven to fail on the tree first.
> Then one warm `--ink-0…--ink-11` ramp **read from opposite ends by the two
> themes** — the light theme's ramp won, so light-mode output is byte-identical
> and only dark moved; plus `--fw-light`/`--fw-regular`, a `--r-*` scale,
> `--fs-display`, `--hairline` and two elevation steps. Then the 13 landings
> (boxes → hairlines, accent six places → one, inverted-contrast CTA) and the
> session surface. **A real accessibility fix fell out**: `--muted` was at
> **4.16:1, below the WCAG AA floor**, now 5.59:1.
>
> **`P3`'s finding is the one worth remembering: tokens only reach code that
> asks for them.** `P1` unified the neutrals at the token layer, but the session
> surface asked for slate *by literal* — **46 hardcoded slate hexes and 12 slate
> `rgba()` tints** — so the app's chrome went warm while the screen the athlete
> trains on stayed blue. Every value was remapped **by measured luminance, not
> by eye**, because `check-contrast.js` is a light-mode ratchet and **nothing in
> CI catches a dark-mode contrast regression**.
>
> **A trap this repo should not meet a fourth time: a token glob written
> directly against a slash inside a C-style comment forms a comment
> terminator.** `P2` introduced one in its own header comment; the comment
> closed twenty lines early, the remaining prose parsed as CSS, and it swallowed
> the entire `.pl-hero` rule — every landing rendered a 16px title and a
> transparent CTA, with **no error anywhere**. Sweeping for the shape found a
> **pre-existing** instance in `mc-light.css` that had been eating
> `html[data-theme="light"] .mcl-toggle{…}`, so the Log Sets toggle kept its
> dark colour on the cream ground — the exact bug that rule exists to fix.
> Writing the gate's own explanation reproduced it a **third** time, in
> JavaScript. `check-design-tokens.js` now fails on it; it is a **source**
> check, for the same reason `check-topbar-inset.js` is.
>
> Two other findings generalise: **an undefined `var()` invalidates the whole
> declaration**, which silently broke the four landings that deliberately don't
> link `base.css` (`cat-hv`, `cat-ie`, `cat-ks`, `cat-mm`); and the obvious
> alias idiom **`--ink-0: var(--ink-0, #000)` is a CSS cycle** that computes to
> the initial value — verified in a browser, not argued.
>
> **`P4` is half open.** The docs are done; the **ratchet re-baseline cannot be
> run from an agent sandbox** — `fonts.googleapis.com` is blocked there, so
> pages render in the `system-ui` fallback and text metrics differ from CI. Two
> runs of `check-contrast.js` on an unchanged tree disagreed on 11 pages, and
> `--update` wanted to *raise* budgets on pages nothing had touched. Enforcing
> runs are trustworthy; only `--update` is not. Five real `P2` improvements stay
> unbanked until someone re-baselines from CI (`pmc-s7-giant` 24 → 1,
> `pmc-home` 14 → 0, and three more).
>
> **Known, not fixed:** `dashboard.html` overrides `--text`/`--muted`/`--body-bg`
> itself and is **insulated from the ramp** — pre-existing, identical before and
> after. It is the most bespoke surface in the app, so it wants its own step
> rather than a silent fix inside a phase aimed at other files.
>
> **Correction (2026-09-20): it got that step, and this note has been stale
> since.** Commit `cac157c2` (2026-08-29, "Dashboard: join the ramp — Home was
> the one screen `P1` could not reach") did exactly what the paragraph above
> asks for. Measured now: `dashboard.html` declares `--text:var(--ink-11)`,
> `--muted:var(--ink-8)`, `--muted2:var(--ink-7)` in dark and
> `--ink-3`/`--ink-7`/`--ink-6` in light — every one of them a ramp read, not a
> literal — it no longer overrides `--body-bg` at all, and a grep for
> `--text:#` / `--muted:#` / `--body-bg:#` on that file returns nothing. It
> still tunes `--muted` one step from `base.css`'s default, which is the
> opposite of insulated: that is a local choice expressed ON the ramp, which is
> what `P1` was for.
>
> **`P5` shipped (2026-08-29, PR #313) — the card surface, and the gate that finds the
> next one.** Asked whether the refit reached the exercise cards, the measured
> answer split in two: the card's **type** went warm (name `rgb(250,247,240)`,
> muted `rgb(138,131,119)`), its **surface** did not —
> `linear-gradient(#0d0f12,#0a0b0d)`, blue-biased **+5 and +3**, on a true-black
> warm ground. **The ramp reaches only code that ASKS for a token**, and a
> gradient literal asks for nothing.
>
> **Why `P3` missed it is the transferable part:** `P3` swept for the Tailwind
> **slate family BY NAME**. These are bespoke near-blacks nobody ever named, so
> they were never in the query — and `check-contrast.js` is a **light-mode**
> ratchet, so dark-mode colour is unmeasured end to end. A search by name cannot
> find a value whose only defect is its value.
>
> So the gate is a property of the value: `luminance < 60 && blue − red >= 2`
> (b−r of 1 is rounding — `#101011`, `#0f0f10`). It is a **hard fail with two
> explicit lists**, deliberately **not** a count ratchet — `COOL_SEMANTIC` (9
> hues, each named with the job it does) and `COOL_PENDING` (1 named defect, may
> only shrink); a ratchet seeded at 1 would let a *different* cool dark be
> swapped in and still pass. Proven to fail on three regression shapes first.
> Also shipped: five off-scale radii onto `--r-*`, and `#2C2C2E` on the Finish
> Workout buttons → `--ink-4` (missed by `P3` for being written **uppercase**).
> Ratchets fell on their own — `distinctHex` 150 → 147, `offScaleRadii` 91 → 84.
> A pre-existing bug fixed in passing: `decomment()` deleted comment text and so
> shifted every `file:line` the tool reports — a rule on 428 was reported as 252.
>
> **A blind spot found by measuring:** the change moved **0 pixels** on all five
> `kitchen-sink` visual baselines. Not luck — since `F3-3` those pages open as a
> **day list**, so no exercise card is rendered at rest and
> `check-visual-ratchet.js` cannot see a card-level change at all. It still
> guards the day list; it no longer guards the component gallery it is named for.
>
> **Closed (2026-09-20).** Re-measured first and the blind spot is exactly as
> filed: all five pages render **zero** `.ex-card`, `.mcl-strip` and `.mcl-row`
> at rest, and `?day=1` gives each of them 5 cards, 10 strips and 21 rows. All
> five are structurally identical in day mode, so ONE day-mode entry restores
> component coverage; `PAGES` entries are now `{url, name}` because a baseline
> needs a filename a query string cannot supply.
>
> **The baseline itself cannot be written from here**, and that was proven on
> this tree rather than argued: re-running the gate in an agent sandbox against
> the CI-written baselines fails all five on HEIGHT alone (1099→1108,
> 1101→1113, 1163→1160, 937→935, 1153→1188) — the `P4` font constraint, in
> pixels. So the new entry carries `seed: true`: a missing baseline **reports
> and skips** instead of failing, the same `NO_BASELINE` shape `W-I3` already
> used for `contrast-budgets-dark.json`, and one `--update` run from real CI
> turns it into a real guard. The tolerance is scoped to entries that declare
> it — a missing baseline is still a hard failure for every other page, proven
> by removing one — so it cannot spread by accident.
>
> **`P4`'s constraint, sharpened:** `curl` reaches `fonts.googleapis.com` from an
> agent sandbox and returns **200** — headless **Chromium does not**
> (`ERR_ABORTED`, `document.fonts` empty, Manrope and the fallback both measuring
> 172px). The constraint is not "the network is blocked", it is "the *browser's*
> network is blocked", which no amount of checking with `curl` will reveal.
>
> **RETIRED (2026-09-21) — `tools/font-cache.js`.** The sharpened statement above
> is correct and the inference drawn from it four separate times was not. "The
> browser's network is blocked" does not imply "a ratchet cannot be baselined
> here"; it implies the browser should not be the thing doing the fetching.
> **Node can reach that host.** So the module fetches the CSS and the woff2
> faces with `https`, caches them outside the repo, and serves them into the
> page through a Playwright route. Measured on `dashboard.html`:
>
> | | `document.fonts.size` | Archivo | Manrope | fallback |
> |---|---|---|---|---|
> | without | 0 | 247.58 | 247.58 | 247.58 |
> | with | 45 | 219.22 | 215.38 | 247.58 |
>
> Three distinct widths instead of one measurement repeated three times, and the
> page's own height moves 1546 → 1522. **It is also the right thing for CI,**
> which could always reach Google: routing from a local cache makes a budget a
> function of this repository rather than of a third-party CDN's uptime and
> font revisions.
>
> **CONFIRMED ON CI (2026-09-21, run 185 on `3960c629`): the whole point of
> this module held.** The claim being tested is that a baseline WRITTEN in an
> agent sandbox is valid on CI hardware once fonts are routed. Both contrast
> gates ran there — they sit behind an `EXIT -eq 0` guard, so the earlier
> failure had short-circuited them and nothing had measured it — and both
> passed against the numbers committed from here, on a different Playwright
> Chromium build. That is the equivalence proven rather than asserted, and it
> is also what bounds it: a COUNT of failing elements is portable, the
> rasterised measurements in the reverted bullet below are not.
>
> **What it unblocked, all of it verified by an enforcing run afterwards, never
> by the `--update` alone:**
> - **The light budgets, re-baselined** — 329 → **299** findings. 23 pages fell,
>   17 rose. The falls include every one of the five improvements `P4` recorded
>   as "unbanked until someone re-baselines from CI": `pmc-s7-giant` 24 → 1,
>   `pmc-home` 14 → 0, `pmc-instructions` 6 → 0, `program-guide` 13 → 3,
>   `psu-strength` 18 → 9.
> - **`contrast-budgets-dark.json` seeded — `W-I3` is closed.** 141 pages, 74
>   findings, and `verify.yml`'s `--dark` step now fails the build instead of
>   only reporting. Note the number against the throwaway sandbox measurement
>   `W-I3` recorded: **587**. That figure was never a defect count — the emoji
>   and hidden-ancestor fixes in the gate removed most of it — and it should not
>   be quoted again.
> - **`chrome-budgets.json` — attempted, and REVERTED. This one does not
>   work, and the failure is the useful part.** `check-journey.js`'s `W-I2`
>   note says "a `--update` run from real CI fills both back in", so the font
>   cache was wired into that gate too and the widths measured:
>   `surprise me button` **139.2**, `program guide link` **252.1**, and
>   `back link` 80.5 → **73.7** (80.5 being the system fallback's wider
>   glyphs). Every local gate was green. **CI's `Headless render smoke test`
>   job then failed**, and `check-journey` is the only gate in that step this
>   change touched.
>
>   The reason is a real boundary, not an accident: **a text-derived width is
>   reproducible within one browser build, not across two.** CI installs its
>   own Playwright Chromium; this sandbox runs `/opt/pw-browsers/chromium`
>   (141.0.7390.37). Text shaping and hinting differ between builds by
>   fractions of a pixel, and `CHROME_EPSILON` is **0.3**. Pinning 73.7 from
>   here is the same error as baselining the pixel ratchet from here — which
>   was correctly refused two paragraphs down, then committed anyway through a
>   different door, because a *number* felt safer than a *screenshot*. It is
>   not: both are per-build rasterisation.
>
>   **That diagnosis was an inference, not a quotation, and it is worth saying
>   how weak the evidence was**: the Actions log API truncates to the last
>   ~9.6KB — HTTP noise from a later passing gate — the check run carried no
>   annotations, and the blob log host is unreachable from here, so the failing
>   line was never read. `check-journey` was simply the only gate in that step
>   the change touched. Reverting it turned CI green on the next run, which
>   confirms it after the fact. **If a failure in that job ever has to be
>   diagnosed again, add a per-gate `FAILED: <gate>` echo first** — that step
>   runs eight browser gates under `if ! …; then EXIT=1; fi`, so every later
>   gate's output pushes the real error out of the readable window.
>
>   So the journey gate takes **no font wiring** and those entries stay
>   height-only. The W-I2 note stands as written, with one correction — the
>   run that fills them in must be the run that ENFORCES them, on the same
>   machine, which means CI itself and not any environment that merely has
>   the fonts.
>
> **What it does NOT unblock, measured rather than assumed.** Anything whose
> baseline is a RASTERISED quantity — a screenshot, or a text-derived width.
> The pixel-exact visual ratchet still cannot be baselined from here. Layout now matches CI —
> all five baseline heights agree exactly — but **glyph rasterisation does
> not**: 91.59% of pixels identical, 5.09% differing by ≤64 levels, and
> **3.32% by more than 64** (max 249) across 36 of 55 row bands, on ordinary
> prose. `check-visual-ratchet.js` keeps its `seed: true` entry and takes no
> font wiring. The distinction worth carrying: **layout equivalence is not
> rasterisation equivalence**, and a gate that compares numbers can accept the
> first while a gate that compares pixels needs the second. Sharpened by the
> `chrome-budgets` revert above: "compares numbers" is not the test either —
> a COUNT (how many elements fail a contrast ratio) survives a build change,
> a MEASUREMENT of rendered text does not.
>
> **`V-10` was never a font problem, and the note recording it as one was
> wrong.** Every metric `measure-session.js` gates on is a **rate**
> (`R.rest.perSecond`), so it is a function of CPU speed and an honest baseline
> can only be written by CI hardware — fonts would not have changed that. The
> budgets are genuinely stale: `mm-p1` `querySelectorAll` **301.8 vs 149**,
> `bro-split` **347.8 vs 108.9** — more than 2x slack, so they bound nothing.
> The gate cannot fix that itself, so it now **reports** it, the way
> `check-contrast.js` already says "improved to N — lower the budget"
> (`SLACK_AT`, 0.75). It correctly stays silent on `psu-strength`, whose 64
> against 67 is tight.
>
> **The trap that nearly made all of this a lie.** Playwright matches routes
> **last-registered-first**, and every browser gate here already aborts
> `fonts.googleapis.com` because it was unreachable. The first wiring into
> `check-journey.js` installed the cache ABOVE that abort, so the abort won and
> the run measured the fallback while reporting fonts were on. The giveaway was
> that the "with fonts" run came back **byte-identical** to the run without —
> which is the same shape as `check-journey.js`'s own safe-area check passing on
> known-broken CSS because it was testing its own override. Both orderings on
> one page: install-then-abort `fonts.size 0`, abort-then-install `fonts.size 45`.
> `font-cache.js`'s header says INSTALL LAST for this reason.

> **Gradient backgrounds — the contrast gate's last blind spot, closed
> (2026-09-21).** `W-I3`'s correction left this deliberately unfixed: `bgOf()`
> read `backgroundColor` only and ignored `background-image` on **5,191 of
> 12,890** measured elements (40.3%), and a prototype that composited them moved
> 95 of 142 pages up. Two objections were recorded, and both are answered rather
> than waived. *Which point of a ramp does the text sit on?* — `bgCandidates()`
> collects the gradient's own colour **stops** and scores the text against the
> **worst** of them. That needs no judgement and cannot under-report. *It would
> fail every budget on landing* — true of a prototype landing alone, not of one
> landing **with** its re-baseline, which is what happened here.
>
> **It immediately found a fix that had overshot into the defect it was fixing.**
> `quick-tour-overview.html`'s light block darkened `.hero h1` to `#1c1a17` and
> `.hero p` to `#3d4756` along with the rest of the page's prose — but `.hero`
> keeps its dark navy gradient in light mode, because that background is never
> re-declared under `html[data-theme="light"]`. The result was near-black ink on
> a near-black band, **1.04:1 and 1.93:1**, effectively invisible. It survived
> review and survived the gate because the gate walked past the gradient to the
> cream body underneath and measured dark-on-cream, which passes comfortably.
> Fixed here (the hero text is light in both themes, and the rules must come
> last because the generic `html[data-theme="light"] h1` also matches
> `.hero h1`), so that page holds at **0**.
>
> **The 17 pages whose budget rose are real, newly-visible defects, not
> artifacts** — checked against rendered pixels, not inferred. The recurring
> shape is the same one: **a page-branded dark hero gradient, which does not
> change between themes, under light-theme ink that does.** On
> `faint-instructions.html` the title measures 1.19:1 and **both** gradient
> stops fail (2.12:1 and 1.15:1), so it is not a worst-stop overestimate. They
> are ratcheted rather than fixed, deliberately: the fix is a light-theme
> colour decision per hero, several of those pages are licensed-program guides
> that are out of scope here, and `W-I1` records why a gate that is red from
> birth gets turned off. They are now measured, which they were not before.

> **Header safe-area + bleed fix (2026-08-24).** The app header read as
> unfixed and see-through in the installed PWA: content scrolled visibly
> *above* it, *through* it, and its title sat far down the screen. All three
> traced to two causes, both confirmed by replaying a real 59px inset rather
> than by reading the CSS.
>
> **1. `base.css` offset the topmost bar.** The PWA safe-area block pinned
> sticky chrome with `top:env(safe-area-inset-top)`, and `.topbar` was in that
> selector group. That is right for a **secondary** bar (`.tabs-bar`,
> `.week-tabs`, `.week-selector`, `.phase-tabs`) — something else paints above
> it — but a `.topbar` is the **topmost** bar on its page, so the offset pinned
> it at y=59 with **nothing above it**: the status-bar band was left unpainted
> and page content scrolled through it in plain sight. `dashboard.html`
> compounded it, because it also pads its own content down by the inset — the
> bar was inset **twice**, so its title landed at y=128 instead of y=69.
> The comment above that group asserted the dashboard "carries its own — none
> are touched here, so the dashboard shell can't double-inset"; the bare
> `.topbar` in the selector list is exactly what made that false. The same
> comment said **one** page declares a sticky `.topbar` — **seven** do
> (dashboard, workout-detail, workout-logs, program-guide, quick-tour,
> quick-tour-overview, pm-mode-overview), and every one was affected. Fixed by
> removing `.topbar` from the group; the six pages that had no inset padding of
> their own gained it, so their titles still clear the notch.
>
> **2. The header faded to transparent inside itself.** Every one of the seven
> painted with `linear-gradient(<bg> 80%, transparent)` and carried no
> `backdrop-filter`, so the bottom fifth of the bar was see-through and
> scrolling content read straight through the chrome. That band **scales with
> the bar**, so the inset padding grew it from 15px to **27px**. The bar is now
> opaque and the soft dissolve moved to a `.topbar::after` scrim hanging
> *below* it, where there is no chrome to read through — same look, nothing
> readable through the header.
>
> **Why no gate saw it.** `env()` resolves to **0** headlessly, so the broken
> and fixed forms are pixel-identical in a normal browser tab; `check-journey.js`
> measures session chrome on 9 pages, none of them these seven; and the contrast
> and visual ratchets sample at scroll-top, where nothing is under the bar yet.
> `tools/check-topbar-inset.js` is therefore a **source** check, for the same
> reason `check-journey.js`'s safe-area pass is. It asserts `.topbar` never
> re-enters the `top:env()` group, and that every sticky `.topbar` pins at
> `top:0`, absorbs the inset as padding, and paints opaque — verified to fail on
> all three regression shapes before landing, since a gate that cannot fail is
> worthless.

> **Companion audit:** [`MASTER_ROADMAP_VOC_VOA_KAIZEN.md`](MASTER_ROADMAP_VOC_VOA_KAIZEN.md)
> (opened 2026-08-30) is a fleet-wide VOC/VOA Kaizen audit across all five
> repos this account owns; only its `4-Weeks-to-Open-`/`MC-Training-Rolodex`
> waves (0–4) and initiatives (`W-I1`–`W-I5`, `R-I1`–`R-I3`) apply here.
> Scratch-listed, so it never ships to the public Rolodex build.
>
> **Wave 0 + W-I4 shipped (2026-08-30, PR #318):** scratch-listed
> `pm-rename-design.md` and `readiness-stats-roadmap.md`, both HTTP 200 on
> the public build despite `build-market.py --check` staying green (that
> gate checks licensed content and brand terms, not internal-doc
> disclosure) — and found a third: `CLAUDE.md` itself was the only root
> `.md` shipping publicly, confirmed with the owner and scratch-listed too.
> `tools/measure-session.js`'s rest-timer probe checked for a
> `.rest-timer.running` CSS class `mc-timer.js` deliberately stopped setting
> (a past fix for a superset-styling bug — see `TMR.start()`'s own comment),
> so "timer confirmed running" read false on **every** page, not just
> `mm-p1.html` as the roadmap filed it; verified against all three
> `perf-budgets.json` probe pages before and after. Also fixed
> `dashboard.html`'s empty-state copy, which described a "Set as Active"
> control that doesn't exist.
>
> **R-I1/R-I2/R-I3 shipped (2026-08-30, PR #318):** a manifest-completeness
> gate — every root `.md` must now be in `content-manifest.json`'s `scratch`
> array or a new explicit `shippable` allowlist (empty; no doc is meant to
> be public today), or `build-market.py --check` fails CI; proved it fails
> on a planted test file before landing. `pages.yml`'s strip step stripped
> only two hardcoded filenames, so the master's own Pages deploy served
> every scratch-listed internal doc the Rolodex build already excluded —
> now strips everything in `scratch` (plus the manifest itself, matching
> `build-market.py`'s own exclusion), one disclosure rule instead of two
> that quietly disagreed. `MC-Training-Rolodex` has no `.github/workflows`
> of its own, so nothing verified the artifact a real user loads after the
> force-push — added `tools/check-deploy-artifact.js` + a `verify-deploy`
> job: polls the live site until it's up, drives it in real headless
> Chromium (shell boots, zero console errors), checks a sampled precached
> asset resolves, and re-scans the live site for scratch/licensed files.
> Testing it against a real local extraction caught a real bug in the first
> draft: `build-market.py` intentionally regenerates its own `README.md`
> with different content, which a naive "every scratch name must 404" check
> would have permanently failed on.
>
> **W-I1 shipped (2026-08-30):** `tools/check-journey.js` gained a
> fleet-wide chrome-control pass — `.mc-nav-tab` (125 pages), `.back-link`
> (114), `.topbar-icon` and the tour's `.dot-nav`, at both 390px and a real
> 320px device width neither this file nor its default CI invocation had
> ever covered. **Ratcheted, not hard-failed**: all four are already under
> the 44px floor fleet-wide and their fix (`W-I2`) is a separate,
> design-reviewed change still pending sign-off — asserting `>=44px` now
> would fail on `main` the instant this merged, the exact "red from birth,
> gets turned off" trap `CRITICAL`'s own comment warns against. A ratchet
> catches a regression starting today and becomes a real floor for free the
> moment a control's fix lands and crosses 44, since nothing lets a stored
> size shrink. Only 3 representative pages, not 141 — every selector is
> owned by one shared stylesheet, so a real render on any page carrying it
> proves the rule for every page that loads the same CSS. Budgets in
> `tools/chrome-budgets.json`; proved the ratchet both holds clean and
> fails on a real regression before landing.
>
> **W-I2 shipped (2026-09-20) — and both of its named targets were already
> fixed.** `.mc-nav-tab` and `.back-link` measure 44px tall at 390 and 320 on
> `main`; the "125 pages / 114 pages" reach counts are a static class-usage
> count, not a measurement, and they kept this initiative open long after the
> defect was gone. The four controls really under the floor were others:
> **`.topbar-icon` 40 → 44** — its rule said `36px` while **all 12 markup sites
> carried an inline `width:40px;height:40px` that outranked it**, so changing
> the rule alone would have moved nothing (`P3`'s "a rule reaches only code that
> asks for it", through a different door); **`.ntx-ico` 38 → 44**, the only way
> into favorites and into the macro calculator; and **`.mc-surprise-btn` 35 → 44**
> plus **`.inst-header-link` 31 → 44** — the two this file recorded as "caught
> by no gate today", now measured by one (`CHROME_SELECTORS` 4 → 6,
> `cat-pmc.html` added to `CHROME_PAGES`).
>
> **Two finds came from driving, not reading.** `.inst-header-link` had **three
> dead rules in `cat-strength.html`** (F3 moved that page's guide link into
> `.pd-links`; nothing has rendered the class there since), deleted along with
> that page's now-redundant 44px override. And the dashboard topbar **sliced its
> greeting mid-glyph at 320**: `.topbar-left` shrinks, but the title/sub block
> inside it is a flex item with `min-width:auto`, so it keeps its full 156px
> content width inside an 86px parent and is cut by that parent's
> `overflow:hidden` — `.topbar-title`'s ellipsis never engages because the title
> is never the thing that overflows. Pre-existing (screenshotted identical on
> `main`), made 16px worse by the bigger icons, so fixed here: `min-width:0` on
> the inner block, and the decorative avatar yields below 360px (86 → 140px for
> the greeting).
>
> **`W-I5`'s premise does not reproduce:** it claims `.topbar-icon` narrows
> 34.9 → 26.6px between 390 and 320; measured, it is **40x40 at both** — the
> inline size is fixed, so it cannot narrow with viewport. Re-measure before
> scoping it.
>
> **Still under the floor, deliberately:** the tour step dot's WIDTH (12px). 18
> dots cannot each be 44px in a 320px row, its height is already 44, and
> prev/next reach every slide — a geometric ceiling, not an unfixed defect, and
> `quick-tour.css`'s own `W3-2` comment already says so. Two budget entries are
> recorded as **height only**, because their widths are text-derived and this
> baseline was raised by hand rather than with `--update` (the Google Fonts
> constraint above). Proven to fail on a real 44 → 35 regression before landing.
>
> **W-I3 shipped (2026-08-30):** `tools/check-contrast.js` gained `--dark`,
> reusing its light-mode probe and ratchet mechanics against a second
> budget file (`contrast-budgets-dark.json`) — dark is the app's own
> *default* theme (`mc_theme_mode: 'dark' | 'light'`), and until now it was
> the one axis a regression could ship on invisibly. **That budget file is
> deliberately not committed from this session.** `fonts.googleapis.com` is
> blocked at the browser level in an agent sandbox (verified: `curl` reaches
> it and returns 200, headless Chromium does not), so pages measure against
> the `system-ui` fallback's different text metrics — the identical
> constraint `premium-design-roadmap.md`'s `P4` already hit re-baselining
> the *light* ratchet from here, where two sandbox runs on an unchanged tree
> disagreed on 11 pages. Until `contrast-budgets-dark.json` exists, `--dark`
> measures and reports every page but never fails the build (see
> `NO_BASELINE` in the file); it becomes a real gate the moment someone runs
> `--dark --update` from an environment that can actually reach Google
> Fonts. The mechanism itself **was** verified here — write, clean read-back,
> and a real induced regression correctly failing — all against a throwaway
> local baseline, deleted before committing, never against the numbers that
> will actually ship.
>
> **A real, unfixed finding surfaced building the gate, not yet acted on.**
> That throwaway measurement still counted **587 dark-mode contrast
> failures across all 140 pages** (310 on light) — including what looked like
> outright invisible controls (`.coach-icon` on `dashboard.html`,
> black-on-black, 1.00:1; `.lift-name` on `psu-strength.html`,
> white-on-white) and a
> recurring pattern across 30+ pages: `rgb(51,65,85)` / `rgb(71,85,105)` —
> Tailwind slate-700/600 — on `.tab`, `.day-meta`, `.a-rep`, `.wt-label`,
> `.wtab`, `.stat-label`. `premium-design-roadmap.md`'s `P3` swept for
> exactly this slate family **by name** and thought it had closed it; these
> are the same hexes reappearing through selectors that sweep never
> reached. Fixing them is a separate change from building the gate that can
> now see them — logged here so it isn't lost.
>
> **Correction (2026-09-19): both named "invisible controls" were measurement
> artifacts, and the 587 figure should not be treated as a defect count.**
> Checked against rendered pixels rather than computed style. `.coach-icon` is
> the emoji 🤖 — an emoji paints from the system colour font and ignores CSS
> `color` entirely, so its 1.00:1 is meaningless; its screenshot spans a
> luminance range of 212. `.lift-name` is not white-on-white: the painted
> background is `.lift-header`'s navy `linear-gradient`, and the real ratio is
> **15.29:1**. The gate's `bgOf()` reads `backgroundColor` only and walked
> straight past the gradient to a white ancestor beneath it.
>
> Three distinct defects in the INSTRUMENT were found and are recorded in
> `tools/check-contrast.js`'s own header: it measured emoji by `color`; it
> measured text inside `opacity:0` ancestors (`opacity` is not an inherited
> property, so a per-element check passes every child of a closed overlay);
> and it ignores `background-image` on **5,191 of 12,890** measured elements
> (40.3%, across 133 of 142 pages). The first two are fixed — both only ever
> REMOVE findings, so no budget can break. Their measured impact is very
> different and both numbers are stated because only one of them is large:
> the emoji fix removes **552 of 2,823 light-mode findings (19.6%)**, while
> the hidden-ancestor fix removes **1 (0.0%)** — most hidden overlays in this
> tree use `display:none`, which the old filter already caught. It is kept
> anyway because it is the exact error that produced the retracted
> "invisible CTA" above, and a blind spot that costs an hour of investigation
> is worth closing even when it is rare. The gradient half is
> **deliberately not fixed**: compositing was prototyped and moved 95 of 142
> pages UP, which would fail every budget on landing, and it needs a judgement
> this gate cannot make alone (which point of a ramp the text sits on).
>
> **The budgets are now slack** and the gate will say so per page
> ("improved to N — lower the budget"). Re-baseline with `--update` from real
> CI, never from an agent sandbox, for the font reason recorded above.

> **Companion flagship plan:** [`flagship-immersive-roadmap.md`](flagship-immersive-roadmap.md)
> (opened 2026-09-02, `H0–H5`) — a spatial muscle-visualization + biometric-
> recovery-sync roadmap, locked via two `AskUserQuestion` rounds to: core
> identity **high-aesthetic immersive experience**, vectors **spatial muscle
> heatmap** + **wearable/biometric recovery sync**, social/community layer
> explicitly **out of scope**, and infrastructure ambition **new Supabase
> tables + browser sensor APIs allowed** (gated per-phase, not blanket). Four
> feature proposals: a `MC_CHART.bodyMap()` anatomical SVG primitive over
> `mc-readiness.js`/`mc-stats.js`'s already-computed per-muscle data (no new
> store), a post-session animated reveal off the existing
> `mc:workout-finished` event, a `mc_biometric_v1` store (manual-entry
> baseline; a Shortcuts-bridge/Web Bluetooth path for HR/HRV/sleep is
> explicitly flagged as needing a platform-support spike before being
> scoped as committed, not assumed), and a fusion pre-session brief. The
> audit that opened it corrected the originating brief's own benchmark
> list: two of its five named competitors (STNDR/CBUM, Daily Gainz/Bradley
> Martyn) are not external rivals — `content-manifest.json` already lists
> both as licensed influencer program tiers of this same app. Scratch-listed
> (`content-manifest.json`), so it never ships to the public Rolodex build.
> `H0` may start immediately per the Planning rule above; `H1`–`H5` each
> keep their own `AskUserQuestion` gate per the multi-phase-work rule, and
> `H3` (the Supabase-schema phase) requires one explicitly.
>
> **`H0`+`H1` shipped (2026-09-02/03).** `H0`: `MC_CHART.bodyMap()` landed in
> `mc-chart.js`, primitive only. `H1` (its own `AskUserQuestion` gate:
> replace the old bar list rather than duplicate it, default to Recovery
> mode) wired it into the Stats hub, replacing `mc-stats.js`'s
> `renderMuscles()`. A real touch-target constraint — a region on a
> phone-width figure measures well under the 44px floor — moved tap-through
> off the SVG itself onto a `.ready-chip`-based legend (the same component
> `renderCurrentReadiness()` already uses one section up the same page),
> tapping into `mc-exercise-trends.js`.
>
> **`H2` shipped (2026-09-03).** A post-session muscle reveal wired into
> `mc-finish.js`'s existing "Session Complete" recap, right after the
> strain ring. Static, not animated (no way to verify motion timing from
> this session) and its own small canvas export rather than reusing
> `mc-wrapped.js`'s `save()`, which turned out on inspection to be one
> monolithic function tied to its own card shape, not a reusable pipeline.
>
> **`H3` shipped (2026-09-03).** A manual daily wellness entry
> (`mc-vitals.js`, `mc_vitals_v1` — renamed from the roadmap's original
> `mc_biometric_v1`, which collided with the existing Face ID auth module
> of that near-name) surfaces its own Recovery ring in a new dashboard
> strip. Deliberately does **not** feed `mc-readiness.js`'s per-muscle
> formula — that function is tested and consumed by four other places
> app-wide, so wiring a new signal into it stays separate, verified future
> work. No Supabase table; rides the existing `mc-sync.js` `arrayById`
> path, same as `mc_body_v1`.
>
> **`H4` shipped (2026-09-03).** `mc-readiness-brief.js` fuses `H1`'s body
> map with `H3`'s Recovery ring into a pre-session interstitial off
> `dashboard.html`'s "Start Day N" CTA. The roadmap's spec dimmed the map to
> only today's prescribed muscles via `MC_MUSCLES.classify()` on the day's
> exercise list — that data doesn't reach the one real trigger point
> (`dashboard.html` never loads any program's actual exercise data), so
> per-`AskUserQuestion` decision it ships as a full-body, undimmed Recovery
> map instead of inventing a second, unverified tag-based classifier. Built
> on `base.css`'s existing `.fw-modal-overlay` shell (`mc-finish.js`'s own
> modal primitive) rather than a new full-screen takeover. A vm-sandboxed
> harness (25 assertions) caught a real bug on its first run: bare
> `MC_READY`/`MC_CHART`/`MC_VITALS` references instead of `window.`-qualified
> ones — identical in a browser, `ReferenceError` in the sandbox, silently
> swallowed by the module's own fail-open guard.
>
> **`H5` shipped (2026-09-03) — closed as audited.** The roadmap named
> `check-journey.js`/`check-visual-ratchet.js`/`measure-session.js` as H5's
> production-readiness gates; auditing each for real, none structurally
> apply (wrong pages, wrong selectors, and — verified by grep — zero
> observers/intervals in any of `H0`–`H4`'s new code to measure in the
> first place). The one genuinely fleet-wide gate, `check-contrast.js`,
> already covered `dashboard.html`/`stats.html` with no new wiring, and was
> run for real (headless Chromium against `/opt/pw-browsers/chromium` via
> the tools' `MC_CHROMIUM` override, the tool's own `PROBE` function reused
> verbatim): zero new findings from any of the new CSS on either page.
> Locked via `AskUserQuestion`: close as audited rather than inventing new
> baseline/probe coverage for gates that wouldn't test anything real.
>
> **PR #331 (ahead of this writeup, since it fixed already-merged code):**
> three real 44px touch-floor violations across `H2`/`H3`/`H4`'s own new
> buttons (`.fw-muscle-save`, `.vt-log`, and the readiness brief's
> Skip/Begin — the last because they reused `.fw-cancel`/`.fw-confirm`
> classes whose 44px padding `base.css` deliberately scopes elsewhere),
> found auditing for H5 and fixed with the same `min-height:44px` pattern
> `base.css`'s own `.back-link` already uses (`W-I2`). None of H5's named
> gates would have caught any of the three — a real, logged gap, not fixed
> inside this phase. A second suspected instance of the `W-I3` hardcoded-
> slate pattern (`H1`'s `.mg-*` rules in `stats.html`) was investigated and
> correctly ruled out: it matches that one page's own pre-existing,
> explicitly-commented "no token system here" convention, not a new
> regression. `quick-tour.html`/`quick-tour-overview.html` updated with all
> four `H0`–`H4` features per the Documentation currency rule.
>
> **`H4b` shipped (2026-09-03) — the deferred muscle-scoping.** `H4` shipped
> full-body/undimmed because no program's real exercise list reached the
> trigger point; `tools/gen-schedules.js` now also classifies each `mm`/`hv`
> day's real exercise names through `MC_MUSCLES.classify()` (same `vm`
> technique it already uses to read `ex`/`sets`) and writes a `muscles`
> field per day, hand-typed for `ss` from the same real classifier output
> since that program's block is hand-authored, not generated. The Readiness
> Brief dims every group outside today's real scope for `mm`/`hv`/`ss`,
> using `MC_CHART.bodyMap()`'s existing "omitted group renders neutral"
> behavior — zero chart-primitive changes needed. Found and fixed along the
> way: a real, pre-existing `MC_MUSCLES` classifier bug (an unbounded `chin`
> pattern matching the substring inside "Machine", corrected **28 real
> exercise-catalog classifications** from a wrong `back` to their real
> group) that was live everywhere the shared classifier is used, not
> introduced by this work. Full writeup in `flagship-immersive-roadmap.md`.

> **Companion engine-repair plan:** [`engine-repair-roadmap.md`](engine-repair-roadmap.md)
> (opened 2026-09-10, `Phase 0`–`Phase 5`) is the repository's copy of a
> three-pass architecture audit of the flagship training path, published as
> three HTML artifacts: the **Flagship Engine Audit** (the engine flow and its
> four information losses; `DB-*`, `PG-*`, `EN-*`), the **Engine Repair
> Roadmap** (20 more modules, all 9 Edge Functions, every table policy, all 58
> stores; `P2-*`; three corrections to pass 1; the original four-phase plan)
> and the **Launch Readiness Gate** (concurrency, crash recovery, numeric
> boundaries, a live RLS penetration test; `L-*`, `FIX-01`–`FIX-06`,
> `TEST 1`–`TEST 5`; `Phase 0` in front and `Phase 5` behind). Six phases,
> numbered 0 through 5 — there is no Phase 6. Scratch-listed
> (`content-manifest.json`), so it never ships to the public Rolodex build.
> `Phase 0` may start immediately per the Planning rule above; each later
> phase keeps its own `AskUserQuestion` gate per the multi-phase-work rule.
>
> **The three headline findings.** Two open tabs destroy half a session
> silently (10 sets accepted, 5 persisted; the single-tab control loses
> nothing) and a process kill loses everything since the last browser flush,
> while a perfect cloud copy sits unread — `Phase 0` exists for those two. The
> weekly check-in has **failed on all nine scheduled runs since 12 July and
> has never sent a notification**, because the repository secret its workflow
> guards on was never set. And row-level security **passed cleanly** — seven
> cross-user read, write and privilege-escalation attacks, zero findings.
>
> **The sign-off is deliberately not a clean one.** About 45 of 102 modules
> were opened across the three passes; multi-device sync, real-device QA and
> any rendering measurement remain unverified from an agent session, the same
> constraints `B5`, `P4` and `W-I3` already record. The full residual list is
> in the roadmap's own closing section rather than absorbed into a tidy
> statement.
>
> **Phase 2 shipped (2026-09-10)** across two PRs — `2.6`/`2.5`/`2.3`, then
> `2.4`/`2.2`/`2.1`. Taken out of order deliberately: `2.6` before `2.5` so the
> week-3/4 rotation engine was repaired in ONE copy rather than two (the two PMC
> pages carried a byte-identical 1000-line duplicate), and `2.3` before the rest
> because `2.5`'s own new suite caught the AMRAP defect on its first run.
>
> **Four of the roadmap's numbers were understated, and measuring is what showed
> it.** `2.1` says "six live history-key collisions": on the page serving all 30
> PMC workouts, **31 of 32 keys were shared by different exercises** and the
> worst carried **eight** — a squat's logged weight averaged with a lat
> pulldown's. `2.5`'s "54 workouts" is 54 workout-WEEKS (77 supersets broken
> apart, 58 badge sets truncated, 53 tempo rotations emitting no tempo). `2.3`'s
> cluster `parseInt` sat at **seven** call sites, not just the progression
> classifier, so tonnage and strain counted a third of the work. And the
> "36.2% classifier match rate" measured 74.8%.
>
> **A roadmap premise did not survive the data.** "Make the curated catalog
> authoritative" assumes a clean catalog. Going authoritative rescues 57
> exercises no regex could classify but overrides the regex on 71 more, **17 of
> them data errors** — 11 filed under Forearms purely for a grip modifier, 6
> tricep kickbacks filed as glutes beside five identical ones filed as triceps.
> Put to the owner with the measurements; the call was to correct the records
> and then go authoritative.
>
> **The transferable lessons.** Three bugs were caught by the new gates rather
> than by review — a bare `AMRAP` states no set count so four prescribed sets
> rendered three; a `var` holding a regex had not initialised when the Node
> export hook called in; and `chin`, unbounded, matches inside ma-CHIN-e, the
> **seventh** instance of a pattern `H4b` already fixed once in a sibling file
> nobody re-checked. And two changes were **inert until driven rather than
> read**: `2.2` changed nothing on `stats.html` because that page loads neither
> the catalog nor the classifier (no card actions, so no async catalog
> injection), and `2.1`'s gate surfaced a completion chip rendered INSIDE the
> name element — slugging a tick into the history key, on pages where
> `mc-setlog.js`'s own comment already forbids exactly that.
>
> **`2.1`'s migration policy, because it is a decision and not a detail:** a
> positional key holds a MIXTURE of exercises, so carrying it forward would
> attribute one lift's sets to another. Only an already-name-derived legacy id
> is migrated; everything else is left untouched, still in the store, still
> recoverable, simply no longer written to. Nothing is deleted and nothing is
> mixed.
>
> **Phase 2 closed out (2026-09-10) — the two open items, and measuring
> changed both answers.** The 21s contradiction was real but was not the
> defect: `mc-classify.js` indexes the catalog by exact lowercased name, and
> **neither "DB 21" nor "21s" is a name any page renders** — the programs
> render "DB 21s", "DB 21's" and "DB 21s (standing, full + partial curls)",
> which matched no record and resolved to **"other"**, no muscle at all. `DB 21`
> is corrected to Biceps and the three rendered spellings each get a record
> under a shared `21s` master (the shape `Barbell Row` and `Hammer Curl`
> already use, so the Library shows one group, not five rows). Catalog
> 577 → 580.
>
> **That surfaced a bigger one.** `tools/gen-schedules.js` generates the
> per-day `muscles` the Readiness Brief dims by, and loaded `mc-muscle-map.js`
> **alone** — no catalog, no `mc-classify.js` — so it ran the classifier
> permanently in its regex fallback while the surfaces consuming its output
> load all three and read the curated record. Its own comment claimed the two
> "can never disagree". Wiring the catalog in moved **eight day records**
> (a Chest day stopped reporting Triceps, three Back days gained Shoulders,
> "Cable Crossover" resolved at all for the first time).
>
> **The tick chip was never visible.** The plan was to move it out of
> `.ex-name`; measuring first showed there was nowhere to move it to.
> `base.css` carried `.ex-card.a-card .stndr-ck{display:none}` and **all 191
> cards on the four STNDR pages are `.a-card`** — dead decoration whose only
> effect was corrupting the identity it sat inside. Deleted, along with the
> `base.css` rule that existed solely to hide it. Completion still reads as the
> struck-through name and the dimmed card.
>
> **The gate moved to the source.** `test-mc-exercise-identity.js` asserted
> that no history KEY carries a tick, which only proves the defensive read
> works, and only for the one glyph somebody injected. It now compares each
> `.ex-name`'s text against the authored name node, so any injected text fails
> — a badge, a set counter, a superset letter. Proven to fail on the pre-fix
> tree (191 of 266 cards dirty) and pass after; 27 → 47 assertions.

> **Phase 4 shipped (2026-09-10) — all five steps.** Two decisions were taken
> with the owner up front, because the roadmap's own premises did not survive
> measurement: **rest positions are declared by 3 of 10 programs, not all of
> them** (`F5` left the other seven without a schedule on purpose), so a
> program with none infers its rest pattern from the athlete's own history via
> `mc-bridge.js`'s existing `likelyTrainingDays()`; and **"a real deload at the
> end of each block" marks the last week** rather than appending one, which
> would have rewritten authored program content across four surfaces that must
> agree.
>
> **`4.1` — one streak, counting adherence.** There were TWO streaks over two
> stores and they disagreed. Both broke on the same fact: every program rests
> at least one day a week, so following any prescription exactly lost the
> streak on the first rest day and the seven-day milestone was **unreachable
> without disobeying the program**. `mc-streak.js` counts prescribed training
> days instead. The label was wrong the moment the count changed — ten
> prescribed days span fourteen calendar days — so `MCActivity.get()` publishes
> `streakUnit` and every surface reads it.
>
> **`4.2` — one estimated one-rep max.** Two estimators disagreed about the
> same logged set: the Max Out page capped reps at 12 and discounted
> leverage-assisted equipment, the trend sheet did neither, so a cable pushdown
> at 60×20 read **71 on one screen and 100 on the other** (26–52% apart on
> machines and high-rep sets). Collapsed onto `mc-log-read.js`, which every
> consumer already loads. Records are marked on the curve as new all-time bests
> in the series being shown; the app's own PR flag stays separate so the two
> notions cannot drift.
>
> **`4.3` + `4.4` — a real deload, and one effort question.** The effort
> control cycled seven values on every row, yet all three consumers test one
> predicate, so **six choices only ever produced two outcomes**; it is now
> Easy / Solid / To failure on the finished exercise, as real `<button>`s.
> `deloadWeeks` is data on the schedule record, re-derived and never persisted,
> and both it and the brief's new **Lighter** action reduce volume through ONE
> code path so they cannot mean different things.
>
> **`4.5` — the ask was never on screen.** `#pushChip`'s CSS, its guard chain
> and its global handler have all existed since the push work landed, but the
> ELEMENT was never authored, so `getElementById` returned null on every load
> and the `if (chip)` guard swallowed it: **the app has never once asked for
> notification permission.** Found by driving the dashboard, not by reading it.
> Two asks now — the chip, shown after a first finished workout, and one under
> the new records on the Session Complete recap — sharing a single
> asked-once key.
>
> **Three bugs came from driving rather than reading**, which is the through
> line of this phase: `likelyTrainingDays()` answers with **capitalised**
> weekday codes, so every history-mode athlete fell silently through to
> calendar mode (and a unit test written on the same wrong assumption passed);
> `onCheck()` read the removed effort element and would have erased an answer
> already given; and `mc-pm-data.js` reached three of the five
> schedule-bearing pages only through an **async injection**, so a deep-linked
> deload week built its cards before the record existed and cached that "no"
> for the whole page load.
>
> **Still the owner's, and not code:** Phase 1 step 1, the weekly check-in
> secret. Until it is set the Sunday check-in has never fired and cannot be
> proven from a session — recorded rather than reported closed.

> **Phase 5 shipped (2026-09-11) — all five steps, and the roadmap is closed.**
> Three decisions taken with the owner. **Two steps needed no code**, and
> establishing that first is what kept the phase small: all five Phase 0 suites
> have been in `verify.yml` since Phase 0, and the world-readable override rows
> measured clean — 67 rows across six page ids, **none of them a licensed
> page**, zero brand-term hits across both override tables.
>
> **`5.1` — the day key carries a year (`FIX-06`).** `mc_setlog_v1` stamped
> every session with `Sep 11`, a display LABEL used as a primary key: it
> collides with itself annually, it is locale- and timezone-shaped, and it
> **cannot be ordered** — which is why `EN-10` had to patch the five-session
> cap with a separate numeric `ts` and could only reorder a list in which
> EVERY entry carried one, so a store holding any older session stayed on
> encounter order and the cap kept dropping the wrong session.
> `mc-log-read.js` owns the dated key and the upgrade (the one module both the
> browser and the `vm`-sandboxed suites reach). A legacy label is dated from
> its own `ts` when one exists and otherwise from the **most recent past
> occurrence**; one it cannot read is returned **untouched**, never replaced
> with a guess.
>
> **Migrating in the READ path is what kept it small:** `st()` hands every
> caller an already-dated store, so `mc-setlog.js`'s eight comparison sites did
> not change at all, the disk store converges on the first save, and a legacy
> entry arriving later from sync is upgraded on the next read rather than
> slipping past a migration that already ran.
>
> **Four modules read that store through their own private copy of the read**
> and every one had to be dated too. That was verified rather than assumed:
> with the normaliser neutered on a real page, a real `_FW.confirm()` banked a
> finished workout containing **zero sets**, and two with it. Changing
> `dayStamp()` alone would have shipped exactly that.
>
> **The sandboxed suite caught a bug on its first run, and it is one this repo
> has now met twice.** A module-level `var` holding a regex is `undefined` on
> `mc-sync.js`'s Node path: its `module.exports` hook sits above its own
> `if (window.__mcSync) return;` guards and relies on function-declaration
> hoisting, so the guard returns before any `var` INITIALISER runs. Phase 2.5
> hit the identical trap in `mc-pmc-confusion.js`. A second gap closed in the
> same file: the merge sandbox has no `require`, so `mergeSetlog` would have
> resolved its guard to null and the suite would have exercised the
> **un-normalised** path while reporting a pass.
>
> **A fixture that was always nonsense.** The `EN-10` cases used
> `ts: 1000..9000` — five seconds past the epoch — harmless while `ts` was only
> compared against another `ts`, and wrong the moment a label could be dated
> from it: all five sessions collapsed onto 1 Jan 1970.
>
> **`5.2` — the ceilings, only once they are real.** 200 finished workouts and
> 5 sessions per exercise are hard bounds nothing ever stated. The history page
> names the first at 200; the progress sheet names whichever bounds it. Silent
> at 199 logs and 4 sessions, verified at both sides of both thresholds.
>
> **`5.3` — Phase 0's warning had never once been shown.** Its stopgap called
> `MC_TOAST` behind an `if (window.MC_TOAST)` guard, and **`MC_TOAST` is
> defined nowhere in the tree** — the same shape as the `#pushChip` element
> Phase 4.5 found. The banner builds its own element and depends on nothing;
> verified by filling localStorage until the browser really refused (dismiss
> exactly 44×44 at 390 and 320, `role="alert"`, no sideways overflow).
> **That measurement corrected M7 itself:** with storage genuinely full the
> set-log write **still landed**, because replacing an existing key frees its
> old bytes first. The real exposure needs a write that GROWS past the
> remaining headroom — a new session's first set, a newly banked workout, or a
> sync pull — which is narrower than "a full device loses every set".
>
> **`5.4` — a measurement became a gate.** A one-time confirmation would rot
> for a specific reason: `build-market.py` strips licensed content from FILES,
> and a database row is not a file, so an owner editing a licensed page in PM
> mode writes its text straight into a world-readable row. `tests/test_rls.py`
> reads `content-manifest.json` directly, so its terms and pages are the same
> list the build enforces. Both predicates fire on a planted row and read zero
> on the real data.

> **Post-implementation verification pass (2026-09-12) — the fourth artifact
> in this series** (`https://claude.ai/code/artifact/2273a26c-7694-432e-ba73-2fabcaaebfc1`).
> Phase 0–5 re-verified against the real source, the committed gates, headless
> Chromium and the live Supabase project: **51 gates executed, 51 passed,
> 1,008 counted assertions**; the Phase 0.4 migration, the Phase 1.4 backfill
> and the Phase 5.4 leak scan all read back out of `pg_catalog` rather than
> trusted from their notes. **Three committed gates could not run here** and
> are named as gaps, not reported clean: `tests/test_rls.py` (no
> `SUPABASE_DB_URL`), and both ratchets (the font constraint below). 14 new
> findings, none blocking.
>
> **Three are worth knowing before touching the log layer.** `mc-readiness.js:81`
> is a **fifth `sets` reader `FIX-04` never migrated** — it reads
> `(e.sets || []).filter` directly while four sibling modules delegate to
> `mc-log-read.js`'s `readSets()` and carry a comment saying the bare guard
> covers a missing list "**and nothing else**"; `check-single-impl.js` can't
> see it (unmigrated CALL SITE, not a duplicate declaration) and
> `test-mc-store-resilience.js`'s fixtures can't either (they cover
> `"sets":null` and `[null]`, never a wrong non-null scalar). No live trigger
> — every writer in the app emits an array — so it's queued, not urgent.
> `dashboard.html:2817`'s `loadWrapped()` targets **six element ids authored
> nowhere**, throws unguarded on 2827 for any athlete with a finished workout,
> and an empty `catch` swallows it — **the third instance of the `#pushChip` /
> `MC_TOAST` shape**, and the first found by sweeping for the shape rather
> than meeting it. The same sweep found `MCSwap` (assigned nowhere, six
> guarded call sites on three pages, so substitution is silently unavailable
> there) and a dead read at `mc-summary.js:277`.
>
> **And one correction in the roadmap is itself wrong:**
> `supabase/daily-health.sql` records "no writer anywhere — not in the app,
> not in an Edge Function", but an **`upsert-health` Edge Function has been
> ACTIVE since late June**, deployed with no committed source — so a search of
> `pg_proc` and of the repository both missed it. The decision to keep the
> table stands; the remaining work is a client caller, not a pipeline.
> Related: **4 of 11 deployed function slugs have no committed source**, and
> **9 of 17 FKs into `auth.users` still read `NO ACTION`**, so account
> deletion is complete for a trainee and blocked for an owner/PM/tester.
>
> **The font constraint was reproduced, not cited** (a fourth re-derivation
> avoided): `curl` reaches `fonts.googleapis.com` and returns 200 while
> headless Chromium's request for the same stylesheet **fails** and
> `document.fonts.size` reads 0. Also worth knowing when running the browser
> gates from a session: Playwright isn't resolvable by default and the
> pre-installed Chromium's build id doesn't match what a current Playwright
> expects — `MC_CHROMIUM` fixes it for the tools that honour it, but
> `tools/smoke-test-pages.js` does **not** read that override.

> **Post-audit CI addendum shipped (2026-09-12) — `tools/check-dangling-refs.js`.**
> The verification pass above found `V-02`/`V-07`/`V-08` by sweeping for a
> defect SHAPE rather than by meeting an instance, and named the problem
> plainly: Phase 4.5's `#pushChip` and Phase 5.3's `MC_TOAST` were each
> "fixed one instance at a time by passes that never swept for the class."
> **Three passes, three fresh instances.** A sweep that is not committed as a
> gate has to be re-run by hand, by somebody who remembers to — so it is
> committed. The gate has two passes: every literal `getElementById('x')` /
> `querySelector('#x')` must have an author of that id somewhere in the tree,
> and every `window.X` read must have an assignment, with three explicit,
> individually-reasoned lists (platform APIs, foreign globals, documented page
> hooks) rather than a count ratchet — a ratchet would let a DIFFERENT
> dangling reference be swapped in for one already counted and still pass.
> Proven to fail on six planted shapes before landing.
>
> **The sweep found three the verification pass had not**, which is the whole
> argument for a gate over a pass: `#libCount` (a second, non-existent id
> beside the real `#libCountDash`), `window.MC_TEMPO_OPTIONS` — correctly NOT
> a defect, a documented page hook whose unset case is the module's own
> default, and the reason `OPTIONAL_HOOKS` exists as a category — and,
> following `MCSwap` outward, **a whole swap subsystem that was never built**:
> three conditioning pages publish `MC_SWAP_MOVEMENTS`/`MC_SWAP_ONCHANGE`,
> carry `.swap-badge` CSS in their own `<style>` and twice more in
> `conditioning-elite.css`, and route every exercise name through
> `swapName()`/`exName()` — all of it consuming an `MCSwap` that **`mc-subs.js`,
> named in one page's own comment, would have provided. That file has never
> existed in this repository's history.** Deleted whole, the way the dead `_T`
> rest timer was; the rendered names are identical, verified live.
>
> **Two findings about verification method, not about the code.**
> `loadWrapped()`'s throw is invisible to a console-error sweep: the empty
> `catch` swallows it, so driving the pre-fix dashboard with three seeded
> workouts reports **zero errors**. Instrumenting `getElementById` instead
> showed the real sequence — `wrappedCard`, `wDays`, `Cannot set properties of
> null`, and `wProgram` never reached, the function dead at its second
> statement. That is why this gate is a **source** check, for the same reason
> `check-topbar-inset.js` and `check-journey.js`'s safe-area pass are.
> And the gate's own comment stripper is **verified rather than trusted**: it
> re-parses every stripped `.js` file and fails as a named TOOL FAULT if
> stripping broke one. That fired for real on its first run — a flat
> "consume to the next backtick" pass closes the OUTER template literal on the
> first NESTED one and ate 16KB of the vendored Supabase bundle. Stripping is
> load-bearing, not cosmetic: `MC_TOAST` survives in this tree only inside the
> comment recording its removal, and a gate that counted it would report an
> already-fixed defect.
>
> **Deliberately not in this addendum:** `V-10` (perf `storageReads` drift) and
> `V-13` (the dark-contrast baseline) are ratchet re-baselines that need a CI
> environment to run honestly, per the font constraint recorded above; `V-03`,
> `V-05` and `V-11` are database and Edge Function residuals, not CI work.

> **Backend residuals closed (2026-09-20) — account deletion, and the Edge
> Function nobody could find.** Both are `V-05`/`V-03` from the verification
> pass above, and measuring first changed what the right fix was in one case
> and what the number was in the other.
>
> **`supabase/phase13-account-deletion.sql` — applied, and a blanket CASCADE
> would have been a serious mistake.** 26 foreign keys reference `auth.users`;
> the 9 reading `NO ACTION` are all in `public`, and they are two different
> kinds of thing. `admins.user_id` and `testers.user_id` are **membership**
> rows — the row IS the person, meaningless once the account is gone, and both
> are `NOT NULL`, so CASCADE is both right and the only option that works. The
> other seven (`updated_by` ×5, `added_by`, `by`) are **authorship** columns on
> content that must outlive its author: cascading them would delete every
> published program, every published exercise, every program override and the
> entire publish audit log the moment an owner account was removed. They are
> all nullable, and **no policy in `public` reads any of them** (`pg_policies`,
> zero rows), so they are pure audit metadata → `SET NULL`. Applied to the live
> project and read back out of `pg_catalog` rather than trusted: 9 CASCADE, 7
> SET NULL, **zero NO ACTION**. The migration deletes no rows by itself and is
> reversible. Security advisors unchanged (the one pre-existing
> leaked-password WARN is an Auth dashboard setting, not SQL).
>
> **`supabase/functions/upsert-health/index.ts` — committed from the live
> deployment**, byte-for-byte, nothing cleaned up on the way in. It has been
> ACTIVE since 2026-06-28 with no source here, which is exactly why two
> separate passes concluded `daily_health` had "no writer anywhere": a search
> of `pg_proc` and a search of this repository each come up empty, and a
> deployed function lives in neither. `daily-health.sql`'s own comment is
> corrected in place rather than rewritten, since the DECISION it records still
> stands — the table still has zero rows because nothing CALLS that function,
> and the missing piece is a client (`H3`'s Shortcuts/Apple Health bridge), not
> a pipeline.
>
> **The "4 of 11 deployed slugs have no committed source" figure is now 2 of
> 9**, and only ONE of those two is this repository's: `fetch-recipe-source` is
> **Mike's Cookbook's** function — its own header says so, it fetches recipe
> URLs for `mc-import.js` — and belongs in that repo, so committing it here
> would be filing it in the wrong place. Both projects share one Supabase
> instance, which is why a slug list read from the API is not the same thing as
> a list of this app's functions.
>
> **Log-reader shape gate shipped (2026-09-19) — `tools/check-log-readers.js`.**
> `L-03` was filed as a READ-path defect: the same five-line reader of
> `mc_workout_log_v1` was copy-pasted around the tree and every copy wrote
> `JSON.parse(...) || []`, which catches malformed TEXT and not a wrong SHAPE,
> so valid JSON of the wrong type blanked the stats and history screens. The
> shape is reachable rather than theoretical — `mc-sync.js` pulls this store
> from the cloud, so one bad write on any device reaches every other one.
>
> **Sweeping for the shape found the write paths, and those are worse.** Six of
> the eleven unguarded sites call `.unshift()` or `.push()` on the parsed value
> — `mc-finish.js` (the shared completion path for 78 pages), `mc-cond.js`, and
> four workout pages. Driven for real against `main` with the store seeded as an
> object, a bare string and a number, `_FW.confirm()` left the store **byte-
> identical** in all three cases: **the workout the athlete just finished was
> discarded, and nothing was reported** — `mc-finish.js` wraps that write in an
> empty `catch`, so the throw never reaches the console. The same probe passes
> on all four fixtures with the guards in. That is the `loadWrapped()` lesson
> again (a swallowed throw is invisible to a console-error sweep), met through a
> different door.
>
> **One shared reader is not the fix here**, and the reason is recorded in the
> tool's own header rather than rediscovered: the only modules loaded on all the
> consumer pages are `mc-haptics.js`, `mc-nav.js` and `mc-sw-update.js`, none of
> which is a sane home for a data reader — and `mc-data.js`, the
> obvious-sounding candidate, is the 23-page split dataset loaded by **none** of
> them, the same mistake that left `MC_EXCATALOG` absent on 76 of 79 logging
> pages. So the duplication stays and the gate holds it safe: 11 unguarded sites
> across 10 files on `main`, 13 sites across 12 files all guarded after. Proven
> to fail on the pre-fix tree before landing.
>
> **The gate is deliberately windowed, not per-file.** A first draft matched
> `Array.isArray` anywhere in the file, which would pass a file whose reader
> stayed unguarded next to an unrelated guard elsewhere — a gate that cannot
> fail. The window is also symmetric, because the guard is legitimately written
> on either side of the parse. And it strips comments first: `mc-log-read.js`'s
> header QUOTES the old buggy reader to explain what it replaced, and counting
> that as a live call site is a false positive — the same `decomment()` step
> `check-design-tokens.js` already needed.
>
> **Pass 2 added (2026-09-20) — the same defect ONE LEVEL DOWN, and it was
> live.** Pass 1 guards the log ARRAY and says nothing about a member's own
> `sets` field, which is likewise whatever was written. Driven against `main`
> with `mc_workout_log_v1` seeded six ways, **`workout-detail.html` rendered
> completely blank on four of them** — object, bare string, number, and an
> array with a null member — `#page` innerHTML **0 bytes**, one console error,
> no other symptom. `null` alone was fine, which is exactly why `|| []` looked
> like a guard. All six render after the fix.
>
> Unlike pass 1 there IS a shared implementation to delegate to here:
> `mc-log-read.js`'s `readSets()`, and every consumer page already loads that
> file (checked — all 77 `mc-finish.js` pages, the dashboard, and
> `workout-detail.html`).
>
> **Three things the sweep corrected about its own scope.** (1) `sets` is a
> generic field name: sweeping the whole tree flagged `psu-strength.html`'s
> `lift.sets`, that page's authored PRESCRIPTION matrix, which has nothing to
> do with a logged session — so pass 2 runs only over files that NAME this
> store. (2) A bare `Array.isArray` in the window is not a guard for THIS
> value: `mc-bridge.js` guards the log array six lines above its unguarded
> `.sets` read, and the first draft accepted that and called the file clean;
> the guard must now mention `sets`. (3) `mc-bridge.js` reads the store through
> a generic `read(WLOG_KEY)` helper, so **pass 1's regex has never matched that
> file at all** — its four call sites happen to be correct, but that was never
> something this gate had verified.
>
> **`mc-finish.js:642` is NOT a defect** and is listed as such, so a fourth
> sweep does not re-open it: `showDone(entry)` is handed the entry
> `saveWorkout()` built three statements earlier, a local variable rather than
> a store read.
>
> **`mc-bridge.js` is named as PENDING rather than fixed**, because it is
> byte-identity-checked against Mikes-Cookbook on deploy (`cross-repo-drift`),
> so changing it here alone turns the main deploy red until the matching
> cookbook commit lands. The throw is real and reproduced —
> `todaysDayType()` raises `(e.sets || []).forEach is not a function` — but
> `mc-macros.js` wraps its only caller in a try/catch returning null, so the
> cost is a silently lost day type in the macro generator, not a blank screen.
> The list may only SHRINK: an entry that stops being an offender fails the
> gate until it is removed, so a stale exemption cannot quietly excuse the next
> defect. Proven to fail on all four shapes — reverted fix, a planted new
> reader, a stale exemption, and a wrong-scope guard — before landing.

> **Companion flagship-readiness plan:** [`flagship-readiness-roadmap.md`](flagship-readiness-roadmap.md)
> (opened 2026-10-23 against `main @ 27fc096`) is the repository copy of a
> three-phase audit run with the owner across three `AskUserQuestion` rounds:
> a health audit, a program-engine and tab-by-tab master audit, and a
> real-world gym-readiness stress audit. Each was published as an artifact;
> standalone copies, runnable acceptance scenarios and captured evidence live
> in `GO_LIVE/flagship-audit/`. It has 40 defects (`D-01`–`D-40`), each with a
> `file:line` root cause, and phases `R1`–`R7`, `C`, `G`/`I` and `E`/`J`. Each
> phase opens with its own `AskUserQuestion` check-in, per the multi-phase rule.
> Scratch-listed (`content-manifest.json`), so it never ships to the public
> Rolodex build.
>
> **What it found that no gate in this file sees.** None of the gates logs a
> set and then does something else.
> - **A week, phase or cycle tab round trip deletes the live session on all 7
>   tabbed engines.** The `DEF-CR-02` re-render restore exists, but
>   `mc-session.js` wires it only inside `if (session)`. A page with no record
>   at load never gets it, and `save()` then deletes the record at zero ticks.
> - **The suggested load never reaches the one-tap prefill.** `S2`'s ghost puts
>   text in every field's value, and `mc-suggest.js` skips any field that isn't
>   empty. Two independently correct changes collide, the same shape the
>   journey gate exists for.
> - **Set logging:** an unticked set is still saved at Finish, and a running
>   rest timer is never persisted. The custom workout's own Finish saves
>   **zero** sets, because it reads the pre-`2.1` key.
> - **History** shows storage keys. `slugOf()`'s 24-character truncation makes
>   **12 keys shared by 34 catalog exercises**.
> - **Data loss:** restoring an older backup overwrites newer workouts. A pull
>   brings a deleted workout back, because `mergeWorkoutLog()` is a pure union.
>
> **`B5`'s offline constraint has a workaround.** `B5` recorded that `sw.js`'s
> production-origin guard makes a true offline reload observable only on the
> deployed origin. `fa-offline-sw.js` serves a copy of the tree *as* that
> origin, using a throwaway self-signed certificate, a local HTTPS server and
> Chromium's `--host-resolver-rules`. The real service worker then installs
> and controls the page. It confirmed that logging and finishing a workout
> works offline. It also found that **a deploy evicts the prefetched program
> pages while "Available offline ✓" stays**: `activate` purges the old cache,
> and the prefetch record has no tie to `CACHE_NAME`.
>
> **The touch floor moves to 48px with 8px spacing**, the owner's UI standard.
> That replaces the 44pt floor this file cites throughout. Until `R6` lands
> the gates still enforce 44; `R6` raises `check-journey.js` and
> `CHROME_SELECTORS` together, seeded as a ratchet.
>
> **The scenarios are acceptance tests, not CI gates.** Each asserts the
> decided behaviour, so on the audited tree the open defects print as FAIL:
>
> | Scenario | Pass | Note |
> |---|---|---|
> | `fa-engines.js` | 3 of 14 | |
> | `fa-repro.js` | 2 of 23 | the 2 passes are controls |
> | `fa-offline-sw.js` | 3 of 7 | the 3 passes are controls |
>
> They stay out of `verify.yml` on purpose (`W-I1`); wire each check in as its
> fix turns it green. `fa-kill-window.js` is a measurement, not a check. A set
> ticked 0.3 s or 1.5 s before a hard kill was lost; at 3 s and 6 s it was
> kept. That is one trial per delay on one Chromium build.
>
> **R1 shipped (2026-10-23), steps 1–8.** Every R1 acceptance check passes
> (R-01 on all 7 engines, R-02–R-05, R-13, E-12). The journeys are a CI gate
> now, `tools/test-mc-session-durability.js` (18 of 22 checks fail on the
> pre-R1 tree). A second new gate, `tools/check-workout-log-writers.js`, makes
> `mc-log-read.js` the only writer of the workout log. Three things to know
> before touching this layer again:
> - `mc-session.js` no longer infers an untick from a row missing from the
>   DOM. The stored list shrinks only on `mc:set-unchecked`, Finish
>   (`mc:workout-finished`) or Discard.
> - Deleted workouts are recorded in their own synced store,
>   `mc_workout_log_deleted_v1`, not as tombstones inside the log, so none of
>   the log's twenty readers had to change.
> - The storage-full writer lives in `mc-log-read.js` now
>   (`MC_LOG.writeStore`), and `MCSetlogUtil.writeStore` delegates to it.
>
> Step 9 (an IndexedDB journal) and the residuals are listed in the roadmap's
> R1 section. One residual is a sync gap: an untick can still be restored by a
> pull before the next push, because the set log has no deletion records.
>
> **R2 shipped (2026-10-24), all six steps.** R-06 and R-07 pass. The root
> cause is worth knowing: `mc-live-tracker.js` inferred a running rest from
> `#timerFloat`'s `.visible` class, which M3b stopped setting on pages with set
> rows, so a rest never took the wake lock there. Rest state is now an event,
> `mc:rest-state`, dispatched by `mc-timer.js`; the remaining time is
> `TMR.remaining()`. Never read either from the float again. The session lock
> and clock start at the first ticked set, re-acquire on every return and
> release at Finish. "Keep screen on during workouts" is
> `mc_prefs_v1.keepAwake` (default on), with its toggle in the account sheet.
> A rest reaching zero shows a full-width bar, `#mcRestEnd`, under the
> session toolbar. It is deliberately not tappable: its first draft covered
> End workout, which `check-journey.js` caught. Residual: video
> view and the cue toggles are reachable only from the hidden float.
> **The "cards at load" trap, a sixth time:** `mc-live-tracker.js` returned at
> load on an F3 day list, so a session entered by tapping a day got no rest
> lock and no activity record. It now defers on `MC_SCAN`, and the gate's
> `DAY-LIST` checks enter from the day list rather than a `?day=` link. A
> journey check that only deep-links cannot see this class of bug.
>
> **R4 shipped (2026-10-24), all five steps.** R-08, R-11, R-12 and all 14
> engine checks pass (`fa-engines.js` 4 → 14 of 14). The R4 checks live in
> `tools/test-mc-exercise-identity.js` (47 → 61). Four things to know before
> touching identity or progression again:
> - **A ghost is not a value.** Since `S2` the suggested fill is written into
>   the field's real `value`, so "is it empty?" is false on every row. Code that
>   means "not yet confirmed" must test `dataset.ghost`, as `mc-suggest.js`'s
>   prefill now does.
> - **Keys are the whole name.** `slugOf()` no longer cuts at 24 characters.
>   A long name's old bucket is carried forward only when nothing else could
>   have written there; the catalog's shared prefixes are pinned as
>   `SHARED_LEGACY` and re-derived by `tools/test-mc-setlog-plan.js`.
> - **A finished set carries `name` and `key`.** The name comes from `n` on the
>   `mc_setlog_v1` set entry, which survives `mergeSetlog()` because set entries
>   are copied whole. Legacy key-named sets are resolved in `MC_LOG.readSets()`
>   on read, never rewritten, so any reader that goes through it gets names.
> - **Load `mc-log-read.js` before any inline script that calls it.**
>   `workout-detail.html` rendered at parse time with the reader nine lines
>   below, so its guarded path had never run.

> **R3 shipped (2026-10-24), all five steps.** S-04 to S-07 pass, and
> `fa-offline-sw.js` is a CI gate now (9 of 9; 3 of 9 on the pre-R3 tree). Four
> things to know before touching the service worker or the offline path:
> - **Read `CACHE_NAME`, never `caches.match()`, in the fetch path.**
>   `caches.match()` searches every cache, including `mc-training-carry-v1`,
>   which holds the previous deploy's pages and must only answer when the
>   network fails.
> - **The prefetch record is a hint, not proof.** It names its URLs and the
>   app cache it filled; `MCOfflinePrefetch.verify()` asks the Cache API, and the
>   dashboard's "Available offline ✓" is painted from that.
> - **Per-set cloud writes go through an outbox** (`mc_workout_logs_outbox_v1`,
>   `tools/test-mc-outbox.js`). It keeps one operation per set, the latest, so an
>   offline untick replays as a delete.
> - **`reg.update()` returns a promise.** A `try/catch` does not catch its
>   rejection. A failed update check is also the app's signal for Wi-Fi that is
>   connected but not getting out.
> - **The offline harness needs Playwright's `proxy` option** with a bypass list,
>   because an agent sandbox's Chromium ignores `--no-proxy-server`.

> **R5 shipped (2026-10-24), all six steps.** R-09, R-10, R-14 and R-15 pass;
> `fa-repro.js` is 23 of 23 and is a CI gate now, as is `fa-engines.js`. Four
> things to know before touching sheets, swaps or the session plan:
> - **Every overlay is adopted by `mc-sheet.js`** (loaded by `mc-nav.js`): dialog
>   role, focus, Escape, scroll lock and a Back entry. A new overlay gets the
>   contract by matching its `SHEET_SEL` or carrying `data-mc-sheet`, and must
>   close on a click on its own backdrop. Never call `history.back()` to undo a
>   closed sheet or day; its entry is marked spent and the next Back steps over it.
> - **A swap is not a rename.** `data-mc-swap-name` wins in `origNameOf()`, and
>   `MCSetlogUtil.rekeyCard()` rebuilds the logger under it. Swaps and
>   reorders are today-only by default (`mc_swaps_today_v1`,
>   `mc_ex_order_today_v1`); nothing writes `mc_replacements_global` any more.
> - **Today's + Add set / Skip go through `planFor()`** (`mc_session_adjust_v1`),
>   so rows, counters and Finish agree. Its read is cached; `planFor()` runs per
>   card per pass and an uncached read doubled `storageReads` on the perf gate.
> - **Use `MC_SHEET.confirm()` / `.alert()`** for athlete-facing questions, not
>   the OS dialogs. A test that answered a native dialog has to click
>   `[data-mcsh-ok]` now.

> **C shipped (2026-10-24), all five steps.** Strength & Supersets week 6 now
> builds lighter than week 5 on every day. Four things to know before touching
> deloads, schedules or the Modality Matrix data:
> - **A deload is `reduceFor()` in `mc-setlog.js`**, the one place a reduced
>   day changes a row count. It keeps `floor(2n/3)` working sets, drops the
>   drop rows and caps effort on the card. Lighter is still one set fewer, and
>   the deload outranks it. The answer is cached per open program and week,
>   because three engines change week in place.
> - **`ss` is generated now.** Edit `cat-strength.html` (`PMC_SPLITS`, and
>   `PMC_SPLIT_META.cycle`'s `rest`/`deloadWeeks`), then run
>   `node tools/gen-schedules.js`. Never edit its block in `mc-pm-data.js`.
> - **`gen-schedules --check` checks every deload as built:** lighter than
>   every other week of its block and at least a third lighter than the
>   lightest. Week-1 day figures are not the measure; the per-week
>   prescription is.
> - **Pos 4 carries `tut: { down: 3, pause: 2 }`** in `mm-data.js`, and
>   `validate-programs.js` requires it. A tempo badge with a label longer than
>   digits needs `data-tempo-label`, or `mc-group-split.js` cuts it.

> **R6 shipped (2026-10-24), all six steps.** The session surface meets the
> owner's 48px / 8px / 13px standard on all 9 journey pages (0 / 0 / 0; it
> was 77 / 69 / 217). Four things to know before touching session UI:
> - **`check-journey.js`'s `SWEEP` hard-fails** any control under 48px, any
>   pair under 8px apart and any text under 13px on the toolbar, the rest-end
>   bar and every exercise unit on screen. Page chrome (week tabs, back link,
>   nav) is still the CHROME ratchet's: it is on the visual ratchet's day-list
>   baselines, which need a CI re-baseline.
> - **Replace / Reorder live in the logger's "today" row** with + Set / Skip
>   (the owner kept them on the card). `MC_CARD_ACTIONS` in
>   `mc-card-actions.js` is the bridge; there is no second copy of either.
> - **One rest readout:** `body.mcs-resting` is set only when there is no
>   inline rest row, so the toolbar keeps elapsed while the row counts down.
> - **The in-session PR** is local (`prCheck()` in `mc-setlog.js`): it needs
>   an earlier session to beat (G-03) and today's other sets count against it.

> **R7 shipped (2026-10-24), all three steps.** Nothing past 200 finished
> workouts is dropped any more, there is a CSV export, and a signed-out athlete
> gets a backup reminder. Four things to know before touching the log or backups:
> - **The newest 200 stay in `mc_workout_log_v1`; older ones go to
>   `mc_workout_archive_v1`, compacted.** `mc-log-read.js`'s `capLog()` writes
>   the archive FIRST, so a full device keeps the log long rather than losing
>   the overflow. Read `MC_LOG.readAllWorkouts()` for anything that wants all
>   of history (History, detail, Stats, calendar, trend chart, CSV); it dedupes
>   a workout present in both. Everything else may keep reading the log.
> - **`mergeWorkoutLog()` no longer cuts at 200.** A pull hands the merged log
>   to `MC_LOG.rollover()`. The archive syncs untrimmed under its own
>   `workoutArchive` strategy and honours the same deletion records.
> - **The compact form is lossless** (`compactWorkout`/`expandWorkout`): unknown
>   entry and set fields ride along. `tools/test-mc-archive.js` holds it to that.
> - **Only the JSON backup counts as a backup** (`mc_backup_last_v1`, device-
>   local). The CSV is for spreadsheets and cannot be restored.

> **G shipped (2026-10-24).** The token gate now sees inline HTML,
> JS-injected CSS and `rgba()`, which together held 915 cool neutral
> literals it had never measured. All of them moved onto the warm ramp, and
> there is one bottom nav. Four things to know before touching colour or nav:
> - **`check-design-tokens.js` pass 6 hard-fails any cool neutral, by value,
>   in `.css`/`.html`/`.js`.** A blue-leaning colour with chroma of 44 or less
>   fails unless it leans green, cyan or violet, or is a dark navy. To keep one,
>   name it in `COOL_SEMANTIC` with the job it does; `#334155` is there as the
>   governed rest-day slate.
> - **The migration matched WCAG luminance**, so contrast did not move (dark
>   56 → 56). Use the same rule for a new neutral: the `--ink-*` step it means,
>   or its warm equal-luminance literal where `base.css` is not loaded.
> - **`mc-nav.js` is the one nav:** the dashboard's line icons, History
>   (`workout-logs.html`) as the fifth tab, 48px tabs and an `is-current` gold.
>   Stats lives in Home's Training Tools and at the top of History.
> - **The visual ratchet's pixelmatch threshold (0.1) ignores an
>   equal-luminance hue shift.** It measured 0% here while 2–25% of pixels
>   moved. It guards layout and big colour changes, not a palette's warmth.

> **I shipped (2026-10-24).** The workout builder (`build-workout.html`) is
> exercises first: it opens on search, and the name, program and collection
> are asked in the review sheet's Save step. The name is pre-filled from the
> main muscles, and ▶ Start workout appears in the same sheet after Save.
> Warm ramp and gold accent, superset violet and cluster cyan kept, 48px
> controls. The placeholder count uses Home's rule (catalog minus
> cardio/core), so the two always agree.

> **E shipped (2026-10-24); its table is the owner's to run.** Field errors
> now leave the device: `mc-error-beacon.js` (on Home) sends new
> `mc_errors_v1` entries to `public.client_errors`, signed-in athletes only, at
> most every 10 minutes, each once, the source cut to a file name.
> `supabase/phase14-client-errors.sql` is **not applied**; until it is, the
> insert fails and the entries wait. Every browser gate in `verify.yml`'s smoke
> step now echoes `FAILED: <gate>`.

> **J shipped (2026-10-24).** `workout-core.js` and `workout-logger.js` are
> generated bundles of 24 shared modules, committed, from `tools/bundles.json`.
> Four things to know before touching a shared module:
> - **Edit the member, then run `node tools/build-bundles.js`.** Never edit a
>   bundle. `--check` in CI fails on a stale bundle, a page still carrying a
>   whole run as separate tags, or a page loading a bundle and a member.
> - **A member must stay declaration-free at top level** (one IIFE, or one
>   `window.X =` assignment). Each is wrapped in its own `try/catch` so one
>   module's load error cannot stop the rest; a top-level `const` inside that
>   block would vanish from the global scope, so the generator refuses it.
> - **Gates read members, not bundles.** A new source-scanning gate should skip
>   `tools/bundle-outputs.js`'s names, or it will count each module twice.
> - **Measured on emulated Slow 3G:** first paint 12.0 → 7.4 s where the bundles
>   apply; bytes barely move (no minification). `mm-p1/p2/p3` are not bundled.

> **N1–N3 shipped (2026-10-24).** Three residuals closed in one PR. Things to
> know: an untick writes `mc_setlog_deleted_v1` and every set carries its tick
> time `t`, so `mergeSetlog()` drops a set unticked on another device (pass the
> records as its third argument anywhere you merge the set log); the inline
> rest row carries **Full screen** and **Rest cues**, rendered by the same
> `renderPrefToggles()` as the float; and the page chrome is at 48 — the week
> tabs through one `.tabs-bar .tab` rule in `base.css`, which no per-page `.tab`
> overrides because none sets a height.
> **Residuals 1–5 shipped (2026-10-25).** These are from the R-phase residual
> lists. Three things to know:
> - **A new-best set stores the weight it beat** (`pr` on its `mc_setlog_v1`
>   entry), and `paintLoggedRow()` repaints the PR line from it. Don't re-run
>   `prCheck()` on a reload: by then the set itself counts as today's.
> - **A swapped card shows the original's done sets as done and read-only**
>   (`paintCarried()`, `.mcl-carried`), keyed by `preSwapIdOf()`. They stay in
>   the original's bucket.
> - **A set-log bucket is a LIST of sessions.** `mc-biomech.js` read
>   `bucket.sets` and so found no history after EN-10. Use
>   `MCBiomech.heaviestIn()`, or `MCSetlogUtil.histKey()` for a card's own key.
>   Never match a key by substring.
>
> Also: `logSet(entry, push)` queues the push with an offline write and sends
> it on replay, and `#2d3748` is `var(--muted)`.

> **S1–S7 shipped (2026-10-25) — settings, double progression, diagnostics.**
> Surveyed first: the wake-lock switch, the global error catchers, the beacon
> and the update banner already existed, so only the gaps were built. Owner
> decisions: one table (`client_errors`, extended) with sending **opt-in,
> default off**; Repair clears **caches and UI state only**; settings stay
> **instant-apply**; auto-move after logging **on**, after rest **off**.
> Four things to know before touching these:
> - **Workout prefs are `mc_prefs_v1`**, read through `MC_PREFS.get()` on
>   workout pages and edited on **`workout-settings.html`** (the owner's
>   reference screen: grouped cards, **staged Cancel / Save changes** — this
>   reversed the earlier instant-apply decision the same day). The page's
>   `GROUPS` defaults must match `MC_PREFS.get()`. New keys: `autoRest`
>   (ticking a set starts the rest — the only auto-start site is
>   `mc-setlog.js`), `autoMoveLog`, `autoMoveRest`, `showMax` (all-time max
>   beside Last, from `readAllWorkouts()` by name). The page is in
>   `EAGER_HTML`, because the rest row links to it mid-session. A rest that runs to zero dispatches
>   `mc:rest-over` and washes the screen green (`#mcRestFlash`), whatever the
>   sound pref says — the web cannot read the silent switch.
> - **Double progression is the rep half of `mc-suggest.js`** (`repGoals()`):
>   inside a range the goal is last + 1 up to the top; at the top the load steps
>   and reps reset to the bottom. **The goal is in the hint only**; the reps box
>   ghosts what was done (`repGhosts()`), because a ghost ticked unchanged is
>   logged as-is (board decision R-1). Only **6 authored prescriptions**
>   use a range; it mostly serves custom workouts, whose reps are free text.
> - **`MC_ERRLOG.rec(kind, message)`** (head boot) is the one recorder for
>   failures that do not throw: `storage` from `MC_LOG.writeStore`, `network`
>   from `mc-sync.js` — the latter once per distinct failure per 30 minutes and
>   never offline, so a retry loop cannot flush the 20-entry buffer. Entries
>   now carry a stack (`x`). The account sheet's **Diagnostics** reads it.
> - **Repair is an allowlist** (`REPAIR_LOCAL_KEYS` in `mc-account.js`), not
>   "every unsynced key": that set holds the live session, drafts and the
>   outbox. It is refused offline. `phase14-client-errors.sql` is still **not
>   applied**.

> **Companion feedback plan:** [`field-feedback-roadmap.md`](field-feedback-roadmap.md)
> (opened 2026-10-25, `FB1`–`FB4`) closes the loop from a report to a fix:
> capture → redacted GitHub issue → scheduled Claude fix session (draft PRs
> only) → the reporter sees "Fixed". **The repository is public, so an issue
> never carries the athlete's words** — those stay in `client_reports`,
> readable by admins only.
>
> **FB1 shipped (2026-10-25).** `mc-report.js` (`MC_REPORT.open()`) is the
> **Report a problem** sheet, on the account sheet and at the foot of
> `workout-settings.html` (which the rest row links to mid-session). A report
> goes into `mc_reports_outbox_v1` FIRST and is sent from there, so offline or
> signed out loses nothing; Home flushes it. It is an explicit act, so it does
> not wait for the telemetry switch. Its `error_fps` use the same djb2 as
> `mc-error-beacon.js`, held equal by `tools/test-mc-report.js`, so a report
> joins to `client_errors`. `supabase/phase15-client-reports.sql` is the
> owner's to run.
>
> **FB2 shipped (2026-10-25).** `.github/workflows/field-reports.yml` runs
> `tools/field-reports-sync.js` hourly, on demand, and when a triage issue is
> closed or reopened. It asks the `field-reports` Edge Function (deployed,
> `verify_jwt: false`, guarded by `CRON_SECRET` like `weekly-checkin`) for new
> reports and crash types, opens **one issue per report and one per crash
> fingerprint** (`field-report` / `field-error` labels), comments on a known
> crash type's issue when it grows and reopens it if it recurs, and reports back
> what it filed (`client_reports.issue_number`, `client_error_issues`). The
> function never sends a report's message or a user id, and the sync script
> never writes one: `tools/test-field-reports-sync.js` feeds it a leaky row and
> fails if either reaches an issue. Device text cannot @mention or close a code
> fence. Without `WEEKLY_CHECKIN_SECRET` the job warns and exits green.
> `supabase/phase16-field-triage.sql` is the owner's to run, after phase 15.
>
> **FB3 + FB4 shipped (2026-10-25).** FB3 is a scheduled task, **"Weekly field
> review"** (Sundays 7:42pm America/New_York, a fresh session each run, draft
> PRs only, never quotes an athlete on GitHub); it can be run at any time from
> claude.ai's scheduled tasks, and `field-reports.yml` can be run by hand to
> file what's new. Its Supabase connector is attached (checked 2026-10-25),
> so it reads report descriptions. FB4:
> `MC_REPORT.mine()` reads the account's own reports (read-own policy, never
> asks for `user_id`), Diagnostics shows **Your reports** with status, and Home
> shows a one-time **Fixed** note (`mc_reports_seen_v1`), built in the module
> because no shared toast exists. The note sits above the tab bar, dismissed by
> the athlete rather than by a timer.
>
> **FB5 + FB6 (2026-10-25) — status follows GitHub labels, and an owner-only
> Field log.** The loop was tested end to end on a real phone (report #1 →
> issue #377 → closed → Fixed), and that first report found two wrong fields
> (#378: the program sent its card JSON, the build listed the fonts cache).
> Status is now set **only on GitHub**: closing, reopening, the `in-progress`
> and `needs-decision` labels, and a PR that says `Fixes #N` (which adds
> `in-progress` itself). `field-reports.yml` runs on those events and sends one
> `status` action to the Edge Function, which writes both `client_reports` and
> `client_error_issues` (`supabase/phase17-field-status.sql` adds
> `needs_decision` and the crash-type status column). `field-log.html` reads
> both tables for an admin (`MC_SB.isOwner()`), newest first with status
> filters, and is **read-only on purpose** so it can never disagree with the
> issue. Its link appears in Diagnostics only for the owner. The athlete's
> words are on that page and never on GitHub.
>
> **FB7 (2026-10-25):** the same workflow keeps a user-level GitHub Project
> board in step (`makeBoard()`), but only when `FIELD_PROJECT_TOKEN` (secret)
> exists — `GITHUB_TOKEN` cannot write a user-owned board. The board is found
> by its title, **Field log** by default (`FIELD_PROJECT_TITLE`), unless
> `FIELD_PROJECT_NUMBER` (variable) names it. It never fails the job; the database and the issue are the
> record, the board is a view.

> **Corrections and owner items.** Phase 2's "25 of 580 lifts off the ×0.5
> increment rule" is corrected to **18 plus 1**.
>
> **Owner items, closed (2026-10-25).** `WEEKLY_CHECKIN_SECRET` / `CRON_SECRET`
> are set: the first `field-reports.yml` run reached the Edge Function (a
> mismatch is a 401) and reported nothing new. `phase14`, `phase15` and
> `phase16` are applied, read back from `pg_catalog`.
> **Leaked-password protection is CLOSED as not applicable, permanently:** it
> is a paid-plan Supabase feature and this project is on the free plan (owner,
> 2026-10-25). Do not list it as an open item, an owner action, a launch
> condition or a risk in any repo document or report; the advisor's WARN for
> it is expected and is not a finding. Historical records that mention it as
> open are left as written.
>
> **The weekly check-in still has not sent (found 2026-10-25).** With the secret
> set, run 16 got past the guard and the Edge Function returned **500**: its log
> reads `Vapid public key must be a URL safe Base 64 (without "=")` at
> `index.ts:125`. The VAPID public key stored as a function secret is malformed;
> the app's key (`mc-push.js`) is valid. That secret is the owner's to re-set.
> **Resolved by rotating the pair (2026-10-26):** the old pair's private key was
> not recoverable (both secrets had been set to the public key), so a new pair was
> generated, both Supabase secrets set, and `mc-push.js` carries the new public
> key. A subscription is bound to the key it was made under, so `migrate()`
> replaces a subscription made under any other key on the next load, without a
> new permission prompt (`mc_push_key_v1` records the key; `tools/test-mc-push.js`).
> **The app asks only once**, so PR #382 also added a **Notifications** switch to
> Workout Settings (`MC_PUSH.enable()`). It waits for the Supabase save and says
> why when it cannot finish: an iPhone not opened from the Home Screen, blocked
> permission, or signed out. Before it existed, `push_subscriptions` held 0 rows.
>
> **CONFIRMED SENT (2026-10-27, run 20):** the first successful weekly check-in.
> The owner's phone re-subscribed on the new key at 21:52 UTC after the deploy, and
> `weekly-checkin` answered `HTTP 200 {"sent":1,"skipped":0,"total":1}`. Runs 1–19
> had all failed. **Still unseen:** the record push from `push-notify`. It uses the
> same two secrets, so it should work, but it has not been observed on a phone.

> **Phase T1 shipped (2026-10-25) — the small gaps, plus Mike's Cookbook for
> the one shared file.** Plan in `flagship-readiness-roadmap.md`'s Phase T.
> Things to know before touching these:
> - **`mc-bridge.js` guards an entry's `sets`** and is byte-identical again in
>   both repos; `check-log-readers.js`'s `SETS_PENDING` is empty. Merge order:
>   the cookbook PR's drift gate compares against this repo's `main`, so this
>   repo merges first.
> - **A set entry may carry `wk` (`"prog|week"`) and `dl`.** `wk` is the program
>   week it was ticked on, from `MC_PROGRAM_DAY.current()`; `paintLoggedRow()`
>   does not repaint a tick from another week, so a week-1 tick no longer shows
>   on week 2's same lift. A set with no `wk` paints as before. Two weeks of the
>   same lift ticked on one DAY still share one bucket, since the key is the lift.
>   `dl` marks a set logged on a scheduled deload week: `mc-suggest.js`'s
>   `completedSessions()` reads past such a session, and during the deload week
>   itself the suggestion keeps the last load with no rep goals.
> - **`paintCarried()` reads both directions.** A swapped card shows the
>   original's done sets (R5); an UN-swapped card shows the sets a substitute did
>   for it today, found by the substitute's own `sw` field, so an undo survives a
>   reload with no new store. Sets with no row get a `+N more sets done as …` line.
> - **Every tick and untick is also journaled to IndexedDB** (`mc-setlog-journal`,
>   `durability: 'strict'`) and the next load replays what `mc_setlog_v1` is
>   missing (`replayJournal()`), today's records only. A SIGKILL 0.1–1.5 s after a
>   tick lost it from localStorage in headless Chromium; the journal brings it back
>   (`tools/test-mc-crash-journal.js`). **Not verified on iOS**, which is the
>   platform the roadmap asked to check first.
> - **The outbox drops a write the server refuses** (SQLSTATE 22/23, or HTTP
>   400/404/409/422) and records it in diagnostics; 401/403, 5xx and no response
>   still wait. **Deletion records** are pruned after a year, and **the SW's
>   carry-over cache** drops copies this deploy holds or fetched more than 60 days
>   ago (by Date header) on every activate.

> **QA collision audit shipped (2026-10-28) — [`qa-collision-audit.md`](qa-collision-audit.md).**
> Six defects found by tapping a control and then looking at something else.
> Two things to know:
> - **A card's tap-to-check handler must ignore `window.MC_CARD_TAP_IGNORE`**
>   (`mc-setlog.js`), read at click time. Before this, about 30 handlers kept
>   private ignore lists that were older than the logger, so on 51 of 79
>   logging pages the rest chip, ⓘ or the Log Sets strip also marked the
>   exercise done. A new handler of that kind starts with
>   `if(e.target.closest(window.MC_CARD_TAP_IGNORE||'button,a,input,select,textarea'))return;`.
> - **A card with the set logger is completed by its sets only** (owner
>   decision). `mc-setlog.js` marks it `.mcl-host` and the ignore list names
>   that class, so the old name-tap gesture does nothing there.
> - **`--z-modal` is 175, above every fixed bar.** It was 110, under the
>   bottom nav, and End workout is on screen while the nav is. A fixed
>   element joins the `base.css` scale. The superset hop bar's literal 1000 is
>   what covered the recap's buttons. The dialog overlay scrolls (T4's
>   layout) and pads for both insets.
> `tools/check-tap-intent.js` guards all of it (12 of 16 checks fail on the
> pre-fix tree). **T4 below (PR #385) fixed three of the same defects in
> parallel and merged first**; the two were merged with both behaviours kept:
> T4's scrolling overlay and open-on-tap superset rows, this audit's shared
> ignore list and the 175 value. Both gates run in CI.
>
> **QA cycle 2 (2026-10-31) — the three queued checks.** Non-workout pages:
> clean. Two things to know:
> - **A second tap on a DIFFERENT control within 450ms / 24px is swallowed**
>   (`mc-sheet.js`). Before this, a double-tap on Log workout closed Session
>   Complete, on Skip ticked the next exercise's set, and on ⋯ opened Replace.
>   Touch and pen only: a mouse click is never swallowed, so scripted
>   `.click()` journeys are unaffected; a `touchscreen.tap()` probe that needs
>   two fast taps on different controls must wait 450ms.
> - **A light-theme dialog needs its own light rules.** The contrast ratchet
>   measures pages at rest, so text inside an open sheet is unmeasured there;
>   Session Complete kept dark-card ink on a cream card (title 1.12:1).
>   `check-tap-intent.js`'s LIGHT pass measures it now. Body-map neutral
>   shapes carry `.is-neutral` for the same reason.
>
> **Continuous QA (2026-10-28).** Two layers keep running it against the
> DEPLOYED app: `.github/workflows/live-qa.yml` (nightly 03:17 ET + on demand)
> runs the browser gates against the live site and opens or updates one
> `live-qa` issue on a failure; the **"Weekly live QA"** scheduled task
> (Wednesdays 20:23 ET, fresh session, draft PRs only, never merges) reads open
> `live-qa` issues first, then explores. A gate added to that workflow must
> build URLs as `base + '/' + page`, because the live site lives under
> `/4-Weeks-to-Open-/`. This environment denies `mcross2298.github.io`, so the
> agent falls back to local `main` until the owner allows that host.

> **T3 shipped (2026-10-27) — the small known limitations.** Three things to
> know:
> - **`weekTag()` now covers every page with week tabs.** Without a day resolver
>   it reads the page's top-level `activeWeek` (or `week`) by name and tags
>   `page:<PID>|<week>`. Keep that name if you write a new multi-week page.
> - **Home's greeting is not in the sticky bar any more** (`.dash-hello`). The
>   avatar under it is the account-sheet button (`mc-account.js`), never
>   decoration: do not hide it to make room.
> - **A carried page with no Date header is stamped `x-mc-carried-at`** on its
>   first prune and ages from there. Same-lift-two-weeks-one-day still shares a
>   set number, deliberately; see the roadmap's T3 section.

> **T4 shipped (2026-10-27) — overlay collisions, from the owner's phone.**
> Three things to know before touching fixed bars, dialogs or row gestures:
> - **A dialog covers every bar.** `--z-modal` is **175** (T4 set 145; the QA
>   collision audit's merge raised it above the rest Video view, 150), above the nav (140).
>   At 110 the nav covered Session Complete's Done whenever a session ended with
>   no tick (the nav hides only once a set is ticked). A new fixed bar goes on
>   `base.css`'s scale below it, never a bare literal: the hop buffer's `1000`
>   covered the Finish sheet.
> - **A row with a set logger is finished by its ticks only.** Since R3 a body
>   tap is how a collapsed row opens; it used to mark the lift done and start a
>   round rest with 0 sets logged.
> - **`tools/test-mc-overlay-stack.js`** hit-tests the controls with two
>   surfaces on screen at once. Use the same check (`elementFromPoint` at the
>   control's centre) for any new overlay.

> **T5 shipped (2026-10-31) — the three deferred items.** Three things to know:
> - **`F3-5`'s page conversions are #411's** (above); T5's own copy of them was
>   dropped when the two met. T5 adds `clampOpenDay()` to the three tabbed
>   STNDR pages (`weeks-to-open`, `push-pull-legs`, `bro-split`): a tab switch
>   with a day open returns to the list when that day is rest or missing in
>   the new week/phase, instead of rendering a blank screen.
> - **A tick or untick is stamped after the event it follows**
>   (`causalStamp()` in `mc-setlog.js`): an untick after the tick it removes,
>   a re-tick after any untick record this device holds. A skewed clock on
>   another device can no longer reorder them. The merge rule is unchanged.
> - **A set-log session's keys are SLOTS.** A slot is the plain set number,
>   or `"<n>@<week>"` when today's `n` already belongs to another program
>   week (`slotFor()`; map a slot to its row with `baseSn()`). Code that
>   wants set numbers must not assume every key is an integer: use
>   `parseInt`/`parseFloat`, or skip `@` slots the way `mc-suggest.js` does.
>   `mergeSetlog()` splits two devices' different weeks into slots the same way.

> **Companion ops plan:** [`ops-signals-roadmap.md`](ops-signals-roadmap.md)
> (opened 2026-11-02, issue #421, `O1`–`O3`) gives the apps a shared event log,
> starting with training. Each phase keeps its own check-in. Scratch-listed.
>
> **`O1` written (2026-11-02); the owner applies the SQL.** Three things to know:
> - **`supabase/phase18-ops-signals.sql` is not applied until the owner runs it.**
>   `tests/test_rls.py` skips the ops tables by name until then. The file is
>   tested without a credential by `tools/test-ops-signals.js`, which executes
>   it in PGlite, a real Postgres.
> - **The trigger on `workout_logs` must never fail a set.** Its failure becomes
>   a warning. Keep the inner `exception` block if you edit it.
> - **No client writes these tables,** and an event carries ids only, no load.
>
> **`O2` written (2026-12-01); applied on the live project only once the owner
> runs it.** (`O1` is applied.) Three things to know:
> - **The logic is `public.ops_refresh_training()` in
>   `supabase/phase19-ops-baselines.sql`**; the `ops-nightly` Edge Function
>   only checks `x-cron-secret` and calls it, and `phase20-ops-nightly-cron.sql`
>   schedules that. Change the rule in SQL, where `tools/test-ops-signals.js`
>   executes it against seeded histories with a fixed "today".
> - **A planned day is inferred from history** (a weekday trained on 3 of the
>   last 8 weeks, `likelyTrainingDays()`'s rule), because program schedules are
>   not in the database. `training.sessions_missed` fires on the second missed
>   planned day, once per lapse, keyed on the day the lapse began.
> - **Days are New York days.** Seed test times as New York wall-clock times,
>   never a fixed `-05`: that is wrong before 1 November and moved an 11pm
>   October set onto the next day in this phase's own first test run.

> **Companion settings plan:** [`settings-pathways-roadmap.md`](settings-pathways-roadmap.md)
> (opened 2026-11-21, `SP1`–`SP4`) brings four patterns over from the household
> finance app: typed push routing, one Settings hub with per-alert push
> switches, display & accessibility settings, and a made-up athlete fixture.
> Each later phase keeps its own check-in. Scratch-listed.
>
> **`SP1` shipped (2026-11-21) — a tapped push opens what it is about.** Before
> this, every push opened `dashboard.html`. Three things to know:
> - **`mc-push-route.js` (`MC_PUSH_ROUTE`) is the one router.** `sw.js` loads it
>   with `importScripts`; `tools/test-mc-push-route.js` runs the same file and
>   drives `sw.js`'s real `notificationclick`. A new push type goes in its
>   `ROUTES` and in `push-notify`'s `PUSH_TYPES`; the test fails if they differ.
> - **A tap never navigates an open window.** It focuses a window already on
>   the target page (a PR focuses any open window, since it fires mid-session),
>   or opens a new one.
> - **Untyped pushes open Home, as before**, so the client and Edge Functions
>   can deploy in either order.
>
> **`SP2` shipped (2026-11-21) — one Settings page, a switch per push.**
> `workout-settings.html` is titled **Settings**. Things to know:
> - **`mc_notify_v1` is which push types are off** (`{ pr: false }`, unset is
>   on), synced per key. `sendPush()` checks it, and so do `push-notify` and
>   `weekly-checkin` on the server. A new push type needs a row in Settings'
>   `NOTIFY` as well as `ROUTES` and `PUSH_TYPES`; the test holds all three.
> - **Diagnostics lives under Settings → Help** and opens as the account
>   sheet's panel (`MC_ACCOUNT.openDiagnostics()`). The account sheet no
>   longer carries it.
> - Settings does not load `mc-sync.js`, so a change syncs when Home next runs.
>
> **`SP3` shipped (2026-11-21) — Appearance in Settings, applied everywhere.**
> Things to know:
> - **The head boot applies `mc_personal_theme_v1`'s density, motion and text
>   on every page** (`data-density`, `data-motion="off"`, `data-text="large"`),
>   because `mc-theme.js` loads on only 14 pages. Accent stays with
>   `mc-theme.js` on purpose. Code that checks reduced motion in JS must read
>   `data-motion="off"` as well as the media query.
> - **Larger text is the `--fs-*` scale, ~15% up.** It reaches only
>   token-sized text. A px literal never grows. History and workout detail are
>   fully tokenized; the bottom-nav label reads `--fs-nav`, which Larger text
>   deliberately leaves at 11px so five labels still fit a phone-width bar.
>
> **`SP4` shipped (2026-11-21) — a made-up athlete, and the roadmap is closed.**
> Things to know:
> - **Use `tools/fixture-harness.js` for screenshots and browser gates that
>   need a trained athlete** (`fixtureContext()` + `openRoute()`, or the CLI).
>   It loads `tools/fixture-athlete.js` before any script and refuses a page
>   whose saved log is not the fixture's. `tools/check-fixture.js` runs in CI;
>   a store the fixture writes must be in `store-registry.json`.
> - **History and workout detail match a program by its `href` too**, because
>   Strength & Supersets is trained on its landing (`cat-strength`), which no id
>   prefix matches. Before this, all of its workouts showed as standalone.

> **Companion Home plan:** [`command-center-roadmap.md`](command-center-roadmap.md)
> and [`autonomy-exec-roadmap.md`](autonomy-exec-roadmap.md) (opened
> 2026-11-23, Command Center PRs 1–4, executive Parts 1–3) record the owner's
> two interviews, shaped like the household finance app's, from the athlete's
> point of view only. Read their decisions-on-record before changing Home.
> Four of them are easy to undo by accident. Home has **no verdict**: it shows
> figures, and the Readiness Brief stays as built. The app is **logbook and
> suggestions only**: it never changes a program, a load or a day. **No new
> push types** are added. An automatic action pauses after **two Undos in 30
> days**. The 12-month measure is friction in the gym: open to first set
> under 30 s, and one tap per unchanged set. Each PR keeps its own check-in.
> Scratch-listed.

> **12-Week Boxing Camp shipped (2026-11-20) — [`boxing-camp-roadmap.md`](boxing-camp-roadmap.md).**
> It is a "Fight Camp" routine on the Conditioning tab (`boxing-camp.html`).
> Things to know before you change it:
> - **The data is `boxing-camp-data.js` (`MC_BOXING_CAMP`).** A heavy-bag
>   round lists only what it ADDS (or `same:N`); "carried over" is derived by
>   `roundCombos()`. Never write a round's full list by hand.
>   `tools/test-boxing-camp-data.js` holds the data to the brief.
> - **The engine is `boxing-camp.js`**, the same Countdown / CountUp shape as
>   `boxing-routine.html`. It has no `protocol`, so it has no guided-timer link.
>   The page is dark-locked, and its CSS (`boxing-camp.css`) uses tokens only.
> - The last phase opened is stored in `mc_boxing_camp_v1`, on this device
>   only. `?phase=N` deep-links to a phase.

---

---

## Previous plan (historical) — workout_cookbook_dev_plan_v2

### Decisions locked in (via AskUserQuestion, session 2026-06-27)
- **Catalog scope (Task 3.1):** Full catalog — add `equipment` + `movement` fields to ALL 539+ exercises
- **Weight engine (Task 3.3):** Hardcoded multipliers per equipment type (no user-input friction)
- **Search no-results fallback (Task 2.1):** Show "No exact matches — try fewer keywords" message
- **Execution order:** Phase 1 → Phase 2 → Phase 3 in sequence; AskUserQuestion alignment check before each phase

### Phase 1 — Polish & Stability ✅ Complete (merged to main)
- `mc-calendar.js`: collapsible toggle (`localStorage mc_cal_collapsed` — moved off `sessionStorage`, which reset the collapse state every new tab even for daily users), chevron indicator, `MCCalendar.toggle()` / `MCCalendar.focus()` API
- `dashboard.html` / `base.css`: text truncation fixes (`overflow-wrap`, `word-break`) on `.hero-name`, `.cat-name`, `.ex-name`, `.ss-name`; `.cat-meta` `-webkit-line-clamp` relaxed 2→3
- `mc-macros.js`: swipe-to-dismiss gesture on bottom-sheet handle (touchstart/move/end, 50 px threshold, scrollTop guard)

### Phase 2 — Search & Nutrition UX ✅ Complete (PR #96, merged to main)
- `mc-macros.js`: `tokenFilter()` client-side multi-keyword AND scoring post-API; `showEmpty()` always-visible prompt (never blank); backspace clears immediately without debounce
- `mc-macros.js`: nutrition sheet contrast — `.nt-ring-lbl` + `.nt-nrow` upgraded from `var(--muted)` → `var(--text)`, font-weight 700→800

### Phase 3 — Exercise Intelligence ✅ Complete (4-Weeks-to-Open- only)
- **Task 3.1:** Done — `exercise-catalog.js` has `equipment` and `movement` fields on all 577 exercises; the actual picker (`mc-card-actions.js` → `openSubstitute()`, powered by `mc-biomech.js`'s `alternatives()`) shows the top 3 closest matches (same muscle + same movement first, then same muscle any movement) plus a "Browse all for [muscle]" link, with gym-profile filtering removed so results are catalog-driven only, matching the locked decision. `Smith` exists as a 7th equipment value alongside the original 6 — left as-is rather than force-folded into Barbell/Machine, since it's a real distinct equipment type on gym floors.
- **Task 3.2:** Closed (verified in roadmap Phase L0, 2026-07-13) — the swap flow is coherent: the meatball "Replace exercise" route (`mc-card-actions.js` `doReplace()`) uses a `confirm()` dialog before navigating to `exercise-library.html?replace=`, and the biomechanical in-place substitute (`applySwap()`) uses a recoverable Undo toast (deliberate gym-floor fat-thumb recovery), persisting `{origLower:newName}` to `mc_replacements_global`/`mc_replacements|<pageId>` which `mc-replace.js::applyReplacements()` re-paints on reload. `mc-live-tracker.js` reads progress from `mc_setlog_v1` + live DOM card counts, **not** `mc_daily_v1` (the store name in the old note was stale — no file references it); the setlog+DOM source is internally consistent, so no code change was needed.
- **Task 3.3:** Done — `mc-suggest.js` has the equipment-aware increment table (Cable/Machine ×0.5 step, Dumbbell "per hand" label) and `mc-maxout.js` has the Cable/Machine ×0.85 Epley coefficient. Regression coverage is wired in: `verify.yml` runs `tools/test-mc-suggest.js` and `tools/test-mc-maxout.js`, and both `pr.yml` and `pages.yml` call `verify.yml`.
- **New:** `exercisedata.json` (904 records, no `equipment`/`movement` fields) was a legacy, unenriched dataset superseded by `exercise-catalog.js` — **retired** (verified gone in roadmap Phase L0, 2026-07-13): no `*.js`/`*.html`/`*.json` file references it, and `tools/build-sw.py` explicitly excludes the superseded datasets from the precache.

---

## One rest timer — `TMR` in `mc-timer.js` (audit G5.0)

**Permanent rule.** The app has exactly one rest-timer implementation: `TMR`
from `mc-timer.js`, surfaced on a page via `makeRestTimer(rest, name)` (which
emits a `.rest-timer` span) and the `#timerFloat` element `buildTimerFloat()`
builds. Never hand-roll a second one on a page.

Twenty-seven pages used to carry a complete duplicate — a `_T` controller,
`_rp()` emitting a `.rest-pill`, `_restFor()`, `_initTF()` and a static
`<div id="_tf">`. **None of it ever ran**: `_rp()` was declared and never
called, so nothing reached `_T`. `.rest-pill` rendered zero times on all 27
pages while `.rest-timer` rendered 8–39. Removing all of it changed the
rendered DOM on zero pages.

That is the trap worth remembering: a dead timer reads exactly like a working
one in source, so it survives review indefinitely.

A second, live variant of the same trap showed up later (CI initiative audit,
2026-08-01): seven pages, spanning both flagship and licensed-influencer
program content, carried a full, *working* page-local `const TMR = {...}`
because they never loaded `mc-timer.js` at all. Not dead code this time —
each one ran fine in isolation — but it meant those seven pages got no
`MC_PREFS` haptics/sound/cue prefs, no Up Next cue, and no screen-reader
timer announcements, silently out of step with the other ~130 pages. All
seven were migrated onto the shared engine; one of them also carried its own
local `updateProgress`/`_progObs`/`addTimerPresets` trio duplicating
functions `mc-timer.js` already provides — same fix, same reasoning.

`tools/check-one-timer.js` (renamed from `check-dead-timer.js`) runs in CI
and fails on: the original dead-subsystem identifiers reappearing, a page
loading `mc-timer.js` while also declaring its own local `TMR` (the two
`const TMR` declarations would throw a SyntaxError the instant the second
one parses — classic `<script>` tags share one global lexical environment),
or a page whose own `makeRestTimer()`/`makeRT()`/`restTimer()` clone emits
the `.rest-timer` chip markup while not loading `mc-timer.js`.

**Volume II Phase 6 ("Operable by Everyone") rewrote the chip itself.** Every
`.rest-timer` (and `mc-setlog.js`'s `.mcl-ck` set-checkbox) used to be a
non-semantic `<div>`/`<span>` with an inline `onclick="...TMR.toggle(...)"`
attribute — unreachable by keyboard, and the exact mechanism behind the D-3
apostrophe bug above. Both are now real `<button>`s carrying `data-secs`/
`data-name` (rest-timer) or `role="checkbox"`/`aria-checked`/`aria-label`
(set-check), with a SINGLE delegated `document.addEventListener('click', ...)`
in `mc-timer.js` doing the `TMR.toggle()` call for every `.rest-timer[data-secs]`
on the page, however it was rendered. A native `<button>` is keyboard-focusable
and fires `click` on both Space and Enter for free — no custom keydown handling
needed. This closes a real escape hatch the old `check-one-timer.js` orphan
check used to allow: a page-local `const TMR` no longer substitutes for
loading `mc-timer.js`, because the delegated listener only exists if
`mc-timer.js`'s own script ran — skip it now and every rest-timer button on
the page is silently inert (no error) rather than throwing "TMR is not
defined".

---

## Single-implementation functions (`tools/check-single-impl.js`)

**Permanent rule.** `TMR` itself isn't the only function that drifted into
per-page clones — `makeRestTimer` (the helper that renders a `.rest-timer`
chip) had **6 behaviorally distinct bodies across 21 sites**, and
`applyReplacements` (re-paints saved exercise swaps) had **5**, before the
CI initiative roadmap Volume II Phase 4 audit collapsed both onto
`mc-timer.js` / `mc-replace.js`. Two of the `applyReplacements` copies never
read `mc_replacements_global` at all — a swap made from the meatball menu
(which defaults to that key) silently never repainted on those pages. Every
`makeRestTimer` copy's apostrophe handling was broken (D-3): the plain
`.replace(/'/g,"\'")` sites were a no-op in a double-quoted JS string, and
the two `esc()`-based sites *looked* safer but had the identical live bug
through a different door — verified by execution — an HTML attribute's
`&#39;` entity decodes back to a raw `'` before the `onclick` string is
parsed as JS, so the string literal still breaks. Only a real
backslash-escaped JS string literal survives that decode step correctly;
see `_mcEscRestTimerJsArg()` in `mc-timer.js`.

`tools/check-single-impl.js` declares a list of function names
(`makeRestTimer`, `applyReplacements`) that must exist **exactly once**
tree-wide and fails CI the moment a second declaration of any of them
appears anywhere — including a byte-identical one, since a duplicate that
matches today is exactly how six divergent variants came to exist in the
first place. An engine whose own `render()` is IIFE-scoped rather than
global (`mm-engine.js`) can't rely on `mc-replace.js`'s usual "wrap
`window.render`" trick, so it calls `mc-replace.js`'s exposed
`window.MC_REPLACE.apply()` hook directly instead — see that file's own
comment for when to use which.

---

## Conditioning Corner

The "Conditioning Corner" is the **Conditioning tab** on `dashboard.html`
(`dashboard.html?tab=conditioning`), rendered by `renderConditioning()` from
`conditioning-data.js` (the `CONDITIONING` object) into `.cond-card` elements.

The owner-only PM inline-editing layer (`mc-pm-inline.js`) covers it:
- direct inline text edits on each card (name / tag / description) via a ✎
  pencil, reusing the page-override pipeline under a synthetic `'cond'` page
  (scope_id = routine id) — no dedicated Supabase section,
- a "Layout & Theme" line (🎨 chip) scoped to the `conditioning` layout view
  (`cards` / `compact` / `grid`, defined in `mc-layout.js`).

---

## Weekly Layout Standard — 7-Day 5-On 2-Off Architecture

> **Permanent rule.** All program HTML pages using this schedule pattern must
> implement a full 7-card day layout. Plain-text rest/active-rest banners are
> forbidden. Every day must be a `.day-card` UI component.

### Schedule pattern
- **Label:** `5-on 2-off` (replace all legacy `4-on 2-off` labels)
- **Day count:** 7 cards per week — Days 1–5 are training/conditioning; Days 6–7 are recovery

### Day specification

| Day | Card Title | Subtext | Card Type |
|-----|-----------|---------|-----------|
| 1 | Chest & Biceps | `Day 1 · 10 exercises · 5-on 2-off` | Standard (Expandable list) |
| 2 | Shoulders & Triceps | `Day 2 · 10 exercises · 5-on 2-off` | Standard (Expandable list) |
| 3 | Back & Traps | `Day 3 · 10 exercises · 5-on 2-off` | Standard (Expandable list) |
| 4 | Legs | `Day 4 · 10 exercises · 5-on 2-off` | Standard (Expandable list) |
| 5 | Conditioning Day | `Day 5 · Select Workout · 5-on 2-off` | Interactive dropdown / link to Conditioning Corner |
| 6 | Active Rest Day | `Day 6 · Recovery Plan · 5-on 2-off` | Info card: Low Intensity Cardio · Stretching · Mobility Work |
| 7 | Rest Day | `Day 7 · Full Rest · 5-on 2-off` | Info card: Full Rest · Deep Sleep & Active Recovery · Optimized Nutrition |

### Card rendering rules
- **Day 5 (Conditioning):** Render as `.day-card` with amber (`#d97706`) accent. Expandable
  panel shows a "Browse Conditioning Corner →" link to `dashboard.html?tab=conditioning`.
  No static exercise list — pulls from the Conditioning Corner library at runtime.
- **Day 6 (Active Rest):** Render as `.day-card` with teal (`#0d9488`) accent. Expandable
  panel shows three activity rows (icon + name + description). Not a training card — no
  exercise counter, no rest timers.
- **Day 7 (Rest):** Render as `.day-card` with slate (`#334155`) accent. Expandable
  panel shows three recovery-focus rows. No exercise counter, no rest timers.
- **Footer order:** PROGRAM SUMMARY → navigation bar → Finish Workout banner must
  appear below the Day 7 card. No content may overlap or clip Day 7.

---

## Gym Programming Rules & Station-Anchoring Constraints

> **Permanent constraint applied to all future program builds.** Every superset,
> triset, and giant set must satisfy exactly one of the four approved archetypes.
> These rules exist to eliminate equipment hogging in a commercial gym.

### The Station-Anchoring Principle

All supersets, trisets, and giant sets must be **completely station-anchored**.
The trainee completes the entire sequence within a single, minimal footprint —
one piece of equipment or one square area — without walking across the floor.

**Forbidden pairings (never do this):**
- Two different major machines in the same block
- A machine + a separate cable column
- A barbell rack + a distant bench movement

### Approved archetypes

**A. DB / Bench Anchor**
Entirely dumbbell-based movements at a single adjustable bench.
> Example: Seated DB Shoulder Press → Incline DB Fly → Incline DB Hex Press

**B. DB / Fixed-Barbell Combo**
A single fixed-weight barbell or EZ-bar paired with dumbbells or bodyweight
at a single bench station.
> Example: EZ-Bar Skull Crusher → DB Hammer Curl (seated at same bench)

**C. Single-Machine Anchor**
A machine movement paired **only** with a bodyweight exercise or a dumbbell
exercise where the DBs are brought directly to that machine before starting.
> Example: Leg Press → BW Calf Raises on the platform → DB Goblet Squat next to machine

**D. Single-Cable Column Anchor**
One cable stack with multiple attachments, or a cable movement paired with
a DB/bodyweight exercise executed directly in front of that same machine.
> Example: Tricep Rope Pushdown → Overhead Cable Extension (same pulley) → BW Push-Ups

### Intensity & time-efficiency drivers

- **Mechanical Drop Sets:** Transition immediately from a weaker to a stronger
  movement using the same weight and equipment (e.g., DB Fly → DB Hex Press,
  same dumbbells).
- **Rest-Pause / Myo-Reps:** Single-station or machine movements only —
  no weight changes or setup adjustments required.

### Single-bar barbell complex (grouped-block archetype for barbell phases)

A tri-set or superset may be run as a **single-bar complex**: one loaded
barbell / EZ-bar used for 2–3 movements back-to-back at one station, no
re-loading and no walking. This is the most station-anchored block possible and
keeps a barbell phase barbell-dominant (it extends Archetype B).

### Smith / Olympic-barbell independence (Modality Matrix Phase 2 rule)

> **Permanent rule for Barbell & Smith programs.** Smith-machine and Olympic
> (7 ft) barbell movements are **independent** — they may never share a tri-set
> or superset. Concretely:
> - **Smith lives only at Pos 8 (cluster) & Pos 9 (drop)** — single-station,
>   never inside a grouped block. Exactly **2 Smith lifts per day**.
> - **Olympic-barbell compounds are standalone** (Pos 1–2) — never supersetted.
> - **Grouped blocks (Pos 3–7) are single-bar EZ/short-barbell complexes.** A
>   Smith move may only ever pair with a **mobile EZ-bar / BW / DB** brought to
>   the Smith — never with an Olympic compound.
> - The day is **dominantly barbell** (Olympic at Pos 1–2 + barbell complexes at
>   Pos 3–7), with the Pos 10 bodyweight finisher per the standard.

### Cable / plate-loaded independence (Modality Matrix Phase 3 rule)

> **Permanent rule for Cable & Plate-Loaded programs.** The day is
> **cable-dominant** with exactly **3 plate-loaded machines**, and the 3 phases
> together (DB → Barbell/Smith → Cable/Plate-loaded) cover every equipment type.
> - **Plate-loaded lives only at Pos 1 (low-rep anchor), Pos 8 (cluster) &
>   Pos 9 (drop)** — standalone single-station, never inside a tri-set/superset.
>   The Pos 1 plate-loaded compound carries the heavy 5×5 the cables can't.
> - **Grouped blocks (Pos 3–7) are pure single cable-column complexes** — one
>   stack, swap attachments for 2–3 moves at that column (Archetype D), no DB/BW.
> - **Cable** fills Pos 2–7; the **Pos 10 bodyweight finisher** per the standard.

### Applied workout structure (10 exercises/session)

| Position | Exercise type | Station rule |
|----------|--------------|--------------|
| 1–2 | Compound (standalone) | No superset — station-anchoring N/A |
| 3–5 | TRI-SET | Must satisfy one archetype (A/B/C/D) |
| 6–7 | SUPERSET | Must satisfy one archetype (A/B/C/D) |
| 8 | CLUSTER SET | Single station only |
| 9 | DROP SET | Single station only |
| 10 | FINISHER | Bodyweight only — no station constraint |

### Day-type archetype assignments (reference)

| Day | Tri-Set Archetype | Superset Archetype |
|-----|------------------|--------------------|
| Chest & Biceps | D (Single Cable Column) | B (EZ-Bar + DB at bench) |
| Shoulders & Triceps | D (Single Cable Column) | D (Single Cable Column) |
| Back & Traps | A (DB / Bench Anchor) | C (Machine + DB pre-staged) |
| Legs | C (Leg Press or Machine Anchor) | C (Machine + DB or BW) |

---

## Per-Day Intensifier Coverage (multi-week / modality programs)

> **Permanent rule.** In any program where the exercises stay fixed across a
> multi-week block (e.g. **The Modality Matrix**), every training day must
> independently carry the **7 intensifiers in every week** (low-rep, high-rep,
> TUT, tri-set, superset, cluster, drop). A weekly theme must never strip an
> intensifier out of the day — the week's dominant style is applied **visibly to
> exactly 4 feature lifts**, not the whole workout.

**Each training day = 10 exercises** on a fixed position → intensifier blueprint
(the 10-exercise table above). The intensifier TYPE per position never changes
week to week. Within those 10 exercises:

- **Required every day, every week:** low-rep, high-rep, TUT, tri-set, superset,
  cluster, drop set — plus a **2 / 4 / 4 working-set mix** (2 five-set, 4 four-set,
  4 three-set). **Tri-sets are always 3 sets.**
- **6 ANCHORs** keep a FIXED rep scheme across all weeks (only load/cues progress).
  Anchors guarantee the spread is always present:
  - **Pos 1** = low-rep anchor (heavy ~5×5, every week) · **Pos 10** = high-rep
    finisher anchor (bodyweight, high-rep/AMRAP every week)
  - **Pos 4** (a tri-set member) = TUT anchor — fixed **3 sec negatives / 2 sec
    pauses** every week (TUT gets an explicit structural home, not just notes)
  - **Pos 3** tri-set · **Pos 7** superset · **Pos 9** drop
- **4 FEATURE lifts (Pos 2, Pos 5, Pos 6, Pos 8)** visibly take on the week's
  theme in the **set field itself** (real pyramid strings, explicit `@ tempo`
  notation, paired supersets) while keeping their set count and base role.
- **Week themes (5-week block):** **W1 Low-Rep · W2 Pyramid · W3 Tempo (explicit
  e.g. `@ 4-0-1`) · W4 High-Rep · W5 Superset.** Pyramid and tempo must appear as
  actual schemes, not just coaching notes. The low-rep week uses a **mix**
  (5×5 · 5×8 · 8/6/4/4 · 4×6) across the lifts of differing set counts.
- **`renderWeekTabs` must derive from `WEEK_THEMES`** (no hardcoded 4-week list).
- **W5 superset-week contingency (render-time).** The Superset week is
  superset-dominant, so a tri-set defeats the theme. `renderExercise` collapses
  the Pos 3–5 tri-set **in W5 only** — **Ex 3 runs standalone, Ex 4–5 pair as a
  superset** — keyed off `currentWeek === WEEK_THEMES.length-1 && tag === "TRI-SET"`.
  The blueprint **data is unchanged** (Pos 3–5 stay tagged `TRI-SET`); the swap
  is display-only and must be carried in every cloned program page.

> **8-exercise training days are forbidden** under this rule — expand to the full
> 10-position blueprint so the complete intensifier spread fits.

### Shipping checklist — get a multi-week program right the first time

These are hard-won gotchas; check them **before opening the PR**:

1. **One `w[]` entry per week theme.** Every exercise's `w` array length MUST equal
   `WEEK_THEMES.length` — `currentWeek` indexes straight into it, so a short array
   renders `undefined`. Add a week theme → add a `w[]` entry to *every* exercise.
2. **Week/phase count must agree in every surface.** When the count changes, update
   ALL of: the render schedule label (`"N-Week Block"`), the `cat-*.html` meta
   badges **and** phase week-ranges, the `dashboard.html` `.cat-count`, and the
   `mc-pm-data.js` `meta`. (The Modality Matrix lives in 4+ spots — 12→15 touched
   them all.)
3. **Themes drive the tabs.** `renderWeekTabs` derives from `WEEK_THEMES`; never
   hardcode the week list or duplicate the short theme names so they can drift.
4. **Pre-merge parse-check (required gate).** `new Function()`-syntax-check the
   inline `<script>`, then parse the `DAYS` array and assert for **every training
   day × every week**: all 7 intensifiers present, the 2/4/4 working-set mix holds,
   tri-sets = 3 sets, and the week's theme is **visible in the set field** (a real
   pyramid string in the pyramid week, `@ x-x-x` tempo in the tempo week, a paired
   superset in the superset week). Notes alone do not satisfy this.
