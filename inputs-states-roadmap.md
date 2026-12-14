# Inputs and states (Beyond the fixes, D4)

Owner direction: "Beyond the fixes" design-first plan, phase D4, started after
D3 merged (#543, 2026-12-14: "If D3 is green you merge it then start D4").
The plan's MC Training items for D4: reject input that isn't a number, catch a
weight that is plainly a typo, and give the empty, offline and not-found
states a real answer.

## What the code already did (checked before writing any)

Most of D4's MC list was closed by the fleet audit's phase 7, so it was
verified rather than rebuilt:

- **Weight range** — `checkWeight()` in `mc-setlog.js` refuses a negative
  weight and one over `MAX_SET_LB` (B-TAP-500, `tools/test-mc-setlog-plan.js`).
- **Conditioning results** — the Log result time is parsed by `parseTime()`
  and a bad value is refused (B-TAP-003, `tools/test-mc-numeric-guards.js`).
- **Offline** — a scheduled program day shows whether it is available offline
  (`#dayOffline`, B-TOUR-007).
- **Not found** — `workout-detail.html` with an unknown id says "Session not
  found" instead of a blank page.

## What was missing, and what D4.1 adds (`mc-setlog.js`)

1. **A weight that isn't a number.** A number box the browser could not parse
   (`validity.badInput`, e.g. "1e"; iOS can produce it from letters) used to
   read as empty and log a set with no weight. It is refused: "That weight
   isn't a number."
2. **Reps.** Nothing checked them. `checkReps()` takes a whole number, or a
   cluster written `3+3+3`, up to `MAX_SET_REPS` (200). Negative, decimal or
   larger values are refused with a reason; an unparseable reps box is
   refused like the weight.
3. **"Did you mean?"** `weightOutlier(w, best)` compares the typed weight with
   `bestBefore()`, the heaviest earlier set **of this lift on any page** (the
   same lift-scoped rule as the PR check, `tools/test-mc-pr-scope.js`).
   - More than 2.5× the best: suggest the typed value ÷10 or ÷100 if that
     lands within 0.5–1.5× the best, otherwise the best itself.
   - Under a quarter of a best of 20 lb or more: suggest ×10 if that lands
     in range, otherwise ask with no suggestion.
   - No history: only a weight over 1000 lb asks.
   - The question is `MC_SHEET.confirm()`, not an OS dialog. **Log &lt;w&gt; lb**
     logs it and the row remembers the answer for that value; **Use &lt;s&gt; lb**
     fills in the suggestion and logs nothing, so the athlete sees the number
     before ticking. AMRAP rows are not asked.

## Decisions

- **Ask, never correct silently.** The app is a logbook (Home plan's
  standing decision): a suggestion is offered, the athlete chooses.
- **One question per value.** Answering "Log it" once is not asked again for
  the same number on that row.
- **No new store.** The answer lives on the row's `data-mcl-outlier-ok`.

## Gates

- `tools/test-mc-setlog-plan.js` — the reps rules, the badInput refusals, the
  outlier cases and the order of checks inside `onCheck`.
- Browser gates that tick sets were re-run with the change: PR scope, journey,
  session durability (both halves), crash journal, journal midnight,
  exercise identity, overlay stack, set-log concurrency, tap intent, set rows
  and the flagship scenarios.
