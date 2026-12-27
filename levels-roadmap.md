# Levels: Novice, Advanced, Expert

Owner approval: 2026-12-27, through questions, after "write the guide items,
then start levels". From audit findings CI-ALL-007 and CI-MM-009. Mike Cross'
Favorite Splits first; one program at a time after that.

## Decisions on record

- **Today's version of every program is Expert.** Nothing approved in the six
  revisions changes. Advanced and Novice are built below it.
- **Novice versions:** Mike Cross, Strength & Supersets, Kitchen Sink and
  Modality Matrix. Project Muscle Confusion, High-Volume and Built to Last get none; they point
  beginners to Mike Cross.
- **Modality Matrix Novice may break the 10-exercise, 7-intensifier rule.** The
  rule holds for every other level.
- **Asked once per program:** three short questions the first time someone opens
  it, then a label to change it. Anyone already training it is not asked and
  stays on Expert.
- **The app never offers the next level up.**

## Mike Cross

| Level | What it is |
|---|---|
| Novice | Split 5 only, 3 days a week, the same three workouts for 8 weeks. 14 or 15 sets, no barbell, no failure, one superset at one station. Exact reps: hit them all, then add weight |
| Advanced | All five splits, one fewer set on every lift. Only the last failure set of a workout stays |
| Expert | The program as written |

Judgment calls made while building:

- The questions sit on the page, not in a pop-up, so they never block it. Not
  answering them, or tapping Skip, leaves the full program.
- The lowest of the three answers is the suggested level; any level can be picked.
- Where Advanced takes a set out of failure, it gets a rep count: 8 for pull-ups,
  10 each for lunges, 10 for diamond push-ups, 12 for push-ups, 15 for extensions
  and rear delts.
- The max-rep pull-up warm-up is a failure set too: Advanced does easy pull-ups.
- Rest is the same in Advanced as in Expert (a 4x5 still rests 2 minutes).
- The optional easy week comes after week 8 for a novice.

## Strength & Supersets

| Level | What it is |
|---|---|
| Novice | 3 full-body days a week (rest on 2, 4, 6 and 7), the same three workouts for 6 weeks. 14 sets: two heavier lifts, then two supersets, each at one station. No barbell, no failure, exact reps |
| Advanced | All five days, one fewer set on every lift, and half of the long finishers |
| Expert | The program as written |

Owner's answers, 2026-12-27: full body over three of the program's own days; 6
weeks, with week 6 as the easy week; half the reps on the finishers; 5 days.

Judgment calls made while building:

- "Half" covers every long finisher: 50–100 reps is 25–50, 100–200 lunges are
  50–100, the 8×8s are 4×8 and the eight-set gauntlets stop at four. The 1–18
  push-up ladder is 1–12 (78 push-ups in place of 171). Weighted push-ups have no
  number to halve, so that card is the same.
- **Week 6 in Advanced takes two sets off the 6×4s, not one.** With one, the easy
  week was not a third lighter than the lightest week, which is the rule
  `gen-schedules.js` holds every program to.
- Moving to or from Novice starts the 6 weeks again, because the days do not match.
  The picker says so. Logged workouts stay in History.

## Kitchen Sink

| Level | What it is |
|---|---|
| Novice | Upper, Lower and Full Body, 3 days a week for 8 weeks, on the Split 5 page. Same lifts throughout; one new training style every two weeks. 14 sets, then 18. No barbell, no failure, exact reps |
| Advanced | All six splits and all ten slots, one fewer set on every lift: 25 sets plus the mini-sets and the drop. Two all-out sets a workout |
| Expert | The program as written |

Owner's answers, 2026-12-27: learn one style at a time; keep all ten slots with one
fewer set; two all-out sets; all six splits.

The novice order: a superset from week 1, a tri-set from week 3 (the last lift gains
two partners at its station), a cluster on lift 5 from week 5, and one drop on the
last lift from week 7. Each style stays once it is learned.

Judgment calls made while building:

- The two all-out sets in Advanced are the drop and the last finisher round. The first
  round gets a number: 8 for pull-ups, 10 for dips and close push-ups, 12 for push-ups,
  15 for squats and rear delts, 30 seconds for holds. Where a card asked for "true
  failure" on another lift, Advanced says to stop 2 reps short.
- The novice drop is on a cable or machine stack, so lowering the weight is a pin.
- A novice who opens another split from a link gets it at Advanced, since only Split 5
  has a novice version.
- The question is asked on the Kitchen Sink page, not on each split.
- "~55 min" in Advanced is an estimate by the method used for Expert's 75.

## The Modality Matrix

| Level | What it is |
|---|---|
| Novice | Three full-body days a week (rest on 2, 4, 6 and 7) for 12 weeks, four on each kind of equipment: dumbbells, barbells, then cables and machines. Six lifts, 16 sets. No tri-sets, clusters or drops, no failure, exact reps |
| Advanced | All 15 weeks, all ten lifts and all seven intensifiers, one fewer set on every lift: 28 sets plus the mini-sets and the drop. Two all-out sets a workout |
| Expert | The program as written |

Owner's answers, 2026-12-27: one tool at a time; 12 weeks; keep all ten lifts with one
fewer set (tri-sets go from 3 rounds to 2); two all-out sets.

Judgment calls made while building:

- The owner approved Full Body A as shown. B and C follow the same rule: one movement a
  row, only the equipment changes. The barbell deadlift is on B. Calf raises, dead bugs
  and cable crunches are the only lifts from outside the program.
