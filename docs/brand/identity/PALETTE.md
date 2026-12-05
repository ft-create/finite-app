# Finite — Palette (Phase 3, part B)

Prepared 17 October 2026. Status: **proposal for the owner's review.** Nothing here changes the live app; `public/DESIGN-TOKENS.md` stays the shipped truth until this is approved and implemented.

Files in `palette/`:

| File | What it does |
|---|---|
| `palette.mjs` | The single source: Concrete tokens, and the six hints defined in **OKLCH** (hex derived with `../../portfolio/oklch.mjs`, so they cannot drift). |
| `colour-math.mjs` | WCAG 2.2 contrast, APCA 0.0.98G-4g, Machado 2009 CVD simulation, achromatopsia, CIELAB and CIEDE2000, plus a self-test against published reference values. No dependencies. |
| `check.mjs` | Runs every pairing and simulation; prints markdown and writes `results.md` and `results.json`. Exits 1 if the self-test fails or any text token drops under WCAG AA on any concrete ground. |
| `render-cvd.mjs` | Builds `hints-cvd.html` and renders `hints-cvd.png` with Playwright (Chromium from `/opt/pw-browsers`). |
| `hints-cvd.png` | The six hints, as a finished point and as a patterned bar, on concrete, under five conditions. |

Run from the repo root: `node docs/brand/identity/palette/check.mjs && node docs/brand/identity/palette/render-cvd.mjs`.

---

## 1. Decisions in brief

1. **Concrete base kept.** The grey ground, ink and the one-hint rule still fit the platform ("grey until something is finished"). Two real problems were found and fixed, one new token proposed (section 3).
2. **Work stays cobalt, retuned rather than replaced.** `oklch(38% 0.190 270)` `#222BA5` (was `#2233C9`, 43.1% 0.226 268.1). A plum alternative failed the colour-blindness test.
3. **Fitness moves from 120° to 113°.** `oklch(82% 0.170 113)` `#C6CF2F`, inside the recommended 108–118° band and 23° from Spirituality.
4. **Spirituality is moss at 136°.** `oklch(66% 0.125 136)` `#6EA353`, inside the 128–142° band (h ≤ 138, L ≤ 0.66).
5. **Quality time lifts from garnet to rose garnet.** `oklch(60% 0.155 2)` `#C75179`. The live garnet and walnut collapse to ΔE 9.0 for deuteranopes (the most common colour-vision deficiency). Lifting garnet's lightness fixes it. Walnut, white and the Home/Meditation meanings are unchanged.

## 2. The six hints

| Bucket | Name | OKLCH (source) | Hex fallback | Was (v48) | Non-colour signal: initial · pattern |
|---|---|---|---|---|---|
| Work (incl. study) | cobalt | `oklch(38% 0.190 270)` | `#222BA5` | `#2233C9` | **W** · horizontal ruled lines (a ledger) |
| Home | walnut | `oklch(48.2% 0.067 60.2)` | `#7A5536` | same | **H** · square grid (floor tiles) |
| Quality time | rose garnet | `oklch(60% 0.155 2)` | `#C75179` | `#B0305C` | **Q** · dots (people gathered) |
| Fitness | acid | `oklch(82% 0.170 113)` | `#C6CF2F` | `#B5D334` | **F** · diagonal lines at 45° (movement) |
| Meditation | white | `oklch(100% 0 none)` | `#FFFFFF` | same | **M** · none: plain white, the absence is the signal |
| Spirituality (new) | moss | `oklch(66% 0.125 136)` | `#6EA353` | none | **S** · vertical lines (rising) |
| *(Study)* | *teal, retired* | | | `#1F7A74` | *folded into Work per owner, 17 Oct 17:56: "Work and study should be one."* |

All initials are unique, so a single letter is enough in dense views.

### Tokens (for the implementation PR, not applied here)

```css
:root {
  --finite-hint-work:         #222BA5;
  --finite-hint-home:         #7A5536;
  --finite-hint-quality:      #C75179;
  --finite-hint-fitness:      #C6CF2F;
  --finite-hint-meditation:   #FFFFFF;
  --finite-hint-spirituality: #6EA353;
}
@supports (color: oklch(0% 0 0)) {
  :root {
    --finite-hint-work:         oklch(38% 0.190 270);
    --finite-hint-home:         oklch(48.2% 0.067 60.2);
    --finite-hint-quality:      oklch(60% 0.155 2);
    --finite-hint-fitness:      oklch(82% 0.170 113);
    --finite-hint-spirituality: oklch(66% 0.125 136);
  }
}
```

