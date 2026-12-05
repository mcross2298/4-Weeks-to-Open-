# Seven-area refresh — roadmap

Opened 2026-12-05. The owner reviewed the "App Review: Next 7 Areas" artifact
(today's screens next to real-look prototypes) and chose: **build every item
the review marked Recommended**. Once all three phases have shipped, the
artifact is revised to show only the options still open.

## Decisions on record (owner, 2026-12-05)

- Build the 23 recommended items below, no more. Items the review left
  optional (Nutrition header labels and chart target line, Conditioning
  colour-by-type and time chips, moving Surprise Me, moving the Wrapped and
  History links, the Library equipment filter, Builder templates and week
  strip, search icons-only and recent searches) stay open.
- No filters were added on the Programs tab (`programs-tab-roadmap.md`); the
  two optional filters here stay unbuilt for the same reason until the owner
  asks.
- The app stays a logbook with suggestions: nothing here changes a program, a
  load or a day.

## Phase A — Nutrition and Conditioning (one PR)

1. **Nutrition: the log first.** `mc-macros.js` `render()` order becomes date
   strip, macro bar, nudge, food search, Recent & frequent, "Today's log" and
   the timeline, then the 7-day chart, planned meals and the cookbook card.
2. **Nutrition: fold every run of empty hours**, not only runs of 3+. The
   current hour is never folded, so its + stays one tap away.
3. **Nutrition: an empty planned-meals card is one line**, signed in or out.
4. **Conditioning: compact cards.** The description is clamped to one line
   and the card padding drops.
5. **Conditioning: each fact said once.** `conditioning-data.js` `tag` becomes
   the routine's type (Challenge, Circuit, Intervals…), since the chips already
   carry time and rounds. The owner's inline tag override still wins.
6. **Conditioning: "Last done".** `mc-cond.js` `decorate()` adds a "Last done"
   pill next to the PB from `mc_cond_log_v1`, and both pills sit in the card's
   chip row.

## Phase B — Program pages and Stats (one PR)

7. **Program landing: Continue on the current program.** When the landing's
   program is the active one and it has a schedule, the hero button reads
   "Continue · <day>" and opens the same deep link as the Programs tab's
   Continue button; the separate "Start" status strip is not shown.
8. **Program landing: one back control** (the `← Programs` link goes).
9. **Program landing: the facts row** comes from `mc-pm-data.js` `facts` and
   the tier pill goes.
10. **Stats: Consistency from the workout log** (`MC_LOG.readAllWorkouts()`).
11. **Stats: the standalone readiness grid goes** (the Muscle Map's Recovery
    view shows the same tiles).
12. **Stats: three views** — This week · Strength · Body — on a sticky switch.
13. **Stats: the PR list shows 5** and an "All N PRs" toggle.

## Phase C — Library, Build & Collections, Search (one PR)

14. **Library: the "Phase 8" badge and note go.**
15. **Library: muscle dots, not emoji**, on the filter chips.
16. **Library: base.css tokens** for the header, search bar and rows.
17. **Library: one-line rows** — name, then the variation count by the chevron.
18. **Builder: name, weeks and days first**; icon and colour fold into "Look".
19. **Builder: the weeks row fits a 390px phone.**
20. **Collections: the create form opens on demand**, not under the empty list.
21. **Search: conditioning routines are searched.**
22. **Search: your own lifts first**, with last and best, from the workout log.
23. **Search: a Sand theme** for the overlay.

## Gates expected to move

The visual, contrast and touch-target ratchets may move. Each phase runs the
local gates before its PR; any CI re-baseline goes through
`rebaseline-visual.yml`, never a job added to `pr.yml`.

## Status

- **Phase A** shipped in PR #511 (2026-12-05).
- **Phase B** shipped in PR #512 (2026-12-05).
- **Phase C** is the PR after #512. Notes for whoever
  touches it next:
  - The Library's star button no longer reaches over the exercise name: its
    negative inline margin covers only the 10px gap, now that the muscle emoji
    is gone.
  - Search builds "Your lifts" once per open of the overlay, not per
    keystroke, and drops any catalog row already listed as one of your lifts.
