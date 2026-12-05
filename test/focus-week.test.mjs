import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/focus/store.mjs';
import * as W from '../public/focus/week.mjs';

const TZ = 'America/Toronto';
const t = (iso) => Date.parse(iso);
const memory = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const sess = (category, startIso, endIso, extra = {}) => S.makeSession({ category, startedAt: t(startIso), endedAt: t(endIso), tz: TZ, ...extra });

/* ── committed time ─────────────────────────────────────────────────── */

test('commitments: defaults 40 / 7.5 / 5, clamped into bounds, free hours floored at 0', () => {
  assert.deepEqual(W.COMMITMENT_DEFAULTS, { workHours: 40, sleepHours: 7.5, otherHours: 5 });
  assert.deepEqual(W.normalizeCommitments(null), { workHours: 40, sleepHours: 7.5, otherHours: 5, updatedAt: 0 });
  assert.equal(W.freeHours(null), 70.5, '168 − 52.5 − 40 − 5');
  assert.equal(W.freeHours({ workHours: 0, sleepHours: 8, otherHours: 0 }), 112);
  assert.equal(W.freeHours({ workHours: 100, sleepHours: 14, otherHours: 100 }), 0, 'never negative');
  assert.deepEqual(W.normalizeCommitments({ workHours: 150, sleepHours: -2, otherHours: '7', updatedAt: 9.4 }), { workHours: 100, sleepHours: 0, otherHours: 5, updatedAt: 9 });
  assert.deepEqual(W.normalizeCommitments({ workHours: NaN, sleepHours: 20, otherHours: Infinity }), { workHours: 40, sleepHours: 14, otherHours: 5, updatedAt: 0 });
  assert.deepEqual(W.commitmentValues({ workHours: 30, updatedAt: 5 }), { workHours: 30, sleepHours: 7.5, otherHours: 5 });
  assert.deepEqual(W.makeCommitments({ workHours: 37.5 }, 1234), { workHours: 37.5, sleepHours: 7.5, otherHours: 5, updatedAt: 1234 });
});

test('commitments validate strictly, merge newest-wins, and persist under their own key', () => {
  const c = W.makeCommitments({ workHours: 45 }, 100);
  assert.equal(W.validateCommitments(c), '');
  assert.equal(W.validateCommitments({ ...c, workHours: 101 }), 'bad workHours');
  assert.equal(W.validateCommitments({ ...c, sleepHours: 14.5 }), 'bad sleepHours');
  assert.equal(W.validateCommitments({ ...c, otherHours: -1 }), 'bad otherHours');
  assert.equal(W.validateCommitments({ ...c, streak: 1 }), 'unexpected field streak');
  assert.equal(W.validateCommitments({ ...c, updatedAt: 'now' }), 'bad updatedAt');
  assert.equal(W.validateCommitments(W.commitmentValues(c), { snapshot: true }), '');
  assert.equal(W.validateCommitments(c, { snapshot: true }), 'unexpected field updatedAt', 'a snapshot carries no timestamp');
  const newer = W.makeCommitments({ workHours: 20 }, 200);
  assert.equal(W.mergeCommitments(newer, c, { junk: 1 }).workHours, 20);
  assert.equal(W.mergeCommitments(c, newer).workHours, 20);
  assert.equal(W.mergeCommitments(null, { workHours: 500, sleepHours: 7, otherHours: 1, updatedAt: 999 }), null);

  const storage = memory();
  assert.equal(W.commitmentsKey('u1'), 'finite.focus.uid_u1.commitments');
  assert.equal(W.commitmentsKey(''), 'finite.focus.guest.commitments');
  assert.equal(W.loadCommitments(storage, 'u1'), null, 'missing means not set yet');
  assert.ok(W.saveCommitments(storage, 'u1', c).ok);
  assert.deepEqual(W.loadCommitments(storage, 'u1'), c);
  assert.equal(W.saveCommitments(storage, 'u1', { workHours: 999 }).ok, false);
  storage.setItem(W.commitmentsKey('u2'), '{nope'); assert.equal(W.loadCommitments(storage, 'u2'), null);
  storage.setItem(W.commitmentsKey('u3'), JSON.stringify({ version: 99, commitments: c })); assert.equal(W.loadCommitments(storage, 'u3'), null);
});