All five chromatic hints sit inside sRGB (round-trip error ≤ 0.001 L, ≤ 0.001 C, ≤ 0.2° h), so the hex fallback and the OKLCH value render the same colour on sRGB screens.

### Why each hue

The six hints stay far enough apart that a person can tell the buckets apart, including under common colour-vision deficiencies. Colour never stands alone: each bucket also has an initial and a pattern. Section 4 records the measurements.

### The Work decision, and why not plum

Darkening cobalt by 0.05 L and turning it 2° (268.1 → 270) keeps Work distinct. Plum was measured and rejected: with plum, Work and Home fall to ΔE00 10.7 and Work and Quality time to 11.5 under tritanopia (table 4d). Plum and garnet are both red-blue mixtures; a palette with no true blue loses its most robust axis. Cobalt is the one hint that stays clearly separate under protanopia and deuteranopia.

### The Fitness shift

Acid moves 120.1° → 113° and lifts 81.7% → 82% L. At 120° it was only 16° from the Spirituality band. At 113° it is 23° away and 0.16 lighter, which keeps the Fitness and Spirituality pair at ΔE00 16.4 or more under protanopia and deuteranopia, where both turn yellow-olive.

---

## 3. Concrete base: kept, with two fixes and one proposal

The base passes on every main text pairing, but the claim in DESIGN-TOKENS.md that "every text pairing above passes WCAG AA on concrete" is **not true for two state colours**:

| Token | v48 | Fails | Fix (same hue and chroma, lower L) | Now |
|---|---|---|---|---|
| positive | `#1F5E4F` | 3.67 on void, **4.05 on page** | `oklch(38% 0.069 174.3)` → `#074E40` | 4.68 void, 5.17 page |
| risk | `#8C2343` | 4.18 on void | `oklch(41% 0.141 7.2)` → `#841B3D` | 4.61 void, 5.09 page |

**Proposed new token `--finite-line-control: #5F605A`.** `line-strong` (`#74756F`) is 2.49:1 on page, under the 3:1 that WCAG 1.4.11 asks of a control's only visible boundary. `public/focus/focus.css:20` uses it as the text-input border. The proposed grey is 3.40:1 on page (3.08 on void). Keep `line-strong` for the paused ring and decoration.

**APCA notes (advisory; WCAG 2.2 is the conformance target).**
- Ink on page is **Lc 67.8**. That is fluent-text territory, not APCA's preferred Lc 75 for long body columns. Keep long reading (recaps, the weekly dialogue's sentences) on `surface` (Lc 73.3), `card` (78.9) or `plaster` (89.3), or set body copy at 17 px or more at weight 400 on page.
- `label` on page is Lc 54.9. That suits tracked uppercase at 12 px and 600 weight. Do not set it lighter or smaller.
- `caution` text is close to the walnut hint (ΔE00 9.1). Never use caution as a fill near bucket colour, and always give it a word.

**Graphics.** `faint`, `lived` and `uncertain` are below 3:1 on every ground by design (ash is "time already lived", a background state). That is acceptable only because "remaining" is ink (10.1:1) and lived vs remaining is carried by ink vs ash plus a legend. Never let ash alone carry meaning.

---

## 4. Non-colour signal (required; colour never stands alone)

| Size / context | Signal |
|---|---|
| **The point (≤ 16 px)**, a finished session or week | State is carried by *open vs filled* (outline only while running; fill on finish). Bucket is carried by the text beside it (the session row always names its bucket) and by the accessible name: `aria-label="Quality time, finished, about 2 hours"`. Patterns are not drawn at this size because they turn to noise. |
| **Dense views** (week strip, recap grid, small multiples) | The bucket initial in IBM Plex Mono 500 next to or inside the mark: W H Q F M S. |
| **Bars, areas, recap blocks ≥ 24 px** | Pattern on top of the fill: 8 px tile, 1.4 px stroke (dots r 1.3), 55–60% opacity, in plaster on Work and Home and in ink on the rest (whichever contrasts more). Meditation stays unpatterned: the plain white is its signal. |
| **Every chart** | Direct labels on or beside the series, never a colour-only legend. Ink outline on every fill (10.1:1 against page). |
| **Setting** | Settings → Display → "Patterns on all charts" defaults **on**. "Show bucket initials on points" defaults off; turn it on automatically when the OS reports increased contrast. |

