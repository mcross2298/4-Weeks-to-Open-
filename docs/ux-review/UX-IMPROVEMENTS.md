# MC Training — UX/UI improvements (proposal)

Audited 2026-11-30 against `main @ 963364b`. **This is a proposal only.** Nothing in the app was changed. The one repo edit outside `docs/` puts `docs` on `content-manifest.json`'s `scratch` list, so the review never ships to either build.

Mocks and the visual review: [`mocks/index.html`](mocks/index.html) (open it with the local server running; image paths are relative). Screenshots: `screens/before/` (38) and the later `screens/after*/` sets were removed from the tree on 2026-12-13 (fleet audit B-RED-002: 18 MB that every clone and CI checkout paid for). They are kept at commit `28c986e`: browse https://github.com/mcross2298/4-Weeks-to-Open-/tree/28c986ea4e9497fca9f7b72bb83720c76564b998/docs/ux-review/screens or run `git show 28c986e:docs/ux-review/screens/<dir>/<file>.png > shot.png`; the mocks page loads its *Before* shots from that commit. Earlier, `screens/benchmark/` removed on 2026-12-01 (app audit B-10): this repository is public, so household-app screens are not kept in it, fixture or not. §4 and Addendum 2 describe the patterns in words.

**What "verified" means here.** Everything marked *measured* was read from the code or a headless render in this session. Anything that came from the brief and was not re-checked is marked *(brief)*. Effort scores are estimates, not measurements.

---

## 1. Alignment

| Round | Question | Answer |
|---|---|---|
| 1 | Use context | **Mid-workout** |
| 1 | Drill-in style | Build an HTML review of the whole project showing the current design and proposed designs for **option 1 (bottom sheet)** and **option 4 (mix by module type)** |
| 1 | Visual latitude | Mock **Refine gold/black**, plus a couple of **Bigger redesign** directions (clarified in round 3) |
| 1 | Deliverable | **Proposal doc only** |
| 2 | Theme model | **Day/Night looks + Match phone** |
| 2 | Palettes | **Onyx, Sand, Warm graphite, High contrast** (all four) |
| 2 | Extras | Owner's note: *programs must keep their unique identity; strengthen the design and options, don't lose it* |
| 2 | Home layout | **Show me options** |
| 3 | Redesign directions | **Bigger redesign** |
| 3 | Extras | **Live try-on (Keep/Revert), Compact density, Reduce-motion switch** (no Saved looks) |

Standing constraint from round 2: **a program's color is its identity, never decoration and never data.** Every proposal below carries the `mc-pm-data.js` colors unchanged.

---

## 2. Audit summary + tappable module inventory

**Summary (measured).** The session surface is in good shape. R6 already enforces 48px, 8px spacing and 13px text there (`check-journey.js` SWEEP). The friction is around it:

1. **Home leads with admin.** At 390px the order is kcal goal → backup prompt → resume card → *Current Program*. Today's Start button sits ~800px down, below the fold on a 844px screen once the "Session saved" toast is up (`screens/before/dashboard-full-dark-390.png`).
2. **10 overlay families, one behaviour, ten looks.** `mc-sheet.js:49` adopts `.mc-menu-overlay`, `.fw-modal-overlay`, `.fw-recap-overlay`, `.acct-overlay`, `.mct-overlay`, `.mcgs-overlay`, `.mcq-overlay`, `.bc-overlay`, `.mcis-overlay` and `.mc-pm-overlay`. The exercise ⋯ menu is a floating, inset card with emoji, no header and no ✕ (`screens/before/workout-sheet-*-390.png`). No sheet has a URL. `mc-sheet.js` records history state but reads no `?sheet=` param.
3. **Sand half-breaks.** See §3.
4. **The accent colors data.** On `workout-logs.html` the light block sets `.stat-num`, `.set-data` and `.set-pr` to `var(--accent)` (lines 60, 68). `mc-theme.js` makes `--accent` program-adaptive, so with Modality Matrix active the stats and every set weight render in `#6f77e0` (`screens/before/history-sand-390.png`). That is a program color used as data, and it's the opposite of the identity rule above.

### Inventory (390px, fixture athlete, both themes; *measured*)

| Screen | Module | Tap result now | Back path | Deep-linkable? | Smallest target | Issues |
|---|---|---|---|---|---|---|
| Home | kcal goal strip | Nutrition | nav | `?tab=nutrition` | 354×46 | under 48; outranks today |
| Home | Backup prompt | Back up / Later | — | no | ≥48 | violet button (seen in the render; source value not traced): a third accent |
| Home | Resume card | Opens workout | Back | page | ≥48 | duplicates the Today hero |
| Home | Week strip ‹ › | Page week | — | no | **44×44** | under 48 |
| Home | Week day pills | Select day | — | no | **45×55** | width under 48 (the 7-in-320 ceiling F0 recorded) |
| Home | Today hero | Start Day N → `cat-strength.html?day=` | Back | yes | ≥48 | toast overlaps it on load |
| Home | Coach Note | Expands | — | no | ≥48 | large empty band above it |
| Home | "History ▸" header | Toggles calendar | — | no | div | **a `<div>` with `cursor:pointer` and `aria-expanded`, no role or keyboard path** (`mc-calendar.js`). Collapsed, it reads as a stray heading stacked on "Programs" |
| Home | Program rail | Landing | Back | page | ≥48 | — |
| Home | Readiness row → Stats | `stats.html` | Back | page | ≥48 | — |
| Home | Training Tools tiles | Pages | Back | page | ≥48 | static icon, no chevron, can't tell what's tappable |
| Program landing | Back | Home | — | — | ≥48 | **invisible in Sand**: icon stroke hardcoded `#e8e2d5` (`mc-program-hero.js:213`) |
| Program landing | FLAGSHIP chip | Programs | Back | — | **94×23** | a link at 23px tall |
| Program landing | Overview / Program list tabs | Swap | — | no | ≥48 | — |
| Workout day | ← All days | Day list | sheet-spent history | `?day=` | **100×44** | under 48 |
| Workout day | Set ✓ / inputs | Log | — | — | ≥48 | — |
| Workout day | Rest row | Inline timer | — | — | ≥48 | rest panel is gold (accent = state) |
| Workout day | ⋯ meatball | Menu overlay | Escape/Back | **no** | ≥48 | floating card, no header, no ✕, 8 items in one flat list |
| Workout day | an unlabelled ✕ | — | — | — | **15×17** | in the session toolbar region; source not traced in this pass |
| History | Sessions / Programs toggle | Filter | — | no | **173×38** | under 48 |
| History | Clear All | Confirm | — | — | **358×42** | destructive control, under 48 |
| History | Log card | `workout-detail.html` | Back | `?id=` | ≥48 | long-press to delete is undiscoverable |
| PM Mode | Section chips | Scroll | — | no | **≈126×33** (×9) | under 48 |
| Conditioning (`hell-week`) | Finish Workout | Finish | — | — | **362×34** | under 48 |
| Conditioning | Guided timer / Log result | Timer / log | — | — | **128×38 / 114×40** | under 48 |
| Settings | rows, switches | Staged | — | — | ≥48 | clean |

Counts are from a probe of visible `a, button, [role=button], [onclick], input, select` at 390×844. Below-the-fold controls were included, and hidden ones excluded. Zero page errors on all 16 renders.

---

## 3. Theme coverage audit (*measured*)

