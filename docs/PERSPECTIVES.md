# FINITE perspectives

> **Now under Models.** Since 13 October 2026 Finite's daily use is Focus — deep focus tracking, see [FOCUS.md](FOCUS.md). Everything on this page, together with Life, By age and the Atlas, lives in the app's second section, **Models** (Comparative Models). Models are found while using Finite, never pushed: no session unlocks them, nothing counts visits to them, and Focus never suggests them. Routes, calculations and boundaries below are unchanged.

This release adds features to the original FINITE app. Its hourglass identity, Sora and Hanken Grotesk typography, dark palette, cyan and purple accents, visual identity, primary navigation and four Atlas modules are retained.

## Open it

From Atlas, choose **Explore 30 perspectives** or **Take a scale flight**. Direct links use `#perspectives/library`, `#perspectives/journeys`, `#perspectives/journey` or `#perspectives/<model-id>`. Shared links identify a view and omit personal inputs.

## Models

| Lens | Working perspectives |
| --- | --- |
| Time and life | Life in weeks; shape of a day; cosmic calendar; deep time; seasonal returns; Earth in a day |
| Size and space | Powers of perspective; light travel; scale solar system; human height comparisons; lifetime distance |
| Money and value | Million versus billion; price in working hours; compound growth and inflation; recurring costs; money stacks |
| Attention and habits | Attention share; repeated practice; reading; time reclaimed |
| People and connection | Time together; overlapping age horizons; generations; population proportions |
| Body and planet | Heartbeats; breaths; water volume; electricity; footsteps; repeated independent chances |

The scale flight has fourteen original chapters, from a human reference to the observable universe, into a proton, and back. Drag, slider, keyboard arrows, chapter selection, pause and Return to me all control the same logarithmic camera. Measurement spans share a linear scale within each frame. Artwork identifies references; it is not a precise scientific silhouette. An optional browser voice reads the original narrative only after the person turns narration on.

Two further journeys connect five everyday-life models and four money/time models. All models remain directly accessible through search and category filters.

## Inputs, privacy and interpretation

- Scenario values live in component memory. Reloading restores examples; they are never written to storage or sent to cloud sync.
- An explicit baseline checkbox uses relevant authored age/height values. The camera uses the authored baseline height when available.
- A birth-date-derived week calculation uses civil dates, including leap days and daylight-saving boundaries. A chosen age milestone is a scenario horizon, never a prediction.
- Reflect on this opens an editable draft in FINITE's existing Reflections. Saving is a separate action owned by the original app.
- Every calculation includes its assumptions and formula. Scientific comparisons link to primary references in the UI.
- Money models use the same currency unit throughout. Returns, inflation and spending are assumptions; taxes and fees are excluded. No exchange-rate or market-data feed is implied.
- Body counts multiply a supplied rate by time. They are not health measurements or recommendations.
- The scale flight honors both the app’s Nonessential motion setting and the operating-system reduced-motion preference; chapters remain available with instant transitions.

## Implementation

`public/perspectives/data.mjs` defines the catalog and references. `models.mjs` owns pure validated calculations. `visuals.mjs` retains the exact accessible measurement figures. `public/three/` provides the primary dimensional objects and charts, including the modeled hourglass and shared lazy renderer. `explorer.mjs` integrates the library, forms and reflection/navigation events. `journey.mjs` owns the camera and narrative. Their two CSS files use the original brand tokens inside shadow roots.

The original HTML entry points remain identical. The original local/cloud state and health models own their existing data. Service-worker shell v31 includes every new module and stylesheet.

## Verification

`npm test` runs existing unit and browser acceptance checks plus `npm run test:perspectives`. These cover pure calculations and component behavior across every screen, invalid inputs, rare probabilities, negative returns, zero horizons, exact units, civil-date arithmetic, baseline preservation, reflection drafts, navigation, reduced motion and lifecycle cleanup. The browser acceptance suite also enters the library from the original Atlas and verifies visible 3D pixels when WebGL is available. `npm run test:three` checks geometry, quantities, object bounds, selection, resource disposal, lazy scheduling and unsupported-device fallbacks.

Primary statistical charts are flat and immediately readable. Water volume, tangible book and money collections, and the physical scale journey retain dimensional geometry with captions declaring what each dimension measures. Their precise measurement views retain readable labels in a horizontally scrollable region on narrow screens. Captions reflow, the scroll region accepts keyboard focus, and a visible cue explains swiping and arrow keys. Live browser checks cover phone and desktop layouts, model edits, linked journeys and the reflection flow.

## Visual review and expansion

All 30 models support expanded views with their controls and results together. See `VISUAL-REVIEW.md` for the model-by-model decisions. Flat charts show their labeled axes directly. The dimensional water comparison retains its reference frame between edits; Fit current values explicitly reframes that view. Water uses true volume spheres, reading uses counted book blocks, and the solar model uses a linear distance ruler. Native dialogs restore focus and scrolling when closed, reset, or removed.
