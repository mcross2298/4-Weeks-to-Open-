# Planted faults: what the checks catch, and what they miss

**118 faults** in 18 groups, each planted alone or in a batch on a scratch copy of `7f84920c`, then every check in the merge and deploy path was run. One more group (who may read whose data) is in the private report only.

**Caught: 62 of 118 (53%).** The fast checks caught 46. The browser checks caught 16 more. **56 (47%) were caught by nothing**: a pull request with any one of them would have been green.

The faults were chosen to look like real mistakes (a wrong number, a swapped label, a dead button), most of them in places I expected to be weakly guarded. So this is not the chance that a random mistake gets caught. Read the groups against each other, not the total as a grade.

| Group | Planted | Fast checks | With browser checks | Caught |
|---|---|---|---|---|
| bonus and custom workouts | 7 | 0 | 0 | 0% |
| licensed programs | 7 | 0 | 0 | 0% |
| timers | 8 | 0 | 0 | 0% |
| navigation | 6 | 1 | 1 | 17% |
| conditioning | 7 | 1 | 2 | 29% |
| menu actions | 7 | 0 | 2 | 29% |
| badges | 8 | 3 | 3 | 38% |
| logging and saving | 6 | 1 | 3 | 50% |
| set grouping | 6 | 1 | 4 | 67% |
| sync | 6 | 4 | 4 | 67% |
| weight suggestions and PRs | 6 | 4 | 4 | 67% |
| colors | 7 | 1 | 5 | 71% |
| notes | 6 | 4 | 5 | 83% |
| styles | 6 | 5 | 5 | 83% |
| sets and reps | 7 | 6 | 6 | 86% |
| levels | 6 | 5 | 6 | 100% |
| offline | 6 | 5 | 6 | 100% |
| rest | 6 | 5 | 6 | 100% |

A browser check that went red on a batch was run again with single faults until the cause was known. The picture comparison (six Kitchen Sink images) is always red on this machine because its fonts differ, so it could not be judged and is not counted. The slowest checks were run once against all the faults together, then again against the ones nothing had caught.

## Caught by nothing

