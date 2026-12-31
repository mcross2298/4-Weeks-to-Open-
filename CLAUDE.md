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
- **Data:** `mc-pm-data.js` (12 programs — 7 flagship, 5 licensed-influencer)
  and `exercise-catalog.js` (582 deduplicated exercises, each tagged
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
  `.github/workflows/weekly-checkin.yml` on Sundays: scheduled for 13:23 UTC,
  but GitHub starts it when it can, 7–15 h late in fleet audit B-CI-004) that pushes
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
node tools/test-coach-answers.js       # next weight, max and calories against 127 answers worked out by hand (tools/coach-answers.txt); proves it catches planted faults
node tools/test-mc-strain.js           # session-kcal + 0-21 daily-strain math
node tools/test-mc-readiness.js        # per-muscle recovery-curve math
node tools/test-mc-quick-pump.js       # history-aware selection incl. mc-readiness.js integration
node tools/test-mc-quick-pump-catalog.js  # compound-anchor selection vs. the real catalog (audit F-05)
node tools/test-mc-bridge.js           # cross-app bridge read layer
node tools/test-mc-sync-merge.js       # mc-sync.js merge logic
node tools/test-mc-archive.js          # workouts past the newest 200 are archived, not dropped; CSV export; backup nudge (R7)
node tools/test-mc-import-merge.js     # an older backup merges into every store, never erases newer device data (fleet audit B-DB-004)
node tools/test-mc-split.js            # the split a finished workout trained: schedule title, open day card, display cleanup (history redesign H1)
node tools/test-mc-lift-history.js     # History card comparisons: same program day, ↑ → ↓, weight/rep/volume PRs (history redesign H4)
node tools/test-mc-error-beacon.js     # field errors sent once, signed-in only, spaced, trimmed (E / D-35)
node tools/test-mc-report.js           # Report a problem: queued first, only accepted rows leave, fingerprints match the beacon (FB1)
node tools/test-field-reports-sync.js  # report/crash -> redacted GitHub issue, de-duplicated; labels/PRs/close -> status (FB2, FB5)
NODE_PATH=... node tools/test-ops-signals.js   # phase18 SQL executed in PGlite: producer, RLS, grants, cascade (#421); needs @electric-sql/pglite
NODE_PATH=... node tools/test-sql-replay.js     # rebuild the DB from supabase/*.sql in PGlite: RLS on every table, admins not self-grantable (fleet audit B-DB-002); the live policy set (supabase/live-policies.json) and live-only objects (live-parity.sql) (B-DB-003); anon holds SELECT on the five catalog tables only, authenticated no TRUNCATE (grants-hardening.sql, A-DB-010)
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
# CI runs them through tools/ci-browser-gates.sh <shard> <url> (12 parallel shards + 3 for the minified tree; `all` runs every full-tree one)
node tools/test-mc-exercise-identity.js http://localhost:8080   # history keys name the exercise, not its position (Phase 2.1, EN-1/EN-8); whole-name keys, readable History, planned-load prefill (R4)
node tools/test-mc-pr-scope.js http://localhost:8080            # a PR belongs to the LIFT, not the page it was logged on (go-live assessment)
node tools/test-mc-trained-days.js http://localhost:8080       # a set logged on any kind of page marks the day; streak, Stats and calendar also count days with saved sets (value stream row 20)
node tools/test-mc-easy-week.js http://localhost:8080          # the optional easy week between two splits, and Split 4's Revised-only back workout (cross-program-roadmap.md)
node tools/test-mc-level.js http://localhost:8080             # Mike Cross, Strength & Supersets, Kitchen Sink and Modality Matrix, Novice / Advanced / Expert, and Project Muscle Confusion, High-Volume and Built to Last, Advanced / Expert: asked once, never if already training; sets per level; Home follows the level's week (levels-roadmap.md)
node tools/test-mc-level-workout.js http://localhost:8080     # a whole workout at every Novice / Advanced version: every set logged with a gap in the signal, Finish, History, a second phone, next week's weight, and the level changed half way (levels-roadmap.md)
node tools/test-mc-titles.js http://localhost:8080             # a workout says the same true thing everywhere: Resume's week, Split 7's rounds, moved days, Home's figures, workout detail (flagship-titles-roadmap.md)
node tools/test-mc-btl.js http://localhost:8080                # Built to Last: one lift through all eight weeks on the real pages (built-to-last-roadmap.md)
node tools/check-level-screens.js http://localhost:8080       # every Novice / Advanced screen at 320 and 390px, dark and light: set rows fit, WCAG AA, nothing smaller than at Expert (levels-roadmap.md)
node tools/test-mc-reorder-done.js http://localhost:8080       # reordering a half-finished week keeps every finished day's workout: arrows, drag, Reset (value stream row 21)
node tools/test-mc-rehearsal.js http://localhost:8080         # a made-up athlete's week against a stand-in cloud (tools/fake-cloud.js): undo, bad signal, killed app, two phones, discard, Start, reorder (value stream rows 22-32)
node tools/check-readable.js http://localhost:8080            # screens with training data on them, dark and light: WCAG AA, 13px on what data or a tap brings up (value stream row 33)
node tools/test-mc-one-workout.js http://localhost:8080       # a set belongs to one workout: landing pages, tabs, a second workout the same day, two phones, discard, resume (value stream row 35)
node tools/test-mc-fleet.js http://localhost:8080             # what the 11-program rehearsal found: every lift loggable, swaps in supersets, saved edits, rest and cardio days, Home's next workout (value stream rows 36-42)
node tools/test-mc-import-safety.js http://localhost:8080     # names in a shared program or workout show as text on every page, never as markup
node tools/test-mc-overlay-stack.js http://localhost:8080      # two surfaces at once: hop buffer vs Finish sheet, nav vs Session Complete, row tap vs hop (collision review)
node tools/test-mc-setlog-concurrency.js http://localhost:8080  # two-tab set-log durability (FIX-01, L-01)
node tools/test-mc-mixed.js http://localhost:8080 --seeds 1-8 --steps 12   # random workouts on one phone and two, against the test's own list of what was done; --self-test plants faults; --known adds the faults waiting on the owner (total audit G-H, G-I)
node tools/test-mc-store-resilience.js http://localhost:8080    # corrupt-store shapes, 5 pages (FIX-04, L-03)
node tools/test-mc-crash-recovery.js http://localhost:8080      # process kill + cloud rehydrate (FIX-02, L-02)
node tools/test-mc-crash-journal.js http://localhost:8080       # SIGKILL 300 ms after a tick/untick: the IndexedDB journal puts it back (R1 step 9, T2.2)
node tools/test-mc-journal-midnight.js http://localhost:8080    # a tick lost at 23:58 comes back after midnight, under last night's session (fleet audit B-ENG-008); a workout that runs past midnight stays one workout on the day it began (#571)
node tools/test-mc-session-durability.js http://localhost:8080 [--part=a|b]  # week round trip, mid-rest refresh, focused draft, untick, Finish, import, wake lock, rest-end bar, add set/skip, reorder, sheets, Back (flagship readiness R1/R2/R5)
node tools/check-tap-intent.js http://localhost:8080          # an in-card control never also checks the card off; dialogs above nav/hop bar; Session Complete fits 320x568 (QA collision audit)
node tools/check-touch-targets.js http://localhost:8080      # every page x dark 390/430 + Sand 390: controls under 48px, icon-only controls under 3:1, text under 13px; ratchet in tools/touch-budgets.json (UX review #3)
node tools/check-sheets-open.js http://localhost:8080        # sheets measured OPEN (23 of them: account, search, Finish, the ⋯ menu, substitute, nutrition goals...), dark, light and High contrast: same probes plus AA contrast; ratchet in tools/sheet-budgets.json (Beyond the fixes D0.3)
node tools/check-dock.js http://localhost:8080               # every page scrolled to the bottom, at rest and with a set ticked: no control under a bottom bar; a canary bar must be cleared by mc-dock.js (Beyond the fixes D2, dock-roadmap.md)
node tools/check-home-hero.js http://localhost:8080         # Home at 375x667 + 390x844, dark and Sand: Start above the nav with no scroll, actions gold, block track present (Beyond the fixes D3.1, home-finish-roadmap.md)
node tools/check-set-colors.js http://localhost:8080        # superset violet, tri-set amber, cluster cyan, drop set rose on every flagship workout page, dark and light; the colours are defined once, in base.css (training-styles-roadmap.md)
node tools/check-set-rows.js http://localhost:8080            # every logger page at 320: weight/reps boxes >= 44px, every logger control on screen (app audit B-02)
node tools/test-mc-swap-vs-override.js http://localhost:8080   # PM name override + today's swap: the card shows the swap its sets are saved under, at load and when the override lands late (app audit B-04)
node GO_LIVE/flagship-audit/scenarios/fa-repro.js http://localhost:8080   # the 23 flagship-readiness journeys (R1-R5)
node tools/test-mc-cond-update-hold.js        # an app update never reloads a running conditioning workout, on all 11 pages; an idle page still updates, and the update banner asks before a reload that would cost the workout (#554); starts its own server
node tools/test-mc-release.js --minified     # the update message and Settings' App version are true: two deploys through the real service worker, minified (needs terser); starts its own server
node tools/test-mc-conditioning.js http://localhost:8080     # all ten conditioning workouts save once when finished; bests per workout and level; what is suggested after legs (conditioning-revision-roadmap.md)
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
node tools/gen-ff-schedule.js --check  # ff-data.js vs the owner's plan; ff schedule record current
node tools/test-mc-habits.js           # daily habits store, walk/Zone 2 math, dictByTs sync rule
node tools/test-ff-progress.js         # Foundational Fitness Progress tab: Set 1 by week, retest delta, weekly summary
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
node tools/test-mc-splits-data.js     # Mike Cross splits: the approved fixes hold in every week and both versions; updates in Revised only (mike-cross-revision-roadmap.md)
node tools/test-ss-splits-data.js     # Strength & Supersets: the approved fixes hold in both versions; updates in Revised only (strength-supersets-revision-roadmap.md)
node tools/test-ks-splits-data.js     # Kitchen Sink, six splits: the approved fixes hold in both versions; updates in Revised only (kitchen-sink-revision-roadmap.md)
node tools/test-level-rules.js         # the shared rules, all seven programs at every level: one station per group, no barbell or failure for a novice, the all-out limit, 90 minutes, the whole body each Novice week (levels-roadmap.md)
node tools/original-lock.js           # the seven flagship programs, every level and week, are as written; with a url, as a phone shows them too, on the live site included; --update only for a program change the owner approved (training-styles-roadmap.md)
node tools/content-lock.js            # licensed, bonus and conditioning workouts are as recorded in tools/content-lock.txt, which reads as a before and after; --update only for a change the owner approved; --self-test plants wrong numbers
node tools/card-agrees.js             # made-up cards that prove the card check; original-lock.js with a url runs it on every flagship lift: rows, count, timer, tempo and note all say what the plan says (total audit G-C)
node tools/check-escapes.js            # docs/claude/ESCAPES.md: every bug that got past the checks names the check that now catches it; a PR that changes the app adds a row, or says "Escapes: none, because ..." in its description
node tools/test-program-rules.js      # no ab work added to a flagship; Modality Matrix Smith and plate-loaded lifts at their own positions, cable groups on one column
node tools/test-style-workouts.js http://localhost:8080 --rehearse   # a workout trained in every training style; --rehearse proves it catches planted faults (training-styles-roadmap.md)
node tools/test-style-data.js          # every workout in every training style, both levels: same lifts, protected work untouched, 90 minutes at most (training-styles-roadmap.md)
node tools/test-day-muscles.js         # a day trains only the muscles in its name, at every level and on Original (owner, 2026-12-27, ironclad-roadmap.md)
node tools/test-badges.js              # Low Rep, Mid Set, High Set, Pyramid and the rep ranges match the lift's own sets, at every level, week and style, and on Original
node tools/test-lift-notes.js          # a note describes the lift it is on: no delt cue on a leg press, no AMRAP the sets do not have, at every level and on Original (flagship-titles-roadmap.md)
node tools/test-other-titles.js       # the 33 workout pages outside the flagships: every lift on a day that names its muscle, every muscle named is trained, no lift twice (flagship-titles-roadmap.md)
node tools/test-menu-tags.js          # the muscle labels on the flagship menus are trained every week they show (flagship-titles-roadmap.md)
node tools/test-hv-data.js            # High-Volume: the approved fixes hold in both versions; updates in Revised only; no workout over 90 minutes (high-volume-revision-roadmap.md)
node tools/test-btl-data.js           # Built to Last: sets, lifts and the week 1 / week 8 test at both levels; the weight suggested from the test (built-to-last-roadmap.md)
node tools/test-mm-data.js            # The Modality Matrix: the approved fixes hold in both versions; phase reps and rests in Revised only; the grid; no workout over 90 minutes (modality-matrix-revision-roadmap.md)
node tools/test-pmc-data.js           # Project Muscle Confusion: the approved fixes hold in both versions; anchors, safe rotation, superset swaps and the Chaos card in Revised only (project-muscle-confusion-revision-roadmap.md)
node tools/check-program-data.js       # note-field + day-type vocabulary, fleet-wide
node tools/check-one-timer.js          # no orphan/duplicate/missing rest-timer implementation
node tools/check-single-impl.js        # declared shared functions exist exactly once tree-wide
node tools/check-dangling-refs.js      # no element id or global is read but provided nowhere (post-audit CI addendum)
node tools/check-log-readers.js        # every parse of mc_workout_log_v1 — and every read of an entry's own .sets — guards its shape (L-03)
node tools/check-workout-log-writers.js # every write to mc_workout_log_v1 goes through mc-log-read.js (flagship readiness R1, D-38/D-24)
node tools/check-push-chain.js         # the notification opt-in chain is reachable end to end (Phase 1.1)
node tools/test-mc-push.js             # a subscription made under an old VAPID key is replaced on load (key rotation, 2026-10-26)
node tools/test-check-deploy-artifact.js # the Rolodex leak scan: only a 404 is absent, a 5xx/network error is retried then 'unverified' (live QA, 2026-11-19)
node tools/test-upsert-health.js       # Apple Health upload: only sent fields written, validated, New York day (fleet audit B-DB-001)
node tools/check-docs-currency.js      # the tour renders; every non-licensed program has its guide; module list pinned
node tools/check-store-coverage.js     # store-registry.json vs mc-sync.js STORES / mc-export.js KEYS
node tools/check-edge-config.js       # supabase/config.toml states verify_jwt for every function; food/parse-food anon-key guard (FLEET-SB-004)
node tools/check-ci-shards.js         # every browser-gate shard in tools/ci-browser-gates.sh is in a verify.yml matrix
node tools/check-settings-scope.js     # every Settings switch tagged This phone / Account, matching store-registry.json's sync flag
node tools/check-drawer.js             # side menu: ☰ on hub screens only, the owner's items in order, every link a real page
node tools/check-topbar-inset.js       # sticky .topbar pins at top:0, absorbs the inset as padding, opaque
node tools/check-design-tokens.js      # font-weight on-scale; radius/size/hex ratchets; no cool dark neutral; no glob-closed CSS comment
node tools/check-fixture.js [url]      # the made-up athlete: declared stores, MC_LOG reads it, key pages render it (SP4)
node tools/test-mc-push-route.js       # where a tapped push opens; every sender's type and mute (SP1, SP2)
node tools/test-mc-rest-push.js        # "10 secs left in your rest": armed on hide, cancelled on show, server contract (rest-push-roadmap.md)
python3 tools/build-market.py --check  # no licensed content leaks into the Rolodex build
```

`tools/dom-parity.js`, `tools/ks-parity.js`, `tools/extract-shared-modules.py`,
`tools/measure-first-visit.js` (first-visit cost on emulated Slow 3G, J),
`tools/render-icons.js` (the install PNGs from `icon.svg`, D5)
and `tools/add-pwa-meta.py` are manual / one-off tools — not wired into any
workflow below, so a green CI run does not exercise them.

**Workflows** (`.github/workflows/`):
- **`verify.yml`** — the canonical gate list. **Its browser gates run as
  parallel shards** (2026-12): `tools/ci-browser-gates.sh` holds every browser
  gate grouped into twelve shards (`journeys`, `layout`, `durability-a`,
  `durability-b`, `flagship`, `contrast`, `originals-a`, `originals-b`, `styles-a`, `styles-b`, `styles-c`, `mixed`) plus three for the minified tree,
  and `verify.yml` runs each as its own job. Serially they made every PR wait
  ~29.5 min. `test-mc-session-durability.js` (~5 min, run on both trees) runs
  in two halves, `--part=a` and `--part=b`, on separate shards; CONTROL runs
  in both. Rebalance by moving a gate between shards in that script, or the
  `section = 'b'` split point inside that test;
  `tools/check-ci-shards.js` fails if a shard drops out of the matrices, or
  if either half of a split gate stops running on either tree. The
  ruleset on `main` **requires the check names** `verify / Headless render
  smoke test` and `verify / Minified build (the code pages.yml deploys)`, so
  those stay as summary jobs over the shards; rename them only together with
  the ruleset. Playwright is **pinned in one place**,
  `.github/actions/setup-playwright` (`1.65.2`, with `pixelmatch`/`pngjs`),
  which every workflow uses and which caches Playwright's Ubuntu packages
  (the mirror once took 6.5 min of a 30 s install); upgrade it in its own PR,
  since a new Chromium can move the pixel and contrast ratchets.
  **Accepting a deliberate visual change:** a failing visual ratchet uploads a
  `visual-ratchet-<run>` artifact (`<page>.actual.png`, `<page>.diff.png`);
  look at it, then run the **"Re-baseline visual ratchet"** workflow
  (`rebaseline-visual.yml`) on the PR branch — `gh api -X POST
  repos/mcross2298/4-Weeks-to-Open-/actions/workflows/rebaseline-visual.yml/dispatches
  -f ref=<branch>`. It writes the baselines with CI's own browser, commits
  them and re-runs PR checks. **That run does not let the PR merge:** a bot
  made the commit, so the PR's own run waits as `action_required` and the
  ruleset counts none of the green ones ("3 of 3 required status checks are
  expected"). Re-baseline before the PR's last real commit, or the owner
  approves the waiting run in the Actions tab. **Never add a temporary re-baseline job to
  `pr.yml` again**; that was three CI rounds per change. The gate list (everything above, plus a
  headless-Chromium render smoke test, a contrast ratchet
  (`tools/check-contrast.js`, WCAG AA since Beyond the fixes D0.1: 4.5:1, large text 3:1; light-mode budgets in `tools/contrast-budgets.json`;
  `--dark` runs the same probe against dark's own `tools/contrast-budgets-dark.json`,
  informational-only until that file is seeded from a real CI run — W-I3, see
  the file's own header for why an agent sandbox can't seed it; `--look
  day:hc|night:graphite|night:hc` seeds `mc_look_v1` and holds each
  non-default look to its theme's existing budgets, #497), a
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
  version, strips everything `content-manifest.json` lists as scratch
  (design comps `*.dc.html` included; `build-market.py --check` fails on a
  comp the manifest doesn't list) and, after minifying, `tools/`,
  `supabase/` and `tests/` (fleet audit B-CI-006, B-CI-002),
  **minifies the artifact's JavaScript** (`tools/minify-deploy.js`, terser
  pinned at 5.36.0 in a scratch prefix — Phase T2.3), and publishes to GitHub
  Pages. The publish step retries once after 20 s: 5 of 30 deploys failed
  with "No artifacts named github-pages" right after a good upload, and
  none was re-run, so the live site lagged one merge each time. The repository is never minified; `verify.yml`'s `minified` job builds
  the same minified tree from a copy and drives the smoke, journey, durability,
  crash-journal, identity and flagship-scenario gates against it, so the code
  that deploys is code those gates ran. Bump terser in both files together.
  The Rolodex build (`market-deploy.yml`) is not minified.
- **`market-deploy.yml`** — after a successful "Deploy to GitHub Pages" run
  on `main` (so the Rolodex never ships a commit verify failed, fleet audit
  B-CI-003), and nightly to pick up Mikes-Cookbook merges, only from a main
  whose Pages deploy passed (FLEET-F2-005): extracts the licensed-
  content-free tree (`tools/build-market.py`, driven by
  `content-manifest.json`) and force-pushes it to `MC-Training-Rolodex` as a
  single fresh commit.
- **`weekly-checkin.yml`** — Sunday cron (13:23 UTC, best-effort: GitHub
  ran it 7–15 h late, fleet audit B-CI-004) that calls the `weekly-checkin`
  Supabase Edge Function. Never give it a second cron entry: the function
  sends on every call. `live-qa.yml`'s `schedules` job opens a `live-qa`
  issue when a Sunday, or a day of field-report syncs, is skipped outright.
- **`deploy-retry.yml`** (fleet audit B-CI-005) — a red "Deploy to GitHub
  Pages" run on `main` used to stay red until the next merge, so the live site
  lagged. It re-runs the failed jobs once right after the failure, and every
  6 hours re-runs a red deploy of the CURRENT `main` head until that run has
  had 3 attempts. That covers both the one-off browser-gate failure and the
  by-design cross-repo drift failure, which passes once the Mikes-Cookbook PR
  lands. Anything still red after 3 attempts stays red, with a warning.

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
  Executive Summary's **Export PDF** button, in both this app and
  Mikes-Cookbook: the cookbook's copy is byte-identical and drift-gated, like
  `supabase-vendor.js` (fleet audit FLEET-F2-007), so edit it here and run
  `tools/sync-shared-modules.py`. No library, no build step, the two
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

## Active Development Plan — index (history in `docs/claude/history.md`)

**The governing plan is [`launch-roadmap.md`](launch-roadmap.md)** (approved
2026-07-12, phases L0–L6). Each companion plan below records its own
decisions-on-record; read the plan before changing what it governs, and
keep the multi-phase `AskUserQuestion` check-in between phases.

**The shipped-phase history moved verbatim to
[`docs/claude/history.md`](docs/claude/history.md)** (app audit B-08,
2026-12-01): 159 KB that loaded into every session. Nothing was deleted. Read
its entry for a subsystem before reworking it; the "why" behind most gates is
there. The rules that entries said to know before touching something are
copied below word for word, not summarized.

| Plan | File |
|---|---|
| Cross-app plan | [`cookbook-bridge-roadmap.md`](cookbook-bridge-roadmap.md) |
| Program-view plan | [`program-day-view-roadmap.md`](program-day-view-roadmap.md) |
| Successor plan | [`program-flow-roadmap.md`](program-flow-roadmap.md) |
| Card-layer plan | [`card-integration-roadmap.md`](card-integration-roadmap.md) |
| Design-system plan | [`premium-design-roadmap.md`](premium-design-roadmap.md) |
| Audit | [`MASTER_ROADMAP_VOC_VOA_KAIZEN.md`](MASTER_ROADMAP_VOC_VOA_KAIZEN.md) |
| Flagship plan | [`flagship-immersive-roadmap.md`](flagship-immersive-roadmap.md) |
| Engine-repair plan | [`engine-repair-roadmap.md`](engine-repair-roadmap.md) |
| Flagship-readiness plan | [`flagship-readiness-roadmap.md`](flagship-readiness-roadmap.md) |
| Feedback plan | [`field-feedback-roadmap.md`](field-feedback-roadmap.md) |
| Ops plan | [`ops-signals-roadmap.md`](ops-signals-roadmap.md) |
| Settings plan | [`settings-pathways-roadmap.md`](settings-pathways-roadmap.md) |
| Home plan | [`command-center-roadmap.md`](command-center-roadmap.md) |
| Foundational Fitness plan | [`foundational-fitness-roadmap.md`](foundational-fitness-roadmap.md) |
| History plan | [`history-redesign-roadmap.md`](history-redesign-roadmap.md) |
| Programs tab plan | [`programs-tab-roadmap.md`](programs-tab-roadmap.md) |
| Seven-area plan | [`app-areas-roadmap.md`](app-areas-roadmap.md) |
| Stats tiles plan | [`stats-tiles-roadmap.md`](stats-tiles-roadmap.md) |
| Rest-timer push | [`rest-push-roadmap.md`](rest-push-roadmap.md) |
| Dock plan | [`dock-roadmap.md`](dock-roadmap.md) |
| Home/finish plan | [`home-finish-roadmap.md`](home-finish-roadmap.md) |
| Inputs plan | [`inputs-states-roadmap.md`](inputs-states-roadmap.md) |
| Motion/family plan | [`motion-family-roadmap.md`](motion-family-roadmap.md) |
| Mike Cross revision | [`mike-cross-revision-roadmap.md`](mike-cross-revision-roadmap.md) |
| Strength & Supersets revision | [`strength-supersets-revision-roadmap.md`](strength-supersets-revision-roadmap.md) |
| Kitchen Sink revision | [`kitchen-sink-revision-roadmap.md`](kitchen-sink-revision-roadmap.md) |
| High-Volume revision | [`high-volume-revision-roadmap.md`](high-volume-revision-roadmap.md) |
| Modality Matrix revision | [`modality-matrix-revision-roadmap.md`](modality-matrix-revision-roadmap.md) |
| Project Muscle Confusion revision | [`project-muscle-confusion-revision-roadmap.md`](project-muscle-confusion-revision-roadmap.md) |
| Conditioning revision | [`conditioning-revision-roadmap.md`](conditioning-revision-roadmap.md) |
| Cross-program check | [`cross-program-roadmap.md`](cross-program-roadmap.md) |
| Ironclad flagships | [`ironclad-roadmap.md`](ironclad-roadmap.md) |
| Flagship titles | [`flagship-titles-roadmap.md`](flagship-titles-roadmap.md) |
| Built to Last | [`built-to-last-roadmap.md`](built-to-last-roadmap.md) |
| Flagship strength | [`flagship-strength-roadmap.md`](flagship-strength-roadmap.md) |
| Training styles | [`training-styles-roadmap.md`](training-styles-roadmap.md) |
| Levels plan | [`levels-roadmap.md`](levels-roadmap.md) |
| Value stream review | [`value-stream-roadmap.md`](value-stream-roadmap.md) |

### Standing decisions (verbatim from the history)

**Owner items closed for good.**

**Owner items, closed (2026-10-25).** `WEEKLY_CHECKIN_SECRET` / `CRON_SECRET`
are set: the first `field-reports.yml` run reached the Edge Function (a
mismatch is a 401) and reported nothing new. `phase14`, `phase15` and
`phase16` are applied, read back from `pg_catalog`.
**Leaked-password protection is CLOSED as not applicable, permanently:** it
is a paid-plan Supabase feature and this project is on the free plan (owner,
2026-10-25). Do not list it as an open item, an owner action, a launch
condition or a risk in any repo document or report; the advisor's WARN for
it is expected and is not a finding. Historical records that mention it as
open are left as written.

**Home and the app's role.**

**Companion Home plan:** [`command-center-roadmap.md`](command-center-roadmap.md)
and [`autonomy-exec-roadmap.md`](autonomy-exec-roadmap.md) (opened
2026-11-23, Command Center PRs 1–4, executive Parts 1–3) record the owner's
two interviews, shaped like the household finance app's, from the athlete's
point of view only. Read their decisions-on-record before changing Home.
Four of them are easy to undo by accident. Home has **no verdict**: it shows
figures, and the Readiness Brief stays as built. The app is **logbook and
suggestions only**: it never changes a program, a load or a day. **No new
push types** are added, with one owner-approved exception: the `rest` push
("10 secs left in your rest", 2026-12-05, [`rest-push-roadmap.md`](rest-push-roadmap.md)). An automatic action pauses after **two Undos in 30
days**. The 12-month measure is friction in the gym: open to first set
under 30 s, and one tap per unchanged set. Each PR keeps its own check-in.
Scratch-listed.

**Touch floor.**

**The touch floor moves to 48px with 8px spacing**, the owner's UI standard.
That replaces the 44pt floor this file cites throughout. Until `R6` lands
the gates still enforce 44; `R6` raises `check-journey.js` and
`CHROME_SELECTORS` together, seeded as a ratchet.

**CSS comment trap.**

**A trap this repo should not meet a fourth time: a token glob written
directly against a slash inside a C-style comment forms a comment
terminator.** `P2` introduced one in its own header comment; the comment
closed twenty lines early, the remaining prose parsed as CSS, and it swallowed
the entire `.pl-hero` rule — every landing rendered a 16px title and a
transparent CTA, with **no error anywhere**. Sweeping for the shape found a
**pre-existing** instance in `mc-light.css` that had been eating
`html[data-theme="light"] .mcl-toggle{…}`, so the Log Sets toggle kept its
dark colour on the cream ground — the exact bug that rule exists to fix.
Writing the gate's own explanation reproduced it a **third** time, in
JavaScript. `check-design-tokens.js` now fails on it; it is a **source**
check, for the same reason `check-topbar-inset.js` is.

**Continuous QA.**

**Original programs and training styles (2026-12-29).** `original-lock` runs
before every deploy and, with a workout in every style, on the live site after
it (`live-qa.yml`, job `originals`). After merging anything that touches a
flagship page, an engine or a style, also run the `verify-original` skill:
it sends agents to use the live app. Its report goes to the owner.

**Continuous QA (2026-10-28).** Two layers keep running it against the
DEPLOYED app: `.github/workflows/live-qa.yml` (after every successful deploy
of `main`, a nightly 03:17 ET backstop that GitHub may start hours late, and
on demand)
runs the browser gates against the live site and opens or updates one
`live-qa` issue on a failure; the **"CI Live QA"** scheduled task
(Wednesdays 20:30 ET, fresh session, draft PRs only, never merges) reads open
`live-qa` issues first, then explores. A gate added to that workflow must
build URLs as `base + '/' + page`, because the live site lives under
`/4-Weeks-to-Open-/`. This environment denies `mcross2298.github.io`, so the
agent falls back to local `main` until the owner allows that host.

### Rules to know before touching a subsystem (verbatim from the history)

**A conditioning workout saves through one event (conditioning-revision-roadmap.md)**

- A workout page announces `mc:cond-session-done`; `mc-cond.js` is the only
  writer. Never append a conditioning entry from a page.
- `conditioning-data.js` says what each workout is (`kind`), whether it is
  lunge-heavy (`legs`) and what a best means (`best`). Only a routine with no
  page of its own carries a `protocol`.

**An open workout's day is `MC_LOG.sessionDay()`, not the clock (#571)**

- A workout that runs past midnight keeps the day it started on until it is
  finished: before 6am, with sets no finished workout holds, the newest under
  3 hours old. Code about the open workout asks `sessionDay(pid)`; `dayKey()`
  is for the calendar. A workout finished after midnight is dated 23:59 of
  that day (`filedAt()`), with the real time in `endedAt`.
- Between midnight and 6am this path runs and otherwise it does not, so test
  it with a pinned clock (`tools/test-mc-journal-midnight.js`).

**Fonts in browser gates (`tools/font-cache.js`, premium-design P4)**

- **The light budgets, re-baselined** — 329 → **299** findings. 23 pages fell,
  17 rose. The falls include every one of the five improvements `P4` recorded
  as "unbanked until someone re-baselines from CI": `pmc-s7-giant` 24 → 1,
  `pmc-home` 14 → 0, `pmc-instructions` 6 → 0, `program-guide` 13 → 3,
  `psu-strength` 18 → 9.
- **`contrast-budgets-dark.json` seeded — `W-I3` is closed.** 141 pages, 74
  findings, and `verify.yml`'s `--dark` step now fails the build instead of
  only reporting. Note the number against the throwaway sandbox measurement
  `W-I3` recorded: **587**. That figure was never a defect count — the emoji
  and hidden-ancestor fixes in the gate removed most of it — and it should not
  be quoted again.
- **`chrome-budgets.json` — attempted, and REVERTED. This one does not
  work, and the failure is the useful part.** `check-journey.js`'s `W-I2`
  note says "a `--update` run from real CI fills both back in", so the font
  cache was wired into that gate too and the widths measured:
  `surprise me button` **139.2**, `program guide link` **252.1**, and
  `back link` 80.5 → **73.7** (80.5 being the system fallback's wider
  glyphs). Every local gate was green. **CI's `Headless render smoke test`
  job then failed**, and `check-journey` is the only gate in that step this
  change touched.

  The reason is a real boundary, not an accident: **a text-derived width is
  reproducible within one browser build, not across two.** CI installs its
  own Playwright Chromium; this sandbox runs `/opt/pw-browsers/chromium`
  (141.0.7390.37). Text shaping and hinting differ between builds by
  fractions of a pixel, and `CHROME_EPSILON` is **0.3**. Pinning 73.7 from
  here is the same error as baselining the pixel ratchet from here — which
  was correctly refused two paragraphs down, then committed anyway through a
  different door, because a *number* felt safer than a *screenshot*. It is
  not: both are per-build rasterisation.

  **That diagnosis was an inference, not a quotation, and it is worth saying
  how weak the evidence was**: the Actions log API truncates to the last
  ~9.6KB — HTTP noise from a later passing gate — the check run carried no
  annotations, and the blob log host is unreachable from here, so the failing
  line was never read. `check-journey` was simply the only gate in that step
  the change touched. Reverting it turned CI green on the next run, which
  confirms it after the fact. **If a failure in that job ever has to be
  diagnosed again, add a per-gate `FAILED: <gate>` echo first** — that step
  runs eight browser gates under `if ! …; then EXIT=1; fi`, so every later
  gate's output pushes the real error out of the readable window.

  So the journey gate takes **no font wiring** and those entries stay
  height-only. The W-I2 note stands as written, with one correction — the
  run that fills them in must be the run that ENFORCES them, on the same
  machine, which means CI itself and not any environment that merely has
  the fonts.

**Flagship-readiness audit: what no gate saw (context for R1–R7)**

- **A week, phase or cycle tab round trip deletes the live session on all 7
  tabbed engines.** The `DEF-CR-02` re-render restore exists, but
  `mc-session.js` wires it only inside `if (session)`. A page with no record
  at load never gets it, and `save()` then deletes the record at zero ticks.
- **The suggested load never reaches the one-tap prefill.** `S2`'s ghost puts
  text in every field's value, and `mc-suggest.js` skips any field that isn't
  empty. Two independently correct changes collide, the same shape the
  journey gate exists for.
- **Set logging:** an unticked set is still saved at Finish, and a running
  rest timer is never persisted. The custom workout's own Finish saves
  **zero** sets, because it reads the pre-`2.1` key.
- **History** shows storage keys. `slugOf()`'s 24-character truncation makes
  **12 keys shared by 34 catalog exercises**.
- **Data loss:** restoring an older backup overwrites newer workouts. A pull
  brings a deleted workout back, because `mergeWorkoutLog()` is a pure union.

**R1 shipped (2026-10-23), steps 1–8**

- `mc-session.js` no longer infers an untick from a row missing from the
  DOM. The stored list shrinks only on `mc:set-unchecked`, Finish
  (`mc:workout-finished`) or Discard.
- Deleted workouts are recorded in their own synced store,
  `mc_workout_log_deleted_v1`, not as tombstones inside the log, so none of
  the log's twenty readers had to change.
- The storage-full writer lives in `mc-log-read.js` now
  (`MC_LOG.writeStore`), and `MCSetlogUtil.writeStore` delegates to it.

**R4 shipped (2026-10-24), all five steps**

- **A ghost is not a value.** Since `S2` the suggested fill is written into
  the field's real `value`, so "is it empty?" is false on every row. Code that
  means "not yet confirmed" must test `dataset.ghost`, as `mc-suggest.js`'s
  prefill now does.
- **Keys are the whole name.** `slugOf()` no longer cuts at 24 characters.
  A long name's old bucket is carried forward only when nothing else could
  have written there; the catalog's shared prefixes are pinned as
  `SHARED_LEGACY` and re-derived by `tools/test-mc-setlog-plan.js`.
- **A finished set carries `name` and `key`.** The name comes from `n` on the
  `mc_setlog_v1` set entry, which survives `mergeSetlog()` because set entries
  are copied whole. Legacy key-named sets are resolved in `MC_LOG.readSets()`
  on read, never rewritten, so any reader that goes through it gets names.
- **Load `mc-log-read.js` before any inline script that calls it.**
  `workout-detail.html` rendered at parse time with the reader nine lines
  below, so its guarded path had never run.

**R3 shipped (2026-10-24), all five steps**

- **Read `CACHE_NAME`, never `caches.match()`, in the fetch path.**
  `caches.match()` searches every cache, including `mc-training-carry-v1`,
  which holds the previous deploy's pages and must only answer when the
  network fails.
- **The prefetch record is a hint, not proof.** It names its URLs and the
  app cache it filled; `MCOfflinePrefetch.verify()` asks the Cache API, and the
  dashboard's "Available offline ✓" is painted from that.
- **Per-set cloud writes go through an outbox** (`mc_workout_logs_outbox_v1`,
  `tools/test-mc-outbox.js`). It keeps one operation per set, the latest, so an
  offline untick replays as a delete.
- **`reg.update()` returns a promise.** A `try/catch` does not catch its
  rejection. A failed update check is also the app's signal for Wi-Fi that is
  connected but not getting out.
- **The offline harness needs Playwright's `proxy` option** with a bypass list,
  because an agent sandbox's Chromium ignores `--no-proxy-server`.

**R5 shipped (2026-10-24), all six steps**

- **Every overlay is adopted by `mc-sheet.js`** (loaded by `mc-nav.js`): dialog
  role, focus, Escape, scroll lock and a Back entry. A new overlay gets the
  contract by matching its `SHEET_SEL` or carrying `data-mc-sheet`, and must
  close on a click on its own backdrop. Never call `history.back()` to undo a
  closed sheet or day; its entry is marked spent and the next Back steps over it.
- **A swap is not a rename.** `data-mc-swap-name` wins in `origNameOf()`, and
  `MCSetlogUtil.rekeyCard()` rebuilds the logger under it. Swaps and
  reorders are today-only by default (`mc_swaps_today_v1`,
  `mc_ex_order_today_v1`); nothing writes `mc_replacements_global` any more.
- **Today's + Add set / Skip go through `planFor()`** (`mc_session_adjust_v1`),
  so rows, counters and Finish agree. Its read is cached; `planFor()` runs per
  card per pass and an uncached read doubled `storageReads` on the perf gate.
- **Use `MC_SHEET.confirm()` / `.alert()`** for athlete-facing questions, not
  the OS dialogs. A test that answered a native dialog has to click
  `[data-mcsh-ok]` now.

**C shipped (2026-10-24), all five steps**

- **A deload is `reduceFor()` in `mc-setlog.js`**, the one place a reduced
  day changes a row count. It keeps `floor(2n/3)` working sets, drops the
  drop rows and caps effort on the card. Lighter is still one set fewer, and
  the deload outranks it. The answer is cached per open program and week,
  because three engines change week in place.
- **`ss` is generated now.** Edit `cat-strength.html` (`PMC_SPLITS`, and
  `PMC_SPLIT_META.cycle`'s `rest`/`deloadWeeks`), then run
  `node tools/gen-schedules.js`. Never edit its block in `mc-pm-data.js`.
- **`gen-schedules --check` checks every deload as built:** lighter than
  every other week of its block and at least a third lighter than the
  lightest. Week-1 day figures are not the measure; the per-week
  prescription is.
- **Pos 4 carries `tut: { down: 3, pause: 2 }`** in `mm-data.js`, and
  `validate-programs.js` requires it. A tempo badge with a label longer than
  digits needs `data-tempo-label`, or `mc-group-split.js` cuts it.

**R6 shipped (2026-10-24), all six steps**

- **`check-journey.js`'s `SWEEP` hard-fails** any control under 48px, any
  pair under 8px apart and any text under 13px on the toolbar, the rest-end
  bar and every exercise unit on screen. Page chrome (week tabs, back link,
  nav) is still the CHROME ratchet's: it is on the visual ratchet's day-list
  baselines, which need a CI re-baseline.
- **Replace / Reorder live in the logger's "today" row** with + Set / Skip
  (the owner kept them on the card). `MC_CARD_ACTIONS` in
  `mc-card-actions.js` is the bridge; there is no second copy of either.
- **One rest readout:** `body.mcs-resting` is set only when there is no
  inline rest row, so the toolbar keeps elapsed while the row counts down.
- **The in-session PR** is local (`prCheck()` in `mc-setlog.js`): it needs
  an earlier session to beat (G-03) and today's other sets count against it.

**R7 shipped (2026-10-24), all three steps**

- **The newest 200 stay in `mc_workout_log_v1`; older ones go to
  `mc_workout_archive_v1`, compacted.** `mc-log-read.js`'s `capLog()` writes
  the archive FIRST, so a full device keeps the log long rather than losing
  the overflow. Read `MC_LOG.readAllWorkouts()` for anything that wants all
  of history (History, detail, Stats, calendar, trend chart, CSV); it dedupes
  a workout present in both. Everything else may keep reading the log.
- **`mergeWorkoutLog()` no longer cuts at 200.** A pull hands the merged log
  to `MC_LOG.rollover()`. The archive syncs untrimmed under its own
  `workoutArchive` strategy and honours the same deletion records.
- **The compact form is lossless** (`compactWorkout`/`expandWorkout`): unknown
  entry and set fields ride along. `tools/test-mc-archive.js` holds it to that.
- **Only the JSON backup counts as a backup** (`mc_backup_last_v1`, device-
  local). The CSV is for spreadsheets and cannot be restored.

**G shipped (2026-10-24)**

- **`check-design-tokens.js` pass 6 hard-fails any cool neutral, by value,
  in `.css`/`.html`/`.js`.** A blue-leaning colour with chroma of 44 or less
  fails unless it leans green, cyan or violet, or is a dark navy. To keep one,
  name it in `COOL_SEMANTIC` with the job it does; `#334155` is there as the
  governed rest-day slate.
