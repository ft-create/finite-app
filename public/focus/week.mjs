import { countedSessions } from './den.mjs';
/* FINITE — Weeks and committed time: the free-hour budget, pure and testable.

   A week is 168 hours. Some are already spoken for (committed time: usual
   work, sleep, other fixed hours). The rest are free hours, and Finite
   budgets those across the six buckets, showing what was intended against
   what was lived (docs/brand/FREE-TIME-SPEC.md §2).

   No DOM, no Firebase. cloud/sync.js moves these records; the screens
   render them. Nothing here scores, ranks or nudges: "Just living" is the
   free time not logged to a bucket, and it counts too. */

import { BUCKET_IDS, SCHEMA_VERSION, canonicalCategory, isLive, secondsWithin, zonedMidnight, zonedParts, storageKey, localZone } from './store.mjs';

export const HOURS_IN_WEEK = 168;
const DAY = 86400000;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
/* Hours derived from seconds carry float noise; keep six decimals. */
const tidy = h => Math.round(h * 1e6) / 1e6;
const emptyBuckets = () => { const o = {}; for (const id of BUCKET_IDS) o[id] = 0; return o; };
const sum = o => tidy(BUCKET_IDS.reduce((n, id) => n + (o[id] || 0), 0));

/* ── committed time ─────────────────────────────────────────────────────
   finiteUsers/{uid}/finite/commitments (and the same shape locally):
   { workHours 0–100 (per week), sleepHours 0–14 (per night),
     otherHours 0–100 (per week), updatedAt ms }
   A missing record means "not set yet": onboarding asks. Never scored. */
export const COMMITMENT_FIELDS = Object.freeze(['workHours', 'sleepHours', 'otherHours']);
export const COMMITMENT_DEFAULTS = Object.freeze({ workHours: 40, sleepHours: 7.5, otherHours: 5 });
export const COMMITMENT_BOUNDS = Object.freeze({
  workHours: Object.freeze({ min: 0, max: 100 }),
  sleepHours: Object.freeze({ min: 0, max: 14 }),
  otherHours: Object.freeze({ min: 0, max: 100 })
});

/* Always returns a full record: missing or non-numeric fields take the
   default, numbers are clamped into bounds, updatedAt is 0 when unknown. */
export function normalizeCommitments(c) {
  const src = isObj(c) ? c : {};
  const out = {};
  for (const k of COMMITMENT_FIELDS) {
    const v = src[k], b = COMMITMENT_BOUNDS[k];
    out[k] = typeof v === 'number' && Number.isFinite(v) ? Math.min(b.max, Math.max(b.min, v)) : COMMITMENT_DEFAULTS[k];
  }
  out.updatedAt = typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) ? Math.round(src.updatedAt) : 0;
  return out;
}

/* The three numbers without the timestamp: the per-week snapshot. */
export function commitmentValues(c) {
  const n = normalizeCommitments(c);
  return { workHours: n.workHours, sleepHours: n.sleepHours, otherHours: n.otherHours };
}

/* '' when sound, else a plain reason. Mirrors firestore.rules
   (finite/commitments, and the snapshot inside a week). */
export function validateCommitments(c, { snapshot = false } = {}) {
  if (!isObj(c)) return 'not commitments';
  const allowed = snapshot ? COMMITMENT_FIELDS : [...COMMITMENT_FIELDS, 'updatedAt'];
  for (const k of Object.keys(c)) if (!allowed.includes(k)) return 'unexpected field ' + k;
  for (const k of COMMITMENT_FIELDS) {
    const v = c[k], b = COMMITMENT_BOUNDS[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < b.min || v > b.max) return 'bad ' + k;
  }
  if (!snapshot && (typeof c.updatedAt !== 'number' || !Number.isFinite(c.updatedAt))) return 'bad updatedAt';
  return '';
}

export function makeCommitments(input = {}, now = Date.now()) {
  return { ...commitmentValues(input), updatedAt: Math.round(now) };
}

/* 168 − sleep×7 − work − other, floored at 0. The budget. */
export function freeHours(c) {
  const n = normalizeCommitments(c);
  return tidy(Math.max(0, HOURS_IN_WEEK - n.sleepHours * 7 - n.workHours - n.otherHours));
}

