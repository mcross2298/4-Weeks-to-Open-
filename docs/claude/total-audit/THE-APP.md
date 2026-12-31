# MC Training, explained

For Mike. What the app does today, at commit `7f84920c` (2026-12-30), including where it differs from what the app's own tour says.

**How this was made.** Every total and table is written by a script from `inventory.json`, which was itself read from the source and from tapping through the app. The words were written from the code that runs, not from earlier documents. Reading code shows what it is meant to do; Phase 4 is where each part is trained and proven. Lines marked **⚠** are leads from this pass, listed at the end.

## The numbers

| What | How many | How it was counted |
| --- | --- | --- |
| programs | 12 | MC_PM_DATA.programs.length in mc-pm-data.js |
| flagship programs | 7 | programs with tier 'flagship' |
| licensed programs | 5 | programs with any other tier |
| flagship training days at Expert | 119 | distinct program + split + day at level expert, as written, whatever the week |
| flagship workout versions, as written | 1,447 | versions whose style is 'written' (every level, week and the owner's Original) |
| flagship workout versions, training styles | 5,330 | versions whose style is not 'written' |
| flagship workout versions, all | 6,777 | versions.length |
| distinct flagship workouts, all | 6,211 | distinct lifts, order, sets, rest and notes over all versions, badges ignored |
| distinct flagship workouts, as written | 1,337 | the same over as-written versions |
| licensed workout lists | 252 | workout literals with at least one lift on the licensed pages |
| conditioning routines | 11 | routines in conditioning-data.js |
| conditioning reference moves | 26 | exercises in conditioning-data.js |
| exercises in the library | 582 | EXERCISES.length in exercise-catalog.js |
| distinct flagship lift names | 999 | distinct names over all versions, case ignored |
| distinct licensed lift names | 1,124 | distinct names on the licensed pages, case ignored |
| pages | 154 | git ls-files '*.html' at the root |
| pages an athlete can use | 145 | the same, less 2 design comps the deploy strips and 7 redirect stubs |
| addresses crawled | 167 | keys of crawl: every page, plus workout pages opened at a workout |
| kinds of control seen | 3,279 | control kinds over all addresses, the ones a first tap reveals included; the same button on two pages counts twice |
| controls seen | 6,091 | the same, counting each repeat of a kind |
| kinds of control tapped | 1,136 | kinds actually tapped; the rest were tapped on another page, take typing, are plain links in a list, or did not come back |
| distinct kinds of control | 793 | the same kind and label counted once over the whole app |
| JavaScript files | 140 | git ls-files '*.js' at the root |
| stylesheets | 18 | git ls-files '*.css' at the root |
| storage keys | 100 | stores in store-registry.json |
| storage keys that sync | 35 | stores with a sync rule |
| badge classes | 22 | tb-* class names in root html, js and css |
| edge functions | 11 | folders in supabase/functions |
| GitHub workflows | 9 | .github/workflows/*.yml |
| workflow schedules | 6 | cron lines in those files |
| database schedules | 1 | cron.schedule() calls in supabase/*.sql |
| scheduled Claude agents for this app | 7 | agents.json, read from the account on 2026-12-30 |

"Version" means one workout at one level, one week and one training style. The checks lock the 1,447 as-written versions. The 5,330 made by training styles follow rules instead, and nothing locks them line by line.

## 1. Programs

| Program | As the app describes it | Splits or blocks | Kind |
| --- | --- | --- | --- |
| Strength & Supersets | 6-Week Cycle · 5 Days | Legs, Chest, Back & Shoulders, Arms & Forearms, Cardio & Calves | Yours |
| Project Muscle Confusion | 7 Splits · 4 Weeks Each | Split 1, Split 2, Split 3, Split 4, Split 5, Split 6, Split 7 | Yours |
| Mike Cross' Favorite Splits | 5 Splits · 24 Workouts | Split 1, Split 2, Split 3, Split 4, Split 5 | Yours |
| Everything Under the Kitchen Sink | 6 Splits · Station-Anchored | Everything Under the Kitchen Sink, Iron Engine, Split 3, Split 4, Split 5, Split 6 | Yours |
| The Modality Matrix | 15 Weeks · 3 Phases · 4 Lift + 2 Conditioning Days | Phase 1 · Dumbbell, Phase 2 · Barbell, Phase 3 · Cable | Yours |
| High-Volume Training Template | 4-Week Block · Mostly 15–25 Reps | Week 1 · Compound Dominant, Week 2 · Fully Supersetted, Week 3 · High-Volume Pyramids, Week 4 · Bodyweight & Accessory | Yours |
| Built to Last | 8 Weeks · 4 Lifting Days · Upper / Lower | Week 1 · Find, Weeks 2–3 · Build, Weeks 4–6 · Load, Week 7 · Easy, Week 8 · Prove | Yours |
| STNDR | 5 Programs | Arnold Legacy, The Bro Split, Legacy Prep, Push / Pull / Legs, Weeks to Open | Licensed, stripped from the public Rolodex build |
| Daily Pump | 18 Workouts | Back, Chest, Shoulders, Arms, Legs | Licensed, stripped from the public Rolodex build |
| Daily Gainz | 8 Programs | 2-On / 1-Off, 3-On / 1-Off High Frequency, 5-On / 2-Off, Every Arms Day, Every Chest Day, Let's Get Shredded, Men's Lean Bulk, Men's Shred | Licensed, stripped from the public Rolodex build |
| PSU Football | Strength Program | Phase 1, Phase 2 | Licensed, stripped from the public Rolodex build |
| Foundational Fitness | 10 Weeks · 3 Lift + 3 Cardio Days | Build, Strength, Retest | Licensed, stripped from the public Rolodex build |

Your seven programs, by level. "Days" counts different training days, whatever the week.

| Program | Novice days | Advanced days | Expert days | Original days | Longest block, weeks | Versions as written | Versions in training styles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Strength & Supersets | 3 | 5 | 5 | 5 | 6 | 108 | 360 |
| Project Muscle Confusion | none | 30 | 30 | 30 | 4 | 333 | 1,332 |
| Mike Cross' Favorite Splits | 3 | 24 | 24 | 24 | 4 | 300 | 1,152 |
| Everything Under the Kitchen Sink | 3 | 24 | 24 | 24 | 8 | 363 | 1,130 |
| The Modality Matrix | 9 | 12 | 12 | 12 | 5 | 216 | 720 |
| High-Volume Training Template | none | 20 | 20 | 20 | 4 | 63 | 252 |
| Built to Last | none | 4 | 4 | none | 8 | 64 | 384 |

- **Original** is your first writing of each program. Only you can train it, from Program Manager → Program Versions. Everyone else gets the Revised version. Built to Last has no Original.
- Built to Last and Foundational Fitness follow the calendar of a fixed block. Strength & Supersets, Modality Matrix and High-Volume do too. The others are splits you pick from.
- **Easy week:** Mike Cross and Project Muscle Confusion offer an optional easy week after a split ends: seven days, about two-thirds of the sets, nothing to failure.

The five licensed programs:

| Program | Pages with workouts | Workout lists |
| --- | --- | --- |
| STNDR | 5 | 81 |
| Daily Pump | 18 | 115 |
| Daily Gainz | 8 | 42 |
| PSU Football | 1 | 8 |
| Foundational Fitness | 1 | 6 |

## 2. A workout from start to finish

1. **Open it.** Each lift is a closed row with its name and "0/4 Sets". The first unfinished lift opens itself. Tap a row for full screen; tap its arrow to open it in the list.
2. **Read the row.** Weight and reps are already filled in, dimmed. Weight comes from last time's same set or the app's suggestion. Reps come from the program.
3. **Tick it.** One tap logs a dimmed number as it stands. Typing a new weight copies it to the sets below you have not done. Ticking saves to the phone, to a second crash copy, and to your account if you are signed in.
4. **Rest.** The timer starts by itself under the set.
5. **Move on.** When a lift's sets are done, the next lift opens after about half a second. Finished lifts fold into one line.
6. **Say how it felt.** Easy, Solid or To failure. Optional, once per lift, and it steers next time's weight.
7. **Finish.** The toolbar's **End workout** opens the finish sheet: **Log workout** or **Exit & discard**. It opens itself when every planned set is ticked. Only ticked sets are saved.

Also on each open lift: **Replace**, **Reorder**, **+ Set**, **− Set** (only after adding one), **Skip**. Added and skipped sets count for today only.

- **Guards:** the app refuses weights over 2,000 lb and asks first about a weight far from your best.
- **Bodyweight:** leave weight blank. It logs, with no suggestion and no record.
- **Short on time?** builds a new 30 or 45 minute workout from the first lifts of the day, all 3 × 12 with 60 seconds of rest. It does not trim the workout you are on. ⚠
- **Leaving half way:** sets, place and timer come back for 12 hours. After 12 hours, opening Home saves what you ticked as a finished workout, with Undo.
- **Past midnight:** before 6am, a workout you started the night before still belongs to that night.

## 3. Levels and styles

**Levels.** Mike Cross, Strength & Supersets, Kitchen Sink and Modality Matrix have Novice, Advanced and Expert. Project Muscle Confusion, High-Volume and Built to Last have Advanced and Expert. Three questions decide: time lifting, what you can do with good form, days a week. The lowest answer wins. It is asked once per program, never if you have already logged there. Skipping means Expert.

- Novice: three full-body days a week. No training styles.
- Advanced: the same days as Expert, fewer sets.
- Expert: the full program.

**Styles.** As written, Low reps, Pyramid, Tempo, High volume, High reps, Heavy & light. A style changes sets and reps, never the lifts. Drops, clusters, sets to failure, bodyweight work, warm-ups and tests stay as written. Kitchen Sink has no Pyramid, and neither does Project Muscle Confusion Split 7. A change starts with your next workout. Each style remembers its own weights.

**Suggested weights.** From your last session with the same style and the same set scheme:

- Every set hit its target: go up. 5 lb, or 10 lb for squat, deadlift, leg press, bench and overhead press. Half that on cables, machines and plate-loaded. Dumbbells are per hand.
- A missed rep or a missing set: repeat. Any set to failure: hold.
- A rep range climbs reps first, then weight.
- Three stalled sessions: "Plateau". Four: about 90%.
- Deload week: keep the last weight.

## 4. Set types and colors

| Set type | Dark | Light |
| --- | --- | --- |
| set type: superset | #c084fc | #6d28d9 |
| set type: tri-set | #fbbf24 | #854d0e |
| set type: cluster | #67e8f9 | #155e75 |
| set type: drop | #fb7185 | #9f1239 |
| set type: finisher | #34d399 | #065f46 |
| custom workout: cluster | #fbbf24 | no colour of its own |
| custom workout: rest | #67e8f9 | no colour of its own |
| saved program: cluster | #fbbf24 | no colour of its own |
| saved program: rest | #67e8f9 | no colour of its own |

- **Superset, tri-set:** one card with A, B, C. A 10 second hop bar runs between lifts, then the full rest after the last.
- **Giant set:** Project Muscle Confusion Split 7. **Circuit:** High-Volume. Each lift is its own card with one row per round.
- **Cluster:** in custom workouts, several small rep boxes in one row, added up. In your programs, extra rows after the working sets.
- **Drop, AMRAP, back-off:** extra rows with the reps left blank for you to fill in.
- **Pyramid:** one target per row. **Tempo:** shown on the card, never logged.

## 5. Badges

Colors are as measured in the browser.

| Badge | On screen | Dark | Light | Flagship versions that show it | Programs |
| --- | --- | --- | --- | --- | --- |
| `tb-amrap` | 💀 AMRAP | #ef4444 | #1c1a17 | 1,547 | mc, ss, pmc |
| `tb-barbell` | 🏋️‍♂️ Barbell | #cfc9bf | #1c1a17 | 0 |  |
| `tb-cable` | 🔗 Cable | #5eead4 | #1c1a17 | 0 |  |
| `tb-cluster` | custom workouts only |  |  | 0 |  |
| `tb-drop` | ↘️ Drop Set | #fb7185 | #9f1239 | 1,542 | mc, pmc |
| `tb-dumbbell` | 🏋️ Dumbbell | #7dd3fc | #1c1a17 | 0 |  |
| `tb-finisher` | 🏁 Finisher | #34d399 | #1c1a17 | 422 | ss, pmc |
| `tb-highrep` | 🔥 High Rep | #d4af37 | #1c1a17 | 1,025 | mc |
| `tb-highrep12` | 🔥 12–15 Reps | #fbbf24 | #1c1a17 | 1,385 | ss, pmc |
| `tb-highrep20` | 🔥 20–30 Reps | #fb923c | #1c1a17 | 1,378 | ss, pmc |
| `tb-highset` | ⚡ High Set | #34d399 | #1c1a17 | 726 | mc |
| `tb-lowrep` | 🏋️ Low Rep | #f87171 | #1c1a17 | 2,672 | mc, ss, pmc |
| `tb-machine` | ⚙️ Machine | #dad4c8 | #1c1a17 | 0 |  |
| `tb-midset` | 💪 Mid Set | #a78bfa | #1c1a17 | 1,160 | mc |
| `tb-minrest` | ⚡ 20s Rest | #a78bfa | #1c1a17 | 240 | ss, pmc |
| `tb-optional` | ⭐ Optional | #cfc9bf | #1c1a17 | 294 | pmc |
| `tb-plate` | 🔩 Plate-Loaded | #d6d3d1 | #1c1a17 | 0 |  |
| `tb-pyramid` | 📈 Pyramid | #fb923c | #1c1a17 | 2,657 | mc, ss, pmc |
| `tb-rest` | custom workouts only |  |  | 0 |  |
| `tb-smith` | 🔧 Smith | #e9d5ff | #1c1a17 | 0 |  |
| `tb-superset` | ⚡ Superset | #c084fc | #6d28d9 | 2,084 | ss, pmc |
| `tb-tempo` | ⏱️ Tempo | #22d3ee | #1c1a17 | 1,511 | mc, ss, pmc |

Two things stand out.

- **In the Day look, badge words are nearly all the same near-black.** Only the background tint carries the color. That was done on purpose on 25 December to make them readable, and it left the separate light colors in the stylesheet unused. Drop and Superset keep their own.
- **These colors mean more than one thing:**

| Theme | Color | Used for |
| --- | --- | --- |
| dark | #fb923c | tb-pyramid, tb-highrep20 |
| dark | #fbbf24 | tb-highrep12, set type: tri-set, custom workout: cluster, saved program: cluster |
| dark | #a78bfa | tb-midset, tb-minrest |
| dark | #34d399 | tb-highset, tb-finisher, set type: finisher |
| dark | #fb7185 | tb-drop, set type: drop |
| dark | #c084fc | tb-superset, set type: superset |
| dark | #cfc9bf | tb-optional, tb-barbell |
| dark | #67e8f9 | set type: cluster, custom workout: rest, saved program: rest |
| light | #1c1a17 | tb-pyramid, tb-lowrep, tb-tempo, tb-highrep, tb-highrep12, tb-highrep20, tb-midset, tb-highset, tb-amrap, tb-minrest, tb-optional, tb-finisher, tb-dumbbell, tb-cable, tb-barbell, tb-machine, tb-smith, tb-plate, custom workout: cluster, custom workout: rest, saved program: cluster, saved program: rest |
| light | #9f1239 | tb-drop, set type: drop |
| light | #6d28d9 | tb-superset, set type: superset |

Mid Set, High Rep and High Set are named by the Mike Cross pages only, not by the shared table. The six equipment badges have a name and a color, and no flagship workout uses them. Modality Matrix, Kitchen Sink, High-Volume and Built to Last use their own pills instead of these badges.

## 6. Notes

- **ⓘ** opens the program's coaching note. No ⓘ means no note.
- **Your own note** is under ⋮ → Notes. It is kept for that lift on that page and comes back next time.
- A tempo you set yourself is a reminder on the card. It changes nothing else.

## 7. The ⋮ menu

On screen it is three stacked dots: ⋮.

| Row | When you see it | What it does |
|---|---|---|
| Replace exercise | Always | Up to three close matches with a starting weight. Today only, unless you turn on "Keep this swap" |
| Progress | Always | Chart, next weight, best set, last five sessions |
| Notes | Always | Your own note, kept |
| Tempo | Unless switched off | A reminder on the card, kept |
| Drop set | Single lifts | Adds a badge and a note, kept. No extra row to log it on ⚠ |
| Cluster set | Single lifts | Splits each set into small rep boxes, kept |
| Make superset | When there is a lift after it | Pairs it with the next lift, kept |
| Reorder exercises | Always | Arrows. Today only, unless you keep it |
| Program Manager edit | You, while unlocked | A permanent change for everyone |

## 8. Timers

- Starts when you tick a set, or when you tap the rest chip. Starting another replaces it.
- −15s and +15s move it by 15 seconds, never below zero.
- A buzz and two beeps at 10 seconds, only when the rest is longer than 15.
- At zero: buzz, three tones, a green bar and flash, then it counts up for a few seconds and closes.
- Leave the app with more than 12 seconds left and your phone gets "10 secs left in your rest", if notifications are on. Coming back cancels it.
- A refresh picks the countdown up at its true end time.

Sounds, vibration, lock screen and push are read from code here. No automated check proves them on an iPhone.

## 9. Finishing and records

- **New best** during a workout means weight only. It must beat an earlier session and today's other sets. A first-ever log is never a record.
- **The recap** shows sets, time, pounds moved, calories, strain out of 21, muscles worked, records and protein to refuel.
- **Estimated 1RM** is weight × (1 + reps ÷ 30), counting at most 12 reps, reduced 15% on cables and machines. It is a guide, not a record.
- **Discard** asks first. Home offers it back for two hours.

## 10. History and Stats

- **History:** weeks from Monday, each workout's best set, ↑ → ↓ against last time, records, search and jump to a date. ⋯ gives Open, Share as image and Delete with Undo.
- **A lift's page:** heaviest, most reps, best volume, estimated max trend, best at 1 to 12 reps.
- **Stats:** This week, Strength and Body tabs. **Wrapped:** this month, last month or the year as an image.
- **Streak:** prescribed training days done in a row. Rest days do not break it.
- **Recovery:** each muscle climbs back to 100% over the days after you train it. No history reads as 100%. ⚠
- The newest 200 workouts stay in the main log. Older ones move to an archive that History still reads.

## 11. Home

Top to bottom: search and account, streak, current program with **Start**, trained this week and last session, today's food, vitals, calendar, your seven programs, weekly pulse, Training Tools, backup.

- **Start** opens a short readiness brief, then the workout. The brief offers a lighter day when you look tired. It never changes the day by itself.
- Tabs: Dashboard, Programs, Conditioning, Nutrition, History. ☰ holds Quick Pump, Max-Out, Bonus workouts, Stats, Wrapped, Settings, Account, Quick Tour, Program guide and Report a problem.

## 12. Conditioning

| Routine | Kind | What it is | What a best means |
| --- | --- | --- | --- |
| The 500 | challenge | 15 minutes of jump rope and 300 walking lunges in three sets, then the 1–18 pushup ladder and a 29-rep finisher: 200 pushups. A test of grit. | time |
| Driveway Demolition | challenge | A 6-day challenge: the 1–18 pushup ladder every day, with a core circuit that changes every two days. Aim for 150, then 171, then 200. | reps |
| Hell Week | challenge | 7 exercises a round, 3 to 5 rounds: rope, pull-ups, pushups, squat jumps, heels to heaven, mountain climbers with kettlebell thrusts, and walking lunges. One level a week for 4 weeks. | reps |
| 30 Minute Turn & Burn | conditioning | 15 minutes of jump rope and 10 rounds of max-effort burpees. Do all the rope first, or save 5 minutes for the end. Optional lunge burnout. | reps |
| Full Body Pyramid | challenge | Five moves down the pyramid, then back up. Timed: 3 rounds, 5 minutes down to 1. Reps: 4 rounds, 100 down to 25. 75 walking lunges every round. | [object Object] |
| 45 Minute Burner | conditioning | 15 minutes of incline treadmill and 15 of jump rope around one main event: 10 rounds of burpees or the 1–18 pushup ladder. | [object Object] |
| Popeye | conditioning | A short forearm and grip workout: 9 rice bucket moves at 30 seconds on, 30 off, then wrist rolls forward and backward. | none |
| Boxing Routine | conditioning | 3 rounds of jump rope, 3 on the heavy bag, five 3-minute conditioning rounds, sit-ups to failure and a run. | reps |
| Battle Ropes | conditioning | 8 rope moves, twice through, across 5 levels. Push-ups every minute after the ropes, or push-ups and burpees between rope sets, then a jump rope finisher. | none |
| 12-Week Boxing Camp | camp | Rope and heavy-bag rounds grow 3 → 4 → 5 across the camp. The bag combos build round by round, each week has its own focus, and the finishers get longer each phase. | none |
| 30/10 Sprint Intervals | conditioning | All-out 30-second sprints with 10 seconds of rest. Pick a machine or surface you can sprint on with perfect form: air bike, rower, ski erg, treadmill or hill, sled. | none |

There is also a reference list of 26 cardio and core moves. A finished routine saves once and shows in History.

## 13. Custom workouts

- **Build Your Own:** pick lifts, set reps, pair them, add drops and clusters. A saved one can be started, shared or deleted, not edited.
- **Program Builder:** named days, up to 12 weeks, the same days every week. Can be edited.
- **Quick Pump:** 30 or 45 minutes, favoring rested muscles. **Max-Out:** a warm-up ladder to a heavy single.
- **Sharing** puts the whole plan in the link. The person who imports it loses supersets, tempo, drops and clusters, without being told. ⚠

## 14. Nutrition

- **Goals** use the Mifflin-St Jeor formula, your activity and your aim: cut, maintain or bulk. Training days add calories.
- **Logging:** search, barcode, by hand, or describe the meal in words. Recent foods, favorites, planned meals from Mike's Cookbook.
- **Signed-in people lose their favorite foods** the next time the app opens and syncs. ⚠ Proven: finding `F-001`.

## 15. Account and sync

- By invitation only. Without an account everything still works on the phone.
- 35 of 100 kinds of saved data follow the account. Sets from two phones combine; deletions win. Rest, sound and look settings stay on each phone.
- **Backup** saves one file. Restoring merges and never erases newer workouts.

## 16. Offline and updates

- Choosing one of the built-in programs saves its pages to the phone. Sets logged with no signal wait and are sent later.
- Updates apply when the app is idle. During a workout they wait.

## 17. Program Manager

Yours alone, behind an admin account. You can change a lift's name, sets, rest, note and tempo, rename programs and badges, set the layout, publish programs, hand programs to people, and train the Originals. A published change reaches everyone.

## 18. Notifications and automations

Four pushes: new record, streak, rest ending, weekly check-in. Each has its own switch.

| Automation | When it runs |
| --- | --- |
| GitHub: Deploy retry | workflow_run, schedule, workflow_dispatch (UTC: 41 */6 * * *) |
| GitHub: Field reports → issues | schedule, workflow_dispatch, issues, pull_request (UTC: 17 * * * *; 47 * * * *) |
| GitHub: Live QA (nightly) | workflow_run, schedule, workflow_dispatch (UTC: 17 7 * * *) |
| GitHub: Deploy clean build to MC-Training-Rolodex | workflow_run, schedule, workflow_dispatch (UTC: 37 9 * * *) |
| GitHub: Deploy to GitHub Pages | push, workflow_dispatch |
| GitHub: PR checks | pull_request, workflow_dispatch |
| GitHub: Re-baseline visual ratchet | workflow_dispatch |
| GitHub: Verify | workflow_call |
| GitHub: Weekly check-in push | schedule, workflow_dispatch (UTC: 23 13 * * 0) |
| Database: {"file":"supabase/phase20-ops-nightly-cron.sql","job":["ops-nightly","10 7 * * *"]} |  |
| Claude: CI Live QA | Wednesdays 20:30 New York. Checks last week's merges on the live app, runs gates, explores one area, opens draft fix pull requests |
| Claude: CI Scout | Thursdays 20:30 New York. Files up to 5 evidence-backed ideas as ci-idea issues |
| Claude: CI Critic | Fridays 20:30 New York. Scores the ideas and logs the owner's decisions |
| Claude: MC Training weekly field review | Saturdays 14:30 New York. Turns problem reports and crashes into draft fixes or questions |
| Claude: Weekly Decisions Breakdown | Sundays 20:17 New York. Collects the week's decisions for the owner in one place |
| Claude: CI builder | Mondays 19:30 New York. Builds up to 2 items the owner approved, as draft pull requests |
| Claude: CI monthly retro | 1st of the month 16:30 New York. Checks whether shipped changes worked and proposes changes to the agents' rules |