/* ── ISO weeks ──────────────────────────────────────────────────────── */

test('week ids are ISO weeks, Monday start, including week 53 and year edges', () => {
  assert.equal(W.weekId(t('2026-10-13T16:00:00-04:00'), TZ), '2026-W42');
  assert.equal(W.weekId(t('2026-01-01T12:00:00-05:00'), TZ), '2026-W01');
  assert.equal(W.weekId(t('2025-12-29T12:00:00-05:00'), TZ), '2026-W01', 'a December Monday can open next year’s week 1');
  assert.equal(W.weekId(t('2025-12-28T12:00:00-05:00'), TZ), '2025-W52');
  assert.equal(W.weekId(t('2026-12-31T12:00:00-05:00'), TZ), '2026-W53');
  assert.equal(W.weekId(t('2027-01-03T12:00:00-05:00'), TZ), '2026-W53', 'a January Sunday can close last year’s week 53');
  assert.equal(W.weekId(t('2027-01-04T00:00:00-05:00'), TZ), '2027-W01');
  assert.equal(W.weekId(t('2021-01-03T12:00:00-05:00'), TZ), '2020-W53');
  for (const [y, n] of [[2015, 53], [2020, 53], [2025, 52], [2026, 53], [2027, 52], [2032, 53]]) assert.equal(W.weeksInYear(y), n, String(y));
  // the person's zone decides: Sunday night in Toronto is Monday in UTC
  const late = t('2026-10-19T02:00:00Z');
  assert.equal(W.weekId(late, TZ), '2026-W42');
  assert.equal(W.weekId(late, 'UTC'), '2026-W43');
  assert.equal(W.weekId(t('2026-10-18T20:00:00Z'), 'Pacific/Auckland'), '2026-W43');
});

test('week ids parse strictly and shift across years', () => {
  assert.deepEqual(W.parseWeekId('2026-W53'), { year: 2026, week: 53 });
  for (const bad of ['2025-W53', '2026-W00', '2026-W54', '2026-w01', '2026W01', '26-W01', '2026-W1', '', null, 202601]) assert.equal(W.parseWeekId(bad), null, String(bad));
  assert.ok(W.WEEK_ID_PATTERN.test('2025-W53'), 'the pattern alone (as in the rules) allows 53');
  assert.equal(W.shiftWeekId('2026-W53', 1), '2027-W01');
  assert.equal(W.shiftWeekId('2027-W01', -1), '2026-W53');
  assert.equal(W.shiftWeekId('2026-W42', -42), '2025-W52');
  assert.equal(W.shiftWeekId('2026-W42', 0), '2026-W42');
  assert.throws(() => W.shiftWeekId('nope', 1), /bad week id/);
  assert.throws(() => W.weekRange('2025-W53', TZ), /bad week id/);
});

