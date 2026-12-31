# Bugs that got past the checks

Every bug found after it was merged gets a row here: what broke, the pull request that fixed it, and the check that now catches it. If no check can, the last column says `none:` and why.

`tools/check-escapes.js` holds this in CI. The named check must exist and must run in CI. A pull request that changes the app must add a row, or say in its description why not, on a line of its own:

    Escapes: none, because it adds a new screen

Say what broke, not how to break it. Security problems never go here: this file is public.

The 418 bugs fixed from October to December 2026, before this log, are in the total audit's own list.

| Id | What broke | Fixed in | Check |
|---|---|---|---|
| F-034 | Answering "How did that feel?" on a timed hold turned the last set from seconds into reps | #618 | `tools/test-mc-rehearsal.js` |
| F-027 | Notes written on two phones before a sync: one phone's were lost | #618 | `tools/test-mc-import-merge.js` |
| F-046 | "Describe what you ate" blamed the words when the service was down; the feature is hidden for now | #619 | `tools/check-tap-intent.js` |
| F-009 | Workout calories came out about 50% too high | #620 | `tools/test-coach-answers.js` |
| F-010 | "Add weight" was suggested from sets with nothing filled in (first half: the suggestion) | #620 | `tools/test-coach-answers.js` |
| F-031 | "Next exercise" turned into "Log set 1" under your finger | #621 | `tools/test-mc-rehearsal.js` |
| F-005 | High Set badge on lifts with 4 sets | #622 | `tools/test-badges.js` |
| F-006 | Low Rep badge on sets of 10 | #622 | `tools/test-badges.js` |
| F-007 | Mid Set badge on 5 sets | #622 | `tools/test-badges.js` |
| F-035 | Finishing with nothing ticked saved an empty workout | #623 | `tools/test-mc-rehearsal.js` |
| F-024 | A shared workout arrived without its supersets, drops, tempo and rest | #623 | `tools/test-mc-import-safety.js` |
| F-028 | After a Program Manager edit the set rows kept the old plan | #624 | `tools/test-mc-rehearsal.js` |
| F-029 | A renamed lift was saved under its old name | #624 | `tools/test-mc-rehearsal.js` |
| F-036 | Adding a drop set or cluster gave nothing to log it on | #624 | `tools/test-mc-rehearsal.js` |
| F-012 | A tempo badge showed only its first digit | #625 | `tools/test-mc-rehearsal.js` |
| F-013 | Undo sat off the screen after a swap to a long name | #625 | `tools/test-mc-rehearsal.js` |
| F-014 | A reordered day came back in another order | #625 | `tools/test-mc-rehearsal.js` |
| F-015 | The rest ran with no countdown on screen | #625 | `tools/test-mc-rehearsal.js` |
| F-017 | Nine lifts said "5 sets" where the plan has 4 | #625 | `tools/test-mc-rehearsal.js` |
| F-023 | The reorder bar covered "Log workout" | #625 | `tools/test-mc-rehearsal.js` |
| F-038 | One card showed two different weights | #625 | `tools/test-mc-rehearsal.js` |
| F-001 | Favorite foods vanished at the next open | #626 | `tools/test-mc-rehearsal.js` |
| F-045 | A deleted food came back from the other phone | #626 | `tools/test-mc-sync-merge.js` |
| F-011 | Recovery went up after more work | #627 | `tools/test-mc-readiness.js` |
| F-037 | Two screens disagreed on what is a record | #627 | `tools/test-mc-pr-scope.js` |
| F-040 | One workout after a long layoff brought the old streak back | #627 | `tools/test-mc-streak.js` |
| F-041 | A program's day count counted other programs | #627 | `tools/test-mc-rehearsal.js` |
| F-044 | Figures that said something they did not mean | #627 | `tools/test-mc-rehearsal.js` |
| F-025 | Quick Pump Full Body left out legs | #628 | `tools/test-mc-quick-pump-catalog.js` |
| F-039 | "Short on time?" rewrote the plan | #628 | `tools/test-mc-rehearsal.js` |
| F-033 | 25 wrong statements in the tour, summary and guides | #629 | `tools/check-docs-currency.js` |
