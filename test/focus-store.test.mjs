import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/focus/store.mjs';

const TZ = 'America/Toronto';
const t = (iso) => Date.parse(iso);

test('a session is clock-derived: pauses come off, seconds match the timestamps', () => {
  const s = S.makeSession({ category: 'work', startedAt: t('2026-10-13T14:00:00Z'), endedAt: t('2026-10-13T15:00:00Z'), pauses: [{ at: t('2026-10-13T14:20:00Z'), until: t('2026-10-13T14:25:00Z') }], plannedMin: 50, note: '  two\nlines  ', tz: TZ });
  assert.equal(s.seconds, 55 * 60);
  assert.equal(s.note, 'two lines');
  assert.equal(S.validate(s), '');
  assert.equal(S.validate({ ...s, seconds: s.seconds + 1 }), 'seconds do not match times');
  assert.equal(S.validate({ ...s, category: 'chores' }), 'unknown category');
});

test('there are six buckets, in the spec order, with hue, initial and connection flags', () => {
  assert.deepEqual(S.CATEGORY_IDS, ['work', 'home', 'quality', 'fitness', 'meditation', 'spirituality']);
  assert.equal(S.BUCKET_IDS, S.CATEGORY_IDS);
  assert.deepEqual(S.CATEGORIES.map(c => c.hue), ['#222BA5', '#7A5536', '#C75179', '#C6CF2F', '#FFFFFF', '#6EA353']);
  assert.deepEqual(S.CATEGORIES.map(c => c.initial).join(''), 'WHQFMS');
  assert.deepEqual(S.CATEGORIES.filter(c => c.ironcade).map(c => c.id), ['fitness', 'meditation']);
  assert.deepEqual(S.CATEGORIES.filter(c => c.gul).map(c => c.id), ['spirituality']);
  assert.deepEqual(S.categoryById('spirituality'), { id: 'spirituality', label: 'Spirituality', hue: '#6EA353', initial: 'S', ironcade: false, gul: true });
  /* Friendship and Family were merged into Quality time; Study is part of Work. */
  assert.equal(S.canonicalCategory('friendship'), 'quality');
  assert.equal(S.canonicalCategory('family'), 'quality');
  assert.equal(S.canonicalCategory('study'), 'work');
  assert.equal(S.canonicalCategory('constructor'), 'constructor');
  assert.equal(S.categoryById('family').label, 'Quality time');
  assert.equal(S.categoryById('study').id, 'work', 'a legacy Study id reads as Work');
  assert.equal(S.SUBJECT_CATEGORY, 'work');
  assert.ok(S.takesSubject('work') && S.takesSubject('study') && !S.takesSubject('home'));
  assert.ok(Object.isFrozen(S.CATEGORIES[0]));
  assert.equal(S.MAX_SUBJECT, 60);
});

test('migration: a legacy Study session is read as Work and keeps its subject', () => {
  const legacy = { id: 'old-study', category: 'study', startedAt: 1000000, endedAt: 1000000 + 1800000, pauses: [], seconds: 1800, plannedMin: 25,
    note: '', subject: 'Anatomy', subjectId: 'an', tz: TZ, source: 'finite', ironcade: { state: 'off' }, updatedAt: 10, deletedAt: null };
  assert.equal(S.validate(legacy), 'unknown category', 'raw legacy ids are canonicalised before validation, as with friendship');
  const [read] = S.mergeSessions([legacy]);
  assert.equal(read.category, 'work'); assert.equal(read.subject, 'Anatomy'); assert.equal(read.subjectId, 'an'); assert.equal(S.validate(read), '');
  assert.equal(S.sessionLabel(read), 'Work · Anatomy');
  assert.equal(S.sessionLabel(legacy), 'Work · Anatomy');
  assert.equal(S.subjectOf(legacy, [S.makeSubject('Anatomy', 1, { id: 'an' })]).id, 'an');
  const sum = S.summarize([legacy], { view: 'day', anchor: 1000000, tz: 'UTC' });
  assert.equal(sum.totals.work, 1800, 'summaries count a raw legacy session under Work');
  assert.equal(sum.totals.study, undefined);
  const made = S.makeSession({ category: 'study', subject: 'Spanish', startedAt: 1000000, endedAt: 1600000, tz: TZ });
  assert.equal(made.category, 'work'); assert.equal(made.subject, 'Spanish');
  const spirit = S.makeSession({ category: 'spirituality', startedAt: 1000000, endedAt: 1600000, tz: TZ });
  assert.equal(S.validate(spirit), '');
  assert.throws(() => S.makeSession({ category: 'spirituality', subject: 'Prayer', startedAt: 1000000, endedAt: 1600000, tz: TZ }), /subject outside work/);
});