- **The migration matched WCAG luminance**, so contrast did not move (dark
  56 → 56). Use the same rule for a new neutral: the `--ink-*` step it means,
  or its warm equal-luminance literal where `base.css` is not loaded.
- **`mc-nav.js` is the one nav:** the dashboard's line icons, History
  (`workout-logs.html`) as the fifth tab, 48px tabs and an `is-current` gold.
  Stats lives in Home's Training Tools and at the top of History.
- **The visual ratchet's pixelmatch threshold (0.1) ignores an
  equal-luminance hue shift.** It measured 0% here while 2–25% of pixels
  moved. It guards layout and big colour changes, not a palette's warmth.

**J shipped (2026-10-24)**

- **Edit the member, then run `node tools/build-bundles.js`.** Never edit a
  bundle. `--check` in CI fails on a stale bundle, a page still carrying a
  whole run as separate tags, or a page loading a bundle and a member.
- **A member must stay declaration-free at top level** (one IIFE, or one
  `window.X =` assignment). Each is wrapped in its own `try/catch` so one
  module's load error cannot stop the rest; a top-level `const` inside that
  block would vanish from the global scope, so the generator refuses it.
- **Gates read members, not bundles.** A new source-scanning gate should skip
  `tools/bundle-outputs.js`'s names, or it will count each module twice.
