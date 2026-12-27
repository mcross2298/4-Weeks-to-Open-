# Ironclad flagships

Owner's answers: 2026-12-27, after a comparison of the six flagships with the
three licensed programs they grew out of. The comparison counted reps, sets,
intensifiers, tempo and repeat rate for every workout, and proposed twelve
changes (A1 to F3). General methods only are borrowed; no workout is copied.

Same rule as the revisions: **fixes are permanent, updates show in Revised only.**

## Owner's answers (decisions on record)

- **No added ab work, in any flagship** (A1 to A3 declined). Do not raise it again as a gap.
- **Anchors in Strength & Supersets only.** The owner's rule: one main compound
  lift per body part, first in the workout. A one-body-part day has one anchor, a
  shared day has one per body part. Two sets of anchors alternate: weeks 1, 3, 5
  and weeks 2, 4, 6. The same sets and reps every time.
- **Stretch finish** (C1): one safe isolation lift per workout holds the stretch
  for 10 seconds on its last set, in Strength & Supersets, Kitchen Sink and
  High-Volume. The 10 seconds is judgment, not a tested figure.
- **Gaps** (F1, F2): direct rear delts and calves go into the weeks that lack them.
  These are fixes, so they apply to Original too.
- **Yes:** Mike Cross back-off set (D1), High-Volume building drops (E1), Kitchen
  Sink Split 6 chest-to-back swap (F3).
- **No:** Mike Cross plus one rep a week (B2), the tempo pair in Project Muscle
  Confusion (E2). Modality Matrix and Project Muscle Confusion do not change.

## Phases (one PR each, with a check-in between)

| Phase | Program | Changes | Status |
|---|---|---|---|
| 1 | Strength & Supersets | B1 anchors, C1 stretch finish | PR #586 |
| 2 | Mike Cross | F1 rear delts, F2 calves, D1 back-off set | Built |
| 3 | Kitchen Sink | F2 calves, C1 stretch finish, F3 chest to back | Next |
| 4 | High-Volume | E1 building drops, C1 stretch finish | |

## Phase 1: Strength & Supersets

| Day | Weeks 1, 3, 5 | Weeks 2, 4, 6 |
|---|---|---|
| Legs | Barbell Squat 5×5 | Leg Press (medium stance) 6×4 |
| Chest | Barbell Flat Bench 8,6,4,4 | Incline Barbell Bench 5×5 |
| Back & Shoulders | Barbell Pendlay Row 5×5, DB Shoulder Press 6×4 | Wide-Grip Lat Pulldown 5×5, Barbell Military Press 8,6,4,4 |
| Arms & Forearms | Bicep Curl 5×5, Close-Grip Barbell Bench 8,6,4,4 | Barbell Curl 8,6,4,4, Weighted Dips 6×4 |
| Cardio & Calves | Standing Calf Raise 4×12 | Seated Calf Raise 4×12 |

- An anchor takes the place of another heavy lift, so no day gets more lifts. The
  one addition is the neutral-grip pulldown of back week 2, which becomes the
  wide-grip anchor.
- The week's one heavy deadlift on the week 6 back day stays, now third.
- On the calf day the anchor is inside the first superset in weeks 1 and 4, and
  stands alone in the other weeks.
- No stretch hold in week 6: it is the easy week. A hold never goes on a barbell,
  a press, a squat or an all-out finisher.
- The guide describes the anchors and still says nothing on when to add weight.

`tools/test-ss-splits-data.js` holds all of it.

## Phase 2: Mike Cross

**Fixes, edits to `MC_SPLITS`, so in both versions:**

- DB Rear Delt Fly 4x15 ends Split 1 Chest & Shoulders (all four weeks), Split 2
  Chest, Shoulders & Triceps week 1 and Split 4 Shoulders week 1.
- Face Pull 3x20 ends Split 5 Pull in weeks 1, 3 and 4, as week 2 already had it.
- Standing or Seated Calf Raise 4x15 ends Split 3 Legs week 1.

**Update, a rule in `dayOf()`, so in Revised only:** in weeks 2 to 4 the first
5x5 done on its own is followed by one lighter set of 12, on its own "(back-off)"
card: 24 workouts. A 5x5 inside a superset gets none, because the station moves
on to the other lift. Advanced keeps the back-off set. Novice has no 5x5.

The longest workout is about 78 minutes by the test's estimate.
`tools/test-mc-splits-data.js` holds all of it.