/* Newest updatedAt wins; invalid records are ignored; null when none. */
export function mergeCommitments(...docs) {
  let best = null;
  for (const d of docs) {
    if (!d || validateCommitments(d)) continue;
    if (!best || d.updatedAt > best.updatedAt) best = d;
  }
  return best ? { ...commitmentValues(best), updatedAt: best.updatedAt } : null;
}

export const commitmentsKey = identity => storageKey(identity) + '.commitments';

export function loadCommitments(storage, identity) {
  try {
    const raw = storage.getItem(commitmentsKey(identity));
    if (!raw) return null;
    const rec = JSON.parse(raw);
    if (!rec || rec.version !== SCHEMA_VERSION) return null;
    return mergeCommitments(rec.commitments);
  } catch (e) { return null; }
}

export function saveCommitments(storage, identity, c) {
  try {
    const clean = mergeCommitments(c);
    if (!clean) return { ok: false, error: new Error('bad commitments') };
    storage.setItem(commitmentsKey(identity), JSON.stringify({ version: SCHEMA_VERSION, savedAt: Date.now(), commitments: clean }));
    return { ok: true };
  } catch (e) { return { ok: false, error: e }; }
}

/* ── ISO weeks in the person's zone ─────────────────────────────────────
   `YYYY-Www`, weeks start on Monday, week 1 holds the year's first
   Thursday. The civil date is read in the zone, then the calendar
   arithmetic is done on that date alone, so DST never moves a boundary;
   the instants come from zonedMidnight. */
export const WEEK_ID_PATTERN = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;
const pad2 = n => String(n).padStart(2, '0');
const civil = ms => { const d = new Date(ms); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };

function isoWeekOfCivil(y, m, d) {
  const date = Date.UTC(y, m - 1, d);
  const dow = (new Date(date).getUTCDay() + 6) % 7;      // Monday 0
  const thursday = date + (3 - dow) * DAY;
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY / 7) + 1;
  return { year, week };
}

export function weeksInYear(year) { return isoWeekOfCivil(year, 12, 28).week; }

export function formatWeekId(year, week) { return String(year).padStart(4, '0') + '-W' + pad2(week); }

/* { year, week } or null for anything that is not a real ISO week. */
export function parseWeekId(id) {
  if (typeof id !== 'string' || !WEEK_ID_PATTERN.test(id)) return null;
  const year = +id.slice(0, 4), week = +id.slice(6);
  return week <= weeksInYear(year) ? { year, week } : null;
}

export function weekId(ms, tz = localZone()) {
  const p = zonedParts(ms, tz);
  const w = isoWeekOfCivil(p.y, p.m, p.d);
  return formatWeekId(w.year, w.week);
}

/* The civil Monday of an ISO week, as { y, m, d }. */
function mondayOf(year, week) {
  const jan4 = Date.UTC(year, 0, 4);
  const back = (new Date(jan4).getUTCDay() + 6) % 7;
  return civil(jan4 - back * DAY + (week - 1) * 7 * DAY);
}

/* { start, end } in ms: local Monday 00:00 to the next Monday 00:00 in tz.
   A DST week is 167 or 169 hours long; that is the truth of that week. */
export function weekRange(id, tz = localZone()) {
  const p = parseWeekId(id);
  if (!p) throw new Error('bad week id');
  const mon = mondayOf(p.year, p.week);
  return { start: zonedMidnight(mon.y, mon.m, mon.d, tz), end: zonedMidnight(mon.y, mon.m, mon.d + 7, tz) };
}

export function shiftWeekId(id, delta) {
  const p = parseWeekId(id);
  if (!p) throw new Error('bad week id');
  const mon = mondayOf(p.year, p.week);
  const next = civil(Date.UTC(mon.y, mon.m - 1, mon.d + 7 * delta));
  const w = isoWeekOfCivil(next.y, next.m, next.d);
  return formatWeekId(w.year, w.week);
}