---

## 5. Measured results (pasted from `check.mjs`, 17 October 2026)

Method and sources (also in `colour-math.mjs`):
- **WCAG 2.2** relative luminance and contrast ratio, per the W3C definitions.
- **APCA 0.0.98G-4g**: constants copied verbatim from `Myndex/apca-w3`, `src/apca-w3.js` (package 0.1.9). Fetched 17 Oct 2026 from raw.githubusercontent.com. Four reference values were reproduced by running that reference file, and the self-test checks against them. Lc thresholds are quoted from the APCA "Bronze" readability guidance.
- **CVD**: Machado, Oliveira & Fernandes 2009 (doi:10.1109/TVCG.2009.113), severity 1.0, applied in linear sRGB. The authors' page (ufrgs.br) was **not reachable** from this session (the proxy refused it). The matrices were taken from the verbatim copy in colorspacious (`colorspacious/cvd.py`, `MACHADO_ET_AL_MATRICES[...][100]`) and match the published values. **Achromatopsia** is modelled as luminance only.
- **ΔE**: CIEDE2000 on CIELAB D65, with the implementation checked against Sharma, Wu & Dalal 2005 test pairs 1, 7, 17 and 25.

### Self-test

All reference values reproduced: APCA (4 values from apca-w3 0.1.9), WCAG 21:1, CIEDE2000 (Sharma 2005 pairs 1, 7, 17, 25), Machado rows sum to 1.

### Hint definitions (OKLCH is the source; hex derived, sRGB gamut checked)

| Bucket | Name | OKLCH | Hex | Round-trip ΔL / ΔC / Δh | Initial | Pattern |
|---|---|---|---|---|---|---|
| Work | cobalt | `oklch(38.0% 0.190 270)` | `#222BA5` | -0.000 / 0.001 / 0.1 | W | horizontal ruled lines |
| Home | walnut | `oklch(48.2% 0.067 60.2)` | `#7A5536` | 0.000 / -0.000 / 0.0 | H | square grid |
| Quality time | rose garnet | `oklch(60.0% 0.155 2)` | `#C75179` | -0.001 / -0.000 / -0.2 | Q | dots |
| Fitness | acid | `oklch(82.0% 0.170 113)` | `#C6CF2F` | 0.001 / 0.000 / -0.1 | F | diagonal lines, 45° |
| Meditation | white | `oklch(100.0% 0.000 none)` | `#FFFFFF` | neutral | M | none (plain white: an absence) |
| Spirituality | moss | `oklch(66.0% 0.125 136)` | `#6EA353` | -0.001 / -0.001 / -0.0 | S | vertical lines |

### 1. Text tokens on every concrete ground

WCAG 2.2 ratio (AA body 4.5, AA large 3.0) / APCA Lc (Bronze guide: 75 body, 60 fluent text, 45 large/bold headlines, 30 spot text, 15 non-text minimum).

| Text \ Ground | void `#B4B5B0` | page `#BDBEB9` | surface `#C7C8C3` | card `#D1D2CD` | plaster `#E4E4E0` |
|---|---|---|---|---|---|
| ink `#111111` | 9.15 · Lc 63.0 | 10.10 · Lc 67.8 | 11.22 · Lc 73.3 | 12.42 · Lc 78.9 | 14.81 · Lc 89.3 |
| ink-secondary `#1D1E1C` | 8.11 · Lc 61.3 | 8.95 · Lc 66.1 | 9.94 · Lc 71.6 | 11.01 · Lc 77.2 | 13.13 · Lc 87.6 |
| ink-tertiary `#2A2B28` | 6.90 · Lc 58.6 | 7.62 · Lc 63.4 | 8.46 · Lc 68.9 | 9.37 · Lc 74.5 | 11.17 · Lc 84.9 |
| muted `#3B3C39` | 5.38 · Lc 53.3 | 5.94 · Lc 58.2 | 6.60 · Lc 63.6 | 7.30 · Lc 69.2 | 8.71 · Lc 79.6 |
| label `#44453F` | 4.69 · Lc 50.1 | 5.18 · Lc 54.9 | 5.75 · Lc 60.4 | 6.37 · Lc 66.0 | 7.60 · Lc 76.4 |
| positive `#074E40` | 4.68 · Lc 49.6 | 5.17 · Lc 54.5 | 5.74 · Lc 59.9 | 6.36 · Lc 65.5 | 7.58 · Lc 75.9 |
| caution `#5A3D24` | 4.78 · Lc 50.4 | 5.28 · Lc 55.2 | 5.86 · Lc 60.7 | 6.49 · Lc 66.3 | 7.74 · Lc 76.7 |
| risk `#841B3D` | 4.61 · Lc 48.4 | 5.09 · Lc 53.2 | 5.66 · Lc 58.7 | 6.26 · Lc 64.3 | 7.47 · Lc 74.7 |