test('merge: newest wins, a tombstone never resurrects', () => {
  const base = S.makeSession({ id: 'a', category: 'family', startedAt: 1000000, endedAt: 1000000 + 600000, tz: TZ, updatedAt: 10 });
  const edited = { ...base, category: 'work', updatedAt: 20 };
  const gone = S.tombstone(base, 20);
  const merged = S.mergeSessions([base], [gone], [edited]);
  assert.equal(merged.length, 1);
  assert.notEqual(merged[0].deletedAt, null);
  assert.equal(S.mergeSessions([edited], [base])[0].category, 'work');
  assert.equal(base.category, 'quality', 'a legacy family session is stored as Quality time');
});

test('local persistence round-trips and ignores garbage', () => {
  const store = new Map(); const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const s = S.makeSession({ category: 'meditation', startedAt: 5000000, endedAt: 5000000 + 1200000, tz: TZ });
  assert.ok(S.saveLocal(storage, 'u1', [s]).ok);
  assert.equal(S.loadLocal(storage, 'u1')[0].id, s.id);
  assert.deepEqual(S.loadLocal(storage, 'u2'), []);
  storage.setItem(S.storageKey('u3'), '{not json');
  assert.deepEqual(S.loadLocal(storage, 'u3'), []);
});

test('periods and buckets follow the civil calendar in the zone, across DST', () => {
  // 1 Nov 2026 is the DST fall-back in Toronto: that day has 25 hours.
  const anchor = t('2026-11-01T17:00:00Z');
  const day = S.periodFor('day', anchor, TZ);
  assert.equal((day.end - day.start) / 3600000, 25);
  const week = S.periodFor('week', anchor, TZ);
  assert.equal(S.dayKey(week.start, TZ), '2026-10-26'); // Monday
  assert.equal(S.bucketsFor('week', week, TZ).map(b => b.label).join(' '), 'Mon Tue Wed Thu Fri Sat Sun');
  const half = S.periodFor('half', anchor, TZ);
  assert.equal(S.dayKey(half.start, TZ), '2026-07-01');
  assert.equal(S.bucketsFor('year', S.periodFor('year', anchor, TZ), TZ).length, 12);
  assert.equal(S.dayKey(S.shiftPeriod('month', anchor, TZ, -1), TZ), '2026-10-01');
});

test('summarize counts only the part of a session inside the period, per category', () => {
  const s1 = S.makeSession({ category: 'work', startedAt: t('2026-10-13T23:30:00-04:00'), endedAt: t('2026-10-14T00:30:00-04:00'), tz: TZ });
  const s2 = S.makeSession({ category: 'fitness', startedAt: t('2026-10-13T09:00:00-04:00'), endedAt: t('2026-10-13T09:45:00-04:00'), tz: TZ });
  const gone = S.tombstone(S.makeSession({ category: 'work', startedAt: t('2026-10-13T10:00:00-04:00'), endedAt: t('2026-10-13T12:00:00-04:00'), tz: TZ }));
  const r = S.summarize([s1, s2, gone], { view: 'day', anchor: t('2026-10-13T12:00:00-04:00'), tz: TZ });
  assert.equal(r.totals.work, 30 * 60);
  assert.equal(r.totals.fitness, 45 * 60);
  assert.equal(r.seconds, 75 * 60);
  assert.equal(r.sessions, 2);
  assert.equal(r.top, 'fitness');
  assert.equal(r.buckets[9].totals.fitness, 45 * 60);
  assert.equal(r.buckets[23].totals.work, 30 * 60);
  assert.equal(r.longest.category, 'work');
});

