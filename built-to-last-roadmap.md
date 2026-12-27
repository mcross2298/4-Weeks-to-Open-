# Built to Last — the seventh flagship

**Approved by the owner 2026-12-27** ("Approved, build Built to Last with your three picks").
Purpose: get strong for eight weeks, then prove it on the same weight.

## Decisions on record

- **8 weeks:** Find (1), Build (2–3), Load (4–6), Easy (7), Prove (8).
- **4 lifting days,** upper/lower. Squat, bench, deadlift and overhead press, each trained
  twice a week: once heavy, once light. Days 3, 6 and 7 are conditioning, active rest and rest.
- **8 lifts a day,** one piece from each of the other six: exact reps (Mike Cross), heavy
  first then a superset (Strength & Supersets), one drop set (Kitchen Sink), a short-rest
  block (High-Volume), phases with a job (Modality Matrix), an anchor lift to beat (Project
  Muscle Confusion). New here: the finish-line test and explosive work with no equipment.
- **Pick 1, the test.** Week 1 is one set of 5 to 8 good reps, stopping one short. Week 8 is
  the same weight and the same stopping rule. The app never shows an estimated max for it.
- **Pick 2, abs.** Lower 2's short-rest block is Cable Crunch + Plank. This is an **exception
  to the same-day Ironclad decision** "no added ab work, in any flagship": the owner approved
  it for this program by name. It does not reopen the question for the other six. To take it
  out, change the one `block` line of Lower 2 in `btl-data.js`. The day is named "Lower 2 & Core"
  so it keeps the owner's other rule of the same day: a day trains only the muscles in its name
  (`tools/test-day-muscles.js`).
- **Pick 3, the light deadlift** stays after heavy squats, at about 80% of the heavy weight.
- **Levels:** Advanced and Expert. Advanced is one fewer set per lift, with the same test.
  A beginner is pointed to Mike Cross.
- **The app suggests, it never changes a load.** A main lift's suggested weight comes from
  the logged test, not from `mc-suggest.js`: 90% in week 1, the test weight again in week 4,
  week 4's weight in week 7, and the smallest jump (5 lb) only after every rep was hit.

## How it is built

- `btl-data.js` is the whole program: one prescription function, used by the page, the
  landing, `tools/gen-schedules.js` and the tests. `btl-coach.js` works out the weights.
- A main lift has three names: "Barbell Bench Press", "… (light)" and "… (test)". Their
  histories never mix, so week 8's card starts from week 1's weight.
  `mc-classify.js` reads a "(light)", "(test)" or "(back-off)" name as the lift it is.
- Week 7 is written in full and `deloadWeeks: [7]` makes it lighter, as in every program.
  `testWeeks: [8]` tells the schedule check that week 8 is short because it is a test.
- `tools/test-btl-data.js` holds the program to this page; `tools/test-mc-btl.js` trains the
  test on the real pages.

## What the research does not settle

Set counts, exercise choices, the 90% and 80% loads, the 5 lb jump and the short-rest block
are coaching judgment. No study tested this program, and no real physiologist, trainer or
champion reviewed it. In the reviews read, training a lift twice a week was not clearly
better than once, results on easy weeks were mixed, and evidence that jumps add strength was
rated low to very low. One extra rep in week 8 can be a good day; two or more is a clearer sign.
