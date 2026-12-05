# Finite — the Allotment

The owner approved it on 18 October 2026 ("Yes, I like this… the animation that changes and shows people the balance of their life"). The same day he approved restructuring around **free hours** (FREE-TIME-SPEC.md). This file covers how the mark is built, its sizes, and what to do and avoid. It replaces the Open Ring section of DESIGN-TOKENS v48.

One source of truth: the geometry lives in `public/allotment/allotment.mjs` (`layout()`, `GEOMETRY`, `STILL_PARTS`). `allotment/build.mjs` builds every SVG, icon, the share card and the proofs from it:

```
node docs/brand/identity/allotment/build.mjs            # SVGs + PNGs (Playwright Chromium)
node docs/brand/identity/allotment/build.mjs --svg-only
```

## The idea

The square is this week's **free hours**: the hours left after committed time. One vertical gutter and one horizontal gutter cut it into three unequal parts:

| Part | Holds | Place |
|---|---|---|
| **People & home** | Quality time + Home | left, full height |
| **Body & spirit** | Fitness + Meditation + Spirituality | right, top |
| **Chosen work** | work beyond the usual hours | right, bottom |
| **Just living** | free hours not logged | the plain ground around the parts |

It is not a pie: it has no centre and no wedges. Area stands for hours, as in a treemap.

## Construction (units: mark side = 100)

| | Value | Why |
|---|---|---|
| Vertical gutter | 8 | Matches the wordmark stroke in the lockup |
| Horizontal gutter | 7.36 (0.92 × vertical) | Optical: a horizontal gap of equal width reads heavier |
| Still split (area) | 54 / 19 / 27 % | Balanced, with People & home largest. `STILL_PARTS` |
| Master rectangles | left 0,0 47.93×100 · top-right 55.93,0 44.07×38.26 · bottom-right 55.93,45.62 44.07×54.38 | Exact areas (gutters excluded) |
| Corners | square, never rounded | Rounded corners read as a different mark |
| Minimum part | 18 % of the inked area | The silhouette survives any week |

**Optical corrections**
- The horizontal gutter is drawn 8 % thinner, so the two gutters read as equal.
- **Overshoot.** In the lockup the mark is 75 word units tall against a 68-unit word band (ascender to baseline). It overshoots the band by 3.5 above and below, as round letters overshoot a line.
- **Tile.** Drawn out to the portfolio's 18 % safe line, the solid square outweighed every neighbouring icon (first render of `allotment/proofs/portfolio.png`). The master tile therefore sits at a **21 % inset**: 3 % inside the safe line, nudged up 0.5 % to the optical centre. It still meets the 18 % rule. The small cut uses its own 12.5 % inset.

## The small cut (16–29 px)

The small cut is snapped to a 24-unit grid. At a 16 px favicon tile (mark 12 px) every edge lands on a whole pixel:

| Part | Grid (24) | At 12 px |
|---|---|---|
| People & home | 0,0 10×24 | 5 × 12 |
| gutters | 4 (both) | 2 px |
| Body & spirit | 14,0 10×8 | 5 × 4 |
| Chosen work | 14,12 10×12 | 5 × 6 |

Parts keep the master's 54 / 18 / 27 split. The component switches to the small cut when it renders under 30 px (`GEOMETRY.smallBelow`). It can also be forced with `size="small"`.

## Files

`docs/brand/identity/allotment/`:
- **Masters:** `allotment-ink-on-concrete.svg`, `allotment-concrete-on-ink.svg`, `allotment-ink-on-white.svg` (each with 25-unit clear space) and `allotment-mono.svg` (`currentColor`, no ground).
- **Small cut and finished state:** `allotment-small.svg`, and `allotment-finished.svg` (in-app only).
- **Wordmark and lockups:** `wordmark.svg`, `lockup-horizontal.svg`, `lockup-horizontal-reversed.svg`, `lockup-stacked.svg`.
- **Proofs:** `proofs/*.png`, each with its `.html` source. They cover sizes, the portfolio and silhouette sheet, the wordmark, the masters, icons and the share card.

`public/icons/` (new names; the Open Ring files stay until the app switches):
- **Favicon and SVG marks:**
  - `finite-allotment.svg`: the favicon, small cut on a 32-unit concrete tile.
  - `finite-allotment-tile.svg`: a 512 rounded tile with the master mark.
  - `finite-allotment-mark.svg`: the bare ink mark.
  - `finite-allotment-wordmark.svg` and `finite-allotment-lockup.svg`.
