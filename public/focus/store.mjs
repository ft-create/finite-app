import { validateDen, countedSessions, denSecondsWithin } from './den.mjs';
/* FINITE — Focus: the data model, pure and testable.

   A session is one stretch of uninterrupted attention, named by where it
   went. It is derived from timestamps (startedAt, endedAt, pauses), never
   from accumulated ticks, so a phone that sleeps mid-session loses nothing
   and nothing can drift. There are no streaks, goals, scores or targets in
   this module, and there must never be: Finite shows where time went, it
   does not say what anyone owes.

   No DOM, no Firebase. The element (focus.mjs) renders it; cloud/sync.js
   moves it; both import from here. */

import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)

export const SCHEMA_VERSION = 1;

/* The six buckets of free time (docs/brand/FREE-TIME-SPEC.md §2):
   Work · Home · Quality time · Fitness · Meditation · Spirituality.
   `ironcade` marks the two IronCade can also hold, `gul` the one GUL can,
   when the person turns that connection on. Work is the one that can be
   named further, by subject: study is part of Work.

   Concrete identity: the interface is grey, and each bucket's hue is the
   one hint of colour that appears once time was actually given. Every hue
   also carries its initial (W H Q F M S) so colour is never the only
   signal. Meditation is white: its hint is an absence (drawn with an ink
   outline).

   Legacy ids stay readable (LEGACY_CATEGORIES): Friendship and Family were
   merged into Quality time; Study became part of Work, keeping its
   subject. The rules still accept the old ids so existing documents stay
   valid until they are rewritten. */
export const CATEGORIES = Object.freeze([
  { id: 'work',         label: 'Work',         hue: '#222BA5', initial: 'W', ironcade: false, gul: false },
  { id: 'home',         label: 'Home',         hue: '#7A5536', initial: 'H', ironcade: false, gul: false },
  { id: 'quality',      label: 'Quality time', hue: '#C75179', initial: 'Q', ironcade: false, gul: false },
  { id: 'fitness',      label: 'Fitness',      hue: '#C6CF2F', initial: 'F', ironcade: true,  gul: false },
  { id: 'meditation',   label: 'Meditation',   hue: '#FFFFFF', initial: 'M', ironcade: true,  gul: false },
  { id: 'spirituality', label: 'Spirituality', hue: '#6EA353', initial: 'S', ironcade: false, gul: true  }
].map(c => Object.freeze(c)));
export const CATEGORY_IDS = Object.freeze(CATEGORIES.map(c => c.id));
/* The free-time buckets are the categories; the second name reads better
   in week.mjs and the weekly views. */
export const BUCKETS = CATEGORIES;
export const BUCKET_IDS = CATEGORY_IDS;
export const LEGACY_CATEGORIES = Object.freeze({ friendship: 'quality', family: 'quality', study: 'work' });
export const canonicalCategory = id => (Object.prototype.hasOwnProperty.call(LEGACY_CATEGORIES, id) ? LEGACY_CATEGORIES[id] : id);
/* A legacy record read as its bucket. Study keeps its subject and
   subjectId: it is Work with that subject. */
export const canonicalSession = s => (s && typeof s === 'object' && canonicalCategory(s.category) !== s.category ? { ...s, category: canonicalCategory(s.category) } : s);
const canonical = canonicalSession;
export const categoryById = id => CATEGORIES.find(c => c.id === canonicalCategory(id)) || null;

/* The one bucket whose sessions may carry a subject ("Work · Anatomy"). */
export const SUBJECT_CATEGORY = 'work';
export const takesSubject = id => canonicalCategory(id) === SUBJECT_CATEGORY;

/* Planned lengths offered by the timer, in minutes. 0 is open-ended. */
export const PLANNED_MINUTES = Object.freeze([25, 50, 90, 0]);

/* Shorter than this is a false start, not focus. The UI asks before keeping it. */
export const MIN_SECONDS = 60;
export const MAX_SECONDS = 12 * 3600;
export const MAX_NOTE = 140;
/* A subject name: "Anatomy", "Spanish", one line. */
export const MAX_SUBJECT = 60;
export const MAX_SUBJECT_ID = 64;

export const SOURCES = Object.freeze(['finite', 'ironcade']);

