# The rulebook

What counts as correct, in one place. The audit judges the app against this, not against
what the app does today. Written 2026-12-30 at commit `7f84920c`.

**How to read a row.** *Source* is where the rule is written. *Decided by* is Mike unless it
says otherwise. *Gate* is the check that says it holds the rule. **A gate named here is a claim
until Phase 3 plants a fault and watches it fail.** NONE means nothing checks it.

Rules about who can read which data are in the private report, not here.

Shorthand: MC Mike Cross, SS Strength & Supersets, KS Kitchen Sink, HV High-Volume, MM Modality
Matrix, PMC Project Muscle Confusion, BTL Built to Last. *Roadmap* means `<name>-roadmap.md`.

**What was read.** `CLAUDE.md`, and the recorded decisions in 25 of the 46 roadmaps. The other 21 were
searched for the words decision, owner, never, always and must, not read in full. A rule found there
later gets added here.

## Answered on 2026-12-30

Eight questions were asked for this rulebook. Mike's answers are rules now.

| Asked | Answer | Rule |
|---|---|---|
| What does Low Rep mean? | Every main set is 8 reps or fewer | R-030 |
| What do Mid Set and High Set mean? | Mid Set is up to 4 sets, High Set is 5 or more | R-031, R-032 |
| Do badges keep their colors in the Day look? | Yes, in shades dark enough to read | R-041 |
| Where do the size rules apply? | 48px buttons on every page. 13px for what you read to train or to understand your data. Small labels may be smaller | R-080, R-081 |
| What are the other programs judged against? | Their own plan. A day still trains the muscles it names | R-004 |
| May Home warn about a high set count? | No. The chip should not be there. (The question was wrong to say the chip shows today. It is in the page but never runs: F-008) | R-091 |
| Does the 90-minute limit cover Original? | No, Revised only | R-020 |
| Fix the shared-link problem now? | Yes, ahead of the audit | PR #615 |

## 1. Versions, and what may change

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-001 | Fixes are permanent and show in Original and Revised. Updates show in Revised only | mike-cross-revision, repeated in all six revisions | `test-mc-splits-data`, `test-ss-splits-data`, `test-ks-splits-data`, `test-hv-data`, `test-mm-data`, `test-pmc-data` |
| R-002 | Original is for the owner's own workouts only. Athletes never see that two versions exist | mike-cross-revision, strength-supersets-revision | NONE found |
| R-003 | The flagship programs stay exactly as written. A training style is an option, and nothing changes until an athlete picks one | training-styles | `original-lock` (sets, rest, notes; not badges: F-004, G1) |
| R-004 | Licensed, bonus and conditioning workouts are judged against their own plan. Training rules do not apply, except R-010 | Mike, 2026-12-30 | `test-other-titles` for R-010 only. Nothing holds their sets, reps or rest |
| R-005 | The owner's hand edits always win over a style | training-styles | `test-style-workouts` (unproven) |
| R-006 | The app records and suggests. It never changes a program, a load or a day | command-center, autonomy-exec | `test-mc-btl` for BTL weights. NONE for the rest |
| R-007 | A program change needs Mike's approval of the exact before and after | the audit's own rules, training-styles | `original-lock` for flagships. NONE for the others |

## 2. What a workout may contain

