# Foundational Fitness (10-week influencer program) — roadmap

Opened 2026-12-03. Scratch-listed in `content-manifest.json`, so it ships to
neither build. Under CLAUDE.md's Planning rule this entry authorizes the
implementation. The work is three phases, with an `AskUserQuestion` check-in
between each.

## Sources (both reviewed in full)

1. **The owner's 10-week plan** (a 12-page spreadsheet export, *"10-Week
   Foundational Fitness Program"*): a rules page, ten dated week sheets
   (Fri 12/4/2026 → Thu 2/11/2027), each with a Daily Habits grid, and a
   Progress Summary with a key-lift table. **This is the authority.**
2. **Huberman Lab's "Foundational Fitness Protocol"** (1-page PDF, © 2022
   Scicomm Media LLC). It is background only, used for the program guide's
   "why" copy and credited there.

## Decisions on record (owner, 2026-12-03)

| # | Decision |
|---|---|
| D1 | **Faithful to the plan and exempt from the fleet blueprint.** Like STNDR / PSU, it does not use the 10-position intensifier blueprint, station-anchoring or the 7-intensifier coverage rule. It does use the shared engines: set logger, `TMR` rest timer, suggestions, History, the program-progress day model, and the head contract. |
| D2 | **The owner's plan wins where the PDFs differ.** That means 2 work sets in every block (protocol Schedule A: 3–4), moderate cardio 25→30 min (protocol: 35), HIIT 30 s on / 10 s off for 6→12 rounds (protocol: 20–60 s × 8–12), shoulders on the arms day (protocol: torso day), and calves on legs day only. |
| D3 | **Continuous days with Friday-start labels.** The program uses `mc-program-progress.js`'s normal model: 10 weeks × 7 days, starting whenever the athlete starts. Weekday names (Fri…Thu) are a hint, not a calendar pin. No date logic. |
| D4 | **Scope:** lift days, cardio days with minutes, a HIIT guided timer, a daily-habits tracker and a key-lift progress view. |
| D5 | **Name: "Foundational Fitness".** No person's name on the card. `Huberman` and `Foundational Fitness` go into `brand_terms`. The guide credits the protocol's source. |
| D6 | **Logging:** warm-ups (1–3 sets) are guidance text only, and only the 2 work sets get logger rows. Neck work renders as ⭐ Optional and is skippable. Dead Hang and L-Sit log **seconds in the reps box** with weight blank. |
| D7 | **Three PRs:** P1 the program, P2 habits, P3 progress view. **P1 is prioritized to be live by Fri 12/4/2026** (Day 1). That depends on CI time (~30 min per round), so it is a target, not a promise. |

## The program, as authored

**Week (7 days, continuous):**

| Pos | Day | Type | Rest in app terms |
|---|---|---|---|
| 1 | Fri | Long Zone 2 Cardio | training (cardio) |
| 2 | Sat | Legs | training (lift) |
| 3 | Sun | Rest / Recovery: optional sauna ~20 min + cold ~5 min (×3), mobility, easy walk | **rest** |
| 4 | Mon | Chest, Back, Core | training (lift) |
| 5 | Tue | Moderate Cardio, 75–80 % effort | training (cardio) |
| 6 | Wed | HIIT | training (cardio) |
| 7 | Thu | Shoulders & Arms | training (lift) |

`rest: [3]`. The 7-card day layout still applies (one `.day-card` per day,
Recovery as an info card, no plain-text banners), but the cards follow this
program's order, not the fleet's `5-on 2-off` table (D1).

**Blocks:**

- **W1–4 Build:** 8–12 reps (core 10–15), 90 s rest. The same lifts every
  week, and the goal is to beat last week.
- **W5–8 Strength:** compounds 5–8 reps, isolations 8–12, **2–3 min** rest,
  swapped variations, same days.
- **W9–10 Retest:** the Block 1 lifts and scheme again, compared against W1–4.

**Lift lists** (2 work sets each; neck = 2 sets, 60 s, optional):

