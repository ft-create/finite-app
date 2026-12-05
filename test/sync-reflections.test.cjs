/* Reflections in the cloud layer are deleted by tombstone, and deleted
   stays deleted: a device that was offline during the delete cannot bring
   the line back on its first sync, a delete made offline goes up when the
   cloud is next reachable, and the words leave the cloud with the delete.
   Firebase is faked; sync.js is loaded the way sync-weeks.test.cjs loads it.
   Synthetic text only. */
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const source = fs.readFileSync('public/cloud/sync.js', 'utf8');

function memory() { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }

/* One cloud shared by every device; each device has its own storage, page
   state and FiniteSync. setDoc applies the merge the way Firestore does. */
function cloud() { return new Map(); }
function device(docs, name) {
  const listeners = new Map(), writes = [], timers = [];
  const localStorage = memory();
  const context = { console: { warn() {} }, setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout: () => {}, navigator: { onLine: true },
    crypto: { randomUUID: () => 'id' }, localStorage, Date, JSON, Math, Object, Array, Number, isFinite };
  vm.createContext(context); vm.runInContext(source, context);
  const sync = context.FiniteSync;
  let online = true;
  sync._fb = { db: {}, fs: {
    doc: (_db, ...p) => p.join('/'), collection: (_db, ...p) => p.join('/'),
    onSnapshot: (p, next) => { listeners.set(p, next); return () => listeners.delete(p); },
    setDoc: async (p, data, options) => {
      if (!online) throw Object.assign(new Error('offline'), { code: 'unavailable' });
      writes.push({ p, data: JSON.parse(JSON.stringify(data)), options });
      docs.set(p, options && options.merge ? Object.assign({}, docs.get(p), data) : Object.assign({}, data));
    },
    getDoc: async p => ({ exists: () => docs.has(p), data: () => docs.get(p) }),
    getDocs: async p => ({ docs: [...docs.keys()].filter(k => k.startsWith(p + '/')).map(ref => ({ ref, data: () => docs.get(ref) })) }),
    deleteDoc: async p => { docs.delete(p); },
    writeBatch: () => ({ set() {}, commit: async () => {} })
  } };
  sync.user = { uid: 'u1', delete: async () => {}, getIdTokenResult: async () => ({ authTime: new Date().toUTCString() }), providerData: [{ providerId: 'google.com' }] };
  sync.approved = true;
  /* the page: index.html's reflection handlers, reduced to the list */
  const page = { reflections: [] };
  sync.onRemoteReflection = (id, d) => {
    const i = page.reflections.findIndex(r => r.id === id);
    const incoming = { id, when: d.when || '', text: d.text || '', createdAt: d.createdAt, updatedAt: d.updatedAt || d.createdAt };
    if (i === -1) page.reflections.unshift(incoming); else if ((d.updatedAt || 0) > (page.reflections[i].updatedAt || 0)) page.reflections[i] = incoming;
  };
  sync.onRemoteReflectionRemoved = id => { page.reflections = page.reflections.filter(r => r.id !== id); };
  sync.onFirstSync = () => sync.pushAuthored({ reflections: page.reflections, preferences: {} });
  const flush = async () => { const due = timers.splice(0); for (const fn of due) await fn(); await new Promise(r => setImmediate(r)); };
  /* deliver the cloud's reflections to this device's listener, as a first snapshot does */
  const snapshot = (changes) => {
    const l = listeners.get('finiteUsers/u1/reflections');
    l({ docChanges: () => changes || [...docs.keys()].filter(k => k.startsWith('finiteUsers/u1/reflections/'))
      .map(k => ({ type: 'added', doc: { id: k.split('/').pop(), data: () => docs.get(k) } })) });
  };
  return { name, sync, page, writes, localStorage, flush, snapshot, listeners, setOnline: v => { online = v; } };
}

const ISO1 = '2026-10-20T08:00:00.000Z', ISO2 = '2026-10-21T08:00:00.000Z';
const line = over => Object.assign({ id: 'r1', when: 'Week 1,950', text: 'Tea with Siobhán O\'Brien 🌿', createdAt: ISO1, updatedAt: ISO1, sample: false }, over || {});
const PATH = 'finiteUsers/u1/reflections/r1';

test('reflectionWinner: deleted stays deleted, otherwise the newest updatedAt wins', () => {
  const { sync } = device(cloud());
  const W = sync._reflectionWinner;
  const a = { updatedAt: ISO1, text: 'a' }, b = { updatedAt: ISO2, text: 'b' }, dead = { updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: '2026-01-01T00:00:00.000Z', text: '' };
  assert.equal(W(a, b), b); assert.equal(W(b, a), b);
  assert.equal(W(a, { updatedAt: ISO1, text: 'tie' }), a, 'a tie keeps the first');
  assert.equal(W(b, dead), dead, 'an older tombstone still beats a newer edit');
  assert.equal(W(dead, b), dead);
  assert.equal(W(null, a), a); assert.equal(W(a, null), a);
  assert.equal(W({ updatedAt: 5 }, { updatedAt: ISO1 }).updatedAt, ISO1, 'numbers and ISO strings compare as time');
});