| Id | Rule | Scope and exceptions | Source | Gate |
|---|---|---|---|---|
| R-010 | A day trains only the muscles in its name, and trains every one it names | Every program and level, Original too. Rear delts and traps count for back and shoulder days. A close-grip press or diamond push-up counts for chest and triceps. A day named for no muscle is not held | ironclad, flagship-titles | `test-day-muscles`, `test-other-titles` |
| R-011 | Each lift appears once in a workout | Original keeps its repeats. KS may bring a lift back as its cluster or drop set | flagship-titles | `test-level-rules`, `test-other-titles` |
| R-012 | Every superset, tri-set and giant set stays at one station | Flagships. One kept exception: HV's Straight Arm Pulldown with a seated row | CLAUDE.md, levels | `test-level-rules` |
| R-013 | No added ab work in any flagship | BTL's Lower 2 & Core, approved by name | ironclad, built-to-last | NONE |
| R-014 | Finishers to failure stay. Volume is not cut to make room | MC, SS, PMC. Advanced follows R-053 | the revisions | the program data tests |
| R-015 | Reps are exact. 5x5 is 5x5, never a range | SS volume lifts use a range (15–20). KS machines, cables and dumbbells keep a "+" | mike-cross-, strength-supersets-, kitchen-sink-revision | the program data tests |
| R-016 | Walking lunges outside a leg day are finishers with no weight. In PMC they are optional, 100–200 | MC, PMC | mike-cross-, project-muscle-confusion-revision | `test-mc-splits-data`, `test-pmc-data` |
| R-017 | SS: one main lift per body part, first in the workout, with the same sets and reps each time. Two sets of anchors alternate by week | SS | ironclad | `test-ss-splits-data` |
| R-018 | PMC: one heavy anchor lift per workout, the same for all four weeks, five sets, getting heavier | PMC. Advanced has four sets | project-muscle-confusion-revision, levels | `test-pmc-data` |
| R-019 | A stretch finish, 10 seconds on the last set of one safe isolation lift per workout. Never on a barbell, never in SS week 6 | SS, KS, HV | ironclad | `test-ss-splits-data`, `test-ks-splits-data`, `test-hv-data` |
| R-020 | No workout is over 90 minutes, by the repo's estimate | Flagships, Revised, every level and style. **Not Original.** SS Expert Legs week 4 is over by about a minute and stays as written | high-volume-revision, training-styles, Mike 2026-12-30 | `test-level-rules`, `test-style-data` |
| R-021 | KS: all ten slots in every workout, with every intensifier | Not Novice | kitchen-sink-revision | `test-ks-splits-data` |
| R-022 | BTL: week 1 and week 8 use the same weight and the same stopping rule. The app never shows an estimated max for it | BTL | built-to-last | `test-btl-data`, `test-mc-btl` |

### The Modality Matrix

Expert and Advanced, as written only. A style or Novice does not follow R-023 to R-026.

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-023 | Ten lifts a day, and all seven intensifiers every day of every week: low rep, high rep, slow tempo, tri-set, superset, cluster, drop | CLAUDE.md | `validate-programs`, `test-mm-data` |
| R-024 | Two lifts of 5 sets, four of 4, four of 3. Tri-sets are 3 sets. Advanced has one fewer set on every lift, so tri-sets are 2 | CLAUDE.md, levels | `validate-programs`, `test-mm-data` |
| R-025 | Positions 1, 3, 4, 7, 9 and 10 keep their role every week. Position 4 is always 3 seconds down with a 2-second pause | CLAUDE.md | `validate-programs` |
| R-026 | Positions 2, 5, 6 and 8 show the week's theme in the sets themselves, not only in a note. In week 5 of Phase 2, position 2 never pairs and has no all-out set | CLAUDE.md | `validate-programs` |
| R-027 | Phase 2: Smith lifts only at positions 8 and 9, two a day, never grouped. Heavy barbell lifts are never supersetted | CLAUDE.md | NONE by name. Counted for this rulebook: holds on all 60 days (Original, Advanced, Expert) |
| R-028 | Phase 3: plate-loaded machines only at positions 1, 8 and 9, three a day. Positions 3 to 7 use one cable column | CLAUDE.md | NONE by name. Plate-loaded positions counted: hold on all 60 days. The one-column half is not counted yet |
| R-029 | Phases have different jobs: Build, Load, Finish. Week 15 is the only lighter week | modality-matrix-revision | `test-mm-data`, `gen-schedules --check` |

## 3. What a badge, color or note means

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-030 | **Low Rep:** every main set is 8 reps or fewer | Mike, 2026-12-30 | NONE |
| R-031 | **Mid Set:** up to 4 sets | Mike, 2026-12-30 | NONE |
| R-032 | **High Set:** 5 sets or more | Mike, 2026-12-30 | NONE |
| R-033 | **12–15 Reps** and **20–30 Reps:** the main sets are in that range | flagship-titles, training-styles | `test-level-rules`, SS and PMC, Advanced and Expert only |
| R-034 | **High Rep:** no number is written down. Today it sits on 10 to 20 reps, mostly 15 and 20 | none | NONE. Loose label until Mike says more |
| R-035 | **Pyramid:** the reps change from set to set | the word itself; `validate-programs` for MM | partly |
| R-036 | **Superset, Tri-Set, Cluster, Drop Set, AMRAP, Tempo, Rest:** the card really is that | flagship-titles: "a badge shows only when the main sets match it" | partly, PMC only |
| R-037 | No note or badge names reps or a speed the lift does not have, in any style | training-styles | `test-style-data` |
| R-038 | A note describes the lift it is on | flagship-titles | `test-lift-notes`: nine kinds of copied note, not every note |
| R-039 | Note and timer never give two different rests | kitchen-sink-, strength-supersets-revision | `test-ks-splits-data`, `test-ss-splits-data` |
| R-040 | Superset is violet, tri-set amber, cluster cyan, drop set rose, on every page. Violet only ever means superset | training-styles, the audit brief | `check-set-colors`: 15 addresses |
| R-041 | Every badge keeps its color in both looks, in a shade that can be read | Mike, 2026-12-30 | NONE |
| R-042 | A muscle has one home: shrugs are back; upright rows and face pulls, shoulders; close-grip benches and diamond push-ups, triceps. Words in brackets are a cue and never decide it | flagship-titles | `test-mc-muscle-classify` |

