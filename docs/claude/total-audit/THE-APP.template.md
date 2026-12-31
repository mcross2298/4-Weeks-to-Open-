# MC Training, explained

For Mike. What the app does today, at commit `7f84920c` (2026-12-30), including where it differs from what the app's own tour says.

**How this was made.** Every total and table is written by a script from `inventory.json`, which was itself read from the source and from tapping through the app. The words were written from the code that runs, not from earlier documents. Reading code shows what it is meant to do; Phase 4 is where each part is trained and proven. Lines marked **⚠** are leads from this pass, listed at the end.

## The numbers

{{t:totals}}

"Version" means one workout at one level, one week and one training style. The checks lock the {{n:flagship workout versions, as written}} as-written versions. The {{n:flagship workout versions, training styles}} made by training styles follow rules instead, and nothing locks them line by line.

## 1. Programs

{{t:programs}}

Your seven programs, by level. "Days" counts different training days, whatever the week.

{{t:flagships}}

- **Original** is your first writing of each program. Only you can train it, from Program Manager → Program Versions. Everyone else gets the Revised version. Built to Last has no Original.
- Built to Last and Foundational Fitness follow the calendar of a fixed block. Strength & Supersets, Modality Matrix and High-Volume do too. The others are splits you pick from.
- **Easy week:** Mike Cross and Project Muscle Confusion offer an optional easy week after a split ends: seven days, about two-thirds of the sets, nothing to failure.

The five licensed programs:

{{t:licensed}}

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

{{t:settypes}}

- **Superset, tri-set:** one card with A, B, C. A 10 second hop bar runs between lifts, then the full rest after the last.
- **Giant set:** Project Muscle Confusion Split 7. **Circuit:** High-Volume. Each lift is its own card with one row per round.
- **Cluster:** in custom workouts, several small rep boxes in one row, added up. In your programs, extra rows after the working sets.
- **Drop, AMRAP, back-off:** extra rows with the reps left blank for you to fill in.
- **Pyramid:** one target per row. **Tempo:** shown on the card, never logged.

## 5. Badges

Colors are as measured in the browser.

{{t:badges}}

Two things stand out.

- **In the Day look, badge words are nearly all the same near-black.** Only the background tint carries the color. That was done on purpose on 25 December to make them readable, and it left the separate light colors in the stylesheet unused. Drop and Superset keep their own.
- **These colors mean more than one thing:**

{{t:shared}}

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

{{t:conditioning}}

There is also a reference list of {{n:conditioning reference moves}} cardio and core moves. A finished routine saves once and shows in History.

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
- {{n:storage keys that sync}} of {{n:storage keys}} kinds of saved data follow the account. Sets from two phones combine; deletions win. Rest, sound and look settings stay on each phone.
- **Backup** saves one file. Restoring merges and never erases newer workouts.

## 16. Offline and updates

- Choosing one of the built-in programs saves its pages to the phone. Sets logged with no signal wait and are sent later.
- Updates apply when the app is idle. During a workout they wait.

## 17. Program Manager

Yours alone, behind an admin account. You can change a lift's name, sets, rest, note and tempo, rename programs and badges, set the layout, publish programs, hand programs to people, and train the Originals. A published change reaches everyone.

## 18. Notifications and automations

Four pushes: new record, streak, rest ending, weekly check-in. Each has its own switch.

{{t:automations}}

The server side:

{{t:functions}}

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
