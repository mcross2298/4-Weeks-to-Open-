# History redesign — Active program + Standalone

Opened 2026-12-05. The owner asked for a review of the History tab
(`workout-logs.html`), five improvements, and an interview. This file records
the findings, the owner's decisions and the phases. Per CLAUDE.md's planning
rule, this entry authorizes implementation; the owner confirms between phases.

## What the review found

1. **A card names the program, not the split.** `mc-finish.js` saves
   `document.title` as `workoutName`. On a page holding a whole program
   (`mm-p1`, `cat-strength`, `hv-block`, the KS / STNDR engines) that title is
   the program, so every card read "The Modality Matrix — Phase 1", with the
   same name repeated in its chip.
2. **No dates.** A card showed only a time ("6:00 PM"), and nothing grouped
   the list by day or week.
3. **Program progress was wrong.** The Programs tab divided distinct trained
   dates by `splits.length`, so 8 Modality Matrix sessions read
   "3 completed of 3 · 100% ✓ Completed" on a 15-week block.
4. **There was no idea of the program being run.** `mc_active_prog` exists,
   and the logger and theme read it, but History did not.
5. **Low-information set preview.** The first four sets, often one lift three
   times, then "+8 more sets".

Also: delete was long-press only, and "Clear all workout logs" sat at the foot
of the list.

## Decisions on record (owner, 2026-12-05)

| # | Decision |
|---|---|
| D1 | Workouts not from the active program go to **Standalone**, titled by the split, with a small program chip. |
| D2 | **One view, no tabs.** Active program on top, Standalone below. The Programs tab is retired. |
| D3 | The Active section opens with a **progress header** from the program's real schedule (week, day, bar, next day), then its sessions. |
| D4 | Old entries need no inference: the owner cleared the log. An entry with no saved split shows its saved name, cleaned of known prefixes. |
| D5 | A card shows **one line per exercise with its best set** and a PR mark. |
| D6 | **Week headers** ("This week", "Last week", "Nov 24–30") **and the date on each card.** |
| D7 | With no active program, or none trained yet, show a **prompt card**. |
| D8 | Also: a visible **⋯ Delete** on each card (long-press stays), **Clear all** moved out of the list, and **filter chips** above Standalone. |

## Phases

- **H1 — save the split at Finish.** `MC_LOG.splitOf()` in `mc-log-read.js`
  resolves the split: the schedule day's title when the page reports its open
  day (`MC_PROGRAM_DAY`), else the open `.day-card .day-session`, else none.
  `mc-finish.js` stores `split` (plus `prog`/`week`/`day` when known) on the
  entry; `mc-summary.js` stores it on the live daily entry so `mc-auto.js`'s
  automatic finish carries it too. `MC_LOG.splitTitle(entry)` is the one
  display reader. Extra fields ride along in sync and the archive (R7).
- **H2 — rebuild History.** One view per D1–D8, reading `mc_active_prog` and
  `mc-program-progress.js` for the header.
- **H3 — Clear all moves to Settings; CI green.** (Quick Tour copy moved
  into H2.)

## H1 shipped (2026-12-05)

- Checked by finishing a real session on 9 pages: `mm-p1` → Chest (mm, week
  1, day 1), `cat-strength` → Chest (ss, week 1, day 2), `hv-block` → Chest,
  `weeks-to-open` → Back & Biceps, `kitchen-sink-s3` → Chest & Arms,
  `iron-engine` → Push Day. A single-day page saves no `split` and shows its
  cleaned title ("PMC – Back" → "Back").
- **`splitTitle()`'s prefix rule is shape-based, not a list of codes.** The
  first draft named each program's all-caps code, and `build-market.py
  --check` failed on it: a licensed code in a shared module ships in the
  Rolodex build. It strips any 2–6-letter all-caps prefix now.

## H2 shipped (2026-12-05)

- One view, built by `renderHistory()`; the Sessions/Programs tabs and
  `mc_ui_history_tab_v1` are gone. `isActiveProg()` matches a flagship id or
  a custom/published program's `cprog-<id>`.
- **The header reads `mc-program-progress.js`** (now loaded on History) —
  `currentDay()`, `dayInfo()`, `stats()` — the same day model Home's hero uses.
  It shows only days banked by a Finish on a page that reports its day, so the
  made-up athlete (`tools/fixture-athlete.js`, which has no progress record)
  reads "0 of 90". That is the fixture's gap, not the header's.
- Clicks, Enter, the ⋯ menu (`MC_SHEET.choose`) and long-press are delegated
  from `document`; cards carry `data-idx` rather than inline `onclick`.
- A card whose title fell back to the program's own name drops the chip that
  would repeat it.
- The fixture's workouts carry `split`, as a Finish saves it now.
- Light theme: the selected filter chip measured 4.18:1 with the accent ink;
  it uses `#5f4b12` (6.92:1).
