/* §65 — automated Firestore security-rule tests.
 * Run against the emulator:  npm run test:rules
 *
 * Manual console testing is not acceptable for rules that guard a date of
 * birth and a diabetes status, so every claim the rules make is asserted
 * here — including the ones a client would have to be malicious to try. */
const { initializeTestEnvironment, assertFails, assertSucceeds } =
  require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, deleteDoc, collection, getDocs } = require('firebase/firestore');
const fs = require('fs');

/* A sound Focus session, exactly the field set public/focus/store.mjs
   produces and firestore.rules admits. Tests override one field at a
   time so each refusal is attributable to one invariant. */
function focus(over) {
  return Object.assign({
    id: 's1', category: 'work', startedAt: 1_760_000_000_000, endedAt: 1_760_000_000_000 + 25 * 60_000,
    pauses: [], seconds: 1500, plannedMin: 25, note: 'quiet morning', tz: 'America/Toronto',
    source: 'finite', ironcade: { state: 'off' }, updatedAt: 1_760_000_000_000 + 25 * 60_000, deletedAt: null
  }, over || {});
}

/* A sound week, exactly the field set public/focus/week.mjs makeWeek()
   produces and firestore.rules admits. */
function week(over) {
  return Object.assign({
    weekId: '2026-W42', tz: 'America/Toronto',
    intention: { mode: 'balanced', lean: null, hours: {} },
    estimate: {}, commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5 },
    closedAt: null, updatedAt: 1_760_000_000_000, deletedAt: null
  }, over || {});
}
const commitments = over => Object.assign({ workHours: 40, sleepHours: 7.5, otherHours: 5, updatedAt: 1_760_000_000_000 }, over || {});

let pass = 0, fail = 0;
async function it(name, fn) {
  try { await fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; console.log('  FAIL  ' + name + '\n        ' + (e.message || e)); }
}

