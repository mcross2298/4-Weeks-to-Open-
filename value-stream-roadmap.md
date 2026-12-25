# Value stream review: from a logged set to every screen

Opened 2026-12-25. One PR. The owner asked for the finance app's value stream
map and audit method, applied to training: follow each figure from the set it
starts as to every screen that shows it, replay it on made-up athletes, and fix
the engine rather than the screen. The map itself is a private artifact. No
real training figure belongs in this file, a commit or a PR.

## Decisions on record (owner, 2026-12-25)

| Question | Answer |
|---|---|
| Deliverable | Map, then fix the clear bugs; bring only judgment calls. |
| Data | Made-up athletes first, then a read-only look at the synced copy. |
| Focus | Next weight and reps; screens that agree; program and schedule; nothing gets lost. |
| "This week" | Monday to Sunday, everywhere. It restarts at 0 on Monday. |
| Next weight when the week's theme changes | Compare only with the last time at the same sets and reps. Never done: show the last weight as history, suggest nothing. |
| What one PR is | One per lift per workout. Stats and History call their count "weight PRs". |
| Rest days | Movable, but the program keeps its number of them. Where the program varies them by week, only the week in view changes. |
| Rest on Home | One rest day passes per calendar day. Only rest is ever passed, never a workout. |

## Fixed