test('the clock readout is mm:ss, growing to h:mm:ss, never negative', () => {
  assert.equal(S.formatClock(25 * 60), '25:00');
  assert.equal(S.formatClock(5), '00:05');
  assert.equal(S.formatClock(3900), '1:05:00');
  assert.equal(S.formatClock(-4), '00:00');
});

test('period titles read like a calendar, in the zone', () => {
  const now = t('2026-10-13T16:00:00-04:00');
  const title = (view, anchor) => S.periodTitle(view, S.periodFor(view, anchor, TZ), TZ, now);
  assert.equal(title('day', now), 'Tuesday, 13 October');
  assert.equal(title('day', t('2025-03-01T12:00:00-05:00')), 'Saturday, 1 March 2025');
  assert.equal(title('week', now), '12–18 October');
  assert.equal(title('week', t('2026-09-30T12:00:00-04:00')), '28 September – 4 October');
  assert.equal(title('week', t('2025-12-31T12:00:00-05:00')), '29 December 2025 – 4 January 2026');
  assert.equal(title('month', now), 'October 2026');
  assert.equal(title('half', now), 'July – December 2026');
  assert.equal(title('half', t('2026-02-01T12:00:00-05:00')), 'January – June 2026');
  assert.equal(title('year', now), '2026');
});

test('the sentence names where most time went and nothing it owes', () => {
  const now = t('2026-10-13T16:00:00-04:00');
  const a = S.makeSession({ category: 'work', startedAt: t('2026-10-13T09:00:00-04:00'), endedAt: t('2026-10-13T11:00:00-04:00'), tz: TZ });
  const b = S.makeSession({ category: 'family', startedAt: t('2026-10-13T12:00:00-04:00'), endedAt: t('2026-10-13T12:30:00-04:00'), tz: TZ });
  const week = S.summarize([a, b], { view: 'week', anchor: now, tz: TZ });
  assert.equal(S.focusSentence(week, now), "Most of this week's time went to Work — 2 h of 2 h 30 min.");
  assert.equal(S.focusSentence(S.summarize([a], { view: 'day', anchor: now, tz: TZ }), now), "All of today's time went to Work — 2 h.");
  assert.equal(S.focusSentence(S.summarize([a], { view: 'month', anchor: t('2026-08-01T12:00:00-04:00'), tz: TZ }), now), "Nothing recorded yet. That's allowed.");
  assert.doesNotMatch(S.focusSentence(week, now), /streak|goal|score|target/i);
});

test('a live timer is derived from the clock, including an open pause, and round-trips storage', () => {
  const store = new Map(); const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const start = t('2026-10-13T14:00:00Z');
  const live = { id: 'live-1', category: 'work', subject: '', subjectId: '', startedAt: start, plannedMin: 25, pauses: [{ at: start + 60000, until: start + 120000 }], pausedAt: start + 600000, tz: TZ, remind: false, notified: false };
  const st = S.liveState(live, start + 660000);
  assert.equal(st.focused, 9 * 60, 'the open pause is not counted');
  assert.equal(st.remaining, 16 * 60);
  assert.equal(st.paused, true);
  assert.equal(st.done, false);
  assert.ok(S.saveLive(storage, 'u1', live).ok);
  assert.deepEqual(S.loadLive(storage, 'u1'), live);
  S.saveLive(storage, 'u1', null);
  assert.equal(S.loadLive(storage, 'u1'), null);
  storage.setItem(S.liveKey('u2'), '{"category":"chores","startedAt":1}');
  assert.equal(S.loadLive(storage, 'u2'), null);
  S.saveLive(storage, 'u3', { ...live, category: 'study', subject: ' Anatomy ', subjectId: 'sub-1' });
  assert.equal(S.loadLive(storage, 'u3').category, 'work', 'a timer started under legacy Study resumes as Work');
  assert.equal(S.loadLive(storage, 'u3').subject, 'Anatomy'); assert.equal(S.loadLive(storage, 'u3').subjectId, 'sub-1');
  S.saveLive(storage, 'u4', { ...live, category: 'home', subject: 'Anatomy', subjectId: 'sub-1' });
  assert.equal(S.loadLive(storage, 'u4').subject, '', 'a subject outside Work is dropped on load'); assert.equal(S.loadLive(storage, 'u4').subjectId, '');
  const done = S.liveState({ ...live, pausedAt: null, pauses: [] }, start + 26 * 60000);
  assert.equal(done.done, true); assert.equal(done.remaining, 0); assert.equal(done.progress, 1);
  assert.equal(S.liveState({ ...live, plannedMin: 0, pausedAt: null, pauses: [] }, start + 5000).remaining, null);
});