| Day | Block 1 (W1–4, W9–10) | Block 2 (W5–8) |
|---|---|---|
| Legs | Barbell Back Squat · Leg Press · Leg Extension · Romanian Deadlift (RDL) · Seated Hamstring Curl · Standing Calf Raise · Seated Calf Raise | Close-Stance Squat · Hack Squat / Squat Press · Leg Extension · RDL · Standing Single-Leg Hamstring Curl · Standing Calf Raise · Seated Calf Raise |
| Chest, Back, Core | Flat Barbell Bench Press · Incline Dumbbell Press · Cable / Dumbbell Chest Fly · Pull-Up (assisted if needed) · Barbell Bent-Over Row · Seated Cable Row · Hanging Knee Raise · Cable Crunch · Neck: Front Isometric Hold (3–4 × 10 s) · Neck: Side-Lying Lateral Raise | Incline Barbell Bench Press · Push-Up (weighted when easy) · Cable Crossover · Lat Pulldown · One-Arm Dumbbell Row · Dumbbell / Cable Pullover · L-Sit Hold (s) · Weighted Sit-Up · same neck pair |
| Shoulders & Arms | Barbell Overhead Press · Dumbbell Lateral Raise · Face Pull · Barbell Curl · Hammer Curl · Dips · Overhead Cable Triceps Extension · Hanging Knee Raise · Neck: Lying Flexion · Neck: Lying Extension · Wrist Curl · Dead Hang (s) | Seated Dumbbell Overhead Press · Dumbbell Lateral Raise · Bent-Over Rear Delt Raise · Front Raise · Incline Dumbbell Curl · Concentration Curl · Close-Grip Bench Press · Overhead Dumbbell Triceps Extension · L-Sit Hold (s) · same neck pair · Reverse Wrist Curl · Dead Hang (s) |

Every lift day opens with a 5-min general warm-up (bike or incline walk).

**Cardio progression (per week, W1→W10):**

- Zone 2 (min): 45 · 50 · 55 · 60 · 60 · 65 · 70 · 70 · 70 · 70
- Moderate (min): 25 · 25 · 25 · 30 · 30 · 30 · 30 · 30 · 30 · 30
- HIIT rounds (30 s / 10 s): 6 · 7 · 8 · 8 · 9 · 10 · 10 · 11 · 12 · 12

**Daily habits:** walked after meals · protein goal hit · mobility/stretch ·
steps · bodyweight (lb). Weekly targets: 180–200 min of Zone 2 including
walking; creatine and protein daily; 5 days fully off every 4 months.

**Progression rule (shown in the guide, and matches `mc-suggest.js`'s
double progression):** at the top of the range on both work sets, add
weight next week (~5 lb upper, ~10 lb lower).

### Source quirks, kept as written unless noted

- Hanging Knee Raise (B1) and L-Sit Hold (B2) appear on both lift days.
  That's intended and kept.
- The sheet types Incline Dumbbell Curl and Barbell Curl as "Compound". This
  is display only. The catalog's own `movement` tag is used for suggestions.
- B2 Legs keeps RDL at 5–8, and Leg Extension and the calves at 8–12, as
  written.

## Phase P1 — the program (target: live Fri 12/4/2026)

1. **`ff-data.js` (`window.MC_FF`)** holds the days, blocks, cardio and HIIT
   tables above as data. A lift lists `{name, group, type, reps, rest,
   optional?, hold?}` per block. The week → block mapping is data
   (`[1,1,1,1,2,2,2,2,1,1]`), so W9–10 reuse Block 1's entries, and History
   and "Last" line up with W1–4 by name (R4 whole-name keys).