export function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'f-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/* ── the session record ─────────────────────────────────────────────────
   {
     id:         string (uuid)
     category:   one of CATEGORY_IDS (legacy ids are canonicalised on read)
     startedAt:  ms epoch
     endedAt:    ms epoch, > startedAt
     pauses:     [{ at: ms, until: ms }]   gaps inside the session, oldest first
     seconds:    focused seconds = (endedAt − startedAt − Σ pauses) / 1000, integer
     plannedMin: 0 | 25 | 50 | 90 (what was set, not what happened)
     note:       '' | ≤ MAX_NOTE chars, one line
     subject:    '' | ≤ MAX_SUBJECT chars, one line; '' unless category is 'work'
     subjectId:  '' | subject id ≤ MAX_SUBJECT_ID chars, when started from a subject
     tz:         IANA zone the session started in
     source:     'finite' | 'ironcade'
     ironcade:   { state: 'off'|'pending'|'sent'|'failed', at?: ms }   outbound share
     updatedAt:  ms epoch   (merge key: newest wins)
     deletedAt:  null | ms  (tombstone: never hard-delete)
   } */

export function focusedSeconds(startedAt, endedAt, pauses) {
  let paused = 0;
  for (const p of pauses || []) {
    const a = Math.max(p.at, startedAt), b = Math.min(p.until, endedAt);
    if (b > a) paused += b - a;
  }
  return Math.max(0, Math.round((endedAt - startedAt - paused) / 1000));
}

export function localZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
}

/* Builds a finished session from a timer's facts. Throws on nonsense; the
   element asks the person before it ever gets here with a short one. */
export function makeSession(input, now = Date.now()) {
  const s = {
    id: input.id || newId(),
    category: canonicalCategory(input.category),
    startedAt: Math.round(input.startedAt),
    endedAt: Math.round(input.endedAt == null ? now : input.endedAt),
    pauses: (input.pauses || []).map(p => ({ at: Math.round(p.at), until: Math.round(p.until) })),
    plannedMin: PLANNED_MINUTES.includes(input.plannedMin) ? input.plannedMin : 0,
    note: oneLine(input.note, MAX_NOTE),
    subject: cleanSubjectName(input.subject),
    subjectId: typeof input.subjectId === 'string' ? input.subjectId : '',
    tz: input.tz || localZone(),
    source: SOURCES.includes(input.source) ? input.source : 'finite',
    recording: input.recording === 'manual' ? 'manual' : 'timer',
    ironcade: input.ironcade && typeof input.ironcade === 'object' ? { ...input.ironcade } : { state: 'off' },
    updatedAt: Math.round(input.updatedAt == null ? now : input.updatedAt),
    deletedAt: input.deletedAt == null ? null : Math.round(input.deletedAt)
  };
  s.seconds = focusedSeconds(s.startedAt, s.endedAt, s.pauses);
  const problem = validate(s);
  if (problem) throw new Error(problem);
  return s;
}

/* ── a block of time, said rather than timed ────────────────────────────
   Quality time is not a timer: nobody sets one for an evening with friends.
   The person says "3 hours" after the fact, and that is kept as an
   ordinary session that ended now and started `hours` earlier, open-ended,
   with no pauses. It validates like any other record and the rules do not
   know the difference. Half-hour steps, up to twelve hours. */
export const BLOCK_HOURS = Object.freeze([1, 2, 3, 5]);
export const BLOCK_STEP_HOURS = 0.5;
export const MAX_BLOCK_HOURS = MAX_SECONDS / 3600;

export function validBlockHours(hours) {
  return Number.isFinite(hours) && hours > 0 && hours <= MAX_BLOCK_HOURS && Number.isInteger(hours / BLOCK_STEP_HOURS);
}

export function makeBlock({ category = 'quality', hours, note = '', now = Date.now(), tz } = {}) {
  if (!validBlockHours(hours)) throw new Error('bad block length');
  const endedAt = Math.round(now);
  return makeSession({ category, startedAt: endedAt - hours * 3600000, endedAt, pauses: [], plannedMin: 0, note, tz, source: 'finite', recording: 'manual' }, endedAt);
}

/* Returns '' when the record is sound, else a plain reason. The same rules
   are mirrored in firestore.rules; keep them in step. */