- A novice's 12 weeks have no lighter week. The first week of each phase starts light.
- The AMRAP burnouts come off in Advanced. The first finisher round gets a number: 10
  for pike and diamond push-ups and rows, 10 each for lunges, 12 for push-ups, 15 for
  squats.
- Home opens a workout directly, so someone new is asked there too.
- Moving to or from Novice starts the program again at week 1. The picker says so.
- The times stated per level use the same estimate as Expert's. A model, not a measurement.

## Project Muscle Confusion

| Level | What it is |
|---|---|
| Novice | None. Someone who answers like a beginner is told so and offered Mike Cross, or Advanced here |
| Advanced | All seven splits, every lift and style, one fewer set on each. Most workouts go from about 33 sets to 25. At most two all-out sets a workout |
| Expert | The program as written |

Owner's answers, 2026-12-27: one fewer set per lift; the anchor is 4 sets and skips the
heaviest; two all-out sets at most; suggest Mike Cross to a beginner, allow Advanced.

Judgment calls made while building:

- The two all-out sets are the workout's last drop, and the last set of its first
  max-rep or to-failure lift. A lift named for its drop keeps it instead.
- A max-rep set that comes off gets a number: 8 for dips, 10 for push-ups and pelican
  raises, 12 for the rest, stopping 2 reps short.
- Split 7 is 2 rounds instead of 3. Core and abs lose a set where they state sets.
- The pull-up warm-up is easy pull-ups. The optional walking lunges are unchanged.
- Three days a week or fewer does not make someone a beginner here; the first two
  answers decide that.
- The Chaos card deals the Expert styles first, so the limits hold after a shuffle.

## High-Volume Training Template

| Level | What it is |
|---|---|
| Novice | None. A beginner is pointed to Mike Cross, or can use Advanced here |
| Advanced | All four weeks, every lift, one fewer set on each. 131, 167, 150 and 190 sets a week, drop and cluster sets counted |
| Expert | The program as written: 161, 207, 190 and 238 |

Owner's answers, 2026-12-27: one fewer set per lift; a barbell pyramid loses a middle
set and keeps its heavy finish; the drop set and the cluster both stay; week 4 is
4 rounds on the same six days.

Judgment calls made while building:

- Every pyramid follows the barbell answer: a repeated set near the middle goes, so
  the first and last sets stay. Where no two sets are alike, the second one goes.
- Sit-ups in the core circuit are 15, 15, 15, then all out in the last round.

## How it is built

- `mc-level.js`: the store (`mc_program_level_v1`, synced), the questions and the
  label, on `cat-mc.html` and `mc-split1..5.html`.
- `mc-engine.js`: `trainedDay()` picks the day. Expert is `dayOf()` unchanged;
  `advancedDay()` is a rule over it, so an edit to the program reaches Advanced
  by itself; Novice is authored in `MC_SPLIT_NOVICE` in `mc-data.js`.
- A set to failure inside a mixed lift is written `12, 12, failure`, a numbered row
  per set. The logger shows "then AMRAP" as an extra drop row instead.
- Strength & Supersets: `ssTrained()` in `cat-strength.html` picks the day;
  `SS_NOVICE` and `ssAdvancedLift()` sit in the SS-UPDATES block, so the generator
  and the tests read them.
- **Home follows the level.** `gen-schedules.js` writes a schedule per level under
  `schedule.levels`, and `MC_PM_DATA.program('ss')` hands back the one in use. Read
  a program's schedule through `program(id)`, never from `programs`.
- `mc-program-progress.js` drops a stored day order that names days the program no
  longer has, so another level's week cannot open nothing.
- Kitchen Sink: `ks-revision.js` holds both levels, after the approved updates, for all
  six pages. It has no schedule record, so Home needs nothing; the `novice` field on
  its `mc-pm-data.js` entry carries the novice description.
- The Modality Matrix: `mm-revision.js` holds both levels, after the approved updates.
  Its schedules per level come from `gen-schedules.js`, as for Strength & Supersets.
- Project Muscle Confusion: `advanced()` in `pmc-revision.js` is a rule over the finished
  week, after the rotation and the shuffle. `pmc-s7-data.js` reads the level for its
  rounds. In `mc-level.js` a program with no `novice` text has no Novice.
- High-Volume: `ease()` in `hv-revision.js` runs on each lift after the updates.
- The owner's Original has no levels.

`tools/test-mc-splits-data.js`, `tools/test-ss-splits-data.js`,
`tools/test-ks-splits-data.js`, `tools/test-mm-data.js`, `tools/test-pmc-data.js` and `tools/test-hv-data.js` hold every workout at every level;
`tools/test-mc-level.js` drives the real pages.

Three checks cover all ten versions together (approved 2026-12-27):

- `tools/test-level-rules.js` holds the rules every program shares. It reads each
  program through `tools/level-programs.js`; a new level or program is added there.
  One exception is left (`KNOWN`): High-Volume's straight-arm pulldown with a seated
  row, which the owner kept (2026-12-27). That list may only get shorter.
- `tools/test-mc-level-workout.js` trains a whole workout per version, on two phones
  with a gap in the signal, then again with the level changed half way.
- `tools/check-level-screens.js` measures the level's own screens. Its first run found
  five things wrong at Expert too: small red text, week tabs too wide at 320px, the
  easy-week note and Split 7's round count in light, and High-Volume's waiting reps.

## Next

Every flagship program has its levels.
