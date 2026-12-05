# Finite — Motion as identity

Prepared 17 October 2026. Status: **proposal for the owner's review.** It builds on the shipped motion tokens in `public/DESIGN-TOKENS.md` and keeps them. **(assumption)** marks inferences. It is mark-agnostic: the shortlist in `marks/` is not chosen yet, so section 6 says how each likely family would carry the same moments.

## The idea

Concrete's rule ("grey until something is finished") is a *motion* rule before it is a colour rule. **Colour arrives only when attention was actually given**, and the arrival is the brand's signature moment. Everything else in Finite moves little, settles softly, and never overshoots. A guardian does not bounce.

## Principles

1. **Earned colour.** The only chromatic motion is a part filling with its hint on completion. Nothing else changes hue.
2. **Decelerate, never overshoot.** No springs with overshoot, no bounce, no wobble (assumption: overshoot reads as playful or game-like).
3. **One focal movement at a time.** Staggers are sequential, so the eye follows a single story.
4. **The person sets the pace.** No auto-advancing recap cards and no motion that demands a reaction.
5. **No scoreboard motion.** No count-up tickers, confetti, fireworks, badges flying in or progress rings closing (teardown refusals; the ring is also another app's motion idea, PORTFOLIO-SYSTEM 4.2.1).
6. **Every reduced-motion equivalent keeps the meaning.** The fill still happens and the order is still clear; only the travel is removed.

## Tokens

Existing (kept):

```css
--finite-ease:             cubic-bezier(.22, 1, .36, 1);  /* settle: fast start, long soft landing */
--finite-duration-tap:     180ms;
--finite-duration-time:    600ms;   /* linear when time-driven; also the hint filling in */
--finite-duration-change:  760ms;
--finite-duration-settle:  1000ms;
```

Proposed additions:

```css
--finite-ease-move:     cubic-bezier(.65, 0, .35, 1);   /* symmetric, for reversible moves: sheets, card stack */
--finite-ease-exit:     cubic-bezier(.55, 0, 1, .45);   /* leaving: accelerate away, 180–240ms */
--finite-ease-linear:   linear;                          /* time-driven only (a running session) */
--finite-stagger:       90ms;                            /* between sequential bucket items */
--finite-stagger-fine:  24ms;                            /* weeks in a grid */
--finite-duration-fade: 320ms;                           /* the guardian sentence arriving */
```

**Colour interpolation.** The grey-to-hint transition interpolates in OKLCH. One way: register `--l`, `--c` and `--h` with `@property` (syntax `<number>`), transition those, and paint `background: oklch(var(--l) var(--c) var(--h))`. Another: a JS lerp in OKLCH. (CSS `transition` on a plain colour interpolates in sRGB unless the browser's default changes, assumption.) An sRGB lerp from concrete to cobalt passes through a muddy violet-grey; OKLCH keeps the hue steady while chroma rises (assumption, standard behaviour of the two spaces). sRGB is the fallback.

---

## Moment 1: a point or part fills when a session or week is finished

**Where.** A focus session ends. A quick log is saved. The weekly dialogue is saved (the week's part fills).

| t (ms) | What happens | Duration | Easing |
|---|---|---|---|
| 0 | The open point's ink outline thickens 1 → 1.5 strokes (it "notices") | 180 | `--finite-ease` |
| 120 | Fill begins. **Point:** grows from the centre, scale 0 → 1, inside the fixed outline. **Part:** wipes in the reading direction (left → right; right → left in RTL locales). Colour runs concrete → hint in OKLCH over the same span. | 600 | `--finite-ease` |
| 720 | The outline returns to 1 stroke; the fill holds | 280 | `--finite-ease` |
| 720 | **Haptic** (see below) | | |
| 900 | Label beside the point fades in: "Quality time, about 2 hours. Finished." | 320 | `--finite-ease` |
| ≈ 1220 | At rest | | |

- One point per moment. If several finish at once (a dialogue saves six buckets), they fill **in fixed bucket order** (Work, Home, Quality time, Fitness, Meditation, Spirituality), 90 ms apart; zero-hour buckets stay open and grey.
- Meditation's white fill is the same motion. Its "absence" reads because the grey lifts to white.
- **Reduced motion:** no scale and no wipe. The fill appears at full size and cross-fades from concrete to hint in 200 ms linear; the label appears with it. Haptic unchanged (it is not motion).

## Moment 2: the weekly comparison reveal

**Where.** The weekly dialogue, step 1: last week shown against the intention set the week before. the owner: "that comparison would be something that you could look forward to weekly". This is the reveal people come back for, so it should feel like a quiet turning of a page, not a slot machine.

**Layout (assumption).** One row per bucket. The intention is a dashed ink outline bar (what you chose); what you lived is the filled bar in its hint, with its pattern.

| t (ms) | What happens | Duration | Easing |
|---|---|---|---|
| 0 | Sheet rises from the bottom, 24 px travel + fade | 380 | `--finite-ease-move` |
| 300 | Intention outlines draw in, all rows together (stroke-dashoffset), in ink | 600 | `--finite-ease` |
| 900 | Lived bars grow from zero to their estimate, row by row in bucket order, **90 ms stagger**; each starts grey and reaches its hint as it lands | 760 each | `--finite-ease` |
| ≈ 2110 | All bars settled (900 + 5 × 90 + 760) | | |
| 2110 | Pause | 200 | |
| 2310 | The guardian sentence fades up 8 px ("Last week leaned into Work. About 38 hours there.") | 320 | `--finite-ease` |
| 2630 | "On to this week" button fades in | 180 | `--finite-ease` |

- **The bars never "beat" the outline with a flourish.** A bar that exceeds its intention simply extends past the dashed line; one that falls short stops short. There is no red or green, no tick and no cross.
- Tapping anywhere during the sequence jumps to the end state (the person sets the pace).
- **Reduced motion:** the sheet appears in place (opacity, 150 ms). Outlines and bars are drawn at final values. The sentence and button fade in together after 150 ms. No staggers.

## Moment 3: the recap reveal (quarter, half-year, year)

**Where.** Recaps tab and the "recap ready" notification. Wrapped-style: vertical cards, one true sentence per card, set against weeks lived.

**Card transition.** The next card rises 32 px and fades in over **760 ms** `--finite-ease`; the previous card fades and drifts up 12 px over 240 ms `--finite-ease-exit`, overlapping by 120 ms. Advance by tap or swipe only. **No auto-advance and no progress-bar timers** (the person sets the pace; it also avoids the Stories-pressure pattern, assumption).

**The weeks-lived card (the life measure).**

| t (ms) | What happens | Duration | Easing |
|---|---|---|---|
| 0 | Weeks-so-far grid draws in ash, one row (a year of 52) per 24 ms from the top, already at full opacity: this is the past, so it arrives quickly and quietly | rows × 24 | linear |
| end | This period's weeks (13, 26 or 52) fill with each week's most-held hint, one by one, **24 ms stagger**, each 600 ms `--finite-ease` | | |
| +320 | The sentence fades in: "This quarter was 13 of your weeks." | 320 | `--finite-ease` |

- **Nothing is ever drawn after "now".** The grid ends at the current week. No empty future cells, ever. (Refusal: weeks remaining.)
- Numbers on cards **appear whole**; they never count up.
- **Last card.** "Keep going." settles over 1000 ms (`--finite-duration-settle`), fade + 8 px. Below it, the next period's first open point appears, outlined only. It is the only forward-pointing graphic and closes the loop with Moment 1.
- **Reduced motion:** cards cross-fade (150 ms). The grid appears complete, with this period's weeks already filled. The sentence is present on arrival.

## Other motion (brief)

| Element | Motion | Reduced |
|---|---|---|
| Running session | The point's outline pulses opacity 1 → 0.6 → 1 every 4 s, linear (the only loop allowed); the timer advances `--finite-duration-time` linear, timestamp-driven | No pulse; the timer still advances |
| Bottom sheets | 380 ms `--finite-ease-move` in; 240 ms `--finite-ease-exit` out | Opacity, 150 ms |
| Taps and toggles | 180 ms `--finite-ease` | Unchanged (no travel) |
| Launch | Mark at rest on concrete; no splash animation over 600 ms; no spinner (assumption) | Static |
| Errors and offline | Banner slides 8 px + fades, 320 ms; never shakes | Opacity only |

## Haptics (iOS PWA limits)

- **iOS Safari, and PWAs installed from it, do not implement the Vibration API** (`navigator.vibrate` is undefined), so a web build cannot trigger haptics directly. A known side effect, a haptic when a native `<input type="checkbox" switch>` toggles in iOS 18+ Safari, is undocumented behaviour. **Do not build on it** (assumption: it may change without notice).
- **So, on iOS PWA, the finish moment is visual only.** That is acceptable: the fill is designed to stand alone.
- **Android PWA:** `navigator.vibrate(12)` once at t = 720 ms in Moment 1, and on the last recap card only. Never during the comparison reveal (no "slot machine" ticks).
- **If Finite ever ships in a native wrapper:** `UIImpactFeedbackGenerator(style: .soft)` at intensity 0.6 for a finished point, and `.soft` at 0.4 for the last recap card. Do not use `UINotificationFeedbackGenerator.success`, whose triple tap reads as celebration.
- **Settings → Haptics**, default on where supported. Haptics also respect the system "System Haptics" switch.

## Reduced motion: implementation

```css
@media (prefers-reduced-motion: reduce) {
  :root { --finite-stagger: 0ms; --finite-stagger-fine: 0ms; }
  .finite-fill, .finite-bar, .finite-card { transition-property: opacity, background-color !important;
    transition-duration: 150ms !important; transform: none !important; }
}
```

Plus an in-app **Settings → Motion: Full / Reduced** that overrides the system, because some people want calm motion in Finite without changing their whole phone.

---

## 6. How each likely mark family would carry the moments (mark-agnostic)

The families are sketches, not a decision. The shipped mark is the Allotment.

| Family | Moment 1 (finished) | Comparison reveal | Recap and launch | Watch out for |
|---|---|---|---|---|
| **A · Divided measure** (a finite bar, unequal parts) | The finished part wipes in the reading direction with its hint; the other parts stay ink outline | The mark *is* the chart: the intention as hairline divisions, the lived week sliding the divisions to where they actually fell (760 ms, staggered) | The bar draws left to right once (600 ms), then one part fills | Must not look like a loading or progress bar: no indeterminate shimmer, and never fill to 100% as a "complete" state |
| **B · The week cell** (one cell of the weeks grid, internally divided) | Divisions fill one at a time; the cell outline thickens at the end of the week | The cell splits into the six bucket strips in proportion | Recap zooms out from the cell to the whole grid of weeks lived (grid only up to now) | Avoid a vessel or liquid-level reading; fill by tiles |
| **C · Letterform** (*f* or the *i* tittles) | The open tittle fills solid; a new open tittle fades in beside it (this week, still open) | The tittles act as the week's "point"; the comparison sits beside the wordmark, not inside it | The wordmark writes stroke by stroke (1000 ms, `--finite-ease`), then the first tittle lands solid and the second open | Two dots, one solid and one open, can read as a "record/pause" or pagination UI; keep them on the letter's axis |
| *(retired) Open Ring* | *Do not carry a circular progress arc into the Allotment.* | | | |

**Shared across all three:** grey until finished, fill in the reading direction or from the centre, the one hint per moment, no overshoot, and the open point at the end, because this week is still yours.
