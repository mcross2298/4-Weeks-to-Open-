# Strength & Supersets revision

Owner approval: 2026-12-26, "Build, then merge", after a findings-only review
(CI-SS-001 to 012, CI-ALL-001, 004), a before/after mockup of all 30 workouts
and a question-by-question alignment. Same rule as Mike Cross
([`mike-cross-revision-roadmap.md`](mike-cross-revision-roadmap.md)):
**fixes are permanent, updates can be switched off.** Original is the authored
program plus the fixes.

The program exactly as it was, errors included, is kept at
`docs/claude/originals/strength-supersets-original.js`. Nothing loads it.

## Owner's answers (decisions on record)

- **Reps.** Heavy lifts, pyramids, calves and the 8×8s are exact. Volume lifts
  use a range (4×20 is 4×15–20). Finishers keep "AMRAP (50–100 reps)".
- Failure finishers stay. Volume stays high: nothing is cut to make room.
- Rest is the Mike Cross rule: heavy 120 s, pyramids 90, volume lifts 75,
  supersets 10 s between the lifts and 120 after.
- Back & Shoulders is a shared day on purpose. It is the only day that trains
  shoulders directly, apart from one press on week 3 arms day.
- **Kept, after being offered a change:** the week 2 adductor + abductor
  superset, the week 2 pulldown + barbell upright row, and the week 2 Smith
  bent-over row burnout.
- The guide gets **no** line on when to add weight. Offered twice, declined twice.

## Phase 1: fixes (first PR)

| ID | Change |
|---|---|
| CI-SS-011 | The two 8×8 finishers say "20 sec rest"; their timer counted 90. Now 20 |
| found for the mockup | The two gauntlets (10,12,15,20,20,15,12,10) run nonstop: 10 s, not 90 |
| found for the mockup | Calf notes gave a second rep target ("4×12" beside "8–15 reps"). The number on the card stands |

## Phase 2: updates, behind the switch (second PR, stacked on the first)

| ID | Change |
|---|---|
| CI-SS-001, 002 | 100-rep barbell bench becomes a machine press; barbell walking lunges (week 6) become bodyweight. Same reps |
| CI-SS-003 | Week 6 legs: sumo squat 5×5, then leg press 6×4 in place of the deadlift; superset 1 uses dumbbells. The back day keeps the week's one heavy deadlift |
| CI-SS-008 | Barbell good mornings, weeks 3 and 4, become DB Romanian deadlifts |
| CI-SS-007 | Weeks 3 and 4: flies move behind the presses at 4×10–12. Week 5: Fly to Press 5×5 becomes Slight Incline DB Press 5×5 |
| CI-SS-009 | Seated Leg Curl 3×10–12 before the finisher, legs weeks 2 to 4 |
| CI-SS-006 | Neutral-Grip Lat Pulldown 4×8–10 after the heavy lifts, back weeks 1, 2, 3, 5 |
| CI-SS-010 | Main lifts repeat. Replaced 2026-12-27 by the anchor rule in [`ironclad-roadmap.md`](ironclad-roadmap.md) |
| CI-SS-012 | Calves weeks 1, 2, 4, 6: the second machine becomes Bodyweight Sissy Squats (since 2026-12-27 a bodyweight calf raise, `ironclad-roadmap.md`), and the day ends with a calf finisher, AMRAP (50–100 reps). Weeks 1 and 6 make the solo lift seated |
| found on recheck | Back week 6: the cable lateral raise beside the pulldown becomes a dumbbell one |
| CI-SS-004 | Rest by the rule above |
| CI-ALL-004 | The rep ranges above |
| CI-ALL-001 | A warm-up on every day |

How it is built:

- `SS_UPDATES` in `cat-strength.html` lies over `PMC_SPLITS` in `ssDay()`, in
  Revised only. **A fix is an edit to `PMC_SPLITS`; an update never is.**
- Ranges and rest are rules (`ssRange()`, `ssRest()`), not a value on each card.
- `mc-program-version.js` holds the choice for every revised program. **Only the
  owner can see or use it** (PM Mode > Program Versions, owner's answer
  2026-12-26), it changes only the owner's workouts, and no athlete-facing copy
  says a second version exists. A new program adds a line to its `PROGRAMS`. The store is `mc_program_version_v1`.
- The schedule record is generated from **Revised**, the default, so Home and
  the program list count what most athletes train. On Original, days with an
  added lift show one lift more there than the workout has.
- "Seated Leg Curl", not "Seated Hamstring Curl": the classifier reads the
  second as a barbell curl, and the weight steps would be wrong.

`tools/test-ss-splits-data.js` holds all of it.
