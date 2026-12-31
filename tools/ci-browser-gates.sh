#!/usr/bin/env bash
# The browser gates, grouped into shards that verify.yml runs as parallel jobs.
#
#   bash tools/ci-browser-gates.sh <shard> <url>      run one shard
#   bash tools/ci-browser-gates.sh all <url>          run every shard, in order
#   bash tools/ci-browser-gates.sh --list             print the shard names
#
# Until 2026-12 every gate below ran one after another in a single step, and
# that one step was the whole length of a PR run: 29.5 minutes, while every
# other job had finished by minute 15. Splitting it changes WHEN a gate runs,
# never WHETHER: each gate is still run, with the same arguments, against the
# same static server. tools/check-ci-shards.js fails the static job if a shard
# here is missing from verify.yml's matrix, or the matrix names one this file
# does not define, so a gate cannot drop out of CI by being moved.
#
# The min-* shards run the subset verify.yml's `minified` job
# drives against the terser-built tree; see that job's comment.
#
# A shard keeps going after a failing gate, so one run reports every failure,
# and prints `FAILED: <gate>` for each (the Actions log API truncates, so the
# name has to be greppable). Before the split, the contrast, perf and visual
# ratchets ran only when every earlier gate had passed; on their own shard
# they always run, which reports more, never less.
#
# Shard sizes, measured on run 46970074477 (minutes, gates only; each job adds
# ~1 minute of setup): journeys ~5.6, layout ~7.4, durability ~6.9, flagship
# ~5, contrast ~4.3, min-journeys ~6.4, min-durability ~7.7. The slowest set
# the whole run at ~8.3, so test-mc-session-durability.js (~5 min, run on both
# trees) now runs in two halves (--part=a / --part=b) on separate shards, and
# check-set-rows.js measures its pages four at a time, as check-journey.js
# (~3 min serially, ~48 s pooled locally) now drives its journeys, inset,
# chrome and subsystem passes. Rebalance by moving a
# gate between shards, or the split point inside session-durability;
# check-ci-shards.js fails if either half stops running on either tree.

set -u
URL="${2:-http://localhost:8080}"
EXIT=0

# Run one gate; record a failure and keep going.
gate() {
  local label="$1"; shift
  if ! NODE_PATH="${NODE_PATH:-/tmp/pw-ci/node_modules}" node "$@"; then
    echo "FAILED: $label"
    EXIT=1
  fi
}

SHARDS="journeys layout durability-a durability-b flagship contrast originals-a originals-b styles-a styles-b styles-c mixed"
MIN_SHARDS="min-journeys min-durability-a min-durability-b"

shard_journeys() {
  gate smoke-test-pages tools/smoke-test-pages.js "$URL"
  # Complete-workout journey gate. Every other check here inspects the
  # app AT REST -- none of them ever logs a set. Three defects shipped
  # through all of them and were caught only by driving a full session
  # (roadmap M5), including one that is not a bug in any single file:
  # two independently-correct changes that collide only on one engine
  # family. Drives one page per card engine, and asserts the session can
  # be completed, no control is unreachable, nothing overflows, and the
  # controls the session shell owns clear the 44pt touch floor.
  # Budgets in tools/journey-budgets.json; re-baseline deliberately with
  # `node tools/check-journey.js <url> --update`.
  gate check-journey tools/check-journey.js "$URL"
  # One tap, one intent; dialogs above every fixed bar (QA collision
  # audit, qa-collision-audit.md). check-journey drives a session but
  # never taps a control and then looks at the CARD, or opens a dialog
  # while the nav / superset hop bar is up. 12 of its 16 checks failed
  # on the tree before that audit.
  gate check-tap-intent tools/check-tap-intent.js "$URL"
  # Overlay stacking (collision review, 2026-10-27). Every gate above
  # measures one surface at a time; these three defects existed only
  # with two on screen together, found on the owner's phone: a tap on
  # a collapsed superset row started a round rest with no set logged,
  # the hop buffer (a bare z-index 1000) covered the Finish sheet's
  # buttons, and the bottom nav covered Session Complete's Done.
  # Hit-tests each control at its centre; 10 of 18 checks fail on the
  # pre-fix tree.
  gate test-mc-overlay-stack tools/test-mc-overlay-stack.js "$URL"
  # App audit B-04: a card with both a PM name override and today's swap
  # shows the swap its sets are saved under, whichever module paints first.
  gate test-mc-swap-vs-override tools/test-mc-swap-vs-override.js "$URL"
  # SP4: Home, History, Stats and Settings with the made-up athlete loaded.
  gate check-fixture tools/check-fixture.js "$URL"
  # A made-up athlete's week against a stand-in cloud, one and two phones: the
  # screen, the phone, the cloud rows and the synced copy must agree.
  gate test-mc-rehearsal tools/test-mc-rehearsal.js "$URL"
  # The same screens with training data on them, dark and light, at AA.
  gate check-readable tools/check-readable.js "$URL"
  # A whole workout at every level: logged, finished, on a second phone, and with
  # the level changed half way (levels-roadmap.md).
  gate test-mc-level-workout tools/test-mc-level-workout.js "$URL"
  # A workout says the same true thing on every screen (flagship-titles-roadmap.md).
  gate test-mc-titles tools/test-mc-titles.js "$URL"
  gate test-mc-btl tools/test-mc-btl.js "$URL"
}