test('editing changes only the name and the note, and bumps updatedAt', () => {
  const s = S.makeSession({ category: 'work', startedAt: 1000000, endedAt: 1000000 + 600000, tz: TZ, updatedAt: 10 });
  const e = S.editSession(s, { category: 'home', note: ' tidy \n up ' }, 20);
  assert.equal(e.category, 'home'); assert.equal(e.note, 'tidy up'); assert.equal(e.updatedAt, 20); assert.equal(e.seconds, s.seconds);
  assert.throws(() => S.editSession(s, { category: 'chores' }, 30), /unknown category/);
  const twice = S.editSession(e, { note: 'again' }, 20);
  assert.equal(twice.updatedAt, 21, 'a second edit in the same millisecond is still newer');
  assert.equal(S.mergeSessions([e], [twice])[0].note, 'again');
});

test('IronCade minutes are summed only for days inside the period', () => {
  const external = { days: { '2026-10-12': { fitnessMin: 30, meditationMin: 10 }, '2026-10-13': { fitnessMin: 40 }, '2026-10-20': { fitnessMin: 99 } } };
  const period = S.periodFor('week', t('2026-10-13T16:00:00-04:00'), TZ);
  assert.deepEqual(S.externalMinutes(external, period, TZ), { fitness: 70, meditation: 10 });
  assert.deepEqual(S.externalMinutes(null, period, TZ), { fitness: 0, meditation: 0 });
});

test('durations read plainly and never as a score', () => {
  assert.equal(S.formatDuration(0), '0 min');
  assert.equal(S.formatDuration(30), 'under a minute');
  assert.equal(S.formatDuration(45 * 60), '45 min');
  assert.equal(S.formatDuration(2 * 3600 + 5 * 60), '2 h 05 min');
  assert.equal(S.formatDuration(3 * 3600), '3 h');
});

/* ── Quality time: a block, said rather than timed ─────────────────── */

test('a block of quality time is an ordinary session that ended now and started hours earlier', () => {
  const now = t('2026-10-17T21:00:00-04:00');
  const s = S.makeBlock({ category: 'quality', hours: 3, note: ' Dinner with \n the family ', now, tz: TZ });
  assert.equal(S.validate(s), '');
  assert.equal(s.category, 'quality');
  assert.equal(s.endedAt, now);
  assert.equal(s.startedAt, now - 3 * 3600000);
  assert.equal(s.seconds, 3 * 3600, 'seconds are the exact timestamp difference');
  assert.equal(s.plannedMin, 0);
  assert.deepEqual(s.pauses, []);
  assert.equal(s.source, 'finite');
  assert.equal(s.note, 'Dinner with the family');
  assert.equal(s.tz, TZ);
  assert.equal(s.updatedAt, now);
  assert.equal(s.deletedAt, null);
  assert.deepEqual(s.ironcade, { state: 'off' });
  assert.equal(S.makeBlock({ hours: 1, now, tz: TZ }).category, 'quality', 'quality is the default');
  assert.equal(S.makeBlock({ hours: 1, now, tz: TZ }).note, '');
  assert.equal(S.formatDuration(S.makeBlock({ hours: 2.5, now, tz: TZ }).seconds), '2 h 30 min', 'half hours are allowed');
  assert.equal(S.makeBlock({ hours: 12, now, tz: TZ }).seconds, S.MAX_SECONDS, 'twelve hours is the ceiling, as for any session');
  assert.equal(S.makeBlock({ hours: 1, note: 'x'.repeat(200), now, tz: TZ }).note.length, S.MAX_NOTE);
});

