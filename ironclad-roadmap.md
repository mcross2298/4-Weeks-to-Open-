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
| 1 | Strength & Supersets | B1 anchors, C1 stretch finish | Shipped, PR #586 |
| 2 | Mike Cross | F1 rear delts, F2 calves, D1 back-off set | Shipped, PR #587 |
| 3 | Kitchen Sink | F2 calves, C1 stretch finish, day-muscle fixes (replaces F3) | Shipped, PR #588 |
| 3b | Mike Cross, Strength & Supersets, Project Muscle Confusion | Day-muscle fixes | Shipped, PR #590 |
| 4 | High-Volume | E1 building drops, C1 stretch finish | Built |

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

## A day trains only the muscles in its name (owner, 2026-12-27)

Asked where F3's back work should go, the owner set a rule for every program: "No
day should have muscle groups outside of their designee." It replaces F3. A review
of all six programs, at every level and on Original, found these:

| Program and day | Off its day | Weeks | Now |
|---|---|---|---|
| Kitchen Sink 6 Chest & Triceps | Straight-Arm Pulldown, Standing Cable Row (Revised only, XP-09) | all | the page's own chest lifts |
| Kitchen Sink 6 Chest & Triceps | Rear Delt Fly, Lateral Raise (Revised only, CI-KS-006) | all | Cable Rope Pushdown, Overhead Cable Rope Extension |
| Kitchen Sink 6 Legs & Back | Push-Up (Revised only) | 1, 3, 4, 5 | Inverted Row |
| Kitchen Sink 6 Back | DB Incline or Hammer Curl | all | DB Chest-Supported Trap Raise |
| Kitchen Sink 4 Chest | EZ-Bar Tricep Press, Skull Crusher | 2, 3, 5 | DB Fly |
| Kitchen Sink 1 Shoulders & Triceps | Decline Push-Ups | 4 | Pike Push-Ups |
| Kitchen Sink Novice Lower Body | Dead Bug | 3 to 8 | BW Reverse Lunge |
| Mike Cross 1 Chest & Shoulders | Rope Pushdowns | 2 to 4 | Cable Upright Row |
| Mike Cross 4 Shoulders | Rope Pushdowns, Overhead Cable Extension | 2 to 4 | Cable Front Raise, Cable Upright Row |
| Mike Cross 4 Shoulders | Supermans | 1 | Arnold Press |
| Mike Cross Novice Legs | Plank | all | Glute Bridge |
| Strength & Supersets Calves & Cardio | Bodyweight Sissy Squats (Revised only, CI-SS-012) | 1, 2, 4, 6 | Bodyweight Single-Leg Calf Raise, and Donkey Calf Raise in week 4, which already ends with a single-leg lift |
| Project Muscle Confusion 4 Shoulders | Supermans | 1, 3 | DB Lateral Raise |

High-Volume has none. DB Twists on the Strength & Supersets arm day were listed to the
owner as ab work; the card says pronation and supination, so they are forearm work and stay. The owner's two calls: rear delts and traps may be on back
days and shoulder days, and close-grip presses and diamond push-ups may stay on
Chest days. The burpees and broad jumps on the Kitchen Sink Original stay: they are
whole-body conditioning, and Revised already swaps them. `tools/test-day-muscles.js`
holds the rule for all six programs.

## Phase 3: Kitchen Sink

**Fixes, edits to the pages, so in both versions:** the Kitchen Sink rows above that
are not marked Revised only, and a DB Calf Raise in place of the sissy squat in
week 2 of Splits 1 to 4 and week 5 of Split 4, so every week of every split trains
calves.

**Updates, rules in `ks-revision.js`, so in Revised only:**

- The Kitchen Sink rows marked Revised only.
- Split 6 Legs & Back: the second Romanian Deadlift becomes a DB Chest-Supported Row,
  so the day has four back lifts in weeks 1, 3, 4 and 5 and three in week 2.
- Stretch finish: one lift from the tri-set or superset ends its last set with a
  10-second hold. Always a cable, machine or dumbbell isolation lift. Two workouts
  have no lift that suits it and get none. Novice has none.

By working sets, Split 6 week 1 now has 52 for chest and 43 for back.

## Phase 4: High-Volume

**Updates, rules in `hv-revision.js`, so in Revised only:**

- Drops that build: the drop set on every day of weeks 1 to 3 has one drop, then two,
  then three, each about 30% lighter with no rest between. Advanced keeps them all.
- Stretch finish: one machine, cable or dumbbell isolation lift holds the stretch for
  10 seconds on its last set, in 14 of 21 workouts. Week 1 Arms, week 1 Legs, week 3
  Chest & Shoulders and week 4's circuits have no lift that suits it.

Weekly sets are 161, 212, 200, 238. `tools/test-hv-data.js` holds all of it.
