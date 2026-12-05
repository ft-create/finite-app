> **Historical prototype document — superseded.** This document describes an early FINITE prototype. For the current implementation, follow the code, [README](README.md), the [free-time spec](../docs/brand/FREE-TIME-SPEC.md) and [Perspectives documentation](../docs/PERSPECTIVES.md). Statements below about demonstration mode, sample-only calculations, unavailable authentication, and the original storage or routing structure no longer describe the current app. Retained for historical context; do not use as launch instructions.

# Architecture

## Free time and Models (current, 18 October 2026)

Finite is time budgeting (`../docs/brand/FREE-TIME-SPEC.md` is the contract): a week is 168 hours, some are spoken for, and Finite budgets the hours you get to choose. Five places in one row: **This week · Log · Time · Recaps · Models**; Settings and About sit in the account menu.

- `freetime/freetime.mjs` renders `<finite-week>`: This week (the living Allotment, intended against lived per bucket), the weekly check-in, Recaps, first run and committed time. `freetime/periods.mjs` is the pure period maths; `freetime/mark.mjs` is the seam to `allotment/allotment.mjs` (`<finite-allotment>`, the living mark).
- `focus/store.mjs` (six buckets, the session record, subjects under Work, validation, merge, zone-aware periods) and `focus/week.mjs` (committed time, ISO weeks, reconciliation `lived = estimate ?? timed`, the allotment) are the pure data model. `focus/focus.mjs` renders `<finite-focus>`: the Log screen (timer and Add hours) and the Time views. The folder keeps its historical name; it no longer frames the product.
- `cloud/sync.js` moves sessions, weeks and committed time privately to `finiteUsers/{uid}/focus/{id}`, `weeks/{weekId}` and `finite/commitments` under owner-only rules; records are tombstoned, never hard-deleted while an account exists. The IronCade link for Fitness and Meditation is server-to-server between the two Firebase projects and is off until the person switches it on.

**Models** holds everything described below and in `../docs/PERSPECTIVES.md`: Life, By age, the Atlas (Scale, Money, Health) and the thirty perspectives. Nothing in Models is unlocked by, counts toward, or is suggested from the week; the two share only identity tokens and the private account.

Finite remains a self-contained design component for maximum fidelity to the supplied prototype, with a conventional static-PWA shell added around it.

```text
finite/
├── index.html                 deploy entry
├── Finite.dc.html             editable component source
├── support.js                 design-component runtime
├── pwa.js                     install and service-worker registration
├── sw.js                      offline shell
├── manifest.webmanifest       PWA metadata
├── icons/                     SVG and generated PNG application icons
├── model/
│   ├── adapter.js             model-result normalization contract
│   └── sample-model.js        demonstration-only fixture
├── _ds/                       vendored component runtime the page compiler loads
└── documentation
```

## Component organization

`index.html` and `Finite.dc.html` contain:

1. `<helmet>` — fonts, global styles, animation and breakpoint rules.
2. Template — all routes and overlays, gated with `<sc-if>` and `<sc-for>`.
3. `Component extends DCLogic` — state, routing, local persistence, interactions, drawing helpers, and render values.

Keep `index.html` and `Finite.dc.html` identical when editing the component.

## Routing

Only route identifiers are written to the hash:

```text
#landing
#gallery
#overview
#visualize/hourglass
#visualize/weeks
#visualize/timeline
#settings
```

No date of birth, health factor, scenario value, or reflection is allowed in a URL.

## Local state

Saved under `finite.local.v1`:

- baseline form
- lifestyle selections
- reflections
- pause preference
- week density
- selected scenario and visualization preferences

Transient values such as the current clock, dialogs, scrub position, and draft text are not persisted. Deletion removes the saved record and suppresses immediate re-creation until the user makes a new persistent change.

## Clock and motion

A single interval updates `state.now`. All elapsed values derive from timestamps rather than accumulated frames. The Weeks view throttles clock rendering because thousands of cells do not need one-second refreshes.

- Time movement: linear and timestamp-derived
- User response: `cubic-bezier(.22, 1, .36, 1)`
- Reduced motion: animation removed while numerical information remains

## Week-grid performance and accessibility

The field is memoized using date, scenario, density, current week, decade filter, selection, and keyboard focus. Click handling is delegated to one container. Keyboard movement is grouped by one week horizontally and 52 weeks vertically.

Only one cell is in the tab order at a time. The full visualization also exposes a concise textual summary so assistive technology does not need to traverse thousands of cells.

## Model boundary

The interface should consume only a normalized result containing:

```js
{
  mode: "sample" | "validated",
  modelName: "",
  modelVersion: "",
  calculatedAt: "",
  referenceRange: { low, central, high },
  currentScenarioRange: { low, central, high },
  includedFactors: [],
  omittedFactors: [],
  limitations: []
}
```

A result must not render unless both ranges contain finite, internally ordered low/central/high values. Sample mode must keep the demonstration banner visible.

## PWA behavior

The service worker precaches the local shell and uses a navigation fallback to `index.html`. External Google fonts are not required for basic function; system/Georgia fallbacks preserve usability if the font network request is unavailable.