- **Measured on emulated Slow 3G:** first paint 12.0 → 7.4 s where the bundles
  apply; bytes barely move (no minification). `mm-p1/p2/p3` are not bundled.

**Residuals 1–5 shipped (2026-10-25)**

- **A new-best set stores the weight it beat** (`pr` on its `mc_setlog_v1`
  entry), and `paintLoggedRow()` repaints the PR line from it. Don't re-run
  `prCheck()` on a reload: by then the set itself counts as today's.
- **A swapped card shows the original's done sets as done and read-only**
  (`paintCarried()`, `.mcl-carried`), keyed by `preSwapIdOf()`. They stay in
  the original's bucket.
- **A set-log bucket is a LIST of sessions.** `mc-biomech.js` read
  `bucket.sets` and so found no history after EN-10. Use
  `MCBiomech.heaviestIn()`, or `MCSetlogUtil.histKey()` for a card's own key.
  Never match a key by substring.

**S1–S7: settings, double progression, diagnostics**

- **Workout prefs are `mc_prefs_v1`**, read through `MC_PREFS.get()` on
  workout pages and edited on **`workout-settings.html`** (the owner's
  reference screen: grouped cards, **staged Cancel / Save changes** — this
  reversed the earlier instant-apply decision the same day). The page's
  `GROUPS` defaults must match `MC_PREFS.get()`. New keys: `autoRest`
  (ticking a set starts the rest — the only auto-start site is
  `mc-setlog.js`), `autoMoveLog`, `autoMoveRest`, `showMax` (all-time max
  beside Last, from `readAllWorkouts()` by name). The page is in
  `EAGER_HTML`, because the rest row links to it mid-session. A rest that runs to zero dispatches
  `mc:rest-over` and washes the screen green (`#mcRestFlash`), whatever the
  sound pref says — the web cannot read the silent switch.
