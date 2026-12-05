# Deploy Finite

The app needs no deploy to run. `npm run serve` is enough. Deploy is only for a Firebase project you configured yourself.

- Placeholder project in `.firebaserc`: `your-firebase-project` (refused by the release scripts)
- Placeholder origin in the pages: `https://finite.example.com`

## Release path

Releases run on your machine, through `scripts/release.sh`. GitHub Actions do not run on push. The workflow under `.github/workflows` is `workflow_dispatch` only.

```sh
bash scripts/release.sh               # every gate, then Hosting, rules, and every function by name
bash scripts/release.sh onEmailEvent  # … then only that function
bash scripts/release.sh --dry-run     # every gate, nothing deployed
```

`scripts/release.sh`:

1. Reads `.firebaserc` and stops if the project is still `your-firebase-project`.
2. Requires a clean `main` branch and pulls `main`.
3. Checks that `public/sw.js` `VERSION` moved if a precached file changed since the `finite-release` tag.
4. Installs locked dependencies (root and `functions/`) and Chromium, then runs the functions suite, the approval tests, `npm test`, and the Firestore rules suite in the emulator (needs Java; `--no-rules` skips it). It also runs `npm run test:audit`: a critical or high advisory blocks the release; moderate and low advisories print a warning.
5. Calls `scripts/deploy.sh` with the gate marked done. The deploy refuses if `HEAD` moved after the gate. Hosting and Firestore rules go out, then each Cloud Function **by name**.
6. Tags the shipped commit `finite-release`.

Set repository variables before using the manual GitHub workflow to deploy: `FIREBASE_PROJECT_ID`, `WORKLOAD_IDENTITY_PROVIDER`, `FIREBASE_DEPLOY_SERVICE_ACCOUNT`. No service-account key belongs in this repository.

## Local verification

```sh
npm ci --no-audit --no-fund
npx playwright install chromium
npm test
```

`npm run serve` opens the app at http://localhost:4173/. There is no build step.
