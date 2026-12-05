# Finite design tokens — Concrete + the Allotment (October 2026)

Finite's identity is **Concrete**: grey until something is finished. Its
mark is **the Allotment** (18 Oct 2026): this week's free hours, cut into
three unequal parts. The Open Ring, the night palette, the glass hourglass
and the Sora face are retired. Construction, sizes and do/don't:
`docs/brand/identity/ALLOTMENT.md`.

## Palette — always on

```css
--finite-void:          #B4B5B0;   /* behind sheets and the scrim's edge */
--finite-page:          #BDBEB9;   /* concrete — the ground */
--finite-surface:       #C7C8C3;   /* cards */
--finite-card:          #D1D2CD;   /* raised / selected cards */
--finite-plaster:       #E4E4E0;   /* wells, print */
--finite-line-soft:     #A8A9A4;   /* the hairline that does most separating */
--finite-line:          #9C9D98;
--finite-line-strong:   #74756F;

--finite-ink:           #111111;   /* titles, the mark, primary actions */
--finite-ink-secondary: #1D1E1C;
--finite-ink-tertiary:  #2A2B28;
--finite-muted:         #3B3C39;
--finite-label:         #44453F;   /* tracked uppercase labels */
--finite-faint:         #8A8B86;   /* graphics only, never text */

--finite-lived:         #8E8F8A;   /* ash — time already lived */
--finite-remaining:     #111111;   /* ink — time to the population median */
--finite-uncertain:     #9A9B96;

--finite-positive:      #174A3E;
--finite-caution:       #5A3D24;
--finite-risk:          #8C2343;   /* used sparingly */
```

Every text pairing above passes WCAG AA on concrete. Colour is never the
only carrier of meaning — every state also has a border, a pattern or a
label.

## The one hint

Colour appears only when attention was actually given: a finished week's
part of the Allotment, a finished session's point, its chart bar. Everything
else is ink and concrete. Six buckets, six hints (PALETTE.md, FREE-TIME-SPEC):

| Bucket | Hint | Initial | Text on the hint |
|---|---|---|---|
| Work (study lives here) | `#222BA5` cobalt | W | plaster `#E4E4E0` |
| Home | `#7A5536` walnut | H | plaster |
| Quality time | `#C75179` rose garnet | Q | ink |
| Fitness | `#C6CF2F` acid | F | ink |
| Meditation | `#FFFFFF` white, its hint is an absence | M | ink |
| Spirituality | `#6EA353` moss | S | ink |

```css
--finite-hint-work:#222BA5; --finite-hint-home:#7A5536; --finite-hint-quality:#C75179;
--finite-hint-fitness:#C6CF2F; --finite-hint-meditation:#FFFFFF; --finite-hint-spirituality:#6EA353;
```

Hints always sit inside an ink outline and always travel with their initial
(IBM Plex Mono 500), so colour never stands alone. Retired: v48 cobalt
`#2233C9`, garnet `#B0305C`, acid `#B5D334`, Study teal `#1F7A74`.

## Type

**Voice and interface** — `'Hanken Grotesk', system-ui, sans-serif`, 300–600.
**Figures** — `'IBM Plex Mono', ui-monospace, monospace`, 400–500: the focus
clock, durations, sources. `font-variant-numeric: tabular-nums` everywhere a
number moves.

The wordmark is **drawn, not typed**: `icons/finite-allotment-wordmark.svg`.
Lowercase, straight stems, 45° flat-cut shoulders, no circles; stroke 6 on
a 44-unit x-height, equal to the mark's gutter in the lockup. Both tittles
are solid squares.

## The mark — the Allotment

The square is this week's free hours. Left, full height: **People & home**.
Right top: **Body & spirit**. Right bottom: **Chosen work**. The ground
around them: **Just living**.

- Vertical gutter 8u, horizontal 7.36u (optically equal); square corners.
- Still frame 54 / 19 / 27 %; no part ever below 18 %.
- Small cut below 30 px: 24-unit grid, both gutters 4/24.
- Clear space 0.25 × the mark's side. Minimum 16 px.
- Ink on concrete, concrete on ink, or one colour. One hint only in-app,
  on a finished week; never on the icon.

| File | Use |
|---|---|
| `icons/finite-allotment.svg` | favicon (small cut on the concrete tile) |
| `icons/finite-allotment-tile.svg` | tile, any size ≥ 30 px |
| `icons/finite-allotment-mark.svg` | bare ink mark |
| `icons/finite-allotment-{1024,apple-touch-180,192,512,maskable-512,consent-120}.png` | app icons |
| `allotment/allotment.mjs` | `<finite-allotment>`, the living mark |

Icons: concrete `#BDBEB9` ground, ink mark at a 21 % inset (inside the
portfolio's 18 % safe area), 22.37 % radius where the platform does not mask.

## Geometry

Radii — 24 card and panel · 16 well and option card · 14 input and segment · 10–13 small cells · 999 pill.

Containers — app `max-width:1460px`, gutters `clamp(20px,5vw,56px)` · focused sheets
`max-width:860px` · editorial `max-width:1180px`.

Borders over shadows. Nothing floats except the three overlays.

## Motion

```css
--finite-ease:             cubic-bezier(.22, 1, .36, 1);
--finite-duration-tap:     180ms;
--finite-duration-time:    600ms;   /* linear, timestamp-driven; also the hint filling in */
--finite-duration-change:  760ms;
--finite-duration-settle:  1000ms;
```

The Allotment moves only when time is logged or a week is replayed:
`--finite-ease`, `--finite-duration-change` (760 ms, never under 600), then the
hint fades in over `--finite-duration-time`. No loops, no bounce, no part
below 18 %. Reduced motion jumps to the final state.

## Breakpoints

`>1080px` three-column overview, inline nav · `721–1080px` two columns, descriptor hidden ·
`≤720px` single column, two-row nav, bottom sheets · `≤420px` tighter gaps, 44px preserved ·
`≤380px` reduced tracking, all destinations still visible.
