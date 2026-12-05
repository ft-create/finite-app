/* ══════════════════════════════════════════════════════════════════════
   FINITE — transactional email.

   There is exactly one email in this application: a welcome, sent once,
   when an account is first created. Finite has no newsletter, no digest,
   no re-engagement sequence and no marketing list, and this file is
   deliberately shaped so that adding one would be conspicuous rather
   than easy.

   ── What this email may never contain ───────────────────────────────

   Nothing personal beyond the address it is sent to. No date of birth,
   no height, no weight, no lifestyle answer, no reflection, and no
   lifespan figure — not the population median, not a range, not a
   number of years. The project's own rule is that height and weight must
   not be exposed through "public URLs, analytics, generic logs, welcome
   email, share cards", and the same reasoning covers every other answer:
   email is unencrypted at rest on servers nobody here controls, it sits
   in search indexes, and it gets forwarded.

   So the template takes no personal variables at all. Not "we pass them
   carefully" — there is nowhere to put them. A test asserts that the
   rendered body contains no digits that could be a measurement, because
   the way this rule gets broken is a future well-meaning "your
   personalised summary" patch, not malice.

   ── Why an event document rather than sending inline ────────────────

   An Auth onCreate trigger can fire more than once for the same user:
   retries on transient error are a feature of the platform. Sending
   directly from it means a person can be welcomed twice. So the trigger
   only queues emailEvents/{eventId}, and this worker claims that event
   with a short lease inside a transaction. A retried trigger finds
   'sending' and stops. The event id is also the Resend Idempotency-Key,
   so even a delivery that succeeds and then fails to record cannot
   produce a second message.

   sentAt is written only after Resend confirms. A status of 'sent' in
   this collection means the provider accepted it — no more, and the
   comment says no more, because delivery webhooks do not land here.

   ── What the event document holds ───────────────────────────────────

   uid, type, status, attempt count, a coarse error code. No body, no
   subject, no address. Reading this collection tells you that an account
   was welcomed; it does not hand over a mailing list.
   ══════════════════════════════════════════════════════════════════════ */
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {approvedEmailRecipient}=require('./access-policy');

const RESEND_API_KEY = defineSecret('RESEND_API_KEY');

const APP_URL = process.env.PUBLIC_APP_URL || 'https://finite.example.com/';
const PRIVACY_URL = process.env.PUBLIC_PRIVACY_URL || 'https://finite.example.com/privacy.html';
const FROM = process.env.MAIL_FROM || 'Finite <finite@example.com>';
const REPLY_TO = process.env.MAIL_REPLY_TO || 'owner@example.com';

function db() { return admin.firestore(); }
function FV() { return admin.firestore.FieldValue; }

/* The template carries no personal values, so this exists only for the
   app's own name and URLs. It is here anyway: the day someone adds a
   variable, escaping should already be the default rather than a thing
   they have to remember. */
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function render() {
  /* Archived: the Auth onCreate trigger queues nothing any more (see
     welcome-email.js), so no event reaches this renderer. The template is
     kept under templates/archive/ for the record, not for sending. */
  var h = fs.readFileSync(path.join(__dirname, 'templates', 'archive', 'welcome-email.html'), 'utf8');
  return h.split('{{appUrl}}').join(esc(APP_URL))
          .split('{{privacyUrl}}').join(esc(PRIVACY_URL))
          .split('{{replyTo}}').join(esc(REPLY_TO));
}

/* Deliberately impersonal. "Hello the owner" would require reading a name
   off the account, and a welcome email is not worth establishing the
   habit of putting account fields into outbound mail. */
const SUBJECT = 'Your Finite account is ready';
const TEXT = [
  'Your Finite account is ready.',
  '',
  'An account exists for one reason: to carry your own information between',
  'your own devices. Use your approved Google account and connect to',
  'verify approval before opening your private space.',
  '',
  'What this changes: the answers you have actually entered sync to your',
  'account. Fields you never touched are not uploaded, and are not sent as',
  'blanks either.',
  '',
  'What it does not change: nothing you enter is used to advertise to you,',
  'is sold, is shared with another person, or is used to train a model.',
  'Finite has no social features and no shared collections.',
  '',
  'You can delete your cloud data and close your account at any time from',
  'Settings, and that is separate from the copy on each device.',
  '',
  'Open Finite: ' + APP_URL,
  'What is stored and how to delete it: ' + PRIVACY_URL,
  '',
  'You are receiving this once, because an account was created with this',
  'address. Finite sends no other email — there is no newsletter to leave.',
  'Questions or a deletion request: ' + REPLY_TO
].join('\n');