(async () => {
  const testEnv = await initializeTestEnvironment({
    projectId: 'finite-rules-test',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 }
  });

  const alice = testEnv.authenticatedContext('alice', { email: 'alice@example.com', email_verified:true, firebase:{sign_in_provider:'google.com'} }).firestore();
  const bob = testEnv.authenticatedContext('bob', { email: 'bob@example.com', email_verified:true, firebase:{sign_in_provider:'google.com'} }).firestore();
  const anon = testEnv.unauthenticatedContext().firestore();
  // the owner's own account is admitted without an appAccess record, however Google cases the address.
  const owner = testEnv.authenticatedContext('owner', { email: 'OWNER@example.com', email_verified:true, firebase:{sign_in_provider:'google.com'} }).firestore();

  // Seed server-owned state the way the bootstrap function would.
  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    for(const uid of ['alice','bob'])await setDoc(doc(db,'appAccess',uid),{email:uid+'@example.com',status:'approved'});
    await setDoc(doc(db, 'finiteUsers/alice'), {
      email: 'alice@example.com', accountStatus: 'active',
      createdAt: '2026-08-16T00:00:00Z', dataSchemaVersion: 2,
      /* Seeded as 'pending' on purpose. It used to be 'sent', and the test
         below then wrote 'sent' over it — an identical value, which
         changes no keys, so diff().affectedKeys() was empty and the rule
         correctly allowed a no-op. The suite read that as a security hole
         when the rules were fine and the test was wrong. */
      welcomeEmailStatus: 'pending'
    });
    await setDoc(doc(db, 'finiteUsers/alice/finite/profile'), { dob: '1991-11-02', weight: 79 });
    await setDoc(doc(db, 'finiteUsers/alice/reflections/r1'), { text: 'private', updatedAt: 1 });
    await setDoc(doc(db, 'finiteUsers/alice/reflections/r2'), { text: 'also private', updatedAt: 2 });
    await setDoc(doc(db, 'finiteUsers/alice/finite/preferences'), { density: 'medium' });
    await setDoc(doc(db, 'finiteUsers/alice/modelRuns/m1'), { mode: 'sample' });
    await setDoc(doc(db, 'finiteUsers/alice/focus/s1'), focus({ id: 's1' }));
    await setDoc(doc(db, 'finiteUsers/alice/external/ironcade'), { linked: true, minutes: 30 });
    await setDoc(doc(db, 'finiteUsers/alice/weeks/2026-W41'), week({ weekId: '2026-W41' }));
    await setDoc(doc(db, 'finiteUsers/alice/finite/commitments'), commitments());
  });

  console.log('\nOwner access');
  await it('owner reads their account doc', () => assertSucceeds(getDoc(doc(alice, 'finiteUsers/alice'))));
  await it('the owner is admitted with no appAccess record, address in any case', () => assertSucceeds(getDoc(doc(owner, 'finiteUsers/owner/finite/profile'))));
  await it('owner reads their profile', () => assertSucceeds(getDoc(doc(alice, 'finiteUsers/alice/finite/profile'))));
  await it('owner writes their profile', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { dob: '1991-11-02', weight: 80 })));
  await it('owner writes a reflection', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/r2'), { text: 'mine', updatedAt: 2 })));
  await it('owner deletes their own reflection', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/reflections/r2'))));

  console.log('\nCross-user isolation — the whole point');
  await it('bob CANNOT read alice account doc', () => assertFails(getDoc(doc(bob, 'finiteUsers/alice'))));
  await it('bob CANNOT read alice profile (dob, weight, smoking)', () => assertFails(
    getDoc(doc(bob, 'finiteUsers/alice/finite/profile'))));
  await it('bob CANNOT read alice reflections', () => assertFails(
    getDocs(collection(bob, 'finiteUsers/alice/reflections'))));
  await it('bob CANNOT write alice profile', () => assertFails(
    setDoc(doc(bob, 'finiteUsers/alice/finite/profile'), { dob: '2000-01-01' })));
  await it('bob CANNOT write into alice reflections', () => assertFails(
    setDoc(doc(bob, 'finiteUsers/alice/reflections/x'), { text: 'hi', updatedAt: 3 })));
  await it('bob CANNOT read alice model runs', () => assertFails(
    getDoc(doc(bob, 'finiteUsers/alice/modelRuns/m1'))));

  console.log('\nUnauthenticated access');
  await it('anon CANNOT read any account doc', () => assertFails(getDoc(doc(anon, 'finiteUsers/alice'))));
  await it('anon CANNOT read any profile', () => assertFails(
    getDoc(doc(anon, 'finiteUsers/alice/finite/profile'))));
  await it('anon CANNOT write anywhere', () => assertFails(
    setDoc(doc(anon, 'finiteUsers/alice/finite/profile'), { dob: '2000-01-01' })));

  console.log('\nServer-only fields (§26, §84)');
  await it('client CANNOT change its own accountStatus', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice'), { accountStatus: 'premium' }, { merge: true })));
  await it('client CANNOT forge createdAt', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice'), { createdAt: '1999-01-01' }, { merge: true })));
  await it('client CANNOT mark its own welcome email sent', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice'), { welcomeEmailStatus: 'sent' }, { merge: true })));
  /* Stated outright so nobody "fixes" the rules in response to it: these
     rules are diff-based, so rewriting a server-only field with the value
     it already holds is permitted. It is also harmless — the document is
     identical afterwards and no privilege is gained. The distinction
     matters because it is exactly what made the assertion above look like
     a failure the first time this suite ever ran. */
  await it('rewriting a server-only field with its current value is a permitted no-op', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice'), { welcomeEmailStatus: 'pending' }, { merge: true })));
  await it('client CANNOT grant itself a role', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice'), { role: 'admin' }, { merge: true })));
  await it('client CAN update a normal field', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice'), { displayName: 'Alice' }, { merge: true })));

  console.log('\nIdentity integrity');
  await it('client CANNOT claim another email address', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice'), { email: 'bob@example.com', email_verified:true, firebase:{sign_in_provider:'google.com'} }, { merge: true })));
  await it('client CAN write its own token email', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice'), { email: 'alice@example.com', email_verified:true, firebase:{sign_in_provider:'google.com'} }, { merge: true })));

  console.log('\nModel provenance (§45, §46)');
  await it('client CANNOT write a model run', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/modelRuns/forged'), { mode: 'validated', central: 95 })));

  console.log('\nFocus sessions — owner-only, and only a sound record');
  /* The rules mirror validate() in public/focus/store.mjs. Each refusal
     below is one invariant; if a rule is loosened, exactly one line here
     turns red and names it. */
  await it('owner reads their own focus session', () => assertSucceeds(
    getDoc(doc(alice, 'finiteUsers/alice/focus/s1'))));
  await it('owner lists their own focus sessions', () => assertSucceeds(
    getDocs(collection(alice, 'finiteUsers/alice/focus'))));
  await it('owner creates a valid focus session', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s2'), focus({ id: 's2' }))));
  await it('owner updates (merge) a focus session with a tombstone', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s2'), { deletedAt: 1_760_000_000_000 + 30 * 60_000, updatedAt: 1_760_000_000_000 + 30 * 60_000 }, { merge: true })));
  await it('owner creates an ironcade-sourced session with a share state', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s3'), focus({ id: 's3', category: 'fitness', source: 'ironcade', ironcade: { state: 'sent', at: 1_760_000_000_000 } }))));
  await it('owner creates an open-ended (plannedMin 0) session with pauses', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s4'), focus({ id: 's4', plannedMin: 0, pauses: [{ at: 1_760_000_000_000 + 60_000, until: 1_760_000_000_000 + 120_000 }], seconds: 1440 }))));

  await it('a legacy Study session with a subject is still valid', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s5'), focus({ id: 's5', category: 'study', subject: 'Anatomy', subjectId: 'subj-1' }))));
  await it('owner creates a Work session with a subject (study is part of Work)', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s5w'), focus({ id: 's5w', category: 'work', subject: 'Anatomy', subjectId: 'subj-1' }))));
  await it('a subject on a session outside Work is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s6'), focus({ id: 's6', category: 'fitness', subject: 'Anatomy' }))));
  await it('a subjectId on a session outside Work is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s6b'), focus({ id: 's6b', category: 'spirituality', subjectId: 'subj-1' }))));
  await it('a subject over 60 characters is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s7'), focus({ id: 's7', category: 'work', subject: 'x'.repeat(61) }))));
  await it('owner creates a Spirituality session', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/focus/s8'), focus({ id: 's8', category: 'spirituality' }))));
  await it('legacy Friendship and Family sessions are still valid', async () => {
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/focus/s9'), focus({ id: 's9', category: 'friendship' })));
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/focus/s10'), focus({ id: 's10', category: 'family' })));
  });
  await it('every one of the six buckets is a valid category', async () => {
    for (const category of ['work', 'home', 'quality', 'fitness', 'meditation', 'spirituality'])
      await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/focus/c-' + category), focus({ id: 'c-' + category, category })));
  });

  await it('bob CANNOT read alice focus session', () => assertFails(
    getDoc(doc(bob, 'finiteUsers/alice/focus/s1'))));
  await it('bob CANNOT list alice focus sessions', () => assertFails(
    getDocs(collection(bob, 'finiteUsers/alice/focus'))));
  await it('bob CANNOT write into alice focus', () => assertFails(
    setDoc(doc(bob, 'finiteUsers/alice/focus/x1'), focus({ id: 'x1' }))));
  await it('bob CANNOT delete alice focus session', () => assertFails(
    deleteDoc(doc(bob, 'finiteUsers/alice/focus/s1'))));
  await it('anon CANNOT read a focus session', () => assertFails(
    getDoc(doc(anon, 'finiteUsers/alice/focus/s1'))));
  await it('anon CANNOT write a focus session', () => assertFails(
    setDoc(doc(anon, 'finiteUsers/alice/focus/x2'), focus({ id: 'x2' }))));

  await it('an unknown category is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b1'), focus({ id: 'b1', category: 'streaks' }))));
  await it('endedAt <= startedAt is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b2'), focus({ id: 'b2', endedAt: 1_760_000_000_000 }))));
  await it('seconds above 43200 is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b3'), focus({ id: 'b3', endedAt: 1_760_000_000_000 + 13 * 3_600_000, seconds: 43201 }))));
  await it('a non-integer seconds is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b3b'), focus({ id: 'b3b', seconds: 1500.5 }))));
  await it('a note over 140 characters is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b4'), focus({ id: 'b4', note: 'x'.repeat(141) }))));
  await it('an extra key is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b5'), focus({ id: 'b5', streak: 7 }))));
  await it('a missing key is refused', () => {
    const s = focus({ id: 'b5b' }); delete s.tz;
    return assertFails(setDoc(doc(alice, 'finiteUsers/alice/focus/b5b'), s));
  });
  await it('a document id that differs from data.id is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b6'), focus({ id: 'other' }))));
  await it('a plannedMin outside 0/25/50/90 is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b7'), focus({ id: 'b7', plannedMin: 45 }))));
  await it('an unknown source is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b8'), focus({ id: 'b8', source: 'strava' }))));
  await it('an unknown ironcade share state is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b9'), focus({ id: 'b9', ironcade: { state: 'shared' } }))));
  await it('a non-null non-number deletedAt is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b10'), focus({ id: 'b10', deletedAt: 'yes' }))));
  await it('more than 200 pauses is refused', () => {
    const pauses = [];
    for (let i = 0; i < 201; i++) pauses.push({ at: 1_760_000_000_000 + i, until: 1_760_000_000_000 + i });
    return assertFails(setDoc(doc(alice, 'finiteUsers/alice/focus/b11'), focus({ id: 'b11', pauses })));
  });
  await it('a tz over 64 characters is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/focus/b12'), focus({ id: 'b12', tz: 'x'.repeat(65) }))));

  console.log('\nWeeks — owner-only, and only a sound record');
  /* The rules mirror validateWeek() in public/focus/week.mjs. */
  const wk = (id, over) => setDoc(doc(alice, 'finiteUsers/alice/weeks/' + id), week(Object.assign({ weekId: id }, over || {})));
  await it('owner reads their own week', () => assertSucceeds(getDoc(doc(alice, 'finiteUsers/alice/weeks/2026-W41'))));
  await it('owner lists their own weeks', () => assertSucceeds(getDocs(collection(alice, 'finiteUsers/alice/weeks'))));
  await it('owner creates a valid balanced week', () => assertSucceeds(wk('2026-W42')));
  await it('owner creates a lean week with hours, an estimate and a closedAt', () => assertSucceeds(wk('2026-W40', {
    intention: { mode: 'lean', lean: 'quality', hours: { quality: 20, fitness: 3.5 } },
    estimate: { work: 46, home: 0, quality: 168, fitness: 2, meditation: 1, spirituality: 0.5 },
    commitments: { workHours: 0, sleepHours: 14, otherHours: 100 }, closedAt: 1_760_000_000_000 })));
  await it('week 53 is a valid id', () => assertSucceeds(wk('2026-W53')));
  await it('owner tombstones a week (merge)', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/weeks/2026-W42'), { deletedAt: 1_760_000_000_001, updatedAt: 1_760_000_000_001 }, { merge: true })));
  await it('owner closes a week (merge)', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/weeks/2026-W41'), { closedAt: 1_760_000_000_002, updatedAt: 1_760_000_000_002 }, { merge: true })));
  await it('bob CANNOT read alice weeks', () => assertFails(getDoc(doc(bob, 'finiteUsers/alice/weeks/2026-W41'))));
  await it('bob CANNOT list alice weeks', () => assertFails(getDocs(collection(bob, 'finiteUsers/alice/weeks'))));
  await it('bob CANNOT write a week into alice', () => assertFails(
    setDoc(doc(bob, 'finiteUsers/alice/weeks/2026-W43'), week({ weekId: '2026-W43' }))));
  await it('bob CANNOT delete alice week', () => assertFails(deleteDoc(doc(bob, 'finiteUsers/alice/weeks/2026-W41'))));
  await it('anon CANNOT read or write a week', async () => {
    await assertFails(getDoc(doc(anon, 'finiteUsers/alice/weeks/2026-W41')));
    await assertFails(setDoc(doc(anon, 'finiteUsers/alice/weeks/2026-W44'), week({ weekId: '2026-W44' })));
  });
  await it('a week with an extra key is refused', () => assertFails(wk('2026-W30', { streak: 3 })));
  await it('a week missing a key is refused', () => {
    const w = week({ weekId: '2026-W31' }); delete w.closedAt;
    return assertFails(setDoc(doc(alice, 'finiteUsers/alice/weeks/2026-W31'), w));
  });
  await it('a weekId that differs from the document id is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/weeks/2026-W32'), week({ weekId: '2026-W33' }))));
  await it('a weekId outside the YYYY-Www pattern is refused', async () => {
    for (const id of ['2026-W00', '2026-W54', '2026-42', '2026-w42'])
      await assertFails(setDoc(doc(alice, 'finiteUsers/alice/weeks/' + id), week({ weekId: id })));
  });
  await it('an unknown intention mode is refused', () => assertFails(wk('2026-W34', { intention: { mode: 'more', lean: null, hours: {} } })));
  await it('a lean without a bucket is refused', () => assertFails(wk('2026-W34', { intention: { mode: 'lean', lean: null, hours: {} } })));
  await it('a lean on an unknown or legacy bucket is refused', () => assertFails(wk('2026-W34', { intention: { mode: 'lean', lean: 'study', hours: {} } })));
  await it('a balanced week naming a lean is refused', () => assertFails(wk('2026-W34', { intention: { mode: 'balanced', lean: 'work', hours: {} } })));
  await it('an extra key inside the intention is refused', () => assertFails(wk('2026-W34', { intention: { mode: 'balanced', lean: null, hours: {}, goal: 1 } })));
  await it('an estimate naming a key outside the six is refused', () => assertFails(wk('2026-W35', { estimate: { study: 2 } })));
  await it('intention hours naming a key outside the six are refused', () => assertFails(wk('2026-W35', { intention: { mode: 'balanced', lean: null, hours: { chores: 2 } } })));
  await it('estimate hours above 168 are refused', () => assertFails(wk('2026-W35', { estimate: { work: 168.5 } })));
  await it('negative estimate hours are refused', () => assertFails(wk('2026-W35', { estimate: { home: -1 } })));
  await it('non-number hours are refused', () => assertFails(wk('2026-W35', { intention: { mode: 'balanced', lean: null, hours: { home: '3' } } })));
  await it('intention hours above 168 are refused', () => assertFails(wk('2026-W35', { intention: { mode: 'balanced', lean: null, hours: { fitness: 200 } } })));
  await it('a commitments snapshot out of bounds is refused', async () => {
    await assertFails(wk('2026-W36', { commitments: { workHours: 101, sleepHours: 7.5, otherHours: 5 } }));
    await assertFails(wk('2026-W36', { commitments: { workHours: 40, sleepHours: 14.5, otherHours: 5 } }));
    await assertFails(wk('2026-W36', { commitments: { workHours: 40, sleepHours: 7.5, otherHours: -1 } }));
    await assertFails(wk('2026-W36', { commitments: { workHours: 40, sleepHours: 7.5 } }));
    await assertFails(wk('2026-W36', { commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5, extra: 1 } }));
  });
  await it('a non-null non-number closedAt or deletedAt is refused', async () => {
    await assertFails(wk('2026-W37', { closedAt: 'yes' }));
    await assertFails(wk('2026-W37', { deletedAt: true }));
  });
  await it('a missing or non-number updatedAt is refused', () => assertFails(wk('2026-W37', { updatedAt: '2026-10-18' })));
  await it('a tz over 64 characters is refused', () => assertFails(wk('2026-W37', { tz: 'x'.repeat(65) })));

  console.log('\nCommitted time — finite/commitments');
  await it('owner reads their commitments', () => assertSucceeds(getDoc(doc(alice, 'finiteUsers/alice/finite/commitments'))));
  await it('owner writes valid commitments, edges included', async () => {
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ workHours: 37.5 })));
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ workHours: 100, sleepHours: 0, otherHours: 100 })));
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ workHours: 0, sleepHours: 14, otherHours: 0 })));
  });
  await it('commitments out of range are refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ workHours: 100.5 })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ sleepHours: 15 })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ otherHours: -0.5 })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ workHours: '40' })));
  });
  await it('commitments with an extra or missing key are refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), commitments({ goalHours: 10 })));
    const c = commitments(); delete c.updatedAt;
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), c));
  });
  await it('an invalid field cannot be merged onto commitments', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/commitments'), { sleepHours: 30 }, { merge: true })));
  await it('bob CANNOT read or write alice commitments', async () => {
    await assertFails(getDoc(doc(bob, 'finiteUsers/alice/finite/commitments')));
    await assertFails(setDoc(doc(bob, 'finiteUsers/alice/finite/commitments'), commitments()));
  });
  /* This used to merge { density, workHours: 999 } and expect success. The
     preferences document now has its own allow-list, so the point stands
     as two assertions: commitments' required keys are not demanded of
     preferences, and a commitments key is not a preference either. */
  await it('the commitments check does not reach preferences', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { density: 'low' }, { merge: true })));
  await it('a commitments key is not a preference', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { workHours: 999 }, { merge: true })));
  /* Only profile, preferences and commitments may be written under
     finite/: Delete everything erases those three by name, so any other
     id would outlive the erase. A stray one can still be read and removed. */
  await it('the owner CANNOT write a document under finite/ with any other id', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/notes'), { text: 'anything' }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/Profile'), { dob: '1991-11-02' }));
  });
  await it('the owner CAN still read and delete a stray finite/ document', async () => {
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'finiteUsers/alice/finite/legacy'), { fixture: true });
    });
    await assertSucceeds(getDoc(doc(alice, 'finiteUsers/alice/finite/legacy')));
    await assertSucceeds(deleteDoc(doc(alice, 'finiteUsers/alice/finite/legacy')));
  });

  console.log('\nTyped records — reflections, profile, preferences');
  const iso = '2026-10-21T14:03:07.512Z';
  const refl = over => Object.assign({ when: 'Week 1,950', text: 'Siobhán O\'Brien rang 🌿', createdAt: iso, updatedAt: iso }, over || {});
  await it('a reflection exactly as sync.js writes it is accepted (ISO timestamps, emoji, RTL)', async () => {
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/reflections/t1'), refl({ mood: 'Good' })));
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/reflections/t2'), refl({ text: 'שלום עולם' }), { merge: true }));
  });
  await it('a reflection with an extra key is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/t3'), refl({ score: 9 }))));
  await it('a reflection whose updatedAt is not a timestamp is refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t4'), refl({ updatedAt: 'yesterday' })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t4'), refl({ updatedAt: true })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t4'), refl({ updatedAt: { at: 1 } })));
  });
  await it('a reflection with a non-string when or createdAt is refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t5'), refl({ when: 1950 })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t5'), refl({ createdAt: 5 })));
  });
  await it('a reflection whose deletedAt is not a timestamp is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/t6'), { text: '', updatedAt: iso, deletedAt: 'yes' })));
  await it('a reflection is deleted by a tombstone carrying no words', async () => {
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/reflections/t1'), { text: '', updatedAt: iso, deletedAt: iso }));
    const snap = await getDoc(doc(alice, 'finiteUsers/alice/reflections/t1'));
    if (snap.data().text !== '' || 'mood' in snap.data() || 'when' in snap.data()) throw new Error('the tombstone kept content');
  });
  await it('a tombstone that keeps the line or the mood is refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t7'), refl({ deletedAt: iso })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t7'), { text: '', mood: 'Low', updatedAt: iso, deletedAt: iso }));
  });
  await it('deleted stays deleted: a stale copy merged back from another device is refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t1'),
      { when: 'Week 1,950', text: 'the line, from an offline phone', createdAt: iso, updatedAt: '2026-10-22T09:00:00.000Z' }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t1'), refl({ updatedAt: '2026-10-22T09:00:00.000Z' })));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/reflections/t1'), { text: '', updatedAt: iso, deletedAt: null }));
    /* re-sending the tombstone (from the device that deleted offline) is fine */
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/reflections/t1'), { text: '', updatedAt: '2026-10-22T09:00:00.000Z', deletedAt: '2026-10-22T09:00:00.000Z' }));
  });
  await it('bob CANNOT tombstone alice reflections', () => assertFails(
    setDoc(doc(bob, 'finiteUsers/alice/reflections/t2'), { text: '', updatedAt: iso, deletedAt: iso })));

  const profile = over => Object.assign({ dob: '1990-01-01', unit: 'metric', height: 172, weight: 68, activity: 'Moderate',
    nutrition: 'Mixed', region: 'North America', smoking: 'Never', diabetes: 'None', weightChange: 'Stable',
    sleep: '7 to 8 hours', alcohol: 'None', onboarding: { baselineComplete: true, lifestyleComplete: false, atlasIntroSeen: false, version: 1 },
    dataSchemaVersion: 2, updatedAt: 1_760_000_000_000 }, over || {});
  await it('a profile exactly as sync.js writes it is accepted, cleared measurements as null', async () => {
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), profile()));
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { height: null, weight: null, updatedAt: 1_760_000_000_001 }, { merge: true }));
  });
  await it('a profile weight as a string is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { weight: '79' }, { merge: true })));
  await it('a profile height out of range is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { height: 9000 }, { merge: true })));
  await it('a date of birth that is not a date string is refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { dob: 631152000000 }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { dob: 'next Tuesday' }, { merge: true }));
  });
  await it('a profile with an unknown key is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { lifespan: 120 }, { merge: true })));
  await it('a profile unit outside metric/imperial is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { unit: 'stone' }, { merge: true })));
  await it('a malformed onboarding record is refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { onboarding: { baselineComplete: 'yes' } }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), { onboarding: { admin: true } }, { merge: true }));
  });

  const prefs = over => Object.assign({ paused: false, density: 'medium', scenario: 'current', zoom: 'life', vis: 'hourglass',
    ironcade: { share: false, show: true }, studySubjects: [{ id: 'subj-1', name: 'Anatomy' }], updatedAt: 1_760_000_000_000 }, over || {});
  await it('preferences exactly as sync.js writes them are accepted, and the refresh marker too', async () => {
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), prefs(), { merge: true }));
    await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { ironcadeRefreshId: 'a1b2c3d4-0000-4000-8000-000000000000' }, { merge: true }));
  });
  await it('preferences with an unknown key are refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { role: 'admin' }, { merge: true })));
  await it('preferences with a wrong type are refused', async () => {
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { paused: 'no' }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { ironcade: { share: 'yes', show: true } }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { ironcade: { share: true, show: true, email: 'x@example.com' } }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { studySubjects: 'Anatomy' }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { ironcadeRefreshId: 'x'.repeat(65) }, { merge: true }));
    await assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/preferences'), { updatedAt: 'now' }, { merge: true }));
  });

  console.log('\nExternal connections — the server writes, the owner reads');
  await it('owner CAN read their external/ironcade record', () => assertSucceeds(
    getDoc(doc(alice, 'finiteUsers/alice/external/ironcade'))));
  await it('owner CANNOT write external/ironcade', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/external/ironcade'), { linked: true, minutes: 9999 }, { merge: true })));
  await it('owner CANNOT create another external record', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/external/strava'), { linked: true })));
  await it('bob CANNOT read alice external/ironcade', () => assertFails(
    getDoc(doc(bob, 'finiteUsers/alice/external/ironcade'))));
  await it('bob CANNOT delete alice external/ironcade', () => assertFails(
    deleteDoc(doc(bob, 'finiteUsers/alice/external/ironcade'))));
  await it('anon CANNOT read external/ironcade', () => assertFails(
    getDoc(doc(anon, 'finiteUsers/alice/external/ironcade'))));

  console.log('\nDeletion — the owner can erase themselves');
  /* This block used to assert the opposite: that a client could NOT
     delete its own account doc, on the grounds that deletion was "a
     server workflow". No such server was ever written — there is no
     functions directory in this repo and firebase.json declares none —
     while the privacy policy promised "Settings has a separate control
     for your synced data and account". The rule waiting for a backend
     was the reason a documented promise could not be kept.

     Finite does not need one. Every document belongs to exactly one
     person, nothing is shared, and no other account depends on this
     history, so there is nothing to tombstone. What the old comment got
     right is that Firestore does not cascade — which is why the client
     deletes children first and the account doc last, and the Auth
     identity last of all. */
  await it('the owner CAN delete their own reflection', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/reflections/r1'))));
  await it('the owner CAN delete their own profile', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/finite/profile'))));
  await it('the owner CAN delete their own preferences', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/finite/preferences'))));
  await it('the owner CAN delete a stored model run they cannot write', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/modelRuns/m1'))));
  /* Focus sessions are tombstoned in use; the whole-collection erase in
     deleteAccountAndCloudData is the one place a delete is issued. */
  await it('the owner CAN delete their own focus session', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/focus/s1'))));
  await it('the owner CAN delete their own week', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/weeks/2026-W41'))));
  await it('the owner CAN delete their own commitments', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/finite/commitments'))));
  await it('the owner CAN delete the external/ironcade record they cannot write', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice/external/ironcade'))));
  await it('the owner CAN delete their own account doc', () => assertSucceeds(
    deleteDoc(doc(alice, 'finiteUsers/alice'))));

  /* The permission is to erase YOURSELF. Nothing here may become a way to
     erase somebody else, which is the obvious way to get this wrong. */
  await it('another signed-in user CANNOT delete your account doc', () => assertFails(
    deleteDoc(doc(bob, 'finiteUsers/alice'))));
  await it('another signed-in user CANNOT delete your profile', () => assertFails(
    deleteDoc(doc(bob, 'finiteUsers/alice/finite/profile'))));
  await it('another signed-in user CANNOT delete your reflections', () => assertFails(
    deleteDoc(doc(bob, 'finiteUsers/alice/reflections/r2'))));
  await it('another signed-in user CANNOT delete your model runs', () => assertFails(
    deleteDoc(doc(bob, 'finiteUsers/alice/modelRuns/m1'))));
  await it('a signed-out visitor CANNOT delete an account doc', () => assertFails(
    deleteDoc(doc(anon, 'finiteUsers/alice'))));

  /* And erasure must not become a back door to forgery: still no way to
     create or alter a model run, only to remove one. */
  await it('the owner STILL cannot create a model run', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/modelRuns/forged2'), { mode: 'validated', central: 99 })));

  console.log('\nAbuse ceilings (§26)');
  await it('an oversized reflection is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/big'),
      { text: 'x'.repeat(20001), updatedAt: 4 })));
  await it('a reflection missing updatedAt is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/nots'), { text: 'no timestamp' })));

  console.log('\nReflection moods');
  await it('a reflection with a valid mood and no line is accepted', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/m1'), { text: '', mood: 'Good', updatedAt: 5 })));
  await it('every one of the five moods is accepted', async () => {
    for (const mood of ['Very low', 'Low', 'In between', 'Good', 'Very good'])
      await assertSucceeds(setDoc(doc(alice, 'finiteUsers/alice/reflections/m-' + mood.replace(' ', '')),
        { text: 'a line', mood, updatedAt: 6 }));
  });
  await it('a mood outside the five is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/m2'), { text: 'hi', mood: 'Ecstatic', updatedAt: 5 })));
  await it('a mood that differs only in case is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/m3'), { text: 'hi', mood: 'good', updatedAt: 5 })));
  await it('a non-string mood is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/m4'), { text: 'hi', mood: 4, updatedAt: 5 })));
  await it('an empty reflection with neither mood nor line is refused', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/m5'), { text: '', updatedAt: 5 })));
  await it('an old text-only reflection is still valid', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/legacy'),
      { when: 'Week 1,900', text: 'Written before moods existed.', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' })));
  await it('a mood can be added to an old text-only reflection', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/legacy'), { text: 'Written before moods existed.', mood: 'In between', updatedAt: 7 }, { merge: true })));
  await it('an invalid mood cannot be merged onto an old reflection', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/legacy'), { mood: 'Great', updatedAt: 8 }, { merge: true })));
  await it('the 20000-character ceiling still holds with a mood', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice/reflections/m6'), { text: 'x'.repeat(20001), mood: 'Low', updatedAt: 5 })));
  await it('another user CANNOT write a mood into your reflections', () => assertFails(
    setDoc(doc(bob, 'finiteUsers/alice/reflections/m7'), { text: '', mood: 'Good', updatedAt: 5 })));
  /* The size ceiling on the profile moved from `allow write` to
     `allow create, update` so that deletes stop evaluating it. Asserted
     here so that split cannot quietly have removed the ceiling. */
  await it('an oversized profile is still refused', () => {
    const fat = {};
    for (let i = 0; i < 70; i++) fat['k' + i] = i;
    return assertFails(setDoc(doc(alice, 'finiteUsers/alice/finite/profile'), fat));
  });

  console.log('\nHealth influences — sensitive by default');
  /* Sleep and alcohol joined the profile document alongside date of birth,
     weight and smoking status. Structurally they are protected by the same
     rule, but "structurally protected" is the kind of claim that is true
     until someone adds a convenience path, so it is asserted directly. */
  await it('owner can store the health influence answers', () => assertSucceeds(
    setDoc(doc(alice, 'finiteUsers/alice/finite/profile'),
      { dob: '1991-11-02', weight: 80, smoking: 'Former', sleep: 'Under 6 hours', alcohol: '7 to 14 a week' })));
  await it('bob CANNOT read alice sleep and alcohol answers', () => assertFails(
    getDoc(doc(bob, 'finiteUsers/alice/finite/profile'))));
  await it('anon CANNOT read the health influence answers', () => assertFails(
    getDoc(doc(anon, 'finiteUsers/alice/finite/profile'))));

  /* The brief is explicit: user A cannot read user B's health data even if
     they are friends elsewhere in the ecosystem, and no shared health
     collection may exist. The catch-all covers these already — the point of
     naming them is that the next person to add a social feature has to
     delete a passing test to introduce one, rather than merely forget. */
  for (const path of ['healthInfluences/alice', 'sharedHealth/alice',
                      'community/health', 'finiteHealth/alice', 'leaderboard/health']) {
    await it('no shared health collection at ' + path + ' (read)', () => assertFails(
      getDoc(doc(alice, path))));
    await it('no shared health collection at ' + path + ' (write)', () => assertFails(
      setDoc(doc(alice, path), { smoking: 'Current' })));
  }

  await it('a signed-in user CANNOT enumerate the user list', () => assertFails(
    getDocs(collection(bob, 'finiteUsers'))));

  console.log('\nOutbound email events are not a mailing list');
  /* The welcome-email function writes these through the Admin SDK, which
     bypasses rules. No client may touch them: the records tie an account
     id to the fact that mail was sent to it. */
  await it('a signed-in user CANNOT read an email event', () => assertFails(
    getDoc(doc(alice, 'emailEvents/e1'))));
  await it('a signed-in user CANNOT enumerate email events', () => assertFails(
    getDocs(collection(alice, 'emailEvents'))));
  await it('a signed-in user CANNOT forge an email event', () => assertFails(
    setDoc(doc(alice, 'emailEvents/forged'), { uid: 'bob', type: 'account_welcome', status: 'pending' })));
  await it('an anonymous visitor CANNOT read email events', () => assertFails(
    getDoc(doc(anon, 'emailEvents/e1'))));
  /* And the fields the function owns on the account document stay
     server-only, which is what they were reserved for before anything
     wrote them. */
  await it('a client CANNOT mark its own welcome email as sent', () => assertFails(
    setDoc(doc(alice, 'finiteUsers/alice'), { welcomeEmailStatus: 'sent' }, { merge: true })));

  console.log('\nCatch-all');
  await it('no writes outside finiteUsers', () => assertFails(
    setDoc(doc(alice, 'somethingElse/doc'), { a: 1 })));
  await it('no reads outside finiteUsers', () => assertFails(
    getDoc(doc(alice, 'somethingElse/doc'))));

  await testEnv.cleanup();
  console.log('\n' + '═'.repeat(52));
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  console.log('═'.repeat(52));
  process.exit(fail ? 1 : 0);
})();