2. **`foundational-fitness.html`** (one page with week tabs; it keeps the
   top-level `activeWeek` name so `weekTag()` works, per T3) plus
   **`cat-ff.html`** (landing). Then run `python3 tools/apply-head-contract.py`.
   - Lift cards use the shared `mc-setlog.js` logger, 2 rows each, and
     `makeRestTimer()` with the block's rest (90 s, or 150 s for "2–3 min").
     The warm-up line is text. Neck cards carry `tb-optional`.
   - **Holds:** verify that the logger accepts reps-only rows with weight
     blank. If `mc-suggest.js` or the PR check misreads a seconds value as
     reps, mark hold rows so suggestions and PRs skip them. *Not yet
     verified; this is the first P1 check.*
   - Zone 2 and Moderate days render the week's target minutes and the
     activity options. Minutes are logged through `mc-cond.js`'s Log-result
     bar (`mc_cond_log_v1`), so nothing new is stored in P1. *Verify it
     accepts minutes; if not, fall back to a minutes field in the day's
     workout entry.*
   - **HIIT** links to `conditioning-timer.html`. `mc-interval.js` reads one
     fixed `protocol` per routine id, so P1 adds a **`rounds` query
     override** (`?id=sprint-30-10&rounds=9`, clamped 1–30) and one generic
     **"30/10 Sprint Intervals"** routine in `conditioning-data.js`. Its name
     is unbranded, because that file ships to the Rolodex.
   - The Recovery day is an info card (sauna/cold, mobility, walk). It has
     no counter and no timers.
3. **Register:** an `mc-pm-data.js` entry **inside** `MARKET:STRIP
   influencer-progs` (`tier:'influencer'`, `href:'cat-ff.html'`, splits
   `Build / Strength / Retest`), the `.cat-card.ff` CSS in `dashboard.html`,
   a `PROGRAM_ICONS` entry inside the `influencer-icons` STRIP block, and an
   `mc-theme.js` `FALLBACK` color. **Color: proposed, confirm at P1 start**
   (must be distinct from the four influencer colors). The program-progress
   definition is `{weeks:10, perWeek:7, rest:[3]}`.
4. **Licensing:** add every new licensed file (`ff-data.js`,
   `foundational-fitness.html`, `cat-ff.html`, `ff-instructions.html`) to
   `content-manifest.json` → `licensed.ff`. Add `Huberman` and
   `Foundational Fitness` to `brand_terms`. `python3 tools/build-market.py
   --check` must stay green.
5. **Docs:** write `ff-instructions.html` (how the blocks work, logging holds
   and optional neck, the HIIT timer, the overload rule, and credit to the
   protocol source). `check-docs-currency.js` scopes licensed programs out,
   but the guide is user-facing, so it ships anyway.
6. **Gates:** run the CLAUDE.md local list. The most likely to move are the
   head contract, `check-program-colors`, `gen-program-css --check`,
   `check-store-coverage`, `check-touch-targets` / `check-set-rows` (a new
   logger page), `check-journey` (if the page joins an engine family), the
   contrast budgets for 2 new pages, and `build-sw.py --check`.

**Done when:** Day 1 (Zone 2) through Day 7 of every week renders, a lift day
can be logged and finished end to end, the HIIT link opens the timer with the
week's rounds, and the Rolodex build has no trace of the program.

### P1 as built (2026-12-04)

- **Color `#c04fb0`** (magenta), chosen without asking because P1 was
  time-boxed; distinct from the other four influencer colors. Easy to change
  in `mc-pm-data.js` + `mc-theme.js`, then `gen-program-css.py`.
- **Holds** log fine as reps-only rows (`2×Max hold` gives an AMRAP reps
  box); seconds go in reps.
- **Cardio** is a minutes box plus **Log cardio** on the day itself, not the
  Log-result bar: it calls `MCCond.log('ff-zone2' | 'ff-moderate', mins*60)`
  (a `conditioning` History entry tagged `programId: 'ff'`) and completes the
  program day directly. No new store.
- **HIIT** opens `conditioning-timer.html?id=sprint-30-10&rounds=N&from=…`.
  `mc-interval.js` gained `rounds` and a same-folder-only `from` (Back, End
  and Done return to the program). On the way back the page credits the HIIT
  run to the day it was started from (`mc_ff_hiit_pending`, sessionStorage).
