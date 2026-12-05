# FINITE: continuous comparison

FINITE now has a shared comparison instrument in Scale, Money and Life. Choose
two finite quantities and move a logarithmic camera through their difference.
The quantities stay fixed while their apparent size changes on one shared ruler.

## How it feels

- Drag the scene horizontally or use the native zoom slider. Left zooms in;
  right zooms out. Vertical touch gestures remain available for page scrolling.
- Choose any two references from each module's lists. Presets include human /
  hydrogen atom, human / Milky Way, million / billion, and day / 80 years.
- Focus A, Focus B and Fit both animate the camera over 450 ms.
- Travel A → B makes one five-second journey between the quantities. It can be
  paused or interrupted by input; it never loops automatically.
- Keyboard users can use the native selects, range input and focus buttons.
- Reduced-motion preference makes camera moves immediate. Leaving the route or
  hiding the document cancels scheduled animation frames.

## What the animation means

The vertical colored measurement spans are proportional to the quantities.
Their ratio is invariant at every camera position. A right-side reference ruler
shows the current span in metres, USD or seconds. The camera moves continuously;
it does not invent intermediate reference objects or interpolate their values.

Subpixel quantities disappear at their actual scale; a dashed locator marks the
position and explicitly says that the measurement is below one screen pixel.
Oversized spans extend beyond the viewport and are labeled accordingly. Original
Scale artwork identifies the reference; the artwork's silhouette is not itself
a scientific outline. Measurements and sources remain available for both choices.

Scale uses the existing dataset and an explicitly authored profile height, when
available. Otherwise it labels the human anchor as a 1.70 m reference. Money uses
the existing powers-of-ten amounts. Time uses fixed unit arithmetic (a year is
365.25 days); 80 years is a reference duration, never a forecast about the user.
Health retains its evidence-led interaction: unlike lengths, amounts and
durations, those claims cannot honestly be combined into a universal ruler.

## Implementation

`model/comparison.js` contains pure arithmetic and dimensional checks.
`comparison.js` implements a native custom element with isolated styles and
requestAnimationFrame rendering. High-frequency pointer input never rerenders
the parent React app, enters profile state, or writes local storage/cloud data.
The existing reference explorers remain below the new comparison instrument.
Both HTML entry files are synchronized. The service-worker version is bumped and
all three new runtime assets are precached.

No framework or animation-library dependency was added to the shipped app. jsdom
is a development-only dependency for deterministic in-memory component tests.

## Review

1. Install dependencies with `npm ci`; run `npm run serve`.
2. Open `http://localhost:4173/#scale`. Compare human / atom, then human / galaxy.
3. Drag continuously, use the zoom slider with arrow keys, focus each quantity,
   and interrupt a running journey. Check the dashed subpixel markers.
4. Open `#money`; confirm million / billion remains a 1,000× comparison as you zoom.
5. Open `#overview` and find the duration comparison. Confirm the reference labels.
6. At 390 px width, check select labels, horizontal dragging, vertical page scroll,
   control access and long measurement labels. Repeat with reduced motion enabled.
7. Navigate away during a journey and back. Verify the instrument reconnects cleanly.

Validation commands: `npm run test:unit` (605 existing non-browser checks plus 12
comparison and brief tests) and `npm test` (also includes the existing browser suite).
The local browser's administrator-policy check was unavailable during authoring,
so browser rendering, physical touch behavior and full-browser acceptance remain
unverified. The new component tests use an in-memory DOM, not a browser.

## Public experimental website

The existing `/designbrief/` now leads with the same three interactive instruments.
Tabs support arrow keys, Home and End; hiding a panel stops its journey. The
optional height is in centimetres, held in this page's memory only, and clears
back to an explicitly labelled 170 cm reference. No React app, Firebase SDK,
account, service-worker registration or profile store is loaded by the brief.
Physical references retain their measurement definitions; the proton comparison
explicitly uses the dataset's charge radius rather than calling it a diameter.

Export a static copy of this brief for another host. Paths in the export are
prefixed with `/finite/`:

```sh
node scripts/export-experiment.cjs /path/to/export/finite
```

The export includes only the brief, reference modules, comparison component and
SVG artwork. Its manifest hashes every exported asset. Component URLs resolve
relative to the component script, so nested routes and both trailing-slash
variants work without a cross-origin iframe or changes to hosting headers.