shard_layout() {
  # UX review #3: every page in dark 390, dark 430 and Sand 390 —
  # controls under 48px and icon-only controls under 3:1, ratcheted
  # per page in tools/touch-budgets.json. The journey gate measures 9
  # session pages; this one measures the other 135 too.
  gate check-touch-targets tools/check-touch-targets.js "$URL"
  # Beyond the fixes D0.3: the same probes, scoped to a sheet while it
  # is OPEN (account, search, confirm, Finish, input, cues), dark and
  # Sand 390. Ratcheted in tools/sheet-budgets.json; a sheet that does
  # not open fails rather than measuring nothing.
  gate check-sheets-open tools/check-sheets-open.js "$URL"
  # Beyond the fixes D2: every page scrolled to the bottom, at rest and
  # with a set ticked; no control may sit under a bottom bar, and a new
  # canary bar must be cleared by mc-dock.js (dock-roadmap.md).
  gate check-dock tools/check-dock.js "$URL"
  # Beyond the fixes D3.1: Home's day card at 375x667 and 390x844, dark
  # and Sand: Start on screen above the nav with no scroll, the actions
  # gold, the block track present (home-finish-roadmap.md).
  gate check-home-hero tools/check-home-hero.js "$URL"
  # Superset violet, tri-set amber, cluster cyan, drop set rose: every
  # flagship workout page, dark and light.
  gate check-set-colors tools/check-set-colors.js "$URL"
  # App audit B-02: every page that logs sets, at 320px, at rest and
  # with ?day=1 — boxes at least 44px wide, every logger control on
  # screen. pmc-s7-giant.html shipped with 10px boxes and an
  # off-screen check because no gate opened every logger page.
  gate check-set-rows tools/check-set-rows.js "$URL"
  # Runtime performance budget (audit K-3.1/A-15) — the S1 −99.5%
  # runtime win (2983.8 → 15 mutation records/s on mm-p1.html) can
  # never silently regress again the way S5c-0 nearly did (15 → 53.9
  # records/s, caught only by a manual re-measurement). Three probe
  # pages, one per rendering engine shape; budgets in
  # tools/perf-budgets.json, re-baseline with
  # `node tools/measure-session.js <url> --page <p> --update-check
  # tools/perf-budgets.json` if a change is deliberate.
  for PAGE in mm-p1.html bro-split.html psu-strength.html; do
    gate "measure-session $PAGE" tools/measure-session.js "$URL" \
      --page "$PAGE" --seconds 6 --check tools/perf-budgets.json
  done
  # Kitchen-sink visual ratchet (audit DG-9) — the contrast ratchet's
  # sibling, for structure/layout rather than per-element color.
  # Baselines in tools/visual-baselines/; re-baseline with
  # `node tools/check-visual-ratchet.js <url> --update` if a change
  # is deliberate.
  gate check-visual-ratchet tools/check-visual-ratchet.js "$URL"
}

