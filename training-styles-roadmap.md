# Training styles: As written, Low reps, Pyramid, Tempo

Opened 2026-12-29. Mockups and the full plan: https://claude.ai/artifact/H6gp4Q7hQvjNCd1dxPmdYC
(private to the owner). **Not approved to build.** The owner asked for the checks first; only
those exist so far, and athletes see no change.

## The owner's rule

The flagship programs stay 100% as they are. A style is an option on the program page, and
nothing changes until an athlete picks one.

## Decisions on record

- **Styles:** As written (default), Low reps, Pyramid, Tempo. Advanced and Expert only.
- **What changes:** normal sets. Drops, clusters, AMRAP, warm-ups, tests and anchors never do,
  nor do the lifts, their order or their number of sets.
- **Where:** a row under Level. A split's own page can choose its own style.
- **Lasts** until changed, on every phone. Week and day stay where they are.
- **Changed during a workout:** starts with the next one.
- **Weights:** each style remembers its own.
- **Low reps:** small lifts never under 8. An existing pyramid becomes a low-rep pyramid.
- **Tempo:** a mix of 3 seconds down, 2-second pauses at the bottom, and one or two lifts with
  both. No workout over 90 minutes.
- **No effect, not offered:** Pyramid in Kitchen Sink ("Already pyramids").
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

## Build order (needs the owner's go)

1. The two weight fixes: Tempo's weights apart from the original's, and a long run in other styles
   never pushes out the original's last weight.
2. Mike Cross: the row, three styles, split choice, History. The owner trains with it.
3. Strength & Supersets, Kitchen Sink, Project Muscle Confusion.
4. High-Volume, Modality Matrix, Built to Last; then the guides and Quick Tour.