## 4. Rest

Revised, unless it says otherwise. Advanced rests as Expert does.

| Id | Program | Rule | Source | Gate |
|---|---|---|---|---|
| R-043 | MC | Heavy and low-rep 90 to 120 sec, higher volume 60 to 75. A 5x5 is 120. Supersets 10 between, then 90 to 120 | mike-cross-revision | `test-mc-splits-data` |
| R-044 | SS | Heavy 120, pyramids 90, volume 75, supersets 10 then 120 | strength-supersets-revision | `test-ss-splits-data` |
| R-045 | KS | Heavy main lifts 120, pyramids and drops 90, clusters 75, tri-sets 120, supersets 10 then 120, finishers 45 | kitchen-sink-revision | `test-ks-splits-data` |
| R-046 | HV | Barbell 90, supersets 75, everything else 60. A circuit rests only after the round | high-volume-revision | `test-hv-data` |
| R-047 | MM | Phase 2's first two barbell lifts 120. Phase 1 as written, Phase 3 shorter | modality-matrix-revision | `test-mm-data` |
| R-048 | PMC | Anchor 120, other lifts 75, supersets 10 then 90 | project-muscle-confusion-revision | `test-pmc-data` |
| R-049 | all | The rest on the card is the rest the timer runs | found while building each revision | data tests compare data only. NONE compares the chip with a running clock on every card |

## 5. Levels and styles

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-050 | Expert is the program as written | levels | the program data tests, `original-lock` |
| R-051 | Novice exists for MC, SS, KS and MM only. PMC, HV and BTL point a beginner to MC | levels | `test-mc-level` |
| R-052 | Novice: no barbell, no failure, no drop, exact reps, the whole body each week. KS adds one drop late, on a cable or machine. MM trains barbells in its second phase | levels | `test-level-rules` |
| R-053 | Advanced: one fewer set on every lift, at most two all-out sets a workout. MC keeps only the last failure set. SS halves long finishers | levels | `test-level-rules`, the program data tests |
| R-054 | A lower level is never longer than a higher one | `test-level-rules` | `test-level-rules` |
| R-055 | The level is asked once. Someone already training is not asked and stays on Expert | levels | `test-mc-level` |
| R-056 | The app never offers the next level up | levels | NONE found |
| R-057 | Styles are for Advanced and Expert: As written, Low reps, Pyramid, Tempo, High volume, High reps, Heavy & light. KS has no Pyramid | training-styles | `test-style-data` |
| R-058 | A style changes normal sets only. Drops, clusters, AMRAP, warm-ups, tests and anchors stay. So do the lifts, their order and their number of sets. Only High volume adds sets | training-styles | `test-style-data` |
| R-059 | High reps: big lifts 15, small lifts 20. **Every deadlift, Romanian included, stays as written with its rest** | training-styles, 2026-12-30 | `test-style-data` |
| R-060 | Low reps: small lifts never under 8. Heavy & light: big lifts 5, small lifts 12 to 15 | training-styles | `test-style-data` |
| R-061 | A style changed during a workout starts with the next one | training-styles | `test-style-workouts` |
| R-062 | Each style remembers its own weights. A lift that is the same in two styles has one history | training-styles | `test-style-workouts` |
| R-063 | If a style cannot load, the athlete gets the program as written | training-styles | `original-lock --part=broken` |