- **The Quick Tour moved into H2 from H3**, because the tabs it described no
  longer exist (Documentation currency rule).

## H3 shipped (2026-12-05)

- **Clear workout history** is a row in Settings → Account & data
  (`#wsClearLogs`), with the in-app confirm naming how many workouts go. It
  clears the same two stores History's button did: `MC_LOG.clearWorkouts()`
  (recorded, so a sync cannot restore them) and `mc_daily_v1`. It acts at
  once, like Notifications, rather than waiting for Save changes.
- History's foot keeps a 48px "Clear all history in Settings →" row, so the
  old place still says where it went.

---

## Round 2 — "would strengthen History further" (owner, 2026-12-05)

The owner asked what would strengthen History further, chose five of the six
proposal sections (getting stronger; like-for-like comparisons; a page per
lift; program-level figures; UX) and left out the third (effort rating,
session note, bodyweight ratio). Mock-ups of every screen were approved before
any code. Owner rule for this round: open each phase's PR when it is done and
merge it once CI is green.

### Decisions on record (owner, 2026-12-05)

| # | Decision |
|---|---|
| D9 | Each lift is compared with the **same program day** last time (Week 3 Chest vs Week 2 Chest), falling back to the last time the lift was done. |
| D10 | Three named PRs: **heaviest weight**, **most reps at a weight**, **most total volume** (weight x reps for the lift in one workout). No estimated-max PR. |
| D11 | Delete from the ⋯ menu happens **at once, with an Undo bar**, not a confirm. |
| D12 | This week and last week stay open; **older weeks fold** to one line. |
| D13 | The trend is a full chart on a **lift's own page**, plus a small ↑ → ↓ beside each lift on History cards. |
| D14 | Weekly sets per muscle and planned-vs-done sit in a **row of the Active program header**; tap for detail. |

### Phases

- **H4 — the cards.** Arrows and comparison figures, named PRs, the "vs" chip,
  week summaries with a Deload mark, folded older weeks, delete with Undo.
- **H5 — a lift's own page.** Estimated-max trend chart, best weight at 1/3/5/8/10/12
  reps, PR timeline, same-movement lifts.
- **H6 — the Active header row and the this-week sheet.** Sets per muscle,
  planned vs done.
- **H7 — search, date jump, share as image, end-of-block summary.**

The owner confirms between phases.

## H4 shipped (2026-12-05)

- **`mc-lift-history.js` (`MC_LIFT_HISTORY`) is the one comparison engine.**
  One chronological pass: for each workout and lift, the reference (same
  program day, by saved `prog`/`pageId` + `split`; else the last workout with
  the lift), the top-set direction, and the PRs. Pure, so
  `tools/test-mc-lift-history.js` drives it in Node.
- **A record needs an earlier workout to beat** (the in-session PR's G-03
  rule): a lift's first appearance is never a PR. Weight PR outranks Rep PR on
  the same lift; Volume PR can sit beside either, and the card shows the first.
  A set saved with the logger's own `pr` flag and no computed record still
  shows a plain "PR".
- **Direction is the top set**: heavier wins, then more reps at the same
  weight. An unchanged top set with different volume says so in lb.
- **Delete writes nothing until the Undo bar goes** (6 s), another delete
  starts, or the page is hidden. So Undo never has to take a record back out
  of the synced deletion store.
- Down arrows are amber, not red: a figure, not a verdict.
- The fixture's entries carry no `prog`/`week`, so the screenshots compare
  by page and split and the chip names a date, not "Week N".

## H5 shipped (2026-12-05)

