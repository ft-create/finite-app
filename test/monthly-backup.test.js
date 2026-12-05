'use strict';
/* EXP-20 -- Finite monthly backup: one month-labelled file, the same card
   a dated JSON card. Drives the real component methods lifted
   from public/index.html. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const HTML = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
/* The shell's one locale helper, as the page loads it before the app script. */
const FiniteFormat = require('../public/model/format.js');

function method(name) {
  const re = new RegExp('\\n[ \\t]*' + name + '\\(([^)]*)\\)\\{');
  const m = re.exec(HTML);
  if (!m) throw new Error('missing method ' + name);
  let k = m.index + m[0].length - 1, d = 0;
  for (; k < HTML.length; k++) {
    if (HTML[k] === '{') d++;
    else if (HTML[k] === '}' && --d === 0) break;
  }
  return 'function ' + name + '(' + m[1] + ')' + HTML.slice(m.index + m[0].length - 1, k + 1);
}

function mount(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!doctype html><body></body>');
  const store = new Map();
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { if (opts.brokenStore) throw new Error('blocked'); store.set(k, String(v)); } };
  const downloads = [];
  const document = dom.window.document;
  const origCreate = document.createElement.bind(document);
  document.createElement = (tag) => {
    const el = origCreate(tag);
    if (tag === 'a') el.click = () => { if (opts.clickFails) throw new Error('no downloads'); downloads.push(el.download); };
    return el;
  };
  const blobs = [];
  const URLx = { createObjectURL: (b) => { blobs.push(b); return 'blob:x'; }, revokeObjectURL: () => {} };
  const FS = { SCHEMA_VERSION: 7, touchedFields: () => ['birthDate'] };
  const names = ['backupMonth', 'backupMonthLabel', 'backupKey', 'lastBackup', 'backupRow', 'saveMonthlyBackup', 'exportData', 'localFocusSessions'];
  const body = names.map(method).join('\n') + '\nreturn {' + names.join(',') + '};';
  // eslint-disable-next-line no-new-func
  const fns = new Function('localStorage', 'document', 'Blob', 'URL', 'FS', 'FiniteFormat', body)(localStorage, document, Blob, URLx, FS, FiniteFormat);
  const toasts = [];
  const c = {
    state: { identity: opts.identity === undefined ? 'uid-f' : opts.identity, meta: { onboarding: {} }, form: { birthDate: 'x' }, reflections: [],
      paused: false, density: 'medium', scenario: null, zoom: 1, vis: {} },
    setState(p) { Object.assign(this.state, p); },
    showToast(m) { toasts.push(m); }
  };
  names.forEach((n) => { c[n] = fns[n].bind(c); });
  return { c, downloads, toasts, store, blobs };
}

test('the row names the month and says it is not saved yet', () => {
  const { c } = mount();
  const row = c.backupRow(new Date(2026, 8, 29));
  assert.equal(row.label, 'Monthly backup · September 2026');
  assert.equal(row.value, 'Not saved yet');
  assert.equal(typeof row.onClick, 'function');
});

test('saving writes Finite-backup-YYYY-MM.json with the month inside, then the row says Saved', async () => {
  const { c, downloads, toasts, blobs } = mount();
  const month = c.backupMonth();
  c.saveMonthlyBackup();
  assert.deepEqual(downloads, ['Finite-backup-' + month + '.json']);
  const o = JSON.parse(await blobs[0].text());
  assert.equal(o.app, 'Finite');
  assert.equal(o.kind, 'monthly-backup');
  assert.equal(o.backupMonth, month);
  assert.equal(o.dataSchemaVersion, 7);
  assert.ok(o.data && o.data.form);
  assert.match(toasts[0], /backup was saved: Finite-backup-/);
  assert.match(c.backupRow().value, /^Saved /);
});

test('last month’s backup brings the reminder back', () => {
  const { c, store } = mount();
  store.set('finite.lastBackup.uid-f', JSON.stringify({ month: '2026-08', at: '2026-08-30T12:00:00.000Z' }));
  assert.equal(c.backupRow(new Date(2026, 8, 29)).value, 'Not saved this month');
  assert.equal(c.backupRow(new Date(2026, 7, 31)).value.startsWith('Saved '), true);
});

test('remembered per account; signed out it is this device', () => {
  const a = mount();
  a.c.saveMonthlyBackup();
  assert.ok(a.store.has('finite.lastBackup.uid-f'));
  const b = mount({ identity: null });
  b.c.saveMonthlyBackup();
  assert.ok(b.store.has('finite.lastBackup.device'));
});

test('a failed save is never remembered as a backup', () => {
  const { c, store, toasts } = mount({ clickFails: true });
  c.saveMonthlyBackup();
  assert.equal(store.size, 0);
  assert.match(toasts[0], /could not create the file/);
});

test('blocked storage still saves the file', () => {
  const { c, downloads } = mount({ brokenStore: true });
  c.saveMonthlyBackup();
  assert.equal(downloads.length, 1);
  assert.equal(c.lastBackup(), null);
});

test('the ordinary export is unchanged', () => {
  const { c, downloads, toasts } = mount();
  assert.equal(c.exportData(), true);
  assert.match(downloads[0], /^finite-data-\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(toasts[0], 'A local JSON export was created.');
});

test('the export carries live weeks and committed time from this device', async () => {
  const { c, store, blobs } = mount();
  const w = (id, deletedAt) => ({ weekId: id, tz: 'UTC', intention: { mode: 'balanced', lean: null, hours: {} }, estimate: { home: 2 },
    commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5 }, closedAt: null, updatedAt: 1, deletedAt });
  store.set('finite.focus.uid_uid-f.weeks', JSON.stringify({ version: 1, weeks: [w('2026-W41', null), w('2026-W40', 5)] }));
  store.set('finite.focus.uid_uid-f.commitments', JSON.stringify({ version: 1, commitments: { workHours: 35, sleepHours: 8, otherHours: 2, updatedAt: 3 } }));
  assert.equal(c.exportData(), true);
  const o = JSON.parse(await blobs[0].text());
  assert.deepEqual(o.data.weeks.map(x => x.weekId), ['2026-W41'], 'tombstoned weeks stay out, like sessions');
  assert.equal(o.data.commitments.workHours, 35);
  const empty = mount({ identity: null });
  empty.c.exportData();
  const e = JSON.parse(await empty.blobs[0].text());
  assert.deepEqual(e.data.weeks, []); assert.equal(e.data.commitments, null);
});

test('the row sits first under Privacy and data', () => {
  assert.ok(HTML.indexOf('this.backupRow(),') > -1);
  assert.ok(HTML.indexOf('this.backupRow(),') < HTML.indexOf("{label:'Export data',value:'JSON'"));
});
