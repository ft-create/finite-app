# FINITE — Measuring Life

Finite is time budgeting. A week is 168 hours and some are already spoken for. **Finite budgets the hours you get to choose** (free hours) and shows where they went against what you intended. `../docs/brand/FREE-TIME-SPEC.md` is the build contract; `../docs/brand/BRAND-PLATFORM.md` sets the purpose and voice.

Free hours go to six buckets: Work (study lives here, by subject), Home, Quality time, Fitness, Meditation and Spirituality. Hours not logged to a bucket are **Just living**: plain ground, and they count. Log with a timer, or add hours afterwards. Each week a short check-in compares the week you chose with the week you lived, then sets the next one. Recaps cover the quarter, six months and year, set against weeks lived, never weeks left. There are no streaks, goals, scores, targets or nags. The line is *Measuring Life.* The weekly dialogue closes with *Keep going.*

The mark is **the Allotment**: a square of this week's free hours cut into three unequal parts. The ground is concrete `#BDBEB9`, type and mark are ink `#111111`, and colour appears only as one hint on something finished. Tokens and the full identity: `DESIGN-TOKENS.md`, `designbrief/` and `../docs/brand/identity/ALLOTMENT.md`.

**Models** (Life, By age, Scale, Money, Health, the thirty perspectives and Method) stay as further material for reflection. They are found while using the app; they are never pushed, unlocked or counted.

## Run locally

From the repository root:

```sh
npm ci
npm run serve
```

Open http://localhost:4173/. The app is static and requires no build. Serve it over localhost or HTTPS; opening the HTML file directly is not supported for JavaScript modules, installation or the offline shell.

## The week

Set committed time once (usual work hours, sleep, other fixed hours); the rest of the 168 is free. **This week** shows the living Allotment, the six buckets with intended against lived hours, and free hours left. **Log** has a timer for a stretch you want to protect and *Add hours* for anything lived without one. Logged time is derived from timestamps and pauses, never accumulated frame by frame, so a sleeping phone loses nothing.

Fitness and Meditation can be shared with IronCade, and IronCade's fitness and breathwork minutes shown in Finite, when the person switches that connection on in Settings → Connections. It is off by default.

## Models

Open Models → **Explore 30 perspectives** for time budgets, cosmic and Earth clocks, light travel, a scale solar system, compounding, attention, shared time, water, energy and other models. **Take a scale flight** starts a fourteen-chapter journey through size and space, with optional narration.

Inputs update diagrams immediately. Assumptions, calculations and primary sources are available beside each model.

## Data and interpretation

With the committed empty Firebase config, the app never leaves this device and asks for no account. Logged time, weeks, committed time, profile and reflections stay in local storage. If you configure Firebase (see the repository README), those records sync only to the signed-in person's own approved account. Perspective inputs are temporary and never saved or synced. Shared perspective links contain the view only.

The Life model uses a published 2023 United States period life table for population context. It does not predict an individual's lifespan. Perspective horizons, body rates, monetary returns and other inputs are explicit scenarios, not forecasts, diagnoses or financial recommendations. A week's record shows where the free hours went; it is never graded.

## Development

- `index.html` and `Finite.dc.html` are kept identical.
- `freetime/` holds `<finite-week>`: This week, the weekly check-in, Recaps, first run and committed time.
- `focus/` holds the data model (`store.mjs`, `week.mjs`) and `<finite-focus>`: the Log screen (timer and Add hours) and the Time views. The folder keeps its historical name.
- `allotment/` holds `<finite-allotment>`, the living mark.
- `perspectives/` contains the Models library, diagrams and journeys.
- `finite-state.js` owns existing local state and migrations.
- `cloud/` owns optional authentication and private synchronization.
- `model/` contains the life-table, scale, money and comparison models.
- `sw.js` precaches the application for offline reuse.
- `../docs/PERSPECTIVES.md` describes the Models and their calculation boundaries; `../DEPLOY.md` the release path.

Run `npm test` from the repository root. A configured Firebase project is released locally: `bash scripts/release.sh` runs every test, including the Firestore rules emulator, and only then deploys. The GitHub workflow is a manual backup (`workflow_dispatch`) and never runs by itself.
