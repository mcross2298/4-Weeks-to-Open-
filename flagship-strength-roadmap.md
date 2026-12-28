# Flagship strength tune-up

Opened 2026-12-27. Goal: more strength on the main lifts, without changing the
exercises. The owner answered a four-round interview, reviewed ten ranked
changes and approved four: **1, 2, 3 and 5**. The other six are not approved.

## Decisions on record

- **Expert and Revised only.** Advanced, Novice and Original stay exactly as
  they are. Each program's own `tools/test-*-data.js` holds it.
- No exercise is added, removed or replaced. Order, pairing, sets, reps and
  rest may change.
- Heavy work is a mix: 5x5 stays in Mike Cross, and Strength & Supersets keeps
  its mix of 5×5 and pyramids. "Pyramids everywhere" was looked at and not taken.
- No effort scale: hit the reps. No written build-up sets.
- 90-minute limit, by estimate (a model, not a measurement).

## Phases

| Phase | Program | Change | State |
|---|---|---|---|
| 1 | Project Muscle Confusion | Change 1: the heavy anchor is the first lift | PR #600 |
| 2 | Mike Cross | Change 3: squat 5x5 in weeks 3 and 4. Change 5: a 5x5 stands alone | PR #600 |
| 3 | Strength & Supersets | Change 2: back-off sets after the first heavy lift | built |

### 1. Project Muscle Confusion: the anchor goes first

- In 76 of the 96 workouts with a heavy anchor, it came after other work. It is
  now first in all 96. The lifts it passes keep their own order.
- The 12 arm-day workouts keep theirs: the arm anchor can sit in a superset.
- It replaces one earlier judgment call, "the anchor sits in week 1's position
  every week". First every week compares just as well.
- The move happens after the Chaos shuffle, so a shuffle deals the same styles.
- Sets, reps and rest do not change, so the time estimate does not either.

### 2. Mike Cross

- **Change 3.** The opening Barbell Squat becomes 5x5 with 2 minutes rest in
  Split 1 legs 2 week 3, Split 2 legs week 3, Split 3 legs weeks 3 and 4, and
  Split 5 legs weeks 3 and 4. The engine's own rule then adds its back-off set.
- **Change 5.** Where a superset has a 5x5 in it, the 5x5 stands alone and its
  partner follows: 11 workouts. The 6 arm-day pairs stay.
- A 5x5 taken out of a superset gets no back-off set: the owner approved the lift
  and its partner, not an extra set, and
  said no again when asked (2026-12-28). About 4 to 6 minutes more in each of the 17
  workouts, by estimate; the longest of them is about 71.
- Split 3 and Split 4 legs both open with a 5x5 squat in weeks 3 and 4 now. Their
  leg press sets still differ (CI-MC-009).

### 3. Strength & Supersets

- After the first heavy lift: one back-off set of 5 in weeks 1 and 2, two in
  weeks 3 to 5, about 10 to 15% lighter. None in week 6 (the deload) or on the
  calf and cardio day. On the back and shoulder day only the first lift gets it.
- `ssBackOff()` in `cat-strength.html` adds the card to Expert only. It rests 2
  minutes, and its "(back-off)" name keeps its history apart from the heavy sets.
- The arms day backs off its first lift, the curl.

## Not approved

4 (Built to Last top set), 6 (Strength & Supersets rest), 7 (Kitchen Sink rep
order), 8 (Modality Matrix Phase 2 reps, or the pyramid version discussed after),
9 and 10 (rest in Muscle Confusion and the Modality Matrix).
