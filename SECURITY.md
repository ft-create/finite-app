# Security policy — Finite

Finite is a local-first timeline. A configured copy can also sync a private account. It can hold a date of birth, height, weight, health and lifestyle answers, reflections, and time records. A report about that is taken seriously.

## Reporting a vulnerability

Email **owner@example.com** — the same contact published on the [privacy](public/privacy.html) and [terms](public/terms.html) pages and in [`/.well-known/security.txt`](public/.well-known/security.txt). Replace that address with your own before you publish a deployment. You can also open a private security advisory on this repository.

Please include what you found, the page or request involved, and the steps to reproduce it. English, please.

What to expect:

| Step | Within |
|---|---|
| Acknowledgement | 5 working days |
| First assessment (is it real, how bad) | 10 working days |
| Fix or a dated plan for a confirmed issue | 30 days; sooner for anything that exposes another person's records |

Good-faith research is welcome. Please do not:

- read, change, keep, or share another person's records — stop and report as soon as you see someone else's data;
- run load, spam, or denial-of-service tests;
- publish details before a fix is available or 90 days have passed, whichever comes first.

There is no paid bounty.

## Scope

In scope: this repository's pages, Firestore rules (`firestore.rules`), the Cloud Functions in `functions/`, and the sign-in and approval flow when sync is configured. Out of scope: Google's own sign-in, and Firebase or Google Cloud infrastructure.

## How a maintainer handles a report

1. Reply with the acknowledgement.
2. Reproduce against a synthetic account only — never with a real person's records.
3. Fix with a test (`npm run -s test:unit`, and `npm run test:rules` or `npm run -s test:functions` when those areas changed). Deploy with `scripts/release.sh`. Functions go out by name (`scripts/deploy.sh <name>`).
4. If personal data was exposed, follow the privacy law that applies to the operator of that deployment.
5. Tell the reporter when it is fixed.

## Keeping this file honest

`test/disclosure.test.cjs` fails if `security.txt` is missing, expired, points at a contact other than the one on the privacy page, or if Firebase Hosting would stop serving `/.well-known/`. Renew `Expires` in `public/.well-known/security.txt` before it lapses. The committed expiry is 2027-10-22.