export function validate(s) {
  if (s?.source === 'den') return validateDen(s);
  if (!s || typeof s !== 'object') return 'not a session';
  if (typeof s.id !== 'string' || !s.id || s.id.length > 64) return 'bad id';
  if (!CATEGORY_IDS.includes(s.category)) return 'unknown category';
  if (!Number.isFinite(s.startedAt) || !Number.isFinite(s.endedAt)) return 'bad times';
  if (s.endedAt <= s.startedAt) return 'ended before it started';
  if (!Array.isArray(s.pauses) || s.pauses.length > 200) return 'bad pauses';
  for (const p of s.pauses) {
    if (!Number.isFinite(p.at) || !Number.isFinite(p.until) || p.until < p.at) return 'bad pause';
    if (p.at < s.startedAt || p.until > s.endedAt) return 'pause outside session';
  }
  if (!Number.isInteger(s.seconds) || s.seconds < 0 || s.seconds > MAX_SECONDS) return 'bad seconds';
  if (s.seconds !== focusedSeconds(s.startedAt, s.endedAt, s.pauses)) return 'seconds do not match times';
  if (!PLANNED_MINUTES.includes(s.plannedMin)) return 'bad planned length';
  if (typeof s.note !== 'string' || s.note.length > MAX_NOTE || /[\r\n]/.test(s.note)) return 'bad note';
  if (typeof s.subject !== 'string' || s.subject.length > MAX_SUBJECT || /[\r\n]/.test(s.subject) || s.subject !== s.subject.trim()) return 'bad subject';
  if (typeof s.subjectId !== 'string' || s.subjectId.length > MAX_SUBJECT_ID) return 'bad subject id';
  if (s.category !== SUBJECT_CATEGORY && (s.subject !== '' || s.subjectId !== '')) return 'subject outside work';
  if (typeof s.tz !== 'string' || !s.tz || s.tz.length > 64) return 'bad zone';
  if (!SOURCES.includes(s.source)) return 'bad source';
  if (s.recording !== undefined && !['manual', 'timer'].includes(s.recording)) return 'bad recording type';
  if (!s.ironcade || !['off', 'pending', 'sent', 'failed'].includes(s.ironcade.state)) return 'bad share state';
  if (!Number.isFinite(s.updatedAt)) return 'bad updatedAt';
  if (!(s.deletedAt === null || Number.isFinite(s.deletedAt))) return 'bad deletedAt';
  return '';
}

export function isLive(s) { return !!s && s.deletedAt === null; }

export function tombstone(s, now = Date.now()) {
  return { ...s, deletedAt: now, updatedAt: now };
}

/* ── merging ────────────────────────────────────────────────────────────
   Newest updatedAt wins per id. Equal timestamps: a tombstone wins, so an
   erase never silently resurrects. Input order is irrelevant. */
export function mergeSessions(...lists) {
  const byId = new Map();
  for (const list of lists) for (const item of list || []) {
    const raw = canonical(item);
    if (validate(raw)) continue;
    const cur = byId.get(raw.id);
    if (!cur || (raw.source === 'den' && cur.source === 'den' ? raw.revision > cur.revision : raw.updatedAt > cur.updatedAt || (raw.updatedAt === cur.updatedAt && raw.deletedAt !== null && cur.deletedAt === null))) byId.set(raw.id, raw);
  }
  return [...byId.values()].sort((a, b) => a.startedAt - b.startedAt);
}

/* ── local persistence (storage is injected; localStorage in the app) ── */
export const STORAGE_PREFIX = 'finite.focus';
export const storageKey = identity => STORAGE_PREFIX + '.' + (identity ? 'uid_' + identity : 'guest');

export function loadLocal(storage, identity) {
  try {
    const raw = storage.getItem(storageKey(identity));
    if (!raw) return [];
    const rec = JSON.parse(raw);
    if (!rec || rec.version !== SCHEMA_VERSION || !Array.isArray(rec.sessions)) return [];
    return mergeSessions(rec.sessions);
  } catch (e) { return []; }
}

export function saveLocal(storage, identity, sessions) {
  try {
    storage.setItem(storageKey(identity), JSON.stringify({ version: SCHEMA_VERSION, savedAt: Date.now(), sessions: mergeSessions(sessions) }));
    return { ok: true };
  } catch (e) { return { ok: false, error: e }; }
}

/* ── calendar arithmetic in a zone ──────────────────────────────────────
   Finite shows days as the person lived them, so every bucket boundary is
   computed in the session's zone (or the viewer's), never in UTC. */
