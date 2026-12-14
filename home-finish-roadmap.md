# Home and Session Complete, visual pass (Beyond the fixes, D3)

Owner direction: "Beyond the fixes" design-first plan, phase D3, approved after
D0–D2 merged (#542, 2026-12-14: "Merge D0–D2 first", then D3). The plan's
MC Training mockups: gold as the only action colour, a program track that shows
where you are in the block, Start within thumb reach, distinct nav icons, and a
finish worth seeing (a sets ring, PR medals and the track).

## What the code does today (fixture athlete, 390x844)

- **Home's day card** (`mc-day-hero.js`, mounted into `#dmHero`) opens with a
  168px patterned band (`.mdh-art`) that carries only a 46px icon tile. Start
  sits at y≈688. On a 375x667 phone the band pushes Start under the bottom nav.
- **Violet actions.** The current day's mark in the week bar takes the
  program's colour (`--mwb-accent`); for The Modality Matrix that is indigo
  `#6f77e0`, beside a gold Start. Home's "Back up now" is violet too.
- **Nav icons.** Conditioning and Nutrition are both flame-shaped outlines
  (`mc-nav.js` and `dashboard.html`'s own tab bar), and History is a calendar,
  the same glyph as the calendar button in Home's top bar.
- **Session Complete** (`mc-finish.js`) leads with an emoji, then strain, the
  muscle map, a 2x2 grid (Duration, Sets, Volume, PRs) and PR chips. It never
  says how many of the planned sets were done, or where the session sits in
  the block.

## Decisions

1. **Gold marks what you can do; the program's colour marks whose it is.**
   Start, the current day's mark and Home's backup button go gold. The icon
   tile and the "current program" glow keep the program's colour (UX hybrid A,
   glow option 4, stays as decided).
2. **The track replaces the band on Home only.** `MC_DAY_HERO` takes
   `compact: true` and a `trackHtml` slot; the Programs tab and program pages
   keep the band. One segment per week of the block: weeks before the current
   one filled, the current one ringed, later ones dim, each phase a step
   darker, a deload week marked. It reads `MC_PROGRAM_PROGRESS` and stores
   nothing.
3. **Thumb reach is measured, not described.** At 375x667 and 390x844 with the
   fixture, Start is fully on screen, above the bottom nav, with no scroll.
4. **Icons by meaning:** a pulse line for Conditioning, a fork and knife for
   Nutrition (the same glyph as Home's nutrition button) and a clock for
   History. Both tab bars change together.
5. **Session Complete leads with the work done.** A ring of sets logged against
   sets planned, "<split> done", a line with duration and pounds moved, one
   medal per PR, and the block track when the session belongs to a program
   record. Strain, the muscle map, Save card, the push offer and Refuel stay.
   The emoji and the 2x2 grid go: the ring, the line and the medals carry the
   same four figures. No new Share button; Save card already shares.
6. **Home shows figures, never a verdict** (command-center decision on
   record). No tiles are added.

## Phases

- **D3.1** `mc-track.js` (`window.MC_TRACK`), the one renderer of the track,
  shared by Home and Session Complete. The compact day card on Home, gold
  actions, and `tools/check-home-hero.js` (layout shard): Start on screen above
  the nav at both sizes, the actions gold in both themes, the track present
  with the current week marked.
- **D3.2** Nav icons in `mc-nav.js` and `dashboard.html`.
- **D3.3** Session Complete in `mc-finish.js`; `mc-track.js` loads on demand,
  the way `mc-nav.js` loads `mc-dock.js`.
- **D3.4** Gates, the visual ratchet re-baselined by its workflow, the tour
  copy, and the PR.

## Status (2026-12-14)

D3.1–D3.3 built on one branch: `mc-track.js`, the compact day card on Home
(`compact`/`trackHtml` in `mc-day-hero.js`), gold actions, the pulse / fork
and knife / clock tab icons in both tab bars, and the new Session Complete.
`tools/check-home-hero.js` runs in the layout shard. Start's margin above the
nav at 375x667 is about 10px in the sandbox, so a CI font difference is the
first thing to suspect if that gate fails there.