- **Double progression is the rep half of `mc-suggest.js`** (`repGoals()`):
  inside a range the goal is last + 1 up to the top; at the top the load steps
  and reps reset to the bottom. **The goal is in the hint only**; the reps box
  ghosts what was done (`repGhosts()`), because a ghost ticked unchanged is
  logged as-is (board decision R-1). Only **6 authored prescriptions**
  use a range; it mostly serves custom workouts, whose reps are free text.
- **`MC_ERRLOG.rec(kind, message)`** (head boot) is the one recorder for
  failures that do not throw: `storage` from `MC_LOG.writeStore`, `network`
  from `mc-sync.js` — the latter once per distinct failure per 30 minutes and
  never offline, so a retry loop cannot flush the 20-entry buffer. Entries
  now carry a stack (`x`). The account sheet's **Diagnostics** reads it.
- **Repair is an allowlist** (`REPAIR_LOCAL_KEYS` in `mc-account.js`), not
  "every unsynced key": that set holds the live session, drafts and the
  outbox. It is refused offline. `phase14-client-errors.sql` is applied
  (closed 2026-10-25, see Owner items above); `client_errors` is live.

**Phase T1: the small gaps**

- **`mc-bridge.js` guards an entry's `sets`** and is byte-identical again in
  both repos; `check-log-readers.js`'s `SETS_PENDING` is empty. Merge order:
  the cookbook PR's drift gate compares against this repo's `main`, so this
  repo merges first.