- **Raster icons:**
  - `finite-allotment-1024.png` and `-apple-touch-180.png`: full-bleed squares, because iOS applies its own mask.
  - `-192.png` and `-512.png`: the shared 22.37 % rounded tile, with transparent corners.
  - `-maskable-512.png`: full bleed, with the mark at 52 % so it fits inside the 80 % safe circle.
  - `-consent-120.png`: full-bleed square, master cut, 18 % inset.

`public/share/finite-allotment-share-1200x630.png`: the mark, the wordmark, "Measuring Life" and "Budget the hours you get to choose."

## Sizes and clear space

| Use | Minimum | Version |
|---|---|---|
| Mark | 16 px | small cut below 30 px |
| Horizontal lockup | mark 16 px tall (word ≈ 15 px) | master mark from 30 px |
| Wordmark alone | 14 px tall | |
| Clear space | 0.25 × mark side on every side | |

## Wordmark

The wordmark is a drawn lowercase **finite**. It is built on straight stems with 45° flat-cut (chamfered) shoulders on the f, n, t and e, and uses no circles anywhere. Measurements (word units):
- **Lines:** baseline 100, x-height 56, ascender 32.
- **Stroke:** 6, butt ends. This equals the mark's gutter when the mark is 75 tall, so the weight is matched in the lockup.
- **Tittles:** both are solid squares. The old solid/open pair closed up below about 40 px, and "open vs finished" is now carried by the mark.
- **Spacing:** tight f–i, with the hook and tittle kept apart.

## The living Allotment (`<finite-allotment>`)

The element draws the mark from data and moves only when that data changes or `replay()` is called. It follows FREE-TIME-SPEC §4 and MOTION.md:
- **Easing.** Ease-out `cubic-bezier(.22,1,.36,1)`, 760 ms by default and never under 600 ms (`clampDuration`).
- **The hint.** After the move settles, the hint fades in over 600 ms. It is one hint, in the region that holds the finished bucket (or the bucket itself in detail view), inside an ink outline.
- **Reduced motion** (system setting or `motion="reduced"`): the drawing jumps to its final state, and the hint appears at once.
- **Just living.** When free hours are given, the parts shrink about the centre (scale √(logged ÷ free), never below 0.35) inside a hairline frame of the free hours. A week fuller than its free hours fills the square, and its accessible name says "This week ran fuller than your free hours."
- **Nothing logged.** The parts are drawn open (outlines), at the balanced split.
- **Detail view.** Six buckets, each region split along its longer side, with no bucket under 12 % of its region. Each cell carries its initial W H Q F M S in IBM Plex Mono.
- **Committed time.** The optional `committed` property draws a thin band beside the square (ash for committed hours, outline for free hours), only at 160 px and above.
- **Accessible name.** For example: "About 46 free hours this week. People and home 20 h, Body and spirit 6 h, Chosen work 6 h. Just living 14 h. Quality time finished."

## Do

- Use ink on concrete. Reverse to concrete on ink. Use one colour (mono) for print and deboss.
- Keep the icon still, ink only, on the concrete tile.
- Let the mark move only when time is logged or a week is replayed.
- Pair any hint with its initial and an ink outline.

## Don't

- Don't round the corners, add a fourth part, or split the right column equally.
- Don't colour more than one part, and never put a hint on the icon or the brand mark.
- Don't animate on a loop, on a timer, or with bounce or overshoot.
- Don't put text inside the mark, or rotate, mirror, outline or skew it.
- Don't let a part disappear. The 18 % floor exists so the silhouette survives.
- Don't show "weeks left", a score or a percentage on or beside it.

## Collisions, stated honestly

- **The dashboard / "space dashboard" layout glyph is the real one.** It shows one tall panel on the left and two stacked on the right, which is the same structure. At 16 px in solid black (`proofs/portfolio.png`, last row) the two are close: the Allotment differs only by square corners and an unequal right split. Inside the app and on the concrete tile it reads as Finite. As a bare 16 px glyph in a toolbar it can read as "layout" or "dashboard". Mitigations: always ship it on the concrete tile, keep the right split clearly unequal (≈ 40 / 60), and keep the wordmark nearby wherever there is room.
- **Microsoft's four squares.** Both are cut squares. The Allotment has three unequal parts, no cross-shaped gutter, and is never in four colours, so the risk is low. It shows clearly in the same proof.
- **Windows Snap layouts, and "table / grid" icons.** These are a loose reading at small sizes.
- **Weight.** It is the heaviest silhouette on the home screen (a near-solid square). The 21 % tile inset is the correction. If it still feels heavy on a phone, go to 22 %.