- **Schedule record** is generated by `tools/gen-ff-schedule.js`, which also
  pins the plan's numbers; `--check` runs in `verify.yml`.
- **Not run here:** session-durability, flagship scenarios, visual ratchet,
  perf, the minified tree. CI runs them. `check-journey`'s back-link width
  fails in this sandbox on unmodified `main` too (font build difference).

## Phase P2 — daily habits tracker

**Decisions (owner, 2026-12-04 check-in):**

| Question | Decision |
|---|---|
| Input | **Tap to check, amount optional.** One tap marks a habit done; a grams box is there if wanted. |
| Walking | **Minutes.** Three after-meal walk taps (5 min each) plus an extra-minutes box. Walk minutes add to the week's Zone 2 total with logged Zone 2 cardio. |
| Protein | **Separate entry** in the tracker, not read from Nutrition. |
| Placement | **Program page + a Home card** while this program is active. |
| Sync | **Sync + backup.** |
| Color | `#c04fb0` stays unless the owner asks for another (screenshots shown at the check-in). |

**Build:**

- **`mc_habits_v1`**: `{ "YYYY-MM-DD": { creatine, creatineG, protein, proteinG,
  meals: [0|1, 0|1, 0|1], walkMin, sauna, ts } }`. Declared in
  `store-registry.json`, synced with the existing **`dictByTs`** rule (each
  day's record, latest edit wins), and listed in `mc-export.js`'s `KEYS`. No
  new merge code. Known limit: two devices editing the *same day* offline keep
  the later device's record for that day.
- **`mc-habits.js` (`window.MC_HABITS`)**, unbranded so it ships: the store,
  `walkMinutes()`, `zone2Week()` (the last 7 days of walk minutes plus logged
  Zone 2 cardio from `mc_cond_log_v1`), and `mount(el, cfg)`, which renders the
  card. The program-specific parts (which cardio routine counts as Zone 2, the
  180–200 target) come from `cfg`, so the module never names the program.
- **Program page:** the card sits above the day list.
- **Home:** `mc-pm-data.js`'s ff entry carries a plain `habits` config
  (inside `MARKET:STRIP`, like `liveBadge`). `dashboard.html` mounts the card
  when the active program has one, so shared code never names the program.
- **Fix from the P1 screenshots:** cardio day rows showed a dumbbell; they
  carry a `cond` class now so the shared line icon is the pulse.
- **Docs:** `ff-instructions.html` gains a "Daily habits" section.
- **Tests:** `tools/test-mc-habits.js` (store, walk/Zone 2 math, the
  `dictByTs` merge over two devices).

## Phase P3 — key-lift progress view

The plan's **Progress Summary** tab, rebuilt from what the app already logs.
Nothing new is stored.

- **Where:** a **Progress** row at the top of the program's day list (under
  Today's habits) opens the view; `?view=progress` deep-links to it.
- **Key lifts table:** the plan's 11 lifts (`MC_FF.keyLifts`, names identical
  to the lift lists), **Set 1** of each, weeks 1–10. A blank cell means the
  lift isn't in that week's program or wasn't logged. In weeks 9–10 a cell
  also shows the change against that lift's best Set 1 in weeks 1–4. A set
  with no weight (an unassisted pull-up) shows `BW × reps`.
- **Weekly summary:** per week, lifting volume (lb × reps over the week's
  banked lift days), cardio minutes (banked Zone 2, Moderate and HIIT), and
  walk days and protein days out of 7 from `mc_habits_v1`. Mobility and
  bodyweight are not tracked in the app, so those sheet columns are dropped.
- **How a workout is placed in a week:** the program's own progress record
  (`mc_program_progress_v1.ff.completed`) maps each completed day to its week
  and the History entry it banked (`logId`). Only workouts banked to a program
  day count, so a session logged elsewhere can't land in the wrong week.
- **Habit days** have no program day, so each week's habit window is the 7
  calendar days starting `startedAt + 7 × (week − 1)`. A missed day shifts the
  program but not this window; the view says so in one line.