async function queueEvent(uid, type, extra) {
  const id = 'e' + crypto.randomBytes(10).toString('hex');
  await db().doc('emailEvents/' + id).set(Object.assign({
    uid: uid,
    type: type,
    status: 'pending',
    attemptCount: 0,
    createdAt: FV().serverTimestamp()
  }, extra || {}));
  return id;
}
exports.queueEvent = queueEvent;

exports.onEmailEvent = onDocumentCreated({
  document: 'emailEvents/{eventId}',
  secrets: [RESEND_API_KEY],
  timeoutSeconds: 120
}, async (event) => {
  const snap = event.data;
  if (!snap) return;
  const ref = snap.ref;
  const ev = snap.data() || {};
  // Account creation is not admission; superseded queued welcomes must not send.
  if(ev.type==='account_welcome'){await ref.set({status:'retired_signup_welcome'},{merge:true});return;}
  if (ev.status !== 'pending') return;

  /* Claim it. A retried trigger, or a second instance racing this one,
     finds 'sending' and returns. */
  const claimed = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.data() || {};
    if (d.status !== 'pending') return false;
    tx.set(ref, { status: 'sending', leaseAt: FV().serverTimestamp() }, { merge: true });
    return true;
  });
  if (!claimed) return;

  const accountRef = db().doc('finiteUsers/' + ev.uid);

  try {
    let authUser;
    try {
      authUser = await admin.auth().getUser(ev.uid);
    } catch (e) {
      await ref.set({ status: 'failed_permanent', errorCode: 'no_auth_user' }, { merge: true });
      return;
    }

    const email = authUser.email;
    if (!email) {
      await ref.set({ status: 'failed_permanent', errorCode: 'no_email' }, { merge: true });
      return;
    }

    /* ── the anti-abuse guard ──────────────────────────────────────
       Anyone can type anyone's address into a signup form. Firebase
       already sends its own verification message to that address; adding
       a second, unrequested email would make Finite a way to send mail to
       strangers. Federated sign-in (Google) reports emailVerified true by
       construction, so real accounts are unaffected.

       Recorded rather than dropped, so the reason is visible. A password
       account that verifies later does not currently receive this — see
       KNOWN LIMITATIONS in functions/README.md. */
    if (!authUser.emailVerified) {
      await ref.set({ status: 'skipped_unverified' }, { merge: true });
      await accountRef.set({ welcomeEmailStatus: 'skipped_unverified' }, { merge: true }).catch(() => {});
      return;
    }

    const html = render();

    let last = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if(!await approvedEmailRecipient(authUser,db())){await ref.set({status:'skipped_unapproved'},{merge:true});return;}
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + RESEND_API_KEY.value(),
            'Content-Type': 'application/json',
            /* The event id, so a retry at any layer collapses into one
               message at the provider. */
            'Idempotency-Key': 'finite-' + event.params.eventId
          },
          body: JSON.stringify({
            from: FROM, to: [email], reply_to: REPLY_TO,
            subject: SUBJECT, html: html, text: TEXT
          })
        });

        if (res.ok) {
          const body = await res.json().catch(() => ({}));
          await ref.set({
            status: 'sent',
            sentAt: FV().serverTimestamp(),
            providerMessageId: body.id || null,
            attemptCount: attempt
          }, { merge: true });
          /* The account document's own record. These two fields have been
             reserved as server-only in firestore.rules since before
             anything wrote them. */
          await accountRef.set({
            welcomeEmailStatus: 'sent',
            welcomeEmailSentAt: FV().serverTimestamp()
          }, { merge: true }).catch(() => {});
          return;
        }

        /* 4xx other than rate limiting will not become success by being
           repeated. Stop, and say which class of failure it was. */
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          await ref.set({
            status: 'failed_permanent',
            errorCode: 'http_' + res.status,
            attemptCount: attempt
          }, { merge: true });
          await accountRef.set({ welcomeEmailStatus: 'failed' }, { merge: true }).catch(() => {});
          return;
        }
        last = 'http_' + res.status;
      } catch (e) {
        last = 'network';
      }
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }

    await ref.set({ status: 'failed', errorCode: last || 'unknown', attemptCount: 3 }, { merge: true });
    await accountRef.set({ welcomeEmailStatus: 'failed' }, { merge: true }).catch(() => {});
  } catch (e) {
    /* Coarse on purpose: an exception message can carry an address or a
       token, and this document is not the place for either. */
    console.error('Finite: welcome email failed', ev.uid, e && e.message);
    await ref.set({ status: 'failed', errorCode: 'exception' }, { merge: true }).catch(() => {});
  }
});

/* Exported for the test suite, which asserts the body carries nothing
   personal. */
exports._render = render;
exports._text = TEXT;
exports._subject = SUBJECT;

