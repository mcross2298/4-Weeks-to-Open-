# Flagship titles

Owner's ask, 2026-12-27: some workout titles were wrong or did not match the
workout. Six agents then read all six flagships at every level, the owner's
Original, the owner's saved edits and the shared screens.

What they found: the built-in workouts were mostly on the right days. The worst
mismatches came from saved Program Manager edits, which match by page and lift
name, so one edit reached every workout and week on its page.

Same rule as the revisions: **fixes are permanent, updates show in Revised only.**

## Owner's answers (decisions on record)

- **Saved edits:** back up all, remove the 14 that did the most harm. Done
  2026-12-27; every edit is in `supabase/backups/pm-edits-2026-12-27.json`.
- **"Forearms & Core" and "Abs / Calves / Forearms"** (Project Muscle Confusion):
  add the missing forearm and calf work. The titles stay.
- **Mike Cross Split 2, Chest / Shoulders / Triceps:** add chest to weeks 2 to 4.
- **DB Pullover on the Modality Matrix chest day:** keep it, and write its notes
  for the chest.

## Phases (a check-in between each)

| Phase | What | Status |
|---|---|---|
| 1 | Saved edits removed; app bugs; gates | Shipped (#593) |
| 2 | Titles that do not match the workout, and a gate that every muscle in a title is trained | Shipped (#594) |
| 3 | Notes, badges, card previews and guide text that describe another lift | Built |
| 4 | The other saved edits: move the ones clearly meant into their own workout | |

## Phase 1

- **Muscles.** Quad Extension was filed under triceps, a row on a chest pad under
  chest. Replace, Stats and recovery all read this. One muscle per lift now,
  however it is spelled: shrugs are back; upright rows and face pulls, shoulders;
  close-grip benches and diamond push-ups, triceps. Words in brackets are a cue
  and never decide the muscle.
- **Resume** (Project Muscle Confusion) opens the week it names. It opened week 1
  and saved that over the real one.
- **Split 7** logs a row per round: 2 at Advanced, 5 on Original. It was always 3.
- **Core and Abs** no longer talk about rounds and round buttons they do not have.
- **Home** shows High-Volume's Advanced sets, and Strength & Supersets' lifts and
  muscles for the open week, not week 1's.
- **A moved workout** says the day it is on in High-Volume, the Modality Matrix and
  Built to Last.
- **Workout detail**, the saved muscle card, recovery and the CSV name the workout,
  not only the program.
- **The day-muscle gate** was reading Revised for Strength & Supersets' Original.
  It reads the real one now. That showed a shoulder press on the arms day of week
  3, now the overhead triceps extension the owner had already chosen for it.

`tools/test-mc-titles.js`, `test-mc-biomech.js` and `test-mc-muscle-classify.js`
hold all of it.

## Phase 2

All of these are fixes, so they show in Original and Revised.

- **Project Muscle Confusion.** Forearms & Core gains three forearm lifts; Abs /
  Calves / Forearms gains two calf lifts and the same three. Both workouts now carry
  the title their card already had.
- **Mike Cross Split 2, Chest / Shoulders / Triceps, weeks 2 to 4.** Incline Chest
  Flies replace DB Shrugs, and the close-grip press replaces the overhead extension.
  Both are week 1's own lifts, at the same bench, with the same number of sets.
- **Kitchen Sink Split 5, Upper Body, week 1.** Cable Bicep Curl replaces the upright
  row, on the same cable column. Weeks 2 to 5 already had a curl.
- **The Modality Matrix.** The pullover notes on the chest and bench days talk about
  the chest.

**The gate.** `tools/test-day-muscles.js` now also fails when a title names a muscle
that nothing trains, and reads the two list workouts it used to skip. Two programs
are held to less on purpose: Built to Last shares its upper lifts over two numbered
days and ends on a test week, and a Kitchen Sink novice's first two weeks curl on the
Full Body day.

## Phase 3

Wording only, in Original and Revised, with the two exceptions named below.

- **Notes on the wrong lift.** Mike Cross had delt cues on leg presses, forearm cues
  on calf raises, squat cues on cable rows and a leg press note on a deadlift.
  Kitchen Sink said "same DBs" after an EZ-bar and sent dumbbells to a hack squat
  during a Smith squat. High-Volume called a loaded calf raise bodyweight.
- **Notes that disagreed with the sets.** "Low rep" on 4x12, "3 sets to failure" on
  one, targets that said to match a cycle with a different lift, and Project Muscle
  Confusion naming an AMRAP its sets do not have.
- **Card previews.** 13 of Mike Cross's workout cards listed lifts the workout does
  not have (dips, preacher curls, a pull-up warm-up).
- **Schedules and guides.** High-Volume weeks 1 to 3, Kitchen Sink Split 4's rest
  days, the Modality Matrix's week 5, Project Muscle Confusion's split descriptions,
  and a Strength & Supersets tip that called the "Resume last workout" button by its old name.
- **Kitchen Sink at Advanced** no longer says "leave nothing" or "all-out" on lifts
  that stop two reps short of failure.

**The two exceptions.** Mike Cross Split 5 Legs, week 2, says 5x5 and not "5x5 each"
on its Romanian deadlift, so the owner's back-off rule now sees it: one lighter set
of 12 in Revised. Kitchen Sink Split 4's "BW Push-Up to Failure" at 12, 10, 8 is now
"BW Push-Up", the name the other cycles use.

**The gate.** `tools/test-lift-notes.js` reads every note at every level and on
Original, and fails on a cue that belongs to another lift.

**Left for the owner.** Lifts that appear twice in one workout, and names carrying
"[COMPOUND SUB]**": changing either changes the workout or splits its history.
