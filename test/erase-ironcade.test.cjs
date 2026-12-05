/* Delete everything takes IronCade's copies back. Sessions shared with
   IronCade (ironcade.state 'sent') are tombstoned before the focus
   collection is removed, so the bridge's tombstone path runs while the
   account still exists; the erase waits, bounded, for the bridge to mark
   them 'off'. The bridge side (including the hard-delete fallback) is
   tested in functions/test/ironcade-bridge.test.js (npm run test:functions, run by CI).
   Firebase is faked; sync.js is loaded the way sync-weeks.test.cjs does. */
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const source = fs.readFileSync('public/cloud/sync.js', 'utf8');

function fixture(bridge) {
  const docs = new Map(), log = [];
  const context = { console: { warn() {} }, setTimeout: fn => { setImmediate(fn); return 1; }, clearTimeout: () => {}, navigator: { onLine: true },
    crypto: { randomUUID: () => 'id' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, Date, JSON, Math, Object, Array, Number, isFinite, Promise };
  vm.createContext(context); vm.runInContext(source, context);
  const sync = context.FiniteSync;
  sync._fb = { db: {}, fs: {
    doc: (_db, ...p) => p.join('/'), collection: (_db, ...p) => p.join('/'),
    onSnapshot: () => () => {},
    setDoc: async (p, data, options) => {
      log.push(['set', p, JSON.parse(JSON.stringify(data))]);
      docs.set(p, options && options.merge ? Object.assign({}, docs.get(p), data) : Object.assign({}, data));
      if (bridge) bridge(p, docs);
    },
    getDoc: async p => ({ exists: () => docs.has(p), data: () => docs.get(p) }),
    getDocs: async p => ({ docs: [...docs.keys()].filter(k => k.startsWith(p + '/')).map(ref => ({ ref, data: () => docs.get(ref) })) }),
    deleteDoc: async p => { log.push(['delete', p]); docs.delete(p); }
  } };
  sync.user = { uid: 'u1', delete: async () => { log.push(['auth-delete']); }, getIdTokenResult: async () => ({ authTime: new Date().toUTCString() }), providerData: [{ providerId: 'google.com' }] };
  sync.approved = true;
  return { sync, docs, log };
}
const NOW = Date.parse('2026-10-21T15:00:00Z');
const session = (id, over) => Object.assign({ id, category: 'fitness', startedAt: NOW - 3600000, endedAt: NOW - 900000, pauses: [], seconds: 2700, plannedMin: 50,
  note: 'hills', tz: 'America/Toronto', source: 'finite', ironcade: { state: 'off' }, updatedAt: NOW - 900000, deletedAt: null }, over || {});

test('erase tombstones shared sessions before deleting the collection, and waits for the bridge', async () => {
  /* the bridge, simulated: a tombstoned 'sent' session is taken back and marked off */
  const h = fixture((p, docs) => {
    const d = docs.get(p);
    if (p.includes('/focus/') && d && d.deletedAt != null && d.ironcade && d.ironcade.state === 'sent')
      setImmediate(() => docs.set(p, Object.assign({}, docs.get(p), { ironcade: { state: 'off', at: NOW } })));
  });
  h.docs.set('finiteUsers/u1/focus/s1', session('s1', { ironcade: { state: 'sent', at: NOW - 100 } }));
  h.docs.set('finiteUsers/u1/focus/s2', session('s2', { category: 'meditation', ironcade: { state: 'sent', at: NOW - 100 }, deletedAt: NOW - 50 }));
  h.docs.set('finiteUsers/u1/focus/s3', session('s3', { category: 'work' }));
  h.docs.set('finiteUsers/u1', {});
  const r = await h.sync.deleteAccountAndCloudData(() => {});
  assert.equal(r.ok, true);
  assert.equal(r.removed.focus, 3);
  const at = (kind, p) => h.log.findIndex(e => e[0] === kind && e[1] === p);
  for (const id of ['s1', 's2']) {
    const tomb = at('set', 'finiteUsers/u1/focus/' + id), gone = at('delete', 'finiteUsers/u1/focus/' + id);
    assert.ok(tomb !== -1, id + ' is tombstoned'); assert.ok(tomb < gone, id + ' is tombstoned before it is removed');
  }
  assert.equal(h.log.find(e => e[1] === 'finiteUsers/u1/focus/s1')[2].deletedAt > 0, true);
  assert.equal(h.log.find(e => e[1] === 'finiteUsers/u1/focus/s2')[2].deletedAt, NOW - 50, 'an existing tombstone keeps its time');
  assert.equal(at('set', 'finiteUsers/u1/focus/s3'), -1, 'an unshared session is not touched before the erase');
  const lastTomb = Math.max(at('set', 'finiteUsers/u1/focus/s1'), at('set', 'finiteUsers/u1/focus/s2'));
  assert.ok(lastTomb < h.log.findIndex(e => e[0] === 'auth-delete'), 'all of it before Auth goes');
  assert.equal(h.log.at(-1)[0], 'auth-delete');
});

test('the wait is bounded: a bridge that never answers does not hold the erase', async () => {
  const h = fixture(null);
  h.sync._takeBackWaitMs = 30;
  h.docs.set('finiteUsers/u1/focus/s1', session('s1', { ironcade: { state: 'sent', at: NOW - 100 } }));
  const started = Date.now();
  const r = await h.sync.deleteAccountAndCloudData(() => {});
  assert.equal(r.ok, true);
  assert.equal(h.docs.has('finiteUsers/u1/focus/s1'), false, 'the erase still removes it (the bridge\'s hard-delete path takes over)');
  assert.ok(Date.now() - started < 5000);
});

test('no shared sessions: nothing is written before the erase', async () => {
  const h = fixture(null);
  h.docs.set('finiteUsers/u1/focus/s1', session('s1'));
  const r = await h.sync.deleteAccountAndCloudData(() => {});
  assert.equal(r.ok, true);
  assert.equal(h.log.filter(e => e[0] === 'set').length, 0);
});

test('CI runs the IronCade bridge suite (functions/test), where the hard-delete take-back is tested', () => {
  const wf = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
  assert.match(wf, /run: npm run -s test:functions/);
  assert.match(JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts['test:functions'], /functions\/test\/\*\.test\.js/);
  const bridgeTests = fs.readFileSync('functions/test/ironcade-bridge.test.js', 'utf8');
  assert.match(bridgeTests, /a sent session that is hard-deleted is taken back/);
});