- **A set entry may carry `wk` (`"prog|week"`) and `dl`.** `wk` is the program
  week it was ticked on, from `MC_PROGRAM_DAY.current()`; `paintLoggedRow()`
  does not repaint a tick from another week, so a week-1 tick no longer shows
  on week 2's same lift. A set with no `wk` paints as before. Two weeks of the
  same lift ticked on one DAY still share one bucket, since the key is the lift.
  `dl` marks a set logged on a scheduled deload week: `mc-suggest.js`'s
  `completedSessions()` reads past such a session, and during the deload week
  itself the suggestion keeps the last load with no rep goals.
- **`paintCarried()` reads both directions.** A swapped card shows the
  original's done sets (R5); an UN-swapped card shows the sets a substitute did
  for it today, found by the substitute's own `sw` field, so an undo survives a
  reload with no new store. Sets with no row get a `+N more sets done as …` line.
- **Every tick and untick is also journaled to IndexedDB** (`mc-setlog-journal`,
  `durability: 'strict'`) and the next load replays what `mc_setlog_v1` is
  missing (`replayJournal()`), today's records only. A SIGKILL 0.1–1.5 s after a
  tick lost it from localStorage in headless Chromium; the journal brings it back
  (`tools/test-mc-crash-journal.js`). **Not verified on iOS**, which is the
  platform the roadmap asked to check first.