export function zonedParts(ms, tz) { return parts(ms, tz); }

function parts(ms, tz) {
  const f = new Intl.DateTimeFormat(globalThis.FiniteFormat.FIXED_LOCALE, { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, min: +o.minute, s: +o.second, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}

/* ms at local midnight of the civil date (y, m, d) in tz. Two-pass: guess
   UTC, measure the zone offset at that instant, correct, re-measure, so
   DST transition days land right. */
export function zonedMidnight(y, m, d, tz) {
  let guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  for (let i = 0; i < 2; i++) {
    const p = parts(guess, tz);
    const asUTC = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    guess += Date.UTC(y, m - 1, d) - asUTC;
  }
  return guess;
}

export function dayKey(ms, tz) {
  const p = parts(ms, tz);
  return p.y + '-' + String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
}

export const VIEWS = Object.freeze(['day', 'week', 'month', 'half', 'year']);

/* The period containing `anchor`, for a view. Weeks start on Monday. */
export function periodFor(view, anchorMs, tz) {
  const p = parts(anchorMs, tz);
  const mid = (y, m, d) => zonedMidnight(y, m, d, tz);
  if (view === 'day') return { start: mid(p.y, p.m, p.d), end: mid(p.y, p.m, p.d + 1) };
  if (view === 'week') { const back = (p.wd + 6) % 7; return { start: mid(p.y, p.m, p.d - back), end: mid(p.y, p.m, p.d - back + 7) }; }
  if (view === 'month') return { start: mid(p.y, p.m, 1), end: mid(p.y, p.m + 1, 1) };
  if (view === 'half') { const m0 = p.m <= 6 ? 1 : 7; return { start: mid(p.y, m0, 1), end: mid(p.y, m0 + 6, 1) }; }
  if (view === 'year') return { start: mid(p.y, 1, 1), end: mid(p.y + 1, 1, 1) };
  throw new Error('unknown view');
}

export function shiftPeriod(view, anchorMs, tz, delta) {
  const p = parts(anchorMs, tz);
  const mid = (y, m, d) => zonedMidnight(y, m, d, tz);
  if (view === 'day') return mid(p.y, p.m, p.d + delta);
  if (view === 'week') return mid(p.y, p.m, p.d + 7 * delta);
  if (view === 'month') return mid(p.y, p.m + delta, 1);
  if (view === 'half') return mid(p.y, p.m + 6 * delta, 1);
  if (view === 'year') return mid(p.y + delta, 1, 1);
  throw new Error('unknown view');
}

/* Bucket edges inside a period: day→hours, week→days, month→days,
   half→weeks, year→months. Each bucket: { start, end, label }. */
export function bucketsFor(view, period, tz) {
  const out = [];
  const mid = (y, m, d) => zonedMidnight(y, m, d, tz);
  if (view === 'day') {
    for (let h = 0; h < 24; h++) {
      const start = period.start + h * 3600000;
      out.push({ start, end: Math.min(start + 3600000, period.end), label: String(h).padStart(2, '0') });
    }
    return out;
  }
  let cursor = period.start;
  while (cursor < period.end) {
    const p = parts(cursor, tz);
    let next, label;
    if (view === 'week' || view === 'month') { next = mid(p.y, p.m, p.d + 1); label = view === 'week' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][(p.wd + 6) % 7] : String(p.d); }
    else if (view === 'half') { next = Math.min(mid(p.y, p.m, p.d + 7), period.end); label = p.m + '/' + p.d; }
    else { next = mid(p.y, p.m + 1, 1); label = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.m - 1]; }
    out.push({ start: cursor, end: next, label });
    cursor = next;
  }
  return out;
}

function emptyTotals() { const t = {}; for (const id of CATEGORY_IDS) t[id] = 0; return t; }

/* Focused seconds of a session falling inside [a, b), pauses excluded. */
export function secondsWithin(s, a, b) {
  if (s.source === 'den') return denSecondsWithin(s, a, b);
  const lo = Math.max(s.startedAt, a), hi = Math.min(s.endedAt, b);
  if (hi <= lo) return 0;
  return focusedSeconds(lo, hi, s.pauses);
}

