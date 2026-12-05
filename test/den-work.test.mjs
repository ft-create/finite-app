import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mergeSessions, makeSession, makeBlock, summarize, secondsWithin } from '../public/focus/store.mjs';
import { countedSessions } from '../public/focus/den.mjs';
import { livedHours, weekId } from '../public/focus/week.mjs';
const { record } = createRequire(import.meta.url)('../functions/den-bridge.js')._test;
const end = Date.parse('2026-10-20T15:00:00Z');
const payload = { taskId: 't_fixture', revision: 1, active: true, seconds: 1800, loggedAt: end, intervals: [{ start: end - 1500000, end }], alreadyLogged: false };
const den = record(payload, end);
const opts = { view: 'day', anchor: end, tz: 'America/Toronto' };
test('one stable Den record, correction revision wins even with out-of-order clocks', () => {
  assert.equal(mergeSessions([den], [den]).length, 1);
  const corrected = record({ ...payload, revision: 2, seconds: 600 }, end - 1000);
  assert.equal(mergeSessions([corrected], [den])[0].seconds, 600);
  assert.equal(summarize([corrected], opts).totals.work, 600);
});
test('overlapping Work timers exclude paused portions; manual balance counts once', () => {
  const native = makeSession({ category: 'work', startedAt: end - 1500000, endedAt: end, pauses: [{ at: end - 600000, until: end - 300000 }] }, end);
  assert.equal(native.seconds, 1200);
  assert.equal(summarize([den, native], opts).totals.work, 1800);
  assert.equal(summarize([den, { ...den, id: 'den_t_second' }], opts).totals.work, 2100); // two manual 5 min balances, one 25 min interval
  assert.equal(summarize([{ ...den, alreadyLogged: true }, native], opts).totals.work, 1200);
  assert.equal(summarize([{ ...den, deletedAt: end }], opts).totals.work, 0);
});
test('actual intervals cross dates correctly; declared extra time belongs to completion date', () => {
  const midnight = Date.parse('2026-10-21T04:00:00Z');
  const s = record({ ...payload, loggedAt: midnight + 600000, intervals: [{ start: midnight - 600000, end: midnight + 600000 }] }, midnight + 600000);
  const c = countedSessions([s])[0];
  assert.equal(secondsWithin(c, midnight - 86400000, midnight), 600);
  assert.equal(secondsWithin(c, midnight, midnight + 86400000), 1200);
});
test('weekly estimate overrides imported time rather than adding to it', () => {
  const id = weekId(end, 'America/Toronto');
  const week = { weekId: id, tz: 'America/Toronto', estimate: { work: 8 } };
  assert.equal(livedHours(week, [den]).work, 8);
});

test('manual and unidentified legacy blocks are not mistaken for actual clock spans', () => {
  const manual = makeBlock({ category: 'work', hours: 0.5, now: end });
  assert.equal(manual.recording, 'manual');
  assert.equal(summarize([den, manual], opts).totals.work, 3600);
  const unknown = { ...manual }; delete unknown.recording;
  assert.equal(summarize([den, unknown], opts).totals.work, 3600);
  assert.equal(summarize([{ ...den, alreadyLogged: true }, unknown], opts).totals.work, 1800);
  const knownLegacy = { ...unknown, plannedMin: 25 };
  assert.equal(summarize([den, knownLegacy], opts).totals.work, 2100);
});
