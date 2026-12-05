/* Weeks and committed time in the cloud layer: exact field projection,
   debounced batched pushes, the local mirror (newest wins, tombstones),
   and both included in Delete everything. Firebase is faked; sync.js is
   loaded the same way ironcade-sync.test.cjs loads it. */
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const source = fs.readFileSync('public/cloud/sync.js', 'utf8');

function memory() { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }

function fixture() {
  const listeners = new Map(), writes = [], batches = [], deletes = [], timers = [];
  const localStorage = memory();
  const context = { console: { warn() {} }, setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {}, navigator: { onLine: true },
    crypto: { randomUUID: () => 'id' }, localStorage, Date, JSON, Math, Object, Array, Number, isFinite };
  vm.createContext(context); vm.runInContext(source, context);
  const sync = context.FiniteSync;
  const docs = new Map();
  sync._fb = { db: {}, fs: {
    doc: (_db, ...p) => p.join('/'), collection: (_db, ...p) => p.join('/'),
    onSnapshot: (p, next) => { listeners.set(p, next); return () => listeners.delete(p); },
    setDoc: async (p, data, options) => { writes.push({ p, data, options }); },
    getDoc: async p => ({ exists: () => docs.has(p), data: () => docs.get(p) }),
    getDocs: async p => ({ docs: [...docs.keys()].filter(k => k.startsWith(p + '/')).map(ref => ({ ref })) }),
    deleteDoc: async p => { deletes.push(p); docs.delete(p); },
    writeBatch: () => { const ops = []; return { set: (p, data, options) => ops.push({ p, data, options }), commit: async () => { batches.push(ops); } }; }
  } };
  sync.user = { uid: 'u1', delete: async () => {}, getIdTokenResult: async () => ({ authTime: new Date().toUTCString() }), providerData: [{ providerId: 'google.com' }] };
  sync.approved = true;
  const flush = async () => { const due = timers.splice(0); for (const fn of due) await fn(); await new Promise(r => setImmediate(r)); };
  return { sync, listeners, writes, batches, deletes, docs, localStorage, flush };
}

const week = over => Object.assign({ weekId: '2026-W42', tz: 'America/Toronto', intention: { mode: 'lean', lean: 'quality', hours: { quality: 20 } },
  estimate: { work: 46, home: 3 }, commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5 }, closedAt: null, updatedAt: 10, deletedAt: null }, over || {});
const plain = o => JSON.parse(JSON.stringify(o));

test('a week crosses the wire as exactly the rule fields, unknown buckets and render-only keys dropped', () => {
  const h = fixture();
  const doc = plain(h.sync._weekDoc(week({ rendered: true, estimate: { work: 46, study: 2, home: 'x' }, intention: { mode: 'balanced', hours: { fitness: 3, chores: 1 } } })));
  assert.deepEqual(doc, { weekId: '2026-W42', tz: 'America/Toronto', intention: { mode: 'balanced', lean: null, hours: { fitness: 3 } }, estimate: { work: 46 },
    commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5 }, closedAt: null, updatedAt: 10, deletedAt: null });
  assert.deepEqual(plain(h.sync._commitmentsDoc({ workHours: 35, sleepHours: 8, otherHours: 2, updatedAt: 5, extra: 1 })), { workHours: 35, sleepHours: 8, otherHours: 2, updatedAt: 5 });
});

test('pushWeeks is debounced, keeps the newest per week, writes whole documents in one batch, and mirrors locally', async () => {
  const h = fixture();
  h.sync.pushWeeks([week({ updatedAt: 10 }), week({ weekId: '2026-W41', updatedAt: 3 })]);
  h.sync.pushWeeks([week({ updatedAt: 5, estimate: {} }), week({ updatedAt: 12, closedAt: 12 }), { nope: 1 }]);
  await h.flush();
  assert.equal(h.batches.length, 1);
  const ops = h.batches[0];
  assert.deepEqual(ops.map(o => o.p).sort(), ['finiteUsers/u1/weeks/2026-W41', 'finiteUsers/u1/weeks/2026-W42']);
  const w42 = ops.find(o => o.p.endsWith('W42'));
  assert.equal(w42.data.updatedAt, 12); assert.equal(w42.data.closedAt, 12);
  assert.equal(w42.options, undefined, 'set without merge: a removed hour must not survive in the cloud');
  const local = JSON.parse(h.localStorage.getItem('finite.focus.uid_u1.weeks'));
  assert.equal(local.version, 1);
  assert.deepEqual(local.weeks.map(w => [w.weekId, w.updatedAt]), [['2026-W41', 3], ['2026-W42', 12]]);
  // signed out (or another account) before the timer fires: nothing is written
  h.sync.pushWeeks([week({ updatedAt: 20 })]); h.sync.approved = false; await h.flush();
  assert.equal(h.batches.length, 1);
});