test('a delete writes a tombstone with no words, never a hard delete', async () => {
  const docs = cloud(); docs.set(PATH, { when: 'Week 1,950', text: 'a private line', mood: 'Low', createdAt: ISO1, updatedAt: ISO1 });
  const A = device(docs, 'A');
  await A.sync.deleteReflection('r1');
  assert.ok(docs.has(PATH), 'the document stays, as a tombstone');
  const t = docs.get(PATH);
  assert.deepEqual(Object.keys(t).sort(), ['deletedAt', 'text', 'updatedAt']);
  assert.equal(t.text, ''); assert.equal(typeof t.deletedAt, 'string'); assert.equal(t.updatedAt, t.deletedAt);
  assert.equal(A.writes.at(-1).options, undefined, 'set without merge: the mood and week label go too');
  assert.match(source.replace(/\/\*[\s\S]*?\*\//g, ''), /deleteReflection[\s\S]*?_writeReflectionTombstone/);
  assert.doesNotMatch(source.match(/async deleteReflection[\s\S]*?\n    \},/)[0], /deleteDoc/);
});

test('a reflection deleted on A is not resurrected by B\'s first sync', async () => {
  const docs = cloud();
  docs.set(PATH, { when: 'Week 1,950', text: 'Tea with Siobhán O\'Brien 🌿', createdAt: ISO1, updatedAt: ISO1 });
  const A = device(docs, 'A'), B = device(docs, 'B');
  B.page.reflections = [line()];               // B was offline and still holds it
  await A.sync._subscribe(); A.page.reflections = [line()];
  await A.sync.deleteReflection('r1'); A.page.reflections = [];

  await B.sync._subscribe();
  B.snapshot();                                // B comes back: first snapshot, then onFirstSync pushes
  await B.flush();
  assert.deepEqual(B.page.reflections, [], 'B drops its copy');
  assert.equal(docs.get(PATH).deletedAt != null, true, 'the cloud copy is still a tombstone');
  assert.equal(docs.get(PATH).text, '');
  assert.equal(B.writes.filter(w => w.p === PATH).length, 0, 'B never offered the line back');
  /* and a later push from B (any edit elsewhere) still leaves it alone */
  B.sync.pushAuthored({ reflections: [line({ updatedAt: '2026-10-22T08:00:00.000Z' })], preferences: {} }); await B.flush();
  assert.equal(B.writes.filter(w => w.p === PATH).length, 0);
});

test('reflections are not pushed before the cloud has said which ones are deleted', async () => {
  const docs = cloud();
  const B = device(docs, 'B');
  await B.sync._subscribe();
  B.sync.pushAuthored({ reflections: [line()], preferences: {} }); await B.flush();
  assert.equal(B.writes.filter(w => w.p === PATH).length, 0, 'held until the first snapshot');
  assert.equal(B.writes.filter(w => w.p.endsWith('/preferences')).length, 1, 'other writes go ahead');
  B.snapshot([]);
  B.sync.pushAuthored({ reflections: [line()], preferences: {} }); await B.flush();
  assert.equal(B.writes.filter(w => w.p === PATH).length, 1);
  /* a stale listener from a previous account does not open the gate */
  B.sync._accessEpoch++;
  B.sync.pushAuthored({ reflections: [line({ id: 'r2' })], preferences: {} });
  assert.equal(B.writes.filter(w => w.p.endsWith('/r2')).length, 0);
});

test('a delete made offline is remembered and goes up when the cloud copy shows up live', async () => {
  const docs = cloud();
  docs.set(PATH, { when: 'Week 1,950', text: 'the line', createdAt: ISO1, updatedAt: ISO1 });
  const A = device(docs, 'A');
  A.page.reflections = [line()];
  A.setOnline(false);
  await A.sync.deleteReflection('r1'); A.page.reflections = [];
  assert.equal(docs.get(PATH).deletedAt, undefined, 'nothing reached the cloud');
  assert.ok(A.sync.lastError, 'the failure is surfaced');
  const kept = JSON.parse(A.localStorage.getItem('finite.focus.uid_u1.reflectionTombstones'));
  assert.ok(kept.tombstones.r1, 'the tombstone is kept on the device');

  A.setOnline(true);
  await A.sync._subscribe();
  A.snapshot();                                // the cloud still says live
  await A.flush();
  assert.deepEqual(A.page.reflections, [], 'the live cloud copy is not taken back in');
  assert.notEqual(docs.get(PATH).deletedAt, undefined, 'the tombstone went up');
  assert.equal(docs.get(PATH).text, '');
  assert.equal(docs.get(PATH).deletedAt, kept.tombstones.r1, 'with the time it was deleted');
});

test('a tombstone or a removed document from another device drops the local copy', async () => {
  const docs = cloud();
  const B = device(docs, 'B');
  B.page.reflections = [line(), line({ id: 'r2' })];
  await B.sync._subscribe();
  B.snapshot([{ type: 'modified', doc: { id: 'r1', data: () => ({ text: '', updatedAt: ISO2, deletedAt: ISO2 }) } },
    { type: 'removed', doc: { id: 'r2', data: () => ({ text: 'x', updatedAt: ISO1 }) } }]);
  assert.deepEqual(B.page.reflections, []);
  assert.equal(JSON.parse(B.localStorage.getItem('finite.focus.uid_u1.reflectionTombstones')).tombstones.r1, ISO2);
});

test('the reflection line and its text read their own direction (dir="auto")', () => {
  const html = fs.readFileSync('public/index.html', 'utf8');
  assert.match(html, /<input id="fnt-reflect-line"[^>]*dir="auto"/);
  assert.match(html, /<span class="fnt-ref-text" dir="auto">/);
  assert.match(html, /<input class="fnt-input" type="text" dir="auto" maxlength="280"/);
  assert.match(fs.readFileSync('public/freetime/freetime.mjs', 'utf8'), /<input id="ci-line" type="text" dir="auto"/);
  assert.equal(html, fs.readFileSync('public/Finite.dc.html', 'utf8'), 'index.html and Finite.dc.html stay identical');
});
