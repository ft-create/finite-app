/* The IronCade bridge, without a network, a Firestore or Google: the
   state machine that decides what a session write means, the payload that
   leaves (exactly these fields), and the loop guard that keeps the module
   from reacting to its own writes.

       node --test functions/test/ironcade-bridge.test.js            */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const B = require('../ironcade-bridge');
const T = B._test;

const NOW = Date.parse('2026-10-13T15:00:00Z');
const live = (over) => Object.assign({
  id: 's1', category: 'fitness', startedAt: NOW - 3600000, endedAt: NOW - 900000, pauses: [], seconds: 2700, plannedMin: 50,
  note: 'hills', tz: 'America/Toronto', source: 'finite', ironcade: { state: 'off' }, updatedAt: NOW - 900000, deletedAt: null
}, over || {});
const SHARE_ON = { ironcade: { share: true, show: true } };
const SHARE_OFF = { ironcade: { share: false, show: true } };

test('decide: a new live Fitness or Meditation session is sent only when Share is on', () => {
  assert.equal(T.decide(null, live(), SHARE_ON).action, 'send');
  assert.equal(T.decide(null, live({ category: 'meditation' }), SHARE_ON).action, 'send');
  assert.equal(T.decide(null, live(), SHARE_OFF).action, 'none');
  assert.equal(T.decide(null, live(), null).action, 'none');
  assert.equal(T.decide(null, live({ category: 'work' }), SHARE_ON).reason, 'not-shared-category');
  assert.equal(T.decide(null, null, SHARE_ON).action, 'none');
});

test('decide: off, pending and failed all send; sent does not', () => {
  for (const st of ['off', 'pending', 'failed']) assert.equal(T.decide(null, live({ ironcade: { state: st } }), SHARE_ON).action, 'send', st);
  const sent = live({ ironcade: { state: 'sent', at: NOW } });
  assert.equal(T.decide(sent, sent, SHARE_ON).reason, 'already-sent');
});

test('decide: the module never reacts to its own write (the loop guard)', () => {
  const before = live({ ironcade: { state: 'off' } });
  const sentNow = live({ ironcade: { state: 'sent', at: NOW }, updatedAt: NOW });
  assert.deepEqual(T.decide(before, sentNow, SHARE_ON), { action: 'none', reason: 'own-write' });
  const failedNow = live({ ironcade: { state: 'failed', at: NOW }, updatedAt: NOW });
  assert.deepEqual(T.decide(before, failedNow, SHARE_ON), { action: 'none', reason: 'own-write' });
  /* ...but a failed one the person then edits is tried again */
  assert.equal(T.decide(failedNow, live({ ironcade: { state: 'failed', at: NOW }, note: 'hills, then flat', updatedAt: NOW + 1 }), SHARE_ON).action, 'send');
  assert.equal(T.onlyShareStateChanged(before, live({ note: 'other' })), false);
});

test('decide: an edit to the facts of a sent session resends; a cosmetic one does not', () => {
  const sent = live({ ironcade: { state: 'sent', at: NOW } });
  assert.equal(T.decide(sent, Object.assign({}, sent, { seconds: 3000, endedAt: sent.endedAt + 300000, updatedAt: NOW + 5 }), SHARE_ON).reason, 'facts-changed');
  assert.equal(T.decide(sent, Object.assign({}, sent, { plannedMin: 90, updatedAt: NOW + 5 }), SHARE_ON).reason, 'already-sent');
  assert.deepEqual(T.factsChanged(sent, sent), false);
});

test('decide: a tombstoned session that was sent is taken back, whatever the switch says now', () => {
  const sent = live({ ironcade: { state: 'sent', at: NOW } });
  const gone = Object.assign({}, sent, { deletedAt: NOW + 10, updatedAt: NOW + 10 });
  assert.deepEqual(T.decide(sent, gone, SHARE_ON), { action: 'delete', reason: 'tombstoned' });
  assert.deepEqual(T.decide(sent, gone, SHARE_OFF), { action: 'delete', reason: 'tombstoned' });
  const neverSent = Object.assign({}, live(), { deletedAt: NOW + 10 });
  assert.equal(T.decide(live(), neverSent, SHARE_ON).action, 'none');
  /* and a sent Fitness session renamed to Work leaves IronCade too */
  assert.deepEqual(T.decide(sent, Object.assign({}, sent, { category: 'work', updatedAt: NOW + 1 }), SHARE_ON), { action: 'delete', reason: 'category-left' });
});