The server side:

| Server function | Needs a signed-in person | Called from |
| --- | --- | --- |
| coach-claude | true | mc-supabase.js |
| coach-substitute | true | mc-supabase.js |
| field-reports | false | tools/field-reports-sync.js |
| food | true | mc-foodapi.js |
| ops-nightly | false | supabase/phase20-ops-nightly-cron.sql |
| parse-food | true | mc-foodapi.js |
| pm-lookup-client | true | mc-supabase.js |
| push-notify | true | mc-supabase.js |
| rest-push | false | mc-supabase.js |
| upsert-health | true | nothing in the app |
| weekly-checkin | false | .github/workflows/weekly-checkin.yml |

## Nothing uses, nothing explains

- **Pages nothing links to:** two design comps, `exercise-fullscreen.dc.html` and `stndr-card-concepts.dc.html`. The deploy already strips them. Seven more pages only redirect old links.
- **Files nothing loads:** none.
- **Links that lead to no page:** none found.
- **`upsert-health`** is called by nothing in the app. It waits for an Apple Health upload from a phone shortcut.
- **PSU Football** has no guide, though the guide page says all 12 programs do.

## Where the app's own words are wrong

Checked against the source, not yet on screen. Each is a row in `LEDGER.json`.

| Where | It says | The app |
|---|---|---|
| Quick Tour | Tap Finish / Exit | The button is End workout |
| Quick Tour, Strength guide | ☰ on a program opens Rest days and Reorder | No button opens that menu |
| Quick Tour | The last week of a block is a deload | True for two programs. Built to Last eases in week 7 and tests in week 8; High-Volume has none |
| Quick Tour | Every program has a Program list | Four do not |
| Quick Tour, Summary | Every card draws a trend line | The chart is behind ⋮ → Progress |
| Summary | STNDR has 4 programs | 5. Arnold Legacy is missing |
| Summary | 12 programs | It describes 11. Foundational Fitness is missing |
| Summary | PSU has 3 phases | 2 |
| Summary | Strength & Supersets has tri-sets | It has none |
| Summary | Leaves out levels, styles, auto-save after 12 hours, the side menu | All four exist |
| Quick Tour | All seven programs offer Pyramid | Kitchen Sink does not |
| STNDR guide | 4 Weeks to Open is full body | It is a body-part split |
| Gainz guide | Lists 7 programs; Men's Shred is 5×5 | There are 8; it has no 5×5 |
| Pump guide | Same nine lifts in five modes | Nine tabs, each with its own lifts |
| Quick Tour | The check-in comes if your week slipped | It goes to everyone who has not muted it |

## Leads (⚠) to prove in Phase 4

They came from reading code in Phase 1. Phase 4 settled them: the real ones are in `FINDINGS.md`. The full list with file and line is in `LEDGER.json`, ids starting `P1-L`.
