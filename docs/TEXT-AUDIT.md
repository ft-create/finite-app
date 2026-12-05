# Text audit — 18 October 2026

Trigger: the owner's phone screenshot of Models › Life, circling the 3D
hourglass controls ("Can you do a whole audit on all the text"). The
buttons were near-black text on near-black pills, and the caption still
said "Purple band … cyan …" a palette that was retired at v48.

Scope: every user-visible string. That means rendered text, buttons, captions, legends,
placeholders, aria-label / alt / title, meta and manifest, and the access emails.
The inventory was taken two ways: a Playwright dump of every visible
text node and accessible name on all 59 routes (shadow roots included),
and a source sweep of index.html, the 3D viewer and scenes, comparison,
perspectives, focus, cloud, model, privacy/terms, manifest and
functions/. About 2,000 distinct strings were read. The tables list only
the strings that changed or were judged and left. Anything not listed was
read and passed.

Rules applied: plain words; one idea per sentence; captions at most 12 words
(3D captions may add the 3-word "Depth is decorative." that tests pin);
buttons 1–3 words; colour is named only when it is the colour on screen,
otherwise "pale" (ash, lived) and "dark" (ink, to the median); one term
each: **Lived**, **to the median**, **Measuring Life**, **Quality time**,
**Your details**; guardian voice (docs/brand/BRAND-PLATFORM.md, "Emotion,
voice, refusals". No VOICE.md exists in this repo); no streak, score or
guilt words; nothing that reads as a prediction.

Problem key: **stale-colour**, **illegible**, **wordy**, **inaccurate**,
**inconsistent**, **jargon**, **AI-ish**.

## Counts

| Problem | Found | Fixed |
|---|---|---|
| stale-colour | 13 | 13 |
| illegible (under 4.5:1) | 10 (198 text runs) | 10 (198) |
| wordy | 114 | 114 |
| inaccurate | 4 | 4 |
| inconsistent | 7 | 7 |
| jargon | 18 | 18 |
| AI-ish | 37 | 37 |
| **Total** | **203** | **203** |

Counted from the tables below; a row marked "(n)" covers n strings.
A string with two problems is counted under its main one. Left unfixed,
with reasons, is at the end.

## 1. 3D viewer controls — `public/three/viewer.mjs`, `public/expand-view.mjs`

| Where | Current | Problem | Fix |
|---|---|---|---|
| viewer.mjs:86 `button` style | text #2A2B28 on rgba(18,21,28,.8) pill → 1.23:1 | illegible | ink #111111 on plaster #E4E4E0 (16.4:1), border #74756F, hover #D1D2CD |
| viewer.mjs:85 `.label` | label text in the series colour (ash #8E8F8A, 1.73:1) | illegible | text stays #1D1E1C on plaster; series colour becomes a 3px left swatch |
| viewer.mjs toolbar hint | 3D · Drag to rotate · Pinch to zoom | wordy | Drag to turn · Pinch to zoom |
| button | Expand view | wordy | Expand |
| button | Front view | wordy | Front |
| button | Reset view | wordy | Reset |
| button | Fit current values | wordy | Fit values |
| dialog title (default) | Explore the measurement / Expanded visualization | AI-ish | Full view |
| expand-view.mjs:3 default title | Explore the measurement | AI-ish | Full view |
| status | Preparing 3D… | jargon | Loading 3D… |
| scale status | The amount extends beyond this view. Choose Fit current values to see it all. | wordy | Part of it runs past the edge. Choose Fit values. |
| scale status | The ruler stays fixed as your inputs change. Fit current values resets the view to the new amount. | wordy | The ruler holds still as you change inputs. |
| canvas aria-label | Interactive three-dimensional model. Drag to rotate. Arrow keys rotate; plus and minus zoom; Home resets. | wordy | 3D model. Drag or use the arrow keys to turn. Plus and minus zoom. Home resets. |
| aria suffix | . Drag to rotate; arrow keys rotate, Home resets. | wordy | . Drag or use the arrow keys to turn; Home resets. |
| failure | 3D is unavailable on this device. The measurement view remains available. | jargon | 3D is unavailable on this device. The chart below still works. |

## 2. 3D captions — `public/three/objects.mjs`, `chart-scenes.mjs`, `legacy-scenes.mjs`

| Where | Current | Problem | Fix |
|---|---|---|---|
| objects.mjs hourglass | Purple sand marks elapsed time; cyan marks the remaining share of the selected time horizon. Rotate the vessel to explore its form. | stale-colour | Pale sand is time lived. Dark sand runs to the median. |
| chart-scenes.mjs DEPTH | Depth is decorative; it does not encode another quantity. | wordy | Depth is decorative. |
| chart-scenes bars | Only bar length measures …; both bars share a zero and one linear scale. Very small bars may be too small to distinguish. | wordy | Bar length is {unit}, on one scale from zero. |
| chart-scenes weeks | Each full block is exactly one seven-day week. Partial widths preserve … 364 days, not a calendar year. | wordy | One block is one week. A 52-block row is 364 days. |
| chart-scenes day | Arc lengths measure hours out of 24. Their positions do not specify when activities occur. | wordy | Arc length is hours out of 24, not time of day. |
| chart-scenes calendar | … purple begins near Earth's formation … | stale-colour | One block is one day. Pale blocks begin when Earth forms. |
| chart-scenes earth clock | Purple is the selected interval at the end of Earth's 24-hour clock … | stale-colour | The pale arc is your span, just before midnight. |
| chart-scenes reading | … A partial cyan spine preserves the remaining fraction … | stale-colour | Each block is the stated number of books. A thin one is a part. |
| chart-scenes beads | … the final cyan bead preserves any remainder … | stale-colour | Each bead is the stated amount. The last bead holds any remainder. |
| chart-scenes water | The purple sphere equals … Zero water means no cyan sphere. | stale-colour | Volume is water. The pale sphere holds one 50 × 25 × 2 m pool. |
| chart-scenes chance | One full bead represents one percentage point. The final colored bead's volume … machine precision … less than certainty. | wordy | One bead is one percentage point. A probability, not a tally. / Shown as 100%, never certain. |
| chart-scenes compound label | Purple: balance · Cyan: contributed | stale-colour | Pale: balance · Dark: contributed |
| chart-scenes compound note | Both axes are linear, with all series on the same plane … without smoothing. (41 words) | wordy | Linear axes, one plane, no smoothing. The gap is growth or loss. |
| chart-scenes shared years | … Chosen milestones are scenario boundaries, not lifespan predictions. | wordy | Both start now. The bridge is shared time. Milestones are chosen, not predicted. |
| chart-scenes million cubes | Every cube is the same size … no extra data axis … | wordy | Each cube is one million. 1,000 cubes make one billion. |
| chart-scenes log ruler | Equal ruler steps represent equal multiplication factors … | jargon | Equal steps multiply, not add. Only left-to-right position is measured. |
| chart-scenes solar | Horizontal positions show model distance … (52 words) | wordy | Position is distance from the Sun, to scale. Planet sizes are not. |
| chart-scenes rhythm | … not a body recording, a health signal or a rhythm to follow … | wordy | Each mark starts one interval. Arithmetic, not a body recording. |
| chart-scenes attention | The colored length is the selected share … | stale-colour | The pale length is your share of a 16-hour waking day. |
| chart-scenes fallback | Explore the measurements below. / The measurement view contains this perspective's precise chart. | AI-ish | See the chart below. / The chart below has the exact figures. |
| legacy ranges | Each solid band spans the middle half … (33 words) | wordy | Band: the middle half. White mark: the median. Population figures, not predictions. Depth is decorative. |
| legacy medians | … Cyan marks the supplied age … | stale-colour | The median at each starting age. Dark dot: your age. The ruler starts above zero. |
| legacy ratios | Each sphere compares … equal multiplication factors … | jargon | Each row compares your amount with a reference. Steps multiply. Sizes are decorative. |
| legacy weeks | Purple is elapsed; cyan follows the existing population reference; low-relief blocks … | stale-colour | One block, one week. Pale: lived. Dark: to the median. Low blocks: the range. |
| legacy million | Every cube has equal dimensions … not banknote volume. | wordy | Each equal cube is $1 million. Exactly one thousand make $1 billion. |
| legacy rings | From outside inward … Depth separates the scales. | wordy | Outside in: life, year, month, day. Arc length is the share elapsed. |
| legacy timeline | … The original population range and scrub control remain below. | wordy | Length is years from birth, on one ruler. Depth is decorative. |
| legacy money blocks | Each block has the dollar value stated above … Colors separate groups of ten … | wordy | Volume follows value. Block size is not a physical size of cash. |
| legacy default | Depth gives the measurement a material form … | AI-ish | Depth is decorative. |
| objects.mjs × 21 object notes | e.g. "A deterministic sampling of a stylized spherical 1s probability cloud…", "An emissive stellar sculpture with procedural surface variation…" | wordy (21) | One or two short lines each, e.g. "A stylised hydrogen cloud. The nucleus is enlarged; there is no orbit." |

## 3. Perspective figures — `public/perspectives/visuals.mjs`

| Where | Current | Problem | Fix |
|---|---|---|---|
| figure hint | Swipe or use arrow keys to explore the chart | AI-ish | Swipe or use the arrow keys to scroll |
| figure aria-label | {TITLE IN CAPS}. Scroll horizontally when needed; focus here and use the arrow keys. | wordy | {Title in sentence case}. Scrolls sideways; use the arrow keys. |
| weeks legend | Elapsed / Within the chosen horizon | inconsistent | Lived / Rest of the span |
| weeks note | Each full mark is exactly seven days. Partial widths … | wordy | One mark is seven days. A row is 364 days, not a calendar year. |
| day note | Arc lengths show allocated hours, not the time of day when an activity happens. | wordy | Arc length is hours, not time of day. |
| cosmic calendar | … purple is the chosen lifetime … | stale-colour | One mark is one day. The pale bar is your lifetime. |
| earth clock | Purple is the selected interval … | stale-colour | The pale arc is your span. Tiny spans may not show. |
| marks | Marks are grouped for readability; the legend is … Color has no additional numeric meaning. | wordy | Each full mark is the amount above. A part-mark is the remainder. |
| chance / population | Each full mark represents one percentage point … not simulated trial outcomes. | wordy | One mark is one percentage point. Not simulated tries. |
| chance saturated | The computed value rounds to 100% at machine precision; it is still mathematically less than certainty. | jargon | Shown as 100%, but never certain. |
| compound | The dashed cyan line … The purple line … | stale-colour | Dashed: paid in. Solid: balance. The gap is growth or loss. |
| solar | All distances share one linear ruler … | wordy | Distances share one ruler from the Sun. Dot sizes are not diameters. |
| light | The upper route identifies the fixed distance … | wordy | Same distance. Bar length is travel time, on one scale. |
| million-billion labels | "1 mark = 1 million units", "1 billion", count time drawn in ash (1.94:1) | illegible | drawn in ink; legend swatch keeps the series |
| million-billion note | Every mark has the same area … without sleep or breaks. | wordy | Every mark is the same amount. Counting never pauses. |
| shared years | … scenario boundaries, not lifespan estimates. | wordy | Both start now. Shaded: shared years. Milestones are chosen, not predicted. |
| log ruler | Positions encode orders of magnitude … | jargon | Equal steps on the ruler multiply. They do not add. |
| rhythm | This is a spacing diagram for the supplied arithmetic rate … | wordy | Arithmetic spacing, not a recording or a rhythm to follow. |
| attention | … It makes no judgment about what the selected time is worth. | wordy | One waking day, to scale. No judgement about the time. |
| bars × 5 | e.g. "Both bars show energy on a linear scale. A very small battery-equivalent bar …" | wordy (5) | e.g. "Energy on one scale. The battery is a reference, not a claim." |
| empty | No chart is available for this perspective / Explore the values above. | AI-ish | No chart for this perspective / See the values above. |

## 4. Perspectives UI and journeys — `explorer.mjs`, `journey.mjs`, `models.mjs`, `data.mjs`

| Where | Current | Problem | Fix |
|---|---|---|---|
| explorer card link | Explore → | AI-ish | Open → |
| explorer expand | Expand view | wordy | Expand |
| explorer toggle | Use my entered baseline / Using your entered baseline. | jargon | Use my details / Using your details. |
| explorer copy-link title | Copy the page address to share this perspective. Your inputs are not in the address. | wordy | Copy a link. Your inputs are never in it. |
| explorer method | Unit arithmetic from the inputs above; no external population model is applied. | jargon | Arithmetic on your inputs. No population model. |
| explorer related | Bring the perspective back. / Try the measurements behind the journey. | AI-ish | Try the numbers yourself. / Three perspectives from the journey. |
| journeys × 3 | e.g. "Move from the hours behind a price to repetition, compounding, and the difference between a million and a billion." | wordy (3) | e.g. "A price in hours, repetition, compounding, a million and a billion." |
| journey.mjs header | Scale flight · A human anchor | AI-ish | Scale flight |
| journey.mjs intro | Drag to change scale, rotate the 3D objects, or let the story take you. | wordy | Drag to change scale, or let the story lead. |
| journey.mjs last chapter | The numbers changed; you did not become less important. A life is still where time is spent and choices made. | AI-ish | The numbers changed. You did not become smaller. Keep going. |
| journey.mjs, comparison.js hint | Drag or use arrow keys to rotate · Home resets · slider changes scale | wordy | Drag or use the arrow keys to turn · Home resets |
| journey.mjs reference | Human height reference; editable through your baseline. | jargon | Human height. Change it under Your details. |
| journey aria | Guided powers of perspective journey | jargon | Scale flight |
| models.mjs reflection lines × 20 | e.g. "A relationship lives in particular moments. This is an invitation to make room for some of them." | AI-ish (12) / wordy (8) | e.g. "A relationship lives in moments. Make room for some." |
| models.mjs habit | … without needing to become a perfect streak. | AI-ish (streak word) | A repeated choice becomes part of a life. It need not be perfect. |
| models.mjs solar assumption | The diagram's labelled axis is logarithmic so all planets remain locatable. | inaccurate (the chart is linear) | Chart dots are symbols, not sizes. |
| data.mjs card lines × 6 | "See money as seconds and discover the difference.", "Explore hypothetical growth…", "Explore the distance…", "Explore how independent chances accumulate.", "Reduce any group to one hundred dots and locate its proportions.", "Visualise an illustrative breath rate across time." | AI-ish (4) / wordy (2) | "Count a million and a billion in seconds.", "Growth, contributions and inflation, side by side.", "Count the lifetimes between you and another era.", "See how separate chances add up.", "Any group, as one hundred dots.", "A steady breath rate, counted over time." |

## 5. Life, By age, Method — `public/index.html`

| Where | Current | Problem | Fix |
|---|---|---|---|
| Life card eyebrow | Lifetime vessel | AI-ish | Hourglass |
| Life card button | Open the full visualization | wordy | More views ↓ (it scrolls to the three views; "Full view" would clash with Expand) |
| Life stat | Time lived | inconsistent | Lived (matches the legend "Lived · 45.1%") |
| timeline legend | Time lived · a fact | inconsistent | Lived · a fact |
| timeline legend | Uncertainty range · a pattern, not a line | inaccurate | Middle half · a spread, not a line |
| weeks legend | Within the uncertainty range | inaccurate | Past the median, in the middle half |
| aperture eyebrow | Time aperture | jargon | Now, at four scales |
| aperture row | Position in the life view | jargon | Position in a life, to the median |
| scrub | Scrub through today / Scrubbed to 14:30 — release to return to now | jargon | Move through today / At 14:30 · release to return to now |
| visualization title | The chronological field | AI-ish | The timeline |
| motion toggle | Pause nonessential motion / Resume the material | AI-ish | Pause motion / Resume motion |
| readout eyebrow | Readout · Life | jargon | Life |
| readout line | lived, against the age half this population reached | jargon | lived so far |
| readout line | to that population median — not a forecast | wordy | to the population median, not a forecast |
| readout footnote | Recomputed from the clock, so it is always right. | AI-ish | Read live from the clock. |
| "Described in words" × 2 | 50-word sentences ("…whose middle half spans … These are population figures from a published life table…") | wordy (2) | three short sentences each, same figures |
| gallery weeks caption | Ash is lived; ink runs to the median. | inconsistent (the 3D caption says pale/dark) | Pale is lived; dark runs to the median. |
| By age note | The identical table read from age 18. The gap between the two rows is survivorship, not a forecast. | wordy | The same table, read from age 18. The gap is survivorship, not a forecast. |
| By age note | This age is outside the published table, so Finite shows the adult population instead. | wordy | This age is outside the table, so Finite shows all adults. |
| Health registry missing | The evidence registry did not load, so there is nothing Finite is permitted to say here. No substitute text has been put in its place. | wordy | The evidence did not load. Finite shows nothing rather than guess. |
| Method | Moving it would push one study's hazard ratio … — arithmetic neither source supports. Health shows the evidence beside your answer instead. | wordy | It would push one study's hazard ratio through another population's table, which neither source supports. Health shows the evidence beside your answers. |
| Method | The source, retrieval date and table are listed below. Every build checks the transcription against the survivorship column. | jargon | Source, retrieval date and table are below. Every build re-checks the transcription. |
| Method › Sources | "verified" in #1F5E4F (4.05:1) | illegible | positive token #174A3E (5.38:1), also in DESIGN-TOKENS.md and the design brief |

## 6. Comparison panels and Money — `public/comparison.js`, `public/model/money-scale.js`, `index.html`

| Where | Current | Problem | Fix |
|---|---|---|---|
| time intro | Put two spans of time on the same timeline. Zoom from a single day to the years around it. | wordy | Two spans of time on one timeline. Zoom from a day to a life. |
| time note | Both bars begin at the same moment … (45 words) | wordy | Both bars start together, on one scale. An arrow means it runs on. 80 years is a reference, not a prediction. |
| Scale intro | Choose two things. Drag the scene to move through the space between their sizes. | wordy | Choose two things. Drag to move between their sizes. |
| Scale note | Colored spans use the same scale. Dashed markers … (60 words) | wordy | Both spans share one scale. A dashed marker is smaller than a pixel. Models show what is measured, not its exact shape. |
| money intro | Compare finite amounts on one ruler. Every tenfold zoom changes what fits on screen. | wordy | Two amounts on one ruler. Each tenfold zoom changes what fits. |
| unavailable | Comparison is unavailable. You can still explore the references below. | AI-ish | Comparison is unavailable. The references below still work. |
| height | Reference height: 1.70 m. Provide your height to personalize the comparison. | wordy | Reference height: 1.70 m. Add yours under Your details. |
| expanded title | Explore the {mode} comparison | AI-ish | The {mode} comparison |
| aria | 3D comparison references. In Rotate mode, drag or use arrow keys; Home resets the view. | wordy | 3D references. In Rotate mode, drag or use the arrow keys; Home resets. |
| ruler hint | Drag left to zoom in · right to zoom out | inconsistent (dot used as a clause break) | Drag left to zoom in, right to zoom out |
| Money field | Each cube is one million dollars. The whole field is one billion. A trillion is a thousand of these fields. | wordy | Each cube is $1 million. The field is $1 billion. |
| Money "Why it matters" | A stock and a flow can only be compared once the period is stated. "Debt versus GDP" compares … (31 words) | wordy | Name the period before comparing a stock with a flow. "Debt versus GDP" is a ratio, not two piles. |
| money-scale.js world totals | Global monetary aggregates … FINITE shows them only … never as hardcoded copy. | jargon | World totals change and differ by definition. Finite shows them only from a sourced, dated dataset, which this release does not ship. |
| Scale reference | The smallest reference in the set. Below this, size stops meaning what it means here. | AI-ish | The smallest reference here. Below it, size means something else. |

## 7. About, meta and share — `index.html`, `manifest.webmanifest`

| Where | Current | Problem | Fix |
|---|---|---|---|
| About card 02 | Where it went: Six places, from a day to a year. | inaccurate (places are the buckets; the views run day to year) | Your focus by day, week, month and year. |
| Focus sr-only intro | Finite. Deep focus: where is your deep focus going? Uninterrupted focus in a distracted world. … | AI-ish | Finite. Time your focus, then see where it went: by day, week, month, six months and year. |
| meta description | … A timer for uninterrupted focus and a calm record of where it went … with the measuring-life models of time, scale, money and health. | wordy | Finite — Measuring Life. A focus timer, and a quiet record of where your time went: by day, week, month and year. |
| og:description | same | wordy | A focus timer, and a quiet record of where your time went: by day, week, month and year. |
| og:image:alt | Finite: Where is your deep focus going? beside the Finite open ring. | inconsistent | The Finite open ring beside the words: Where is your deep focus going? |
| manifest description | … uninterrupted focus … The measuring-life models come along. | AI-ish | Where is your deep focus going? A focus timer, and a quiet record of where your time went: by day, week, month and year. |
| manifest shortcut Models | Measuring life | inconsistent (casing; says nothing) | Life, scale, money and health |
| Install (Chrome) | Look at the right end of the address bar — Chrome shows an install control there for Finite. / If it says "Open in app", Finite is already installed … | wordy (2) | Chrome shows an install control at the right end of the address bar. / If it says "Open in app", Finite is installed: click it. Otherwise click the install icon, then Install. |

## 8. Account and delete messages — `index.html`

| Where | Current | Problem | Fix |
|---|---|---|---|
| 11 delete / sign-out messages | e.g. "Nothing was deleted. Closing the account needs you to confirm it's you, and that window was closed — everything is exactly as it was." | wordy (11) | Keep the "Nothing was deleted." lead; one short sentence after, e.g. "Nothing was deleted. The confirmation window was closed. Everything is as it was." |
| sign-in errors × 2 | Finite could not complete that just now. Your data remain on this device. | wordy | That did not finish. Your data remain on this device. |

## 9. Emails, terms — `functions/access-email.js`, `public/terms.html`

| Where | Current | Problem | Fix |
|---|---|---|---|
| approved subject | Your Finite access is approved — welcome | wordy | Your Finite access is approved |
| approved body | the owner has approved your access to Finite. Welcome! Sign in with the same Google account to open the app. | AI-ish | the owner approved your access. Sign in with the same Google account to open Finite. |
| pending body | Your request to use Finite has been received and is waiting for the owner's approval. You do not have access yet. We will send a separate email if your request is approved. | wordy | Your request to use Finite is with the owner. You do not have access yet. One more email will follow if it is approved. |
| footer (text and HTML) | This is an account-access notice, not a marketing subscription. | wordy | An access notice, not a newsletter. |
| terms | Models of a life's measurable dimensions: … | jargon | Models of a life: … |

## 10. Contrast — placeholders and inputs

| Where | Current | Problem | Fix |
|---|---|---|---|
| all `::placeholder` (index, focus, explorer) | browser default #757575: 2.46:1 on page, 2.74:1 on cards | illegible (6 fields) | #44453F label grey: 5.18:1 on page, 5.75:1 on cards |

## Reviewed and left as they are

| Area | Why |
|---|---|
| Focus, Time, Study (`focus/focus.mjs`) | Already one heading and one line; buckets match `CATEGORIES`; no streak or guilt words. "Nothing recorded yet. That's allowed." is the guardian voice. |
| Health evidence text (`health/evidence.js`, `claims.js`, `sources.js`) | Each claim's wording is governed by the evidence registry and pinned by `health-guardrails.test.js` (causal-language gates). Rewording science copy needs the registry's review, not a copy pass. |
| Method life-table and source lists | Citations and table labels are transcriptions, not copy. |
| Perspective "Assumptions, calculation & sources" text | Behind a disclosure, which is where the details are meant to live; formulas stay exact. |
| Journey chapter narration (`journey.mjs`) | Body copy of a guided story, short per chapter; only the closing line was AI-ish. |
| privacy.html | Already short lists from the 17 Oct pass; accurate against sync.js and the rules. |
| Access gate (`cloud/access.js`) and `cloud/sync.js` status lines | Short and specific already. |
| Settings "Local mode. Nothing leaves this device until you sign in." | Reached only with the gate stubbed; a real visitor is signed in before Settings exists. |
| `functions/email-events.js` and `templates/archive/welcome-email.html` | Archived. No event reaches the renderer (`welcome-email.js` is a no-op), so its "works with no account" line is never sent. Left for the record. |
| Disabled controls ("Today" on the current period, empty "Save", first "Start · $1", first chapter "←") | 2.3–3.1:1 while disabled. WCAG 1.4.3 exempts inactive controls; the check counts them separately. |
| Ruler swatch for the pale series on a 3D label | The swatch is decoration beside a text label that already names the series. |

## Contrast check — `test/contrast.test.cjs`

Visits all 57 app routes plus privacy.html, terms.html and the real
access gate, at 390×844 and 1440×900, with the gate stubbed as in
prerequisites.test.js. Opens every `<details>`, waits for 3D viewers,
then walks every text node in the light DOM and in every shadow root.
For each node it composites the text colour onto the stack of
backgrounds up to the first opaque ancestor (crossing shadow hosts; gradients use their most
opaque stop; ancestor opacity applies). Input values and placeholders
count; SVG text uses its fill. Threshold 4.5:1, or 3:1 at 24px or 18.66px
bold. Runs in `npm test` (CI's acceptance step) and as
`npm run test:contrast`.

Before (origin/main, same checker):

```
Contrast: 120 views, 7886 text runs checked, 214 under threshold (58 distinct).
  198 excluding 16 runs on disabled controls:
  120  3D toolbar buttons            #2a2b28 on #36393d   1.23:1  (Life, Gallery, Scale, Money, 3D perspectives)
   70  "verified" source badge       #1f5e4f on #bdbeb9   4.05:1  (Method › Sources)
   18  placeholders (6 fields)       #757575 on #bdbeb9   2.46:1 / on #c7c8c3 2.74:1
    6  3D labels in ash              #8e8f8a on #bdbeb9   1.73:1  (million-billion, water)
    4  SVG labels in ash             #8e8f8a on #c7c8c3   1.94:1  (million-billion)
```

After (last run on this branch):

```
Contrast: 120 views, 7870 text runs checked (16 on disabled controls set aside), 0 under threshold (0 distinct).
```