/* Where time went in a period.
   { view, period, buckets:[{start,end,label,totals,seconds}], totals,
     seconds, sessions:n, longest:{seconds,category}|null, top:category|null } */
export function summarize(sessions, { view, anchor, tz }) {
  const period = periodFor(view, anchor, tz);
  const buckets = bucketsFor(view, period, tz).map(b => ({ ...b, totals: emptyTotals(), seconds: 0 }));
  const totals = emptyTotals();
  let seconds = 0, count = 0, longest = null;
  for (const s of countedSessions(sessions)) {
    if (!isLive(s)) continue;
    const inPeriod = secondsWithin(s, period.start, period.end);
    if (!inPeriod) continue;
    const cat = canonicalCategory(s.category);
    if (!Object.prototype.hasOwnProperty.call(totals, cat)) continue;
    count++;
    totals[cat] += inPeriod; seconds += inPeriod;
    if (!longest || s.seconds > longest.seconds) longest = { seconds: s.seconds, category: cat, id: s.id };
    for (const b of buckets) { const sec = secondsWithin(s, b.start, b.end); if (sec) { b.totals[cat] += sec; b.seconds += sec; } }
  }
  let top = null;
  for (const id of CATEGORY_IDS) if (totals[id] > 0 && (top === null || totals[id] > totals[top])) top = id;
  return { view, period, buckets, totals, seconds, sessions: count, longest, top };
}

/* "2 h 05 min", "45 min", "under a minute" — plain, never a score. */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return s === 0 ? '0 min' : 'under a minute';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  if (h === 0) return m + ' min';
  return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') + ' min' : '');
}

/* The timer's readout: "25:00", "1:05:00". Never negative. */
export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = String(m).padStart(2, '0'), ss = String(sec).padStart(2, '0');
  return h ? h + ':' + mm + ':' + ss : mm + ':' + ss;
}

/* ── editing a kept session ─────────────────────────────────────────────
   Only the category, the subject and the note may change after the fact;
   the clock facts are what happened. Leaving Work clears the subject.
   Returns the new record or throws. */
export function editSession(s, patch, now = Date.now()) {
  /* Strictly newer than the record it replaces, so two edits inside one
     millisecond (or a held clock) cannot tie and lose the second. */
  const next = { ...s, subject: s.subject || '', subjectId: s.subjectId || '', updatedAt: Math.max(Math.round(now), (Number(s.updatedAt) || 0) + 1) };
  if (patch.category !== undefined) next.category = canonicalCategory(patch.category);
  if (patch.note !== undefined) next.note = oneLine(patch.note, MAX_NOTE);
  if (patch.subject !== undefined) next.subject = cleanSubjectName(patch.subject);
  if (patch.subjectId !== undefined) next.subjectId = typeof patch.subjectId === 'string' ? patch.subjectId : '';
  if (next.category !== SUBJECT_CATEGORY) { next.subject = ''; next.subjectId = ''; }
  const problem = validate(next);
  if (problem) throw new Error(problem);
  return next;
}

/* ── the in-progress timer ──────────────────────────────────────────────
   { id, category, subject, subjectId, startedAt, plannedMin,
     pauses:[{at,until}], pausedAt:null|ms, tz, remind:bool, notified:bool }
   Stored beside the sessions so a reload (or a phone that slept) resumes
   exactly where the clock says it is. */
export const liveKey = identity => storageKey(identity) + '.live';

export function loadLive(storage, identity) {
  try {
    const raw = storage.getItem(liveKey(identity));
    if (!raw) return null;
    const live = canonical(JSON.parse(raw));
    if (!live || !CATEGORY_IDS.includes(live.category) || !Number.isFinite(live.startedAt)) return null;
    const study = live.category === SUBJECT_CATEGORY;
    return { id: typeof live.id === 'string' && live.id ? live.id : newId(), category: live.category, startedAt: live.startedAt,
      subject: study ? cleanSubjectName(live.subject) : '',
      subjectId: study && typeof live.subjectId === 'string' ? live.subjectId.slice(0, MAX_SUBJECT_ID) : '',
      plannedMin: PLANNED_MINUTES.includes(live.plannedMin) ? live.plannedMin : 0,
      pauses: Array.isArray(live.pauses) ? live.pauses.filter(p => Number.isFinite(p.at) && Number.isFinite(p.until) && p.until >= p.at) : [],
      pausedAt: Number.isFinite(live.pausedAt) ? live.pausedAt : null,
      tz: typeof live.tz === 'string' && live.tz ? live.tz : localZone(), remind: !!live.remind, notified: !!live.notified };
  } catch (e) { return null; }
}