- **Code:** `ff-progress.js` (`MC_FF_PROGRESS.build()`, pure, licensed) does
  the arithmetic; the page renders it. `tools/test-ff-progress.js` holds it to
  a seeded history.

## Follow-up — habit totals (owner, 2026-12-04)

Habit values were stored and synced but most were never shown after the day
ended (creatine, grams, sauna). Owner decisions:

- **Progress weekly summary** adds creatine days x/7, protein average grams
  (over days with an amount), walking minutes total, and sauna sessions.
- **Weekly totals only**; no day-by-day habit history.
- **Today's habits card** gains a "This week" line: creatine, protein and
  walk days so far in the current program week (7-day windows from
  `startedAt`, the same windows Progress uses; last 7 days with no start).
- **No gram targets**; amounts stay optional.

## Follow-up — Day / Week / Month picker (owner, 2026-12-04)

A picker at the top of Progress shows the totals for one day, one program
week or one calendar month. This reverses the earlier "weekly totals only"
decision; the owner asked for it. Owner decisions:

- **Week = program week.** Week 4 is the workouts banked to program days
  22–28, so a missed day pushes the week back, as the key-lift table already
  does. Habits for a week use the same 7-day window as the weekly summary,
  so the picker and the table never disagree.
- **Only this program counts.** Day and Month count workouts banked to a
  program day (via `completed[day].logId`), placed by the History entry's own
  date. Workouts from other programs never appear.
- **Full Day / Week / Month in one PR.**

Scope:

- `MC_FF_PROGRESS.period(opts, {kind, key})`, pure: the sessions in the
  period (name, program day, lifting volume or cardio minutes, key-lift Set 1),
  their totals, and habit totals over the days of the period that have begun
  (on or after the start date, not after today).
- The page: a three-way switch (Day / Week / Month), then a selector (a date
  with ‹ › steps, W1–W10, or a month list from the start month to this one),
  then one card with the totals, the sessions and the key lifts.
- `tools/test-ff-progress.js` gains period checks; the guide's Progress
  section explains the picker.
- The picker's choice is not stored; it opens on this week.

## Follow-up — items 5–9 (owner, 2026-12-04)

The owner picked five usability items from the post-P3 review. Decisions:

| # | Item | Decision |
|---|---|---|
| 5 | Fill in a missed day's habits | ‹ › on the habits card, **back up to 6 days** (never before the start date). |
| 6 | Habit weeks follow program weeks | **Follow the workouts** (below). Replaces the 7-day windows. |
| 7 | Retest target for weeks 9–10 | A hint on each key lift's card: the best Set 1 of weeks 1–4 to beat. A hint only; no load changes. |
| 8 | Export Progress | **PDF and CSV**. PDF through `MC_PDF.create()` (offline), CSV for spreadsheets. |
| 9 | Remember the picker / habits elsewhere | Remember the Day / Week / Month choice on this device. **Habits stay on this program only.** |

**The habit-week rule (6).** `MC_PROGRAM_PROGRESS.weekWindows(rec, now)`,
generic and unbranded, so Home's card can use it too:

- A week **starts** on the local date of its earliest completed day (week 1:
  the start date, if that is earlier). A week with no completed day yet starts
  only if it is the next week after the last started one, on the later of the
  day after that week's last completion and 7 days after that week's start.
- A week **ends** the day before the next week starts. The latest started week
  stays open until today, except the final week, which ends 6 days after it
  starts or on its last completion, whichever is later, and never after today.
- A week that hasn't started has no habit numbers. Counts read "x/N", N being
  the days in the window so far, so a long week shows, for example, 5/9.

Used by the weekly summary, the Week picker and the card's "This week" line.
Day and Month are calendar ranges and do not change.

## Out of scope

Calendar-dated days (D3), the protocol's monthly A/B alternation (D2),
sauna/cold timers, supplement tracking, and anything in the Rolodex.