## 6. Logging, weights and history

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-064 | A logged set is never lost, doubled or filed under another day | the audit brief, flagship-readiness | `test-mc-session-durability`, `-crash-*`, `-rehearsal`, `-one-workout`, `-outbox`, `-sync-*` |
| R-065 | A workout that runs past midnight belongs to the day it began | CLAUDE.md, #571 | `test-mc-journal-midnight` |
| R-066 | A next weight is suggested only from the last time at the same sets and reps. Never done: show the last weight, suggest nothing | value-stream | `test-mc-suggest`, `test-style-workouts` |
| R-067 | One PR per lift per workout, and it needs an earlier workout to beat | value-stream, flagship-readiness | `test-mc-pr-scope`, `test-mc-lift-history` |
| R-068 | A set counts when it is ticked. A suggested number is not a logged one | flagship-readiness R1, R4 | `test-mc-session-durability` |
| R-069 | A swap or a new order is for today only unless you say so. It never renames the lift's history | flagship-readiness R5 | `test-mc-fleet`, `test-mc-swap-vs-override` |
| R-070 | A deload week does not lower the next suggestion | CLAUDE.md, phase T1 | NONE found. `test-mc-suggest` tests spotting a plateau, not this |
| R-071 | Rest days are information, with nothing to log. One passes per calendar day. A workout is never passed | value-stream | `test-mc-fleet`, `test-mc-program-progress` |
| R-072 | "This week" is Monday to Sunday everywhere | value-stream | `test-mc-block`, `test-mc-normal` |
| R-073 | Saved favorites, goals and settings survive the next open, signed in or not | common sense, not written by Mike | NONE (F-001) |
| R-074 | A finished conditioning workout saves once. HIIT finishes only a HIIT day. After legs, nothing with many lunges is suggested | conditioning-revision, value-stream | `test-mc-conditioning` |
| R-075 | An app update never interrupts a workout | CLAUDE.md, #554 | `test-mc-cond-update-hold`, `test-mc-sw-update` |

