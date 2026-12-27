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
| 3 | Notes, badges, card previews and guide text that describe another lift | Shipped (#595) |
| 4 | The other saved edits: move the ones clearly meant into their own workout | Built |
| 5 | Each lift once a workout, "[COMPOUND SUB]" names, and a full read of Built to Last | Built |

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

## Phase 4: review of the 54 remaining edits

Reviewed 2026-12-27 and approved by the owner the same day: build the 22 and the 10 in
Revised only, then remove all 54 saved edits from the database once that version is live.
An edit also replaced the set count of the lower levels, so none could stay page-wide.
Original stays as written.

- **Keep as written, in its own workout (22).** Strength & Supersets: 12-15 reps on the
  double-arm tricep extension, heels-elevated goblet squat, abductor, spider curl and
  Zottman curl; walking lunges 4x10-12; rope hammer curls (arms, week 4); cable kickbacks
  (arms, week 6); floor press 12,10,8,6 with fly to press 8,12,15,20 (chest, week 1);
  single leg then both-leg quad extensions; incline pronated flies; two-arm lateral
  raises; DB row 8,8,6,6; barbell row 4x6 (week 2); the wrist curl name. Project Muscle
  Confusion: DB sumo goblet squat. Modality Matrix: four shorter names, history carried over.
- **Keep the idea, change the detail (10).** Floor skullcrushers become DB floor
  skullcrushers, not kickbacks. Step-ups become DB reverse lunges in week 3 and barbell in
  week 5 at 4x8. Push-ups replace the incline Smith bench in week 2 only. Rear delt flies go
  in week 6, not 4. Cossack squat 4x8-10 a leg. Upright row 4x8-10. Sissy squats to AMRAP at
  Expert only. Quad extension drop sets in week 4 only. The 200-lunge note names no number.
  The high row is not for Novice.
- **Do not build (9).** Goblet squat for the close-stance squat, leg press 12,12,10,8, split
  squats 3x8-10, straight-arm pulldowns, calf raises 4x30, DB skullcrushers 5x15, overhead
  tricep extension 4x15-20, hex press 3x12, high incline fly 3x12.
- **Nothing to build (13).** 4 match no workout; 9 match Original only, on lifts Revised
  has already replaced.

Four details settled while building. Push-ups in chest week 2 are 4 sets, not 3, to match
the lift they pair with, and stop short of failure at Advanced, like the sissy squats. The
week 1 lateral raise takes the name the program already uses, DB Lateral Raise. The seated
leg extension in Project Muscle Confusion Split 1 is called Quad Extensions in weeks 2
and 4. A renamed lift keeps what was logged under its old name (`RENAMED` in `mc-log-read.js`).

## Phase 5: each lift once, plain names, and Built to Last

Asked for by the owner 2026-12-27: "go over built to last, clean up compound sub, and replace
exact lifts that appear twice".

**Each lift once (Revised, Advanced and Expert).** The heavier or anchor set stays; the
other one becomes a lift for the same muscle at the same station, with the same sets.

| Workout | Was there twice | The second is now |
|---|---|---|
| Mike Cross Split 3, Shoulders & Triceps, weeks 2-4 | Cable Lateral Raise + Rope Pushdowns | Cable Upright Row + Reverse Grip Tricep Pushdowns |
| Mike Cross Split 3, Shoulders & Triceps, week 1 | Seated DB overhead extension, two word orders | Bent Over DB Tricep Kickbacks |
| Mike Cross Split 3, Chest, week 1 | Barbell Bench, after 5x5 and its back-off | Machine Chest Press |
| Mike Cross Split 5, Pull, week 1 | Cable Curl (low pulley) | Rope Cable Hammer Curls |
| High-Volume week 2, Rear Delts & Traps | DB Shrug | Prone Incline DB Shrugs |
| Project Muscle Confusion Split 1, Quad Focus, weeks 1 and 3 | Quad Extensions | Seated Hamstring Curl |
| Project Muscle Confusion Split 1, Bis & Tris, weeks 1 and 3 | Machine Preacher Curl, two word orders | DB Hammer Curls |
| Project Muscle Confusion Split 5, Legs, weeks 2 and 4 | Quad Extensions | Seated Hamstring Curl |
| Project Muscle Confusion Split 6, Back & Traps, all weeks | Wide Grip Lat Pulldowns | Close Grip Lat Pulldowns |

The two hamstring curls are a judgment: both days already squat, split squat and extend the
knee, and had only a dumbbell RDL for the hamstrings.

The same movement with another grip, stance, angle or position is a different lift, so both
stay (wide and close pulldowns, lying and seated leg curls, standing and seated overhead
extensions). A repeat that says why it is there,
"(back-off)", "(Drop)", "(Pause)", "(AMRAP)", "(light)" or "(test)", stays.
Kitchen Sink is unchanged: its rule already lets a lift come back as a cluster or drop set.
`tools/test-level-rules.js` now fails on any exact repeat. Original keeps its repeats.

**Plain names (both versions).** "[COMPOUND SUB]" is gone from four Project Muscle Confusion
lifts, and their history follows them. The ** the guide explains stays where a name offers a choice.

**Built to Last, read line by line.** Three things were wrong, now fixed: the landing page's
tab title said 4 weeks; week 8's days said "heavy" and "light" when they hold one test and no
light lift; and week 8's test said 5-8 reps while its text says as many good reps as you can,
so it now says 5+. Every other name, day, set, note and guide line matched.

## Phase 6: the other pages, twin workouts and menu labels

Approved by the owner 2026-12-27, from a report on every workout page. A browser opened all
1,016 flagship screens, at every level: each showed the lifts, title and count its data holds.

**The 33 pages outside the flagships.** They have one version, so these change for everyone.
Where a day does extra work, the title now says so; the lift stays.

| Page | Was | Now |
|---|---|---|
| Bro split, day 6 | "& Abs", no ab lift | Shoulders & Calves |
| Shoulders / biceps / forearms pump, W2 | "Forearms", none direct | Shoulders/Biceps, as W3 is named |
| Legacy prep, day 6 | Hamstrings & Quads | Hamstrings & Calves |
| Eleven days with abs or wrist work left out | not in the title | named in the title |
| Split 3 leg pump | calves left out | Quads/Hams/Glutes/Calves |
| Three shoulder days with a cable or bench row | a back lift | Cable Rear Delt Fly, Face Pulls, Incline Supported Barbell Face Pulls |
| Back & traps, Reverse Pyramid | pull-ups under Traps | under Back |
| Shoulders & light back, High Rep | supermans under Shoulders | under Back |
| Chest / shoulders / triceps pump, W2 and W8 | one lift listed twice | Flat Bench Cable Fly, Flat Dumbbell Press |

Kept: hammer and reverse curls on a "Legs & Forearms" day (both train the forearm), and the
curls on the strength program's Power / Posterior day.

**Twin workouts (Revised only).** Eight pairs matched, sets and all. Splits 2, 3 and 6 of
Kitchen Sink now have their own leg lifts at the same stations with the same sets, and Mike
Cross Split 3's Back week 2 rows a barbell, as its other weeks do. Every main lift in
Kitchen Sink is unchanged. Three more Mike Cross pairs had the same lifts with different sets;
the owner asked for those too (2026-12-27). In week 2, Split 2's Back takes a DB incline row and
a single arm DB row, Split 2's Legs a barbell squat and DB RDL, and Split 3's Legs a barbell
squat and quad extension, sets as before. The new test found a fourth, which only a
back-off set had hidden: Split 4's Legs weeks 3 and 4 now do box step-ups, not walking lunges. `ownLegDay()` in `ks-revision.js` holds them.

**Menu labels.** Strength & Supersets Legs, two Project Muscle Confusion leg days and one Mike
Cross subtitle named a muscle some weeks skip. Five leg days that train calves every
week now say so. A muscle trained only in some weeks is not a label. Mike Cross Split 4's Chest & Triceps had
one triceps lift in weeks 2-4; its last chest fly is now Rope Pushdowns, Revised only.

`tools/test-other-titles.js` and `tools/test-menu-tags.js` hold all of this in CI.
