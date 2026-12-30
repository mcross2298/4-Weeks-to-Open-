# Training styles

Opened 2026-12-29. Mockups and the full plan: https://claude.ai/artifact/H6gp4Q7hQvjNCd1dxPmdYC
(private to the owner). The checks came first. **Approved for all seven programs on
2026-12-29**, with a check-in between phases. **Built for all seven programs**
(steps 2 to 4 below). On 2026-12-30 the owner
approved going through the rest in order, one pull request each, without a check-in between.

## The owner's rule

The flagship programs stay 100% as they are. A style is an option on the program page, and
nothing changes until an athlete picks one.

## Decisions on record

- **Styles:** As written (default), Low reps, Pyramid, Tempo, High volume, High reps, Heavy &
  light. Advanced and Expert only. The last three were chosen 2026-12-30.
- **What changes:** normal sets. Drops, clusters, AMRAP, warm-ups, tests and anchors never do,
  nor do the lifts, their order or their number of sets. High volume alone may add sets.
- **Where:** a row under Level. A split's own page can choose its own style.
- **Lasts** until changed, on every phone. Week and day stay where they are.
- **Changed during a workout:** starts with the next one.
- **Weights:** each style remembers its own.
- **Low reps:** small lifts never under 8. An existing pyramid becomes a low-rep pyramid.
- **Tempo:** a mix of 3 seconds down, 2-second pauses at the bottom, and one or two lifts with
  both. No workout over 90 minutes.
- **High volume:** one more set on as many normal lifts as fit in 90 minutes, small lifts first.
- **High reps:** big lifts in sets of 15, small lifts in sets of 20. Every deadlift, Romanian
  included, stays as written with its rest (owner, 2026-12-30).
- **Heavy & light:** big lifts in sets of 5, small lifts in sets of 12 to 15, in the same workout.
- **Looked at and left out:** rest-pause (changes 0 to 15% of lifts), half reps, a short version
  (the app has "Short on time?").
- **No effect, not offered:** Pyramid in Kitchen Sink ("Already pyramids").
- **The owner's hand edits** always win over a style.
- **The Chaos card** (Project Muscle Confusion) is hidden while a style is on.
- **The Modality Matrix's seven intensifiers a day** hold for As written only.
- **If a style cannot load or is unreadable,** the athlete gets the program as written.

## The checks (built first)

| Check | Proves | Runs |
|---|---|---|
| `tools/original-lock.js` | Every lift, set, rest and note in the program data, for every level and week and the owner's Original | Every PR, before every deploy |
| The same, with a url | The same workouts as a phone shows them with no style picked | Every PR, before every deploy, on the live site after it, and nightly |
| `--part=broken` | An unreadable saved style still shows the original | Same, once styles exist |
| `tools/test-style-workouts.js` | A workout trained in every style, on every program and level: switch, finish, second phone, switch back, change half way, split choice | Same, once styles exist |
| `--rehearse` | That test catches planted faults (`tools/style-stand-in.js`) | Every PR |
| `verify-original` skill | Agents use the live app and look for what a script cannot | After each deploy that touches a flagship or a style |

A failed check before a deploy stops it. A failed check after one opens a `live-qa` issue; it does
not undo the deploy. `--update` changes the record: only for a program change the owner approved.

Not covered: the owner's own saved edits (they live in the cloud), Safari on a real iPhone, and
whether a style feels right to train. The owner trains with Mike Cross before the other six.

## What the checks found in the programs as they are (fixed 2026-12-29)

No lift, set, rep or rest changed. These were display faults:

- Notes inside supersets and tri-sets never showed in Iron Engine and the Modality Matrix.
- "4×21, + Cluster 12/12/12" was cut into three lifts' sets, A, B and C.
- "12–15 Reps" and "20–30 Reps" badges sat on lifts with other reps, mostly in Strength &
  Supersets. A badge now shows only when the main sets match it (`test-level-rules.js`).
- Superset, tri-set, cluster and drop set colours differed by page and vanished in light theme.
  One definition in `base.css` now, held by `tools/check-set-colors.js`. A finisher is green, so
  that violet only ever means superset.
- Home's Resume opened Week 1 of a Mike Cross workout trained in a later week; typing over a
  weight carried down from set 1 gave "7075"; a finished workout was still offered as "Resume
  last workout". Done on the finish screen now goes Home (owner, 2026-12-30). Held by `test-mc-one-workout.js`.

## Build order

1. The two weight fixes: Tempo's weights apart from the original's, and a long run in other styles
   never pushes out the original's last weight.
2. Mike Cross: the row, all six styles, split choice, History. The owner trains with it. **Built
   2026-12-30**, with step 1.
3. Strength & Supersets (**built 2026-12-30**), Kitchen Sink (**built 2026-12-30**), Project Muscle Confusion
   (**built 2026-12-30**).