| Check | Result |
|---|---|
| Pages | 145 `.html`, 120 `.js` (matches the brief) |
| First-paint theme | **All 145** carry the generated head boot (`tools/apply-head-contract.py:130`), which stamps `data-theme="light"` and `theme-color` before render, plus density, motion and text size (`:142–144`). No flash by construction. *Not* hard-reload-tested on a device. |
| Match phone | **Missing.** `prefers-color-scheme` appears only in `sw.js`. `mc_theme_mode` is `'dark' \| 'light'` only. |
| Locked dark | **10 pages** carry `<html data-theme-lock="dark">`: `45-minute-burner`, `battle-ropes`, `boxing-camp`, `boxing-routine`, `driveway-demolition`, `full-body-pyramid`, `hell-week`, `popeye`, `the-500`, `turn-and-burn`. The reason is recorded in `mc-appearance.js` (no light grammar in `conditioning-elite.css`). |
| `mc-appearance.js` header | Still says "dashboard chrome only". That's stale: `mc-light.css` is on 140 pages and `base.css` on 143. |
| Half-themed (measured in render) | `pm-mode-overview.html`: dark hero, light ink `rgb(28,26,23)` title, unreadable. `cat-*.html` via `mc-program-hero.js`: invisible back icon. History: program accent as data color. |
| Contrast, light | `check-contrast.js`: **251 findings on 144 pages, none over budget**. Top: `pm-mode-overview` 82, `pmc-workout` 30, `full-body-pyramid` 15 |
| Contrast, dark | `--dark`: **56 findings, none over budget**. 6 pages improved and can lower their budget |
| Contrast, what's *not* covered | Pages at rest only: open sheets are unmeasured except Session Complete (`check-tap-intent.js` LIGHT pass). There's one palette per mode, so no palette × accent matrix exists to run. |
| Run environment | Agent sandbox with fonts routed through `tools/font-cache.js`. Per CLAUDE.md a count is portable to CI and a rasterised measurement is not. |

---

## 4. Benchmark gap table (Cross Household → MC Training)

| Cross Household pattern | MC Training today | Status | Evidence |
|---|---|---|---|
| Day/Night looks + Match phone | One `mc_theme_mode`, dark/light | **Missing** | `mc-appearance.js:17`; CH `js/theme.js:1–15` |
| Whole-app theme coverage | 135 pages themable, 10 locked with a reason, 3 known half-themed surfaces | **Partial** | §3 |
| Accent never colors data | History numbers and set weights use the program-adaptive accent | **Missing** | `workout-logs.html:60,68`; `mc-theme.js:121`. CH `DESIGN-THEMES.md` § Accents |
| Density tokens | `data-density` scales a `--density` multiplier on some components. `--sp-1…8` exist but density doesn't drive them | **Partial** | `base.css:328–334`; CH changes 7 `--space-*` tokens only (`DESIGN-THEMES.md` § Density) |
| Reduce-motion switch | Exists (SP3): `data-motion="off"` + Settings switch | **Exists** | `base.css:337`; `workout-settings.html:247` |
| Live try-on | Settings is staged Cancel/Save, so the preview is on the Settings page only | **Partial** | `workout-settings.html:206–256`; CH `js/theme.js:155` (`tryOn`/`revert`) |
| CI a11y across every theme | Contrast ratchet in dark + light; 48px enforced on the session surface only | **Partial** | `verify.yml`; CH `scripts/check-a11y.mjs:71–75` (route × palette × accent × light/dark) |
| Frequency-ordered home | Order is set by feature history, not frequency | **Missing** | §2 |
| Bottom-sheet contract | Behaviour shared (`mc-sheet.js`), visuals not (10 families) | **Partial** | `mc-sheet.js:49`; CH `css/styles.css:1666–1712` |
| Deep-linkable drill-ins + aliases | Days and weeks yes (`?day=`, `?week=`, `?tab=`); sheets no; no alias map | **Partial** | CH `js/app.js:18` (`ALIASES`), `js/views/dashboard.js:300` (`?sheet=payday`) |
| Tap-any-figure explainer sheets | None | **Missing** | CH `js/views/forecast.js:216` |
| Sibling stepping | Week tabs step a day's prescription; no swipe between days or exercises | **Partial** | CH `js/views/banks.js:410` |
| Features registry → nav/tour/tabs | Nav in `mc-nav.js`, tour in `quick-tour-data.js`, tabs per page. Three lists | **Missing** | CH `js/features.js` |

Taken as patterns only. No navy, no finance palette values, no finance copy.

---

## 5. Token audit (*measured*, comments stripped, generated bundles + vendor + catalog excluded)

| Literal | Count | .html | .css | .js | Worst files |
|---|---|---|---|---|---|
| Hex color | 8,156 | 6,256 | 1,031 | 869 | `conditioning-elite.css` 379, `dashboard.html` 263, `base.css` 169*, `the-500.html` 168 |
| `font-size: Npx` | 2,661 | 2,265 | 56 | 340 | `mc-macros.js` 79, `the-500.html` 67, `45-minute-burner.html` 66 |
| `border-radius: Npx` | 1,437 | 1,108 | 159 | 170 | `dashboard.html` 74, `conditioning-elite.css` 68 |
| Duration literal in `transition`/`animation` | 361 | 273 | 54 | 34 | `dashboard.html` 29, `conditioning-elite.css` 19 |
| `box-shadow` literal | 437 | 259 | 132 | 46 | `conditioning-elite.css` 95, `dashboard.html` 34 |
| `var(--duration-*)` uses | **12** | | | | 7 duration tokens exist (`base.css`), almost unused |

\* `base.css` hexes are mostly token *definitions*, and the program/day color literals are governed by `check-program-colors`/`check-day-colors`. Both counts overstate the drift. The gate that matters, `check-design-tokens.js`, passes (56 px font-sizes / 149 distinct hexes / 84 off-scale radii in `.css`, all within ratchet). It reads `.css` only for sizes and radii, so **2,265 inline `font-size` px literals are outside every gate.** Those literals are also why Larger text (SP3) doesn't reach them.

---

## 6. Scored ranking of all candidates

Score = Impact × Breadth ÷ Effort (1–5 each; mid-workout use weights impact).

| Candidate | I | B | E | Score | Picked |
|---|---|---|---|---|---|
| Home layout by frequency | 4 | 3 | 2 | **6.00** | ✅ #1 |
| Unified drill-in system (+ deep links, tap-any-figure) | 4 | 4 | 3 | **5.33** | ✅ #2 |
| Whole-app theme coverage + CI matrix | 3 | 5 | 3 | **5.00** | ✅ #3 |
| Color roles + card grammar (merges "card grammar" and "history visuals") | 3 | 5 | 3 | **5.00** | ✅ #4 |
| Card & module grammar alone | 3 | 4 | 3 | 4.00 | merged into #4 |
| History visuals alone | 3 | 3 | 2 | 4.50 | merged into #4 |
| Theme system v2 (Day/Night, palettes, try-on, density) | 3 | 5 | 4 | **3.75** | ✅ #5: owner chose this model in round 2 |
| State coverage (skeleton/empty/offline) | 2 | 3 | 2 | 3.00 | folded into #2 drill-in states; offline already strong (R3) |
| In-workout ergonomics | 4 | 2 | 3 | 2.67 | R6 already did most of it; residual targets go into #3's gate |

Coverage: (a) themes #3 #5 · (b) layout #1 · (c) drill-ins #2 #4 · (d) visuals/states #1 #2 #3 #4.

---

## 7. The five improvements