export function saveLive(storage, identity, live) {
  try {
    if (live) storage.setItem(liveKey(identity), JSON.stringify(live)); else storage.removeItem(liveKey(identity));
    return { ok: true };
  } catch (e) { return { ok: false, error: e }; }
}

/* Everything the running view shows, derived from the clock at `now`.
   { focused, remaining|null, planned, paused, done, progress } */
export function liveState(live, now) {
  const end = Math.max(now, live.startedAt);
  const pauses = live.pausedAt === null ? live.pauses : [...live.pauses, { at: live.pausedAt, until: Math.max(live.pausedAt, end) }];
  const focused = focusedSeconds(live.startedAt, end, pauses);
  const planned = live.plannedMin * 60;
  const remaining = planned ? Math.max(0, planned - focused) : null;
  return { focused, remaining, planned, paused: live.pausedAt !== null, done: planned > 0 && focused >= planned, progress: planned ? Math.min(1, focused / planned) : 0, pauses };
}

/* ── period titles ──────────────────────────────────────────────────────
   "Tuesday, 13 October" · "13–19 October" · "October 2026" ·
   "July – December 2026" · "2026". The year is spelled out for a day or a
   week only when it is not the current one. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function periodTitle(view, period, tz, now = Date.now()) {
  const a = parts(period.start, tz), b = parts(period.end - 1, tz), thisYear = parts(now, tz).y;
  if (view === 'day') return WEEKDAYS[a.wd] + ', ' + a.d + ' ' + MONTHS[a.m - 1] + (a.y === thisYear ? '' : ' ' + a.y);
  if (view === 'week') {
    if (a.y !== b.y) return a.d + ' ' + MONTHS[a.m - 1] + ' ' + a.y + ' – ' + b.d + ' ' + MONTHS[b.m - 1] + ' ' + b.y;
    const year = a.y === thisYear ? '' : ' ' + a.y;
    if (a.m !== b.m) return a.d + ' ' + MONTHS[a.m - 1] + ' – ' + b.d + ' ' + MONTHS[b.m - 1] + year;
    return a.d + '–' + b.d + ' ' + MONTHS[a.m - 1] + year;
  }
  if (view === 'month') return MONTHS[a.m - 1] + ' ' + a.y;
  if (view === 'half') return MONTHS[a.m - 1] + ' – ' + MONTHS[b.m - 1] + ' ' + a.y;
  if (view === 'year') return String(a.y);
  throw new Error('unknown view');
}

/* "today's" when the period holds `now`, else "that day's" — and so on. */
export function periodNoun(view, period, now) {
  const current = now >= period.start && now < period.end;
  if (view === 'day') return current ? "today's" : "that day's";
  const name = { week: 'week', month: 'month', half: 'half-year', year: 'year' }[view];
  return (current ? 'this ' : 'that ') + name + "'s";
}

/* One calm sentence. Never a comparison with a target, never a verdict. */
export function focusSentence(summary, now = Date.now()) {
  if (!summary.seconds) return "Nothing recorded yet. That's allowed.";
  const noun = periodNoun(summary.view, summary.period, now);
  const top = categoryById(summary.top);
  const portion = summary.totals[summary.top];
  if (portion === summary.seconds) return 'All of ' + noun + ' time went to ' + top.label + ' — ' + formatDuration(summary.seconds) + '.';
  return 'Most of ' + noun + ' time went to ' + top.label + ' — ' + formatDuration(portion) + ' of ' + formatDuration(summary.seconds) + '.';
}

/* IronCade minutes inside a period, from the host-supplied
   { days: { 'YYYY-MM-DD': { fitnessMin, meditationMin } } }. Informational. */
export function externalMinutes(external, period, tz) {
  const out = { fitness: 0, meditation: 0 };
  const days = external && external.days;
  if (!days) return out;
  const lo = dayKey(period.start, tz), hi = dayKey(period.end - 1, tz);
  for (const key of Object.keys(days)) {
    if (key < lo || key > hi) continue;
    const d = days[key] || {};
    out.fitness += Number(d.fitnessMin) || 0;
    out.meditation += Number(d.meditationMin) || 0;
  }
  return out;
}

