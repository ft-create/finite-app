# FINITE — MEASURING LIFE · Pre-implementation audit (§150)

Date: 2026-08-22 · Repo state audited at commit 1f81566

## Current routes
landing, how, gallery, intro, baseline, factors, calculating, overview
(Life — hourglass/weeks/timeline live here), visualize (legacy alias →
overview), scenarios (now "By age"), reflections, influences (Modifiable
Health Influences), method, privacy, settings. Flat string routes in
`ROUTES`, hash-synced via readHash/syncHash, gated by `atX` booleans
feeding `sc-if` blocks.

## Component architecture
One design-component page: `public/index.html` (mirrored byte-identical to
`public/Finite.dc.html`), a single `Component extends DCLogic` class with
one large render-values object. React 18 + Babel standalone, vendored.
No module system, no lazy loading. Sections are `sc-if` blocks in `<main>`.

## Time module (current product)
Hourglass, week field, timeline, zoom tabs (life/year/month/week/today),
"By age" ladder from `model/life-tables.js` (NCHS US 2023, both sexes),
validated through `model/adapter.js` range gate. All population-labelled.

## Model adapter
`FiniteModel.validateScenarios` — low ≤ central ≤ high gate; rejected
ranges are dropped, never drawn.

## Local state
`finite-state.js` (FS): schema-versioned localStorage records keyed by
identity, `meta.touched` separates authored values from prototype
defaults, `meta.onboarding` flags. persistSnapshot persists only:
form, reflections, paused, density, scenario, zoom, vis, meta.
Anything else in component state is ephemeral by construction.

## Firebase / auth / sync
`cloud/sync.js`: Google sign-in only (approved accounts), Firestore mirror under
finiteUsers/{uid}, listeners reconcile local-first; account deletion
(data before auth); welcome email pipeline in `functions/` (queued via
Auth onCreate, sent via Resend once RESEND_API_KEY exists).

## Export / PWA / offline
JSON export with authoredFields. `sw.js` v17: precached SHELL, prefix-
scoped cache eviction, network-first navigations. `manifest.webmanifest`
still says "Demonstration mode" — stale, fixed in this pass.

## Design tokens
`C` object (ink/muted/lived #8D7CE8/rem #70BBC8/pos/caution/risk/line…),
Instrument Serif + DM Sans, #0C0E13 ground, 40px grid overlay,
uppercase-tracked kickers, 24px-radius cards. WCAG-corrected greys
(#7E8390 minimum).

## Visualization technology
Inline SVG (hourglass), CSS grid fields (weeks), styled divs (ladders).
No canvas/WebGL. Smooth CSS transitions; prefers-reduced-motion honored.

## What is reused
Everything above. TIME remains intact at its current routes; the Atlas is
added around it. Health = existing influences module (no second engine).
Life tables, evidence registry, claims gate, measure.js untouched.

## What is extracted / added
- `model/format.js`      — numeric formatting engine (human/scientific,
                           significant digits) shared by SCALE and MONEY.
- `model/modules.js`     — module manifest registry (§91).
- `model/scale-reference.js` — versioned, sourced reference measurements
                           10⁻¹⁵ m → 10²⁷ m (§148).
- `model/money-scale.js` — $1→$1T rungs, disclosed physical assumptions,
                           stock-vs-flow copy, refusal for world totals.
- New routes: atlas, scale, money. New nav: Atlas · Life · By age ·
  Method · Settings.

## What is deferred (reported, not silently skipped)
Personal financial persistence (money amounts stay in-memory only this
release), clinical measurements (BP/BMI/oral), server-side dataset
ingestion, WebGL continuous zoom, module lazy-loading, YOU page, search.