shard_durability-a() {
  # Session durability (flagship readiness R1). Every gate above logs a
  # set and reloads at most; none logs a set and then does something
  # ELSE, and every R1 defect lived there: a week-tab round trip
  # deleted the live session on all seven tabbed engines, a running
  # rest was never stored, a draft typed with the field focused was
  # lost, an unticked set was banked anyway, a custom workout's Finish
  # banked zero sets, and restoring an older backup erased newer
  # workouts. 18 of 22 checks fail on the pre-R1 tree; its refresh
  # control passes on both, so a broken harness cannot read as a pass.
  # R2 adds the wake lock, the rest-end bar and a day-list entry on
  # three engine families (9 of 11 new checks fail on the pre-R2 tree):
  # a running rest never took the lock on a set-row page, because it was
  # inferred from a hidden float's class, and nothing was wired at all
  # when the session was entered from the day list.
  #
  # It runs in two halves, one per durability shard: this one is part a
  # (CONTROL through RELOAD-DAY), shard_durability-b runs part b. CONTROL
  # runs in both.
  gate "test-mc-session-durability --part=a" tools/test-mc-session-durability.js "$URL" --part=a
  # Concurrent-write durability on mc_setlog_v1 (engine-repair roadmap
  # Phase 0.1 / audit L-01, FIX-01). The journey gate drives ONE tab;
  # this one drives two, because two tabs of the same program page used
  # to destroy half a session silently -- ten sets accepted, five
  # persisted, no error anywhere. Its LOCK pass is the deterministic
  # half: it holds the store's own Web Lock and asserts a write waits on
  # it, so the gate fails on an unfixed build every run rather than
  # whenever scheduling happens to expose the race.
  gate test-mc-setlog-concurrency tools/test-mc-setlog-concurrency.js "$URL"
}

shard_durability-b() {
  # The second half of test-mc-session-durability.js (DAY-LIST through TUT);
  # see shard_durability-a for what the gate is for.
  gate "test-mc-session-durability --part=b" tools/test-mc-session-durability.js "$URL" --part=b
  # Hostile-shape resilience (Phase 0.3 / audit L-03, FIX-04). Seeds a
  # corrupt store before the page loads. The shape that matters is not
  # malformed text -- every JSON.parse here is already wrapped, and that
  # case is kept only as a control. It is valid JSON of the wrong shape,
  # which went straight through the try/catch and left the dashboard,
  # the stats page and the history page half-rendered. Six failing page
  # loads on the pre-fix tree, zero after.
  gate test-mc-store-resilience tools/test-mc-store-resilience.js "$URL"
  # Crash durability and cloud recovery (Phase 0.2 / audit L-02,
  # FIX-02). Never asserts that a process kill loses nothing -- browser
  # storage is flushed to disk asynchronously and no web app defeats
  # that. It asserts the part that WAS a design choice: an empty device
  # must recover the session from the cloud rows that already exist,
  # ticks included. Its graceful-close control runs in the same pass,
  # so a broken harness cannot read as a pass.
  gate test-mc-crash-recovery tools/test-mc-crash-recovery.js "$URL"
  # Crash journal (flagship readiness R1 step 9, Phase T2.2). A SIGKILL
  # 300 ms after a tick loses it from localStorage; the IndexedDB
  # journal must put it back on the next load, and an untick likewise.
  gate test-mc-crash-journal tools/test-mc-crash-journal.js "$URL"
  # The journal across midnight (fleet audit B-ENG-008): a set ticked at
  # 23:58 and lost from localStorage is replayed when the app reopens after
  # midnight, under last night's session.
  gate test-mc-journal-midnight tools/test-mc-journal-midnight.js "$URL"
}