v48 values replaced above (for the record):

| v48 token | void | page | surface | card | plaster |
|---|---|---|---|---|---|
| positive `#1F5E4F` (v48) | 3.67 · Lc 43.7 **<AA** | 4.05 · Lc 48.5 **<AA** | 4.50 · Lc 54.0 | 4.98 · Lc 59.6 | 5.94 · Lc 70.0 |
| risk `#8C2343` (v48) | 4.18 · Lc 46.1 **<AA** | 4.61 · Lc 50.9 | 5.12 · Lc 56.4 | 5.67 · Lc 62.0 | 6.76 · Lc 72.4 |

### 2. Graphic tokens on concrete (WCAG 1.4.11 asks 3:1 for meaningful non-text)

| Graphic \ Ground | void | page | surface | card | plaster |
|---|---|---|---|---|---|
| faint `#8A8B86` | 1.66 · Lc 19.5 | 1.84 · Lc 24.3 | 2.04 · Lc 29.8 | 2.26 · Lc 35.4 | 2.69 · Lc 45.8 |
| lived `#8E8F8A` | 1.58 · Lc 17.5 | 1.74 · Lc 22.4 | 1.94 · Lc 27.8 | 2.14 · Lc 33.4 | 2.56 · Lc 43.8 |
| uncertain `#9A9B96` | 1.36 · Lc 11.5 | 1.50 · Lc 16.4 | 1.66 · Lc 21.8 | 1.84 · Lc 27.4 | 2.20 · Lc 37.8 |
| line-soft `#A8A9A4` | 1.15 · Lc 0.0 | 1.27 · Lc 9.1 | 1.41 · Lc 14.6 | 1.56 · Lc 20.2 | 1.86 · Lc 30.6 |
| line `#9C9D98` | 1.32 · Lc 10.5 | 1.46 · Lc 15.3 | 1.62 · Lc 20.8 | 1.80 · Lc 26.4 | 2.14 · Lc 36.8 |
| line-strong `#74756F` | 2.25 · Lc 29.9 | 2.49 · Lc 34.8 | 2.76 · Lc 40.3 | 3.06 · Lc 45.8 | 3.65 · Lc 56.2 |
| remaining `#111111` | 9.15 · Lc 63.0 | 10.10 · Lc 67.8 | 11.22 · Lc 73.3 | 12.42 · Lc 78.9 | 14.81 · Lc 89.3 |
| line-control (proposed) `#5F605A` | 3.08 · Lc 39.2 | 3.40 · Lc 44.1 | 3.77 · Lc 49.5 | 4.18 · Lc 55.1 | 4.98 · Lc 65.5 |

### 3. Hints against concrete, and against the ink outline

Hint fills are non-text. The ink outline (`#111111`) is what carries the 3:1 boundary against concrete; the fill-to-outline ratio says whether the fill separates from its own outline.

| Hint | vs page | vs surface | vs card | vs ink outline | Ink text on hint | Plaster text on hint |
|---|---|---|---|---|---|---|
| Work `#222BA5` | 5.74 · Lc 56.3 | 6.38 · Lc 61.8 | 7.06 · Lc 67.4 | 1.76 | 1.76 · Lc 9.4 | 8.42 · Lc -80.2 ✓ |
| Home `#7A5536` | 3.53 · Lc 45.0 | 3.92 · Lc 50.5 | 4.34 · Lc 56.1 | 2.86 | 2.86 · Lc 20.8 | 5.18 · Lc -69.9 ✓ |
| Quality time `#C75179` | 2.30 · Lc 31.5 | 2.56 · Lc 37.0 | 2.83 · Lc 42.6 | 4.39 | 4.39 · Lc 34.3 | 3.37 · Lc -56.9 |
| Fitness `#C6CF2F` | 1.10 · Lc 0.0 | 1.01 · Lc 0.0 | 1.12 · Lc 0.0 | 11.12 | 11.12 · Lc 73.0 ✓ | 1.33 · Lc -16.3 |
| Meditation `#FFFFFF` | 1.87 · Lc -39.6 | 1.68 · Lc -33.6 | 1.52 · Lc -27.4 | 18.88 | 18.88 · Lc 105.4 ✓ | 1.27 · Lc 13.7 |
| Spirituality `#6EA353` | 1.60 · Lc 18.9 | 1.78 · Lc 24.3 | 1.97 · Lc 29.9 | 6.32 | 6.32 · Lc 47.0 ✓ | 2.34 · Lc -44.1 |