test('week ranges are local Monday midnights and DST-safe (167, 168, 169 hours)', () => {
  const hours = r => (r.end - r.start) / 3600000;
  const fall = W.weekRange('2026-W44', TZ); // 26 Oct – 2 Nov 2026, clocks back on 1 Nov
  assert.equal(S.dayKey(fall.start, TZ), '2026-10-26');
  assert.equal(S.zonedParts(fall.start, TZ).h, 0);
  assert.equal(hours(fall), 169);
  assert.equal(fall.start, S.periodFor('week', t('2026-11-01T12:00:00-05:00'), TZ).start, 'agrees with the Time views');
  assert.equal(fall.end, S.periodFor('week', t('2026-11-01T12:00:00-05:00'), TZ).end);
  const spring = W.weekRange('2026-W10', TZ); // 2–9 March 2026, clocks forward on 8 March
  assert.equal(S.dayKey(spring.start, TZ), '2026-03-02');
  assert.equal(hours(spring), 167);
  assert.equal(hours(W.weekRange('2026-W42', TZ)), 168);
  assert.equal(hours(W.weekRange('2026-W44', 'UTC')), 168);
  // the boundaries round-trip through weekId on both sides
  assert.equal(W.weekId(fall.start, TZ), '2026-W44');
  assert.equal(W.weekId(fall.start - 1, TZ), '2026-W43');
  assert.equal(W.weekId(fall.end - 1, TZ), '2026-W44');
  assert.equal(W.weekId(fall.end, TZ), '2026-W45');
  assert.equal(W.weekId(spring.end - 1, TZ), '2026-W10');
  const w53 = W.weekRange('2026-W53', TZ);
  assert.equal(S.dayKey(w53.start, TZ), '2026-12-28'); assert.equal(S.dayKey(w53.end, TZ), '2027-01-04');
});

/* ── the week record ────────────────────────────────────────────────── */

test('makeWeek fills a sound record; validateWeek mirrors the rules', () => {
  const now = t('2026-10-13T16:00:00-04:00');
  const w = W.makeWeek({ tz: TZ }, now);
  assert.deepEqual(w, { weekId: '2026-W42', tz: TZ, intention: { mode: 'balanced', lean: null, hours: {} }, estimate: {},
    commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5 }, closedAt: null, updatedAt: now, deletedAt: null });
  assert.equal(W.validateWeek(w), '');
  const lean = W.makeWeek({ weekId: '2026-W43', tz: TZ, intention: { mode: 'lean', lean: 'friendship', hours: { fitness: 4, study: 3, chores: 9, work: 'x' } },
    estimate: { study: 2, work: 1, quality: 5 }, commitments: { workHours: 30, sleepHours: 8, otherHours: 2, updatedAt: 1 } }, now);
  assert.deepEqual(lean.intention, { mode: 'lean', lean: 'quality', hours: { fitness: 4, work: 3 } }, 'legacy ids fold into their bucket; unknown keys and non-numbers drop');
  assert.deepEqual(lean.estimate, { work: 3, quality: 5 });
  assert.deepEqual(lean.commitments, { workHours: 30, sleepHours: 8, otherHours: 2 });
  assert.deepEqual(W.makeWeek({ tz: TZ, intention: { mode: 'lean', lean: 'nothing' } }, now).intention, { mode: 'balanced', lean: null, hours: {} }, 'a lean without a bucket is balanced');
  assert.deepEqual(W.makeWeek({ tz: TZ, intention: { mode: 'balanced', lean: 'work' } }, now).intention.lean, null);
  assert.throws(() => W.makeWeek({ tz: TZ, estimate: { work: 200 } }, now), /bad hours in estimate/);
  assert.throws(() => W.makeWeek({ weekId: '2025-W53', tz: TZ }, now), /bad weekId/);

  const bad = (patch, reason) => assert.equal(W.validateWeek({ ...w, ...patch }), reason, JSON.stringify(patch));
  bad({ streak: 3 }, 'unexpected field streak');
  bad({ weekId: '2026-42' }, 'bad weekId');
  bad({ tz: '' }, 'bad zone');
  bad({ intention: { mode: 'more', lean: null, hours: {} } }, 'bad intention mode');
  bad({ intention: { mode: 'lean', lean: null, hours: {} } }, 'bad lean');
  bad({ intention: { mode: 'balanced', lean: 'work', hours: {} } }, 'bad lean');
  bad({ intention: { mode: 'lean', lean: 'study', hours: {} } }, 'bad lean');
  bad({ intention: { mode: 'balanced', lean: null, hours: {}, extra: 1 } }, 'bad intention');
  bad({ intention: { mode: 'balanced', lean: null, hours: { work: -1 } } }, 'bad hours in intention');
  bad({ estimate: { study: 2 } }, 'unknown bucket in estimate');
  bad({ estimate: { work: 168.5 } }, 'bad hours in estimate');
  bad({ estimate: { work: '3' } }, 'bad hours in estimate');
  bad({ commitments: { workHours: 40, sleepHours: 15, otherHours: 5 } }, 'bad sleepHours');
  bad({ commitments: { workHours: 40, sleepHours: 7, otherHours: 5, updatedAt: 1 } }, 'unexpected field updatedAt');
  bad({ closedAt: 'yes' }, 'bad closedAt');
  bad({ updatedAt: null }, 'bad updatedAt');
  bad({ deletedAt: 'gone' }, 'bad deletedAt');
  const { tz, ...missing } = w;
  assert.equal(W.validateWeek(missing), 'missing tz');
  assert.equal(W.validateWeek(null), 'not a week');
  assert.equal(W.validateWeek({ ...w, estimate: { work: 0, home: 168 } }), '', '0 and 168 are the edges');
});