- **The outbox drops a write the server refuses** (SQLSTATE 22/23, or HTTP
  400/404/409/422) and records it in diagnostics; 401/403, 5xx and no response
  still wait. **Deletion records** are pruned after a year, and **the SW's
  carry-over cache** drops copies this deploy holds or fetched more than 60 days
  ago (by Date header) on every activate.

**QA collision audit shipped (2026-10-28)**

- **A card's tap-to-check handler must ignore `window.MC_CARD_TAP_IGNORE`**
  (`mc-setlog.js`), read at click time. Before this, about 30 handlers kept
  private ignore lists that were older than the logger, so on 51 of 79
  logging pages the rest chip, ⓘ or the Log Sets strip also marked the
  exercise done. A new handler of that kind starts with
  `if(e.target.closest(window.MC_CARD_TAP_IGNORE||'button,a,input,select,textarea'))return;`.
- **A card with the set logger is completed by its sets only** (owner
  decision). `mc-setlog.js` marks it `.mcl-host` and the ignore list names
  that class, so the old name-tap gesture does nothing there.
- **`--z-modal` is 175, above every fixed bar.** It was 110, under the
  bottom nav, and End workout is on screen while the nav is. A fixed
  element joins the `base.css` scale. The superset hop bar's literal 1000 is
  what covered the recap's buttons. The dialog overlay scrolls (T4's
  layout) and pads for both insets.

