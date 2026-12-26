# CI decision log

Read by every CI agent before proposing anything (see `README.md` in this
folder). Two parts: standing principles the owner has set, and a log of
decided ideas. Agents never edit the principles. The critic appends to the
log through its rolling draft PR (`claude/ci-decision-log`).

## Standing principles

- The app is used mid-workout, one-handed, on a phone: fewer taps and
  readable-at-a-glance beat feature density.
- Nothing reaches `main` without the owner merging it.
- Ideas must be backed by evidence or carry a measurement plan
  (`hypothesis`).
- Licensed program content is not changed by CI agents.
- The repository is public: no personal or athlete data on GitHub, ever.

## Proposed by retro — owner to confirm

Not in force until the owner moves it into Standing principles. Agents read
it as a signal, not a rule.

- **Changes to how a workout session behaves are owner-initiated.** Ideas
  that change what happens during a session (what opens, what is prefilled,
  what is kept or flagged) went 0 approved of 7 decided since 2026-11-01:
  #414, #415, #426, #427, #428, #429, #457. Every MC Training idea approved
  in that time was a gate, a CI or deploy check, a layout call or a
  reliability fix (#416, #435, #440, #473, #476, #497). Proposed: the scout
  raises an in-session behaviour change as a `needs-decision` question with
  its evidence, not as a `ci-idea`, unless the owner filed the problem.
  (2026-12 retro)

## Log

<!-- Newest first. One entry per decided idea:
- YYYY-MM-DD — #<issue> <title> — APPROVED | REJECTED | DEFERRED — <owner's reason>
-->

- 2026-12-25 — #554 CI idea: an app update never wipes a conditioning workout in progress — APPROVED (shipped) — no reason given
- 2026-12-06 — #424 Continue ops signals to phase 2? — APPROVED (shipped) — "yes, continue ops signals to phase 2" (approved 2026-11-30)
- 2026-12-04 — #475 Record Apple Health sync as parked (owner decision) — APPROVED (shipped) — "park it"; re-open only on the owner's ask (approved 2026-12-02)
- 2026-12-04 — #497 CI idea: a High-contrast look can't ship unreadable text without failing CI — APPROVED (shipped) — no reason given
- 2026-12-04 — #473 CI idea: a durability-gate failure keeps Playwright's call log, so it can be diagnosed — APPROVED (shipped) — no reason given
- 2026-12-03 — #474 CI rule: close an idea not approved within 21 days — APPROVED (shipped) — no reason given (approved 2026-12-02)
- 2026-12-03 — #476 Frequency-family rows squeeze long exercise names mid-word (layout decision) — APPROVED (shipped) — no reason given
- 2026-12-03 — #440 CI idea: a Rolodex deploy the leak scan could not verify gets re-checked or reported, not left red — APPROVED (shipped) — no reason given
- 2026-12-03 — #435 CI idea: a nightly that cannot reach the live site still leaves an issue — APPROVED (shipped) — no reason given
- 2026-12-02 — #439 CI idea: the performance gate fails a regression the size of the one it was built for — REJECTED — no reason given
- 2026-12-02 — #438 CI idea: Home paints as fast on a first visit as a bundled workout page — REJECTED — no reason given
- 2026-12-02 — #436 CI idea: one new low-contrast element fails the contrast gate — REJECTED — no reason given
- 2026-12-02 — #428 CI idea: a reload keeps the weight you are working at — REJECTED — "not approved within 21 days" (21-day rule, #474)
- 2026-12-02 — #427 CI idea: the first set is on screen when a day opens — REJECTED — "not approved within 21 days" (21-day rule, #474)
- 2026-12-02 — #426 CI idea: Start Day N opens day N — REJECTED — "not approved within 21 days" (21-day rule, #474)
- 2026-11-30 — #457 CI idea: a push still shows on iPhone when the service worker can't run — REJECTED — "re-file once #421 can measure push delivery, with a measured shown/sent ratio"
- 2026-11-30 — #414 CI idea: a safe first session back after a long break — REJECTED — no reason given (approved 2026-11-01, then closed as not planned)
- 2026-11-14 — #429 CI idea: a set logged with no weight does not pass silently — REJECTED — no reason given
- 2026-11-14 — #415 CI idea: a workout you forgot to finish still lands in History — REJECTED — no reason given
- 2026-11-03 — #416 CI idea: one network blip files one crash type, not twenty — APPROVED (shipped) — no reason given
- 2026-11-01 — #421 Initiative: cross-app ops signals — event log, ops state, metric baselines (MC Training first) — APPROVED (owner-filed initiative) — no reason given
- 2026-11-01 — #414 CI idea: a safe first session back after a long break — APPROVED — no reason given
