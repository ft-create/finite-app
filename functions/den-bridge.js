'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { OAuth2Client } = require('google-auth-library');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const runtimeServices = () => ({ db: getFirestore(), auth: getAuth() });
const OWNER = (process.env.FINITE_OWNER_EMAIL || 'owner@example.com').trim().toLowerCase();
const CALLER = process.env.DEN_CALLER_SERVICE_ACCOUNT || '';
const AUDIENCE = process.env.DEN_WORK_AUDIENCE || '';
const verifier = new OAuth2Client();

function parse(input, now = Date.now()) {
  const keys = ['taskId', 'revision', 'active', 'seconds', 'loggedAt', 'intervals', 'alreadyLogged'];
  if (!input || Object.keys(input).some(k => !keys.includes(k)) || keys.some(k => !(k in input))) throw new Error('Invalid fields');
  const { taskId, revision, active, seconds, loggedAt, intervals, alreadyLogged } = input;
  if (!/^t_[A-Za-z0-9_-]{1,50}$/.test(taskId) || !Number.isSafeInteger(revision) || revision < 1 || typeof active !== 'boolean' || typeof alreadyLogged !== 'boolean') throw new Error('Invalid identity');
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 86400 || !Number.isSafeInteger(loggedAt) || loggedAt < 1577836800000 || loggedAt > now + 300000) throw new Error('Invalid duration');
  if (!Array.isArray(intervals) || intervals.length > 200) throw new Error('Invalid intervals');
  let previous = 0;
  for (const p of intervals) {
    if (!p || Object.keys(p).sort().join(',') !== 'end,start' || !Number.isSafeInteger(p.start) || !Number.isSafeInteger(p.end) || p.start < 1577836800000 || p.start < previous || p.end <= p.start || p.end > loggedAt || p.end - p.start > 3600000) throw new Error('Invalid interval');
    previous = p.end;
  }
  return { taskId, revision, active, seconds, loggedAt, intervals, alreadyLogged };
}
function record(p, now) {
  return { id: 'den_' + p.taskId, category: 'work', source: 'den', revision: p.revision,
    // A declared duration has a date, not an invented wall-clock start/end range.
    startedAt: p.loggedAt, endedAt: p.loggedAt, seconds: p.seconds, intervals: p.intervals,
    alreadyLogged: p.alreadyLogged, pauses: [], plannedMin: 0, note: 'Completed task in Den',
    subject: '', subjectId: '', tz: 'UTC', ironcade: { state: 'off' },
    updatedAt: now, deletedAt: p.active ? null : now };
}
function validOwner(u) { return !!u && !u.disabled && u.email === OWNER && u.emailVerified && u.providerData?.some(p => p.providerId === 'google.com'); }
async function receive(db, auth, body, now = Date.now()) {
  const p = parse(body, now);
  // No account selector is accepted from the caller. Google identities are resolved locally.
  const u = await auth.getUserByEmail(OWNER);
  if (!validOwner(u)) throw new Error('Owner unavailable');
  const ref = db.doc(`finiteUsers/${u.uid}/denWork/den_${p.taskId}`);
  return db.runTransaction(async tx => {
    const previous = await tx.get(ref);
    if (previous.exists && previous.get('revision') >= p.revision) return { ok: true, replayed: true };
    tx.set(ref, record(p, now));
    return { ok: true, replayed: false };
  });
}
const receiveDenWork = onRequest({ region: 'us-central1', invoker: CALLER || 'private', maxInstances: 3, timeoutSeconds: 30 }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).end(); return; }
  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const ticket = await verifier.verifyIdToken({ idToken: token, audience: AUDIENCE });
    const claims = ticket.getPayload();
    if (claims?.email !== CALLER || claims.email_verified !== true) throw new Error('Caller');
  } catch { res.status(401).json({ error: 'Unauthorized' }); return; }
  try { parse(req.body); } catch { res.status(400).json({ error: 'Invalid work record' }); return; }
  try { const { db, auth } = runtimeServices(); res.json(await receive(db, auth, req.body)); }
  catch (e) { console.error('Den work delivery failed', { code: typeof e.code === 'string' || typeof e.code === 'number' ? e.code : e.name || 'Error' }); res.status(503).json({ error: 'Try again later' }); }
});
module.exports = { functions: { receiveDenWork }, receiveDenWork, _test: { runtimeServices, parse, record, validOwner, receive, CALLER, AUDIENCE } };