**QA cycle 2 (2026-10-31) — the three queued checks**

- **A second tap on a DIFFERENT control within 450ms / 24px is swallowed**
  (`mc-sheet.js`). Before this, a double-tap on Log workout closed Session
  Complete, on Skip ticked the next exercise's set, and on ⋯ opened Replace.
  Touch and pen only: a mouse click is never swallowed, so scripted
  `.click()` journeys are unaffected; a `touchscreen.tap()` probe that needs
  two fast taps on different controls must wait 450ms.
- **A light-theme dialog needs its own light rules.** The contrast ratchet
  measures pages at rest, so text inside an open sheet is unmeasured there;
  Session Complete kept dark-card ink on a cream card (title 1.12:1).
  `check-tap-intent.js`'s LIGHT pass measures it now. Body-map neutral
  shapes carry `.is-neutral` for the same reason.

**T3 shipped (2026-10-27) — the small known limitations**

- **`weekTag()` now covers every page with week tabs.** Without a day resolver
  it reads the page's top-level `activeWeek` (or `week`) by name and tags
  `page:<PID>|<week>`. Keep that name if you write a new multi-week page.
- **Home's greeting is not in the sticky bar any more** (`.dash-hello`). The
  avatar under it is the account-sheet button (`mc-account.js`), never
  decoration: do not hide it to make room.
- **A carried page with no Date header is stamped `x-mc-carried-at`** on its
  first prune and ages from there. Same-lift-two-weeks-one-day still shares a
  set number, deliberately; see the roadmap's T3 section.

**T4 shipped (2026-10-27) — overlay collisions, from the owner's phone**

