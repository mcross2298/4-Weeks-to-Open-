# Full-screen exercise view — roadmap

Opened 2026-12-03. Design record: `exercise-fullscreen.dc.html` (first-round
comps, superseded) and the design canvas "Full-screen exercise view — design
directions" (Hybrid, Rest Takeover, live demo).

## Objective

While working out, the exercise being performed takes the whole screen
instead of a compact card in a scrolling list. The list stays as the
overview; the full-screen view is where sets are logged.

## Decisions on record (owner, 2026-12-03)

1. **Entry:** tap an exercise in today's list. Nothing opens full-screen on
   its own at page load or on a session restore.
2. **Bottom nav hidden** while the full-screen view is open. A thin top bar
   keeps Leave (✕), position and progress; the session toolbar (elapsed,
   rest, End workout) stays above it.
3. **Base layout: Hybrid** — every set of the lift is visible (the real
   logger rows, enlarged), plus one pinned **Log** button in the thumb zone
   that logs the next open set as shown. A row is tapped only to change it.
4. **Supersets / tri-sets keep today's grouped card** (header, movements
   stacked A / B / C with their own rows), shown inside the full-screen
   shell. The Block Pager direction is dropped.
5. **Always on.** No compact-card setting.
6. **Guided mode is retired.** Full-screen replaces it (one exercise at a
   time, auto-advance, rest front and centre).
7. **Rest Takeover** (the screen becomes the rest countdown + what's next)
   is phase 2.
8. **Look: B · Tonal Bands** (picked from the borderless designs and the
   live demo, same day). No outline anywhere in the view: the card dissolves
   into the ground, the set the athlete owes sits in a band a step lighter
   (in a superset / tri-set, the whole leg that set belongs to), the weight
   and reps fields are solid fills, a logged set is a green tint with a
   filled ✓. The list keeps its cards. Open Field (dividers only) and Hero
   Set (one giant set with steppers) were not picked.
9. **No cards anywhere, and ✕ folds the exercise** (owner, same day, from
   the "leaving full screen" options page). The Tonal Bands look covers the
   whole workout page: every exercise is a full-width row with no outline,
   the day container loses its frame and rail, and an exercise opened in
   the list wears the same bands as full screen. ✕ and Back fold the
   exercise back to its row, edged in gold until finished; a row tap opens
   full screen at the next set. Ticking from the list stays possible: the
   ⌄ at a row's end opens the exercise in place, and a full-width
   ⌃ Collapse at its foot folds it back (the owner asked for the mirror
   of ⌄ where the thumb is after logging).

## Constraints

- Same engines and stores: `mc_setlog_v1` ticks through `mc-setlog.js`'s own
  ✓ buttons, ghosts, the one `TMR` rest timer, `planFor()`. Only layout
  changes. Nothing changes a program, a load or a day.
- The real card is promoted **in place** (`position: fixed`), never moved,
  because `mc-setlog.js` walks siblings (`nextTopUnit()`) to find the next
  exercise.
- New fixed layers join `base.css`'s z scale (`--z-focus`, `--z-focus-card`,
  between the session bar and the rest timer).
- History follows `mc-sheet.js`'s contract: push on open, mark spent on an
  on-screen close, Back closes, a reload spends the entry.
- No polling at rest: the view polls only while it is open.
- 48px controls, 8px spacing.

## Phases

- **F1 — full-screen shell + retire guided mode** (this PR).
  `mc-focus.js` (`window.MC_FOCUS`), loaded from `mc-setlog.js`'s tail in
  place of `mc-guided.js`. Top bar (✕, "n / N", exercise name, one segment
  per exercise), the active unit promoted full-screen with enlarged rows,
  bottom actions (Prev · Log next set · Next). Follows `mc-setlog.js`'s
  auto-advance; closes when the unit is closed or the day is done.
  `mc-guided.js` deleted with its loader, its `check-journey.js` subsystem
  pass (replaced by a full-screen pass), and its module-list entries.
  Quick Tour updated.
- **F1b — Tonal Bands** (this PR, decision 8). CSS only, scoped to
  `body.mcf-on .mcf-cur`, plus `markBand()` in `mc-focus.js`, which puts
  `.mcf-now` on the owed set's row and `.mcf-band-leg` on its leg in a
  group, re-checked on every paint. Colours are three overlays
  (`--mcf-band`, `--mcf-fill`, `--mcf-fill-2`) redefined for the light
  theme, so both themes share one set of rules.