shard_flagship() {
  # The flagship-readiness acceptance scenarios (flagship-readiness-
  # roadmap.md), wired in now that every check in them passes: the
  # roadmap kept them out of CI on purpose (W-I1, "red from birth gets
  # turned off") until their fixes landed. fa-repro: 23 journeys across
  # R1-R5 (sessions, tabs, rest, drafts, untick, swaps, history names,
  # keys, import, Back, sheets). Its Node-only sibling fa-engines runs
  # in the static job.
  gate fa-repro GO_LIVE/flagship-audit/scenarios/fa-repro.js "$URL"
  # A set belongs to one workout, whatever tab, day or phone is on screen
  # (value-stream-roadmap.md row 35).
  gate test-mc-one-workout tools/test-mc-one-workout.js "$URL"
  # Offline with the REAL service worker (flagship readiness R3). sw.js
  # only acts on the production origin, so this serves a copy of the
  # checkout AS that origin (throwaway self-signed certificate, a local
  # HTTPS server, Chromium's host resolver) and drives the real SW:
  # History/Stats/Library offline, no error noise going offline, and a
  # simulated deploy that must neither evict the prefetched program nor
  # leave "Available offline" claiming pages the cache no longer holds.
  # It does not use the static server; it starts its own.
  gate fa-offline-sw GO_LIVE/flagship-audit/scenarios/fa-offline-sw.js
  # An app update during a conditioning workout (#554). Starts each of the 11
  # conditioning pages, deploys a new sw.js and checks the clock is still
  # running with the update banner up; an idle page must still update itself.
  # Starts its own server, because it has to change sw.js mid-run.
  gate test-mc-cond-update-hold tools/test-mc-cond-update-hold.js
  # Finishing any of the ten conditioning workouts saves it once, everywhere
  # (conditioning-revision-roadmap.md). Six of them used to save nothing.
  gate test-mc-conditioning tools/test-mc-conditioning.js "$URL"
  # Exercise identity (Phase 2.1 / audit EN-1, EN-8). A history key must
  # name the EXERCISE, never its POSITION. 170 of 456 cards measured
  # across the fleet carried a positional data-id, and on the page that
  # serves all 30 PMC workouts from one document 31 of 32 distinct keys
  # were shared by DIFFERENT exercises -- the worst carrying eight, so a
  # squat's logged weight sat in the same bucket as a lat pulldown's.
  # Needs a browser: the identity is derived from the rendered card.
  gate test-mc-exercise-identity tools/test-mc-exercise-identity.js "$URL"
  # A personal record belongs to the LIFT, not to the page it was logged
  # on. mc-finish.js derived "previous best" from this page's set-log key
  # alone, so one exercise carried a separate, invisible history per
  # program: seeding a 300 lb best under one page and logging 150 lb of
  # the same lift on another banked prs:1 -- and, in the other
  # direction, real PRs went unflagged when the prior best lived
  # elsewhere. Needs a browser because the defect was in which KEYS the
  # arithmetic was handed, so it has to drive the real completion point.
  gate test-mc-pr-scope tools/test-mc-pr-scope.js "$URL"
  gate test-mc-trained-days tools/test-mc-trained-days.js "$URL"
  gate test-mc-easy-week tools/test-mc-easy-week.js "$URL"
  # Novice / Advanced / Expert (levels-roadmap.md): asked once, never if already training.
  gate test-mc-level tools/test-mc-level.js "$URL"
  # Every Novice and Advanced screen at 320 and 390px, dark and light. The other
  # layout and contrast gates open pages with no level, which is Expert.
  gate check-level-screens tools/check-level-screens.js "$URL"
  gate test-mc-reorder-done tools/test-mc-reorder-done.js "$URL"
  # Restore fidelity (GO LIVE clean-room run, DEF-CR-01). A restored set
  # must show what the athlete PERFORMED, not what the program
  # prescribed. Two restore paths had drifted: mc-setlog.js's cloud
  # rehydrate repainted values, cleared the ghost and set aria;
  # mc-session.js's LOCAL reload -- the path every refresh and every SW
  # update reload takes -- set the tick class and nothing else. So a
  # completed 205 lb x 9 came back as 205 x 5, styled .mcl-ghost, and
  # because the ghost is a live input, unchecking and re-checking that
  # row committed the prescription for real. 44 assertions failed on the
  # pre-fix tree across all four engine families, 0 after. Needs a
  # browser: the defect lives between two modules and a rendered
  # input's ghost state, which is why every other gate here missed it.
  gate test-mc-restore-fidelity tools/test-mc-restore-fidelity.js "$URL"
}

shard_contrast() {
  # Light-mode contrast ratchet (audit G-04/G-3.1). Per-page budgets in
  # tools/contrast-budgets.json can only shrink; re-baseline with
  # `node tools/check-contrast.js <url> --update` if a change is
  # deliberate.
  gate check-contrast tools/check-contrast.js "$URL"
  # What the 11-program rehearsal found (value-stream-roadmap.md rows 36-42).
  gate test-mc-fleet tools/test-mc-fleet.js "$URL"
  gate test-mc-import-safety tools/test-mc-import-safety.js "$URL"
  # Dark-mode contrast ratchet (W-I3, VOC/VOA Kaizen audit) — the
  # light-mode pass's sibling, same PROBE/ratchet mechanics, dark's
  # own budgets in tools/contrast-budgets-dark.json.
  #
  # SEEDED 2026-09-21, so this step now FAILS the build like its
  # light-mode sibling rather than only reporting. It was held open
  # because an agent sandbox could not reach fonts.googleapis.com and
  # a fallback-font run measures different text metrics; tools/
  # font-cache.js retires that constraint by fetching the faces with
  # Node and routing them into the browser, so the baseline is a real
  # webfont measurement. 141 pages, 74 findings.
  gate "check-contrast --dark" tools/check-contrast.js "$URL" --dark
  # #497: the non-default looks (#470). Only mc_theme_mode was ever seeded, so
  # no gate rendered data-palette and Day High contrast shipped a 1.04:1 hero
  # (#487). Each look is held to its theme's existing budgets: a palette that
  # exists for stronger contrast may not measure worse than the default look.
  gate "check-contrast --look day:hc" tools/check-contrast.js "$URL" --look day:hc
  gate "check-contrast --look night:graphite" tools/check-contrast.js "$URL" --look night:graphite
  gate "check-contrast --look night:hc" tools/check-contrast.js "$URL" --look night:hc
}