4. High-Volume (**built 2026-12-30**), Modality Matrix (**built 2026-12-30**), Built to Last (**built 2026-12-30**).
   Each program's guide has its section, and the Quick Tour names the row.

## How it is built

- **`mc-style.js` holds everything about a style**: the choice, what each style does to a workout,
  the 90-minute limit, and the row. `PROGRAMS` in it lists the programs that offer styles; adding one
  there puts it under every check above and under `tools/test-style-data.js`.
- **The program's data is never edited.** `mc-engine.js` passes the day it is about to draw through
  `MC_STYLE.day()`. If that fails, or the file is missing, it draws the day as written.
- **A set saved in a style carries `st`, and its finished workout `style`.** Absent means as written, so
  nothing saved before styles needed changing. The open workout's style is read back from its own sets,
  which is how a change half way waits for the next workout, on a second phone too.
- **`tools/test-style-data.js`** checks every workout of those programs in every style, both levels, all weeks.
  Longest by the repo's own estimate: 89 minutes (High volume, Expert).
- **Strength & Supersets:** `ssStyled()` in `cat-strength.html`. The anchors that open each day (two on
  Back & Shoulders and on Arms), their back-off sets and the 10 and 20 second finishers are marked `keep`.
  High volume skips week 6. Its five days share one page, so the workout under way is found by day too
  (`part` in `MC_STYLE.use()`).
- **Its superset rest is 2 minutes on screen, and `test-level-rules.js` counts 90 seconds.** Counted as shown,
  Legs week 4 at Expert came out at 91 minutes by estimate; it counts as 90 and stays as written (owner, 2026-12-30).
  Styles are timed with the real 2 minutes, which leaves that one workout as written in Tempo.
- **One weight history** for a lift that is the same in two styles (owner, 2026-12-30).
- **Found by the agents on the live app (2026-12-30) and fixed with Strength & Supersets.** A second change
  of style (or level) did not reach a phone that already had one: `mc-sync.js` kept what both sides last agreed
  on in memory only, now `mc_sync_base_v1`. A workout trained again the same day kept the old style after it
  was finished. Two styles asking for the same reps shared weights: a set now also records `ks` when its style
  left the lift as written, and `MC_LOG.sameStyle()` decides which sessions compare. A lift every style leaves
  alone (an anchor, a deadlift in High reps) shares one history on purpose.
- **An older bug, worst on the first workout in any style.** When signed in, a cloud lookup put a lift's last
  weight in an empty box as a hint, whatever its sets and reps, and the full-screen button offered it, but a
  tap saved a blank weight. The lookup is gone (owner's rule: never done at these sets and reps, suggest
  nothing), and a suggested weight is always in the box itself.
- **Kitchen Sink:** `styled()` and `shown()` in `ks-revision.js`, for all six splits. The style is laid on the
  open day as it is drawn; `DATA` stays as written, so a hand edit is saved against the program's own words. A
  lift whose sets or rest were typed over keeps what was typed. No Pyramid (`without` in `PROGRAMS`): every
  working lift is one already. Pairs and tri-sets keep the rest their banner states. Longest: 88 minutes.
- **Project Muscle Confusion:** `styled()` and `shown()` in `pmc-revision.js`, laid over the finished week. As
  written: the anchor, the 20 second rests, the optional lunges, Split 7's giant sets and the core workouts.
  While a style is on there is no shuffle, so the Chaos card is hidden; a workout begun shuffled ends that way.
  A lift that already has a speed keeps it when its reps change. "Bilateral" had made four rows count as small
  lifts, because it contains "lateral". Longest: 89 minutes.
- **High-Volume:** `styled()` and `shown()` in `hv-revision.js`. The circuits are as written. Low reps is offered
  with a line saying it works against the program. A lift's note names its partner's sets, so both notes lose
  that part when either changes, and the day's counts and the week's rep ranges give way to the style's name.
  Longest: 88 minutes.
- **Modality Matrix:** `styled()` and `shown()` in `mm-revision.js`. Clusters, drops, supersets with all-out rounds
  and the finisher are as written; the other lifts keep the style every week, so the week theme gives way to the
  style's name. The seven-styles-a-day rule is for As written. Each phase can have its own style (owner). Longest: 88 minutes.
- **Built to Last:** `styled()` and `shown()` in `btl-data.js`. The four main lifts, the tests and all of week 8 are
  as written; High volume leaves week 7 alone. The page says As written gives the fairest test. Longest: 68 minutes.
- **A workout no style touches** (week 8, a circuit) is saved as written, or its last weights would not be found.
- **A stray "per $1"** showed in Tempo on a lift with no note of its own, on four programs. Caught before it
  shipped; `test-style-data.js` now holds every note to words.
- **Notes trimmed too much, fixed with Kitchen Sink.** "Slight incline" was dropped because it contains
  "light", and "20 sec rest between sets" was taken for a rep speed.
- A small lift is one-joint work, plus good mornings (never under 8 reps).
