# Total audit

Audit of the whole app, its tests and its gates. Phases 0 to 5 change nothing in the app.
`docs` is on the scratch list, so nothing here reaches the live GitHub Pages site.

| File | What it is |
|---|---|
| `LEDGER.json` | One row per test unit: what, expected source, method, status, evidence, commit, date |
| `run_gates.py` | Runs every gate CI runs, once, against a clean copy |

## Where it stands

| Phase | State |
|---|---|
| 0 Baseline | Done, 2026-12-30, at `7f84920c` |
| 1 Explain everything | Not started. Waiting for the owner's reply |
| 2 to 7 | Not started |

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
