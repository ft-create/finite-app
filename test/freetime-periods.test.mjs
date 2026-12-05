process.env.TZ = 'America/Toronto';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/focus/store.mjs';
import * as W from '../public/focus/week.mjs';
import * as P from '../public/freetime/periods.mjs';

const TZ = 'America/Toronto';
const t = iso => Date.parse(iso);
const NOW = t('2026-10-13T14:00:00-04:00'); // Tuesday, ISO week 2026-W42
const C = { workHours: 40, sleepHours: 7.5, otherHours: 5 }; // 70.5 free hours
const block = (category, endIso, hours) => S.makeBlock({ category, hours, now: t(endIso), tz: TZ });

test('hours read plainly: whole hours from ten, half hours below', () => {
  assert.equal(P.hoursLabel(0), '0 h');
  assert.equal(P.hoursLabel(2.26), '2.5 h');
  assert.equal(P.hoursLabel(10.33), '10 h');
  assert.equal(P.hoursLabel(2300.2), '2,300 h');
  assert.equal(P.roundHours(70.5), '71');
});

test('a week belongs to the period its Monday falls in, so none is counted twice', () => {
  const oct = { start: S.zonedMidnight(2026, 10, 1, TZ), end: S.zonedMidnight(2026, 11, 1, TZ) };
  assert.deepEqual(P.weeksBetween(oct.start, oct.end, TZ), ['2026-W41', '2026-W42', '2026-W43', '2026-W44']);
  const sep = { start: S.zonedMidnight(2026, 9, 1, TZ), end: S.zonedMidnight(2026, 10, 1, TZ) };
  const both = P.weeksBetween(sep.start, sep.end, TZ).concat(P.weeksBetween(oct.start, oct.end, TZ));
  assert.equal(new Set(both).size, both.length);
  assert.ok(P.weeksBetween(sep.start, sep.end, TZ).includes('2026-W40'), 'the week of 28 Sep belongs to September');
});

test('recap periods: calendar quarter, six months and year, current one first, back to the first record', () => {
  const q = P.recapPeriod('quarter', NOW, TZ);
  assert.equal(q.label, 'Oct–Dec 2026');
  assert.equal(P.recapPeriod('half', NOW, TZ).label, 'Jul–Dec 2026');
  assert.equal(P.recapPeriod('year', NOW, TZ).label, '2026');
  assert.equal(P.shiftRecap('quarter', q, -1, TZ).label, 'Jul–Sep 2026');
  const list = P.recapPeriods('quarter', { now: NOW, tz: TZ, since: t('2026-05-02T10:00:00-04:00') });
  assert.deepEqual(list.map(p => p.label), ['Oct–Dec 2026', 'Jul–Sep 2026', 'Apr–Jun 2026']);
  assert.deepEqual(list.map(p => p.current), [true, false, false]);
  assert.deepEqual(P.recapPeriods('year', { now: NOW, tz: TZ, since: null }).map(p => p.label), ['2026'], 'nothing recorded: only the current one');
});

test('period budget: free hours per week, lived = estimate ?? timed, intended defaults to a little of everything, nothing in the future', () => {
  const sessions = [block('quality', '2026-10-12T21:00:00-04:00', 3), block('fitness', '2026-10-06T08:00:00-04:00', 2)];
  const weeks = [W.makeWeek({ weekId: '2026-W41', tz: TZ, commitments: { workHours: 40, sleepHours: 8, otherHours: 10 }, estimate: { work: 44, fitness: 3 }, intention: { mode: 'lean', lean: 'fitness' }, closedAt: t('2026-10-12T09:00:00-04:00') }, t('2026-10-12T09:00:00-04:00'))];
  const oct = { start: S.zonedMidnight(2026, 10, 1, TZ), end: S.zonedMidnight(2026, 11, 1, TZ) };
  const b = P.periodBudget({ sessions, weeks, commitments: C, start: oct.start, end: oct.end, tz: TZ, now: NOW });
  assert.equal(b.weeks, 2, 'W41 and W42; W43 and W44 are still to come');
  assert.equal(b.closed, 1);
  assert.equal(b.free, 62 + 70.5, 'W41 uses its own snapshot; W42 today\'s committed time');
  assert.equal(b.parts.work, 4, 'only work beyond the usual 40 h');
  assert.equal(b.parts.fitness, 3, 'the estimate wins over the 2 timed hours, never both');
  assert.equal(b.parts.quality, 3);
  assert.equal(b.justLiving, 132.5 - 10);
  assert.equal(b.intended.fitness, 31 + 70.5 / 6, 'lean gives the leaned bucket half of W41');
});

test('one plain sentence about a week, never a verdict', () => {
  const pic = (parts, extra = {}) => ({ parts: { work: 0, home: 0, quality: 0, fitness: 0, meditation: 0, spirituality: 0, ...parts }, logged: Object.values(parts).reduce((a, b) => a + b, 0), overflow: false, ...extra });
  assert.equal(P.weekSentence(pic({ work: 6, home: 1 })), 'Last week leaned into work.');
  assert.equal(P.weekSentence(pic({ quality: 8, home: 1 })), 'Last week leaned into quality time.');
  assert.equal(P.weekSentence(pic({ work: 2, home: 2, quality: 2, fitness: 2, meditation: 2 })), 'Last week had a little of everything.');
  assert.equal(P.weekSentence(pic({})), 'Last week was mostly just living.');
  assert.equal(P.weekSentence(pic({ work: 90 }, { overflow: true })), 'Last week ran fuller than your free hours.');
  for (const s of ['work', 'home', 'quality']) assert.doesNotMatch(P.weekSentence(pic({ [s]: 3 })), /fail|miss|wast|behind|streak|score|!/i);
});

test('weeks lived from a birth date, never weeks left', () => {
  assert.equal(P.weeksLived('1985-01-01', t('2026-10-13T12:00:00Z')), 2180);
  assert.equal(P.weeksLived('', NOW), null);
  assert.equal(P.weeksLived('2030-01-01', NOW), null);
});