### Improvement 1: Home ordered by how often you need it
Score: 4 × 3 / 2 = **6.00**     Covers: (b)(d)
Problem: today's Start button is ~800px down, below a kcal strip, a backup prompt and a resume card that repeats the hero (`screens/before/dashboard-full-dark-390.png`). The collapsed "History ▸" header reads as a broken heading and is a non-semantic `<div>` (§2 inventory). A load toast covers the hero.
Benchmark: CH Command (`ROADMAP-COMMAND-CENTER.md`, `js/views/dashboard.js`): a fixed order, most-wanted first. **Not** its verdict. MC Training's `command-center-roadmap.md` records "Home has no verdict".
Proposal: three fixed orders are mocked (`mocks/index.html#home`). **H1 Today first** is recommended for mid-workout use: Today card (resume folded in) → week strip → this-week progress → one status line (backup age · kcal goal) → programs rail → readiness → tools. Collapsible History becomes a plain "All logs →" row.

Design spec:
  Themes:     no new colors; every block reads existing tokens, renders in all 4 palettes × day/night
  Tokens:     `--sp-4` gutters, `--sp-6` between blocks, `--r-md` cards, `--hairline` ring
  Layout:     single column at 390/430; ≥900px two columns (today+week | progress+status), same order
  Type:       Today title `--fs-hero`/900; figures `--fs-3xl` tabular; labels `--fs-sm`/600
  Contrast:   unchanged surfaces (Onyx text 17.34:1, muted 4.94:1, measured from hex)

Drill-in spec (week day pill, figures on the Today card):
  Trigger: tap pill / tap "46 sets" · Container: sheet (option 4) · Header: "Day 3 · Back & Traps" + ✕
  Body: the day's existing `schedule` record (ex/sets/min/muscles), nothing new · Primary: "Go to Day 3 →"
  Secondary: none · Dismiss: ✕, Escape, Back, backdrop; focus returns to the pill
  Deep link: `?sheet=day&day=N` · States: empty (no schedule → custom programs keep `#heroCard`), offline (static data, works), completed (✓ + logId link, exists via `mc-program-progress.js`)
  Motion: 200ms `--duration-base` slide; none under `data-motion="off"` / reduced motion

Files touched: `dashboard.html` (markup order, status line), `mc-calendar.js` (header → link row), `mc-resume.js` (fold into Today card), `quick-tour-data.js` (documentation currency rule)
Acceptance criteria: Start fully visible at 390×844 with fixture + toast; order identical at 390/430/900; every Home control ≥48px; `check-tap-intent`, `check-journey`, contrast both themes pass; `check-docs-currency` passes
Freeze check: no change to `mc-pm-data.js`, schedules, or any training-logic module; Today figures diffed before/after (same numbers)
Risk / rollback: Home is the most bespoke page; ship behind one PR, revert is one commit. H2's dock would collide with `#mcRestEnd`/hop bar (T4 z-scale), so it is not recommended

### Improvement 2: One drill-in system, with deep links
Score: 4 × 4 / 3 = **5.33**     Covers: (c)(d)
Problem: 10 overlay families (`mc-sheet.js:49`), each with its own anatomy. The ⋯ menu has no header or ✕ and lists 8 flat items (`screens/before/workout-sheet-*-390.png`). No sheet is linkable. No figure explains itself.
Benchmark: CH `.modal` (`css/styles.css:1672`: 88vh, rounded top, sticky head with close), `?sheet=` handling (`js/views/dashboard.js:300`), "How this is worked out" (`js/views/forecast.js:216`).
Proposal: **option 4, mix by type** (`mocks/index.html#drill-ins`): sheets for facts and actions, full pages for programs and workouts, inline for set and rest rows. One visual anatomy in `base.css` (`.mc-sheet-v2`: grabber, sticky title + 48px ✕, body, one gold primary, safe-area padding), opted into per family. `mc-sheet.js` gains `?sheet=` open/close, and the ⋯ menu is grouped Today / This exercise / More.

Design spec:
  Themes:     sheet surface `--surf2` per palette; day palettes add a `--hairline` top edge (no drop shadow, the CH Midnight rule)
  Tokens:     `--r-xl` top corners, `--sp-4` padding, `--z-modal` (175, unchanged), `--duration-base`
  Layout:     bottom-anchored, max 88vh, full width < 640px; centered dialog ≥ 640px
  Type:       title `--fs-2xl`/800; rows `--fs-lg`/600; group labels `--fs-sm`/700 sentence case
  Contrast:   sheet text on Onyx `--ink-2` 17.34:1; Sand 14.34:1 (computed)

Drill-in spec (⋯ menu, stat explainer, day preview, account):
  Trigger: ⋯ / stat tap / pill tap · Container: sheet · Header: subject name + ✕
  Body: existing actions or the existing figure's parts (e.g. sets = prescription via `MCSetlogUtil.plannedSetCount()`), no new data
  Primary: one ("Open the workout", "Go to Day N") · Secondary: 0–2
  Dismiss: ✕, Escape, Back, backdrop; focus returns to trigger (`mc-sheet.js` already does)
  Deep link: `?sheet=ex-menu&ex=<key>`, `?sheet=stat&id=`, `?sheet=day&day=`, `?sheet=account`; unknown id → no sheet, no error
  States: loading (skeleton rows), empty ("Nothing logged yet"), offline (reads local stores, works), completed (✓ row)
  Motion: slide 200ms; off under reduce motion

Files touched: `base.css`, `mc-sheet.js`, `mc-card-actions.js` (menu markup only), `mc-account.js`, `dashboard.html`; new gate assertion in `tools/check-tap-intent.js`
Acceptance criteria: every adopted overlay has header, ✕ ≥48px, one primary; `?sheet=` opens each listed sheet from a cold load and Back closes it; `test-mc-overlay-stack.js` + `check-tap-intent.js` pass
Freeze check: menu actions call the same functions (`MC_CARD_ACTIONS`); no change to what Replace/Reorder do. **The known PM-mode replacement bug (`mc-card-actions.js`/`mc-replace.js`) is not touched**; restyling the menu does not depend on it
Risk / rollback: per-family opt-in class, so each family can roll back alone

### Improvement 3: Every page, every theme, gated
Score: 3 × 5 / 3 = **5.00**     Covers: (a)(d)
Problem: §3 half-themed surfaces (PM Mode title unreadable, landing back icon invisible in Sand); 2,265 inline px font sizes outside every gate (§5); 48px enforced only on the session surface, so History's toggle (38px), Clear All (42px), PM chips (33px), conditioning Finish (34px) and FLAGSHIP chip (23px) all pass CI.
Benchmark: CH `scripts/check-a11y.mjs` (route × palette × accent × light/dark, contrast + targets), `scripts/check-token-drift.mjs`.
Proposal: fix the three half-themed surfaces; add `tools/check-a11y-matrix.js` that renders every page × {390, 430} × every palette × {day, night} and counts contrast findings + controls under 48px, as a **ratchet** seeded from CI (never `--update` from a sandbox, per P4). The 10 locked conditioning pages keep their lock with the reason stated in `apply-head-contract.py`.

Design spec:
  Themes:     the matrix is the palette set from #5 (Onyx, Sand, Graphite day/night, High contrast day/night)
  Tokens:     back icon `stroke="currentColor"` + `color:var(--ink-11)`/light `var(--ink-3)`; PM hero ink pinned light in both themes (the `quick-tour-overview` fix shape)
  Layout:     none
  Type:       none
  Contrast:   targets: 0 new findings; PM Mode 82 → measured after fix

Drill-in spec: n/a (gate, not a module)

