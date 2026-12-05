process.env.TZ = 'America/Toronto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import * as S from '../public/focus/store.mjs';
import * as W from '../public/focus/week.mjs';
import * as P from '../public/freetime/periods.mjs';

/* The production element runs inside its own browser realm; only the ESM
   plumbing is removed and the real store module is handed in. Time and the
   one-second interval are held by the test. */
const source = readFileSync(new URL('../public/focus/focus.mjs', import.meta.url), 'utf8');
const TZ = 'America/Toronto';
const t = iso => Date.parse(iso);
const NOW = t('2026-10-13T14:00:00-04:00'); // Tuesday
const flush = () => new Promise(r => setImmediate(r));
const FORBIDDEN = /streak|goal|score|target/i;

function browser(tc, { reduced = false, notification = null } = {}) {
  const errors = [], timers = new Map();
  let now = NOW, nextId = 1;
  const vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e));
  const dom = new JSDOM('<!doctype html><html><head><title>Finite</title></head><body></body></html>', { url: 'https://finite.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.__focusDeps = { S, W, P };
  w.eval(readFileSync(new URL('../public/model/format.js', import.meta.url), 'utf8')); // the page loads it before the modules
  const motion = new w.EventTarget(); motion.matches = reduced; w.matchMedia = () => motion;
  w.setInterval = (cb, ms) => { const id = nextId++; timers.set(id, { cb, ms }); return id; };
  w.clearInterval = id => timers.delete(id);
  const timeouts = new Map();
  w.setTimeout = (cb, ms) => { const id = nextId++; timeouts.set(id, { cb, ms }); return id; };
  w.clearTimeout = id => timeouts.delete(id);
  if (notification) w.Notification = notification;
  const code = source.replace(/^import[^\n]*\n/gm, '').replace(/^export\s+/gm, '').replaceAll('import.meta.url', JSON.stringify('https://finite.test/focus/focus.mjs'));
  w.eval(`(()=>{const {S,W,P}=window.__focusDeps;${code}\n})();`);
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const env = {
    w, errors, timers, timeouts, storage, store,
    get now() { return now; }, set now(v) { now = v; },
    advance(ms) { now += ms; for (const { cb } of [...timers.values()]) cb(); },
    mount(view = 'timer', attrs = {}) {
      const el = w.document.createElement('finite-focus');
      el.storage = storage; el.now = () => now;
      el.setAttribute('view', view);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      w.document.body.append(el);
      return el;
    },
    click(el, sel) { const b = el.shadowRoot.querySelector(sel); assert.ok(b, sel + ' is present'); b.click(); return b; },
    q(el, sel) { return el.shadowRoot.querySelector(sel); },
    text(el, sel = '.focus') {
      const node = el.shadowRoot.querySelector(sel); if (!node) return '';
      const walker = w.document.createTreeWalker(node, w.NodeFilter.SHOW_TEXT), parts = [];
      while (walker.nextNode()) parts.push(walker.currentNode.data);
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    },
    seed(identity, sessions) { S.saveLocal(storage, identity, sessions); }
  };
  tc.after(() => { w.document.body.replaceChildren(); try { assert.deepEqual(errors, [], 'the element must not produce browser errors'); } finally { w.close(); } });
  return env;
}

const session = (category, startIso, endIso, extra = {}) => S.makeSession({ category, startedAt: t(startIso), endedAt: t(endIso), tz: TZ, ...extra }, NOW - 1000);

test('the test realm sees the viewer zone the fixtures assume', () => {
  assert.equal(S.localZone(), TZ);
});

test('start, pause, resume and end produce one clock-derived session and restore the page title', t2 => {
  const env = browser(t2), el = env.mount(), changes = [];
  el.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  assert.equal(env.w.document.title, 'Finite');
  assert.match(env.text(el), /Where is this going\?/);
  assert.match(env.text(el), /Nothing recorded yet\. That's allowed\./);
  env.click(el, '[data-category="home"]');
  env.click(el, '[data-planned="50"]');
  assert.equal(env.q(el, '[data-category="home"]').getAttribute('aria-checked'), 'true');
  env.click(el, '[data-action="start"]');
  assert.ok(el.live); assert.equal(el.live.category, 'home'); assert.equal(el.live.plannedMin, 50);
  assert.equal(env.timers.size, 1, 'one display interval');
  assert.equal(env.text(el, '#readout'), '50:00');
  assert.equal(env.w.document.title, '50:00 · Home — Finite');
  env.advance(10 * 60000);
  assert.equal(env.text(el, '#readout'), '40:00');
  assert.equal(env.w.document.title, '40:00 · Home — Finite');
  env.click(el, '[data-action="pause"]');
  assert.notEqual(el.live.pausedAt, null);
  env.advance(5 * 60000);
  assert.equal(env.text(el, '#readout'), '40:00', 'a pause does not count');
  assert.match(env.text(el, '#run-note'), /Paused/);
  env.click(el, '[data-action="resume"]');
  assert.equal(el.live.pauses.length, 1);
  env.advance(20 * 60000);
  assert.equal(env.text(el, '#readout'), '20:00');
  env.click(el, '[data-action="end"]');
  assert.equal(env.timers.size, 0, 'the clock stops while the sheet is open');
  assert.equal(env.text(el, '#sheet-title'), 'Where did this go?');
  assert.match(env.text(el, '#sheet-sum'), /30 min/);
  assert.equal(env.q(el, '[data-end-category="home"]').getAttribute('aria-checked'), 'true');
  const note = env.q(el, '#end-note'); note.value = 'Fixing the back step'; note.dispatchEvent(new env.w.Event('input', { bubbles: true }));
  env.click(el, '.sheet [type="submit"]');
  assert.equal(el.live, null);
  const kept = el.sessions;
  assert.equal(kept.length, 1);
  assert.equal(S.validate(kept[0]), '');
  assert.equal(kept[0].seconds, 30 * 60);
  assert.equal(kept[0].category, 'home');
  assert.equal(kept[0].plannedMin, 50);
  assert.equal(kept[0].note, 'Fixing the back step');
  assert.equal(kept[0].pauses.length, 1);
  assert.equal(kept[0].tz, TZ);
  assert.equal(changes.length, 1);
  assert.equal(JSON.stringify(changes[0].changed), JSON.stringify([kept[0].id]));
  assert.equal(changes[0].sessions.length, 1);
  assert.equal(env.w.document.title, 'Finite');
  assert.equal(S.loadLocal(env.storage, '')[0].id, kept[0].id, 'kept sessions are in local storage');
  assert.equal(S.loadLive(env.storage, ''), null, 'the live record is cleared');
  assert.match(env.text(el, '.today'), /30 min · 1 session/);
  assert.match(env.text(el, '.recent'), /Home.*Fixing the back step/);
});

test('a timer left running for days says so, asks how long it really was, and Keep saves that much ending now', t2 => {
  const env = browser(t2), el = env.mount();
  env.click(el, '[data-category="work"]');
  env.click(el, '[data-action="start"]');
  env.advance(194 * 3600000 + 5 * 60000); // forgotten for eight days: more than one session may hold
  env.click(el, '[data-action="end"]');
  assert.equal(env.text(el, '#sheet-title'), 'This timer was left running.');
  assert.match(env.text(el, '#sheet-sum'), /194 h 05 min.*up to 12 hours.*How long did you actually spend\?/);
  assert.equal(env.text(el, '.sheet [type="submit"]'), 'Keep 30 min', 'starts from the planned length');
  env.click(el, '[data-end-step="0.5"]'); env.click(el, '[data-end-step="0.5"]');
  assert.equal(env.text(el, '.sheet [type="submit"]'), 'Keep 1 h 30 min');
  env.click(el, '.sheet [type="submit"]');
  assert.equal(el.live, null, 'Keep works: the sheet closes and the timer ends');
  const [kept] = el.sessions;
  assert.equal(S.validate(kept), '');
  assert.equal(kept.seconds, 90 * 60);
  assert.equal(kept.endedAt, env.now);
  assert.equal(kept.recording, 'manual');
  assert.equal(kept.category, 'work');
});

test('under a minute asks before keeping, and Discard keeps nothing', t2 => {
  const env = browser(t2), el = env.mount(), changes = [];
  el.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  env.click(el, '[data-action="start"]');
  env.advance(20000);
  env.click(el, '[data-action="end"]');
  assert.equal(env.text(el, '#sheet-title'), 'That was under a minute. Keep it anyway?');
  env.click(el, '[data-action="discard"]');
  assert.equal(el.live, null);
  assert.deepEqual(el.sessions, []);
  assert.equal(changes.length, 0);
  assert.equal(S.loadLive(env.storage, ''), null);
  assert.equal(env.w.document.title, 'Finite');
  // ...but it can be kept when the person says so.
  env.click(el, '[data-action="start"]');
  env.advance(30000);
  env.click(el, '[data-action="end"]');
  env.click(el, '.sheet [type="submit"]');
  assert.equal(el.sessions.length, 1);
  assert.equal(el.sessions[0].seconds, 30);
  assert.equal(changes.length, 1);
});

test('a reload resumes the live timer from storage, where the clock left it', t2 => {
  const env = browser(t2);
  const first = env.mount();
  env.click(first, '[data-action="start"]');
  const id = first.live.id;
  env.advance(3 * 60000);
  first.remove();
  assert.equal(env.timers.size, 0, 'disconnect stops the interval');
  assert.equal(env.w.document.title, 'Finite', 'disconnect restores the title');
  env.advance(2 * 60000); // the tab slept for two minutes
  const second = env.mount();
  assert.ok(second.live);
  assert.equal(second.live.id, id);
  assert.equal(env.text(second, '#readout'), '20:00');
  assert.equal(env.w.document.title, '20:00 · Work — Finite');
  assert.equal(env.timers.size, 1);
  env.click(second, '[data-action="end"]');
  env.click(second, '.sheet [type="submit"]');
  assert.equal(second.sessions[0].seconds, 5 * 60);
  assert.equal(second.sessions[0].id, id);
});

test('a planned length finishing is a quiet visual change; one notification only after Remind me', async t2 => {
  const requests = [], shown = [];
  class Notification { static permission = 'default'; static async requestPermission() { requests.push(1); Notification.permission = 'granted'; return 'granted'; } constructor(title, options) { shown.push({ title, options }); } }
  const env = browser(t2, { notification: Notification }), el = env.mount();
  env.click(el, '[data-action="start"]');
  assert.equal(requests.length, 0, 'permission is never requested on its own');
  env.click(el, '[data-action="remind"]');
  await flush();
  assert.equal(requests.length, 1, 'permission is requested at the tap');
  assert.equal(el.live.remind, true);
  assert.match(env.text(el, '.remind-row'), /You'll be told/);
  env.advance(24 * 60000);
  assert.equal(shown.length, 0);
  assert.equal(env.q(el, '.running').classList.contains('done'), false);
  env.advance(60000);
  assert.equal(env.q(el, '.running').classList.contains('done'), true);
  assert.equal(env.text(el, '#readout'), '00:00');
  assert.match(env.text(el, '#run-note'), /25 minutes, as planned/);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].options.silent, true);
  env.advance(5 * 60000);
  assert.equal(shown.length, 1, 'never a second alarm');
  assert.doesNotMatch(env.text(el), FORBIDDEN);
  // Without a tap there is no notification, and no request.
  env.click(el, '[data-action="end"]'); env.click(el, '[data-action="discard"]');
  env.click(el, '[data-action="start"]');
  env.advance(26 * 60000);
  assert.equal(shown.length, 1);
  assert.equal(requests.length, 1);
});

test('an open-ended timer counts up and never shows a ring to fill', t2 => {
  const env = browser(t2), el = env.mount();
  env.click(el, '[data-planned="0"]');
  env.click(el, '[data-action="start"]');
  assert.equal(el.live.plannedMin, 0);
  env.advance(65 * 60000 + 5000);
  assert.equal(env.text(el, '#readout'), '1:05:05');
  assert.ok(env.q(el, '.running').classList.contains('open'));
  assert.equal(env.q(el, '[data-action="remind"]'), null, 'nothing to remind about');
  assert.match(env.text(el, '#run-note'), /open-ended/);
});

test('recent sessions can change category, take a note and be removed as tombstones, each emitting a change', t2 => {
  const env = browser(t2);
  const a = session('work', '2026-10-13T09:00:00-04:00', '2026-10-13T11:00:00-04:00', { updatedAt: 1000 });
  const b = session('fitness', '2026-10-13T12:00:00-04:00', '2026-10-13T12:45:00-04:00', { note: 'Run by the river' });
  env.seed('', [a, b]);
  const el = env.mount(), changes = [];
  env.w.document.body.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  assert.equal(el.shadowRoot.querySelectorAll('.recent li').length, 2);
  assert.match(env.text(el, '.today'), /2 h 45 min · 2 sessions/);
  // category
  env.click(el, `[data-menu="${a.id}"]`);
  assert.equal(env.q(el, `[data-menu="${a.id}"]`).getAttribute('aria-expanded'), 'true');
  env.click(el, '[data-edit="category"]');
  env.click(el, `[data-set-category="home"][data-id="${a.id}"]`);
  const edited = el.sessions.find(s => s.id === a.id);
  assert.equal(edited.category, 'home');
  assert.ok(edited.updatedAt > a.updatedAt, 'editing bumps updatedAt');
  assert.equal(edited.seconds, a.seconds);
  assert.equal(changes.length, 1); assert.equal(JSON.stringify(changes[0].changed), JSON.stringify([a.id]));
  assert.equal(env.q(el, '.menu'), null, 'the menu closes');
  assert.match(env.text(el, '.legend'), /Home/);
  // note
  env.click(el, `[data-menu="${a.id}"]`); env.click(el, '[data-edit="note"]');
  const input = env.q(el, '#edit-note'); input.value = 'Quarterly letter'; env.click(el, '.note-form [type="submit"]');
  assert.equal(el.sessions.find(s => s.id === a.id).note, 'Quarterly letter');
  assert.equal(changes.length, 2);
  assert.match(env.text(el, '.recent'), /Quarterly letter/);
  // remove
  env.click(el, `[data-menu="${b.id}"]`); env.click(el, '[data-edit="remove"]');
  const gone = el.sessions.find(s => s.id === b.id);
  assert.notEqual(gone.deletedAt, null, 'removed sessions are tombstoned, never deleted');
  assert.equal(el.shadowRoot.querySelectorAll('.recent li').length, 1);
  assert.equal(changes.length, 3); assert.equal(JSON.stringify(changes[2].changed), JSON.stringify([b.id]));
  assert.equal(changes[2].sessions.length, 2, 'the change event carries tombstones for sync');
  assert.match(env.text(el, '.today'), /2 h · 1 session/);
  assert.equal(S.loadLocal(env.storage, '').find(s => s.id === b.id).deletedAt, gone.deletedAt);
});

test('free text is escaped, never markup, and every note and subject reads its own direction', t2 => {
  const env = browser(t2);
  const hostile = 'Siobhán O\'Brien <img src=x onerror="window.__pwned=1">';
  const a = session('quality', '2026-10-13T09:00:00-04:00', '2026-10-13T10:00:00-04:00', { note: hostile });
  const b = session('home', '2026-10-13T11:00:00-04:00', '2026-10-13T11:30:00-04:00', { note: 'שלום עולם 🌿' });
  env.seed('', [a, b]);
  seedSubjects(env, '', [subj('مرحبا', { id: 'ar' }), subj('Siobhán O\'Brien', { id: 'sob' })]);
  const el = env.mount();
  assert.equal(el.shadowRoot.querySelector('img'), null, 'a note never becomes an element');
  assert.equal(env.w.__pwned, undefined);
  const notes = [...el.shadowRoot.querySelectorAll('.rec-note')];
  assert.equal(notes.length, 2);
  for (const n of notes) assert.equal(n.getAttribute('dir'), 'auto');
  assert.ok(notes.some(n => n.textContent === hostile), 'shown exactly as typed');
  env.click(el, `[data-menu="${a.id}"]`); env.click(el, '[data-edit="note"]');
  const input = env.q(el, '#edit-note');
  assert.equal(input.getAttribute('dir'), 'auto'); assert.equal(input.value, hostile);
  el.remove();
  const study = env.mount('study');
  for (const sel of ['#new-subject', '.subject-name']) {
    const nodes = [...study.shadowRoot.querySelectorAll(sel)];
    assert.ok(nodes.length, sel); for (const n of nodes) assert.equal(n.getAttribute('dir'), 'auto', sel);
  }
  assert.deepEqual([...study.shadowRoot.querySelectorAll('.subject-name')].map(n => n.textContent).sort(), ['Siobhán O\'Brien', 'مرحبا'].sort());
});

/* I7 never-again: Remove is one tap, so it must be undoable. A quiet line
   with Undo stays for about six seconds and restores the session exactly
   (same id, times, category, note), live again, with the totals back. */
test('removing a session offers Undo for six seconds and Undo restores it exactly', t2 => {
  const env = browser(t2);
  const a = session('work', '2026-10-13T09:00:00-04:00', '2026-10-13T11:00:00-04:00', { updatedAt: 1000 });
  const b = session('fitness', '2026-10-13T12:00:00-04:00', '2026-10-13T12:45:00-04:00', { note: 'Run by the river' });
  env.seed('', [a, b]);
  const el = env.mount(), changes = [];
  el.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  const before = el.sessions.find(s => s.id === b.id);
  env.click(el, `[data-menu="${b.id}"]`); env.click(el, '[data-edit="remove"]');
  assert.equal(env.q(el, '[role="alertdialog"], dialog'), null, 'no confirm dialog');
  assert.match(env.text(el, '#undo-line'), /^Removed from the record\. Undo$/);
  assert.equal(env.q(el, '[data-action="undo-remove"]'), el.shadowRoot.activeElement, 'Undo takes focus');
  assert.match(env.text(el, '.today'), /2 h · 1 session/);
  assert.equal([...env.timeouts.values()].map(x => x.ms).join(), '6000');
  env.now += 3000;
  env.click(el, '[data-action="undo-remove"]');
  const back = el.sessions.find(s => s.id === b.id);
  assert.equal(back.deletedAt, null, 'live again');
  const strip = x => { const { updatedAt, deletedAt, ...rest } = x; return rest; };
  assert.deepEqual(strip(back), strip(before), 'restored exactly');
  assert.ok(back.updatedAt > before.updatedAt, 'newer than the record it replaces');
  assert.equal(S.loadLocal(env.storage, '').find(s => s.id === b.id).deletedAt, null, 'saved');
  assert.match(env.text(el, '.today'), /2 h 45 min · 2 sessions/);
  assert.equal(el.shadowRoot.querySelectorAll('.recent li').length, 2);
  assert.equal(env.q(el, '#undo-line'), null);
  assert.equal(env.timeouts.size, 0, 'the timer is cleared');
  assert.equal(changes.length, 2); assert.equal(JSON.stringify(changes[1].changed), JSON.stringify([b.id]));
  assert.match(env.text(el, '#announcer'), /Back in the record\./);
  // A merge with the tombstone from another device still keeps the restored copy.
  assert.equal(S.mergeSessions(el.sessions, [S.tombstone(before, NOW + 2000)]).find(s => s.id === b.id).deletedAt, null);

  // After the window a late Undo does nothing, and the timer takes the line away.
  env.click(el, `[data-menu="${b.id}"]`); env.click(el, '[data-edit="remove"]');
  env.now += 6500;
  env.click(el, '[data-action="undo-remove"]');
  assert.notEqual(el.sessions.find(s => s.id === b.id).deletedAt, null, 'a late Undo does not resurrect');
  assert.equal(env.q(el, '#undo-line'), null);
  assert.match(env.text(el, '.today'), /2 h · 1 session/);
  env.click(el, `[data-menu="${a.id}"]`); env.click(el, '[data-edit="remove"]');
  assert.ok(env.q(el, '#undo-line'));
  for (const [id, x] of [...env.timeouts]) { env.timeouts.delete(id); x.cb(); }
  assert.equal(env.q(el, '#undo-line'), null, 'the line goes after six seconds');
});

test('applyRemote merges with newest-wins and does not echo a change event', t2 => {
  const env = browser(t2);
  const a = session('work', '2026-10-13T09:00:00-04:00', '2026-10-13T10:00:00-04:00', { id: 'a', updatedAt: 10 });
  const b = session('family', '2026-10-13T11:00:00-04:00', '2026-10-13T11:30:00-04:00', { id: 'b', updatedAt: 10 });
  env.seed('', [a, b]);
  const el = env.mount(), changes = [];
  el.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  const remoteNewer = { ...a, category: 'friendship', updatedAt: 20 }; // a legacy id from an older device
  const remoteOlder = { ...b, category: 'home', updatedAt: 5 };
  const remoteNew = session('meditation', '2026-10-13T07:00:00-04:00', '2026-10-13T07:20:00-04:00', { id: 'c', updatedAt: 30 });
  const merged = el.applyRemote([remoteNewer, remoteOlder, remoteNew, { id: 'junk', category: 'chores' }]);
  assert.equal(merged.length, 3);
  assert.equal(el.sessions.find(s => s.id === 'a').category, 'quality');
  assert.equal(el.sessions.find(s => s.id === 'b').category, 'quality', 'an older remote copy loses');
  assert.ok(el.sessions.find(s => s.id === 'c'));
  assert.equal(changes.length, 0);
  assert.equal(S.loadLocal(env.storage, '').length, 3, 'the merge is saved locally');
  assert.match(env.text(el, '.legend'), /Quality time/);
  assert.match(env.text(el, '.legend'), /Meditation/);
});

/* Fixtures spread across the day, week, month, half and year. */
function spread(env) {
  const list = [
    session('work', '2026-10-13T09:00:00-04:00', '2026-10-13T11:00:00-04:00'),          // today, 2 h
    session('fitness', '2026-10-13T12:00:00-04:00', '2026-10-13T12:45:00-04:00'),        // today, 45 min
    session('family', '2026-10-12T20:00:00-04:00', '2026-10-12T21:00:00-04:00'),         // Monday, same week
    session('home', '2026-10-02T08:00:00-04:00', '2026-10-02T08:30:00-04:00'),           // same month, earlier week
    session('meditation', '2026-09-03T07:00:00-04:00', '2026-09-03T07:20:00-04:00'),     // same half, earlier month
    session('work', '2026-02-10T09:00:00-05:00', '2026-02-10T12:00:00-05:00'),           // same year, earlier half
    session('friendship', '2025-12-30T18:00:00-05:00', '2025-12-30T20:00:00-05:00')      // last year
  ];
  env.seed('', list);
  return list;
}

test('each of the five views renders its buckets, correct totals, the longest session and one calm sentence', async t2 => {
  const env = browser(t2), list = spread(env);
  const expectTotals = { day: 165 * 60, week: 225 * 60, month: 255 * 60, half: 275 * 60, year: 455 * 60 };
  const nouns = { day: 'hours', week: 'days', month: 'days', half: 'weeks', year: 'months' };
  const titles = { day: 'Tuesday, 13 October', week: '12–18 October', month: 'October 2026', half: 'July – December 2026', year: '2026' };
  for (const view of S.VIEWS) await t2.test(view, () => {
    const el = env.mount(view);
    const r = S.summarize(list, { view, anchor: NOW, tz: TZ });
    assert.equal(r.seconds, expectTotals[view], 'fixture sanity');
    assert.equal(env.text(el, '#period-title'), titles[view]);
    const svg = env.q(el, '.chart svg');
    assert.equal(svg.getAttribute('role'), 'img');
    assert.equal(svg.getAttribute('aria-label'), `Where time went, ${titles[view]}: ${S.formatDuration(r.seconds)} across ${r.buckets.length} ${nouns[view]}.`);
    const table = env.q(el, '.chart table');
    assert.equal(table.querySelectorAll('tbody tr').length, r.buckets.filter(b => b.seconds).length, 'one hidden table row per bucket with time');
    const rects = [...svg.querySelectorAll('rect')];
    assert.equal(rects.length, r.buckets.reduce((n, b) => n + S.CATEGORIES.filter(c => b.totals[c.id]).length, 0), 'one bar segment per category per bucket');
    const labels = [...env.q(el, '.axis-labels').children].map(x => x.textContent);
    assert.equal(labels.length, r.buckets.length, 'one label slot per bucket');
    assert.equal(labels.filter(Boolean).length, Math.ceil(r.buckets.length / { day: 6, week: 1, month: 7, half: 4, year: 1 }[view]));
    assert.equal(labels[0], r.buckets[0].label);
    for (const c of S.CATEGORIES) {
      const row = [...el.shadowRoot.querySelectorAll('.legend li')].find(li => li.textContent.includes(c.label));
      if (r.totals[c.id]) assert.match(row.textContent, new RegExp(S.formatDuration(r.totals[c.id]).replace(/\s/g, '\\s')));
      else assert.equal(row, undefined, c.label + ' has no row when it has no time');
    }
    assert.match(env.text(el, '.totals'), new RegExp('Total ' + S.formatDuration(r.seconds) + ' · ' + r.sessions + ' sessions · Longest ' + S.formatDuration(r.longest.seconds) + ' \\(' + S.categoryById(r.longest.category).label + '\\)'));
    assert.equal(env.text(el, '.sentence'), S.focusSentence(r, NOW));
    assert.equal(env.q(el, `.segments [data-view="${view}"]`).getAttribute('aria-pressed'), 'true');
    assert.equal(env.q(el, '[data-action="today"]').disabled, true);
    el.remove();
  });
  const sentence = env.mount('week');
  assert.equal(env.text(sentence, '.sentence'), "Most of this week's time went to Work — 2 h of 3 h 45 min.");
});

test('previous, next and Today move the period; the segmented control navigates with a cancelable event', t2 => {
  const env = browser(t2); spread(env);
  const el = env.mount('month'), events = [];
  env.w.document.body.addEventListener('finite-focus-navigate', ev => events.push({ detail: ev.detail, bubbles: ev.bubbles, composed: ev.composed, cancelable: ev.cancelable }));
  env.click(el, '[data-shift="-1"]');
  assert.equal(env.text(el, '#period-title'), 'September 2026');
  assert.match(env.text(el, '.legend'), /Meditation/);
  assert.match(env.text(el, '.totals'), /Total 20 min/);
  assert.equal(env.q(el, '[data-action="today"]').disabled, false);
  env.click(el, '[data-shift="-1"]');
  assert.equal(env.text(el, '#period-title'), 'August 2026');
  assert.match(env.text(el), /Nothing recorded yet\. That's allowed\./);
  assert.equal(env.q(el, '.chart'), null);
  env.click(el, '[data-action="today"]');
  assert.equal(env.text(el, '#period-title'), 'October 2026');
  env.click(el, '[data-shift="1"]');
  assert.equal(env.text(el, '#period-title'), 'November 2026');
  env.click(el, '.segments [data-view="year"]');
  assert.equal(events.length, 1);
  assert.equal(JSON.stringify(events[0]), JSON.stringify({ detail: { view: 'year' }, bubbles: true, composed: true, cancelable: true }));
  assert.equal(el.getAttribute('view'), 'year');
  assert.equal(env.text(el, '#period-title'), '2026', 'the anchor carries into the new view');
  env.click(el, '[data-shift="-1"]');
  assert.equal(env.text(el, '#period-title'), '2025');
  assert.match(env.text(el, '.legend'), /Quality time/);
  env.click(el, '.segments [data-view="day"]');
  assert.equal(env.text(el, '#period-title'), 'Wednesday, 1 January 2025');
  // A host that owns routing can cancel and set the attribute itself.
  env.w.document.body.addEventListener('finite-focus-navigate', ev => ev.preventDefault(), { once: true });
  env.click(el, '.segments [data-view="week"]');
  assert.equal(el.getAttribute('view'), 'day');
  el.navigate('nowhere');
  assert.equal(el.getAttribute('view'), 'day');
});

test('IronCade minutes appear as a muted informational line only when the connection is on', t2 => {
  const env = browser(t2); spread(env);
  const external = { days: { '2026-10-12': { fitnessMin: 40, meditationMin: 15 }, '2026-10-13': { fitnessMin: 30 }, '2026-09-01': { fitnessMin: 500 } } };
  const off = env.mount('week'); off.external = external;
  assert.doesNotMatch(env.text(off), /IronCade/);
  off.remove();
  const on = env.mount('week', { ironcade: 'on' }); on.external = external;
  const legend = env.text(on, '.legend');
  assert.match(legend, /Fitness 45 min \+ 1 h 10 min in IronCade/);
  assert.match(legend, /Meditation 0 min \+ 15 min in IronCade/, 'a category with only IronCade time still gets its line');
  assert.match(env.text(on, '.totals'), /Total 3 h 45 min/, 'IronCade minutes never enter the totals');
  on.setAttribute('ironcade', 'off');
  assert.doesNotMatch(env.text(on), /IronCade/);
});

test('no streak, goal, score or target wording appears anywhere, in any state', async t2 => {
  const env = browser(t2); spread(env);
  const check = (el, where) => { assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN, where); };
  for (const view of ['timer', ...S.VIEWS]) { const el = env.mount(view); check(el, view); el.remove(); }
  const el = env.mount();
  env.click(el, '[data-action="start"]'); check(el, 'running');
  env.advance(26 * 60000); check(el, 'done');
  env.click(el, '[data-action="pause"]'); check(el, 'paused');
  env.click(el, '[data-action="end"]'); check(el, 'sheet');
  env.click(el, '.sheet [type="submit"]'); check(el, 'kept');
  env.click(el, `[data-menu="${el.sessions.find(s => s.startedAt === NOW).id}"]`); check(el, 'menu');
  const live = env.mount('week'); check(live, 'week with a live strip');
});

test('Space and Enter on the focused timer start and then end it; Escape backs out of the sheet', t2 => {
  const env = browser(t2), el = env.mount();
  const key = (sel, k) => env.q(el, sel).dispatchEvent(new env.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  assert.equal(env.q(el, '#timer-focus').tabIndex, 0);
  key('#timer-focus', ' ');
  assert.ok(el.live, 'Space starts');
  env.advance(90000);
  key('#timer-focus', 'Enter');
  assert.ok(el.ending, 'Enter ends');
  key('#sheet-title', 'Escape');
  assert.equal(el.ending, null, 'Escape returns to the running timer');
  assert.ok(el.live);
  assert.equal(env.timers.size, 1);
  key('#timer-focus', 'Enter');
  env.click(el, '.sheet [type="submit"]');
  assert.equal(el.sessions.length, 1);
  assert.equal(el.sessions[0].seconds, 90);
  for (const b of el.shadowRoot.querySelectorAll('button')) assert.ok(!b.hasAttribute('tabindex') || b.tabIndex >= 0, 'every control stays reachable');
});

test('identity keys the storage and reduced motion is reflected on the root', t2 => {
  const env = browser(t2);
  env.seed('u1', [session('work', '2026-10-13T09:00:00-04:00', '2026-10-13T10:00:00-04:00')]);
  const el = env.mount('timer', { identity: 'u1', 'reduced-motion': 'true' });
  assert.equal(el.sessions.length, 1);
  assert.ok(env.q(el, '.focus').classList.contains('reduced'));
  el.setAttribute('identity', '');
  assert.equal(el.sessions.length, 0, 'a guest sees no one else’s record');
  el.setAttribute('reduced-motion', 'false');
  assert.equal(env.q(el, '.focus').classList.contains('reduced'), false);
  env.click(el, '[data-action="start"]');
  assert.ok(S.loadLive(env.storage, ''));
  assert.equal(S.loadLive(env.storage, 'u1'), null);
  // A storage that throws never breaks the element.
  const broken = env.mount('timer');
  broken.storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  env.click(broken, '[data-action="start"]');
  assert.ok(broken.live);
});

/* ── Quality time: a block, said rather than timed ─────────────────── */

test('choosing Quality time replaces the lengths and Start with a quick log; Keep makes an ordinary session that syncs and shows in Today so far', t2 => {
  const env = browser(t2), el = env.mount(), changes = [];
  env.w.document.body.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  assert.ok(env.q(el, '[data-action="start"]'), 'Work starts as a timer');
  assert.equal(env.q(el, '.block'), null);
  env.click(el, '[data-category="quality"]');
  assert.equal(env.q(el, '[data-mode="hours"]').getAttribute('aria-pressed'), 'true', 'Quality time opens Add hours');
  assert.equal(env.q(el, '[data-block-category="quality"]').getAttribute('aria-checked'), 'true');
  assert.equal(env.q(el, '[data-action="start"]'), null, 'no Start');
  assert.equal(env.q(el, '[data-planned]'), null, 'no planned length');
  assert.equal(env.text(el, '#block-title'), 'What quality time did you spend?');
  assert.deepEqual([...el.shadowRoot.querySelectorAll('.block .lengths [role="radio"]')].map(b => b.textContent), ['1 h', '2 h', '3 h', '5 h', 'Other']);
  assert.equal(env.q(el, '[data-block-hours="1"]').getAttribute('aria-checked'), 'true');
  assert.equal(env.q(el, '#block-note').placeholder, 'With whom, or what');
  assert.equal(env.q(el, '#block-note').maxLength, 140);
  assert.equal(env.text(el, '.block [type="submit"]'), 'Keep');
  assert.equal(env.q(el, '.stepper'), null, 'no stepper until Other');
  // Space on the group never keeps anything by accident
  env.q(el, '#timer-focus').dispatchEvent(new env.w.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  assert.equal(el.live, null); assert.deepEqual(el.sessions, []);
  // 2 h with the family
  env.click(el, '[data-block-hours="2"]');
  assert.equal(env.q(el, '[data-block-hours="2"]').getAttribute('aria-checked'), 'true');
  assert.equal(env.q(el, '[data-block-hours="1"]').getAttribute('aria-checked'), 'false');
  const note = env.q(el, '#block-note'); note.value = 'Dinner with the family'; note.dispatchEvent(new env.w.Event('input', { bubbles: true }));
  env.click(el, '.block [type="submit"]');
  assert.equal(el.live, null, 'nothing was started');
  assert.equal(el.sessions.length, 1);
  const kept = el.sessions[0];
  assert.equal(S.validate(kept), '');
  assert.equal(kept.category, 'quality'); assert.equal(kept.plannedMin, 0); assert.deepEqual(kept.pauses, []); assert.equal(kept.source, 'finite');
  assert.equal(kept.endedAt, NOW); assert.equal(kept.startedAt, NOW - 2 * 3600000); assert.equal(kept.seconds, 2 * 3600);
  assert.equal(kept.note, 'Dinner with the family'); assert.equal(kept.tz, TZ);
  assert.equal(changes.length, 1);
  assert.equal(JSON.stringify(changes[0].changed), JSON.stringify([kept.id]));
  assert.equal(S.loadLocal(env.storage, '')[0].id, kept.id, 'saved locally');
  assert.equal(env.text(el, '#block-kept'), '2 h of Quality time kept.');
  assert.equal(env.text(el, '#announcer'), '2 h of Quality time kept.');
  assert.doesNotMatch(env.text(el, '#block-kept'), /well done|great|congrat|nice|!/i);
  assert.equal(env.q(el, '[data-block-hours="1"]').getAttribute('aria-checked'), 'true', 'the chips reset');
  assert.equal(env.q(el, '#block-note').value, '', 'the note clears');
  assert.match(env.text(el, '.today'), /2 h · 1 session/);
  assert.match(env.text(el, '.today .legend'), /Quality time 2 h/);
  /* Times come from the one locale helper (model/format.js): the reader's clock, 12- or 24-hour. */
  const clock = ms => env.w.FiniteFormat.time(ms, { timeZone: TZ });
  assert.equal(env.text(el, '.recent').includes('Quality time ' + clock(NOW - 2 * 3600000) + '–' + clock(NOW) + ' Dinner with the family 2 h'), true, env.text(el, '.recent'));
  assert.match(clock(NOW), /^(2:00\sPM|14:00)$/);
  // Other: half-hour steps, up to 12 h
  env.click(el, '[data-block-other]');
  assert.equal(env.q(el, '[data-block-other]').getAttribute('aria-checked'), 'true');
  assert.equal(env.q(el, '#block-kept'), null, 'the quiet line goes once the person moves on');
  assert.equal(env.text(el, '#block-hours'), '1 h');
  env.click(el, '[data-block-step="0.5"]'); env.click(el, '[data-block-step="0.5"]'); env.click(el, '[data-block-step="0.5"]');
  assert.equal(env.text(el, '#block-hours'), '2 h 30 min');
  env.click(el, '[data-block-step="-0.5"]');
  assert.equal(env.text(el, '#block-hours'), '2 h');
  assert.equal(env.q(el, '[data-block-other]').getAttribute('aria-checked'), 'true', 'Other stays chosen even on a round hour');
  for (let i = 0; i < 30; i++) env.click(el, '[data-block-step="0.5"]');
  assert.equal(env.text(el, '#block-hours'), '12 h', 'twelve hours is the ceiling');
  assert.equal(env.q(el, '[data-block-step="0.5"]').disabled, true);
  for (let i = 0; i < 30; i++) env.click(el, '[data-block-step="-0.5"]');
  assert.equal(env.text(el, '#block-hours'), '30 min');
  assert.equal(env.q(el, '[data-block-step="-0.5"]').disabled, true);
  env.click(el, '[data-block-step="0.5"]');
  env.click(el, '.block [type="submit"]');
  assert.equal(el.sessions.length, 2);
  const second = el.sessions.find(s => s.id !== kept.id);
  assert.equal(S.validate(second), ''); assert.equal(second.seconds, 3600); assert.equal(second.note, '');
  assert.equal(env.text(el, '#block-kept'), '1 h of Quality time kept.');
  assert.equal(changes.length, 2);
  // a kept block is edited and removed from Today so far like any session
  env.click(el, `[data-menu="${kept.id}"]`); env.click(el, '[data-edit="note"]');
  env.q(el, '#edit-note').value = 'Dinner, then a walk'; env.click(el, '.note-form [type="submit"]');
  assert.equal(el.sessions.find(s => s.id === kept.id).note, 'Dinner, then a walk');
  env.click(el, `[data-menu="${kept.id}"]`); env.click(el, '[data-edit="category"]'); env.click(el, `[data-set-category="home"][data-id="${kept.id}"]`);
  assert.equal(el.sessions.find(s => s.id === kept.id).category, 'home');
  env.click(el, `[data-menu="${second.id}"]`); env.click(el, '[data-edit="remove"]');
  assert.notEqual(el.sessions.find(s => s.id === second.id).deletedAt, null);
  assert.equal(changes.length, 5);
  // the timer path for every other category is untouched
  env.click(el, '[data-mode="timer"]');
  env.click(el, '[data-category="work"]');
  assert.equal(env.q(el, '.block'), null);
  assert.ok(env.q(el, '[data-action="start"]')); assert.equal(env.q(el, '[data-planned="25"]').getAttribute('aria-checked'), 'true');
  env.click(el, '[data-category="home"]');
  assert.equal(env.q(el, '[data-category="home"]').getAttribute('aria-checked'), 'true');
  assert.ok(env.q(el, '[data-action="start"]'));
  env.click(el, '[data-action="start"]');
  assert.equal(el.live.category, 'home');
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
  for (const b of el.shadowRoot.querySelectorAll('button')) assert.ok(!b.hasAttribute('tabindex') || b.tabIndex >= 0, 'every control stays reachable');
});

test('a kept block takes part in the Time views like any session', t2 => {
  const env = browser(t2), el = env.mount();
  env.click(el, '[data-category="quality"]'); env.click(el, '[data-block-hours="3"]'); env.click(el, '.block [type="submit"]');
  el.navigate('week');
  assert.match(env.text(el, '.legend'), /Quality time 3 h/);
  assert.equal(env.text(el, '.sentence'), "All of this week's time went to Quality time — 3 h.");
  assert.ok([...el.shadowRoot.querySelectorAll('.chart rect')].some(rect => rect.getAttribute('fill') === '#C75179'), 'its bar carries the hue');
  el.navigate('timer');
  assert.ok(env.q(el, '.block'), 'the chosen category is remembered');
  assert.equal(env.q(el, '#block-kept'), null, 'no stale confirmation after a navigation');
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

/* ── IronCade in the timer ──────────────────────────────────────────── */

test('Fitness and Meditation show one calm IronCade line: an offer to connect when off, a muted fact when on', t2 => {
  const env = browser(t2), el = env.mount(), nav = [];
  env.w.document.body.addEventListener('finite-focus-navigate', ev => nav.push({ detail: ev.detail, bubbles: ev.bubbles, composed: ev.composed, cancelable: ev.cancelable }));
  assert.equal(env.q(el, '#ironcade-line'), null, 'Work says nothing about IronCade');
  env.click(el, '[data-category="fitness"]');
  assert.equal(env.text(el, '#ironcade-line'), 'Fitness can be tracked automatically from IronCade. Connect IronCade');
  assert.equal(env.text(el, '[data-action="connect-ironcade"]'), 'Connect IronCade');
  assert.ok(env.q(el, '[data-action="start"]') && env.q(el, '[data-planned="25"]'), 'the timer path is untouched');
  env.click(el, '[data-category="meditation"]');
  assert.equal(env.text(el, '#ironcade-line'), 'Meditation can be tracked automatically from IronCade. Connect IronCade');
  env.click(el, '[data-category="fitness"]');
  env.click(el, '[data-action="connect-ironcade"]');
  assert.equal(JSON.stringify(nav), JSON.stringify([{ detail: { view: 'settings' }, bubbles: true, composed: true, cancelable: true }]));
  assert.equal(el.getAttribute('view'), 'timer', 'the element itself has no Settings view; the host routes');
  assert.equal(el.live, null, 'nothing started');
  env.click(el, '[data-category="home"]');
  assert.equal(env.q(el, '#ironcade-line'), null);
  // Spirituality names GUL, says it is coming, and links nowhere
  env.click(el, '[data-category="spirituality"]');
  assert.equal(env.text(el, '#gul-line'), 'Spirituality can link with GUL. Coming soon.');
  assert.equal(env.q(el, '#gul-line a, #gul-line button'), null, 'no broken link');
  assert.equal(env.q(el, '#ironcade-line'), null);
  env.click(el, '[data-category="quality"]');
  assert.equal(env.q(el, '#ironcade-line'), null);
  assert.equal(env.q(el, '#gul-line'), null);
  // on (Add hours shows the same lines)
  el.setAttribute('ironcade', 'on');
  env.click(el, '[data-block-category="fitness"]');
  assert.equal(env.text(el, '#ironcade-line'), 'Connected to IronCade');
  assert.equal(env.q(el, '[data-action="connect-ironcade"]'), null, 'no button once connected');
  assert.ok(env.q(el, '#ironcade-line').classList.contains('dim'));
  env.click(el, '[data-block-category="meditation"]');
  assert.equal(env.text(el, '#ironcade-line'), 'Connected to IronCade');
  el.setAttribute('ironcade', 'off');
  assert.match(env.text(el, '#ironcade-line'), /Meditation can be tracked automatically from IronCade/);
  assert.equal(nav.length, 1);
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

/* ── Study ──────────────────────────────────────────────────────────── */
const subj =(name, extra = {}) => S.makeSubject(name, NOW - 86400000 * 30, extra);
const seedSubjects = (env, identity, list) => S.saveSubjects(env.storage, identity, list);
const study = (startIso, endIso, extra = {}) => session('study', startIso, endIso, extra);

test('the Study view lists live subjects with this week, all time and last studied; empty state reads plainly', t2 => {
  const env = browser(t2);
  const an = subj('Anatomy', { id: 'an' }), sp = subj('Spanish', { id: 'sp' }), old = { ...subj('Latin', { id: 'la' }), archivedAt: NOW - 5000, updatedAt: NOW - 5000 };
  seedSubjects(env, '', [sp, an, old]);
  env.seed('', [
    study('2026-10-13T09:00:00-04:00', '2026-10-13T10:00:00-04:00', { subjectId: 'an', subject: 'Anatomy' }),
    study('2026-10-08T09:00:00-04:00', '2026-10-08T09:30:00-04:00', { subject: 'anatomy' }),        // last week, by name
    study('2026-09-20T09:00:00-04:00', '2026-09-20T11:00:00-04:00', { subjectId: 'la' }),           // archived subject
    study('2026-10-12T20:00:00-04:00', '2026-10-12T20:20:00-04:00')                                 // unnamed
  ]);
  const el = env.mount('study');
  assert.equal(el.shadowRoot.querySelector('.eyebrow'), null, 'no decorative eyebrow repeats the navigation');
  assert.equal(env.text(el, 'h1'), 'What are you studying?');
  assert.match(env.text(el, '.heading p'), /Add a subject, then press Study\./);
  const cards = [...el.shadowRoot.querySelectorAll('.subjects .subject')];
  assert.deepEqual(cards.map(c => c.querySelector('.subject-name').textContent), ['Anatomy', 'Spanish'], 'live subjects only, by name');
  const card = id => env.text(el, `.subject[data-id="${id}"]`);
  assert.match(card('an'), /This week 1 h All time 1 h 30 min Sessions 2/);
  assert.match(card('an'), /Last studied today/);
  assert.match(card('sp'), /This week 0 min All time 0 min Sessions 0/);
  assert.match(card('sp'), /Not yet/);
  assert.equal(cards[0].querySelector('[data-study="an"]').textContent, 'Study');
  // period toggle
  env.click(el, '[data-study-period="month"]');
  assert.match(env.text(el, '.subject[data-id="an"]'), /This month 1 h 30 min/);
  env.click(el, '[data-study-period="all"]');
  assert.match(env.text(el, '.subject[data-id="an"]'), /All time 1 h 30 min/);
  assert.doesNotMatch(env.text(el, '.subject[data-id="an"]'), /This week/);
  assert.equal(env.q(el, '[data-study-period="all"]').getAttribute('aria-pressed'), 'true');
  // archived under a toggle, with its time
  assert.doesNotMatch(env.text(el, '.subjects'), /Latin/);
  env.click(el, '[data-action="toggle-archived"]');
  assert.match(env.text(el, '.archived-list'), /Latin 2 h Restore/);
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
  el.remove();
  const empty = env.mount('study', { identity: 'nobody' });
  assert.match(env.text(empty), /No subjects yet\. Add one to begin\./);
  assert.ok(env.q(empty, '#new-subject'), 'the add form is there from the start');
});

test('add, rename, archive and restore a subject: each persists and emits a subjects-change; duplicates are refused; nothing is deleted', t2 => {
  const env = browser(t2), el = env.mount('study'), events = [];
  env.w.document.body.addEventListener('finite-focus-subjects-change', ev => events.push({ detail: ev.detail, bubbles: ev.bubbles, composed: ev.composed }));
  const add = name => { const input = env.q(el, '#new-subject'); input.value = name; env.click(el, '.add-subject [type="submit"]'); };
  add('  Anatomy  ');
  assert.equal(el.subjects.length, 1);
  assert.equal(el.subjects[0].name, 'Anatomy');
  assert.equal(S.validateSubject(el.subjects[0]), '');
  assert.equal(events.length, 1);
  assert.ok(events[0].bubbles && events[0].composed);
  assert.equal(events[0].detail.subjects[0].name, 'Anatomy');
  assert.deepEqual(S.loadSubjects(env.storage, '').map(s => s.name), ['Anatomy'], 'saved locally');
  assert.equal(env.q(el, '#new-subject').value, '', 'the form clears');
  add('anatomy');
  assert.equal(el.subjects.length, 1, 'a duplicate is refused case-insensitively');
  assert.equal(events.length, 1);
  assert.equal(env.text(el, '.form-note'), 'You already have that subject.');
  assert.equal(env.q(el, '#new-subject').getAttribute('aria-invalid'), 'true');
  add('   ');
  assert.equal(el.subjects.length, 1);
  add('Spanish');
  assert.equal(el.subjects.length, 2);
  assert.equal(env.q(el, '.form-note'), null, 'the notice clears on success');
  const an = el.subjects.find(s => s.name === 'Anatomy'), sp = el.subjects.find(s => s.name === 'Spanish');
  // rename
  env.click(el, `[data-subject-menu="${an.id}"]`);
  assert.equal(env.q(el, `[data-subject-menu="${an.id}"]`).getAttribute('aria-expanded'), 'true');
  assert.deepEqual([...el.shadowRoot.querySelectorAll('.subject .menu [role="menuitem"]')].map(b => b.textContent), ['Rename', 'Archive']);
  env.click(el, '[data-subject-edit="rename"]');
  const input = env.q(el, '#rename-subject'); assert.equal(input.value, 'Anatomy');
  input.value = 'spanish'; env.click(el, '.rename-subject [type="submit"]');
  assert.equal(el.subjects.find(s => s.id === an.id).name, 'Anatomy', 'renaming onto another live name is refused');
  assert.equal(env.text(el, '.rename-subject .form-note'), 'You already have that subject.');
  env.q(el, '#rename-subject').value = 'Anatomy II'; env.click(el, '.rename-subject [type="submit"]');
  const renamed = el.subjects.find(s => s.id === an.id);
  assert.equal(renamed.name, 'Anatomy II');
  assert.ok(renamed.updatedAt > an.updatedAt);
  assert.equal(events.length, 3);
  assert.equal(env.q(el, '.rename-subject'), null);
  assert.match(env.text(el, `.subject[data-id="${an.id}"] .subject-name`), /Anatomy II/);
  // archive
  env.click(el, `[data-subject-menu="${sp.id}"]`); env.click(el, '[data-subject-edit="archive"]');
  const archived = el.subjects.find(s => s.id === sp.id);
  assert.notEqual(archived.archivedAt, null, 'archived, never deleted');
  assert.equal(el.subjects.length, 2);
  assert.equal(el.shadowRoot.querySelectorAll('.subjects .subject').length, 1);
  assert.equal(events.length, 4);
  assert.equal(S.loadSubjects(env.storage, '').find(s => s.id === sp.id).archivedAt, archived.archivedAt);
  // the name is free again, then restoring is refused while it is taken
  add('Spanish');
  assert.equal(el.subjects.length, 3);
  env.click(el, '[data-action="toggle-archived"]');
  env.click(el, `[data-subject-edit="restore"][data-id="${sp.id}"]`);
  assert.notEqual(el.subjects.find(s => s.id === sp.id).archivedAt, null);
  assert.equal(env.text(el, '.archived .form-note'), 'You already have that subject.');
  // archive the new one, restore the old
  const sp2 = el.subjects.find(s => s.name === 'Spanish' && s.archivedAt === null);
  env.click(el, `[data-subject-menu="${sp2.id}"]`); env.click(el, '[data-subject-edit="archive"]');
  assert.equal(el.shadowRoot.querySelectorAll('.archived-list li').length, 2, 'the archived list stays open');
  env.click(el, `[data-subject-edit="restore"][data-id="${sp.id}"]`);
  assert.equal(el.subjects.find(s => s.id === sp.id).archivedAt, null);
  assert.equal(events.length, 7);
  assert.deepEqual([...el.shadowRoot.querySelectorAll('.subjects .subject-name')].map(h => h.textContent), ['Anatomy II', 'Spanish']);
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('the Study button starts a live timer for that subject with its last planned length and navigates to the timer', t2 => {
  const env = browser(t2);
  const an = subj('Anatomy', { id: 'an' }), sp = subj('Spanish', { id: 'sp', lastPlannedMin: 90 });
  seedSubjects(env, '', [an, sp]);
  const el = env.mount('study'), nav = [], subjectEvents = [];
  env.w.document.body.addEventListener('finite-focus-navigate', ev => nav.push({ detail: ev.detail, cancelable: ev.cancelable }));
  env.w.document.body.addEventListener('finite-focus-subjects-change', ev => subjectEvents.push(ev.detail));
  env.click(el, '[data-study="an"]');
  assert.ok(el.live);
  assert.equal(el.live.category, 'work', 'study is part of Work'); assert.equal(el.live.subject, 'Anatomy'); assert.equal(el.live.subjectId, 'an');
  assert.equal(el.live.plannedMin, 25, 'a subject never used before offers 25');
  assert.equal(JSON.stringify(nav), JSON.stringify([{ detail: { view: 'timer' }, cancelable: true }]));
  assert.equal(el.getAttribute('view'), 'timer');
  assert.equal(env.text(el, '#readout'), '25:00');
  assert.equal(env.text(el, '.cat'), 'Work · Anatomy');
  assert.equal(env.w.document.title, '25:00 · Work · Anatomy — Finite');
  assert.equal(subjectEvents.length, 1, 'using a subject touches it');
  const touched = el.subjects.find(s => s.id === 'an');
  assert.equal(touched.lastPlannedMin, 25); assert.ok(touched.updatedAt > an.updatedAt);
  assert.equal(S.loadLive(env.storage, '').subjectId, 'an', 'the live timer persists with its subject');
  // the host re-mounts on its own route: the running timer survives
  el.remove();
  const again = env.mount('timer');
  assert.equal(again.live.subjectId, 'an');
  env.advance(30 * 60000);
  env.click(again, '[data-action="end"]');
  assert.match(env.text(again, '#sheet-sum'), /30 min .* · Anatomy/);
  assert.equal(env.q(again, '[data-end-subject="an"]').getAttribute('aria-checked'), 'true');
  env.click(again, '.sheet [type="submit"]');
  const kept = again.sessions[0];
  assert.equal(S.validate(kept), ''); assert.equal(kept.category, 'work'); assert.equal(kept.subject, 'Anatomy'); assert.equal(kept.subjectId, 'an'); assert.equal(kept.plannedMin, 25);
  assert.match(env.text(again, '.recent'), /Work · Anatomy/);
  assert.match(env.text(again, '.today .legend'), /Work 30 min Anatomy 30 min/);
  // a subject with a remembered length offers it; a running timer is never replaced
  again.navigate('study');
  env.click(again, '[data-study="sp"]');
  assert.equal(again.live.plannedMin, 90);
  again.navigate('study');
  assert.match(env.text(again, '.live-strip'), /Work · Spanish in progress/);
  env.click(again, '[data-study="an"]');
  assert.equal(again.live.subjectId, 'sp', 'the running session is kept');
  assert.equal(again.getAttribute('view'), 'timer');
  // a host that owns routing can cancel; the timer still runs
  env.click(again, '[data-action="end"]'); env.click(again, '[data-action="discard"]');
  again.navigate('study');
  env.w.document.body.addEventListener('finite-focus-navigate', ev => ev.preventDefault(), { once: true });
  env.click(again, '[data-study="an"]');
  assert.equal(again.getAttribute('view'), 'study');
  assert.ok(again.live && again.live.subjectId === 'an');
  assert.ok(S.loadLive(env.storage, ''));
});

test('in the timer, Work (which holds study) shows a subject row; a subject can be added inline; starting without one is allowed; the end sheet can change it', t2 => {
  const env = browser(t2);
  seedSubjects(env, '', [subj('Anatomy', { id: 'an' }), { ...subj('Latin', { id: 'la' }), archivedAt: 1, updatedAt: 1 }]);
  const el = env.mount(), events = [];
  env.w.document.body.addEventListener('finite-focus-subjects-change', ev => events.push(ev.detail));
  assert.ok(env.q(el, '.subject-row'), 'Work is the default and offers subjects');
  assert.equal(env.q(el, '[data-category="study"]'), null, 'there is no Study chip: study is part of Work');
  env.click(el, '[data-category="home"]');
  assert.equal(env.q(el, '.subject-row'), null, 'no subject row outside Work');
  env.click(el, '[data-category="work"]');
  assert.equal(env.q(el, '[data-category="work"]').getAttribute('aria-checked'), 'true');
  assert.deepEqual([...el.shadowRoot.querySelectorAll('[data-subject]')].map(b => b.textContent), ['No subject', 'Anatomy'], 'live subjects only');
  assert.equal(env.q(el, '[data-subject=""]').getAttribute('aria-checked'), 'true');
  // inline add
  env.click(el, '[data-action="add-subject"]');
  const input = env.q(el, '#new-subject'); input.value = 'Spanish'; env.click(el, '.add-subject [type="submit"]');
  assert.equal(events.length, 1);
  assert.equal(el.subjects.filter(S.isLiveSubject).length, 2);
  assert.equal(env.q(el, '.add-subject'), null, 'the form closes');
  const sp = el.subjects.find(s => s.name === 'Spanish');
  assert.equal(env.q(el, `[data-subject="${sp.id}"]`).getAttribute('aria-checked'), 'true', 'the new subject is chosen');
  assert.equal(el.draft.subjectId, sp.id);
  // without a subject
  env.click(el, '[data-subject=""]');
  env.click(el, '[data-category="home"]');
  assert.equal(env.q(el, '.subject-row'), null);
  env.click(el, '[data-category="work"]');
  env.click(el, '[data-action="start"]');
  assert.equal(el.live.category, 'work'); assert.equal(el.live.subject, ''); assert.equal(el.live.subjectId, '');
  assert.equal(env.text(el, '.cat'), 'Work');
  assert.equal(events.length, 1, 'no subject, nothing touched');
  env.advance(10 * 60000);
  env.click(el, '[data-action="end"]');
  assert.ok(env.q(el, '[data-end-subject]'), 'the end sheet offers the subjects');
  env.click(el, `[data-end-subject="${sp.id}"]`);
  assert.match(env.text(el, '#sheet-sum'), /· Spanish/);
  env.click(el, '[data-end-category="home"]');
  assert.equal(env.q(el, '[data-end-subject]'), null, 'leaving Work hides the subject row');
  env.click(el, '[data-end-category="work"]');
  assert.equal(env.q(el, `[data-end-subject="${sp.id}"]`).getAttribute('aria-checked'), 'true', 'the choice survives');
  env.click(el, '.sheet [type="submit"]');
  assert.equal(el.sessions[0].subject, 'Spanish'); assert.equal(el.sessions[0].subjectId, sp.id);
  // a kept session's subject can change from its menu
  env.click(el, `[data-menu="${el.sessions[0].id}"]`);
  assert.ok([...el.shadowRoot.querySelectorAll('[role="menuitem"]')].some(b => b.textContent === 'Change subject'));
  env.click(el, '[data-edit="subject"]');
  env.click(el, `[data-set-subject="an"]`);
  assert.equal(el.sessions[0].subject, 'Anatomy'); assert.equal(el.sessions[0].subjectId, 'an');
  env.click(el, `[data-menu="${el.sessions[0].id}"]`); env.click(el, '[data-edit="category"]'); env.click(el, `[data-set-category="home"][data-id="${el.sessions[0].id}"]`);
  assert.equal(el.sessions[0].subject, '', 'moving out of Work clears the subject');
  assert.equal(S.validate(el.sessions[0]), '');
  env.click(el, `[data-menu="${el.sessions[0].id}"]`);
  assert.ok(![...el.shadowRoot.querySelectorAll('[role="menuitem"]')].some(b => b.textContent === 'Change subject'));
  // Escape closes the inline add form
  env.click(el, `[data-menu="${el.sessions[0].id}"]`);
  assert.equal(env.q(el, '.menu'), null);
  env.click(el, '[data-category="work"]'); env.click(el, '[data-action="add-subject"]');
  env.q(el, '#new-subject').dispatchEvent(new env.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(env.q(el, '.add-subject'), null);
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('applyRemoteSubjects merges newest-wins, saves, re-renders and does not echo', t2 => {
  const env = browser(t2);
  const an = subj('Anatomy', { id: 'an', updatedAt: 10 }), sp = subj('Spanish', { id: 'sp', updatedAt: 10 });
  seedSubjects(env, '', [an, sp]);
  const el = env.mount('study'), events = [];
  el.addEventListener('finite-focus-subjects-change', ev => events.push(ev.detail));
  const merged = el.applyRemoteSubjects([{ ...an, name: 'Anatomy II', updatedAt: 20 }, { ...sp, name: 'Old', updatedAt: 5 }, subj('Physics', { id: 'ph', updatedAt: 30 }), { id: 'junk' }]);
  assert.deepEqual(merged.map(s => s.name), ['Anatomy II', 'Physics', 'Spanish']);
  assert.equal(events.length, 0);
  assert.deepEqual(S.loadSubjects(env.storage, '').map(s => s.name), ['Anatomy II', 'Physics', 'Spanish']);
  assert.deepEqual([...el.shadowRoot.querySelectorAll('.subject-name')].map(h => h.textContent), ['Anatomy II', 'Physics', 'Spanish']);
  assert.equal(el.subjects.length, 3, 'the getter returns live and archived');
  el.applyRemoteSubjects([{ ...sp, archivedAt: 40, updatedAt: 40 }]);
  assert.equal(el.shadowRoot.querySelectorAll('.subjects .subject').length, 2);
  assert.equal(el.subjects.length, 3);
  // identity keys the subjects, like the sessions
  el.setAttribute('identity', 'u9');
  assert.deepEqual(el.subjects, []);
});

test('Time views read legacy Study as Work, with its hue and a muted by-subject sub-list under its legend row, top five then "+ n more"', t2 => {
  const env = browser(t2);
  const names = ['Anatomy', 'Biology', 'Chemistry', 'Drawing', 'Economics', 'French', 'Geology'];
  seedSubjects(env, '', names.map((n, i) => subj(n, { id: 'S' + i })));
  const list = names.map((n, i) => study(`2026-10-1${i < 7 ? 2 : 3}T0${i + 1}:00:00-04:00`, `2026-10-1${i < 7 ? 2 : 3}T0${i + 1}:${String(10 + i * 5).padStart(2, '0')}:00-04:00`, { subjectId: 'S' + i }));
  list.push(study('2026-10-13T10:00:00-04:00', '2026-10-13T10:30:00-04:00', { subject: 'Piano' })); // no subject record
  list.push(session('home', '2026-10-13T11:00:00-04:00', '2026-10-13T12:00:00-04:00'));
  env.seed('', list);
  const el = env.mount('week');
  const r = S.summarize(list, { view: 'week', anchor: NOW, tz: TZ });
  const studyRow = [...el.shadowRoot.querySelectorAll('.legend > li')].find(li => li.querySelector('.legend-label').textContent === 'Work');
  assert.ok(studyRow, 'legacy Study sessions sit under Work');
  assert.ok(![...el.shadowRoot.querySelectorAll('.legend-label')].some(l => l.textContent === 'Study'));
  assert.match(studyRow.querySelector('.num').textContent, new RegExp(S.formatDuration(r.totals.work).replace(/\s/g, '\\s')));
  const rowsOf = root => [...root.querySelectorAll('.sub > li')].map(li => [...li.childNodes].map(n => n.textContent).join(' '));
  assert.deepEqual(rowsOf(studyRow), ['Geology 40 min', 'French 35 min', 'Economics 30 min', 'Piano 30 min', 'Drawing 25 min', '+ 3 more'], 'most time first, ties by name, five then the rest counted');
  const homeRow = [...el.shadowRoot.querySelectorAll('.legend > li')].find(li => li.querySelector('.legend-label').textContent === 'Home');
  assert.equal(homeRow.querySelector('.sub'), null);
  assert.ok([...el.shadowRoot.querySelectorAll('.chart rect')].some(rect => rect.getAttribute('fill') === '#222BA5'), 'Work bars carry its hue');
  assert.equal(env.text(el, '.sentence'), "Most of this week's time went to Work — 3 h 25 min of 4 h 25 min.");
  // the day view shows only today's subjects
  el.navigate('day');
  assert.deepEqual(rowsOf(el.shadowRoot.querySelector('.legend')), ['Piano 30 min']);
  // a period with no study time has no sub-list
  el.navigate('week'); env.click(el, '[data-shift="-1"]');
  assert.equal(env.q(el, '.legend .sub'), null);
  assert.equal(env.q(el, '.legend'), null, 'nothing recorded that week');
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('no streak, goal, score or target wording in the Study view, in any state', t2 => {
  const env = browser(t2);
  seedSubjects(env, '', [subj('Anatomy', { id: 'an' }), subj('Biology', { id: 'bi' }), { ...subj('Latin', { id: 'la' }), archivedAt: 1, updatedAt: 1 }]);
  env.seed('', [study('2026-10-13T09:00:00-04:00', '2026-10-13T10:00:00-04:00', { subjectId: 'an' })]);
  const el = env.mount('study');
  const check = where => assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN, where);
  check('list');
  env.click(el, '[data-study-period="month"]'); check('month');
  env.click(el, '[data-study-period="all"]'); check('all time');
  env.click(el, '[data-action="toggle-archived"]'); check('archived');
  env.click(el, '[data-subject-menu="an"]'); check('menu');
  env.click(el, '[data-subject-edit="rename"]'); check('rename');
  env.q(el, '#rename-subject').value = 'biology'; env.click(el, '.rename-subject [type="submit"]'); check('duplicate notice');
  assert.equal(env.text(el, '.rename-subject .form-note'), 'You already have that subject.');
  env.click(el, '[data-action="close-subject-menu"]');
  env.click(el, '[data-study="an"]'); check('started');
  for (const b of el.shadowRoot.querySelectorAll('button')) assert.ok(!b.hasAttribute('tabindex') || b.tabIndex >= 0, 'every control stays reachable');
});

/* ── Log: Add hours, and free hours in the Time views ───────────────── */

test('Add hours keeps hours lived without a timer, in any bucket', t2 => {
  const env = browser(t2), el = env.mount(), changes = [];
  env.w.document.body.addEventListener('finite-focus-change', ev => changes.push(ev.detail));
  assert.deepEqual([...el.shadowRoot.querySelectorAll('.modes button')].map(b => b.textContent), ['Timer', 'Add hours']);
  env.click(el, '[data-mode="hours"]');
  assert.equal(env.q(el, '[data-action="start"]'), null, 'no Start in Add hours');
  assert.equal(env.q(el, '[data-block-category="work"]').getAttribute('aria-checked'), 'true', 'the chosen bucket carries over');
  env.click(el, '[data-block-category="fitness"]');
  assert.equal(env.text(el, '#block-title'), 'How many hours of fitness?');
  assert.equal(env.q(el, '#block-note').placeholder, 'One line, if you like');
  assert.match(env.text(el, '#ironcade-line'), /Fitness can be tracked automatically from IronCade/);
  env.click(el, '[data-block-hours="3"]');
  env.click(el, '.block [type="submit"]');
  assert.equal(el.sessions.length, 1);
  const s = el.sessions[0];
  assert.equal(S.validate(s), ''); assert.equal(s.category, 'fitness'); assert.equal(s.seconds, 3 * 3600); assert.equal(s.endedAt, NOW);
  assert.equal(changes.length, 1);
  assert.equal(env.text(el, '#block-kept'), '3 h of Fitness kept.');
  env.click(el, '[data-mode="timer"]');
  assert.equal(env.q(el, '[data-category="fitness"]').getAttribute('aria-checked'), 'true', 'back on the timer with the same bucket');
  assert.ok(env.q(el, '[data-action="start"]'));
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('Time views show free hours from committed time, intended against lived, with only chosen work in the budget', t2 => {
  const env = browser(t2);
  W.saveCommitments(env.storage, '', W.makeCommitments({ workHours: 40, sleepHours: 8, otherHours: 10 }, NOW - 5000));
  const wk = W.weekId(NOW, TZ);
  W.saveWeeks(env.storage, '', [W.makeWeek({ weekId: wk, tz: TZ, commitments: { workHours: 40, sleepHours: 8, otherHours: 10 }, estimate: { work: 46, quality: 10 } }, NOW - 4000)]);
  const el = env.mount('week');
  assert.equal(env.text(el, '#free-total'), 'About 62 free hours. Just living: 46 h.', '168 − 56 − 40 − 10 = 62; 62 − 6 chosen work − 10 = 46');
  const rows = [...el.shadowRoot.querySelectorAll('.free-table tbody tr')].map(r => [...r.children].map(c => c.textContent.trim()).join(' '));
  assert.equal(rows.length, 6);
  assert.equal(rows[0], 'Chosen work 10 h 6 h', 'balanced: 62 / 6 each intended; only 6 of 46 work hours are chosen');
  assert.equal(rows[2], 'Quality time 10 h 10 h');
  el.navigate('day');
  assert.equal(env.q(el, '.free'), null, 'a day has no free-hour budget');
  el.navigate('month');
  assert.match(env.text(el, '#free-total'), /^About \d+ free hours across \d weeks\./);
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('cloud refresh preserves the actual note editor and its unsaved draft', t2 => {
  const env = browser(t2), el = env.mount();
  env.click(el, '[data-action="add-subject"]');
  const input = env.q(el, '#new-subject');
  input.focus(); input.value = 'Unsubmitted subject';
  el.applyRemote([]); el.applyRemoteSubjects([]);
  assert.equal(el.shadowRoot.activeElement, input);
  assert.equal(env.q(el, '#new-subject'), input);
  assert.equal(input.value, 'Unsubmitted subject');
  input.blur(); el.backgroundRender();
  assert.equal(env.q(el, '#new-subject'), input, 'draft survives a pause outside the editor');
});

test('a service-worker update leaves the open form alone until Reload is tapped', t2 => {
  const env = browser(t2), sw = new env.w.EventTarget();
  sw.controller = {}; sw.register = async () => ({ update: async () => {} });
  Object.defineProperty(env.w.navigator, 'serviceWorker', { value: sw });
  const input = env.w.document.createElement('input'); env.w.document.body.append(input);
  input.focus(); input.value = 'Unfinished note';
  env.w.eval(readFileSync(new URL('../public/pwa.js', import.meta.url), 'utf8'));
  sw.dispatchEvent(new env.w.Event('controllerchange'));
  assert.equal(env.w.document.activeElement, input);
  assert.equal(input.value, 'Unfinished note');
  assert.match(env.w.document.querySelector('.finite-update-notice').textContent, /Save your work/);
  assert.equal(env.w.document.querySelector('.finite-update-notice button').textContent, 'Reload');
  sw.dispatchEvent(new env.w.Event('controllerchange'));
  assert.equal(env.w.document.querySelectorAll('.finite-update-notice').length, 1);
});
