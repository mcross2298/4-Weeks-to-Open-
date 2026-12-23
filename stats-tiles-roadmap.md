# Stats tiles — the weekly figures open

Opened 2026-12-23. One PR. Stats → Weekly Review showed four figures that did
nothing when tapped, with "a normal week" as a sentence underneath.

## Decisions on record (owner, 2026-12-23)

Chosen from mock-ups of the real page with the made-up athlete
(private artifact: https://claude.ai/artifact/HS829Cf3sESDHMDpq7HJmJ).

| Question | Answer |
|---|---|
| Which part of the app | Stats: the weekly figures open the sessions, lifts and PRs behind them. |
| Where "What moved it" goes | On the page, under the tiles. |
| By muscle or by lift | By muscle. |
| Week in progress | No bars until it ends: part of a week always reads low. |
| Colors | None that judge. The app shows figures and the athlete decides (Nov 23). |

## How it works

- `MC_RECAP.weekByMuscle(offset)` gives each muscle's sets and tonnage beside
  its share of the same normal weeks as `weekNormal()`, so the bars add up to
  the week's own difference. `tools/test-mc-normal.js` holds that.
- The sheets reuse `MC_RECOVERY_SHEET.open()`. A workout row opens that
  workout, a PR row that lift's history: two levels, the Nov 23 limit.
- `tools/check-sheets-open.js` measures all four sheets, dark and light.

## Status

- Built 2026-12-23.