State colours vs the nearest hints (ΔE00, normal vision) — a state must never be mistaken for a bucket:

- positive `#074E40`: Work 37.4, Home 33.1, Quality time 57.2, Fitness 56.2, Meditation 61.9, Spirituality 35.4
- risk `#841B3D`: Work 30.4, Home 26.0, Quality time 19.4, Fitness 74.8, Meditation 63.2, Spirituality 66.7
- caution `#5A3D24`: Work 41.3, Home 9.1, Quality time 33.6, Fitness 55.9, Meditation 61.5, Spirituality 42.8

Ink outline vs page: 10.10:1 (passes 3:1 for every hint, whatever the fill).

### 4. Colour-vision-deficiency simulation (Machado et al. 2009, severity 1.0; achromatopsia = luminance)

#### 4a. Simulated hex per condition

| Hint | normal | protanopia | deuteranopia | tritanopia | achromatopsia |
|---|---|---|---|---|---|
| Work | `#222BA5` | `#0044A9` | `#0037A3` | `#004E65` | `#3E3E3E` |
| Home | `#7A5536` | `#605833` | `#696036` | `#844D4D` | `#5D5D5D` |
| Quality time | `#C75179` | `#676C7A` | `#868276` | `#D74560` | `#7A7A7A` |
| Fitness | `#C6CF2F` | `#DFC500` | `#DFC83E` | `#D4C2B2` | `#C7C7C7` |
| Meditation | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| Spirituality | `#6EA353` | `#A8984C` | `#A09458` | `#6D9E90` | `#959595` |
| *concrete page* | `#BDBEB9` | `#BFBDB9` | `#BFBDB9` | `#BEBDBC` | `#BDBDBD` |

#### 4b. Pairwise CIEDE2000 between the six hints (flag: ΔE00 < 12)

| Pair | normal | protanopia | deuteranopia | tritanopia | achromatopsia |
|---|---|---|---|---|---|
| Work / Home | 44.1 | 47.1 | 50.9 | 40.5 | **10.6 ⚑** |
| Work / Quality time | 36.0 | 21.5 | 42.9 | 52.5 | 21.6 |
| Work / Fitness | 91.5 | 79.3 | 82.7 | 53.1 | 52.5 |
| Work / Meditation | 68.4 | 61.3 | 66.1 | 59.4 | 62.2 |
| Work / Spirituality | 63.3 | 63.4 | 62.7 | 34.2 | 33.1 |
| Home / Quality time | 30.0 | 24.8 | 17.2 | 17.1 | **11.2 ⚑** |
| Home / Fitness | 44.7 | 41.7 | 37.4 | 39.4 | 35.9 |
| Home / Meditation | 50.2 | 51.5 | 48.5 | 51.2 | 46.9 |
| Home / Spirituality | 37.6 | 26.6 | 20.7 | 46.7 | 22.2 |
| Quality time / Fitness | 65.8 | 47.3 | 30.8 | 34.6 | 23.7 |
| Quality time / Meditation | 43.4 | 41.3 | 33.1 | 44.0 | 35.4 |
| Quality time / Spirituality | 63.3 | 34.6 | 15.2 | 51.9 | **9.7 ⚑** |
| Fitness / Meditation | 30.6 | 31.4 | 29.6 | 15.9 | 12.4 |
| Fitness / Spirituality | 20.6 | 16.4 | 18.2 | 27.9 | 14.2 |
| Meditation / Spirituality | 35.5 | 33.3 | 32.9 | 31.8 | 26.3 |
| **minimum** | 20.6 | 16.4 | 15.2 | 15.9 | 9.7 |

