# Conditioning Corner and Boxing Camp: revision

Opened 2026-12-27. Every choice below is the owner's, from an interview after
all ten workouts and the 30/10 sprints were read and most were run to the end.

## Purpose

Two jobs, and each card says which. **Conditioning** workouts fit a program's
conditioning day. **Challenge** workouts are tests taken now and then. The
Boxing Camp is a **camp**: 4 to 5 days a week, in place of a lifting split.

## Fixes (everyone, both versions)

| ID | What was wrong | Now |
|---|---|---|
| C1 | Battle Ropes, Popeye, Boxing Routine, Full Body Pyramid, Turn & Burn and 45 Minute Burner saved nothing when finished | Finishing saves to History, "last done", the streak and the program's conditioning day |
| C2 | The 500, Driveway Demolition and Hell Week reached History only | The same one save as the rest |
| C3 | "Guided timer" ran a different workout from the page | Removed from the ten pages, which have their own timers. It stays for the 30/10 sprints. An old link opens the workout |
| C4 | Cards and the guide described other versions | They describe the page. Hell Week is the 7 exercises over 4 levels |
| C5 | The first suggestion was The 500, the day after legs | Only Conditioning workouts are suggested, and nothing lunge-heavy unless the day before is known not to be legs |
| C6 | The fastest time was always the best | The best fits the workout: time, reps per level, or only "last done" |
| C7 | Battle Ropes Advanced stopped the push-ups or burpees after rope set 8 | Between all 16 sets: 15 breaks |

## Updates (Original keeps the old ones: PM Mode > Program Versions, `cond`)

- **Battle Ropes:** push-ups a minute step up by level, Basic 15 and
  Intermediate 20 (both were 25, for 250 in total).
- **Boxing Camp:** punch 5, the left uppercut, with `1+2+5`, `1+2+5+2` and
  `4+5` in bag round 2 of Phases 2 and 3. A weekly focus, repeated in each
  phase: Learn, Sharpen, Pace, Test. Rounds and times do not change.
- **Driveway Demolition** is a 6-day challenge with goals of 150, 171 and 200
  push-ups. Text only, so there is no original to go back to.

## Kept, after being offered a change

- Popeye stays the short rice bucket and wrist-roll workout.
- Boxing Camp Phase 3 adds no defence or themed rounds.
- Hell Week's levels, volumes and rests.

## Where it lives

- `conditioning-data.js`: `kind`, `legs` and `best` per routine.
- `mc-cond.js`: a page announces `mc:cond-session-done` with its reps and
  level; that listener is the only writer. A new workout page dispatches it.
- `mc_cond_log_v1` entries may carry `variant`, `reps`, `complete`, `drills`.
- `tools/test-mc-conditioning.js` finishes all ten workouts in a browser.
