# Finite

**Measuring Life.**

Finite is a local-first timeline of a human life, built as an installable web app. A week is 168 hours. Some of those hours are already spoken for — sleep, a job, other fixed time. Finite budgets the hours that are left and shows where they went, next to what you intended.

It is for anyone who wants a private record of their weeks without a streak, a score, or an account they did not ask for. The record lives in the browser. Optional sync exists for a person who wants the same record on another device, and only then.

## What it does

These are the parts that are in the code today.

- **This week.** Committed time is set once (usual work, sleep, other fixed hours). The rest of the 168 is free. Six buckets hold the free hours: Work (study lives here, by subject), Home, Quality time, Fitness, Meditation, and Spirituality. Hours not logged are **Just living**. They count, and they are not a leftover to be ashamed of.
- **Log.** A timer for a stretch you want to protect, or hours added afterwards. Time is derived from timestamps and pauses, so a sleeping phone loses nothing.
- **Weekly check-in and recaps.** The check-in compares the week you chose with the week you lived, then sets the next one. Recaps cover the quarter, six months, and year, set against weeks lived, never weeks left. The dialogue closes with “Keep going.”
- **The Allotment.** The mark is a square of this week's free hours cut into three unequal parts. Concrete `#BDBEB9`, ink `#111111`. Colour is one hint on something finished, not a score.
- **Models.** Life (a published 2023 United States period life table, for population context, not a prediction), By age, Scale, Money, Health, thirty perspectives, and a fourteen-chapter scale flight. Inputs update the diagrams immediately. Assumptions and sources sit beside the model. Perspective inputs are not saved.
- **Reflections.** A mood — Very low, Low, In between, Good, Very good — and an optional line. Counts, never a score.
- **On this device.** Nothing is written until you change something. The sample you see first is fictional (Morgan Hale, born 2 November 1991, two labelled sample lines). It is not your record, and it is not uploaded.
- **Optional sync.** Google sign-in, one owner who approves other accounts, and a private copy of profile, preferences, reflections, logged time, weeks, and committed time. Deletes are tombstones. **Delete everything** removes the account after any configured companion copy is tombstoned. With the committed empty config, this layer never starts.
- **Offline.** A service worker precaches the app. It installs and opens without a network.

There is no analytics script. There is no password account. There are no streaks, goals, or targets.

## Quick start

The app is static. There is no build.

```sh
npm ci --no-audit --no-fund
npm run serve
```

Open http://localhost:4173/. Use localhost or HTTPS. Opening the HTML file directly does not run the modules, the install, or the offline shell.

```sh
npm test
```

That is the unit suite, the browser suite, contrast, and page weight. The browser suite needs Chromium: `npx playwright install chromium`.

## Optional sync, on your own project

Sync stays off until you point Finite at a Firebase project you control.

1. Create a Firebase project and a web app. Enable Google sign-in and Firestore.
2. Copy `.env.example` to `.env` and fill in the web app values. Set `FINITE_OWNER_EMAIL` to the Google account that may approve others.
3. Run `node scripts/apply-env.mjs`. It writes `public/cloud/firebase-config.js` and prints no secret values. You can instead copy `public/cloud/firebase-config.example.js` by hand.
4. Put the same owner address in `firestore.rules` (`accessAdmin`) and in `functions/.env` (see `functions/.env.example`).
5. Set `.firebaserc` `projects.default` to your project id. The committed value `your-firebase-project` is a placeholder. `scripts/release.sh` and `scripts/deploy.sh` refuse to deploy it.
6. Replace `https://finite.example.com` in the pages, `public/.well-known/security.txt`, and the mail constants if you did not set `PUBLIC_APP_URL`. Replace `https://timer.example.com` in `firebase.json` if something else should be allowed to frame `/den-timer`.
7. From a machine with the Firebase CLI, `gcloud`, Java, and Node:

```sh
bash scripts/release.sh --dry-run   # every gate, nothing deployed
bash scripts/release.sh             # gates, then Hosting, rules, and every function by name
```

Functions deploy **by name** (`scripts/deploy.sh sendWelcomeEmail`), never as a whole codebase. Welcome and access mail needs `RESEND_API_KEY` in Secret Manager (`firebase functions:secrets:set RESEND_API_KEY`). Without that secret the rest still deploys and mail is skipped.

A companion can receive Fitness and Meditation minutes when `IRONCADE_BRIDGE_URL` is set. A separate caller can deliver finished work when `DEN_CALLER_SERVICE_ACCOUNT` and `DEN_WORK_AUDIENCE` are set. Both are empty by default and then do nothing.

GitHub Actions do not deploy on push. `.github/workflows/deploy.yml` runs only when someone starts it (`workflow_dispatch`), and only after the repository variables `FIREBASE_PROJECT_ID`, `WORKLOAD_IDENTITY_PROVIDER`, and `FIREBASE_DEPLOY_SERVICE_ACCOUNT` are set. See `DEPLOY.md`.

## Architecture

```
public/                 the app, served as static files
  index.html            the page (kept identical to Finite.dc.html)
  finite-state.js       local records, and the line between sample and authored
  freetime/             This week, check-in, recaps, committed time
  focus/                log, timer, subjects, time views
  allotment/            the living mark
  perspectives/         the thirty models and the scale flight
  model/                life table, scale, money, comparisons
  health/               sourced health sentences
  cloud/                optional Auth and Firestore sync
  sw.js                 offline shell (bump VERSION when a precached file changes)
functions/              optional Cloud Functions, deployed by name
firestore.rules         one tree per person; deny by default
scripts/release.sh      local test gate, then deploy
```

The device is the primary store (`localStorage`, namespaced by account). The cloud, when configured, mirrors authored records only. Sample values are dropped before anything is written to an account. Firestore rules admit a document to its owner and to nobody else. The owner address can approve access and cannot be locked out by a rule that person writes.

## Tests

```sh
npm run -s test:unit
npm test
npm --prefix functions ci && npm run -s test:functions
npm run test:rules          # Firestore emulator; needs Java and the Firebase CLI
```

`node test/sw-version-moves.mjs <base>` fails if a precached file changed and `public/sw.js` `VERSION` did not.

## License

[MIT](LICENSE). Copyright 2026 Fareed Tareen.
