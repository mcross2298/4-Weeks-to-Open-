# Mike Cross' Favorite Splits revision

Owner approval: 2026-12-26, "Yes build it", after a findings-only review of
the program (IDs CI-MC-001 to 009, CI-ALL-001, CI-ALL-002) and a before/after
mockup of all 23 workouts. Only this program is approved. The other flagship
programs need their own approval, by finding ID.

## The rule that decides everything here

**Fixes are permanent. Updates can be switched off.** The owner: "A switch in
app. But we need that to only apply to actual updates not fixes. (Eg shoulder
work on leg days should never go back to original version that was an error)".
So the app's Original is the authored program plus the fixes.

The program exactly as it was, errors included, is kept at
`docs/claude/originals/mike-cross-original.js` (`mc-data.js` at `923d555`).
It is a record. Nothing loads it.

## Owner's training rules (decisions on record)

- Failure finishers stay. Volume stays high: nothing is cut to make room.
- Reps are exact. 5x5 is 5x5, never a range.
- Progression: hit every rep on every set, then go up next time.
- Walking lunges appear outside leg days only as unweighted finishers.
- Rest: heavy and low-rep 90 to 120 s, higher volume 60 to 75 s. Supersets:
  10 s between the lifts, then 90 to 120 s.
- Card labels stay as they are. The last superset of Split 2 Chest & Biceps
  stays: it is a failure finisher.

## Phase 1: fixes (first PR)

| ID | Change |
|---|---|
| CI-MC-001 | Split 2 Legs, weeks 3 and 4: the four shoulder lifts become leg work. Squat first and lunges last, as written |
| CI-MC-008 | Walking lunges leave Split 3 Back (weeks 3, 4). In Split 5 Pull week 2 they become Face Pull 3x20 |
| CI-MC-003 | Five week 1 cards that held two blocks of sets ("5x5 then 5x10") become two cards. All sets kept. The heavy card keeps its name, so its history carries on |
| CI-ALL-002 | Split 4 Legs week 2, squat 5x12: "Push to failure" removed from the cue |
| CI-MC-004, 005 | The Workout Summary is built from the open week, one row per lift. It was typed by hand from week 1, so weeks 2 to 4 listed other lifts and supersets counted once |

`tools/test-mc-splits-data.js` holds every one of them.

The hand-typed "Est. Time" went with the summary rows. `mc-summary.js`
overwrites those three totals on load, so no athlete ever saw it. The card also
uses the app's styled summary classes now (it had none, so its text ran
together), and Sets Done counts the sets ticked, as Session Complete does.

Correction to the review, found while building: the set logger already gave
the double cards the right number of rows and targets. What was wrong was the
summary's count and that the second block was drawn as drop rows.

## Phase 2: updates, behind the switch (second PR, stacked on the first)

| ID | Change |
|---|---|
| CI-MC-006 | Hamstring curls and calf raises added to the end of the leg days that lack them, weeks 2 to 4 |
| CI-MC-009 | Split 4 Legs weeks 3 and 4: squat 5x5, leg press 4x15 |
| CI-MC-007 | Ten supersets moved to one station |
| CI-MC-002 | Rest by the owner's rule above |
| CI-ALL-001 | A warm-up on every day. The four max-rep pull-up openers stay |

One Original / Revised switch for the program. Revised is the default. Logged
sets stay whichever way it is set. **It shipped on MC Home on 2026-12-26 and was
hidden the same day**: the owner did not want athletes to see two versions. It
is now PM Mode > Program Versions, for the owner's own workouts only; everyone
else always gets Revised, and no athlete-facing copy names a version.

How it is built:

- `MC_SPLIT_UPDATES` in `mc-data.js` holds the updates. `dayOf()` in
  `mc-engine.js` lays them over the fixed program in Revised only. **A fix is
  an edit to `MC_SPLITS`; an update never is.**
- Rest is a rule (`restFor()`), not a value on each card. 5x5: 120 s. Pyramids
  on big lifts: 90. Other big lifts, machines and cables: 75. Curls, raises,
  flyes, calves, shrugs, face pulls: 60. Supersets: 120 if either lift is 5x5,
  otherwise 90. Original keeps 60, and 120 after a superset.
- The 10 s between superset lifts was already there (`mc-superset-hop.js`).
- The choice is `mc_program_version_v1`, per program id, synced and backed up.
  Another program can use the same store once it is approved. The switch itself
  is `mc-program-version.js`, shared since Strength & Supersets took it up.
- A day already open changes the next time it is opened.

**Neither PR merges until the owner has looked at it.**