test('editing, closing and tombstoning a week always move updatedAt forward; merge is newest-wins with tombstones', () => {
  const w = W.makeWeek({ weekId: '2026-W41', tz: TZ, updatedAt: 10 }, 10);
  const e = W.editWeek(w, { estimate: { home: 4 }, intention: { mode: 'lean', lean: 'fitness' } }, 10);
  assert.equal(e.updatedAt, 11, 'strictly newer inside one millisecond');
  assert.deepEqual(e.estimate, { home: 4 }); assert.equal(e.intention.lean, 'fitness');
  assert.throws(() => W.editWeek(w, { estimate: { home: -3 } }, 20), /bad hours/);
  const closed = W.closeWeek(e, 30);
  assert.equal(closed.closedAt, 30); assert.ok(W.isClosedWeek(closed));
  assert.equal(W.editWeek(closed, { closedAt: null }, 40).closedAt, null, 'a week can be reopened');
  const gone = W.tombstoneWeek(closed, 30);
  assert.equal(gone.deletedAt, 31); assert.ok(!W.isLiveWeek(gone)); assert.ok(!W.isClosedWeek(gone));
  assert.deepEqual(W.mergeWeeks([w], [closed], [e]).map(x => x.updatedAt), [30]);
  assert.notEqual(W.mergeWeeks([closed], [gone])[0].deletedAt, null);
  const tie = { ...closed, deletedAt: closed.updatedAt };
  assert.notEqual(W.mergeWeeks([closed], [tie])[0].deletedAt, null, 'equal timestamps: the tombstone wins');
  assert.notEqual(W.mergeWeeks([tie], [closed])[0].deletedAt, null);
  const other = W.makeWeek({ weekId: '2025-W52', tz: TZ }, 5);
  assert.deepEqual(W.mergeWeeks([w, { weekId: 'junk' }, null], [other]).map(x => x.weekId), ['2025-W52', '2026-W41'], 'invalid dropped, sorted by week');
});

test('weeks persist beside the sessions under their own key and ignore garbage', () => {
  const storage = memory();
  assert.equal(W.weeksKey('u1'), S.storageKey('u1') + '.weeks');
  const a = W.makeWeek({ weekId: '2026-W41', tz: TZ }, 1), b = W.makeWeek({ weekId: '2026-W40', tz: TZ }, 1);
  assert.ok(W.saveWeeks(storage, 'u1', [a, b, { weekId: 'x' }]).ok);
  assert.deepEqual(W.loadWeeks(storage, 'u1').map(x => x.weekId), ['2026-W40', '2026-W41']);
  assert.deepEqual(W.loadWeeks(storage, 'u2'), []);
  storage.setItem(W.weeksKey('u3'), '{garbage'); assert.deepEqual(W.loadWeeks(storage, 'u3'), []);
  storage.setItem(W.weeksKey('u4'), JSON.stringify({ version: 2, weeks: [a] })); assert.deepEqual(W.loadWeeks(storage, 'u4'), []);
  assert.deepEqual(S.loadLocal(storage, 'u1'), [], 'weeks never leak into the sessions key');
});

