# Working rules for Finite

Finite is a local-first timeline. The copy in git runs with no backend. Cloud sync is optional and stays off until someone fills in `.env` and `firestore.rules`.

- **Tests and deploys run locally.** Never on a paid hosted runner by default. The release is one command: `bash scripts/release.sh`. It runs every gate (service-worker VERSION, functions suite, unit + browser + contrast + page-weight suites, the Firestore rules emulator) and only then deploys through `scripts/deploy.sh`: Hosting, Firestore rules, then every Cloud Function **by name**. `bash scripts/release.sh --dry-run` runs the gate and deploys nothing. It refuses to deploy while `.firebaserc` still says `your-firebase-project`.
- **GitHub Actions are a manual backup only.** Every workflow under `.github/workflows` has `workflow_dispatch` as its only trigger. `test/workflows-manual-only.test.cjs` fails if `push`, `pull_request`, `schedule`, `workflow_run` or `workflow_call` is added back. A merge deploys nothing.
- **Git goes through pull requests.** Do not rewrite history on someone else's branch.
- **Before every push:** `npm run -s test:unit`, `node test/sw-version-moves.mjs origin/main`, `npm --prefix functions ci && npm run -s test:functions`. Run the browser suites (`node test/prerequisites.test.js`, `node test/contrast.test.cjs`) when a page changed, and `npm run test:rules` when `firestore.rules` changed. Keep `public/index.html` identical to `public/Finite.dc.html` (edit `index.html`, then copy). Bump `const VERSION` in `public/sw.js` whenever a precached file changes.
- **Functions deploy by explicit name, never wholesale** (`scripts/deploy.sh <name>`). Never a bare `firebase deploy`.
- No real people, health records, or personal data in code, tests, fixtures, or notifications. Synthetic names only, on `example.com` or `example.net`. Never commit passwords, tokens, or secrets. The sample timeline is the fictional Morgan Hale in `public/finite-state.js`.
- Never hard-delete a person's records in normal use — tombstone. "Delete everything" is the one path that removes documents, and only after any configured companion copy has been tombstoned.
- Brand: the Allotment mark, concrete `#BDBEB9` and ink `#111111`, Hanken Grotesk + IBM Plex Mono. The line is **Measuring Life.** Short, plain, calm. No streaks, scores, or exclamation marks.
