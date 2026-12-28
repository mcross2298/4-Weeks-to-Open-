# Project Muscle Confusion revision

Owner approval: 2026-12-27, through questions ("Build it, then merge when
green"). Same rule as the other five programs: **fixes are permanent, updates
can be switched off**, by the owner only (PM Mode > Program Versions).

The program exactly as it was is kept at
`docs/claude/originals/project-muscle-confusion-original.js`. Nothing loads it.

## What this program is for (owner)

**Chaos with an anchor.** One heavy lift per workout stays the same for all four
weeks of a split, so you can beat it. Everything around it keeps changing.

## Decisions on record

- A split is **4 weeks**: weeks 1–2 as written, weeks 3–4 the remix.
- Anchors are heavy pyramids, five sets, heavier each set and each week
  (the owner's idea). Arm anchors stop at 6 reps.

  | | Week 1 | Week 2 | Week 3 | Week 4 |
  |---|---|---|---|---|
  | Heavy | 10, 8, 8, 6, 6 | 8, 8, 6, 6, 5 | 8, 6, 5, 5, 4 | 6, 5, 4, 3, 3 |
  | Arms | 12, 10, 10, 8, 8 | 10, 10, 8, 8, 6 | 10, 8, 8, 6, 6 | 8, 8, 6, 6, 6 |

- The rotation stays and knows the lift: big barbell and Smith lifts never get
  max reps or 20s; single-joint lifts never go below 8; 21s, 15s, 20-second-rest
  lifts and sets to failure keep their own style.
- Rest: anchor 2 min, other lifts 75 sec, supersets 10 sec between then 90 sec.
- Two-station supersets: change one lift, keep the sets and reps.
- Bench drop sets become dumbbell presses or push-ups; none on an anchor.
- Split 7 is 3 rounds, with all five giant sets and every exercise.
- Walking lunges stay at 100–200, optional everywhere, bodyweight only.
- 90-minute limit. Sets to failure stay.

## Fixes, in both versions

| ID | Change |
|---|---|
| owner | Split 2 day 4 is "Chest, Shoulders & Tris". It has no calf work |
| owner | "2 weeks" wording corrected to 4 weeks on every page |
| rotation | Big barbell lifts step over max reps and 20–30 reps; 21s and 15s keep their reps |
| CI-PMC-014 | Calf raises said 5×15 and "20+ reps"; a leg press said 4×20 and "12–15 reps"; "AMRAP" had no set count |
| found on build | "Each leg" was lost when a lift rotated |
| found on build | Lifts written with 20 seconds rest ran a 90-second timer |
| found on build | Split 7's menu page listed exercises the workout does not have, and no Legs |
| found on build | On the light theme the workout page printed its neon accent as text, about 1.5:1 on cream. It is dark ink now |
| CI-PMC-008 | The five standalone Split 1 pages open the same workout in `pmc-workout.html`. Their logged workouts stay in History |

## Updates, in Revised only

| ID | Change |
|---|---|
| owner | Anchors, `ANCHORS` in `pmc-revision.js`, with your best set of the split on the card |
| owner | The Chaos card: Shuffle deals today's styles again to the lifts around the anchor |
| CI-PMC-007 | 28 superset lifts, `SWAPS` in `pmc-revision.js` |
| owner | Split 2 day 4's incline machine press is a machine shoulder press |
| owner | Split 6 week 2 repeated week 1; it now changes every style around the anchor |
| owner | Rests, bench drops, lunges, Split 7's rounds, a warm-up card, "use a lighter weight" on tempo sets |

Judgment calls made while building, each reported to the owner:

- **Where week 2 already had the same lift, or one for the same muscle, the
  anchor takes that slot instead of the week's heavy lift.** Taking the heavy
  slot would have left two flat benches, two wide pulldowns or two squats in one
  day, dropped a deadlift, or cost arm day its heavy triceps lift (Split 1 Bis &
  Tris, Split 3 Chest, Split 3 Back/Bis, Split 4 Legs & Back, Split 4 Leg Day 2).
- The anchor sits in week 1's position every week, so the numbers compare.
  (Expert since 2026-12-27: a heavy anchor is first every week,
  `flagship-strength-roadmap.md`.)
- Split 4 Shoulders had no main press in week 1. It is added; nothing is removed.
- Two swaps avoid the same lift twice in a day: a stiff-leg deadlift in Split 5
  Legs, and a rear delt fly where an incline row was already there.
- Split 1's two hand-written remix weeks split its supersets into single lifts.
  Revised uses the one rotation instead, so the pairs stay.

How it is built:

- `pmc-revision.js` edits weeks 1 and 2 on load and wraps `getWeekData()`; weeks
  3 and 4 rotate from the result. No other module knows about it.
- A shuffle is a day, a workout and a seed in `mc_pmc_chaos_v1` (this device,
  today). It deals the workout's own styles, so the mix stays the same.
- The best line reads `mc_setlog_v1`, only sets tagged with an earlier week and
  logged in the last 28 days, so it never reaches the split before.

`tools/test-pmc-data.js` holds all of it, and fails if a workout passes 90
minutes by its estimate (3 seconds a rep or the tempo, 2 minutes a station, the
prescribed rest, 7 minutes of warm-up). A model, not a measurement.