| # | What happened | Now | Held by |
|---|---|---|---|
| 1 | Home counted the last 7 days; Stats and History counted from Monday. | `MC_RECAP.statsForWeek(0)` on all three. | `test-mc-normal.js` |
| 2 | A cluster set (5+5+6) counted 5 reps in History's volume and 16 in Stats. | 16 everywhere; the top set reads 6. | `test-mc-lift-history.js` |
| 3 | Reps climbing 8, 9, 10, 11 in an 8-12 range got a "Deload applied". | A stall is a run the newest session has not beaten. | `test-mc-suggest.js` |
| 4 | Light loads: "Deload applied" with the same weight. | The next step down, or no deload if that cuts over a quarter. | `test-mc-suggest.js` |
| 5 | Finishing missed day 2 after day 4 sent Home back to day 3. | `cursorAfter()`. | `test-mc-program-progress.js` |
| 6 | Two phones finishing different days kept one day. | `programProgress` merge. | `test-mc-sync-merge.js` |
| 7 | Auto-finish saved the workout but not its program day. | Both, and Undo takes both back. | `test-mc-auto.js` |
| 8 | One Undo tap over several saved sessions counted as several and paused auto-finish. | One tap is one Undo. | `test-mc-auto.js` |
| 9 | Saving an older session lost the sets of any lift trained since. | `MC_LOG.sessionOn()`. | `test-mc-auto.js` |
| 10 | Weeks holding a clock change started an hour off. | Calendar arithmetic. | `test-mc-normal.js` |
| 11 | A heavy week's load was suggested, and pre-filled, for a set of 15. | Each set stores its scheme (`sc`); `likeSessions()` and `lastLike()` compare like with like. | `test-mc-suggest.js` |
| 12 | Rest-day switches dropped a workout, left a day empty, or did nothing in a phased block. | `setRest()` moves them, per week (`weekRest`). | `test-mc-program-progress.js` |
| 13 | A reordered workout in mm, hv or ff was ticked on the day it was written for, so Home still owed it. | `dayOfAuthored()`. | `test-mc-program-day.js` |
| 14 | High-Volume's landing numbered weeks 2-4 by week 1's rest days. | `dayFor()`. | `test-mc-program-progress.js` |
| 15 | A lift page never banked the conditioning day owed before it: it read the raw schedule, which names no open days. | `defFromSchedule()`. | `test-mc-program-day.js` |
| 16 | Home stayed on a rest day until tapped. | `pastRest()`, derived on read. | `test-mc-program-progress.js` |
| 17 | Three sets over the old best counted as three PRs. | `MC_LOG.prLifts()`. | `test-mc-normal.js` |
| 18 | The Sunday check-in counted UTC days over 7 x 24 hours. | New York days, Monday to Sunday (`week.mjs`). **Needs a `weekly-checkin` redeploy.** | `test-mc-push-route.js` |
| 19 | An app update reloaded a running conditioning workout on all 11 pages (#554). | A page answers `MC_SESSION_LIVE()`; `mc-sw-update.js` and `mc-sync.js` wait for it. | `test-mc-cond-update-hold.js` |
| 20 | Sets logged on Strength & Supersets or a PMC split never marked the day trained: both pages open a workout in place, and the tracker quit when it saw no exercise and no day list. | The tracker waits on every page with the logger, and the streak, Stats and calendar also count days with saved sets. | `test-mc-trained-days.js` |
| 21 | Reordering a half-finished week relabelled the finished days, so Home and the program list showed a workout you had not done. | `reorderWeek()` keeps every finished day's workout, on a reset too, and the sheet locks those rows. | `test-mc-program-progress.js`, `test-mc-reorder-done.js` |
| 22 | A set you took back after a reload, or after the app was killed, came back: every page load used a new session id, so the untick never found the cloud's row. | One id per page per day, on every phone. | `test-mc-rehearsal.js`: `undo` |
| 23 | A phone left open uploaded its old copy over sets the other phone had just synced. | `mc-sync.js` writes a row only if it still carries the `updated_at` it last read; if not, it reads, merges and tries again. The goodbye upload is conditional too. | `test-mc-rehearsal.js`: `phones`, `test-mc-sync-runtime.js` |
| 24 | A tick taken back on bad signal still reached the cloud. | The set is queued first, and an untick removes the queued write. | `test-mc-rehearsal.js`: `offline` |
| 25 | Opening last night's page the next morning ticked last night's sets for today. | Sets from the cloud are filed under the day they were done, and finished cards do not come back. | `test-mc-rehearsal.js`: `undo` |
| 26 | Home offered "Resume last workout" for a workout just finished or discarded. | Finish and Discard mark the pointer dismissed, so the other phone's older copy cannot bring it back. | `test-mc-rehearsal.js`: `undo`, `discard` |
| 27 | A discarded workout came back from the synced copy, kept its day in the streak, and never offered the restore its dialog promised. | Discard records an untick per set, takes the day mark back (`MC_LOG.markDay()`), and saves its restore copy. | `test-mc-rehearsal.js`: `discard`, `test-mc-sync-merge.js` |
| 28 | A workout picked up on a second phone showed nothing ticked, and Finish there saved only that phone's sets. | Synced sets of today paint their rows. | `test-mc-rehearsal.js`: `pickup` |
| 29 | Start and Continue on The Modality Matrix and the Hypertrophy Block opened the landing page, which has no workout. | `MC_PM_DATA.dayHref()`: a day with its own page opens there. | `test-mc-rehearsal.js`: `start` |
| 30 | The Modality Matrix's conditioning day opened an empty card with no way on. | The card's contents show. | `test-mc-rehearsal.js`: `conditioning` |
| 31 | A phone still showed the morning's news in the evening (one sync reload per visit), and reloaded for nothing when the same data came back in another key order. | At most one reload a minute, and only for data that differs. | `test-mc-sync-runtime.js` |
| 32 | After Finish, the finished cards left an "in progress" entry on the calendar. | Only work done since Finish counts as in progress. | `test-mc-rehearsal.js`: `undo` |
| 33 | In light, a finished workout's title, the calendar's days and the resume banner were close to invisible; about 40 more lines, dark and light, were under 4.5:1. | Fixed on 12 screens, and held at zero with training data loaded. | `check-readable.js` |
| 34 | The update and offline banners took their place once, so week tabs that pinned on a scroll ended up under them (issue #557). | They follow whatever is pinned at the top. | `test-mc-overlay-stack.js` |

Rows 22-33 came from the full rehearsal (2026-12-25): a made-up athlete's week on
real pages, on one and two phones, with a stand-in cloud under the app's own sync.

## Rules to know before touching this

- A set entry may carry `sc`, the prescription text it was logged under.
  Compare it through `MC_LOG.schemeKey()`. A session without one (before this
  PR) still matches any scheme.
- A lift keeps its newest five sessions plus the newest of each other scheme,
  eight at most (`MC_LOG.keepSessions()`). Never cap that list with `slice`.
- Never read `rec.rest` for a week: ask `restForWeek()`. Never turn a page's
  slot into a day number by arithmetic: ask `dayFor()` or `dayOfAuthored()`.
- A page that runs its own clock defines `window.MC_SESSION_LIVE()`, true from
  the first start until it is reset. Where progress is saved between visits,
  old progress alone must not count, or the page would never update. It also sets
  `MC_SESSION_KEEPS` (`'all'` or `'steps'`) if a reload brings anything back:
  the update banner uses it to ask before a reload, and to say what it costs.
- Which days count as trained is `MC_LOG.trainedDays(marks)`: the marks, days
  with saved sets, and finished workouts. Never read `mc_activity.days` alone.
- On a screen under 740px tall the streak strip sits below the day card, so
  Start stays above the nav (`check-home-hero.js`; the fixture has a streak now).
- `currentDayFrom()` may be past the stored `cursor`, because rest passes on
  read. Code that asks "did finishing day N move the place" compares `cursor`.
- `workout_logs.session_id` is `<page>|<day>` and the same on every phone. Never
  make it per load: undo and discard find their rows by it.
- Never upsert to `user_sync` without the row's `updated_at` as a condition
  (`putRow()`). Nothing on the server may rewrite that column.
- Link to a program day through `MC_PM_DATA.dayHref()`, never `href + '?day='`.
- `tools/fake-cloud.js` serves the app's scripts with a `.localhost` name in place
  of the live project's, so no test can reach the real database.

## Known and left

- Deleting a workout from History removes it there and in Stats, but its sets stay
  in the set log, so the day still counts in the streak and stays finished in the
  program. Whether a delete should undo the day is the owner's call.

- In a themed block the feature lifts change scheme every week, so most show no
  suggested load until a scheme comes round again. That is the decision above.
- Dumbbell volume counts one hand, and bodyweight sets add nothing to volume.
- Readiness reads each muscle's latest session only.
- `weeklyStats()` stays a trailing 7 days: only the macro calculator's activity
  level reads it.
- `ops_state`'s program day (`phase22`) reads the stored cursor, so it can say
  a rest day after Home has moved on.

## Not tested

- iOS Safari; two real phones; the deployed `weekly-checkin`.