test('a block refuses nonsense lengths: nothing, negatives, odd fractions, more than twelve hours', () => {
  assert.deepEqual(S.BLOCK_HOURS, [1, 2, 3, 5]);
  assert.equal(S.BLOCK_STEP_HOURS, 0.5);
  assert.equal(S.MAX_BLOCK_HOURS, 12);
  for (const h of [0, -1, 0.25, 1.75, 12.5, 13, NaN, Infinity, '2', undefined]) {
    assert.equal(S.validBlockHours(h), false, String(h));
    assert.throws(() => S.makeBlock({ hours: h, now: 1e12, tz: TZ }), /bad block length/, String(h));
  }
  for (const h of [0.5, 1, 1.5, 5, 11.5, 12]) assert.equal(S.validBlockHours(h), true, String(h));
  // A kept block takes part in the record like any session: summaries, edits, tombstones.
  const now = t('2026-10-13T15:00:00-04:00');
  const block = S.makeBlock({ hours: 2, now, tz: TZ });
  const day = S.summarize([block], { view: 'day', anchor: now, tz: TZ });
  assert.equal(day.totals.quality, 2 * 3600); assert.equal(day.sessions, 1);
  assert.equal(S.focusSentence(day, now), "All of today's time went to Quality time — 2 h.");
  assert.equal(S.editSession(block, { note: 'Walk with Sam' }, now + 1).note, 'Walk with Sam');
  assert.notEqual(S.tombstone(block, now + 1).deletedAt, null);
});

/* ── Work subjects (study is part of Work) ─────────────────────────────────────────────── */

test('a subject belongs to Work only: trimmed, one line, 60 chars, empty elsewhere', () => {
  const base = { startedAt: t('2026-10-13T14:00:00Z'), endedAt: t('2026-10-13T15:00:00Z'), tz: TZ };
  const s = S.makeSession({ ...base, category: 'work', subject: '  Anatomy \n  II ', subjectId: 'sub-1' });
  assert.equal(s.subject, 'Anatomy II'); assert.equal(s.subjectId, 'sub-1'); assert.equal(S.validate(s), '');
  const plain = S.makeSession({ ...base, category: 'work' });
  assert.equal(plain.subject, ''); assert.equal(plain.subjectId, '', 'Work without a subject is allowed');
  const old = S.makeSession({ ...base, category: 'home' });
  assert.equal(old.subject, ''); assert.equal(old.subjectId, '');
  assert.equal(S.validate({ ...old, subject: 'Anatomy' }), 'subject outside work');
  assert.equal(S.validate({ ...old, subjectId: 'sub-1' }), 'subject outside work');
  assert.equal(S.validate({ ...s, subject: 'a'.repeat(61) }), 'bad subject');
  assert.equal(S.validate({ ...s, subject: 'two\nlines' }), 'bad subject');
  assert.equal(S.validate({ ...s, subject: ' padded' }), 'bad subject');
  assert.equal(S.validate({ ...s, subjectId: 'x'.repeat(65) }), 'bad subject id');
  assert.equal(S.validate({ ...s, subjectId: 7 }), 'bad subject id');
  assert.equal(S.makeSession({ ...base, category: 'work', subject: 'b'.repeat(80) }).subject.length, 60, 'makeSession trims to 60');
  assert.throws(() => S.makeSession({ ...base, category: 'home', subject: 'Anatomy' }), /subject outside work/);
  /* A record from before subjects existed is still sound once the fields are filled in; without them it is rejected, as the rules will. */
  const { subject, subjectId, ...legacy } = old;
  assert.equal(S.validate(legacy), 'bad subject');
  assert.equal(S.validate(S.editSession(legacy, {}, 50)), '', 'editing a legacy record fills the empty subject fields');
});