test('payload: exactly the eight fields, nothing from the profile', () => {
  const p = T.payloadFor(live(), 'person@example.com');
  assert.deepEqual(Object.keys(p).sort(), ['category', 'email', 'endedAt', 'finiteId', 'note', 'seconds', 'startedAt', 'tz']);
  assert.equal(p.finiteId, 's1'); assert.equal(p.seconds, 2700); assert.equal(p.note, 'hills');
  assert.equal(T.payloadFor(live({ note: undefined }), 'a@example.com').note, '');
  /* the source carries no other field names a profile would leak through */
  const src = fs.readFileSync(path.join(__dirname, '..', 'ironcade-bridge.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const word of ['dob', 'birth', 'height', 'weight', 'smoking', 'alcohol', 'sleep', 'diabetes', 'reflection', 'lifespan', 'displayName']) {
    assert.equal(new RegExp('\\b' + word + '\\b', 'i').test(src), false, word);
  }
});

test('external doc: only two rounded numbers per valid date survive', () => {
  const doc = T.externalDoc({ days: { '2026-10-10': { fitnessMin: 45.4, meditationMin: '15', extra: 'x' }, '2026-10-11': { fitnessMin: 0, meditationMin: 0 }, 'garbage': { fitnessMin: 9 }, '2026-10-12': { fitnessMin: -3, meditationMin: 10 } }, from: '2025-09-08', to: '2026-10-13', seasons: ['s'] }, NOW);
  assert.deepEqual(doc.days, { '2026-10-10': { fitnessMin: 45, meditationMin: 15 }, '2026-10-12': { fitnessMin: 0, meditationMin: 10 } });
  assert.equal(doc.source, 'ironcade'); assert.equal(doc.fetchedAt, NOW); assert.equal('seasons' in doc, false);
  assert.deepEqual(T.externalDoc(null, NOW).days, {});
  assert.deepEqual(T.rangeEndingToday(NOW, 400), { from: '2025-09-08', to: '2026-10-13' });
  assert.equal(T.PULL_DAYS, 400);
});

/* ── the wired bridge against mocks ─────────────────────────────────── */
function makeDb(seedDocs) {
  const store = new Map(Object.entries(seedDocs || {}));
  const docRef = p => ({
    id: p.split('/').pop(),
    parent: { parent: { id: p.split('/')[1] } },
    get: async () => ({ exists: store.has(p), id: p.split('/').pop(), data: () => store.get(p), ref: docRef(p) }),
    set: async (data, opt) => { store.set(p, opt && opt.merge ? Object.assign({}, store.get(p), data) : Object.assign({}, data)); },
    /* Admin SDK semantics: update refuses a document that does not exist. */
    update: async data => { if (!store.has(p)) throw Object.assign(new Error('NOT_FOUND'), { code: 5 }); store.set(p, Object.assign({}, store.get(p), data)); },
    delete: async () => { store.delete(p); }
  });
  return {
    store,
    doc: p => docRef(p),
    collectionGroup: name => ({ where: (field, _op, val) => ({ get: async () => {
      const docs = [...store.keys()].filter(k => k.split('/').slice(-2)[0] === name && field.split('.').reduce((o, k2) => o && o[k2], store.get(k))=== val)
        .map(k => Object.assign({ id: k.split('/').pop(), ref: docRef(k), data: () => store.get(k) }));
      return { docs };
    } }) })
  };
}
const USER = { uid: 'u1', email: 'person@example.com', emailVerified: true, disabled: false, providerData: [{ providerId: 'google.com' }] };
function makeBridge(db, over) {
  const calls = [];
  const bridge = T.createBridge(Object.assign({
    db,
    auth: { getUser: async uid => { if (uid === 'u1') return USER; if (uid === 'owner') return Object.assign({}, USER, { uid: 'owner', email: 'owner@example.com' }); const e = new Error('no'); e.code = 'auth/user-not-found'; throw e; } },
    fetch: async (url, init) => { calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null }); return { ok: true, status: 200, json: async () => ({ ok: true, days: { '2026-10-10': { fitnessMin: 30, meditationMin: 10 } }, from: 'f', to: 't' }) }; },
    token: async aud => 'Bearer tok-for-' + aud,
    baseUrl: () => 'https://bridge.example.com/',
    now: () => NOW
  }, over || {}));
  return { bridge, calls };
}
const PREFS = 'finiteUsers/u1/finite/preferences';

