# Programs tab refresh — roadmap

Opened 2026-12-05. Owner review of two artifacts ("Programs Tab Layout
Review" and "Program Card Design Review"); this file records what was
decided and what shipped.

## Decisions on record (owner, 2026-12-05)

- **Layout:** compact list on phones, two-across grid from 560px wide, for
  both the flagship and the partner sections.
- **Build changes 1–4 of the layout review; not change 5.** No filter row,
  so no `goal` field is added to `mc-pm-data.js`.
- **Card look: D, corner glow** (the owner wrote "flow design"; read as the
  glow option, the only one near that name). The reviewer recommended B,
  quiet surface; the owner chose D.

## Scope (one phase, one PR)

1. **Compact cards.** `catCardHTML()` in `dashboard.html` drops the
   "Flagship"/"Partner" tag and puts the icon on the name's line. Cards go
   from 228px to about 150px at 390px wide.
2. **Same-shape facts.** Each program carries `facts` (a short list of chips)
   in `mc-pm-data.js`, shown under a "Best for …" line built from its
   existing `forWho`. A fact the app does not state is left out, never
   guessed (days a week are known for 3 programs only). `meta` stays: the
   Home rail still shows it.
3. **Current program once.** The pinned card gets a Continue button that
   deep-links to the current day (`<href>?day=<workoutId>&week=<n>`, the
   same link Home's day module opens); a rest day or a program without a
   schedule falls back to `openActiveProgram()`. In the list the current
   card keeps a small "Current" label and no longer breathes; the pinned
   card still does.
4. **Tools row.** Exercise Library, Build a Program and Collections move from
   the bottom of the tab into one three-across row under the pinned card.
5. **Corner glow.** `tools/gen-program-css.py` emits the glow look for the
   Programs tab cards, dark and Sand. Each card keeps a 1px top edge in its
   program colour, so `tools/check-program-colors.js` still matches every
   card to `mc-pm-data.js`, and the colour still reads in Sand, where the glow
   is weakest. The Home rail cards are unchanged.

## Gates expected to move

- The visual ratchet and the contrast ratchet may need a CI re-baseline
  (`rebaseline-visual.yml`) once the owner has seen the result.
- `check-program-colors.js`, `gen-program-css.py --check`,
  `check-design-tokens.js` and `check-touch-targets.js` must stay green.
