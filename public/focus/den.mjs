// Den is a read-only import. Declared extra minutes belong to the completion date;
// recorded intervals keep their actual dates. Never fabricate a start time.
export function validateDen(s) {
  if (!s || s.source !== 'den' || !/^den_t_[A-Za-z0-9_-]{1,50}$/.test(s.id) || s.category !== 'work') return 'bad Den identity';
  if (!Number.isSafeInteger(s.revision) || s.revision < 1 || !Number.isFinite(s.updatedAt) || !(s.deletedAt === null || Number.isFinite(s.deletedAt))) return 'bad Den revision';
  if (!Number.isSafeInteger(s.startedAt) || s.startedAt < 1577836800000 || s.startedAt !== s.endedAt || !Number.isInteger(s.seconds) || s.seconds < 0 || s.seconds > 86400 || typeof s.alreadyLogged !== 'boolean') return 'bad Den duration';
  if (!Array.isArray(s.intervals) || s.intervals.length > 200) return 'bad Den intervals';
  let last = 0;
  for (const p of s.intervals) {
    if (!p || !Number.isSafeInteger(p.start) || !Number.isSafeInteger(p.end) || p.start < 1577836800000 || p.start < last || p.end <= p.start || p.end > s.endedAt || p.end - p.start > 3600000) return 'bad Den interval';
    last = p.end;
  }
  return '';
}
function subtract(parts, cuts) {
  for (const cut of cuts) parts = parts.flatMap(p => cut.end <= p.start || cut.start >= p.end ? [p] : [
    ...(cut.start > p.start ? [{ start: p.start, end: cut.start }] : []),
    ...(cut.end < p.end ? [{ start: cut.end, end: p.end }] : [])]);
  return parts;
}
export function countedSessions(sessions) {
  const live = (sessions || []).filter(s => s.deletedAt === null);
  const occupied = live.filter(s => s.source !== 'den' && ['work', 'study'].includes(s.category) && (s.recording === 'timer' || (s.recording === undefined && s.plannedMin > 0))).flatMap(s => subtract([{ start: s.startedAt, end: s.endedAt }], (s.pauses || []).map(p => ({ start: p.at, end: p.until }))));
  const computed = new Map();
  // Stable order keeps two Den records with the same interval from both counting it.
  for (const s of live.filter(s => s.source === 'den').sort((a, b) => a.endedAt - b.endedAt || a.id.localeCompare(b.id))) {
    let budget = s.alreadyLogged ? 0 : s.seconds * 1000;
    const selected = [];
    for (const p of s.intervals) {
      const length = Math.min(budget, p.end - p.start);
      if (length > 0) selected.push({ start: p.start, end: p.start + length });
      budget -= length;
    }
    const uncovered = subtract(selected, occupied);
    occupied.push(...selected);
    computed.set(s.id, { ...s, denParts: uncovered, denManualMs: budget });
  }
  return (sessions || []).map(s => computed.get(s.id) || s);
}
export function denSecondsWithin(s, a, b) {
  if (!s.denParts) s = countedSessions([s])[0];
  const parts = s.denParts;
  if (s.alreadyLogged) return 0;
  const totalTracked = s.intervals.reduce((n, p) => n + p.end - p.start, 0);
  const manual = s.denManualMs ?? Math.max(0, s.seconds * 1000 - totalTracked);
  const actual = parts.reduce((n, p) => n + Math.max(0, Math.min(b, p.end) - Math.max(a, p.start)), 0);
  return Math.round((actual + (s.endedAt >= a && s.endedAt < b ? manual : 0)) / 1000);
}