test('editing a session can change the subject; leaving Work clears it', () => {
  const s = S.makeSession({ category: 'work', subject: 'Anatomy', subjectId: 'sub-1', startedAt: 1000000, endedAt: 1600000, tz: TZ, updatedAt: 10 });
  const renamed = S.editSession(s, { subject: ' Spanish ', subjectId: 'sub-2' }, 20);
  assert.equal(renamed.subject, 'Spanish'); assert.equal(renamed.subjectId, 'sub-2'); assert.equal(renamed.updatedAt, 20);
  const none = S.editSession(s, { subject: '', subjectId: '' }, 30);
  assert.equal(none.subject, ''); assert.equal(none.category, 'work');
  const moved = S.editSession(s, { category: 'home' }, 40);
  assert.equal(moved.subject, ''); assert.equal(moved.subjectId, ''); assert.equal(S.validate(moved), '');
  const back = S.editSession(moved, { category: 'study', subject: 'Anatomy' }, 50);
  assert.equal(back.category, 'work', 'an edit to the legacy id lands on Work'); assert.equal(back.subject, 'Anatomy');
  assert.equal(S.sessionLabel(s), 'Work · Anatomy');
  assert.equal(S.sessionLabel(none), 'Work');
  assert.equal(S.sessionLabel(moved), 'Home');
});

test('subjects: valid shape, normalize drops junk and keeps the newest per id, sorted by name', () => {
  const a = S.makeSubject('Spanish', 100);
  const b = S.makeSubject('  anatomy  ', 200, { id: 'b' });
  assert.equal(b.name, 'anatomy'); assert.equal(b.createdAt, 200); assert.equal(b.archivedAt, null); assert.equal(b.lastPlannedMin, 0); assert.equal(b.updatedAt, 200);
  assert.equal(S.validateSubject(a), '');
  assert.throws(() => S.makeSubject('   ', 1), /bad name/);
  assert.equal(S.validateSubject({ ...a, name: 'x'.repeat(61) }), 'bad name');
  assert.equal(S.validateSubject({ ...a, lastPlannedMin: 30 }), 'bad planned length');
  assert.equal(S.validateSubject({ ...a, archivedAt: 'yes' }), 'bad archivedAt');
  assert.equal(S.validateSubject(null), 'not a subject');
  const newerB = { ...b, name: 'Anatomy', updatedAt: 300 };
  const list = S.normalizeSubjects([a, { id: 'junk' }, newerB, b, null]);
  assert.deepEqual(list.map(s => s.name), ['Anatomy', 'Spanish']);
  assert.equal(list[0].updatedAt, 300, 'newest updatedAt wins per id');
  // Equal timestamps: the archived copy wins, so an archive never silently reappears.
  const archived = { ...a, archivedAt: 400, updatedAt: 400 }, edited = { ...a, name: 'Spanish B1', updatedAt: 400 };
  assert.notEqual(S.mergeSubjects([edited], [archived])[0].archivedAt, null);
  assert.notEqual(S.mergeSubjects([archived], [edited])[0].archivedAt, null);
  assert.equal(S.findSubject(list, 'ANATOMY').id, 'b');
  assert.equal(S.findSubject([{ ...b, archivedAt: 5 }], 'anatomy'), null, 'archived subjects do not hold a live name');
  assert.ok(S.isLiveSubject(a)); assert.ok(!S.isLiveSubject(archived));
});

test('subjects persist beside the sessions under their own key and ignore garbage', () => {
  const store = new Map(); const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(S.subjectsKey('u1'), S.storageKey('u1') + '.subjects');
  assert.equal(S.subjectsKey(''), 'finite.focus.guest.subjects');
  const a = S.makeSubject('Spanish', 100), b = S.makeSubject('Anatomy', 200);
  assert.ok(S.saveSubjects(storage, 'u1', [a, b]).ok);
  assert.deepEqual(S.loadSubjects(storage, 'u1').map(s => s.name), ['Anatomy', 'Spanish']);
  assert.deepEqual(S.loadSubjects(storage, 'u2'), []);
  storage.setItem(S.subjectsKey('u3'), '{not json');
  assert.deepEqual(S.loadSubjects(storage, 'u3'), []);
  storage.setItem(S.subjectsKey('u4'), JSON.stringify({ version: 99, subjects: [a] }));
  assert.deepEqual(S.loadSubjects(storage, 'u4'), [], 'an unknown schema version is not guessed at');
  assert.equal(S.loadLocal(storage, 'u1').length, 0, 'subjects never leak into the sessions key');
});