# The minified tree: the journeys most likely to break if minification
# changed behaviour (verify.yml's `minified` job explains the choice).
# test-mc-exercise-identity.js runs in min-durability-a, not here: it is not a
# journey, but min-journeys was the slowest shard once session durability
# was split, and it fits there.
# Every flagship workout as an athlete's phone shows it when no training style is
# picked, against the record of the original (training-styles-roadmap.md).
shard_originals-a() { # half of the screens
  gate "original-lock --part=a" tools/original-lock.js "$URL" --part=a
}

shard_originals-b() { # the other half
  gate "original-lock --part=b" tools/original-lock.js "$URL" --part=b
}

# A workout trained in every training style. The rehearsal proves the test still
# catches planted faults; the other two say so and pass until styles are built.
# In thirds: every program adds a dozen workouts.
shard_styles-a() {
  gate "test-style-workouts --part=a" tools/test-style-workouts.js "$URL" --part=a
  gate "original-lock --part=broken" tools/original-lock.js "$URL" --part=broken
}
shard_styles-b() {
  gate "test-style-workouts --part=b" tools/test-style-workouts.js "$URL" --part=b
}
shard_styles-c() {
  gate "test-style-workouts --part=c" tools/test-style-workouts.js "$URL" --part=c
  gate "test-style-workouts --part=rehearse" tools/test-style-workouts.js "$URL" --part=rehearse
}

# Workouts done in a random order, on one phone and on two, checked against the
# test's own list of what was done (total audit G-H, G-I). Its planted faults
# run every time, so it cannot go quietly blind.
shard_mixed() {
  gate test-mc-mixed tools/test-mc-mixed.js "$URL" --seeds 1-8 --steps 12
  gate "test-mc-mixed --self-test" tools/test-mc-mixed.js "$URL" --steps 14 --self-test
}

shard_min-journeys() {
  for g in tools/smoke-test-pages.js tools/check-journey.js \
           tools/check-tap-intent.js tools/test-mc-overlay-stack.js; do
    gate "$g (minified)" "$g" "$URL"
  done
  # The update message and Settings' App version. Deploys twice from its own
  # server, minified, because the version has to survive the minifier.
  gate "tools/test-mc-release.js (minified)" tools/test-mc-release.js --minified
}
shard_min-durability-a() {
  gate "tools/test-mc-session-durability.js --part=a (minified)" tools/test-mc-session-durability.js "$URL" --part=a
  for g in tools/test-mc-crash-journal.js tools/test-mc-journal-midnight.js tools/test-mc-exercise-identity.js; do
    gate "$g (minified)" "$g" "$URL"
  done
}
shard_min-durability-b() {
  gate "tools/test-mc-session-durability.js --part=b (minified)" tools/test-mc-session-durability.js "$URL" --part=b
  gate "GO_LIVE/flagship-audit/scenarios/fa-repro.js (minified)" GO_LIVE/flagship-audit/scenarios/fa-repro.js "$URL"
}

case "${1:-}" in
  --list) echo "$SHARDS"; echo "$MIN_SHARDS"; exit 0 ;;
  all) for s in $SHARDS; do "shard_$s"; done ;;
  journeys|layout|durability-a|durability-b|flagship|contrast|originals-a|originals-b|styles-a|styles-b|styles-c|mixed|min-journeys|min-durability-a|min-durability-b) "shard_$1" ;;
  *) echo "usage: $0 <shard|all|--list> [url]   shards: $SHARDS $MIN_SHARDS" >&2; exit 2 ;;
esac
exit $EXIT
