# Total audit

Audit of the whole app, its tests and its gates. Phases 0 to 5 change nothing in the app.
`docs` is on the scratch list, so nothing here reaches the live GitHub Pages site.

| File | What it is |
|---|---|
| `LEDGER.json` | One row per test unit: what, expected source, method, status, evidence, commit, date |
| `THE-APP.md` | The whole app in plain language. Written by `the_app_build.js` from `THE-APP.template.md`; edit the template |
| `RULEBOOK.md` | What counts as correct: each rule, its source and the gate that claims it |
| `badge_rules.js` | Counts badges that break the rulebook |
| `inventory.json` | Every program, version, lift, page, control, storage key, module, function and automation, with each total's query |
| `EXCLUSIONS.md` | What the inventory leaves out or could not reach, and why |
| `inventory_*.js` | The scripts that make `inventory.json` |
| `repro/` | Scripts that reproduce findings against a local copy and a fake cloud |
| `GATES.md` | Every check: what it claims, what it covers, and a verdict from a planted fault |
| `FAULTS.md`, `fault-results.json` | The planted faults, and which check caught each one |
| `ESCAPE-ANALYSIS.md`, `escapes.json` | The real bugs that passed every check, why, and which new checks would have stopped the most |
| `FINDINGS.md` | Every public finding, worst first |
| `phase4/` | The Phase 4 tests and their judges. `.cjs` so the app's own source checks skip them |
| `IPHONE-SCRIPT.md` | What only a person with an iPhone can test |
| `run_gates.py` | Runs every gate CI runs, once, against a clean copy |

## Where it stands

| Phase | State |
|---|---|
| 0 Baseline | Done, 2026-12-30, at `7f84920c` |
| 1 Explain everything | Done, 2026-12-30, at `7f84920c` |
| 2 Rulebook | Done, 2026-12-30 |
| 3 Audit the checks | Done, 2026-12-30, at `7f84920c` |
| 4 Test everything | Done, at `9981e6fb` |
| 5 Verify and report | Done, 2026-12-31. Verdicts are in the private report |
| 6 Build checks, 7 Fix | Approved 2026-12-31, see the end of this page |

## To rebuild the inventory (about 5 minutes)

`W` is a scratch folder. Serve a clean clone first: `python3 -m http.server 8090`.

```
node inventory_static.js <repo> W
node inventory_crawl.js <clone> http://localhost:8090 W/crawl1.json --shard 1/2   # both shards at once
node inventory_crawl.js <clone> http://localhost:8090 W/crawl2.json --shard 2/2
node inventory_colors.js http://localhost:8090 W/colors.json
node inventory_build.js W inventory.json && node the_app_build.js
```

`W/agents.json` is the `automations.agents` list in `inventory.json`; it comes from the owner's account, not from source.

## To resume

1. Read the owner's audit prompt, then `LEDGER.json`. Rows marked `NOT RUN` are the work left.
2. Rows `P1-` to `P5-` are one line per deliverable or wave. Split each into real units when its phase starts.
3. If `main` has moved, keep the old results and re-run only what the new commits touch.
4. The clone in a cloud session is shallow. For the escape analysis:
   `git fetch --shallow-since=2026-09-01 origin main`.
5. Security, access-policy and user-data findings never go in this folder. They go in the private report.

## Rules for reading a status

- `PASS` on a gate row means the gate ran and exited 0. It does not mean the gate is any good. Phase 3 judges that.
- `PASS` on a `prompt fact` row means the claim in the prompt was right. `FAIL` means it was wrong or out of date.
- `BLOCKED` always carries the reason.

## What Mike decided after Phase 5 (2026-12-31)

| Question | Answer |
|---|---|
| Which findings to fix | All P0, P1 and P2. No program content changes |
| Which checks to build | The top five: G-H mixed actions, G-I two phones, G-C cards agree with themselves, G-B training rules on every program, G-K worked coaching answers. Also lock licensed, bonus and conditioning workouts |
| Live site fails after an update | Alert only. Mike decides; no automatic roll back |
| Badge colors that clash | Show options first, then Mike picks. Nothing changes before that |
| "Streaks" push | Remove it |
| Program Manager rename to another lift | Ask each time: same lift or a different one |
| Order | An update message first ("Updated" on Home once, with what changed, and the version in Settings), then checks before fixes |

## Progress, 2026-12-31

Mike's answers to the second set of questions: start the checks now; fix the P0
faults first, each with only the check it needs; hide the AI features until there
is credit; put the merged push fix live.

| Work | State |
|---|---|
| Update message (#617) | Draft, waiting for Mike |
| P0 fixes: F-034, F-027 and signing out (#618) | Draft, on top of #617. Three new cases in `test-mc-rehearsal.js`, each red on the old code |
| AI features hidden (#619) | Draft, on top of #618. F-046's message is still to fix before they return |
| `push-notify`, `rest-push` | Live from `main`. A push arriving on a phone is not tested |
| Worked coaching answers (G-K), with F-009 and half of F-010 (#620) | Draft, on top of #619. 127 answers; 21 were wrong on the old code |
| F-031, the "Next exercise" tap (#621) | Draft, on top of #620 |
| Asking before an empty set is saved (rest of F-010) | Waiting for Mike: ask first, or save and offer to fill it in |
| Badges match the sets, F-005 to F-007 (#622) | Draft, on top of #621. New `test-badges.js` reads 20,586 badges. 29 badges in the hand-written Original do not match their sets; left for Mike |
| Empty workouts and sharing, F-035 and F-024 (#623) | Draft, on top of #622 |
| Program Manager edits, F-028, F-029, F-036 (#624) | Draft, on top of #623. Case `pm`, 18 checks; 7 of the 13 it reaches fail on the old code |
| Seven screen fixes, F-012 to F-015, F-017, F-023, F-038 (#625) | Draft, on top of #624. Case `screens`, 19 checks; 13 fail on the old code, at least one per fault |
| Favorites and food sync, F-001 and F-045 (#626) | Draft, on top of #625. Case `food` |
| Figures that say the true thing, F-011, 037, 040, 041, 044 (#627) | Draft, on top of #626. Case `figures`; 7 of 9 fail on the old code |
| Quick Pump, F-025 and F-039 (#628) | Draft, on top of #627. 506 pages and 4,299 lifts read and rebuilt with no mismatch, plus 81 day views with 640 lifts |
| Tour, Summary and guides, F-033, and the food reader's message, F-046 (#629) | Draft, on top of #628. The docs gate checks 97 tap labels and 12 program cards. It reads source, so a label left in hidden code still passes |
| "Streaks" push removed (#630) | Draft, on top of #629. The server half is not deployed |
| Licensed, bonus and conditioning workouts locked; training rules (G-B) (#631) | Draft, on top of #630. 44 pages |
| Random order and two phones, G-H and G-I (#632) | Draft, on top of #631. 40 random workouts; 5 of 5 planted faults caught. Found F-047 to F-052 |
| Cards agree with themselves, G-C (#633) | Draft, on top of #632. 1,447 workouts, 12,015 lifts agree, 3 left out. Found F-053 |
| `docs/claude/ESCAPES.md` and its check (#634) | Draft, on top of #633. 31 rows |
| Badge colors, F-003 | Three options shown. Waiting for Mike's pick |
| F-047 to F-053 | Found while building the checks. Not approved, so not fixed |

F-027 is wider than recorded: the new test also lost exercise order, tempo and
added drop or cluster sets, which had been read from the code but not driven.
