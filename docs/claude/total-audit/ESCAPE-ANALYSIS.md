# Why the checks passed while the app was broken

Phase 3B of the total audit. **418 bugs** that were on `main` and then fixed between 1 October and 30 December 2026, from all 323 commits in that window. One row each in `escapes.json`. 13 rows are kept in the private report. 23 faults in the checks themselves are listed apart and not counted.

## The ranking

| Reason the checks missed it | Bugs | Share | P0 and P1 |
|---|---:|---:|---:|
| A check existed but did not open this page, state, size or level, or did not compare this property | 212 | 51% | 79 |
| Nothing checked it | 75 | 18% | 27 |
| Each part passed alone; it broke only where two met | 61 | 15% | 30 |
| A budget, lock or test had recorded it as correct | 25 | 6% | 8 |
| The owner's rule had not been written as a check | 19 | 5% | 6 |
| The expected answer came from the app itself | 9 | 2% | 6 |
| Other (mostly a contrast limit of 3:1 instead of 4.5:1) | 9 | 2% | 0 |
| Only a real phone, network or GitHub shows it | 7 | 2% | 1 |
| The check was skipped or not wired in | 1 | 0% | 1 |

**How far to trust this.** The reasons come from reading each fix and the checks as they stood just before it; no old check was re-run. A second reviewer classified 40 random bugs without seeing these answers. They agreed that all 40 were real, gave the same main reason for 25, and matched on either a first or second reason for 34. They used "partial coverage" less often (9 against 16) and "recorded as correct" more often (6 against 3), so read the first row as somewhat too high and the fourth as too low. The top three hold in both readings.

## What was left out

| What the checks missed | Bugs |
|---|---:|
| Right screen, but this property was never compared | 95 |
| Right page, but never put in that state (sheet open, mid-workout, after a reload) | 88 |
| Nothing near it | 63 |
| Two features, devices or days meeting | 52 |
| The limit was too loose, or an allowance covered it | 37 |
| Other pages or programs only | 29 |
| Real network, iPhone, GitHub or live services | 17 |
| Midnight, clocks, long gaps, interruptions | 12 |
| Another level, style or week | 11 |
| The check read the code and never ran it | 7 |
| The other theme | 4 |
| Another screen size | 3 |

Few bugs were missed because of theme or size alone. Most light-theme and small-screen bugs had an earlier cause: the sheet was never opened, or the failure was already allowed.

## How long they lived

The commit where a bug entered could be traced for 317 of 418. Those lived a median of **130 days** and passed a median of **218 green deploys** before the fix; 256 passed more than 50. Many of the checks did not exist for all of that time. 101 could not be traced and are marked unknown.

## How they were found

| Found by | Bugs |
|---|---:|
| audit | 185 |
| agent review | 163 |
| test written for it | 30 |
| live qa | 14 |
| owner | 12 |
| unknown | 8 |
| field report | 6 |

Most commits do not say who found the bug, so "agent review" is often an inference. What is clear is that audits and reviews found most of them, and the standing checks on the live site found few.

## Checks that would have stopped the most

Each bug is counted once, under its best fit, so checks near the bottom would also catch some bugs listed above them. This is a count of past bugs, not a promise about future ones.

