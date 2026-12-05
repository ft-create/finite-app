/* FINITE — Free hours across a period: pure and testable.

   The This week, Time and Recaps screens all ask the same question of a
   stretch of time: how many free hours were there, what was intended for
   them, and where did they go. A week belongs to the period its Monday
   falls in, so a week is never counted twice. Weeks after the current one
   are never counted: nothing is projected forward.

   No DOM, no Firebase. Built on week.mjs (one week) and store.mjs (zones). */

import { BUCKET_IDS, zonedParts, zonedMidnight, localZone, isLive } from '../focus/store.mjs';
import * as W from '../focus/week.mjs';
import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)
const F = globalThis.FiniteFormat;

const tidy = h => Math.round(h * 1e6) / 1e6;
const zero = () => { const o = {}; for (const id of BUCKET_IDS) o[id] = 0; return o; };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* Hours for people to read: whole hours from 10 up, half hours below. */
export function hoursLabel(h) {
  const v = Math.max(0, Number(h) || 0);
  const r = v >= 10 ? Math.round(v) : Math.round(v * 2) / 2;
  return F.number(r) + ' h';
}
export const roundHours = h => F.number(Math.round(Math.max(0, Number(h) || 0)));

/* Every ISO week whose Monday lies in [start, end), oldest first. */
export function weeksBetween(start, end, tz = localZone()) {
  const out = [];
  let id = W.weekId(start, tz);
  if (W.weekRange(id, tz).start < start) id = W.shiftWeekId(id, 1);
  for (let guard = 0; guard < 600; guard++) {
    if (W.weekRange(id, tz).start >= end) break;
    out.push(id);
    id = W.shiftWeekId(id, 1);
  }
  return out;
}

/* ── recap periods: quarter, six months, year (calendar, in the zone) ── */
export const RECAP_KINDS = Object.freeze(['quarter', 'half', 'year']);
export const RECAP_LABELS = Object.freeze({ quarter: 'Quarter', half: 'Six months', year: 'Year' });
const SPAN = { quarter: 3, half: 6, year: 12 };

export function recapPeriod(kind, anchor, tz = localZone()) {
  if (!SPAN[kind]) throw new Error('unknown recap');
  const p = zonedParts(anchor, tz), span = SPAN[kind];
  const m0 = Math.floor((p.m - 1) / span) * span + 1;
  const start = zonedMidnight(p.y, m0, 1, tz), end = zonedMidnight(p.y, m0 + span, 1, tz);
  const label = kind === 'year' ? String(p.y) : MONTHS[m0 - 1] + '–' + MONTHS[m0 + span - 2] + ' ' + p.y;
  return { kind, start, end, label, year: p.y };
}

export function shiftRecap(kind, period, delta, tz = localZone()) {
  const p = zonedParts(period.start, tz);
  return recapPeriod(kind, zonedMidnight(p.y, p.m + SPAN[kind] * delta, 1, tz), tz);
}

/* The recap periods worth offering: the current one ("so far") and the
   completed ones back to the first week anything was recorded, newest
   first, at most `max`. */
export function recapPeriods(kind, { now = Date.now(), tz = localZone(), since = null, max = 4 } = {}) {
  const out = [];
  let p = recapPeriod(kind, now, tz);
  for (let i = 0; i < max; i++) {
    out.push({ ...p, current: now >= p.start && now < p.end });
    if (since == null || p.start <= since) break;
    p = shiftRecap(kind, p, -1, tz);
  }
  return out;
}

/* The earliest thing a person recorded: a live session or a week record. */
export function firstRecorded(sessions, weeks, tz = localZone()) {
  let first = null;
  for (const s of sessions || []) if (isLive(s) && (first === null || s.startedAt < first)) first = s.startedAt;
  for (const w of weeks || []) if (W.isLiveWeek(w)) { const t = W.weekRange(w.weekId, tz).start; if (first === null || t < first) first = t; }
  return first;
}

/* One week's free-hour picture, with the week record when there is one.
   A week without a record is read with today's committed time and the
   default intention (a little of everything). */
export function weekPicture(id, { sessions = [], weeks = [], commitments = null, tz = localZone() } = {}) {
  const rec = (weeks || []).find(w => w.weekId === id && W.isLiveWeek(w)) || null;
  const base = rec || { weekId: id, tz, intention: { mode: 'balanced', lean: null, hours: {} }, estimate: {} };
  const c = rec ? null : commitments;
  const a = W.allotment(base, sessions, c);
  const i = W.intentionParts(base, c);
  return { weekId: id, record: rec, closed: W.isClosedWeek(rec), free: a.free, parts: a.parts, intended: i.parts, justLiving: a.justLiving, logged: a.logged, overflow: a.overflow, lived: a.lived, commitments: a.commitments, intention: W.normalizeIntention(base.intention) };
}

/* Free hours, intended and lived parts summed over the weeks of
   [start, end) up to and including the week holding `now`. */
export function periodBudget({ sessions = [], weeks = [], commitments = null, start, end, tz = localZone(), now = Date.now() }) {
  const current = W.weekId(now, tz);
  const ids = weeksBetween(start, end, tz).filter(id => id <= current);
  const out = { free: 0, parts: zero(), intended: zero(), justLiving: 0, logged: 0, weeks: ids.length, closed: 0, perWeek: [] };
  for (const id of ids) {
    const w = weekPicture(id, { sessions, weeks, commitments, tz });
    out.free += w.free; out.justLiving += w.justLiving; out.logged += w.logged;
    if (w.closed) out.closed++;
    for (const k of BUCKET_IDS) { out.parts[k] += w.parts[k]; out.intended[k] += w.intended[k]; }
    out.perWeek.push(w);
  }
  out.free = tidy(out.free); out.justLiving = tidy(out.justLiving); out.logged = tidy(out.logged);
  for (const k of BUCKET_IDS) { out.parts[k] = tidy(out.parts[k]); out.intended[k] = tidy(out.intended[k]); }
  return out;
}

/* The bucket that took the most of the chosen hours, or null. */
export function leaning(parts) {
  let top = null, total = 0;
  for (const k of BUCKET_IDS) { total += parts[k] || 0; if ((parts[k] || 0) > 0 && (top === null || parts[k] > parts[top])) top = k; }
  if (!top) return { top: null, share: 0, total: 0 };
  return { top, share: parts[top] / total, total };
}

const NOUN = { work: 'work', home: 'home', quality: 'quality time', fitness: 'fitness', meditation: 'meditation', spirituality: 'spirituality' };

/* One plain sentence about a finished week, never a verdict. */
export function weekSentence(picture, when = 'Last week') {
  if (!picture || !picture.logged) return when + ' was mostly just living.';
  if (picture.overflow) return when + ' ran fuller than your free hours.';
  const { top, share } = leaning(picture.parts);
  const spread = BUCKET_IDS.filter(k => picture.parts[k] > 0).length;
  if (share < 0.3 && spread >= 3) return when + ' had a little of everything.';
  return when + ' leaned into ' + NOUN[top] + '.';
}

/* Weeks lived at an instant, from a birth date (YYYY-MM-DD), or null. */
export function weeksLived(dob, now = Date.now()) {
  const t = Date.parse(String(dob || '') + 'T00:00:00');
  if (!Number.isFinite(t) || t >= now) return null;
  return Math.floor((now - t) / (7 * 86400000));
}