/* ── reconciling ────────────────────────────────────────────────────── */

const WEEK = '2026-W42'; // 12–18 October 2026
const legacyStudy = { id: 'legacy-study', category: 'study', startedAt: t('2026-10-14T09:00:00-04:00'), endedAt: t('2026-10-14T11:00:00-04:00'), pauses: [], seconds: 7200,
  plannedMin: 0, note: '', subject: 'Anatomy', subjectId: 'an', tz: TZ, source: 'finite', ironcade: { state: 'off' }, updatedAt: 1, deletedAt: null };
const legacyFriend = { ...legacyStudy, id: 'legacy-friend', category: 'friendship', subject: '', subjectId: '', startedAt: t('2026-10-15T19:00:00-04:00'), endedAt: t('2026-10-15T20:30:00-04:00'), seconds: 5400 };
function weekSessions() {
  return [
    sess('work', '2026-10-12T09:00:00-04:00', '2026-10-12T17:00:00-04:00'),                         // 8 h
    sess('work', '2026-10-11T23:00:00-04:00', '2026-10-12T01:00:00-04:00'),                         // straddles the Monday boundary: 1 h inside
    legacyStudy,                                                                                     // 2 h, read as Work
    legacyFriend,                                                                                    // 1.5 h, read as Quality time
    sess('spirituality', '2026-10-16T06:00:00-04:00', '2026-10-16T06:20:00-04:00'),                 // 20 min
    S.makeBlock({ category: 'quality', hours: 3, now: t('2026-10-17T22:00:00-04:00'), tz: TZ }),     // an hour log
    sess('fitness', '2026-10-13T07:00:00-04:00', '2026-10-13T08:00:00-04:00', { pauses: [{ at: t('2026-10-13T07:20:00-04:00'), until: t('2026-10-13T07:30:00-04:00') }] }), // 50 min
    S.tombstone(sess('home', '2026-10-13T10:00:00-04:00', '2026-10-13T12:00:00-04:00')),             // erased
    sess('home', '2026-10-19T10:00:00-04:00', '2026-10-19T12:00:00-04:00')                          // next week
  ];
}

test('timed hours: per bucket, inside the week only, legacy ids mapped, tombstones and pauses out', () => {
  const timed = W.timedHours(weekSessions(), WEEK, TZ);
  assert.deepEqual(Object.keys(timed), S.BUCKET_IDS);
  assert.equal(timed.work, 11, '8 + 1 (inside part) + 2 (legacy Study)');
  assert.equal(timed.quality, 4.5, 'legacy Friendship 1.5 + a 3 h log');
  assert.equal(timed.spirituality, 0.333333);
  assert.equal(timed.fitness, 0.833333);
  assert.equal(timed.home, 0);
  assert.equal(timed.meditation, 0);
  assert.deepEqual(W.timedHours([], WEEK, TZ), { work: 0, home: 0, quality: 0, fitness: 0, meditation: 0, spirituality: 0 });
  assert.deepEqual(W.prefillEstimate(weekSessions(), WEEK, TZ), { work: 11, home: 0, quality: 4.5, fitness: 1, meditation: 0, spirituality: 0.5 }, 'rounded to the half hour');
  assert.equal(W.roundToHalfHour(1.24), 1); assert.equal(W.roundToHalfHour(1.25), 1.5);
});

