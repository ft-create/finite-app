# FINITE dimensional views

`viewer.mjs` registers `<finite-3d>`. It accepts an `object` identifier, a `scene` JSON attribute, or a `sceneData` property. `objects.mjs` provides owned, normalized geometry for reference objects. `chart-scenes.mjs` consumes the existing perspective calculator results. `legacy-scenes.mjs` consumes the original Life and Atlas measurements.

## Rendering and interaction

A single on-demand WebGL2 renderer paints visible components into their individual canvases. Observers defer offscreen work. At most four components render per frame; there is no idle animation loop or automatic spinning. Disconnecting a component disposes its owned geometry, materials and textures. The shared environment and renderer remain reusable. Compact previews are inert. Larger scenes support pointer/keyboard rotation, pinch zoom, and front/reset views. Comparison rotation keeps measured guide positions fixed and does not independently zoom the ruler.

The original motion preference and system reduced-motion setting remain respected by the surrounding journeys and comparisons. Money value changes use a bounded 900 ms camera pullback, with immediate final views under reduced motion. The renderer stops scheduling frames when the transition completes.

The original Time comparison uses duration bars with a common start. Zoom changes the visible time horizon, with arrows for clipped spans and labeled markers for subpixel durations; it never enlarges an hourglass to encode time.

The Money ladder counts exact 3D blocks. Each unit is named; 1,000 units form a larger group before the next step counts in thousands, millions, or billions. Amount controls precede the model, and the same counts remain available without WebGL.

## Expanded views and growth

The viewer offers a native dialog with zoom buttons, keyboard controls, and a sticky close control. Perspective workbenches, scale journeys, and comparisons expand their inputs and rulers together. Closing, Escape, reset, navigation, or disconnection restores focus and page scrolling. No browser-fullscreen permission is required.

Editable linear charts retain their initial ruler until **Fit current values** is chosen. Overflow is announced rather than silently changing the scale. Water sphere volume follows cubic geometry; reading uses grouped book blocks; solar positions use linear distances with explicitly illustrative planet sizes. Money blocks retain proportional world volume through regrouping while the camera pulls back.

## Measurement conventions

Depth does not invent a new measured quantity. Every chart includes its encoding convention and retains an exact measurement view. Scene metadata records encoded quantities for regression checks. Identity models are schematic references; atomic geometry is conceptual. The hourglass conserves the indicated sand volume as progress changes, rather than mapping percentage to sand height. Ink is the remaining share; ash is elapsed (the legacy `cyan`/`purple` token names now hold ink `#111111` and ash `#8E8F8A`).

## Availability and packaging

Three.js 0.186.0 is vendored locally with its MIT license. No model assets, inputs or environment textures are fetched from external services. Service worker v31 caches the runtime and geometry. If WebGL2 is unsupported or its context is lost, each supplied fallback remains available and the perspectives measurement view opens automatically. A reload can restore 3D after transient context loss.

Run `npm run test:three` for geometry, measurement and renderer lifecycle tests. `npm test` also exercises the existing application and real browser rendering where WebGL is available.

Statistical comparison views use flat charts: the population intervals, age medians, time-duration comparison, week grid, timeline, time rings, and nonphysical perspective results no longer mount a 3D viewer. Dimensional geometry remains available for actual objects, scale journeys, water volume, and tangible collections.