Files touched: `mc-program-hero.js:213`, `pm-mode-overview.html`, new `tools/check-a11y-matrix.js` + budgets JSON, `verify.yml`
Acceptance criteria: back icon ≥3:1 in all palettes; PM title ≥4.5:1; gate proven to fail on a planted 40px button and a planted dark-on-dark title before landing
Freeze check: CSS/SVG only on program pages; rendered text diffed identical
Risk / rollback: a ratchet, not a hard floor (W-I1 "red from birth" lesson)

### Improvement 4: Color roles: identity · action · status
Score: 3 × 5 / 3 = **5.00**     Covers: (a)(c)(d)
Problem: color means four things today. Program color paints History's data (`workout-logs.html:60,68`); gold paints the rest timer state (`screens/before/workout-day-settick-*`); a violet backup button is a third accent on Home; Training Tools tiles look identical whether tappable or not. The owner's rule is that program identity must stay **and** be strengthened.
Benchmark: CH "the accent never colors data" (`DESIGN-THEMES.md` § Accents), charts read `--chart-gold`.
Proposal: three roles, written into `base.css` and enforced by a check:
- **Identity** = the program's `mc-pm-data.js` color, used only for marks *about* the program: the 5px card spine, rail tab, landing hero band, chips. It's louder than today (direction B puts it full-bleed) and never used on numbers.
- **Action** = gold, once per screen: the primary button, the current tab.
- **Status** = `--success`/amber/`--danger`, the same in every palette: ticks, rest running, readiness.
Numbers become ink. Tappable cards get a chevron and `:active`; static tiles get none. A visual direction (A Refine / B Plate / C Scoreboard, `mocks/index.html#directions`) is chosen at the checkpoint.

Design spec:
  Themes:     on day palettes a program mark carries a 1px ink ring (`--ring`), because **6 of 10 program colors are under 3:1 on Sand** (computed: `mc` 1.63, `hv` 1.73, `ks` 1.87, `pmc` 2.71, `stndr` 2.80, `psu` 2.84). The ring makes the mark visible without changing the hue
  Tokens:     new `--role-identity` (= `--prog-color`), `--role-action` (= `--accent`), `--role-ok/-warn/-bad`; `--ring`
  Layout:     spine 5px left on cards, 4px top on rail tiles
  Type:       data figures `--ink-11`/`--ink-3`, tabular nums
  Contrast:   identity marks ≥3:1 with ring in all palettes; gold text on Sand 4.35:1 → gold limited to ≥14px bold or controls there

