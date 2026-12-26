# The Modality Matrix revision

Owner approval: 2026-12-26, through questions ("Build it, then merge when
green"). Same rule as the other four programs: **fixes are permanent, updates
can be switched off**, by the owner only (PM Mode > Program Versions).

The program exactly as it was is kept at
`docs/claude/originals/modality-matrix-original.js`. Nothing loads it.

## What this program is for (owner)

"We need to establish the purpose of the program rather than changing." The
answer: **Build, Load, Finish.** Dumbbells build muscle and control, barbells
turn it into strength, cables push volume and conditioning. All three phases had
run nearly the same sets and reps.

## Decisions on record

- 75-minute target, 90 maximum.
- First two barbell lifts rest 2 minutes. Week 4's 5×20 on a bar becomes 5×12.
- AMRAP burnouts stay on supersets and come off Phase 2's barbell lifts.
- Phase 1's numbers do not change.
- Week 15 stays the only lighter week.
- **Kept, after being offered a change:** Squat day, Overhead Press day, the
  tri-set order, Phase 3's Legs day. Do not raise these as fixes again.

## Fixes, in both versions

| ID | Change |
|---|---|
| found on read | Week 3 push press: drive up fast, lower for 4 seconds. The card had asked for a slow tempo on an explosive lift |
| CI-MM-010 | "Superman Hold, AMRAP reps" is a Superman with a 2-second hold each rep |
| CI-MM-007 | Stated time was 60–75 minutes; it says 75–90, or 70–85 in Phase 3 |
| found on read | Week 5 notes in Phases 1 and 2 told lifts 2 and 8 to pair. They run alone (Phase 1 approved and fixed right after the first merge) |
| found on build | Lift 3 in week 5 runs alone but had no rest timer; it uses the rest of its group |

## Updates, in Revised only

| ID | Change |
|---|---|
| CI-MM-003, purpose | Reps and rests by phase, in `mm-revision.js` |
| CI-MM-010 | Squat day's jump squats become bodyweight squats |
| CI-MM-004 | Cluster cards say to lower the weight enough to get every rep |
| CI-ALL-001 | A warm-up on every training day |
| owner | The Matrix grid on the program page (`mm-matrix.js`) |
| owner | Signature lifts: a press, row, squat and shoulder press whose cards name the last phase's lift and your best set on it |

How it is built:

- `MC_MM_REVISION` lies over `mm-data.js` in `MM.init()`, before saved edits.
- `tools/gen-schedules.js` runs it too, so Home shows the program athletes train.
- The grid and the signature line only read stores that already exist.

`tools/test-mm-data.js` holds all of it, and fails if a workout passes 90 minutes
by its estimate (3 seconds a rep or the tempo, 2 minutes a station, the
prescribed rest, 7 minutes of warm-up). A model, not a measurement.
