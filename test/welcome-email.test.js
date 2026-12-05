/* ══════════════════════════════════════════════════════════════════════
   FINITE — the welcome email may not leak anything.

   This is the only message Finite ever sends, and it goes to an address
   over a channel nobody here controls: unencrypted at rest on somebody
   else's servers, indexed, forwarded, and kept for years. So the bar is
   not "we are careful with the personal values" — it is that there is
   nowhere in the template to put one.

   The way this rule actually breaks is not malice. It is a future,
   well-meant "your personalised summary" patch: a name, then an age,
   then the population median because it looks impressive in an inbox.
   Each step is individually reasonable. So this suite asserts the shape
   rather than the intention — no template placeholders beyond three
   constants, no measurement-shaped digits in the rendered body, and none
   of the vocabulary that a lifespan figure would arrive wrapped in.

   Runs without Firebase: the template is read off disk and the module's
   own strings are imported directly.

       node test/welcome-email.test.js
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

const fs = require('fs');
const path = require('path');

const FN = path.join(__dirname, '..', 'functions');
/* Archived under templates/archive/: the trigger below is a no-op, so the
   template is never sent, but it is still held to the same rule. */
const TEMPLATE = fs.readFileSync(path.join(FN, 'templates', 'archive', 'welcome-email.html'), 'utf8');
const SOURCE = fs.readFileSync(path.join(FN, 'email-events.js'), 'utf8');
const TRIGGER = fs.readFileSync(path.join(FN, 'welcome-email.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(FN, 'index.js'), 'utf8');

/* Several assertions below are about what the CODE does, and this file's
   own prose describes exactly the things it forbids — the header says
   "no newsletter, no digest" and "sentAt is written only after Resend
   confirms". Matching against raw source therefore finds the comment and
   reports a violation that does not exist. Strip comments first, and
   assert against what actually runs. */
function code(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1 ');
}
const SOURCE_CODE = code(SOURCE);
const TRIGGER_CODE = code(TRIGGER);
const INDEX_CODE = code(INDEX);

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('   ok   ' + name); }
  else { fail++; console.log('   FAIL ' + name + (detail ? '  — ' + detail : '')); }
}
function section(n) { console.log('\n' + n); }

/* The rendered body, produced the same way the function produces it. */
function render() {
  return TEMPLATE
    .split('{{appUrl}}').join('https://finite.example.com/')
    .split('{{privacyUrl}}').join('https://finite.example.com/privacy.html')
    .split('{{replyTo}}').join('owner@example.com');
}

/* ── 1. nothing personal can even be interpolated ───────────────────── */
section('1. The template has nowhere to put a personal value');
{
  const placeholders = [...new Set((TEMPLATE.match(/\{\{\s*[\w.]+\s*\}\}/g) || [])
    .map(p => p.replace(/[{}\s]/g, '')))];
  check('every placeholder is accounted for',
    placeholders.every(p => ['appUrl', 'privacyUrl', 'replyTo'].indexOf(p) !== -1),
    placeholders.join(', '));
  check('and there are only three of them', placeholders.length <= 3, placeholders.join(', '));

  /* The named fields, spelled out, so that adding one has to break a
     test that says why. */
  ['dob', 'birth', 'height', 'weight', 'smoking', 'tobacco', 'alcohol', 'sleep',
   'diabetes', 'metabolic', 'reflection', 'lifespan', 'median', 'percentile',
   'displayName', 'firstName', 'uid'].forEach(field => {
    check('no {{' + field + '}} placeholder exists',
      !new RegExp('\\{\\{\\s*' + field, 'i').test(TEMPLATE));
  });
}

/* ── 2. the rendered body ───────────────────────────────────────────── */
section('2. The rendered body carries no measurement and no figure');
{
  const html = render();
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');

  /* Any number that could be a measurement, an age or a span of years.
     Digits that are unambiguously part of a URL, an icon size or a colour
     are stripped first, because those are the only digits allowed. */
  const scrubbed = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/#[0-9A-Fa-f]{3,8}/g, ' ');
  const digits = scrubbed.match(/\d+/g) || [];
  check('no bare numbers survive in the readable body', digits.length === 0, digits.join(', '));

  /* And none of the vocabulary a figure would arrive wrapped in. */
  ['years to live', 'life expectancy', 'you will live', 'your lifespan',
   'expected to', 'median age', 'age at death', 'your estimate',
   'your score', 'your risk', 'bmi', 'kg', 'lb', 'cm'].forEach(phrase => {
    check('the body never says "' + phrase + '"',
      !new RegExp('\\b' + phrase.replace(/ /g, '\\s+') + '\\b', 'i').test(text));
  });

  check('it does state why it was received', /created with this address/i.test(text));
  check('it links to the privacy policy', /privacy\.html/.test(html));
  check('it offers a route to deletion', /deletion request/i.test(text));
  check('it says there is no other email', /no other email/i.test(text));
}

