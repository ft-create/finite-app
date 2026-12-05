const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, record, validOwner, receive } = require('../den-bridge')._test;
const now = Date.parse('2026-10-20T15:00:00Z');
const p = { taskId: 't_fixture', revision: 1, active: true, seconds: 1500, loggedAt: now, intervals: [{ start: now - 1500000, end: now }], alreadyLogged: false };
const owner = { uid: 'owner', email: 'owner@example.com', emailVerified: true, providerData: [{ providerId: 'google.com' }] };
test('receiver accepts only bounded duration facts; no caller-selected owner or task text', () => {
  assert.deepEqual(parse(p, now), p);
  for (const bad of [{ ...p, email: 'other@example.test' }, { ...p, title: 'private' }, { ...p, seconds: 1e10 }, { ...p, intervals: [p.intervals[0], p.intervals[0]] }, { ...p, active: 'true' }]) assert.throws(() => parse(bad, now));
  assert.equal(record(p, now).id, 'den_t_fixture');
  assert.equal(record(p, now).startedAt, record(p, now).endedAt);
  assert.equal(record({ ...p, active: false }, now).deletedAt, now);
  for (const u of [{ ...owner, emailVerified: false }, { ...owner, disabled: true }, { ...owner, providerData: [] }, { ...owner, email: 'other@example.test' }]) assert.equal(!!validOwner(u), false);
});
test('reordered events and retries do not increment time or resurrect a reopened task', async () => {
  let saved; let writes = 0;
  const db = { doc: path => { assert.equal(path, 'finiteUsers/owner/denWork/den_t_fixture'); return path; }, runTransaction: fn => fn({ get: async () => ({ exists: !!saved, get: k => saved?.[k] }), set: (_ref, d) => { saved = d; writes++; } }) };
  const auth = { getUserByEmail: async email => { assert.equal(email, owner.email); return owner; } };
  await receive(db, auth, p, now);
  await receive(db, auth, p, now + 1);
  assert.equal(writes, 1);
  await receive(db, auth, { ...p, revision: 3, active: false }, now + 3);
  await receive(db, auth, { ...p, revision: 2, seconds: 600 }, now + 4);
  assert.equal(saved.deletedAt, now + 3);
  assert.equal(writes, 2);
  await receive(db, auth, { ...p, revision: 4, seconds: 1800 }, now + 5);
  assert.equal(saved.seconds, 1800); assert.equal(saved.deletedAt, null);
});

// Exercise the installed Admin SDK, not a mocked namespace: v14 removed admin.auth()/firestore().
test('production services construct with the installed Firebase Admin SDK', () => {
  const { initializeApp, getApps } = require('firebase-admin/app');
  if (!getApps().length) initializeApp({ projectId: 'finite-rules-test' });
  const services = require('../den-bridge')._test.runtimeServices();
  assert.equal(typeof services.db.runTransaction, 'function');
  assert.equal(typeof services.auth.getUserByEmail, 'function');
});