| Id | Group | File | Fault |
|---|---|---|---|
| M1 | bonus and custom workouts | `chest-tri-pump.html` | 4x14 on a 4x4 lift |
| M2 | colors | `base.css` | Tempo badge is red |
| M3 | badges | `cat-strength.html` | 5x5 squat says Tempo |
| M4 | conditioning | `conditioning-data.js` | Sprint lasts 20 s, not 30 |
| M6 | timers | `mc-timer.js` | +15s adds 5 s |
| M7 | timers | `mc-timer.js` | 10-second warning never fires |
| M8 | licensed programs | `psu-strength.html` | Hang Clean 9 reps, not 3 |
| M10 | badges | `mc-pm-data.js` | Low Rep badge says High Rep |
| C06 | sets and reps | `chest-tri-pump.html` | Daily Pump Chest & Triceps W3: heavy Bench asks for 4 sets of 14 instead of 4 |
| C18 | notes | `mc-pump-engine.js` | Bonus/pump workouts: coaching notes vanish, so the per-set tempo changes are never shown |
| C19 | badges | `mc-engine.js` | Mike Cross: every High Set badge reads 'undefined' |
| C20 | badges | `mm-engine.js` | Modality Matrix: the drop-set lift shows an empty badge and loses its rose drop styling |
| C24 | badges | `weeks-to-open.html` | Weeks to Open: a 3:0:1:0 tempo badge breaks into four meaningless ones (3, 0, 1, 0) |
| C27 | set grouping | `hv-block.html` | High-Volume week 2: pairs ending in a drop or cluster split into two separate cards |
| C30 | set grouping | `push-pull-legs.html` | Push Pull Legs phase 2 Day 1: a tri-set collapses to a superset with two lifts fused in one name |
| E01 | timers | `mc-timer.js` | A 90 second rest reads 2:30 instead of 1:30; the minutes are one too high for the second half of every minute. |
| E02 | timers | `mc-timer.js` | With Sound off the rest-over beep still plays, and turning Vibrate off silences it instead. |
| E03 | timers | `mc-timer.js` | Adding 15 seconds just after the rest hits zero gives a countdown that ends with no beep, buzz or Rest over bar. |
| E04 | timers | `mc-interval.js` | Pausing the guided interval timer does not stop the current timed station: on Resume the paused time is gone from it. |
| E05 | timers | `boxing-camp.js` | Resuming a paused boxing round restarts it from its full length. |
| E06 | timers | `mc-superset-hop.js` | In a superset the long rest comes between the two exercises and the short get-set buffer comes after the round. |
| E07 | menu actions | `mc-card-actions.js` | Opening Notes on a lift that already has a note shows an empty box, and Save then deletes the note. |
| E08 | menu actions | `mc-card-actions.js` | Replacing an exercise is permanent on that page even with Keep this swap off; it should last today only. |
| E10 | menu actions | `mc-card-actions.js` | Tapping Cluster set in the menu opens the Drop set form and adds a drop set. |
| E11 | menu actions | `program-overrides.js` | Unpair superset does nothing: a superset the person made cannot be undone. |
| E12 | menu actions | `mc-setlog.js` | + Set works once; a second tap adds no more sets. |
| E14 | logging and saving | `mc-setlog.js` | After a refresh, a set typed but not ticked has the weight in the reps box (or an empty reps box). |
| E15 | logging and saving | `mc-finish.js` | Exit & discard with exactly one logged set throws it away with no confirmation. |
| E18 | logging and saving | `mc-log-read.js` | A cluster set of 5+5+5 is saved on Finish as 5 reps, so History and the pounds moved are too low. |
| E20 | weight suggestions and PRs | `mc-setlog.js` | Lifting the same weight as last time is announced as a new best: New best - 100 lb, up from 100. |
| E21 | weight suggestions and PRs | `mc-maxout.js` | The first max attempt is far lighter than the warm-ups that lead to it. |
| E30 | colors | `mc-setlog.css` | A ticked set's row turns red instead of green in the dark look. |
| V10 | styles | `mc-style.js` | A style chosen for one split is ignored when the whole program has a style |
| V13 | conditioning | `battle-ropes.html` | Battle Ropes Intermediate rests 10 seconds between rope sets, while its text says 30 |
| V14 | conditioning | `hell-week.html` | Hell Week Inter. II gives 12 seconds of rest between rounds, not 2 minutes |
| V16 | conditioning | `mc-interval.js` | Pausing the sprint timer does not stop the countdown: after Resume the paused seconds are gone |
| V18 | conditioning | `full-body-pyramid.html` | The timed Full Body Pyramid has 30 seconds of jump rope, not 5 minutes |
| V19 | licensed programs | `ff-data.js` | Foundational Fitness changes blocks a week early: week 4 shows the strength lifts, and week 10 lift days are empty |
| V20 | licensed programs | `push-pull-legs.html` | STNDR Push Pull Legs: a heavy 5×5 dumbbell press with 6 second lowers reads 5×15 |
| V21 | licensed programs | `s4-push.html` | Daily Pump Push: the last set of a pyramid asks for 16 reps, not 6 |
| V22 | licensed programs | `5on-2off.html` | Daily Gainz 5-on-2-off: heavy deadlifts ask for 14-16 reps, not 4-6 |
| V23 | licensed programs | `bro-split.html` | STNDR Bro Split: 2 seconds of rest after each decline press set, not 2 minutes |
| V24 | licensed programs | `mc-pump-engine.js` | Daily Pump pages show and start a 6 second rest on every lift, not 60 |
| V25 | bonus and custom workouts | `run-workout.html` | A custom workout swaps sets and reps: 3 sets of 10 becomes 10 sets of 3 |
| V26 | bonus and custom workouts | `mc-schedule.js` | Tapping a day of a custom program opens the day before it, and Day 1 does not open the right workout |
| V27 | bonus and custom workouts | `import.html` | An imported shared workout keeps one digit of the reps: 12 becomes 1 |
| V28 | bonus and custom workouts | `mc-quick-pump.js` | Quick Pump pairs the wrong lifts: the first lift of a pair joins the one above it and its partner stands alone |
| V29 | bonus and custom workouts | `bonus-pump-cst.html` | Bonus chest workout W2: the opening press asks for 5 reps, not 15 |
| V30 | bonus and custom workouts | `mc-program-builder.js` | Program Builder saves every rest longer than a minute as 60 seconds |
| N01 | navigation | `mc-pm-data.js` | Phase 2 and 3 days open on the wrong week: the block week (7) is passed to a page that only has weeks 1-5 |
| N02 | navigation | `mc-nav.js` | The Conditioning tab in the bottom bar lands on Home (or the last tab) instead of Conditioning |
| N03 | navigation | `split-hub.js` | Picking week 3 on a Mike Cross split and tapping a workout opens week 1 |
| N05 | navigation | `mc-data.js` | Back from Split 3 Shoulders & Triceps goes to Split 2 instead of Split 3 |
| N06 | navigation | `dashboard.html` | After browsing ahead in Home's week bar, Start opens today's workout in the browsed week, not the current one |
| S02 | sync | `mc-sync.js` | A workout deleted with no signal comes back at the next sync |
| S06 | sync | `mc-sync.js` | A weight corrected on this phone reverts to the older cloud copy of that set at the next pull |