/* ── 3. the plain-text alternative ──────────────────────────────────── */
section('3. The text part is held to the same rule');
{
  /* Imported from the module rather than restated, so the two cannot
     drift — a text part that leaks while the HTML does not is the
     obvious blind spot, since nobody looks at it. */
  const mod = fs.readFileSync(path.join(FN, 'email-events.js'), 'utf8');
  const block = (mod.match(/const TEXT = \[([\s\S]*?)\]\.join\('\\n'\);/) || [])[1] || '';
  check('a text alternative exists', block.length > 100, String(block.length));
  const scrubbed = block.replace(/https?:\/\/\S+/g, ' ').replace(/APP_URL|PRIVACY_URL|REPLY_TO/g, ' ');
  const digits = scrubbed.match(/\d+/g) || [];
  check('the text part carries no bare numbers either', digits.length === 0, digits.join(', '));
  /* The sentence is split across two array elements, so match it after
     the line breaks are removed rather than before. */
  const flat = block.replace(/['\n,]+/g, ' ').replace(/\s+/g, ' ');
  check('and it too says why it arrived', /created with this address/i.test(flat), flat.slice(-160));
}

/* ── 4. sending exactly once ────────────────────────────────────────── */
section('4. Nobody can be welcomed twice');
{
  check('the Auth trigger neither queues nor sends a welcome',
    !/queueEvent|api\.resend\.com/.test(TRIGGER_CODE));
  check('account creation is a no-op for email',
    /async\(\)=>null/.test(TRIGGER_CODE));
  check('the worker claims the event in a transaction',
    /runTransaction/.test(SOURCE));
  check('a second delivery finds it already claimed',
    /status !== 'pending'/.test(SOURCE) && /'sending'/.test(SOURCE));
  check('the provider is given an idempotency key',
    /Idempotency-Key/.test(SOURCE));
  check('and that key is the event id, not a random value',
    /Idempotency-Key['"]\s*:\s*'finite-' \+ event\.params\.eventId/.test(SOURCE));
  check('sentAt is written only after the provider confirms',
    SOURCE_CODE.indexOf('sentAt') > SOURCE_CODE.indexOf('if (res.ok)') &&
    SOURCE_CODE.indexOf('if (res.ok)') !== -1,
    'res.ok@' + SOURCE_CODE.indexOf('if (res.ok)') + ' sentAt@' + SOURCE_CODE.indexOf('sentAt'));
}

/* ── 5. it cannot be used to mail strangers ─────────────────────────── */
section('5. An unverified address is not a mailing list');
{
  check('an unverified address is skipped', /emailVerified/.test(SOURCE));
  check('and the reason is recorded rather than dropped silently',
    /skipped_unverified/.test(SOURCE));
}

/* ── 6. the event document is not a mailing list either ─────────────── */
section('6. The event record holds no addressable data');
{
  const queue = (SOURCE.match(/async function queueEvent[\s\S]*?\n}/) || [''])[0];
  ['email', 'address', 'subject', 'html', 'body', 'name'].forEach(k => {
    check('the queued event stores no ' + k,
      !new RegExp('\\b' + k + '\\s*:', 'i').test(queue), queue.slice(0, 120));
  });
  check('error codes are coarse, not exception text',
    /errorCode: 'exception'/.test(SOURCE));
}

/* ── 7. scope ───────────────────────────────────────────────────────── */
section('7. There is one function, and it does one thing');
{
  const exported = (INDEX.match(/^exports\.\w+/gm) || []).map(x => x.replace('exports.', ''));
  check('only legacy compatibility and admission paths are deployed directly',
    exported.length === 4 && exported.indexOf('sendWelcomeEmail') !== -1
      && exported.indexOf('onEmailEvent') !== -1, exported.join(', '));
  /* The IronCade bridge (opt-in share of Fitness and Meditation sessions)
     is attached as a group so this list stays a list of email paths. */
  check('the IronCade bridge is exported as its own group',
    /require\('\.\/ironcade-bridge'\)\.functions/.test(INDEX));
  check('account deletion is not a function — it is client-side',
    !/deletionRequests/.test(SOURCE_CODE + INDEX_CODE + TRIGGER_CODE));
  /* Mechanisms, not vocabulary. An earlier version of this check matched
     the word "newsletter" and failed on the email's own sentence saying
     there isn't one — flagging the promise as the violation. What makes a
     marketing system is a scheduler and a recipient query, so those are
     what get asserted. */
  const all = SOURCE_CODE + INDEX_CODE + TRIGGER_CODE;
  check('nothing is scheduled to run on a timer',
    !/onSchedule|pubsub\.schedule|\bcron\b/i.test(all));
  check('nothing enumerates users to mail them',
    !/collection\(['"]finiteUsers['"]\)|listUsers\(/.test(all));
  check('the only recipient is the account that was just created',
    /admin\.auth\(\)\.getUser\(ev\.uid\)/.test(SOURCE_CODE));
}

console.log('\n' + '═'.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('═'.repeat(52));
process.exit(fail ? 1 : 0);