test('lived = estimate ?? timed per bucket, never both added', () => {
  const week = W.makeWeek({ weekId: WEEK, tz: TZ, estimate: { quality: 6, home: 0 } }, 1);
  const lived = W.livedHours(week, weekSessions());
  assert.equal(lived.quality, 6, 'the estimate replaces the timed 4.5, it is not added to it');
  assert.equal(lived.home, 0, 'an estimate of zero is an estimate');
  assert.equal(lived.work, 11, 'no estimate: timed');
  assert.equal(W.chosenWorkHours({ work: 46 }, { workHours: 40 }), 6);
  assert.equal(W.chosenWorkHours({ work: 30 }, { workHours: 40 }), 0);
  assert.equal(W.chosenWorkHours({ work: 46 }, null), 6, 'default usual work hours');
  assert.equal(W.chosenWorkHours({}, null), 0);
});

test('allotment: chosen work only, the five others whole, just living is the rest, regions add up', () => {
  const week = W.makeWeek({ weekId: WEEK, tz: TZ, estimate: { work: 46, quality: 10 }, commitments: { workHours: 40, sleepHours: 7.5, otherHours: 5 } }, 1);
  const a = W.allotment(week, weekSessions(), null);
  assert.equal(a.free, 70.5);
  assert.deepEqual(a.parts, { work: 6, home: 0, quality: 10, fitness: 0.833333, meditation: 0, spirituality: 0.333333 });
  assert.equal(a.logged, 17.166666);
  assert.equal(a.justLiving, 53.333334);
  assert.equal(a.overflow, false); assert.equal(a.scale, 1);
  assert.deepEqual(a.regions, { peopleHome: 10, bodySpirit: 1.166666, chosenWork: 6 });
  assert.equal(a.lived.work, 46);
  // explicit commitments win over the week's snapshot
  const lighter = W.allotment(week, weekSessions(), { workHours: 30, sleepHours: 8, otherHours: 0 });
  assert.equal(lighter.free, 82); assert.equal(lighter.parts.work, 16);
  assert.deepEqual(lighter.commitments, { workHours: 30, sleepHours: 8, otherHours: 0, updatedAt: 0 });
});

test('allotment of an empty week: nothing logged, all of it just living', () => {
  const a = W.allotment({ weekId: WEEK, tz: TZ }, [], null);
  assert.equal(a.free, 70.5);
  assert.deepEqual(a.parts, { work: 0, home: 0, quality: 0, fitness: 0, meditation: 0, spirituality: 0 });
  assert.equal(a.justLiving, 70.5); assert.equal(a.logged, 0); assert.equal(a.overflow, false); assert.equal(a.scale, 1);
  assert.deepEqual(a.regions, { peopleHome: 0, bodySpirit: 0, chosenWork: 0 });
  const none = W.allotment({ weekId: WEEK, tz: TZ }, [], { workHours: 100, sleepHours: 14, otherHours: 100 });
  assert.equal(none.free, 0); assert.equal(none.overflow, false, 'no free hours and nothing logged is not overflow');
});

test('allotment overflow: a fuller week than the free hours is flagged and scaled to fit, never negative', () => {
  const week = W.makeWeek({ weekId: WEEK, tz: TZ, estimate: { quality: 20, home: 10, work: 70 }, commitments: { workHours: 60, sleepHours: 9, otherHours: 20 } }, 1);
  const a = W.allotment(week, [], null);
  assert.equal(a.free, 25);
  assert.equal(a.parts.work, 10);
  assert.equal(a.logged, 40);
  assert.equal(a.overflow, true);
  assert.equal(a.justLiving, 0);
  assert.equal(a.scale, 25 / 40);
  assert.equal(W.allotment(week, [], { workHours: 100, sleepHours: 14, otherHours: 100 }).scale, 0);
});

