# Roadmap

Finite already runs as a local-first timeline: a week of 168 hours, six buckets, a log, a check-in, recaps, models, and an optional Firebase sync that stays off until it is configured. The items below are small, specific, and grounded in the current code. They are good first issues.

## 1. One writer for the public origin

Share tags, the privacy and terms pages, `public/.well-known/security.txt`, and the mail templates each carry `https://finite.example.com`. `scripts/apply-env.mjs` already writes `public/cloud/firebase-config.js` from `.env`. Extend that script so `PUBLIC_APP_URL` updates those strings, and add a test that they agree.

Files: `scripts/apply-env.mjs`, `public/index.html`, `public/privacy.html`, `public/terms.html`, `public/.well-known/security.txt`, `functions/email-events.js`, `functions/access-email.js`.

## 2. The owner address must match in all three places

`accessAdmin()` in `firestore.rules` is the literal `owner@example.com`. The browser reads `FINITE_OWNER_EMAIL` in `public/cloud/firebase-config.js`. The functions read `process.env.FINITE_OWNER_EMAIL`. A check in `scripts/deploy.sh` should refuse to deploy when those three differ.

## 3. The embed origin is one line

`firebase.json` allows `/den-timer` to be framed only by `https://timer.example.com`. `test/hosting-headers.test.js` asserts that exact origin. A self-hoster should change it in one documented place, with the test reading the same place, instead of hunting through the Content-Security-Policy.

## 4. A sample week that cannot sync

The fictional sample in `public/finite-state.js` is a birth date and two reflections for Morgan Hale. This week itself starts empty. Add a labelled sample week the first-run screen can show, and a test that sample reflections and the sample week are still dropped by `FiniteState` before any cloud write. The sample must stay obviously fictional.

## 5. A transcript for the scale flight

`public/perspectives/journey.mjs` walks fourteen chapters from a person out to the universe and back. The pictures carry the chapter. Put the chapter text in the DOM for each step so a screen reader gets the same sequence, and cover it from `test/perspectives-ui.test.mjs`.

## 6. Keyboard use on This week

The life-weeks view already has an arrow-key test in `test/prerequisites.test.js`. This week — the Allotment, the six bucket rows, Log time, and the check-in — needs the same: a visible focus order, Enter to open Log, Escape to close a dialog. Extend `test/freetime-ui.test.mjs`.

## 7. Import a backup onto an empty device

Export and the monthly JSON backup already write a file. The reverse path — reading that file back into local storage, without sending it to the cloud — is missing. Tombstones must win over older rows of the same id. A unit test with a fixture file is enough; do not use anyone's real export.

## 8. One table of English strings

Dates go through `public/model/format.js`. Bucket names, “Just living”, and the check-in sentences are still written at each call site. Move the English strings into one table, with a test that every bucket id has a label, as the first step toward another language.
