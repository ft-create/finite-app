## Current admission email flow

Google account creation is now a no-op for email. `access-email.js` sends Approval pending after an access request, then Approved welcome after the owner approves. It rechecks state, verifies the owner decision, and records deduplicated provider acceptance. Old account_welcome events are retired; the legacy worker remains for compatibility/group mail. See `../docs/EMAIL-COMMUNICATIONS.md`. The older welcome implementation notes below are historical, not the active admission trigger.

# Finite — Cloud Functions

Seven triggers (as of 2026-10-22): admission mail (`onAccessRequestedEmail`,
`onAccessApprovedEmail`), the mail worker (`onEmailEvent`), a retired no-op
(`sendWelcomeEmail`), and the IronCade bridge (`onFocusSessionWritten`,
`onIronCadePreferencesWritten`, `pullIronCadeMinutesDaily`). The welcome-email
history below is kept for the record.

## Why this directory did not exist until now

It didn't, and that was the bug. `firestore.rules` has reserved
`welcomeEmailStatus` and `welcomeEmailSentAt` as server-only fields since
early on, and `test/rules.test.js` asserted that a client could not forge
them — so the *guardrails* for a welcome email were in place and tested.
Nothing was ever written to send one. Accounts were created, the fields
stayed empty, and no email went out.

## Deploying it

Two commands, both yours to run — the first involves a credential, which
is why it is not automated.

**1. Store the Resend API key as a Firebase secret.** This is per-project;
the key IRONCADE uses lives in a different Firebase project and is not
visible to this one.

```
firebase functions:secrets:set RESEND_API_KEY --project your-firebase-project
```

It will prompt for the value and store it in Secret Manager. The key is
never written to this repo, never printed in logs, and is read at runtime
via `defineSecret`.

**2. Deploy, by name.** Functions are never deployed wholesale (owner
rule). Deploy only the function(s) you changed:

```
firebase deploy --only functions:onAccessRequestedEmail,functions:onAccessApprovedEmail --project your-firebase-project
```

or let the script run every gate first and deploy by name:

```
bash scripts/deploy.sh onAccessRequestedEmail onAccessApprovedEmail
```

The full list, one command per function, as of 2026-10-22:

```
firebase deploy --only functions:sendWelcomeEmail --project your-firebase-project
firebase deploy --only functions:onEmailEvent --project your-firebase-project
firebase deploy --only functions:onAccessRequestedEmail --project your-firebase-project
firebase deploy --only functions:onAccessApprovedEmail --project your-firebase-project
firebase deploy --only functions:onFocusSessionWritten --project your-firebase-project
firebase deploy --only functions:onIronCadePreferencesWritten --project your-firebase-project
firebase deploy --only functions:pullIronCadeMinutesDaily --project your-firebase-project
```

`scripts/deploy.sh` (`FUNCTIONS=(...)`) and `package.json`
`deploy:functions` hold the same list; `functions/test/deploy-by-name.test.js`
fails if either differs from the exports of `index.js`, and
`test/deploy-by-name.test.cjs` fails if any file deploys functions without
naming them.

Every function runs with `maxInstances: 5` (`setGlobalOptions` in
`index.js`, `runWith` on the one v1 trigger) so a write storm cannot run up
the bill; `functions/test/max-instances.test.js` checks each export. The
runtime is Node.js 22 (`firebase.json` `runtime`, `engines`); Node.js 20 is
decommissioned by Cloud Functions on 2026-10-31.

Tests: `npm --prefix functions ci && npm run -s test:functions`
(`scripts/release.sh` runs both before every release; the manual GitHub
workflow runs them too when started by hand).

### Two things that will stop you

- **Cloud Functions require the Blaze plan.** If `your-firebase-project` is on
  Spark, the deploy fails with a message saying so. Hosting and Firestore
  rules are unaffected either way.
- **The sending domain must be verified in Resend.** `finite@example.com`
  reuses the `example.com` domain that IRONCADE already sends from, so
  if that verification is still in place there is nothing new to do. If mail
  is rejected with a 4xx, this is the first thing to check.

## Why the GitHub workflow does not deploy this

`.github/workflows/deploy.yml` is a manual backup (owner, 2026-12-01: tests
and deploys run locally). Started by hand from the Actions tab it deploys
`hosting,firestore:rules` only. Functions deploy from `scripts/release.sh`,
which calls `scripts/deploy.sh`, **by name**, on the Mac or on Cloud Shell,
where the Firebase login and the Resend secret live.

## How it works

```
Auth account created
      │
      ▼
sendWelcomeEmail          queues emailEvents/{id}, nothing more
      │
      ▼
onEmailEvent              claims it in a transaction, sends, records
```

The split exists because an Auth `onCreate` trigger is retried on
transient failure by design — anything that sends inline can send twice.
The worker claims the event with a short lease inside a transaction, so a
retried trigger finds `sending` and stops, and the event id doubles as the
Resend `Idempotency-Key` so a send that succeeds but fails to record still
cannot produce a second message. `sentAt` is written only after Resend
confirms.

## What the email may never contain

Nothing personal beyond the address it is sent to. No date of birth, no
height or weight, no lifestyle answer, no reflection, and no lifespan
figure of any kind.

This is enforced structurally rather than by care: `templates/archive/welcome-email.html`
(archived — the Auth onCreate trigger is a no-op and queues no welcome, so the
template is kept for the record and is never sent)
has exactly three placeholders — `{{appUrl}}`, `{{privacyUrl}}`,
`{{replyTo}}` — and no way to interpolate anything else. Adding a personal
value means adding a placeholder, which is a visible act in a reviewed
file. The repository's `test/welcome-email.test.js` — run by `npm test`
at the root, on every push — asserts the placeholder list, that the
rendered body contains no bare digits at all, and that it never uses the
vocabulary a lifespan figure would arrive wrapped in.

The same rule covers the plain-text alternative, which is the obvious
blind spot — nobody reads it, so it is checked by the same assertions.

## What the event documents hold

`uid`, `type`, `status`, `attemptCount`, a coarse error code. No address,
no subject, no body. Reading the collection would tell you an account was
welcomed; it would not hand anyone a mailing list. Clients cannot read or
write it at all — see the `emailEvents` block in `firestore.rules`.

## Known limitations

- **Unverified addresses are skipped.** Anyone can type anyone's address
  into a signup form, and Firebase already sends its own verification
  message there; a second unrequested email would make Finite a way to
  mail strangers. Google sign-in reports `emailVerified` true by
  construction, so normal accounts are unaffected. The event is recorded
  as `skipped_unverified` rather than dropped silently.

  A password account that verifies *later* does not currently receive a
  welcome. Fixing that means a second trigger on verification, which has
  not been written.

- **Delivery state is provider-accept level.** A status of `sent` means
  Resend accepted the message. Bounce and delivery webhooks would need a
  public HTTP endpoint, which this project does not have.

- **Account deletion is not here, on purpose.** It looks like the obvious
  candidate for a trigger, and IRONCADE uses one — but that is because
  IRONCADE has groups and seasons whose history belongs to other people.
  Every Finite document belongs to exactly one person, so the owner erases
  it directly from the client. A backend would only add a component that
  can be down at the moment someone is trying to leave.

