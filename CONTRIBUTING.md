# Contributing to Finite

Finite is a local-first timeline. Contributions that keep a person's record on their device, and that stay calm, are the ones that fit.

## Before you start

- Run the app with `npm run serve` and use the screen you are changing.
- Read `README.md` for what the app actually does. `docs/ROADMAP.md` lists smaller openings.
- Do not commit secrets, Firebase project values, service-account files, or tokens. `.env` is gitignored. The committed `public/cloud/firebase-config.js` stays empty.
- Do not add real names, real life events, photographs of people, phone numbers, or health records. Tests and the sample timeline use fictional people on `example.com` or `example.net`. The sample person is Morgan Hale.

## Local checks

```sh
npm ci --no-audit --no-fund
npx playwright install chromium
npm test
```

When you touch Cloud Functions:

```sh
npm --prefix functions ci
npm run -s test:functions
```

When you touch `firestore.rules`:

```sh
npm run test:rules
```

When you change a file listed in `SHELL` inside `public/sw.js`, bump `const VERSION`. `node test/sw-version-moves.mjs <previous-commit>` checks that.

Edit `public/index.html`, then copy it over `public/Finite.dc.html`. The two files are kept identical, and a test fails when they diverge.

## Pull requests

- One concern per pull request, with a short explanation of what a person will notice.
- Functions deploy by name. Do not add a bare `firebase deploy`, and do not add a workflow trigger other than `workflow_dispatch`.
- Deletes of a person's records are tombstones. "Delete everything" is the path that removes documents.
- The voice is short and plain. No streaks, scores, or exclamation marks. The line is **Measuring Life.**

## Reports

Security reports go to the contact in `SECURITY.md`. Please do not open a public issue for an unfixed vulnerability.