- **F1c — No cards; ✕ folds** (this PR, decision 9). The look moved from
  `mc-focus.js` into `mc-setlog.css`, which is in the head of exactly the
  79 logger pages, so the list paints borderless with no flash and the list
  and full screen share one set of rules. Rows bleed to the screen edges
  with `width:100vw; margin-left:calc(50% - 50vw)` under 640px (both page
  shapes: units 16px in, and units 29px in inside a `.day-card`).
  `MCSetlogUtil.closeUnit` is exported for ✕; `MC_FOCUS.close()` (gates,
  other modules) still leaves the card open. The strip's chevron is the
  48px ⌄ zone.
- **F2 — Rest Takeover** (owner go-ahead 2026-12-03, after #486 merged).
  While the view is open and a rest runs, everything below the top bar is
  the rest: the `TMR` countdown large (it scales with the screen's height,
  56–96px), a progress bar, −15s / +15s, an **Up next** panel (the set owed
  in this exercise with its weight × reps, the movement's letter and name in
  a group, or the next exercise's first set), **Skip rest** in the Log
  button's place and **Show sets**. It keeps no clock: every figure is read
  from `TMR`, ±15s is `TMR.adjust()`, Skip is `TMR.stop()`, and the end of a
  rest is `TMR`'s own (it reads "Go / Rest is over" in green, and `TMR`
  ends it 4 s later). While it shows, the Log row, `#timerFloat` and Video
  view (`#timerVideo`) step aside. **Show sets** lifts it for *that* rest
  only, keyed by `TMR.startTime`, so leaving and reopening the exercise
  mid-rest keeps the sets up and the next rest takes the screen again.
  A rest that starts in the list does not open full screen; opening full
  screen while one runs shows the takeover. On a 320×568 phone the column
  scrolls rather than squeezes (rows never shrink; it is centred with
  `margin:auto`, not `justify-content:center`, which clips the top).
  Gates: `check-journey.js`'s full-screen pass now requires the takeover
  when a tick starts a rest, its buttons ≥ 48px and on top, +15s moving
  `TMR`, and Skip handing the Log button back (proven to fail with the
  takeover disabled, on both row shapes). `check-tap-intent.js`'s CLOSE pass
  and `test-mc-session-durability.js`'s ADJUST step reach the card's own
  controls through Show sets, which is the athlete's path mid-rest.
- **F3 — field check.** Drive every card engine full-screen (grouped cards,
  frequency `.ex-item` rows, swaps, + Set / Skip), light theme, 320 px.
  **Shipped (2026-12-03).** Every logger page was driven in dark at 390 px
  and light at 320 px: open each unit full screen, log through it (supersets
  until the round rest starts), and check for sideways overflow, a control
  under 48 px, a control covered at its centre, and page errors. 874 units in
  140 groups. Two defects, both fixed:
  1. **A first-run tip covered the ✓ column** (pmc-workout at 320, the
     `mc-hints.js` card-menu tip), so the first tap on a set was swallowed.
     Full screen now hides `.mc-hint`; the tip shows again after close.
  2. **Light theme drew every set field, ✓ and action as a grey outline
     around a near-clear tint** (73 of 73 light runs that reached rows).
     `mc-light.css`'s `html[data-theme="light"] .mcl-*` rules outrank the
     body-scoped Tonal Bands rules in `mc-setlog.css`, so the bands never
     applied on the cream ground. `mc-setlog.css` now restates the fills one
     step more specific; `mc-light.css` keeps its text colours. Light contrast
     fell on four pages (legacy-prep 9 → 0, mc-s2-chest-bis 6 → 0,
     mc-s2-legs2 3 → 0, mc-s4-bis-tris 3 → 0), and their budgets were
     lowered by hand.
  Pages with no logger rows, by design: the cat-gainz and cat-pmc hubs,
  History (`workout-logs`) and `mc-cardio`. cat-strength's day rows are on
  its Program list tab, so a probe has to open that tab first; once it does,
  the page is clean in both modes.

Multi-phase rule: an `AskUserQuestion` check-in between phases.
