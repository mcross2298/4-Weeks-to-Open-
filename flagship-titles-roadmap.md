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
| 2 | Titles that do not match the workout, and a gate that every muscle in a title is trained | Built |
| 3 | Notes, badges, card previews and guide text that describe another lift | Next |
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
