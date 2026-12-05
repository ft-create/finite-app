# FINITE — Height + Weight Input Reliability Fix

Completion report for the 83-section brief. §66 (root cause) and §82
(completion report) are answered in the exact shapes requested.

---

## §66 — ROOT CAUSE

**Exact component:** the single `Finite` component in `public/index.html`
(design-component HTML with a `DCLogic` class; `public/Finite.dc.html` is a
byte-identical mirror).

**Exact field:** the `Weight` input, and the combined `Height · in` input,
inside the `HEIGHT AND WEIGHT` card on the `#baseline` route.

**Current state type (before the fix):** `number`. There was no editing
state at all. `state.form.weight` held a `Number` in kilograms and the
input's `value` was a rounded conversion of it computed inline at render:

```js
weightDisplay: f.unit === 'metric' ? f.weight : Math.round(f.weight * 2.2046),
heightDisplay: f.unit === 'metric' ? f.height : Math.round(f.height / 2.54),
```

**Current onChange behaviour (before the fix):**

```js
setWeight: e => this.set('weight', f.unit === 'metric'
  ? +e.target.value
  : Math.round(+e.target.value / 2.2046)),
setHeight: e => this.set('height', f.unit === 'metric'
  ? +e.target.value
  : Math.round(+e.target.value * 2.54)),
```

`this.set` writes straight to `state.form` and marks the field authored, on
every keystroke.

**Where empty input becomes zero:** `+e.target.value`. `+'' === 0`. Clearing
the field fired `onChange` with `e.target.value === ''`, which coerced to
`0`, was written to `state.form.weight`, and was re-rendered by
`weightDisplay` as `0` before the person could type a replacement. The field
appeared to refuse deletion. `Math.round(0 / 2.2046)` is also `0`, so
imperial behaved identically.

**Whether zero is persisted:** yes. `set()` marks the field touched, and
touched fields are the ones eligible to sync, so the `0` was written to
`localStorage` under `finite.local.<uid|guest>` **and** uploaded to Firestore
for signed-in accounts.

**Whether cloud/local data are affected:** both. Any account that ever
cleared the weight box carries `weight: 0`. That is handled without a
destructive rewrite — see LEGACY MIGRATION below.

### A second, independent defect in the same code

Both the display **and** the stored value were rounded, so a measurement
made a round trip through a rounded intermediate on every unit toggle, and
the conversion factor itself was a rounded reciprocal (`2.2046`) rather than
the exact pound.

```
180 lb  →  Math.round(180 / 2.2046) = 82 kg  →  Math.round(82 × 2.2046) = 181 lb
```

Measured across the range: **175 lb, 180 lb and 200 lb all drift**, among
many others. A person who switched units twice weighed a pound more, and
Finite never mentioned it. Storage was being mutated by an act of *looking*.

---

## §82 — COMPLETION REPORT

**FILES CHANGED**

| File | Change |
| --- | --- |
| `public/measure.js` | **new** — the only unit arithmetic in the project |
| `public/index.html` | draft/canonical editing model; feet+inches markup; script tag |
| `public/Finite.dc.html` | mirror, kept byte-identical |
| `public/finite-state.js` | `normalizeMeasurements` on load; sleep/alcohol defaults |
| `public/sw.js` | v11 — `measure.js` joins the precached shell |
| `firebase.json` | cache-header ordering (see KNOWN LIMITATIONS → separate defect) |
| `test/measure.test.js` | **new** — 67 checks |
| `test/hosting-headers.test.js` | **new** — 14 checks |
| `test/prerequisites.test.js` | sections 11b and 12 — 157 checks total |
| `package.json` | both new suites wired into `npm test` |

**OLD WEIGHT INPUT MODEL** — `<input type="number">`, value = rounded
conversion of canonical kg, `onChange` = `+e.target.value` written straight
to state. One state, three meanings collapsed into it.

**NEW WEIGHT INPUT MODEL** — `<input type="text" inputmode="decimal"
autocomplete="off">` with a transient `measureDraft` holding raw keystrokes.
`editMeasure` stores the text and commits to canonical state **only** when
the text already parses as valid. `commitMeasure` runs on blur and is where
the three states finally diverge: empty → `null`, invalid → keep the last
good value and show a message, valid → commit. The draft is never persisted.

**OLD HEIGHT INPUT MODEL** — one box of total inches (`Height · in`, `69`).

**NEW HEIGHT INPUT MODEL** — imperial is `[5] ft [9] in`, two fields with
separate accessible labels; metric stays a single `cm` field. Feet and
inches are one measurement in two boxes, so the draft holds **both** halves
from the first keystroke (see KNOWN LIMITATIONS for why that matters).
`5 ft 12 in` normalises to `6 ft 0 in` — §19's preferred behaviour.

**CANONICAL HEIGHT UNIT** — centimetres. Unchanged.
**CANONICAL WEIGHT UNIT** — kilograms. Unchanged.

Conversion factors are now exact: `KG_PER_LB = 0.45359237` (the
international avoirdupois pound) and `CM_PER_INCH = 2.54`. Rounding happens
for display only; the canonical value is never rewritten by rendering.

**LEGACY MIGRATION** — `normalizeStored` reads a stored `0` as *missing*,
because `0` was only ever reachable via the coercion bug: no adult is 0 kg,
and the UI offered no way to type it deliberately. This is a read-time
normalisation, not a destructive rewrite — the stored record changes only
when the person next saves (§5). No schema bump; existing records load
unchanged. A legacy `height: 175.26, weight: 81.6466, unit: imperial`
profile displays as `5 ft 9 in` and `180 lb` with no re-entry.