test('remote weeks are projected, mirrored newest-wins (a tombstone wins a tie, removals become tombstones), then reported', async () => {
  const h = fixture(), seen = [];
  h.sync.onRemoteWeeks = list => seen.push(plain(list));
  h.localStorage.setItem('finite.focus.uid_u1.weeks', JSON.stringify({ version: 1, weeks: [week({ updatedAt: 50 }), week({ weekId: '2026-W40', updatedAt: 7 })] }));
  await h.sync._subscribe();
  const listener = h.listeners.get('finiteUsers/u1/weeks');
  assert.equal(typeof listener, 'function');
  const change = (type, data) => ({ type, doc: { data: () => data } });
  listener({ docChanges: () => [change('modified', week({ updatedAt: 40, junk: 1 })), change('added', week({ weekId: '2026-W40', updatedAt: 7, deletedAt: 7 })), change('added', { notAWeek: true })] });
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].map(w => w.weekId), ['2026-W42', '2026-W40']);
  assert.equal(seen[0][0].junk, undefined);
  let local = JSON.parse(h.localStorage.getItem('finite.focus.uid_u1.weeks')).weeks;
  assert.equal(local.find(w => w.weekId === '2026-W42').updatedAt, 50, 'the newer local copy is kept');
  assert.equal(local.find(w => w.weekId === '2026-W40').deletedAt, 7, 'equal timestamps: the tombstone wins');
  listener({ docChanges: () => [change('removed', week({ updatedAt: 60 }))] });
  local = JSON.parse(h.localStorage.getItem('finite.focus.uid_u1.weeks')).weeks;
  assert.notEqual(local.find(w => w.weekId === '2026-W42').deletedAt, null, 'a vanished document is never resurrected');
  // an old account's listener is ignored
  h.sync._accessEpoch++; listener({ docChanges: () => [change('added', week({ weekId: '2026-W39' }))] });
  assert.equal(seen.length, 2);
});

test('commitments: remote doc mirrored and reported, absent is silent, pushes are debounced whole writes, fetch reads once', async () => {
  const h = fixture(), seen = [];
  h.sync.onRemoteCommitments = c => seen.push(plain(c));
  await h.sync._subscribe();
  const listener = h.listeners.get('finiteUsers/u1/finite/commitments');
  listener({ exists: () => false });
  assert.equal(seen.length, 0, 'not set yet: onboarding asks, nothing is reported');
  listener({ exists: () => true, data: () => ({ workHours: 30, sleepHours: 8, otherHours: 4, updatedAt: 9, extra: true }) });
  assert.deepEqual(seen, [{ workHours: 30, sleepHours: 8, otherHours: 4, updatedAt: 9 }]);
  assert.equal(JSON.parse(h.localStorage.getItem('finite.focus.uid_u1.commitments')).commitments.workHours, 30);
  listener({ exists: () => true, data: () => ({ workHours: 99, sleepHours: 8, otherHours: 4, updatedAt: 2 }) });
  assert.equal(JSON.parse(h.localStorage.getItem('finite.focus.uid_u1.commitments')).commitments.workHours, 30, 'an older cloud copy does not overwrite a newer local one');

  h.sync.pushCommitments({ workHours: 45, sleepHours: 7, otherHours: 5, updatedAt: 20 });
  h.sync.pushCommitments({ workHours: 44, sleepHours: 7, otherHours: 5, updatedAt: 15 });
  await h.flush();
  const w = h.writes.filter(x => x.p === 'finiteUsers/u1/finite/commitments');
  assert.equal(w.length, 1);
  assert.deepEqual(plain(w[0].data), { workHours: 45, sleepHours: 7, otherHours: 5, updatedAt: 20 });
  assert.equal(w[0].options, undefined);
  assert.equal(JSON.parse(h.localStorage.getItem('finite.focus.uid_u1.commitments')).commitments.workHours, 45);

  assert.equal(await h.sync.fetchCommitments(), null);
  h.docs.set('finiteUsers/u1/finite/commitments', { workHours: 50, sleepHours: 7, otherHours: 5, updatedAt: 30 });
  assert.equal((await h.sync.fetchCommitments()).workHours, 50);
});

test('Delete everything removes every week and the commitments document, children before the account', async () => {
  const h = fixture();
  h.docs.set('finiteUsers/u1/weeks/2026-W41', {}); h.docs.set('finiteUsers/u1/weeks/2026-W42', {});
  h.docs.set('finiteUsers/u1/focus/s1', {});
  h.sync.pushWeeks([week()]); h.sync.pushCommitments({ workHours: 1, sleepHours: 1, otherHours: 1, updatedAt: 1 });
  const r = await h.sync.deleteAccountAndCloudData(() => {});
  assert.equal(r.ok, true);
  assert.equal(r.removed.weeks, 2);
  assert.equal(r.removed.commitments, 1);
  assert.ok(h.deletes.includes('finiteUsers/u1/finite/commitments'));
  assert.ok(h.deletes.indexOf('finiteUsers/u1/weeks/2026-W42') < h.deletes.indexOf('finiteUsers/u1'), 'weeks go before the account document');
  assert.equal(h.deletes.at(-1), 'finiteUsers/u1');
  assert.equal(h.sync._weeksPending, null); assert.equal(h.sync._commitmentsPending, null, 'queued pushes are dropped');
});