| Check | What it does | Where the right answer comes from | Bugs | P0 and P1 | Cost |
|---|---|---|---:|---:|---|
| G-H Mixed actions against a separate ledger | On one page of every page type, run hundreds of generated action sequences: tick, untick, type, add set, swap, undo, reorder, change week or style, reload, resume, hide, double tap, discard, delete, finish, train again. After each step compare every set, count, timer and resume offer with a ledger. | A ledger the test keeps itself from the actions it took | 56 | 39 | heavy browser |
| G-D Every stated fact is true | List every number, length, muscle, workout count, control name and description on Home, menus, previews, titles, guides and the tour, in every week and level. Fail when one does not match the approved program, the catalog, or a control really on screen. | A fact sheet counted from the owner's program sheets and catalog by a separate script | 36 | 0 | medium browser |
| G-E Readable in every state and look | With a trained athlete's data, open every page, every open workout, finished sets, and every sheet and pop-up in light, dark and all high-contrast looks. Fail any text, placeholder, icon or selected state below the standard, counting opacity and shapes, with no allowances. | The WCAG AA contrast figures | 32 | 0 | heavy browser |
| G-F Nothing covered, cut off or too small | Same screens and states at 320, 390 and tablet width, scrolled top and bottom, with every bar, banner, tip and sheet showing. Fail if a control is under 48px, off screen or covered at its center, if a bar overlaps text, or if text is under 13px or cut off. | The owner's 48px and 13px standards and the screen edges | 31 | 5 | heavy browser |
| G-Q No excused failures | Read every allowance, exemption, pass limit and expected value in all checks. Fail if any allowance is above zero, a limit is looser than the written standard, or an expected value does not name its outside source and approval. | WCAG and the owner's standards, published formulas, and owner approvals | 31 | 6 | cheap static |
| G-B Written training rules, every program | Run the owner's rules over every lift list in all programs, including licensed, bonus and conditioning ones: a day trains every muscle in its name and no other, no lift or near-copy twice, every week trains each required muscle, one station and one load per group, effort limits on heavy lifts, deload at least a third lighter, no preset weights, no internal tags. | A rule list the owner approved, plus a hand-made table of the muscle, station and type of each lift | 30 | 6 | cheap static |
| G-C Every card agrees with itself | On every card in every week and level, compare the set text with the note, badge, header, rest wording, timer length, number of set rows and row labels. Fail on any contradiction, any note about another lift, and any lift with no timer or no set row where one is due. | The set text on the owner's sheet, read by a separate parser, plus a table of which cue words fit which lift | 25 | 17 | medium browser |
| G-G Train every page to the end | On every workout and conditioning page, open every day, log every lift or run the clock out, and finish. Then read History, workout detail, Home, streak, calendar and the program day. Fail if anything is missing, misnamed or cannot be finished. | The test's own record of what it tapped, and the program sheet's lift list | 22 | 9 | heavy browser |
| G-I Two phones and a bad signal | Run the same action sequences on two phones, with dropped, delayed and refused requests, one slow clock, custom workouts and a second person signing in. When both are back online, both phones and the cloud must match the ledger. | The test's own ledger of actions from both phones | 21 | 17 | medium browser |
| G-M Full, damaged, old and impossible data | For every saved store and server upload, repeat its save, load and restore with storage full, a damaged entry, retired formats, over 200 workouts, an older backup, and impossible typed values. Fail if data is lost, a bad value is accepted, or no message appears. | The known data the test put in, and a written table of allowed values | 19 | 14 | medium browser |
| G-K Coach's worked answers | Feed at least 100 worked training histories (ranges, pyramids, clusters, missed sets, deloads, styles, conditioning) through the real pages. Compare every suggestion, record, streak, volume and max with the worked answer, and require all screens to show the same figure. | Answers worked out by hand and approved by the owner, plus published formulas | 17 | 12 | medium browser |
| G-N Real iPhone and real services | On a real installed iPhone against the live services after each release: sign in as each kind of account, receive and tap each notification with the app closed, lock and return mid-rest, confirm the screen stays on, save a backup, and read new problem reports. Fail on any wrong step. | A written script of what the owner should see at each step | 14 | 2 | heavy browser |
| G-J The clock | Repeat the core journeys with the time set to 23:58, after midnight, next morning, a clock-change week, hours in the background, a week offline and months later. Fail if a set, day, streak, reminder or 'today' label is wrong. | A hand-written calendar of which day each action belongs to | 12 | 4 | medium browser |
| G-L Every control does what it says | Tap every link, button and tab on every screen and sheet, then Back and Escape. Fail if it goes to the wrong place, does nothing, throws an error, loses unsaved work, or if a listed feature has no way to reach it. | A written map of each control, its destination and its effect | 12 | 1 | heavy browser |
| G-R Offline and update rehearsal | With the real installed app files, on every page type: go offline, use dead Wi-Fi, clear storage, and deliver an update while a workout, rest or conditioning clock runs. Fail if a page will not open, work is lost, or an offline or update message is wrong. | A written table of what must happen in each case, and the test's own ledger | 12 | 5 | heavy browser |
| G-A Every workout against the owner's sheet | Open every workout page in every version, level, style and week, on the phone screen and with the owner's saved edits applied. Read every lift's name, sets, reps, rest, tempo, note, badge and set-type color as drawn. Fail on any difference from the approved sheet, or on anything in the sheet that is not on screen. | Approved program sheets kept as a separate file, written and signed off by the owner, never exported from the app | 11 | 8 | heavy browser |
| G-P Is live what we shipped | After every merge and every hour, compare the live site and the Rolodex with the latest approved commit and an allowed file list, and confirm each scheduled job ran on time. Fail on a lag, an extra file or a missed run. | The approved commit, the allowed file list and the written timetable | 7 | 1 | cheap static |
| G-T Exercise answer key | For every lift name in the catalog and programs, compare the muscle, equipment, movement, history name and Replace choices the app gives with the key, including alternate spellings and names stored in finished sets. | An answer key for all lifts labelled by hand and approved by the owner | 7 | 3 | cheap static |
| G-S Every setting takes effect | Change each setting, reopen each page type and measure the result (text grows, spacing changes, max shows, notifications register). Fail if nothing changed or the setting reads on while it is not working. | A written table of each setting and its measurable effect | 5 | 0 | medium browser |

One more check is in the private report. Eight bugs would only have been stopped by a specific test.
