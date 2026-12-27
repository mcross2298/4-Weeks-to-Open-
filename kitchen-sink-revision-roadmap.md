# Everything Under the Kitchen Sink revision

Owner approval: 2026-12-26, "Yes build changes", after a findings-only review
(CI-KS-001 to 015, CI-ALL-001), a question-by-question alignment and a
before/after mockup of all 113 workouts. Same rule as Mike Cross and Strength &
Supersets: **fixes are permanent, updates can be switched off**, by the owner
only (PM Mode > Program Versions). Original is the authored program plus the fixes.

The six splits exactly as they were, errors included, are kept at
`docs/claude/originals/kitchen-sink-original.js`. Nothing loads it.

## Owner's answers (decisions on record)

- **All ten slots stay in every workout, with every intensifier.** No sets are cut.
- **What a cluster or drop set is:** one lift, its working sets, then the
  mini-sets or drops straight after. That lift may also appear earlier in the
  workout, so Leg Extension stays in both the tri-set and the drop set in week 2
  of Splits 1 to 4. A repeat outside a cluster or drop set is a mistake.
- Every rep number is exact. Barbells and EZ-bars lose the "+"; machines,
  cables and dumbbells keep it. Finishers stay as many reps as possible.
- Clusters keep their reps. The card says to lower the weight, with no percentage.
- Rest: heavy main lifts 120 s, pyramids and drop sets 90, clusters 75, tri-sets
  2 min, supersets 10 s between lifts and 120 after, finishers 45.
- **Kept, after being offered a change:** no deload; the three cable pushdowns
  in Split 1 week 3; the Smith behind-the-neck press in Split 4 week 2; the
  dumbbell deadlift drop set on Split 4 Glutes & Hamstrings.

## Fixes, in both versions

| ID | Change |
|---|---|
| CI-KS-009 | Split 1 week 3, Chest & Biceps: the skull crusher in the biceps superset is an EZ-Bar Curl |
| CI-KS-010, found on recheck | Seven workouts repeated a lift outside a cluster or drop set. One of the two is now a close match |
| found for the mockup | Splits 5 and 6 week 2: a box step-up on the leg press platform becomes Leg Press Calf Raise |
| CI-KS-014 | 47 tri-sets said "2-3 min" and counted 180 s; all 113 are 2 min |
| CI-KS-015 | Session totals on the six pages: about 75 min by the shared estimate (first published as 85–90; `cross-program-roadmap.md` XP-05), about 35 sets, 340–400 reps before drops and finishers |

## Updates, in Revised only

| ID | Change |
|---|---|
| CI-KS-003 | All 113 cluster cards say to lower the weight for the mini-sets |
| CI-KS-001 | Splits 5 and 6: no "+" on a bar, and no failure wording on the heavy barbell lifts |
| CI-KS-011 | 25 jump, burpee and sprawl finishers become BW Squat, BW Reverse Lunge or BW Push-Up, still 3 rounds to failure; three clap push-ups become push-ups |
| CI-KS-002 | Eight DB Romanian Deadlift drop sets (Split 4 Quad Focus, Split 5 Full Body) become Seated Leg Curl |
| CI-KS-004 | Split 5 Full Body clusters on the Leg Press |
| CI-KS-005 | Split 5 runs Upper, Lower, Rest, Full, Active Rest |
| CI-KS-006 | Split 6 Chest & Triceps: the Pec Deck cluster becomes Machine Rear Delt Fly, the DB Fly drop set becomes DB Lateral Raise. Replaced by triceps lifts on 2026-12-27: a day trains only the muscles in its name (`ironclad-roadmap.md`) |
| CI-KS-013 | All 26 bodyweight calf raises are loaded, on the same machine |
| CI-KS-008 | Rest by the rule above; rest times come out of the notes so note and timer cannot disagree |
| CI-ALL-001 | A warm-up on every training day |

How it is built:

- `ks-revision.js` (`MC_KS_REVISION`) lies over a page's `DATA` at load, in
  Revised only. **A fix is an edit to the page's DATA; an update never is.**
- The updates are rules (by slot, name and split), not a value on each card.
- `iron-engine.html` keeps its own renderer, so it and `ks-engine.js` both call
  `restText()` and `warmCard()`: the banners cannot say a different rest.
- "Machine Rear Delt Fly", not "Reverse Pec Deck": the classifier counts any
  pec deck as chest, and Stats would credit the wrong muscle.

`tools/test-ks-splits-data.js` holds all of it.