/* ── the week record ────────────────────────────────────────────────────
   finiteUsers/{uid}/weeks/{weekId} (and the same shape locally):
   {
     weekId:      'YYYY-Www' (equals the document id)
     tz:          IANA zone the week is reckoned in
     intention:   { mode: 'balanced'|'lean', lean: bucketId|null, hours: { bucketId: 0–168 } }
                  lean is a bucket exactly when mode is 'lean'
     estimate:    { bucketId: 0–168 }   the person's own hours from the weekly dialogue
     commitments: { workHours, sleepHours, otherHours }   snapshot for this week
     closedAt:    null | ms   the weekly dialogue closed it
     updatedAt:   ms          merge key: newest wins
     deletedAt:   null | ms   tombstone; never hard-deleted while the account exists
   } */
export const WEEK_FIELDS = Object.freeze(['weekId', 'tz', 'intention', 'estimate', 'commitments', 'closedAt', 'updatedAt', 'deletedAt']);
export const INTENTION_MODES = Object.freeze(['balanced', 'lean']);

/* Bucket → hours, keeping only the six ids with finite numbers. Legacy ids
   are folded into their bucket. */
function cleanHours(map) {
  const out = {};
  if (!isObj(map)) return out;
  for (const k of Object.keys(map)) {
    const id = canonicalCategory(k), v = map[k];
    if (!BUCKET_IDS.includes(id) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    out[id] = has(out, id) ? out[id] + v : v;
  }
  return out;
}

export function normalizeIntention(i) {
  const src = isObj(i) ? i : {};
  const lean = canonicalCategory(src.lean);
  const mode = src.mode === 'lean' && BUCKET_IDS.includes(lean) ? 'lean' : 'balanced';
  return { mode, lean: mode === 'lean' ? lean : null, hours: cleanHours(src.hours) };
}

function hourMapProblem(m, name) {
  if (!isObj(m)) return 'bad ' + name;
  for (const k of Object.keys(m)) {
    if (!BUCKET_IDS.includes(k)) return 'unknown bucket in ' + name;
    const v = m[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > HOURS_IN_WEEK) return 'bad hours in ' + name;
  }
  return '';
}

/* '' when sound, else a plain reason. Mirrors firestore.rules (weeks). */
export function validateWeek(w) {
  if (!isObj(w)) return 'not a week';
  for (const k of Object.keys(w)) if (!WEEK_FIELDS.includes(k)) return 'unexpected field ' + k;
  for (const k of WEEK_FIELDS) if (!has(w, k)) return 'missing ' + k;
  if (!parseWeekId(w.weekId)) return 'bad weekId';
  if (typeof w.tz !== 'string' || !w.tz || w.tz.length > 64) return 'bad zone';
  const i = w.intention;
  if (!isObj(i)) return 'bad intention';
  for (const k of Object.keys(i)) if (!['mode', 'lean', 'hours'].includes(k)) return 'bad intention';
  if (!INTENTION_MODES.includes(i.mode)) return 'bad intention mode';
  if (i.mode === 'lean' ? !BUCKET_IDS.includes(i.lean) : i.lean !== null) return 'bad lean';
  const h = hourMapProblem(i.hours, 'intention'); if (h) return h;
  const e = hourMapProblem(w.estimate, 'estimate'); if (e) return e;
  const c = validateCommitments(w.commitments, { snapshot: true }); if (c) return c;
  if (!(w.closedAt === null || (typeof w.closedAt === 'number' && Number.isFinite(w.closedAt)))) return 'bad closedAt';
  if (typeof w.updatedAt !== 'number' || !Number.isFinite(w.updatedAt)) return 'bad updatedAt';
  if (!(w.deletedAt === null || (typeof w.deletedAt === 'number' && Number.isFinite(w.deletedAt)))) return 'bad deletedAt';
  return '';
}

/* Builds a week. `weekId` defaults to the one holding `now` in `tz`;
   commitments default to COMMITMENT_DEFAULTS (pass the person's own).
   Throws on nonsense, like makeSession. */
export function makeWeek(input = {}, now = Date.now()) {
  const tz = input.tz || localZone();
  const w = {
    weekId: input.weekId || weekId(now, tz),
    tz,
    intention: normalizeIntention(input.intention),
    estimate: cleanHours(input.estimate),
    commitments: commitmentValues(input.commitments),
    closedAt: input.closedAt == null ? null : Math.round(input.closedAt),
    updatedAt: Math.round(input.updatedAt == null ? now : input.updatedAt),
    deletedAt: input.deletedAt == null ? null : Math.round(input.deletedAt)
  };
  const problem = validateWeek(w);
  if (problem) throw new Error(problem);
  return w;
}

/* Changes intention, estimate, commitments or closedAt. updatedAt is
   strictly newer than the record it replaces, so two edits in one
   millisecond cannot tie. Returns the new record or throws. */
export function editWeek(w, patch = {}, now = Date.now()) {
  const next = { ...w, updatedAt: Math.max(Math.round(now), (Number(w.updatedAt) || 0) + 1) };
  if (patch.intention !== undefined) next.intention = normalizeIntention(patch.intention);
  if (patch.estimate !== undefined) next.estimate = cleanHours(patch.estimate);
  if (patch.commitments !== undefined) next.commitments = commitmentValues(patch.commitments);
  if (patch.closedAt !== undefined) next.closedAt = patch.closedAt == null ? null : Math.round(patch.closedAt);
  const problem = validateWeek(next);
  if (problem) throw new Error(problem);
  return next;
}

export const closeWeek = (w, now = Date.now()) => editWeek(w, { closedAt: now }, now);
export const isLiveWeek = w => !!w && w.deletedAt === null;
export const isClosedWeek = w => isLiveWeek(w) && w.closedAt !== null;
export function tombstoneWeek(w, now = Date.now()) {
  const at = Math.max(Math.round(now), (Number(w.updatedAt) || 0) + 1);
  return { ...w, deletedAt: at, updatedAt: at };
}

/* Newest updatedAt wins per weekId. Equal timestamps: a tombstone wins, so
   an erase never silently resurrects. Invalid records are dropped. Sorted
   by weekId (oldest first). */
export function mergeWeeks(...lists) {
  const byId = new Map();
  for (const list of lists) for (const w of list || []) {
    if (validateWeek(w)) continue;
    const cur = byId.get(w.weekId);
    if (!cur || w.updatedAt > cur.updatedAt || (w.updatedAt === cur.updatedAt && w.deletedAt !== null && cur.deletedAt === null)) byId.set(w.weekId, w);
  }
  return [...byId.values()].sort((a, b) => (a.weekId < b.weekId ? -1 : a.weekId > b.weekId ? 1 : 0));
}

export const weeksKey = identity => storageKey(identity) + '.weeks';

export function loadWeeks(storage, identity) {
  try {
    const raw = storage.getItem(weeksKey(identity));
    if (!raw) return [];
    const rec = JSON.parse(raw);
    if (!rec || rec.version !== SCHEMA_VERSION || !Array.isArray(rec.weeks)) return [];
    return mergeWeeks(rec.weeks);
  } catch (e) { return []; }
}

export function saveWeeks(storage, identity, weeks) {
  try {
    storage.setItem(weeksKey(identity), JSON.stringify({ version: SCHEMA_VERSION, savedAt: Date.now(), weeks: mergeWeeks(weeks) }));
    return { ok: true };
  } catch (e) { return { ok: false, error: e }; }
}

/* ── reconciling: never double-count ────────────────────────────────────
   timed = Σ timed sessions and hour logs inside the week, per bucket.
   lived = the person's estimate for a bucket if given, else timed. The two
   are never added together. */
export function timedHours(sessions, id, tz = localZone()) {
  const { start, end } = weekRange(id, tz);
  const out = emptyBuckets();
  for (const s of countedSessions(sessions)) {
    if (!isLive(s)) continue;
    const cat = canonicalCategory(s.category);
    if (!has(out, cat)) continue;
    const sec = secondsWithin(s, start, end);
    if (sec) out[cat] += sec / 3600;
  }
  for (const id2 of BUCKET_IDS) out[id2] = tidy(out[id2]);
  return out;
}

export const roundToHalfHour = h => Math.round(h * 2) / 2;

/* What the weekly dialogue pre-fills: timed, rounded to the half hour. */
export function prefillEstimate(sessions, id, tz = localZone()) {
  const t = timedHours(sessions, id, tz);
  for (const k of BUCKET_IDS) t[k] = roundToHalfHour(t[k]);
  return t;
}

/* `week` needs weekId (and tz; the viewer's zone otherwise). A week with
   no estimate is lived exactly as timed. */
export function livedHours(week, sessions) {
  const timed = timedHours(sessions, week.weekId, week.tz || localZone());
  const est = isObj(week.estimate) ? week.estimate : {};
  const out = {};
  for (const k of BUCKET_IDS) out[k] = typeof est[k] === 'number' && Number.isFinite(est[k]) ? est[k] : timed[k];
  return out;
}

/* Work beyond the usual work hours: the only part of Work in the budget. */
export function chosenWorkHours(lived, commitments) {
  return tidy(Math.max(0, ((lived && lived.work) || 0) - normalizeCommitments(commitments).workHours));
}

function regionsOf(parts) {
  return {
    peopleHome: tidy(parts.quality + parts.home),
    bodySpirit: tidy(parts.fitness + parts.meditation + parts.spirituality),
    chosenWork: parts.work
  };
}

/* The living Allotment for a week.
   `commitments` wins when given; pass null to use the week's own snapshot
   (the right choice for a closed week).
   → { free, parts: { work (chosen), home, quality, fitness, meditation,
       spirituality }, justLiving, overflow, regions: { peopleHome,
       bodySpirit, chosenWork }, lived, logged, scale, commitments }
   overflow: Σ parts > free ("This week ran fuller than your free hours");
   scale: the factor that fits the drawing inside the square (1 when not
   overflowing). */
export function allotment(week, sessions, commitments) {
  const c = normalizeCommitments(commitments != null ? commitments : week && week.commitments);
  const free = freeHours(c);
  const lived = livedHours(week, sessions);
  const parts = { work: chosenWorkHours(lived, c) };
  for (const k of BUCKET_IDS) if (k !== 'work') parts[k] = lived[k];
  const logged = sum(parts);
  const overflow = logged > free;
  return {
    free, parts, justLiving: tidy(Math.max(0, free - logged)), overflow, regions: regionsOf(parts),
    lived, logged, scale: overflow ? (logged ? free / logged : 0) : 1, commitments: c
  };
}

/* The intended split of free hours, same shape as allotment() (no lived).
   Buckets with hours given keep them; the rest share what is left of the
   free hours: evenly when balanced; when leaning, the leaned bucket takes
   half and the other five share the other half. */
export function intentionParts(week, commitments) {
  const c = normalizeCommitments(commitments != null ? commitments : week && week.commitments);
  const free = freeHours(c);
  const intention = normalizeIntention(week && week.intention);
  const given = intention.hours;
  const open = BUCKET_IDS.filter(k => !has(given, k));
  const weight = k => (intention.mode === 'lean' ? (k === intention.lean ? BUCKET_IDS.length - 1 : 1) : 1);
  const totalWeight = open.reduce((n, k) => n + weight(k), 0);
  const left = Math.max(0, free - BUCKET_IDS.reduce((n, k) => n + (has(given, k) ? given[k] : 0), 0));
  const parts = {};
  for (const k of BUCKET_IDS) parts[k] = tidy(has(given, k) ? given[k] : (totalWeight ? left * weight(k) / totalWeight : 0));
  const logged = sum(parts);
  const overflow = logged > free;
  return {
    free, parts, justLiving: tidy(Math.max(0, free - logged)), overflow, regions: regionsOf(parts),
    logged, scale: overflow ? (logged ? free / logged : 0) : 1, commitments: c,
    mode: intention.mode, lean: intention.lean, given: Object.keys(given)
  };
}

/* One entry per ISO week of `year` (52 or 53):
   { weekId, week (1–53), state: 'closed'|'current'|'open', future, record }
   closed = a live week record with closedAt (wins over current);
   current = holds `now` in tz; open = every other week, past or future. */
export function fieldOfWeeks(weeks, year, tz = localZone(), now = Date.now()) {
  const current = weekId(now, tz);
  const byId = new Map(mergeWeeks(weeks).filter(isLiveWeek).map(w => [w.weekId, w]));
  const out = [];
  const n = weeksInYear(year);
  for (let i = 1; i <= n; i++) {
    const id = formatWeekId(year, i), record = byId.get(id) || null;
    const state = record && record.closedAt !== null ? 'closed' : id === current ? 'current' : 'open';
    out.push({ weekId: id, week: i, state, future: id > current, record });
  }
  return out;
}
