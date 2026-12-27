# High-Volume Training Template revision

Owner approval: 2026-12-26, through questions asked one round at a time instead
of a mockup ("Build it, then merge when green"). Same rule as the other three
programs: **fixes are permanent, updates can be switched off**, by the owner
only (PM Mode > Program Versions). Findings: CI-HV-001 to 008, CI-ALL-001.

The program exactly as it was is kept at
`docs/claude/originals/high-volume-original.js`. Nothing loads it.

## What this program is for (owner)

"It is higher volume and short rest. No workout should exceed 90 mins with
optimal range in 75 min mark." The rest times and week 3's sets follow from that.

## Decisions on record

- Rest: "Barbell at 90 secs, 75 for supersets, 60 sec for the rest". Supersets
  take 10 seconds between the two lifts. Week 4 was already at 60.
- Week 3: five sets on the first two lifts, four after. Week 2: no lift over five.
- The five heavy barbell lifts start at 15 reps. Machines, cables and dumbbells
  keep the 20s and 25s.
- Sets still peak in week 4 (161, 212, 200, 238, drop sets counted; 207 and 190 before the
  building drops of 2026-12-27). No deload.
- **Kept, after being offered a change:** cluster cards say nothing about
  lowering the weight; bodyweight calf raises stay bodyweight.

## Fixes, in both versions

| ID | Change |
|---|---|
| CI-HV-003 | Week 4 circuits are one card: 8 moves back to back, then one 2-minute rest. Eight cards had each timed their own rest |
| CI-HV-006 | Two supersets asked for "the same dumbbells" on a fly or raise and a press; they say two pairs |
| CI-HV-005 | Week 1 Shoulders: the second of four overhead presses is a Machine Rear Delt Fly |
| found on read | Week 2 Back: DB Row (Slight Incline) beside DB Row (Incline) becomes a DB Lat-Focus Pullover |

## Updates, in Revised only

| ID | Change |
|---|---|
| CI-HV-001 | Squat, bench, incline bench, overhead press and row: 15 reps down to 8, same sets |
| CI-HV-008 | A DB Romanian Deadlift on every leg day, for Leg Press (week 1), Walking Lunges (week 2) and Hack Squat (week 3) |
| CI-HV-004 | Full Body circuit: the second kettlebell swing becomes a DB Bent-Over Row, Spider Crawl a DB Lateral Raise |
| CI-HV-007 | Weeks 2 and 3 trimmed to the set counts above |
| owner | The rest times above |
| CI-ALL-001 | A warm-up on every training day |
| E1, C1 | Drops that build and a stretch finish (`ironclad-roadmap.md`, 2026-12-27) |

How it is built:

- `hv-revision.js` (`MC_HV_REVISION`) lies over `WEEKS` at load, in Revised only.
- `tools/gen-schedules.js` runs it too, so Home shows the program athletes train.
- A circuit uses the superset card, so `mc-superset-hop.js` moves the athlete on.
- The pullover's name matters: the catalog counts "DB Pullover" as chest.

`tools/test-hv-data.js` holds all of it, and fails if any workout passes 90
minutes by its estimate (3 seconds a rep, 2 minutes to set up each station, the
prescribed rest, 7 minutes of warm-up). The estimate is a model, not a measurement.