/* ── subjects ───────────────────────────────────────────────────────────
   Work can be named further: "Anatomy", "Spanish" (study is part of
   Work; legacy Study sessions are Work with their subject). A subject is a name
   the person added, never a target. Archived subjects are kept (never
   deleted) and their sessions still count.
   {
     id:             string (uuid)
     name:           1..MAX_SUBJECT chars, one line, unique among live ones (case-insensitive)
     createdAt:      ms epoch
     archivedAt:     null | ms
     lastPlannedMin: 0 | 25 | 50 | 90   (what the Study button will offer next)
     updatedAt:      ms epoch   (merge key: newest wins)
   } */

/* ── free text: clipping that never splits a character ─────────────────
   The limits (MAX_NOTE, MAX_SUBJECT) are UTF-16 lengths, because that is
   what validate(), the input's maxlength and firestore.rules all measure.
   A plain .slice() at the limit can cut an emoji in half and leave a lone
   surrogate, which then renders as a replacement box and is not valid
   Unicode. clipText keeps whole user-perceived characters (grapheme
   clusters: a flag, a skin tone, a family joined by ZWJ) and stops before
   the one that would cross the limit; without Intl.Segmenter it keeps
   whole code points. The result is never longer than `max`. */
const SEGMENTER = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export function clipText(value, max) {
  const str = String(value == null ? '' : value);
  if (str.length <= max) return str;
  let out = '';
  if (SEGMENTER) {
    for (const { segment } of SEGMENTER.segment(str)) {
      if (out.length + segment.length > max) break;
      out += segment;
    }
    return out;
  }
  for (const ch of str) {
    if (out.length + ch.length > max) break;
    out += ch;
  }
  return out;
}
/* One line: whitespace runs collapse to a space, ends trimmed, clipped. */
function oneLine(value, max) {
  return clipText(String(value == null ? '' : value).replace(/\s+/g, ' ').trim(), max).trim();
}

/* Names are compared and stored in Unicode NFC, so "Café" typed with a
   precomposed é and "Café" typed as e + combining accent are one subject. */
export function cleanSubjectName(name) {
  return oneLine(String(name == null ? '' : name).normalize('NFC'), MAX_SUBJECT);
}

export const sameName = (a, b) => cleanSubjectName(a).toLowerCase() === cleanSubjectName(b).toLowerCase();

export function validateSubject(s) {
  if (!s || typeof s !== 'object') return 'not a subject';
  if (typeof s.id !== 'string' || !s.id || s.id.length > MAX_SUBJECT_ID) return 'bad id';
  if (typeof s.name !== 'string' || !s.name || s.name.length > MAX_SUBJECT || /[\r\n]/.test(s.name) || s.name !== s.name.trim()) return 'bad name';
  if (!Number.isFinite(s.createdAt)) return 'bad createdAt';
  if (!(s.archivedAt === null || Number.isFinite(s.archivedAt))) return 'bad archivedAt';
  if (!PLANNED_MINUTES.includes(s.lastPlannedMin)) return 'bad planned length';
  if (!Number.isFinite(s.updatedAt)) return 'bad updatedAt';
  return '';
}

/* Builds a subject from a name. Throws when the name is empty. */
export function makeSubject(name, now = Date.now(), extra = {}) {
  const s = { id: extra.id || newId(), name: cleanSubjectName(name), createdAt: Math.round(extra.createdAt == null ? now : extra.createdAt),
    archivedAt: extra.archivedAt == null ? null : Math.round(extra.archivedAt),
    lastPlannedMin: PLANNED_MINUTES.includes(extra.lastPlannedMin) ? extra.lastPlannedMin : 0,
    updatedAt: Math.round(extra.updatedAt == null ? now : extra.updatedAt) };
  const problem = validateSubject(s);
  if (problem) throw new Error(problem);
  return s;
}

export const isLiveSubject = s => !!s && s.archivedAt === null;

/* The live subject with this name, if any (case-insensitive). */
export function findSubject(subjects, name) {
  return (subjects || []).find(s => isLiveSubject(s) && sameName(s.name, name)) || null;
}

/* Drops invalid records, keeps the newest updatedAt per id (equal: the
   archived one wins, so an archive never silently reappears), sorts by name. */
