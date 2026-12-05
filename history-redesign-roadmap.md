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