- **A dialog covers every bar.** `--z-modal` is **175** (T4 set 145; the QA
  collision audit's merge raised it above the rest Video view, 150), above the nav (140).
  At 110 the nav covered Session Complete's Done whenever a session ended with
  no tick (the nav hides only once a set is ticked). A new fixed bar goes on
  `base.css`'s scale below it, never a bare literal: the hop buffer's `1000`
  covered the Finish sheet.
- **A row with a set logger is finished by its ticks only.** Since R3 a body
  tap is how a collapsed row opens; it used to mark the lift done and start a
  round rest with 0 sets logged.
- **`tools/test-mc-overlay-stack.js`** hit-tests the controls with two
  surfaces on screen at once. Use the same check (`elementFromPoint` at the
  control's centre) for any new overlay.

**T5 shipped (2026-10-31) — the three deferred items**

- **`F3-5`'s page conversions are #411's** (above); T5's own copy of them was
  dropped when the two met. T5 adds `clampOpenDay()` to the three tabbed
  STNDR pages (`weeks-to-open`, `push-pull-legs`, `bro-split`): a tab switch
  with a day open returns to the list when that day is rest or missing in
  the new week/phase, instead of rendering a blank screen.
- **A tick or untick is stamped after the event it follows**
  (`causalStamp()` in `mc-setlog.js`): an untick after the tick it removes,
  a re-tick after any untick record this device holds. A skewed clock on
  another device can no longer reorder them. The merge rule is unchanged.
- **A set-log session's keys are SLOTS.** A slot is the plain set number,
  or `"<n>@<week>"` when today's `n` already belongs to another program
  week (`slotFor()`; map a slot to its row with `baseSn()`). Code that
  wants set numbers must not assume every key is an integer: use
  `parseInt`/`parseFloat`, or skip `@` slots the way `mc-suggest.js` does.
  `mergeSetlog()` splits two devices' different weeks into slots the same way.

**O1 (ops signals)**

- **`supabase/phase18-ops-signals.sql` is applied** (confirmed by the fleet
  audit, 2026-12: `ops_events` holds rows and the `ops_workout_logged`
  trigger is installed). `tests/test_rls.py` skips an ops table only if it is
  missing. The file is
  tested without a credential by `tools/test-ops-signals.js`, which executes
  it in PGlite, a real Postgres.
- **The trigger on `workout_logs` must never fail a set.** Its failure becomes
  a warning. Keep the inner `exception` block if you edit it.
- **No client writes these tables,** and an event carries ids only, no load.

**O2 (ops signals)**

- **The logic is `public.ops_refresh_training()` in
  `supabase/phase19-ops-baselines.sql`**; the `ops-nightly` Edge Function
  only checks `x-cron-secret` and calls it, and `phase20-ops-nightly-cron.sql`
  schedules that. Change the rule in SQL, where `tools/test-ops-signals.js`
  executes it against seeded histories with a fixed "today".
- **A planned day is inferred from history** (a weekday trained on 3 of the
  last 8 weeks, `likelyTrainingDays()`'s rule), because program schedules are
  not in the database. `training.sessions_missed` fires on the second missed
  planned day, once per lapse, keyed on the day the lapse began.
- **Days are New York days.** Seed test times as New York wall-clock times,
  never a fixed `-05`: that is wrong before 1 November and moved an 11pm
  October set onto the next day in this phase's own first test run.

**O3 (ops signals)**

- **`public.ops_refresh_training_state()` in
  `supabase/phase22-ops-training-state.sql`** writes `training.phase:<uid>` and
  `training.week_load:<uid>` to `ops_state`; `ops-nightly` calls it after the
  O2 refresh. It reads synced stores (`mc_active_prog`,
  `mc_program_progress_v1`, `mc_plan_targets_v1`) from `user_sync`, so a
  change to those stores' shape needs this function and its test changed too.
- **The missed-session rule still infers planned days.** O3 did not switch it
  to the declared schedule; that is its own decision.

**Update notes: `mc-release.js` (owner, 2026-12-31)**

- **A change an athlete can see adds one line at the top of its `NOTES`, with
  the next `n`, in the same PR.** Home then says "Updated <date>" once and
  lists it. Plain words, no internals; the Rolodex ships the same file.
- **The version is stamped by `tools/build-sw.py --version`,** the same one
  `sw.js` caches under. It is a tagged string because the deploy's minifier
  renames variables.
- **"Latest" means one whole build:** the server's version matches and only
  that build's cache is on the phone. `sw.js` installs with `no-cache`; without
  it a phone could save the previous build's files, which GitHub Pages lets a
  browser reuse for 10 minutes.

**`SP1` shipped (2026-11-21) — a tapped push opens what it is about**

- **`mc-push-route.js` (`MC_PUSH_ROUTE`) is the one router.** `sw.js` loads it
  with `importScripts`; `tools/test-mc-push-route.js` runs the same file and
  drives `sw.js`'s real `notificationclick`. A new push type goes in its
  `ROUTES` and in `push-notify`'s `PUSH_TYPES`; the test fails if they differ.
- **A tap never navigates an open window.** It focuses a window already on
  the target page (a PR focuses any open window, since it fires mid-session),
  or opens a new one.
- **Untyped pushes open Home, as before**, so the client and Edge Functions
  can deploy in either order.

**`SP2` shipped (2026-11-21) — one Settings page, a switch per push**

- **`mc_notify_v1` is which push types are off** (`{ pr: false }`, unset is
  on), synced per key. `sendPush()` checks it, and so do `push-notify` and
  `weekly-checkin` on the server. A new push type needs a row in Settings'
  `NOTIFY` as well as `ROUTES` and `PUSH_TYPES`; the test holds all three.
- **Diagnostics lives under Settings → Help** and opens as the account
  sheet's panel (`MC_ACCOUNT.openDiagnostics()`). The account sheet no
  longer carries it.
- Settings does not load `mc-sync.js`, so a change syncs when Home next runs.

**`SP3` shipped (2026-11-21) — Appearance in Settings, applied everywhere**

- **The head boot applies `mc_personal_theme_v1`'s density, motion and text
  on every page** (`data-density`, `data-motion="off"`, `data-text="large"`),
  because `mc-theme.js` loads on only 14 pages. Accent stays with
  `mc-theme.js` on purpose. Code that checks reduced motion in JS must read
  `data-motion="off"` as well as the media query.
- **Larger text is the `--fs-*` scale, ~15% up.** It reaches only
  token-sized text. A px literal never grows. History and workout detail are
  fully tokenized; the bottom-nav label reads `--fs-nav`, which Larger text
  deliberately leaves at 11px so five labels still fit a phone-width bar.

**`SP4` shipped (2026-11-21) — a made-up athlete, and the roadmap is closed**

- **Use `tools/fixture-harness.js` for screenshots and browser gates that
  need a trained athlete** (`fixtureContext()` + `openRoute()`, or the CLI).
  It loads `tools/fixture-athlete.js` before any script and refuses a page
  whose saved log is not the fixture's. `tools/check-fixture.js` runs in CI;
  a store the fixture writes must be in `store-registry.json`.
- **History and workout detail match a program by its `href` too**, because
  Strength & Supersets is trained on its landing (`cat-strength`), which no id
  prefix matches. Before this, all of its workouts showed as standalone.

**12-Week Boxing Camp shipped (2026-11-20)**

- **The data is `boxing-camp-data.js` (`MC_BOXING_CAMP`).** A heavy-bag
  round lists only what it ADDS (or `same:N`); "carried over" is derived by
  `roundCombos()`. Never write a round's full list by hand.
  `tools/test-boxing-camp-data.js` holds the data to the brief.
- **The engine is `boxing-camp.js`**, the same Countdown / CountUp shape as
  `boxing-routine.html`. It has no `protocol`, so it has no guided-timer link.
  The page is dark-locked, and its CSS (`boxing-camp.css`) uses tokens only.
- The last phase opened is stored in `mc_boxing_camp_v1`, on this device
  only. `?phase=N` deep-links to a phase.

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
- **Task 3.1:** Done — `exercise-catalog.js` has `equipment` and `movement` fields on all 580 exercises; the actual picker (`mc-card-actions.js` → `openSubstitute()`, powered by `mc-biomech.js`'s `alternatives()`) shows the top 3 closest matches (same muscle + same movement first, then same muscle any movement) plus a "Browse all for [muscle]" link, with gym-profile filtering removed so results are catalog-driven only, matching the locked decision. `Smith` exists as a 7th equipment value alongside the original 6 — left as-is rather than force-folded into Barbell/Machine, since it's a real distinct equipment type on gym floors.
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

## A day trains only the muscles in its name

> **Permanent rule (owner, 2026-12-27).** "If it's chest and triceps its only work
> should be those muscle groups, not back." It holds in Original and Revised, at
> every level. Never fix a weekly balance by putting another day's muscle on a day.

- Rear delts and traps count for back **and** shoulder days.
- A close-grip press or diamond push-up counts for chest **and** triceps.
- A day named for no muscle (Full Body, the Modality Matrix's Squat and Bench days)
  is not held to it.
- `tools/test-day-muscles.js` enforces it. A new lift it does not know fails until
  its muscle is added there.

---

## Per-Day Intensifier Coverage (multi-week / modality programs)

> **Permanent rule.** In any program where the exercises stay fixed across a
> multi-week block (e.g. **The Modality Matrix**), every training day must
> independently carry the **7 intensifiers in every week** (low-rep, high-rep,
> TUT, tri-set, superset, cluster, drop). A weekly theme must never strip an
> intensifier out of the day — the week's dominant style is applied **visibly to
> exactly 4 feature lifts**, not the whole workout.

> **The Modality Matrix's phases have different jobs** (owner, 2026-12-26): Build,
> Load, Finish. `mm-revision.js` shifts the reps and rests of Phases 2 and 3; the
> positions, tags and set counts below hold in all three. In week 5 of Phase 2, Pos 2
> is a barbell lift that never pairs, so it carries no AMRAP.

> **Levels** (owner, 2026-12-27, `levels-roadmap.md`): this rule and the set counts
> below describe Expert. Advanced keeps all ten positions with one fewer set, and
> Novice does not follow the rule.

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