Drill-in spec (tap-any-stat on History and Stats):
  Trigger: tap a stat · Container: sheet (#2) · Header: stat name + ✕ · Body: how it is counted, from `MC_LOG.readAllWorkouts()` · Primary: "See in History" · Deep link `?sheet=stat&id=` · States: empty ("No workouts yet"), offline (local) · Motion as #2

Files touched: `base.css`, `mc-light.css`, `workout-logs.html`, `dashboard.html`, `mc-theme.js` (accent stops at chrome), `tools/check-design-tokens.js` (pass: no `--accent`/program color on `.stat-*`/set data)
Acceptance criteria: no program color or accent on any numeric data selector (gate); program spine visible ≥3:1 in all 6 palette/mode combos; `check-program-colors` + `check-day-colors` pass with **zero input changes**
Freeze check: `mc-pm-data.js` and `mc-theme.js` FALLBACK color values byte-identical; rendered program text identical
Risk / rollback: purely presentational; revert per file

### Improvement 5: Theme system v2: Day/Night looks
Score: 3 × 5 / 4 = **3.75**     Covers: (a)
Problem: one global light/dark toggle; no Match phone (`prefers-color-scheme` unused); density changes a multiplier not `--sp-*`; a bright gym has no high-contrast option.
Benchmark: CH `js/theme.js` (looks, `tryOn`/`keep`/`revert`, head snippet), `DESIGN-THEMES.md` (density, High contrast outlines).
Proposal: a **Day look** and a **Night look** per phone (palette + density), mode = Always day / Always night / Match phone. Palettes: **Onyx** (night: today's dark), **Sand** (Onyx's day: today's light), **Warm graphite** (night `--ink-3` ground; day `--ink-9` ground), **High contrast** (2px ink outlines, 3px focus). Gold accent kept everywhere. **Live try-on** previews across the app with Keep/Revert, adapted to Settings' staged Cancel/Save (S1–S7 decision) as "Preview on Home". **Compact density** moves `--sp-*` only; controls stay ≥48px. **Reduce motion** already exists (SP3) and is kept as is.

Design spec:
  Themes:     side by side in `mocks/index.html#palettes`
  Tokens:     palettes only re-point `--body-bg/--card-bg/--text/--muted/--border-*` onto the existing `--ink-*` ramp; no new hex except High contrast's pure `#000/#fff`
  Layout:     Settings → Appearance gains Day look / Night look rows; no new page or route
  Type:       unchanged scale; High contrast raises weight one step on muted text
  Contrast (computed from hex, text / muted / gold on card surface):
    Onyx night 17.34 / 4.94 / 8.82 · Sand 14.34 / 4.83 / 4.35 · Graphite night 13.88 / 9.02 / 7.06 · Graphite day 16.23 / 8.86 / 4.93 · HC night 21.0 / 12.76 / 9.99 · HC day 21.0 / 14.85 / 7.24

Drill-in spec (palette card in Settings):
  Trigger: tap palette · Container: inline preview + sticky Keep/Revert bar · Primary: Keep · Secondary: Revert
  Dismiss: leaving Settings reverts (CH rule) · Deep link: `workout-settings.html#appearance` · Motion: crossfade off under reduce motion

Files touched: `mc-appearance.js`, `tools/apply-head-contract.py` (head boot reads the look + `matchMedia`), `base.css` palette blocks, `workout-settings.html`, `store-registry.json` (**new key, e.g. `mc_look_v1`, device-local, not synced**)
Acceptance criteria: no flash on cold load of a deep page in each look (deep page hard-reload test); Match phone follows OS change live; Compact never puts a control under 48px (#3 gate); every palette passes #3's matrix
Freeze check: palettes never set a program or day color; `check-program-colors`/`check-day-colors` unchanged inputs
Risk / rollback: **needs stored UI state** (a new localStorage key). No Supabase change, but the brief says to stop and ask, so this is a checkpoint question. Locked conditioning pages stay locked unless given a light grammar.

---

## 8. Definition-of-done table

Not applicable. Nothing was built (the Phase 1 answer was "proposal doc only"). The checks run during the audit:

| Check | Result |
|---|---|
| Design-token gate | PASS (`check-design-tokens.js`) |
| Program / day color gates | PASS (10 programs, 267 day cards) |
| Contrast, light / dark (ratchet) | PASS: 251 / 56 findings, none over budget |
| Console errors on audited pages | PASS: 0 on 16 renders |
| No finance-repo private data read or copied | PASS: only design docs, CSS, theme/view code and the fictional fixture harness were opened; no `seed()`, `reference/`, `GO_LIVE/evidence/` or `supabase/` |
| Before + benchmark screenshots | PASS: 38 + 5 (the 5 benchmark shots were later removed, app audit B-10) |

## 9. Next action

The owner picks: (1) which of the five to build, (2) drill-in option 1 or 4, (3) visual direction A, B or C, (4) Home order H1, H2 or H3, (5) which palettes ship, and (6) whether #5's new device-local key `mc_look_v1` is OK. Each approved item then gets its own `ux/<slug>` branch and PR, with after-screenshots in every theme.

---

## Addendum (2026-11-30): page-by-page pass

The review page (`mocks/index.html`) now goes screen by screen: Home, Programs, Program page, Workout day, Exercise menu, History, Stats, Settings, PM Mode and Conditioning. Each shows a before/after pair, the changes tagged #1–#5, and the options with a recommendation.

**Correction to Improvement 4.** The program-colored numbers on History, Stats and Settings switches are not an accident. `mc-theme.js` (Phase 4.1, "program-adaptive accent") deliberately turns the whole accent into the pinned program's color on 14 shared-chrome pages. So it is a choice, with three options on the review page:
1. Keep today's behavior.
2. Identity marks only.
3. **Hybrid (recommended):** keep the program tint on chrome (eyebrows, the current nav tab, the page header), but never on numbers, set data or controls.

The hybrid keeps the Phase 4.1 feel, which is the owner's stated priority, and fixes the data problem.

**New findings in this pass (measured):**
- `stats.html` shows the same accent-as-data pattern, and 6 of its controls are under 48px, including the weekly-review arrows (`screens/before/stats-dark-390.png`).
- The Settings switches take the program accent: violet with Modality Matrix pinned.
- The 15×17px ✕ on the workout page is `mc-hints.js`'s first-use hint dismiss (`.mc-hint-x`).
- History's Clear All already confirms (`workout-logs.html:729`, `askDelete`).

**Recommended build order:** #3 → #4 (hybrid) → #1 (H1) → #2 (option 4, ⋯ menu first) → #5 (Onyx/Sand + High contrast, then Graphite).

---

## Addendum 2 (2026-11-30): why the finance app reads "bold and real"

The owner's observation was that MC Training looks a little cartoonish, while Cross Household looks bold and real. To test it, I measured rendered screens: 8 MC Training screens (fixture athlete) against 5 Cross Household screens (fictional household), both at 390×844, same probe.

| Signal per screen | MC Training | Cross Household |
|---|---|---|
| Emoji used as icons | 0–43 (Stats 43, History 20) | 0 (24px SVG line set, `js/icons.js`) |
| Text at weight ≥800 | 19–41% of characters | 0–4% |
| Figures with tabular numerals | 0–29% | 66–90% |
| Colored glows (blur ≥12px) | 6–8 on Home and Programs | 0 (flat cards, hairline in dark per `DESIGN-MIDNIGHT.md`) |
| Gradient surfaces | up to 11, and 49 on History in Sand (every `.set-row`) | 0–3 |
| Uppercase tracked labels | up to 17 | 0–8 |

Tree-wide, there are 2,595 emoji literals in 173 `.html`/`.js` files (comments stripped). The biggest sources are `pmc-data.js` (235), `cat-strength.html` (205) and `mc-data.js` (138), and in those files they are mostly `icon:` fields and superset markers.

**What changes in the proposal:**
- **Decision 2:** a new **D · Instrument** direction replaces A as the recommendation. It keeps A's structure and adds the finance app's restraint. The program page keeps B's full-width solid band.
- **Improvement #4** widens to "Real, not cartoon", in two PRs. The first moves emoji onto one line-icon set; the `icon:` fields in program data stay as they are, and a renderer maps each one to its line icon, so the freeze holds. The second covers the weight diet (400 body / 600 labels / 700 figures, 900 nowhere), tabular numerals on every figure, flat surfaces with no glows, one label per card, and the color roles (hybrid). Score: 4 × 5 ÷ 3 = 6.67 before splitting; it stays second in the build order, after #3's gate.
- **Program identity** moves from glow to flat solid color: a spine, a band on the program's own page, and a tab, with an ink ring in day palettes. No program color value changes.

**Not borrowed:** navy, the finance palettes and the system font stack (`DESIGN_ROADMAP.md`, Sep 2, 2026, keeps the two identities separate). Archivo and Manrope stay; the weights they are set at are what changes.

---

## Build log: Improvement #3, every page and every theme, gated (2026-12-01)

The owner approved direction D and #3 first. Branch `ux/theme-coverage`.

**The gate, `tools/check-touch-targets.js`.** It renders every page in three variants (dark 390, dark 430 and Sand 390), with the fixture athlete loaded and the real fonts routed. It counts two things per page:
- Controls under 48px. Height is measured on every control; width only on icon-only controls, because a width that depends on text doesn't reproduce across Chromium builds.
- Icon-only controls under 3:1 against their background, scored against the worst stop of any gradient behind them.

It is a ratchet, with budgets in `tools/touch-budgets.json`, and it's wired into `verify.yml` beside `check-tap-intent`. It takes about 2.5 minutes for 432 renders, run 4 at a time. I proved it fails on two planted regressions before landing: History's tabs back to 40px, and the back icon back to its cream stroke.

| Measured on the same tree, before → after | Before | After |
|---|---|---|
| Controls under 48px (432 renders) | 1,696 | **802** |
| Icon-only controls under 3:1 | 14 | **0** |
| Clean renders | 165 | **246** |
| Light-mode contrast findings (`check-contrast.js`) | 251 | **169** |
| `pm-mode-overview.html` light findings | 82 | **0** (budget lowered by hand) |

No page got worse.

**Fixed:**

*Sand*
- The program-page back icon on 14 pages. It was a hardcoded cream stroke at 1.05:1; it now uses `currentColor`, with a color per theme.
- PM Mode. The top bar painted the page's own dark `--bg` behind a title that `mc-light.css` had turned dark. The page's `:root` `--text` was never switched for Sand, so `mc-light.css`'s `var(--text)` drew 71 bold phrases white on cream. The section chips had light text on a light background. The hero now keeps its text light, in the `quick-tour-overview` fix shape.

*48px floor*
- Shared: `.fw-btn`, `.mc-day-back` (44 → 48), the conditioning bar buttons (`mc-cond.js`), the first-use hint ✕ (`mc-hints.js`, 48 pages) and the bundles regenerated from them.
- Single pages: Exercise Library's favorites (202 per page) and filter chips. That page's rule carried a second `min-height:44px` that overrode the first. Also History's tabs and Clear All, Stats' week arrows, mode toggle, top icon and Log weight, and Home's week arrows, nutrition strip, readiness strip and Browse all.
- Small groups of pages: PM Mode's chips, the week tabs on five split pages, the guide and instructions links on seven landings, and the four non-`base.css` landings' back links and schedule toggle.
- Program-page tier chip (21px tall): it keeps its size, and a 48px wrapper carries the tap and the button role.

**Not fixed here; ratcheted, and listed by the gate with `--verbose`:**
- The remaining 802 controls, mostly single-page components such as `.picker-workout` and `.round-btn`.
- The tour dots (`.dot-nav`), a geometric ceiling already on record (`W3-2`).
- 26 older `min-height:44px` floors from W-I2.

**Freeze check: PASS.** No diff in `mc-pm-data.js`, `pmc-data.js`, `mc-data.js`, `mm-data.js`, `exercise-catalog.js`, `program-overrides.json`, `mc-theme.js`, `mc-setlog.js` or `mc-suggest.js`. `check-program-colors` and `check-day-colors` pass with unchanged inputs.

### Definition of done (#3)

| Check | Result |
|---|---|
| Touch targets ≥48px on changed screens | **PASS** on every screen fixed. 802 remain elsewhere, ratcheted (WARN fleet-wide) |
| WCAG AA contrast in every theme | **PASS**, no page over budget (light 169, dark 56). The palette matrix arrives with #5 |
| No flash of the wrong theme on cold load | **PASS by construction**: the head boot is on all 145 pages. Not re-tested on a device |
| No half-themed page | **WARN**: PM Mode and the program back icon are fixed; the 17 branded-hero pages CLAUDE.md records are still ratcheted |
| Accent never used as data | **FAIL**, out of scope; this is #4 |
| Safe-area insets respected | **PASS**: no inset code touched; `check-topbar-inset` unchanged |
| Drill-ins dismiss, return focus, survive Back | N/A (#2) |
| Loading / empty / offline states | N/A |
| Token and design-token gates | **PASS** (`check-design-tokens`) |
| No broken links / leaks | **PASS** (`build-market.py --check`, `check-dangling-refs`) |
| Freeze check | **PASS** |
| No finance-repo private data read or copied | **PASS** |
| Before / after / benchmark screenshots | **PASS**: `screens/after/` has 28 shots, 7 screens × 2 themes × 2 widths |
| No console errors on changed pages | **PASS**: 0 of 36 renders |

Other gates run: `check-tap-intent` 52/52, `test-mc-overlay-stack` 18/18, `test-mc-session-durability` 89/89, `build-bundles --check`, `build-sw --check`, `apply-head-contract --check`, `check-docs-currency`, `check-single-impl` and `check-gesture-contract`. `check-journey` fails the same two `back link` width checks with and without this change; that is the sandbox Chromium artifact CLAUDE.md records (F3-5).

---

## Build log: Improvement #4, real, not cartoon (2026-12-01)

The owner chose direction D and the hybrid color rule. Branch `ux/real-not-cartoon`.

**What changed:**
- **`mc-icons.js`** (`MC_ICONS`): one 24px line-icon set (1.8 stroke, `currentColor`) for chrome, written in place via `data-mc-icon`. `MC_ICONS.strip()` drops a leading emoji from a label that comes from data, such as a program name, without changing the data. Program `icon:` fields are untouched. The module is not user-facing, so it is pinned in `check-docs-currency`'s `KNOWN_MODULES` and the tour has no new step.
- **Stats:**
  - Section titles, the eyebrow, PR markers, the readiness title and the link cards use line icons.
  - The decorative muscle emoji beside each readiness label is gone.
  - Figures are ink, not the pinned program's accent.
- **History:**
  - Eyebrow, tabs, section labels, duration and PR tags use icons or plain text.
  - Figures and set weights are ink.
  - Rows are flat in Sand; `mc-light.css` painted a gradient on every row.
- **Home and Programs:**
  - The constant `flagBreathe` glow is removed from the rail and the flagship cards. Each program keeps its solid top border and tint, from the generated CSS, which is untouched.
  - The Max-Out and Wrapped tools, the coach note and the nutrition strip use line icons.
- **Weight diet:** the heaviest components the probe named go to 600/700 (cards, tags, section titles, PR rows and labels).
- **Tabular figures** on `body` in `base.css`.
- **Settings:** switches are action gold in every program, not the pinned program's color.

**Measured** with the same probe and fixture as Addendum 2, dark 390, before → after:

| Screen | Emoji | Text ≥800 | Glows | Tabular figures |
|---|---|---|---|---|
| Home | 6 → 2 | 31% → 15% | 8 → 2 | 0% → 33% |
| Programs | 0 → 0 | 19% → 1% | 6 → 1 | — |
| History | 20 → 0 | 36% → 5% | 0 | 0% → 100% |
| Stats | 43 → 0 | 41% → 10% | 0 | 0% → 100% |

In Sand, History's gradient surfaces go from 49 to 1.

**Not changed in #4:** emoji inside program data and on the session surface (workout cards), which R1–R6's durability gates cover. That is a follow-up.

**Gates:**
- Contrast is unchanged in both themes (light 169, dark 56, none over budget).
- `check-touch-targets` budgets are tightened to 664.
- `check-tap-intent` passes 52/52.
- `check-design-tokens`, `check-dangling-refs`, `check-exports`, `check-docs-currency`, `build-sw --check`, `apply-head-contract --check` and `build-market --check` pass.
- The screenshot baselines are rewritten from CI by the one-shot job, because tabular figures change digit widths.

---

## Build log: Improvement #1, Home ordered by frequency (H1) (2026-12-02)

Branch `ux/home-h1`. The owner chose H1.

- **Today's session leads Home.** The nutrition Today strip, the notification ask, the backup reminder and the recovery strip were all above Current Program. They now follow it, in their old order. Nothing positions itself relative to them; that was checked by grep before moving them.
- **Resume sits with today's card.** `mc-resume.js` inserts its banner directly under the day hero (`.hero-wrap`) instead of above the Current Program header. The old placement remains as a fallback.
- **The History calendar header is a real control:** `role="button"`, focusable, Enter/Space, `aria-controls`, a state in its label, and 48px. Before, it was a clickable `<div>` only a pointer could reach.
- **Docs:** `quick-tour-data.js` and `quick-tour-overview.html` said the Today strip sits *above* Current Program. Both now say *just below*, per the Documentation currency rule.

**Measured** (fixture athlete, 390×844, dark): the bottom of the Start Day button is at **937px before → 712px after**. It was below the fold and is now fully on the first screen.

**Gates run locally:** `check-touch-targets` (dashboard 0 under 48), `check-fixture` 26/26, `check-tap-intent` 52/52, `test-mc-overlay-stack` 18/18, `check-dangling-refs`, contrast and `check-docs-currency` all pass. No console errors.

**Deliberately not done:** merging the backup and kcal into one status line. That needs `mc-backup-status`/`mc-recap` markup changes for a small gain. Both now sit below today's session, which was the point.

---

## Build log: Improvement #2, drill-in sheets and deep links (option 4) (2026-12-02)

Branch `ux/drill-ins`. The owner chose option 4: facts and actions open a sheet, while programs and workouts stay pages.

- **One sheet anatomy** for every `.mc-menu-overlay` sheet (`mc-card-actions.css`): on a phone it is a bottom sheet, edge to edge, with rounded top corners, a grabber, an 88vh cap and safe-area padding, and a hairline edge instead of a shadow. From 640px it becomes a centered card. The notes and tempo editors share it.
- **The exercise ⋯ menu** has a header with the exercise's name and a 48px ✕. The rows are grouped **Today / This exercise / Workout**, as text with no emoji. Every row keeps its `data-act`, so the action handler is unchanged. The PM-mode replacement bug is not touched.
- **Named, linkable sheets** (`mc-sheet.js`): a sheet with `data-mc-sheet-name` puts `?sheet=<name>` (plus its params) in the URL when it opens, and closing it puts the URL back. `MC_SHEET.register(name, open)` re-opens it when a page loads with that link. `MC_SHEET.explain(title, lines, name, params)` is a plain explanation sheet with a header ✕.
  - `?sheet=ex-menu&ex=N` re-opens the Nth exercise's menu.
  - `?sheet=stat&id=workouts|sets|prs` opens a figure's explanation on Stats or History.
- **Tap any headline figure:** the three stat boxes on Stats and History are buttons that open "how this is counted". The wording lives once, in `MC_LOG.EXPLAIN`, beside the readers that count the figures, so both pages say the same thing. Quick Tour updated.

**Verified by driving it in headless Chromium:**
- Opening the ⋯ menu sets `?day=1&sheet=ex-menu&ex=1`.
- Back closes it and restores `?day=1`.
- Loading that link re-opens the same exercise's menu.
- Stat sheets open, close (the URL cleans up) and deep-link on both pages.
- The ✕ is 48×48.
- No console errors.

**Gates run locally:** `test-mc-session-durability` 89/89 (sheets and Back included), `check-tap-intent` 52/52, `test-mc-overlay-stack` 18/18, `fa-repro` 23/23, `check-journey` 9/9 journeys (only the two known sandbox back-link width checks), `check-touch-targets`, light contrast, `build-bundles --check`, `build-sw --check`, `check-dangling-refs`, `check-exports`, `check-design-tokens`, `check-docs-currency`, `check-log-readers` and `check-single-impl` all pass.

## Build log: Improvement #5, Day/Night looks (2026-12-02)

**Owner decisions:**
- Add one device-local store, `mc_look_v1`.
- Palettes: Onyx, Sand, Warm graphite, High contrast.
- Program and day colours stay frozen.

**What shipped:**
- **Mode.** Settings → Appearance offers **Night**, **Day** or **Match phone**. Match phone follows the phone's own light/dark setting, live, through a `prefers-color-scheme` listener in the head boot.
- **A look for each side of the day.**
  - Night: Onyx (today's true black), **Warm graphite** (a warm charcoal canvas, `#171512`, for athletes who find OLED black harsh) or **High contrast**.
  - Day: Sand (today's light theme) or **High contrast** (white canvas, near-black text, stronger rules).
- **Live try-on.** A tap repaints the Settings page at once. Nothing is stored until **Save changes**. Cancel, or leaving, restores the saved look first.
- **Storage.** `mc_look_v1` = `{mode, day, night}`. It is device-only, like `mc_theme_mode`, and is registered in `store-registry.json`.
  - Settings still writes `mc_theme_mode` as the resolved switch, so every older reader and every gate that seeds it behaves as before.
  - A device with no look saved is unchanged: same output, same budgets.
  - Home's light/dark toggle (`mc-appearance.js`) turns Match phone into a fixed Day or Night and swaps the palette with it.
- **How a palette is applied.** It is a `data-palette` attribute set by the head boot (`tools/apply-head-contract.py`, all 144 pages regenerated). Its CSS sits in `base.css`, on the `--ink-*` ramp and the semantic tokens.
  - The browser chrome colour (`theme-color`) follows the palette. `mc-theme.js` was taught the same rule so it no longer stamps the default back over it.
- **High contrast reaches literal greys too.** Home and Stats set much of their secondary text as literal greys that no token reaches. The first build moved them hardly at all, which the measurement below caught.
  - Only under `data-palette="hc"`, a short list of secondary-text classes yields to `--muted`.
  - Accent and program colours are deliberately not on that list.
- **Compact density and Reduce motion** already existed (SP3) and are unchanged.
- **Not built: the "Preview on Home" button from the proposal.** Live try-on on Settings covers it, and a preview mode on Home would add a state that has to be cleared.

**Measured** with the fixture athlete at 390×844. Each cell is texts in view under the 7:1 contrast (AAA) line out of all texts in view, with the average ratio:

| Screen | Onyx | Night HC | Sand | Day HC |
|---|---|---|---|---|
| Home | 16/43 (10.4) | 7/43 (12.6) | 18/43 (9.4) | 8/43 (12.1) |
| Stats | 17/47 (10.6) | 8/47 (13.5) | 27/47 (8.8) | 10/47 (12.7) |
| History | 16/45 (11.5) | 1/45 (14.9) | 24/45 (10.0) | 6/45 (14.2) |
| Session (`mm-p1` day 1) | 14/42 (9.8) | 1/42 (12.7) | 33/42 (6.9) | 21/42 (9.0) |

What stays under 7:1 in High contrast is mostly program-coloured text (the Modality Matrix violet, the white day mark on it). That colour is program identity and is frozen by the brief.

**Verified in headless Chromium**, all with zero page errors:
- every look on Home, Stats and a workout session;
- Match phone switching live when the emulated phone flips;
- Save, Cancel and the Home toggle.

Screenshots are in `screens/after-5/`.

**Gates:**

| Gate | Result |
|---|---|
| Head contract, head-boot guard | 19/19 |
| Store coverage, design tokens, docs-currency, dangling refs, single-impl, sw, bundles, script manifest, topbar inset, market leak | all pass |
| Fixture | 26/26 |
| Touch | 664, OK |
| Light contrast | 169, OK |
| Dark contrast | 56, OK |
| Tap intent | 52/52 |
| Session durability | 89/89 |
| Journey | 9/9, with only the known sandbox back-link width artifact |

---

## Plan of record: Hybrid A (2026-12-02)

The owner reviewed the gap list (what the five UX PRs left unbuilt), three alternatives (Finish Instrument, Plate, Scoreboard) and five hybrid mixes, and chose **Mix A, "keep the signature, lose the noise"**:

- **Kept from the existing design:** program-tinted cards with their coloured top edge, the gold gradient Start, the week ring, the gold MC avatar, the coloured day pills, the day hero's hatched art band.
- **Changed:** emoji to line icons, spaced capital labels to sentence case, a quieter workout-day header.
- **Added:** glow option 4 (only the current program breathes) on the Programs cards, the Home rail and Home's current card; a pinned "Your program" card on Programs; two Home status rows; on the workout day, a ring set counter and set bars.
- **Left out:** the inner light and the edge sweep (a second motion beside the glow), full-bleed bands (Mix B), the docked Start.
- **Later, own PR:** collapsing finished exercises, because it changes how every card engine renders.

Build order: **PR 1** Home + Programs · **PR 2** workout day · **PR 3** colour-role gate, day-pill preview sheet, 48px backlog · **PR 4** collapse finished exercises.

## Build log: Hybrid A, PR 1, Home and Programs (2026-12-02)

- **Current-program glow.** `.is-current` on the active program's Programs card and rail tile (`data-prog`, set by `markCurrentProgram()` on every `renderHero()` pass), plus a "Current" dot in the program's tag colour. Home's day hero (`#dmHero .mdh`) and `#heroCard` breathe in the program's colour. The breathe reuses the per-program `--fs-rest/--fs-peak/--fs-ring` the generated card CSS already declares; a custom or published program gets gold defaults. It stops under `prefers-reduced-motion` and `data-motion="off"`, where the card keeps a static halo.
- **The S&S pulse is gone.** `ssEdge` (in `#e11d48`, not S&S's own `#c9505a`) and an icon pulse ran on Strength & Supersets whether or not it was yours, which is the glow the owner saw on their phone. Unused `.ss-glow`/`.ss-sheen`/`.ss-flag` rules went with it.
- **Your program, pinned.** `#yourProgSlot` above the flagship list: the name, "Week W of N · next: Day D · Title" from `MC_PROGRAM_PROGRESS` (the record Home's day module reads), and a week bar. A program without a schedule shows its day/week count or its meta. Tapping it runs `openActiveProgram()`. The program's own card in the list also glows, so there are two moving cards on that screen; both pulse in sync, at the same 4.6 s.
- **Home status rows.** "Trained this week" takes `MC_RECAP.weeklyStats().sessions`, the number the pulse strip prints, so the two can't disagree. "Last session" is the newest workout's date and set count, linking to History.
- **Sentence case:** the "Continue where you left off" eyebrow, the tier labels (the ★ and the 📣/🧩 emoji went too), the Flagship tag, the card meta line, the day hero eyebrow and the week bar's Day/Rest labels on Home. `mc-week-bar.js` now emits "Day"/"Rest"; the program landing still uppercases them in CSS, unchanged.
- **Line icons:** the day hero's glyph is a line icon in the day's accent (dumbbell, pulse for conditioning, moon for rest, walk for active rest) wherever `mc-icons.js` is loaded; a page without it keeps the data's emoji. `moon` and `walk` were added to `MC_ICONS`. The empty-state ⚡ is a dumbbell.
- **Gold Start on Home's day hero**, scoped to `#dmHero`, so the program landing keeps its ink Start (P2).
- **Docs:** `quick-tour-data.js` and `quick-tour-overview.html` describe the glow, the pinned card and the status rows.

**Not in PR 1:** the bottom-nav labels are still uppercase. `mc-nav.js` draws them on every page, so they belong with PR 3's fleet-wide pass.
Screenshots: `screens/after-hybrid-a/` (fixture athlete, 390×844, dark and Sand).

## Build log: Hybrid A, PR 2, the workout day (2026-12-02)

Shared modules first, so every logging page changes together. The Modality Matrix engine follows, since its header was the one in the owner's screenshot.

- **Ring set counter.** The toolbar's `done/total` (`#fwProgress`) wears a small gold ring, a CSS conic gradient on `::before` filled by `--mcs-pct`. `mc-finish.js` writes that variable inside its existing write-on-change branch, so the perf gate's no-unconditional-write rule holds (mm-p1: 6 mutation records/s against a budget of 15).
- **Set bars.** Every exercise's resting strip (`.mcl-strip`) carries one segment per planned set, up to 12, filled green as sets are ticked. `paintStripBar()` in `mc-setlog.js` rebuilds the bar only when the row count changes (+ Set / Skip) and toggles a segment only when its state moves. Light theme uses `#047857`.
- **Back pill no longer overlaps the eyebrow.** During a session the pill sits at 54px + inset and has been 48px tall since R6, so it ended at 102px; the header reserved only 94px. Header and hero padding is now 112px + inset (`mc-summary.css`). This moves every session page's header 18px down, which is why the kitchen-sink visual baselines need a CI re-baseline.
- **Sentence case on the workout day**, scoped to `body.mcs-stat-active` (every logging page) so landings keep their look: the header eyebrow, the hint line, the week-tab theme labels, the schedule line (no longer a boxed badge), the toolbar's elapsed/rest labels and the Log Sets/Hide toggle.
- **Line icons:** the rest chip's ⏱️ (`makeRestTimer()`), Short on time? and its 30/45-minute items, and Start guided mode's 🎯. The SVG is inlined (mc-icons.js's `timer`/`target` paths), because most workout pages don't load `mc-icons.js`.
- **Modality Matrix engine (`mm-engine.js`, mm-p1/p2/p3):** the day tiles, rest card and conditioning row draw line icons in place of the data's emoji (data unchanged); the eyebrow loses ⬡, the byline loses ✍️ and the gold, and the week theme note is a plain quote with a gold rule instead of a blue box.
- Tour copy describes the set bar and the ring.

**Verified locally:** `test-mc-session-durability` 89/89, `test-mc-crash-journal` 4/4, `test-mc-exercise-identity` 61/61, `test-mc-pr-scope`, `fa-repro` 23/23, `check-tap-intent` 54/54, `test-mc-overlay-stack` 18/18, `check-set-rows`, `test-mc-swap-vs-override`, the concurrency, store-resilience and crash-recovery suites, `check-journey` 9/9 journeys and 3/3 subsystems (only the two known sandbox `back link` width checks), the perf budget on all three probe pages, `check-touch-targets`, contrast light 168 / dark 56, and the static gates.

**Not verified locally:** the kitchen-sink visual ratchet. It fails on `main` in this sandbox too (fonts and Chromium build), so only CI can measure it. The header moves 18px down, so those baselines are re-written from CI by the one-shot job.

**Left for PR 3:** emoji inside other engines' day cards and program data (2,595 literals tree-wide), and the uppercase bottom-nav labels.

## Build log: Hybrid A, PR 3, the leftovers (2026-12-02)

- **Day tiles on every program's workout page** draw a line icon instead of the data's emoji: dumbbell, pulse on a conditioning card, moon on a rest card. `lineDayIcons()` in `mc-card-actions.js` runs on the shared scan, including a day list with no exercise cards. It marks each tile once (`data-mcl-icon`), so later passes write nothing. Checked on all 23 pages that draw `.day-icon`, in their own tile colours. The data is unchanged.
- **Home's bottom bar** matches `mc-nav.js` on every other page: sentence case at `--fs-nav`. The 8.5px narrow-phone step went with the capitals that needed it.
- **Day preview sheet.** Tapping a week-bar day on Home opens `?sheet=day&day=N` instead of moving "today" on the spot. It shows what the day trains, its exercise/set counts, the muscles worked and whether it's done. Actions: Make this today, View workout, View log, or Start on the current day. The new `MC_SHEET.choose()` is `explain()` with action buttons, resolving with the chosen key. Back closes it, the link reopens it, and Make this today moves the cursor.
- **Colour-role gate** (`tools/check-color-roles.js`, in `verify.yml`). A rule may not colour a figure (`stat-v`, `-num`, `-val`, `-weight`, `-kcal`, …) with the accent, gold, a program variable or a program hex. Position markers (`ex-num`, `sec-num`, …) and timers are exempt. Five real hits were fixed to ink: the Home week-ring number (the ring stays gold), the Max-Out result, and PMC Split 7's hero stats. The budget is 0. It was proven to fail on a planted `.zz-weight{color:var(--accent)}`.
- **48px backlog: 664 → 124** under-48 controls across 432 renders. One `base.css` block raises the most common shapes: conditioning Start/Reset/steppers, giant-set round buttons, week/day tabs, the builder's week picker, the PMC picker rows. It uses `body .x`, the same reach the `.tabs-bar .tab` rule uses. The two tour pages' contents links went to 48px. Budgets are re-seeded; every change is a decrease. What's left is mostly the tour dots (`W3-2`, a known geometric ceiling) and single-page links.

**Found, not fixed (separate bug):** `pmc-workout.html` opened with no workout chosen shows an unstyled picker. Its `.picker-*` CSS lives on `cat-pmc.html`, not on that page. This predates the redesign.

## Build log: Hybrid A, PR 4, finished exercises fold into one row (2026-12-02)

The owner compared "fold into one row" and "dim each" on a live two-phone demo and chose the fold.

- **What it does.** Once two or more finished units share a list, they hide behind one "N exercises done" row (48px, dashed green, ✓ icon, a dot per exercise) placed before the list's first unit. Tapping the row shows them as the ✓ strips they always were; tapping again hides them. On mm-p1 Day 1, with six exercises done, the current lift moves from about 360px down the list to about 68px.
- **Where it lives.** `refold()` in `mc-setlog.js`, with its CSS in `mc-setlog.css`, so all 79 logging pages get it at once. It runs, debounced, from `setCollapsed()` and `updateCount()`, the two places a card's finished or collapsed state changes. It writes only when something changes.
- **Rules:**
  - A unit is a card, or a whole superset/tri-set (`.ss-card`) once every leg is done.
  - The row counts exercises, so a finished tri-set adds three.
  - Only finished, collapsed, inactive units fold. Opening one, for example to untick a set, takes it out of the fold with no extra code.
  - A list in reorder mode (`.mc-reordering`) never folds.
  - A fold row whose list re-rendered away is removed.
- **Verified by driving it** on mm-p1: it folds at two finished exercises, counts a tri-set as three, opens and closes, an untick pulls the card back out, and it survives a reload. No page errors.
- **Gates:** `test-mc-session-durability` 89/89, `test-mc-crash-journal`, `check-tap-intent` 54/54, `test-mc-overlay-stack` 18/18, `test-mc-exercise-identity`, `test-mc-pr-scope`, `test-mc-swap-vs-override`, `test-mc-setlog-concurrency`, plus the static gates. The remaining browser gates are listed in the PR.
- Quick Tour describes the fold.
