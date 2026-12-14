# Motion and the family look (Beyond the fixes, D5)

Owner direction: "Beyond the fixes" design-first plan, phase D5, started after
D4 merged (#544, 2026-12-14: "Merge D4, start D5"). The plan's two items:
**motion and feedback** (a press state on every control, a pop on a tick,
numbers that count up, skeleton rows while data loads, all off under reduced
motion) and **a family look** (the three install icons redrawn on one grid).
This is MC Training's half; Cross Household and the Cookbook follow in their
own phases.

## What the code already does

- **Haptics:** every tick calls `MC_HAPTICS.tap()` (a PR calls `.pr()`), gated
  by the Vibrate preference. Nothing to add.
- **Reduced motion:** `base.css` stops every animation and transition under
  `data-motion="off"` and under the OS's reduced-motion setting. New motion only
  has to be a CSS animation or transition, or read the same two switches in JS.
- **Press states:** 40-odd controls have their own `:active` rule (week tabs,
  rest chips, Finish buttons, day rows). Most buttons have none.
- **Loading:** Stats paints nine cards as the word "Loading…" before it
  renders them.
- **Install icon:** a blue-to-violet gradient (`#1e3a5f`, `#1e0a3c`) behind a
  filled dumbbell and the letters "MC". The gradient is the cool hue the
  design system has banned everywhere else, and the 72px text turns into an
  unreadable smudge at home-screen size.

## What D5 adds

1. **A press state on every control.** `base.css` sets a brightness dip on
   `:active` for every enabled button and `[role="button"]`, inside `:where()`.
   That has zero specificity, so any control that already has its own
   `:active` rule keeps it. It uses `filter`, not `transform`, because many
   fixed and centred controls position themselves with a transform that a
   generic `scale()` would overwrite.
2. **The tick pops.** Ticking a set (`onCheck` in `mc-setlog.js`) adds
   `.mcl-pop` to the check for one 280 ms scale animation. A repaint on load
   does not pop; only the moment of the tick does.
3. **Session Complete counts up.** The sets ring sweeps from empty to its
   value, and the sets count and the pounds moved count up from 0 over about
   0.6 s. With motion off, the final figures are written at once. Screen
   readers get the final text, because the counter writes only into an
   `aria-hidden` copy.
4. **Skeleton rows on Stats.** The nine "Loading…" cards show three shimmer
   bars (`.mc-skel`) with `role="status"` and a hidden "Loading" label. The
   shimmer stops under reduced motion and leaves static bars.
5. **One icon grid, MC Training's mark on it.**
   - Grid, shared by all three apps: a 512 canvas; corner radius 128 for the
     "any" icon and a full bleed for the maskable one; the mark sits in a
     centred 352 box (scaled to 0.8 for maskable); strokes 40 wide with round
     caps and joins; one flat, warm, dark or brand-colour ground; no text.
   - MC Training: a gold (`#d4af37`) stroked dumbbell on `#0b0b0d`, as in the
     plan's mockup. `icon.svg`, `icon-maskable.svg`, the four PNGs and
     `apple-touch-icon.png` are rendered from the SVG by
     `tools/render-icons.js`, so the PNGs can never drift from it.

## Decisions

- **The tick stays green.** The mockup's tick is gold, but the done state is
  the app's success colour, and D3 kept gold for actions. The pop is the change.
- **No new module.** Each piece lives in the file that owns the element, so
  no page loads anything new.
- **The icon grid is written down here** so Cross Household and the Cookbook
  draw their marks to the same numbers in their own D5.

## Gates

- `check-design-tokens.js`: no cool neutral comes back through the icon.
- Contrast, touch targets, sheets-open, journey, durability and the visual
  ratchet: the press state and pop change no layout. The skeleton is a short
  pre-render state, and the visual ratchet's page is captured after render.