export function normalizeSubjects(list) {
  const byId = new Map();
  for (const raw of list || []) {
    if (validateSubject(raw)) continue;
    const cur = byId.get(raw.id);
    if (!cur || raw.updatedAt > cur.updatedAt || (raw.updatedAt === cur.updatedAt && raw.archivedAt !== null && cur.archivedAt === null)) byId.set(raw.id, raw);
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.createdAt - b.createdAt);
}

export function mergeSubjects(...lists) {
  return normalizeSubjects(lists.flatMap(l => l || []));
}

export const subjectsKey = identity => storageKey(identity) + '.subjects';

export function loadSubjects(storage, identity) {
  try {
    const raw = storage.getItem(subjectsKey(identity));
    if (!raw) return [];
    const rec = JSON.parse(raw);
    if (!rec || rec.version !== SCHEMA_VERSION || !Array.isArray(rec.subjects)) return [];
    return normalizeSubjects(rec.subjects);
  } catch (e) { return []; }
}

export function saveSubjects(storage, identity, list) {
  try {
    storage.setItem(subjectsKey(identity), JSON.stringify({ version: SCHEMA_VERSION, savedAt: Date.now(), subjects: normalizeSubjects(list) }));
    return { ok: true };
  } catch (e) { return { ok: false, error: e }; }
}

/* Which subject a Work (or legacy Study) session belongs to: its subjectId first, then its
   subject name (case-insensitive). Archived subjects still match. */
export function subjectOf(session, subjects) {
  if (!session || !takesSubject(session.category)) return null;
  if (session.subjectId) { const byId = subjects.find(s => s.id === session.subjectId); if (byId) return byId; }
  if (session.subject) return subjects.find(s => sameName(s.name, session.subject)) || null;
  return null;
}

/* Where Work time went, by subject, inside [a, b).
   → [{ id, name, seconds, sessions, lastAt }], most time first. Every
   subject in `subjects` gets a row (seconds may be 0); a session whose
   subject name matches no subject gets a row with id ''. Unnamed Work
   sessions are not listed. */
function subjectRows(sessions, subjects, a, b) {
  const rows = new Map();
  for (const s of subjects || []) rows.set(s.id, { id: s.id, name: s.name, seconds: 0, sessions: 0, lastAt: null });
  for (const s of sessions || []) {
    if (!isLive(s) || !takesSubject(s.category)) continue;
    const sec = secondsWithin(s, a, b);
    if (!sec) continue;
    const subject = subjectOf(s, subjects || []);
    let row;
    if (subject) row = rows.get(subject.id);
    else if (s.subject) { const key = 'name:' + s.subject.toLowerCase(); row = rows.get(key); if (!row) { row = { id: '', name: s.subject, seconds: 0, sessions: 0, lastAt: null }; rows.set(key, row); } }
    else continue;
    row.seconds += sec; row.sessions++;
    if (row.lastAt === null || s.endedAt > row.lastAt) row.lastAt = s.endedAt;
  }
  return [...rows.values()].sort((x, y) => y.seconds - x.seconds || x.name.localeCompare(y.name, undefined, { sensitivity: 'base' }));
}

export function subjectTotals(sessions, subjects, { view, anchor, tz }) {
  const period = periodFor(view, anchor, tz);
  return subjectRows(sessions, subjects, period.start, period.end);
}

export function subjectTotalsAll(sessions, subjects) {
  return subjectRows(sessions, subjects, -Infinity, Infinity);
}

/* "Work · Anatomy" for a named Work session, else the bucket label. */
export function sessionLabel(s) {
  const c = categoryById(s.category);
  const label = c ? c.label : '';
  return takesSubject(s.category) && s.subject ? label + ' · ' + s.subject : label;
}

/* "today" · "yesterday" · "Tuesday" (within the week) · "3 October" ·
   "3 October 2025". For "Last studied …". */
export function relativeDay(ms, now, tz) {
  const a = parts(ms, tz), b = parts(now, tz);
  const days = Math.round((zonedMidnight(b.y, b.m, b.d, tz) - zonedMidnight(a.y, a.m, a.d, tz)) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return WEEKDAYS[a.wd];
  return a.d + ' ' + MONTHS[a.m - 1] + (a.y === b.y ? '' : ' ' + a.y);
}
