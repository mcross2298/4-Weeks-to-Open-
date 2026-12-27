# Cross-program check

Owner approval: 2026-12-27, through questions ("Build it, then merge when
green"), after a findings-only read of all six revised flagship programs side by
side. Two PRs: fixes, then updates. Same rule as every revision: **fixes are
permanent, updates can be switched off** by the owner (PM Mode > Program Versions).

## What each program is for (owner's answers)

| Program | Purpose |
|---|---|
| Mike Cross' Favorite Splits | How I actually train: exact reps, 5x5s, high volume, failure finishers |
| Strength & Supersets | Get strong, stay big: heavy lifts first, supersets for size |
| Everything Under the Kitchen Sink | Every intensifier, every day |
| High-Volume | Higher volume and short rest |
| The Modality Matrix | Build, Load, Finish |
| Project Muscle Confusion | Chaos with an anchor |

## Fixes (first PR)

| ID | Change |
|---|---|
| XP-01 | Stats counted incline curls, reverse flyes and push presses as chest. The classifier and seven catalog entries are corrected. Past workouts are re-counted, since Stats classifies by name when it opens |
| XP-02 | Badge keys said supersets have "no rest between"; they say 10 seconds |
| XP-03 | High-Volume's guide said no block is bigger than a superset; week 4's circuits are named |
| XP-04 | Project Muscle Confusion's guide said 5 workouts a week; splits have 1 to 5 |
| XP-05 | Kitchen Sink said 85–90 minutes; about 75 by the estimate the other programs use |

**XP-06 was withdrawn.** Split 7's "replace 2 exercises starting Week 3" is the
program asking the athlete to swap them, not a leftover.

## Updates (second PR)

Built as: `mc-s4-back.html` (five cards a week, `revisedOnly` in `mc-data.js`);
overlay rules in `ks-revision.js` and `mm-revision.js`; `mc-easy-week.js` offers
the week on `mc-split1..5` and `pmc-split1..6` once the last lifting workout of
week 4 is logged, and `mc-setlog.js` runs it through the program deload. Split 7
of Project Muscle Confusion has no offer: nothing follows it.

| ID | Change |
|---|---|
| XP-07 | Mike Cross Split 4 gains a back workout. It had none in 4 weeks |
| XP-08 | Modality Matrix Phase 1: the DB Upright Row becomes a single-arm row, same sets and cluster |
| XP-09 | Kitchen Sink Split 6: one superset on the second chest day trades chest for back at the same station. Undone on 2026-12-27: a day trains only the muscles in its name (`ironclad-roadmap.md`) |
| XP-10 | Three Kitchen Sink drop sets to failure leave the barbell for dumbbells or a cable |
| XP-11 | Mike Cross and Project Muscle Confusion offer one optional easy week when a split ends |
| XP-13 | The purposes above, on the program pages |

**Left alone, on record:** Modality Matrix has no calf work in Phases 2 and 3
(XP-12); the owner had already kept those leg days.

## Guide items (2026-12-27)

Owner approval: "Yes, write the guide items, then start levels". Every flagship
guide opens with **Before You Start**: who should see a doctor first
(CI-ALL-006), how many reps to leave in a set (CI-ALL-003), how to pick a first
weight and what to swap to (CI-ALL-005), and what to do about pain. Sets marked
failure or AMRAP stay all-out. No workout changed. Swaps name only lifts the app
has. `tools/check-docs-currency.js` fails if a guide loses one of the five.