test('subject totals: by id or by name (case-insensitive), archived still counted, period-aware, all-time', () => {
  const anatomy = S.makeSubject('Anatomy', 1, { id: 'an' });
  const spanish = { ...S.makeSubject('Spanish', 1, { id: 'sp' }), archivedAt: 2, updatedAt: 2 };
  const idle = S.makeSubject('Statistics', 1, { id: 'st' });
  const subjects = [anatomy, spanish, idle];
  const mk = (startIso, endIso, extra) => S.makeSession({ category: 'work', startedAt: t(startIso), endedAt: t(endIso), tz: TZ, ...extra });
  const sessions = [
    mk('2026-10-13T09:00:00-04:00', '2026-10-13T10:00:00-04:00', { subjectId: 'an', subject: 'Anatomy' }),       // 1 h by id, today
    mk('2026-10-12T20:00:00-04:00', '2026-10-12T20:30:00-04:00', { subject: 'ANATOMY' }),                        // 30 min by name only, Monday
    mk('2026-10-07T09:00:00-04:00', '2026-10-07T09:45:00-04:00', { subjectId: 'sp' }),                           // 45 min, archived subject, last week
    mk('2026-10-13T11:00:00-04:00', '2026-10-13T11:20:00-04:00', { subject: 'Piano' }),                          // 20 min, names no subject
    mk('2026-10-13T12:00:00-04:00', '2026-10-13T12:10:00-04:00'),                                                // 10 min, unnamed Work
    S.makeSession({ category: 'home', startedAt: t('2026-10-13T13:00:00-04:00'), endedAt: t('2026-10-13T14:00:00-04:00'), tz: TZ, note: 'Anatomy' }),
    S.tombstone(mk('2026-10-13T15:00:00-04:00', '2026-10-13T16:00:00-04:00', { subjectId: 'an' }))
  ];
  const now = t('2026-10-13T16:00:00-04:00');
  const week = S.subjectTotals(sessions, subjects, { view: 'week', anchor: now, tz: TZ });
  assert.deepEqual(week.map(r => [r.id, r.name, r.seconds, r.sessions]), [['an', 'Anatomy', 90 * 60, 2], ['', 'Piano', 20 * 60, 1], ['sp', 'Spanish', 0, 0], ['st', 'Statistics', 0, 0]]);
  assert.equal(week[0].lastAt, t('2026-10-13T10:00:00-04:00'));
  assert.equal(week[2].lastAt, null);
  const month = S.subjectTotals(sessions, subjects, { view: 'month', anchor: now, tz: TZ });
  assert.equal(month.find(r => r.id === 'sp').seconds, 45 * 60, 'an archived subject still counts');
  const all = S.subjectTotalsAll(sessions, subjects);
  assert.equal(all.reduce((n, r) => n + r.seconds, 0), (90 + 20 + 45) * 60, 'unnamed Work time belongs to no subject; tombstones and notes elsewhere never count');
  const day = S.subjectTotals(sessions, subjects, { view: 'day', anchor: now, tz: TZ });
  assert.equal(day.find(r => r.id === 'an').seconds, 60 * 60, 'only the part inside the period');
  assert.equal(S.subjectOf(sessions[1], subjects).id, 'an');
  assert.equal(S.subjectOf(sessions[5], subjects), null);
});