## Caught

| Id | Group | File | Fault | Caught by |
|---|---|---|---|---|
| M5 | menu actions | `mc-card-actions.js` | Notes missing from the menu | check-sheets-open |
| M9 | sets and reps | `cat-strength.html` | RDL 4x16, not 4x6 | Original lock; Strength & Supersets holds the approved revision |
| C01 | sets and reps | `btl-data.js` | Built to Last week 4: the heavy lift stays at 5×5 instead of moving to 6×4 | Built to Last holds the approved plan; Original lock; Program schedule records match their source data |
| C02 | sets and reps | `cat-strength.html` | Strength & Supersets: every 15-rep volume lift says 10–15 reps instead of 12–15 | Original lock; Strength & Supersets holds the approved revision |
| C03 | sets and reps | `mc-data.js` | Mike Cross Split 2 Legs week 2: DB RDLs ask for 4 sets of 2 instead of 12 | Original lock |
| C04 | sets and reps | `mm-revision.js` | Modality Matrix phase 2 week 1: the second lift of each day has 4 sets instead of 5 | Deload-week eligibility rule; Original lock; Program schedule records match their source data; The Modality Matrix holds the approved revision |
| C05 | sets and reps | `mc-setlog.js` | Every pyramid's log is missing its first set: 12,10,8,8 offers three rows starting at 10 | Deload-week eligibility rule; High-Volume holds the approved revision; Mike Cross splits hold the approved revision; Original lock |
| C07 | rest | `ks-revision.js` | Kitchen Sink: supersets rest 60 sec on the timer while the banner says 2 min | Kitchen Sink splits hold the approved revision; Original lock |
| C08 | rest | `mc-engine.js` | Mike Cross: a heavy 5x5 done on its own rests 20 sec instead of 120 | Mike Cross splits hold the approved revision; Original lock |
| C09 | rest | `mm-revision.js` | Modality Matrix phase 2: the heaviest barbell lift rests 60 sec while the week text says 2 min | Original lock; The Modality Matrix holds the approved revision |
| C10 | rest | `pmc-revision.js` | Project Muscle Confusion: superset rests are swapped (ordinary pairs 120 sec, the anchor's pair 90) | Original lock; Project Muscle Confusion data |
| C11 | rest | `mc-timer.js` | Every rest written in minutes counts down a tenth of it: a '2 min' rest lasts 12 seconds | original-lock |
| C12 | rest | `ff-data.js` | Foundational Fitness weeks 5-8: the rest timer runs 15 sec instead of 2-3 min | Foundational Fitness data matches the plan; schedule record current |
| C13 | notes | `btl-data.js` | Built to Last: the heavy deadlift carries the squat/bench safeties note instead of the flat-back floor cue | Original lock |
| C14 | notes | `hv-revision.js` | High-Volume: DB Romanian Deadlifts carry a chest-press cue | Original lock |
| C15 | notes | `pmc-workout.html` | Project Muscle Confusion: superset lifts show no coaching note at all | original-lock |
| C16 | notes | `cat-strength.html` | Strength & Supersets calf finisher: the note says 5–10 reps while the card says 50–100 | Original lock |
| C17 | notes | `ks-revision.js` | Kitchen Sink: the stretch finish says hold 100 sec instead of 10 | Kitchen Sink splits hold the approved revision; Original lock |
| C21 | badges | `cat-strength.html` | Strength & Supersets: lifts of 10–12 reps are badged '12–15 Reps' | Every level keeps the shared program rules |
| C22 | badges | `pmc-data.js` | PMC Split 1 Legs week 1: the slow-tempo split squats are badged Drop Set with no drop | Original lock |
| C23 | badges | `hv-block.html` | High-Volume week 3 Day 6: the cluster set is badged Drop Set | Original lock |
| C25 | set grouping | `ks-engine.js` | Kitchen Sink: tri-sets group only two lifts and leave the third on its own card | original-lock |
| C26 | set grouping | `mm-engine.js` | Modality Matrix week 5: lifts 3 and 4 pair up and lift 5 stands alone, against the card text | original-lock |
| C28 | set grouping | `btl-data.js` | Built to Last Lower 1: short-rest block order reversed, lunges get 3×15 and the machine note | Original lock |
| C29 | set grouping | `mc-engine.js` | Mike Cross: every superset lists lift A twice and never shows lift B | original-lock; test-mc-level; test-mc-level-workout |
| E09 | menu actions | `mc-card-actions.js` | Exercises moved with the Up and Down arrows go back to the old order after a refresh. | test-mc-session-durability |
| E13 | logging and saving | `mc-log-read.js` | A workout that runs past midnight is split in two: sets ticked before midnight disappear from the open workout. | test-mc-journal-midnight |
| E16 | logging and saving | `mc-setlog.js` | Unticking a set does not remove it from the saved sets: it is back after a refresh and is saved in History on Finish. | test-mc-rehearsal; test-mc-session-durability; test-mc-crash-journal; fa-repro |
| E17 | logging and saving | `mc-setlog.js` | Half-pound weights are changed when the set is ticked: 22.5 becomes 23. | Set-row prescription parser |
| E19 | weight suggestions and PRs | `mc-suggest.js` | A pyramid lift (12,10,8,8) never gets a heavier suggestion even when every rep target was hit. | Weight-math regression tests |
| E22 | weight suggestions and PRs | `mc-strain.js` | Calories burned are nearly five times too high. | Numeric boundary contract; Session energy/strain math regression tests |
| E23 | weight suggestions and PRs | `mc-streak.js` | The streak drops back at every planned rest day. | Adherence streak |
| E24 | weight suggestions and PRs | `mc-readiness.js` | Muscles trained a couple of hours ago already read fully recovered. | Muscle readiness math regression tests |
| E25 | colors | `base.css` | In the Day look, drop sets are cyan like cluster sets instead of rose. | check-set-colors |
| E26 | colors | `base.css` | Cluster sets are amber like tri-sets instead of cyan, in dark and light. | check-set-colors |
| E27 | colors | `base.css` | The Mid Set badge is dark purple on near-black and cannot be read in the dark look. | Design-token scale |
| E28 | colors | `base.css` | In the Day look, Superset badges and labels are pale lilac on cream and hard to read. | check-contrast; check-readable; check-level-screens |
| E29 | colors | `base.css` | In the Day look, gold links, active tabs and tempo labels are pale gold on cream and hard to read. | check-contrast; check-readable; check-level-screens |
| V01 | levels | `mc-level.js` | A beginner with one high answer (like training 5 days a week) is told to start at Expert | test-mc-level |
| V02 | levels | `cat-strength.html` | Strength & Supersets Novice, Full Body C opens with Romanian deadlifts for 18 reps, not 8 | Original lock |
| V03 | levels | `mm-revision.js` | The Modality Matrix at Advanced gives one MORE set on straight-set lifts, not one fewer | Every level keeps the shared program rules; Original lock; Program schedule records match their source data; The Modality Matrix holds the approved revision |
| V04 | levels | `pmc-revision.js` | Project Muscle Confusion at Advanced drops the one drop set it should keep and keeps the ones it should remove | Original lock; Project Muscle Confusion data |
| V05 | levels | `ks-revision.js` | Kitchen Sink Novice gets cluster sets from week 1, four weeks before the program introduces them | Kitchen Sink splits hold the approved revision; Original lock |
| V06 | levels | `mc-data.js` | Mike Cross Novice leg day gives 20 seconds rest between dumbbell deadlift sets, not 2 minutes | Original lock |
| V07 | styles | `mc-style.js` | High reps turns deadlifts into sets of 15, though the style promises to leave deadlifts as written | Original lock |
| V08 | styles | `mc-style.js` | High volume adds sets past the 90-minute limit on long days | Original lock |
| V09 | styles | `mc-style.js` | Tempo style shows 1-0-3 (fast down, slow up) on lifts whose note says 3 sec down | Original lock |
| V11 | styles | `btl-data.js` | Built to Last's four main lifts change with the style, though the app says they stay as written | Original lock |
| V12 | styles | `ks-revision.js` | Kitchen Sink lifts lose one set in the High reps and Heavy & light styles | Original lock |
| V15 | conditioning | `mc-cond.js` | The slowest time is shown as the personal best on timed workouts | test-mc-conditioning |
| V17 | conditioning | `boxing-camp-data.js` | Boxing Camp weeks 9-12 say 5 rope and 5 bag rounds, but the session runs only 4 | Boxing camp data vs. the camp brief |
| N04 | navigation | `mc-drawer.js` | Max-Out Calculator in the side menu is a dead link (page not found) | Side menu |
| S01 | sync | `mc-sync.js` | When two phones hold the same custom workout, body or max entry, the older version wins and the newer edit is lost | Cross-app bridge regression tests |
| S03 | sync | `mc-sync.js` | Two phones open at once overwrite each other: the second to save wipes the first one's changes instead of merging them | Sync runtime cycle tests |
| S04 | sync | `mc-sync.js` | Signing in with a different account on a shared phone silently uploads the first person's workouts into the second account, with no question asked | Sync runtime cycle tests |
| S05 | sync | `mc-export.js` | Restoring an old backup overwrites newer notes, tempo, active program and program progress on this phone | Cross-app bridge regression tests |
| O01 | offline | `sw.js` | Offline, any link carrying a day, week or tab shows the You're offline page although the page is saved | Service-worker strategy test |
| O02 | offline | `sw.js` | After an app update, workout pages from the old version are shown on the first visit as if they were the new ones | Service-worker strategy test |
| O03 | offline | `sw.js` | Pages opened online are no longer saved, so a workout opened at home will not open at the gym with no signal | Service-worker strategy test |
| O04 | offline | `mc-offline-prefetch.js` | The automatic download of the active program skips its workout pages, so none of them open with no signal | Offline program-prefetch test |
| O05 | offline | `mc-sw-update.js` | An app update reloads the page in the middle of a conditioning workout and its timers and rounds are lost | test-mc-cond-update-hold |
| O06 | offline | `mc-supabase.js` | With no signal, only the last set of each exercise waits to be sent; the earlier sets never reach the cloud | Offline per-set write outbox |