Flags: 
- Work / Home under achromatopsia: ΔE00 10.6
- Home / Quality time under achromatopsia: ΔE00 11.2
- Quality time / Spirituality under achromatopsia: ΔE00 9.7

#### 4c. Each hint against concrete page under each condition (ΔE00)

| Hint | normal | protanopia | deuteranopia | tritanopia | achromatopsia |
|---|---|---|---|---|---|
| Work | 60.2 | 51.9 | 56.7 | 47.9 | 50.1 |
| Home | 38.2 | 38.5 | 35.4 | 39.1 | 33.6 |
| Quality time | 35.6 | 28.5 | 18.6 | 33.7 | 21.2 |
| Fitness | 26.5 | 27.4 | 25.7 | **8.9 ⚑** | **2.6 ⚑** |
| Meditation | 15.1 | 15.0 | 15.0 | 14.9 | 14.9 |
| Spirituality | 24.9 | 22.6 | 21.3 | 21.5 | **11.7 ⚑** |

#### 4d. Comparison sets (minimum pairwise ΔE00 per condition)

| Set | normal | protanopia | deuteranopia | tritanopia | achromatopsia | pairs < 12 (excl. achromatopsia) |
|---|---|---|---|---|---|---|
| Chosen (this document) | 20.6 | 16.4 | 15.2 | 15.9 | 9.7 | none |
| v48 live (cobalt, garnet, acid 120, teal Study dropped, moss proposed) | 21.4 | 19.5 | 9.0 | 13.8 | 1.8 | Home/Quality time deut. 9.0 |
| Portfolio doc strict option (Work plum 332) | 16.1 | 15.3 | 9.0 | 10.7 | 1.8 | Home/Quality time deut. 9.0; Work/Home trit. 10.7; Work/Quality time trit. 11.5 |

### Reading the CVD results

- **Protanopia, deuteranopia and tritanopia: no pair falls below ΔE00 12.** The minimums are 16.4, 15.2 and 15.9. The live v48 set fails deuteranopia (Home and Quality time at 9.0), and the plum option fails deuteranopia and tritanopia.
- **Achromatopsia: three pairs fall below 12.** Work and Home are 10.6, Home and Quality time 11.2, and Quality time and Spirituality 9.7. Six hues cannot all be separated by lightness alone while keeping their meaning and the gamut. This is what the non-colour signal in section 4 is for. Achromatopsia is very rare (roughly 1 in 30,000); patterns and initials carry it fully.
- **Against concrete:** Fitness falls to ΔE00 8.9 under tritanopia and 2.6 under achromatopsia, and Spirituality to 11.7 under achromatopsia. The ink outline (always on) carries the edge. This is the existing rule ("hints always sit inside an ink outline") and it now has a measured reason.
- **Visual check of the render:** under protanopia and deuteranopia, Home and Spirituality both read olive (ΔE00 26.6 and 20.7, so separable, but similar in kind). The grid against vertical lines separates them at chart sizes.

![Hints under CVD](palette/hints-cvd.png)

---

## 6. What could not run here, and what to check on device

**Stark, Sim Daltonism and Color Oracle are desktop or Figma tools and cannot run in this session.** The simulation above is mathematical (Machado 2009). It is a good predictor, not a substitute for real eyes and real screens. the owner, please check on device:

1. **iPhone, Settings → Accessibility → Display & Text Size → Color Filters**: turn on Greyscale, then Red/Green (protanopia), Green/Red (deuteranopia) and Blue/Yellow (tritanopia), each in turn. Open the week view and a recap. Can you name every bucket without reading its label?
2. **Sim Daltonism (Mac)** over `palette/hints-cvd.html` and over the live week chart. Compare with `hints-cvd.png`.
3. **Stark in Figma** on the recap cards once they are drawn: contrast and all eight simulation types, including the anomalous (partial) forms, which the script does not model.
4. **True Tone and Night Shift on**, phone brightness at 30%, outdoors: are acid and white still distinct from concrete without the outline? (Expected answer: no. Confirm that the outline is never dropped.)
5. **An OLED iPhone and an older LCD iPad**: does moss stay green rather than turning olive? Does rose garnet still read "warm people" rather than "error red"?
6. **Ask one colour-blind tester** (about 1 in 12 men) in the Phase 1 interviews to sort six printed swatches by bucket, with and without patterns.
