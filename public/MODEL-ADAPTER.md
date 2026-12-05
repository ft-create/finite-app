> **Historical prototype document — superseded.** This document describes an early FINITE prototype. For the current implementation, follow the code, [README](README.md) and [Perspectives documentation](../docs/PERSPECTIVES.md). The current Life experience uses a published population life table, perspective models use declared arithmetic scenarios, and optional authentication is connected. Statements below about demonstration mode, sample-only calculations or unavailable authentication no longer describe the current app. Retained for historical context; do not use as launch instructions.

# Connecting a validated model

The interface never computes an estimate itself. Replace the sample source and nothing
about the UI needs to change.

## Where the sample lives

The `SCEN` array at the top of the logic class in `Finite.dc.html`:

```js
{ id:'current', name:'Current inputs', note:'…', low:75.4, central:79.6, high:84.2 }
```

`scen()` returns the selected scenario, `ref()` returns the reference population. Every
visualization reads only `low`, `central`, `high` plus the entered date of birth.

## The adapter contract

```js
{
  mode: "sample" | "validated",
  modelName: "",
  modelVersion: "",
  calculatedAt: "",
  referenceRange:       { low: null, central: null, high: null },
  currentScenarioRange: { low: null, central: null, high: null },
  includedFactors: [],
  omittedFactors: [],
  limitations: []
}
```

## Rules the interface enforces

1. `mode: "sample"` keeps the amber demonstration banner on every screen.
2. If the model cannot produce a result, show *"Finite cannot generate an estimate right
   now. Your information has not been converted into a result."* — never a fallback number.
3. `low` and `high` are mandatory. A central figure without a range must not render.
4. Only factors present in `includedFactors` may appear as a scenario on the Scenarios page.
5. `omittedFactors` drives the "missing information" counters and the widened-range copy.
6. Differences between scenarios are labelled as the distance between two model outputs —
   never as years gained or lost.
7. `modelName`, `modelVersion`, dataset date and `limitations` render verbatim on the
   Methodology page. Methodology is never hidden inside terms.

## Inputs available to a model

`state.form`: `dob`, `region`, `height` (cm, canonical), `weight` (kg, canonical),
`activity`, `nutrition`, `smoking`, `diabetes`, `weightChange`. Any value may be
`"Prefer not to answer"` or absent; the adapter must widen the range rather than refuse.

Units are stored canonically and converted only for display.