## 7. Screens

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-080 | Every button is at least 48px, with 8px between, on every page | CLAUDE.md; Mike, 2026-12-30 | `check-touch-targets` (a budget that allows today's misses), `check-journey` |
| R-081 | Text you read to train, or to understand your data, is at least 13px. Small labels may be smaller | Mike, 2026-12-30 | `check-readable`, `check-journey`. `check-touch-targets` counts all small text alike |
| R-082 | Text can be read in every look: 4.5 to 1, large text 3 to 1 | CLAUDE.md | `check-contrast` (budgets), `check-readable` |
| R-083 | One rest timer, `TMR` in `mc-timer.js` | CLAUDE.md | `check-one-timer` |
| R-084 | The rest timer: start, stop, 15 seconds either way, a warning at 10 seconds, then overtime | the app's own guide | NONE on the 10-second warning or the size of the 15-second steps (M6, M7) |
| R-085 | A dialog covers every bar and can always be closed | CLAUDE.md | `test-mc-overlay-stack`, `check-tap-intent`, `check-sheets-open` |
| R-086 | A five-day program shows seven cards. Days 6 and 7 are Active Rest and Rest | CLAUDE.md | NONE by name |
| R-087 | Guides and the tour describe the app as it is | CLAUDE.md | `check-docs-currency`: that files and fields exist, not that the words are true |
| R-088 | Owner tools never show to an athlete | the audit brief | NONE found |
| R-100 | A training day is its own screen. No list where one day runs into the next | program-flow | `check-journey` (unproven) |
| R-101 | Tapping an exercise opens it full screen. Nothing opens full screen by itself. The bottom bar hides while it is open | fullscreen-session | `check-journey` (unproven) |
| R-102 | In full screen every set of the lift shows, with one Log button for the next open set. Supersets and tri-sets stay grouped | fullscreen-session | `check-journey` (unproven) |
| R-103 | While a rest runs, the toolbar shows the rest in place of the elapsed time | mobile-shell | `test-mc-session-durability` (unproven) |
| R-104 | History is one view: the active program on top, Standalone below. A card has one line per exercise with its best set | history-redesign | `test-mc-titles` (unproven) |
| R-105 | Session Complete leads with the work done: sets logged against planned, time and pounds, one medal per PR | home-finish | `test-mc-overlay-stack` for its buttons only |
| R-106 | Foundational Fitness: 2 work sets in every block, warm-ups are words only, neck work is optional, holds are logged in seconds | foundational-fitness | `gen-ff-schedule --check`, `test-mc-fleet` |

## 8. Home and notifications

| Id | Rule | Source | Gate |
|---|---|---|---|
| R-090 | Today's session is on top, with Start visible without scrolling | command-center, home-finish | `check-home-hero` |
| R-091 | Home gives no verdict: no word or color that judges you. No warning for a high set count. The Readiness Brief stays | command-center; Mike, 2026-12-30 | NONE |
| R-092 | No goals on Home. Sync shows only when something is waiting | command-center | NONE found |
| R-093 | Without a schedule, Home offers the workout after the last one finished, or "Choose a workout" | value-stream | `test-mc-fleet` |
| R-094 | Allowed pushes: PRs, the Sunday check-in, and "10 secs left in your rest". No new types | command-center, rest-push | `test-mc-push-route` holds the list to itself, not to this rule |
| R-095 | The rest push is sent once, only when the app is hidden and more than 12 seconds are left | rest-push | `test-mc-rest-push` |
| R-096 | Each push type can be switched off, and stays off on every phone | CLAUDE.md, SP2 | `test-mc-push-route` |
| R-097 | An automatic action pauses after two Undos in 30 days | autonomy-exec | `test-mc-auto` |

## Rules that contradict each other

| Conflict | Settled how |
|---|---|
| CLAUDE.md says "44pt floor" in older sections and 48px elsewhere | 48px. The later decision, confirmed 2026-12-30. `check-set-rows` still allows a 44px weight box |
| "Creating a roadmap authorizes building" against this audit's rules | Suspended for this audit |
| value-stream (Dec 25): PMC is two weeks a split. project-muscle-confusion-revision (Dec 27): four | Four, the later one. The app's guide says four |
| "No added ab work" against BTL's Cable Crunch and Plank | An exception Mike approved by name |
| The seven intensifiers "every day, every week" against styles and Novice | As written only, Advanced and Expert |
| "Violet only ever means superset" against the Mid-Set and Rest badges, which are violet too. Also 12–15 Reps is tri-set amber, and Tempo is cluster cyan | **Open.** The colors are Mike's to choose. Asked in Phase 5 |
| Allowed pushes: Mike's decision names PRs and the Sunday check-in; the app also has a "Streaks" push with its own switch | **Open.** It may predate the decision. Asked in Phase 5 |

## Rules broken today

Counts come from `badge_rules.js` over all 6,777 flagship versions.

| Id | Rule | What | How many |
|---|---|---|---|
| F-003 | R-041 | In the Day look, 20 of 22 badge styles are near-black | every page with badges |
| F-005 | R-032 | Mike Cross at Advanced: High Set on a lift with 4 sets. The level takes a set off and the badge stays. Expert has none | 99 of the 204 High Set cards as written |
| F-006 | R-030 | Project Muscle Confusion: Low Rep on the week 1 anchor, 10, 8, 8, 6, 6 | 48 cards as written: 24 Expert, 24 Advanced |
| F-007 | R-031, R-032 | Mike Cross in a style: Mid Set on 5 sets, or High Set on 4 | 222 and 231 cards |
| F-008 | R-091 | Home still carries a red "🔥 Chest · 24 sets" warning. It has never been able to show: the page asks for the count before the cloud module loads. Unused code to remove, not something an athlete sees | Home |
| F-001 | R-073 | Favorite foods vanish at the next open when signed in | everyone signed in |

**Corrected: F-002.** Phase 1 reported SS Expert Legs week 4 as over the 90-minute rule. Mike had
already seen that number and kept the workout as written (training-styles, 2026-12-30). What is left
is smaller: the check still times those supersets at 90 seconds where the page shows 120, so it could
pass another workout that really runs over.

Original has its own misses, on the owner's screens only: 24 SS cards say 20–30 Reps on 8, 12, 15, 20,
three PMC cards say 12–15 on 12, 10, 8, 8, and one PMC card says Low Rep on it.

## Rules with no gate

Nothing checks these today: R-002, R-013, R-027, R-028, R-030, R-031, R-032, R-034, R-041, R-049,
R-056, R-070, R-073, R-084, R-086, R-088, R-091, R-092, and the sets, reps and rest of every program
under R-004.

Checked only in part: R-003, R-006, R-007, R-033, R-035, R-036, R-038, R-040, R-080, R-081, R-087, R-094.

"NONE found" means a search of `tools/` found no check for it. Phase 3 may still find one by accident,
when a planted fault turns something red.