test('a live shared session goes out once with the OIDC header, and comes back marked sent', async () => {
  const db = makeDb({ [PREFS]: SHARE_ON, 'finiteUsers/u1/focus/s1': live() });
  const { bridge, calls } = makeBridge(db);
  const r = await bridge.onSessionWrite('u1', 's1', null, live());
  assert.deepEqual(r, { action: 'send', reason: 'off', ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://bridge.example.com/sessions');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok-for-https://bridge.example.com');
  assert.deepEqual(calls[0].body, T.payloadFor(live(), 'person@example.com'));
  const saved = db.store.get('finiteUsers/u1/focus/s1');
  assert.deepEqual(saved.ironcade, { state: 'sent', at: NOW });
  assert.equal(saved.updatedAt, NOW, 'the cloud copy must win newest-wins');
  /* the write it just made comes back round as an event: nothing happens */
  const again = await bridge.onSessionWrite('u1', 's1', live(), saved);
  assert.equal(again.reason, 'own-write'); assert.equal(calls.length, 1);
});

test('a refusal from IronCade marks the session failed and does not loop', async () => {
  const db = makeDb({ [PREFS]: SHARE_ON, 'finiteUsers/u1/focus/s1': live() });
  const { bridge, calls } = makeBridge(db, { fetch: async () => ({ ok: false, status: 403, json: async () => ({ ok: false, error: 'not-approved' }) }) });
  const r = await bridge.onSessionWrite('u1', 's1', null, live());
  assert.deepEqual(r, { action: 'send', reason: 'off', ok: false });
  const saved = db.store.get('finiteUsers/u1/focus/s1');
  assert.equal(saved.ironcade.state, 'failed');
  assert.equal((await bridge.onSessionWrite('u1', 's1', live(), saved)).reason, 'own-write');
  assert.equal(calls.length, 0);
});

test('Share off: nothing leaves, nothing is marked', async () => {
  const db = makeDb({ [PREFS]: SHARE_OFF, 'finiteUsers/u1/focus/s1': live() });
  const { bridge, calls } = makeBridge(db);
  assert.equal((await bridge.onSessionWrite('u1', 's1', null, live())).reason, 'share-off');
  assert.equal(calls.length, 0);
  assert.deepEqual(db.store.get('finiteUsers/u1/focus/s1').ironcade, { state: 'off' });
});

test('an unverified or non-Google account never has its sessions sent', async () => {
  const db = makeDb({ [PREFS]: SHARE_ON, 'finiteUsers/u1/focus/s1': live() });
  const { bridge, calls } = makeBridge(db, { auth: { getUser: async () => Object.assign({}, USER, { emailVerified: false }) } });
  assert.equal((await bridge.onSessionWrite('u1', 's1', null, live())).reason, 'unverified');
  assert.equal(calls.length, 0);
});

test('unconfigured URL: the trigger is a no-op rather than an error', async () => {
  const db = makeDb({ [PREFS]: SHARE_ON, 'finiteUsers/u1/focus/s1': live() });
  const { bridge, calls } = makeBridge(db, { baseUrl: () => '' });
  assert.equal((await bridge.onSessionWrite('u1', 's1', null, live())).reason, 'unconfigured');
  assert.equal(calls.length, 0);
  await assert.rejects(bridge.pull('u1'), e => e.code === 'unconfigured');
});

test('a tombstone after a send posts the delete with the day facts, and resets the share to off', async () => {
  const sent = live({ ironcade: { state: 'sent', at: NOW - 100 } });
  const gone = Object.assign({}, sent, { deletedAt: NOW, updatedAt: NOW });
  const db = makeDb({ [PREFS]: SHARE_ON, 'finiteUsers/u1/focus/s1': gone });
  const { bridge, calls } = makeBridge(db);
  const r = await bridge.onSessionWrite('u1', 's1', sent, gone);
  assert.deepEqual(r, { action: 'delete', reason: 'tombstoned', ok: true });
  assert.equal(calls[0].url, 'https://bridge.example.com/sessions/s1/delete');
  assert.deepEqual(calls[0].body, { email: 'person@example.com', startedAt: gone.startedAt, tz: 'America/Toronto' });
  const saved = db.store.get('finiteUsers/u1/focus/s1');
  assert.equal(saved.ironcade.state, 'off'); assert.equal(saved.deletedAt, NOW, 'the tombstone stays');
});

test('decide: a sent session that is hard-deleted is taken back; an unsent one is left alone', () => {
  const sent = live({ ironcade: { state: 'sent', at: NOW } });
  assert.deepEqual(T.decide(sent, null, null), { action: 'delete', reason: 'hard-deleted' });
  /* a tombstone whose take-back had not landed yet is still taken back */
  assert.deepEqual(T.decide(Object.assign({}, sent, { deletedAt: NOW }), null, SHARE_OFF), { action: 'delete', reason: 'hard-deleted' });
  assert.deepEqual(T.decide(live(), null, SHARE_ON), { action: 'none', reason: 'no-after' });
  assert.deepEqual(T.decide(live({ ironcade: { state: 'failed', at: NOW } }), null, SHARE_ON), { action: 'none', reason: 'no-after' });
  assert.deepEqual(T.decide(null, null, SHARE_ON), { action: 'none', reason: 'no-after' });
});

test('a sent session that is hard-deleted is taken back, and the document is never recreated', async () => {
  const sent = live({ ironcade: { state: 'sent', at: NOW - 100 } });
  const db = makeDb({ [PREFS]: SHARE_ON });
  const { bridge, calls } = makeBridge(db);
  const r = await bridge.onSessionWrite('u1', 's1', sent, null);
  assert.deepEqual(r, { action: 'delete', reason: 'hard-deleted', ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://bridge.example.com/sessions/s1/delete');
  assert.deepEqual(calls[0].body, { email: 'person@example.com', startedAt: sent.startedAt, tz: 'America/Toronto' });
  assert.equal(db.store.has('finiteUsers/u1/focus/s1'), false, 'no mark may resurrect an erased session');
});

test('a tombstone take-back that lands after the collection is erased does not resurrect the session', async () => {
  const sent = live({ ironcade: { state: 'sent', at: NOW - 100 } });
  const gone = Object.assign({}, sent, { deletedAt: NOW, updatedAt: NOW });
  const db = makeDb({ [PREFS]: SHARE_ON }); // Delete everything already removed focus/s1
  const { bridge, calls } = makeBridge(db);
  const r = await bridge.onSessionWrite('u1', 's1', sent, gone);
  assert.deepEqual(r, { action: 'delete', reason: 'tombstoned', ok: true });
  assert.equal(calls.length, 1);
  assert.equal(db.store.has('finiteUsers/u1/focus/s1'), false);
  /* and a send whose document vanished mid-flight is not recreated either */
  const db2 = makeDb({ [PREFS]: SHARE_ON });
  const b2 = makeBridge(db2);
  assert.deepEqual(await b2.bridge.onSessionWrite('u1', 's2', null, live({ id: 's2' })), { action: 'send', reason: 'off', ok: true });
  assert.equal(db2.store.has('finiteUsers/u1/focus/s2'), false);
});

test('pull writes external/ironcade from the last 400 days, with the email as the query key', async () => {
  const db = makeDb({ [PREFS]: SHARE_ON });
  const { bridge, calls } = makeBridge(db);
  const r = await bridge.pull('u1');
  assert.deepEqual(r, { ok: true, days: 1, from: '2025-09-08', to: '2026-10-13' });
  const u = new URL(calls[0].url);
  assert.equal(u.pathname, '/minutes');
  assert.equal(u.searchParams.get('email'), 'person@example.com');
  assert.equal(u.searchParams.get('from'), '2025-09-08'); assert.equal(u.searchParams.get('to'), '2026-10-13');
  assert.equal(calls[0].init.method, 'GET'); assert.equal(calls[0].init.body, undefined);
  assert.deepEqual(db.store.get('finiteUsers/u1/external/ironcade'), { days: { '2026-10-10': { fitnessMin: 30, meditationMin: 10 } }, fetchedAt: NOW, source: 'ironcade', from: 'f', to: 't' });
});

test('the daily pull covers only people with Show on and approved access', async () => {
  const db = makeDb({
    'finiteUsers/u1/finite/preferences': SHARE_ON,
    'finiteUsers/u1/finite/profile': { ironcade: { show: true } },          // a profile, not a preferences doc: skipped
    'finiteUsers/owner/finite/preferences': { ironcade: { show: true } },
    'finiteUsers/u9/finite/preferences': { ironcade: { show: true } },      // no auth record: counted failed, others continue
    'finiteUsers/u2/finite/preferences': { ironcade: { show: false, share: true } },
    'appAccess/u1': { status: 'approved', email: 'person@example.com' }
  });
  const { bridge, calls } = makeBridge(db);
  const r = await bridge.pullAll();
  assert.deepEqual(r, { ok: true, pulled: 2, failed: 1 });
  const emails = calls.map(c => new URL(c.url).searchParams.get('email')).sort();
  assert.deepEqual(emails, ['owner@example.com', 'person@example.com']);
  assert.ok(db.store.has('finiteUsers/u1/external/ironcade') && db.store.has('finiteUsers/owner/external/ironcade'));
});

test('a person with Show on but no approval is skipped by the daily pull', async () => {
  const db = makeDb({ 'finiteUsers/u1/finite/preferences': SHARE_ON });
  const { bridge, calls } = makeBridge(db);
  assert.deepEqual(await bridge.pullAll(), { ok: true, pulled: 0, failed: 0 });
  assert.equal(calls.length, 0);
});

test('index.js deploys the three bridge functions and keeps its own guards', () => {
  const index = require('../index.js');
  for (const name of ['onFocusSessionWritten', 'onIronCadePreferencesWritten', 'pullIronCadeMinutesDaily']) assert.ok(index[name], name);
  assert.deepEqual(Object.keys(B.functions).sort(), ['onFocusSessionWritten', 'onIronCadePreferencesWritten', 'pullIronCadeMinutesDaily']);
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies['google-auth-library'], 'google-auth-library is a declared dependency');
});

test('private refresh runs on opt-in or a new request, not ordinary preference writes', async () => {
  const db = makeDb({'appAccess/u1':{email:USER.email,status:'approved'}});
  const {bridge,calls}=makeBridge(db);
  assert.equal((await bridge.onPreferencesWrite('u1',null,{ironcade:{show:false}})).reason,'show-off');
  assert.equal((await bridge.onPreferencesWrite('u1',{ironcade:{show:true}},{ironcade:{show:true},density:'large'})).reason,'unchanged');
  assert.equal((await bridge.onPreferencesWrite('u1',null,{ironcade:{show:true}})).ok,true);
  assert.equal(calls.length,1);
  assert.ok(db.store.get('finiteUsers/u1/external/ironcade').days['2026-10-10']);
  assert.equal((await bridge.onPreferencesWrite('u1',{ironcade:{show:true}},{ironcade:{show:true},ironcadeRefreshId:'new-request'})).reason,'recent');
  assert.equal(calls.length,1);
});

test('private refresh refuses unapproved and unverified accounts without a request to IronCade', async () => {
  for(const over of [{},{auth:{getUser:async()=>({...USER,emailVerified:false})}}]){
    const {bridge,calls}=makeBridge(makeDb({}),over);
    assert.equal((await bridge.onPreferencesWrite('u1',null,{ironcade:{show:true}})).reason,'not-approved');
    assert.equal(calls.length,0);
  }
});

test('a manual private refresh updates the mirror and failures preserve existing minutes', async () => {
  const seed={'appAccess/u1':{email:USER.email,status:'approved'},'finiteUsers/u1/external/ironcade':{days:{'2026-10-01':{fitnessMin:20}},fetchedAt:NOW-60000}};
  const db=makeDb(seed), {bridge,calls}=makeBridge(db);
  assert.equal((await bridge.onPreferencesWrite('u1',{ironcade:{show:true},ironcadeRefreshId:'old'},{ironcade:{show:true},ironcadeRefreshId:'next'})).ok,true);
  assert.equal(calls.length,1);
  const failedDb=makeDb(seed), failed=makeBridge(failedDb,{fetch:async()=>({ok:false,status:404,json:async()=>({})})});
  assert.equal((await failed.bridge.onPreferencesWrite('u1',null,{ironcade:{show:true}})).reason,'no-account');
  assert.equal(failedDb.store.get('finiteUsers/u1/external/ironcade').days['2026-10-01'].fitnessMin,20);
  assert.equal(failedDb.store.get('finiteUsers/u1/external/ironcade').refreshError,'no-account');
});

test('browser refresh exposes no public callable and uses the private Firestore trigger', () => {
  assert.equal(B.functions.pullIronCadeMinutes,undefined);
  assert.ok(B.functions.onIronCadePreferencesWritten.__endpoint.eventTrigger);
});