- **`lift.html?name=<lift>`**, the lift's own page, read through
  `MC_LIFT_HISTORY.liftReport()` (pure, tested in Node with the H4 cases).
  Heaviest / most reps / best volume, an estimated-max chart (4 wk, 3 mo,
  1 yr, All; `MC_LOG.e1rm` from sets of 12 reps or fewer, its own cap), best
  weight at 1/3/5/8/10/12 reps or more, the PR timeline, every workout, and
  same-movement lifts (same catalog `muscle` and `movement`, logged at least
  once).
- **A record held twice is dated to the first time**, the date the PR
  timeline gives it. The first draft took the newest tie, so "Heaviest" and
  the Weight PR row named different days.
- **A rep PR names the set that set it** (`repSet` from `annotate()`), not the
  workout's top set.
- **Ways in:** each exercise row on a History card is a link (48px rows), and
  the existing progress sheet (`MCTrends`, from a finished workout, Stats,
  the card menu) gains "All of this lift's history →" — hidden on a page with
  the set logger, so it never pulls anyone out of a live session. A long-press
  on a row still deletes and does not also follow the link.
- A lift the catalog does not carry (the fixture's "Flat DB Press") shows no
  muscle/equipment line and no same-movement panel rather than a guessed one.

## H6 shipped (2026-12-05)

- **"This week" in the Active header**, under the progress bar: lift days
  done of the week's lift days, sets done of the listed sets, and the top four
  muscles by sets. Tapping it opens the this-week sheet: sets per muscle (bars)
  and each day's planned vs done. Both read
  `MC_LIFT_HISTORY.programWeek()` (pure, Node-tested): a lift day is a non-rest
  day with listed sets, and a workout counts when its saved `prog`, `week` and
  `day` match. A workout saved before H1 carries none of them and is not
  counted.
- **Changed from mock-up 3: muscles show done sets only, with no planned
  mark.** The schedule lists sets per day, not per muscle, so a per-muscle
  target would have been invented.
- **Planned sets are the schedule's listed, week-1 figure.** On a scheduled
  deload week the sheet says "listed" instead of "planned" and adds a note
  that a deload runs fewer, rather than inventing a deload count.
- Muscles come from `MC_MUSCLES.classify()`, which loads at the foot of the
  page, so History renders once more on `DOMContentLoaded` when it is there.
- **The bottom sheet stays dark in both themes** (already true before H6), so
  it now pins `--muted` to the dark step (ink-7, 5.03:1 on #111; light's
  ink-6 was 3.23:1). Its drag handle painted its 12px touch padding as a
  grey block; `background-clip:content-box` draws only the bar.

## H7 shipped (2026-12-05)

- **Search** (`MC_LIFT_HISTORY.search()`): every word must match. Lifts match
  on their own name and list workouts and best set, opening the lift page.
  Workouts match on split, saved name, program name (passed in by the page,
  since the entry does not carry it) or any lift in them, newest first, the
  newest 50 shown. The box sits outside `#logContent`, so a re-render never
  takes the focus out of it.
- **Jump to a date**: a native date input laid over a 48px calendar button,
  so the phone's own picker opens on every platform. It goes to the newest
  session on or before the day (the oldest when the date is before all of
  them), opens its folded week and outlines the card.
- **Share as image** from the ⋯ menu (now Open · Share as image · Delete):
  drawn on a canvas on the phone; the system share sheet takes the PNG where
  the browser can share files, else it downloads. Nothing is uploaded.
  `shareModel()` marks a lift PR exactly as the card does.
- **End-of-block summary** (`blockSummary()`): a phase of a phased program,
  or the whole block of one without phases, counts as finished once the day
  is past its last day or every lift day in it is banked. A "Block complete"
  row in the Active header opens it: lift days done (logged, or banked in the
  progress record), sets, PRs (one per lift per workout, as the cards mark
  them), volume from the first week to the last non-deload week, and each
  lift's estimated max, first two workouts against the last two (first
  against last for a lift done two or three times). Share this block, or see
  every workout in it (a list by the saved `prog` and `week`).
- **Changed from mock-up 4: no "Most-skipped" panel.** A finished workout
  saves the sets done, not the sets planned per lift, so a skip is not
  recorded anywhere a summary could read it.
- The summary opens in the bottom sheet, like H6's, rather than as its own
  screen.