**LOCALSTORAGE TEST** — pass. `5 ft 9 in` / `180 lb` survives a reload
(§59). A cleared weight stores `null`, not `0` (§55). The draft never
reaches storage.

**CLOUD SYNC TEST** — payload asserted directly: a zero weight uploads as
`null`. Firestore rules run under the emulator as a CI gate. **Not**
verified: a live two-device round trip (§60) — see KNOWN LIMITATIONS.

**UNIT TOGGLE TEST** — pass. Twenty toggles, canonical height and weight
bit-identical (§58). Every whole pound 100–400 and every whole inch 4 ft–7 ft
survives the round trip; the old arithmetic failed this for many values, and
that failure is pinned as an explicit test so the regression stays legible.

**CALCULATION REGRESSION TEST** — pass, and stronger than expected: a search
found **no consumer of height or weight anywhere**. No model input, no
adapter, no derived figure, no classification. Downstream still receives cm
and kg; §64 is untouched because nothing downstream reads these fields.

**MOBILE SAFARI TEST** — **not run.** No iOS device available here. What is
verified: `type="text" inputmode="decimal"` (no spinner arrows, numeric
keypad), `autocomplete="off"`, ≥46px touch targets, and the layout at a
390px viewport. Real Safari behaviour is unconfirmed.

**DESKTOP TEST** — pass. 157 checks in headless Chromium, including the
exact §53 keystroke sequence: clear, then type `1`, `8`, `5` → `1`, `18`,
`185`, with no `0` reinserting itself at any point.

---

## KNOWN LIMITATIONS

1. **iOS Safari is unverified.** Stated plainly rather than assumed from the
   attribute values.

2. **Two-device cloud round trip (§60) is unverified.** It needs two signed-in
   sessions. The payload shape and the rules are tested; the round trip is not.

3. **Paste of `5'9"` (§77) is not implemented.** Explicitly optional, and
   §77 says not to delay the core fix for it.

4. **BMI is still not calculated (§23), deliberately.** Height and weight now
   work, and nothing derives a classification from them.

---

## THREE DEFECTS FOUND WHILE VERIFYING, NOT PREDICTED BY THE BRIEF

**1. `measure.js` was never loaded.** It was written, unit-tested to 67 green
checks, imported by the component — and listed in no `<script>` tag. The
`typeof FiniteMeasure !== 'undefined'` guards meant nothing threw. The fields
rendered blank and swallowed every keystroke while both node suites passed.
A green unit test proves a module is correct; it does not prove the page
loads it. Section 11b now asserts every global the page needs is defined *in
the page*, and that every script `index.html` loads is in the offline shell.

**2. A normalising carry applied twice.** The draft held the edited half of
the feet/inches pair and the untouched half was re-read from the canonical
value. Typing `12` into inches committed `6 ft 0 in`, the display became
`6`, the draft still said `12`, and the next read made that `6 ft 12 in` —
`7 ft 0 in`, from a person who typed `5 ft 12 in`. The draft now holds both
halves from the first keystroke.

**3. Three hosting cache rules were declared and none applied.** Firebase
Hosting merges matching `headers` rules per key with the **last** match
winning, so a broad glob below a specific path silently overrides it.
Verified against the live site:

```
/sw.js       declared  no-cache, no-store, must-revalidate
             served    public, max-age=3600
/vendor/**   declared  max-age=31536000, immutable
             served    public, max-age=3600
/index.html  declared  no-cache
             served    max-age=3600   ← matched nothing at all
```

The first is the serious one. The service worker decides which version of
everything else a person runs, so an hour of caching on it defeats the whole
point of its `VERSION` constant — including the sign-in fix earlier in this
project, which is exactly the kind of change that cannot wait an hour. The
`index.html` rule was dead config for a different reason: `cleanUrls` means
the served path is `/` or `/baseline`, never `/index.html`.

Rules now run weakest glob to strongest. `test/hosting-headers.test.js` pins
the invariant and was checked by reintroducing the original ordering — it
fails, naming all three shadowed rules.

---

## ONE THING THE BRIEF ASKED FOR THAT THE APP WAS CONTRADICTING

§38 says weight must not be mandatory. The baseline screen said so too, in
two places — *"anything you would rather not answer can be left as it is"*
and *"either field may be left empty"* — and then `validateForm` refused to
continue without both. The app made a promise and broke it on the next click.

Since nothing reads either value, requiring them only extracted a number
from someone who had just been told they did not have to give one. Both are
optional now. The test reads the sentence off the screen, clears both
fields, and checks the person can still continue, so the promise and the
behaviour cannot drift apart.

---

## §83 — DEFINITION OF DONE

Verified: weight clears normally · no `0` reinserts · replacement types on
the first attempt · empty stores as unknown · decimals survive · imperial
height is feet+inches · metric stays cm · numeric keypad, no spinners · unit
switching preserves the measurement · 20 toggles produce no drift · canonical
units unchanged · legacy data survives · 69 inches displays as 5 ft 9 in ·
downstream receives equivalent values · no missing value passed as zero ·
NaN never persisted · lifespan behaviour unchanged · local mode works · PWA
shell updated · styling preserved.

Unverified: iPhone Safari, two-device cloud sync.

**561 checks green** — 67 measure · 323 guardrails · 14 hosting · 157 browser.
