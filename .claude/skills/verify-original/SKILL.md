---
name: verify-original
description: >
  After a deploy, send agents to the live app to confirm the flagship programs are exactly as
  written, that training styles switch the way the owner approved, and that a workout can be
  trained start to finish in every style. Use after merging anything that touches a flagship
  page, a program engine or a training style, and when the owner asks if the original is safe.
---

# Verify the original after a deploy

The machine checks in `live-qa.yml` (job `originals`) compare every workout. The agents look for
what a comparison cannot see: something that reads wrong, confuses, or breaks in an order no
script tried. Rules and decisions: `training-styles-roadmap.md`.

## 1. Wait for the deploy

Confirm the "Deploy to GitHub Pages" run for the merged commit passed, then that the live QA run
after it finished. Read its `originals` job. If it is red, stop and tell the owner first.

## 2. Send the agents

Send them together with the Agent tool, `general-purpose`, each with its brief below. Before
styles are built (no `mc-style.js`), send only the first two.

| Agent | Brief |
|---|---|
| Original | On the live site with nothing chosen, open two workouts from each of the seven flagships, in different splits, weeks and levels. Compare every lift, set, rest and note with `tools/level-programs.js`. Say what differs. |
| Athlete | Train one Mike Cross and one Strength & Supersets workout as written, by tapping: log sets, close and reopen the app, finish, read History, open next week. Say what is lost, wrong or confusing. |
| Switcher | On every program page and three split pages: change style, change back, change half way through a workout, change level, open a second phone. Compare with the switching rules in the roadmap. |
| Low reps, Pyramid, Tempo (one each) | Train a workout in this style on all seven programs. Check sets, reps, rests and notes against the style's rules, the suggested weight next time, and that no protected lift moved. |

Every brief also says:

- Use Playwright at 390 x 844 against the live URL, through `tools/site-mirror.js`. Use
  `tools/fake-cloud.js` for the account, so nothing reaches the real database. Never sign in.
- Change no file in the repository; write scripts in the scratchpad. At most two browsers at once.
- A finding needs steps that reproduce it twice, what was expected and where that rule is
  written, and a screenshot. No finding is a valid answer. List what was not checked.

## 3. Check, then report

Reproduce each finding yourself before repeating it. Then tell the owner, in this order: is the
original as written, do the switches work, did every test workout finish, what was found, what was
not checked. A real fault in the original means reverting the merge now; say so and do it only if
the owner has agreed to that, otherwise ask.
