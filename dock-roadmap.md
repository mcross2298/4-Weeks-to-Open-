# One dock for fixed bars (Beyond the fixes, D2)

Owner direction: "Beyond the fixes" design-first plan, phase D2, approved
2026-12-14 ("Start D2"). The plan's card: register every fixed bar with one
dock, which stacks them and reserves their total height, so nothing relies on
a guessed offset.

## What the code does today

Each fixed bar places itself, and each one guesses the room it needs:

- `mc-cond.js` raises its bar above a Finish bar by measuring it (B-TAP-503),
  but still reserves a fixed `padding-bottom:86px`; the measured stack can be
  taller than that.
- A crawl of every page, at rest and with a set ticked, finds **no control
  under a bottom bar today**. Its one hit, the goal stepper on
  `turn-and-burn.html`, was a false positive: the stepper sits in a collapsed
  card (`max-height:0`), so it is clipped, not covered. The gate skips
  clipped controls for that reason.
- The fleet audit's dock findings (B-TAP-001, -002, -005, -007, -504,
  -505) were fixed one at a time in its batches 2, 6 and 7. Each fix was local,
  so the next bar added anywhere can collide again.

## Decisions

1. **Bottom edge only.** A top bar covers content only at scroll 0, and the
   offline-banner case (B-TAP-505) is already fixed. The top edge can join
   later through the same module if a crawl finds a case.
2. **Measure, don't register.** The dock finds every visible fixed bar
   anchored in the lower part of the screen (at least 60% of the width, under
   half the height, not a dialog or sheet, and taking taps). A bar nobody
   registered is still counted, which is the point: the failure we are
   preventing is a bar someone forgot about.
3. **It only ever adds room.** Body `padding-bottom` becomes
   `max(the page's own padding, dock height + 8px)`; 8px is the owner's
   spacing floor. Pages that already reserve enough do not move: 14 of 148
   change, none of them a visual-ratchet page.
4. **Stacking is opt-in.** `MC_DOCK.stack(el)` sits a bar on top of the other
   bottom bars. `mc-cond.js` uses it in place of its own lift. Bars that place
   themselves today keep doing so.
5. **Back and Escape** already close the topmost layer first (`mc-sheet.js`,
   R5), and the z-index scale is `base.css`'s. Nothing changes there.

## Phases

- **D2.1** `mc-dock.js` (`window.MC_DOCK`), loaded by `mc-sw-update.js` and
  `mc-nav.js` the way `mc-nav.js` loads `mc-sheet.js`.
- **D2.2** `mc-cond.js` stacks through the dock. `tools/check-dock.js`
  crawls every page at rest and with a set ticked, scrolls to the bottom and
  fails on any control whose centre is under a bottom bar. It runs in the
  `layout` shard.