test('intention: balanced splits free hours evenly, lean gives half to one bucket, given hours are kept', () => {
  const base = { weekId: WEEK, tz: TZ };
  const even = W.intentionParts(W.makeWeek(base, 1), null);
  assert.deepEqual(Object.values(even.parts), [11.75, 11.75, 11.75, 11.75, 11.75, 11.75]);
  assert.equal(even.justLiving, 0); assert.equal(even.overflow, false); assert.equal(even.mode, 'balanced');
  assert.deepEqual(even.regions, { peopleHome: 23.5, bodySpirit: 35.25, chosenWork: 11.75 });
  const lean = W.intentionParts(W.makeWeek({ ...base, intention: { mode: 'lean', lean: 'fitness' } }, 1), null);
  assert.equal(lean.parts.fitness, 35.25);
  for (const k of ['work', 'home', 'quality', 'meditation', 'spirituality']) assert.equal(lean.parts[k], 7.05, k);
  assert.equal(lean.lean, 'fitness');
  const given = W.intentionParts(W.makeWeek({ ...base, intention: { mode: 'balanced', hours: { work: 10.5 } } }, 1), null);
  assert.equal(given.parts.work, 10.5);
  for (const k of ['home', 'quality', 'fitness', 'meditation', 'spirituality']) assert.equal(given.parts[k], 12, k);
  assert.deepEqual(given.given, ['work']);
  const leanGiven = W.intentionParts(W.makeWeek({ ...base, intention: { mode: 'lean', lean: 'quality', hours: { quality: 20 } } }, 1), null);
  assert.equal(leanGiven.parts.quality, 20);
  assert.equal(leanGiven.parts.home, 10.1);
  const all = W.intentionParts(W.makeWeek({ ...base, intention: { mode: 'balanced', hours: { work: 1, home: 2, quality: 3, fitness: 4, meditation: 5, spirituality: 6 } } }, 1), null);
  assert.equal(all.logged, 21); assert.equal(all.justLiving, 49.5, 'unclaimed intended hours are just living');
  const over = W.intentionParts(W.makeWeek({ ...base, intention: { mode: 'balanced', hours: { work: 50, quality: 40 } } }, 1), null);
  assert.equal(over.overflow, true); assert.equal(over.parts.home, 0, 'nothing left to share');
  assert.equal(W.intentionParts(null, { workHours: 40, sleepHours: 8, otherHours: 6 }).parts.home, 11, 'no week: balanced');
});

test('the field of weeks: 52 or 53 squares, closed / current / open', () => {
  const now = t('2026-10-13T16:00:00-04:00'); // in 2026-W42
  const weeks = [
    W.closeWeek(W.makeWeek({ weekId: '2026-W41', tz: TZ }, 1), 2),
    W.makeWeek({ weekId: '2026-W40', tz: TZ }, 1),
    W.tombstoneWeek(W.closeWeek(W.makeWeek({ weekId: '2026-W39', tz: TZ }, 1), 2), 3),
    W.closeWeek(W.makeWeek({ weekId: '2026-W42', tz: TZ }, 1), 2),
    W.makeWeek({ weekId: '2025-W10', tz: TZ }, 1)
  ];
  const field = W.fieldOfWeeks(weeks, 2026, TZ, now);
  assert.equal(field.length, 53);
  assert.deepEqual(field[0], { weekId: '2026-W01', week: 1, state: 'open', future: false, record: null });
  const at = n => field[n - 1];
  assert.equal(at(41).state, 'closed'); assert.equal(at(41).record.weekId, '2026-W41');
  assert.equal(at(40).state, 'open', 'a week with a record but not closed');
  assert.equal(at(39).state, 'open', 'a tombstoned week is not closed'); assert.equal(at(39).record, null);
  assert.equal(at(42).state, 'closed', 'closed wins over current');
  assert.equal(W.fieldOfWeeks([], 2026, TZ, now)[41].state, 'current');
  assert.equal(at(43).future, true); assert.equal(at(42).future, false);
  assert.equal(at(53).weekId, '2026-W53');
  const last = W.fieldOfWeeks(weeks, 2025, TZ, now);
  assert.equal(last.length, 52);
  assert.ok(last.every(x => !x.future && x.state === 'open'));
});