test('"last studied" reads as a day, never a count', () => {
  const now = t('2026-10-13T16:00:00-04:00'); // Tuesday
  assert.equal(S.relativeDay(t('2026-10-13T07:00:00-04:00'), now, TZ), 'today');
  assert.equal(S.relativeDay(t('2026-10-12T23:30:00-04:00'), now, TZ), 'yesterday');
  assert.equal(S.relativeDay(t('2026-10-08T12:00:00-04:00'), now, TZ), 'Thursday');
  assert.equal(S.relativeDay(t('2026-10-06T12:00:00-04:00'), now, TZ), '6 October');
  assert.equal(S.relativeDay(t('2025-12-30T12:00:00-05:00'), now, TZ), '30 December 2025');
});

/* ── text safety: whole characters, NFC names, any script ─────────────
   Synthetic names only. */
const wellFormed = s => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

test('an emoji at the 140 boundary stays well-formed: clipped whole, never split', () => {
  const note = 'x'.repeat(139) + '🌿 and more';
  const s = S.makeSession({ category: 'home', startedAt: t('2026-10-13T14:00:00Z'), endedAt: t('2026-10-13T15:00:00Z'), tz: TZ, note });
  assert.ok(wellFormed(s.note), 'no lone surrogate');
  assert.equal(s.note, 'x'.repeat(139));
  assert.ok(s.note.length <= S.MAX_NOTE);
  assert.equal(S.validate(s), '');
  /* a flag and a ZWJ family are one character each: kept whole or dropped whole */
  const fam = '👩‍👩‍👧', flag = '🇮🇪';
  assert.equal(S.clipText('a'.repeat(136) + fam, 140), 'a'.repeat(136));
  assert.equal(S.clipText('a'.repeat(136) + flag, 140), 'a'.repeat(136) + flag);
  assert.equal(S.clipText('🌿'.repeat(80), 140), '🌿'.repeat(70));
  /* editing a kept note clips the same way */
  const e = S.editSession(s, { note: 'y'.repeat(139) + '😀' }, t('2026-10-13T16:00:00Z'));
  assert.ok(wellFormed(e.note)); assert.equal(e.note, 'y'.repeat(139)); assert.equal(S.validate(e), '');
});

test('a subject name at the 60 boundary keeps whole characters', () => {
  const name = 'Siobhán O\'Brien — ' + 'é'.repeat(40) + '🎻 viola';
  const s = S.makeSubject(name, t('2026-10-13T14:00:00Z'));
  assert.ok(wellFormed(s.name));
  assert.ok(s.name.length <= S.MAX_SUBJECT);
  assert.equal(S.validateSubject(s), '');
  assert.ok(S.cleanSubjectName('z'.repeat(59) + '🎻').length <= S.MAX_SUBJECT);
  assert.equal(S.cleanSubjectName('z'.repeat(59) + '🎻'), 'z'.repeat(59));
});

test('NFC and NFD spellings of a name are the same subject', () => {
  const nfc = 'Café Siobhán', nfd = 'Café Siobhán';
  assert.notEqual(nfc, nfd);
  assert.ok(S.sameName(nfc, nfd));
  assert.ok(S.sameName(nfc.toUpperCase(), nfd));
  const sub = S.makeSubject(nfd, t('2026-10-13T14:00:00Z'));
  assert.equal(sub.name, nfc, 'stored in NFC');
  assert.equal(S.findSubject([sub], nfc), sub);
  const sess = S.makeSession({ category: 'work', subject: nfd, startedAt: t('2026-10-13T14:00:00Z'), endedAt: t('2026-10-13T15:00:00Z'), tz: TZ });
  assert.equal(sess.subject, nfc);
  assert.equal(S.subjectOf(sess, [sub]), sub);
});

test('right-to-left and mixed-script text passes through untouched', () => {
  const rtl = 'شاي مع سلمى', mixed = 'Notes: שלום, O\'Brien';
  const s = S.makeSession({ category: 'quality', startedAt: t('2026-10-13T14:00:00Z'), endedAt: t('2026-10-13T15:00:00Z'), tz: TZ, note: rtl });
  assert.equal(s.note, rtl); assert.equal(S.validate(s), '');
  assert.equal(S.cleanSubjectName(mixed), mixed);
  assert.ok(S.sameName('עברית', 'עברית'));
});
