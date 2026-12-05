/* ══════════════════════════════════════════════════════════════════════
   FINITE — the IronCade bridge (opt-in, server-to-server).

   Finite times stretches of attention; IronCade (a different Firebase
   project, your-companion-project) records training days. When a person switches
   the connection on in Settings → Connections, this module

     1. onFocusSessionWritten — sends a finished Fitness or Meditation
        session to IronCade as activity minutes on the day it happened,
        and tells IronCade to drop it again if the session is later
        tombstoned here, or removed outright by Delete everything;
     2. pullIronCadeMinutes / pullIronCadeMinutesDaily — reads IronCade's
        per-day fitness and breathwork minutes back into
        finiteUsers/{uid}/external/ironcade, for the Time views to show.

   What leaves Finite, and only when `preferences.ironcade.share` is true:
   the session's category, start and end, focused seconds, zone, note, and
   the person's verified Google email as the join key (the two projects
   have different user ids). Nothing else — no profile, no reflections,
   no other categories.

   Identity between the two servers is Google's own: this function fetches
   an OIDC identity token for its service account with the IronCade
   function URL as audience; IronCade verifies the token and requires the
   email to be this project's service account. No shared secret exists.
   ══════════════════════════════════════════════════════════════════════ */
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineString } = require('firebase-functions/params');
const { GoogleAuth } = require('google-auth-library');
const admin = require('firebase-admin');
const { approvedEmailRecipient } = require('./access-policy');

/* Base URL of IronCade's `finiteBridge` function, no trailing slash. It is
   also the OIDC audience. Empty means the bridge is not configured: every
   trigger then does nothing and says so once in the log. */
const IRONCADE_BRIDGE_URL = defineString('IRONCADE_BRIDGE_URL', {
  default: '',
  description: 'Base URL of the IronCade finiteBridge function (also the OIDC audience)'
});

const SHARED = ['fitness', 'meditation'];
const PULL_DAYS = 400;
const TIMEOUT_MS = 20000;

/* ── pure: the state machine ─────────────────────────────────────────── */

const state = s => (s && s.ironcade && typeof s.ironcade === 'object' && s.ironcade.state) || 'off';
const isLive = s => !!s && s.deletedAt === null;
const sharedCategory = s => !!s && SHARED.includes(s.category);

/* Only the ironcade field moved: that is this module's own write landing,
   not the person changing anything. Never react to it. */
function onlyShareStateChanged(before, after) {
  if (!before || !after) return false;
  const strip = s => { const { ironcade, updatedAt, ...rest } = s; return JSON.stringify(rest); };
  return strip(before) === strip(after) && JSON.stringify(before.ironcade || null) !== JSON.stringify(after.ironcade || null);
}

/* The facts IronCade holds. If any of them changed after a send, resend
   (IronCade replaces by finiteId, so this cannot double-count). */
const FACTS = ['category', 'startedAt', 'endedAt', 'seconds', 'tz', 'note'];
function factsChanged(before, after) {
  if (!before) return true;
  return FACTS.some(k => before[k] !== after[k]);
}

/* What to do with a session write: { action: 'send' | 'delete' | 'none', reason }.
   `prefs` is finiteUsers/{uid}/finite/preferences (may be null). */
function decide(before, after, prefs) {
  if (!after) {
    /* The document itself is gone: Delete everything removes the whole
       collection after tombstoning. If IronCade still holds this session
       (the tombstone event was missed, failed, or lost the race), take it
       back from what the document said before it went. */
    return state(before) === 'sent' ? { action: 'delete', reason: 'hard-deleted' } : { action: 'none', reason: 'no-after' };
  }
  if (onlyShareStateChanged(before, after)) return { action: 'none', reason: 'own-write' };
  const share = !!(prefs && prefs.ironcade && prefs.ironcade.share === true);
  const sentBefore = state(before) === 'sent' || state(after) === 'sent';

  if (!isLive(after)) {
    /* Tombstoned. If IronCade has it, take it back — regardless of the
       share switch: a thing the person erased should not stay elsewhere. */
    return sentBefore ? { action: 'delete', reason: 'tombstoned' } : { action: 'none', reason: 'tombstoned-unsent' };
  }
  if (!sharedCategory(after)) {
    /* A sent session renamed to Work (say) no longer belongs in IronCade. */
    return sentBefore && before && sharedCategory(before) ? { action: 'delete', reason: 'category-left' } : { action: 'none', reason: 'not-shared-category' };
  }
  if (!share) return { action: 'none', reason: 'share-off' };
  if (state(after) === 'sent') {
    return factsChanged(before, after) && isLive(before) ? { action: 'send', reason: 'facts-changed' } : { action: 'none', reason: 'already-sent' };
  }
  /* off | pending | failed. A failed one is retried the next time the
     person edits it (own-write above stops a failure from looping). */
  return { action: 'send', reason: state(after) };
}

/* The payload. Exactly these fields; adding one is a visible act here. */
function payloadFor(session, email) {
  return {
    finiteId: session.id,
    email,
    category: session.category,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    seconds: session.seconds,
    tz: session.tz,
    note: typeof session.note === 'string' ? session.note : ''
  };
}

/* IronCade's per-day answer → the external doc. Only the two numbers per
   day survive; anything else IronCade might add is dropped here. */
function externalDoc(answer, fetchedAt) {
  const days = {};
  const src = answer && answer.days && typeof answer.days === 'object' ? answer.days : {};
  for (const date of Object.keys(src)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const row = src[date] || {};
    const f = Math.max(0, Math.round(Number(row.fitnessMin) || 0)), m = Math.max(0, Math.round(Number(row.meditationMin) || 0));
    if (f || m) days[date] = { fitnessMin: f, meditationMin: m };
  }
  return { days, fetchedAt, source: 'ironcade', from: answer && answer.from || null, to: answer && answer.to || null };
}

function isoDate(ms) { return new Date(ms).toISOString().slice(0, 10); }
function rangeEndingToday(nowMs, days) {
  return { from: isoDate(nowMs - days * 86400000), to: isoDate(nowMs) };
}

/* The account must be a verified Google sign-in: the email is the join key
   and an unverified one would let a typed address claim someone else's
   IronCade days. */
const validUser = u => !!u && !u.disabled && u.emailVerified && Array.isArray(u.providerData) && u.providerData.some(p => p.providerId === 'google.com');

/* ── the bridge, dependencies injected ───────────────────────────────── */
function createBridge(deps) {
  const {
    db,          // Firestore
    auth,        // { getUser }
    fetch,       // global fetch or a stand-in
    token,       // async (audience) → 'Bearer ...' authorization header value
    baseUrl,     // () → string
    now          // () → ms
  } = deps;
  const clock = now || (() => Date.now());

  const configured = () => String(baseUrl() || '').replace(/\/+$/, '');

  async function call(method, path, body, query) {
    const base = configured();
    if (!base) throw Object.assign(new Error('IRONCADE_BRIDGE_URL is not set'), { code: 'unconfigured' });
    const qs = query ? '?' + new URLSearchParams(query).toString() : '';
    const res = await fetch(base + path + qs, {
      method,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: Object.assign({ Authorization: await token(base), Accept: 'application/json' }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    if (!res.ok) throw Object.assign(new Error('ironcade ' + res.status), { code: 'ironcade_' + res.status, status: res.status, body: json });
    return json;
  }

  async function emailFor(uid) {
    const user = await auth.getUser(uid);
    if (!validUser(user)) throw Object.assign(new Error('account is not a verified Google sign-in'), { code: 'unverified' });
    return user.email;
  }

  const sessionRef = (uid, id) => db.doc(`finiteUsers/${uid}/focus/${id}`);
  const prefsRef = uid => db.doc(`finiteUsers/${uid}/finite/preferences`);
  const externalRef = uid => db.doc(`finiteUsers/${uid}/external/ironcade`);

  /* The share state is written back with a fresh updatedAt so the cloud
     copy wins the client's newest-wins merge; otherwise a device holding
     the pre-send copy could write 'off' straight back over it. */
  /* `update`, never `set`: a mark must not create the document. When the
     person erases everything, the collection is removed while this
     function is still talking to IronCade; a set-with-merge landing then
     would resurrect a session under an account being closed. */
  async function mark(uid, id, st) {
    const at = clock();
    try {
      await sessionRef(uid, id).update({ ironcade: { state: st, at }, updatedAt: at });
    } catch (e) {
      if (e && (e.code === 5 || e.code === 'not-found')) return false;
      throw e;
    }
    return true;
  }

  /* onDocumentWritten body. Returns what it did, for the log and tests. */
  async function onSessionWrite(uid, id, before, after) {
    const prefsSnap = after && isLive(after) ? await prefsRef(uid).get() : null;
    const prefs = prefsSnap && prefsSnap.exists ? prefsSnap.data() : null;
    const d = decide(before, after, prefs);
    if (d.action === 'none') return d;
    if (!configured()) { console.warn('ironcade bridge: IRONCADE_BRIDGE_URL not set; nothing sent'); return { action: 'none', reason: 'unconfigured' }; }
    let email;
    try { email = await emailFor(uid); } catch (e) { return { action: 'none', reason: e.code === 'unverified' ? 'unverified' : 'no-user' }; }

    if (d.action === 'delete') {
      const last = after || before;
      try {
        await call('POST', `/sessions/${encodeURIComponent(last.id || id)}/delete`, { email, startedAt: last.startedAt, tz: last.tz });
        /* Tombstone or category left: the record stays here, its share is
           undone, so a later edit can share it again from 'off'. A
           hard-deleted document has nothing left to mark. */
        if (after) await mark(uid, id, 'off');
        return { action: 'delete', reason: d.reason, ok: true };
      } catch (e) {
        console.warn('ironcade bridge: delete failed', e.code || e.message);
        return { action: 'delete', reason: d.reason, ok: false };
      }
    }
    try {
      await call('POST', '/sessions', payloadFor(Object.assign({ id }, after), email));
      await mark(uid, id, 'sent');
      return { action: 'send', reason: d.reason, ok: true };
    } catch (e) {
      console.warn('ironcade bridge: send failed', e.code || e.message);
      await mark(uid, id, 'failed');
      return { action: 'send', reason: d.reason, ok: false };
    }
  }

  /* Pull IronCade's minutes for one person into external/ironcade. */
  async function pull(uid) {
    const email = await emailFor(uid);
    const { from, to } = rangeEndingToday(clock(), PULL_DAYS);
    const answer = await call('GET', '/minutes', null, { email, from, to });
    const doc = externalDoc(answer, clock());
    await externalRef(uid).set(doc);
    return { ok: true, days: Object.keys(doc.days).length, from, to };
  }

  /* Everyone who asked to see IronCade minutes: preferences docs with
     ironcade.show === true, found through the `finite` collection group. */
  async function pullAll() {
    if (!configured()) return { ok: false, reason: 'unconfigured', pulled: 0, failed: 0 };
    const snap = await db.collectionGroup('finite').where('ironcade.show', '==', true).get();
    let pulled = 0, failed = 0;
    for (const d of snap.docs) {
      if (d.id !== 'preferences') continue;
      const uid = d.ref.parent.parent && d.ref.parent.parent.id;
      if (!uid) continue;
      try {
        const user = await auth.getUser(uid);
        if (!(await approvedEmailRecipient(user, db))) continue;
        await pull(uid); pulled++;
      } catch (e) { failed++; console.warn('ironcade bridge: pull failed for one account', e.code || e.message); }
    }
    return { ok: true, pulled, failed };
  }

  // A private preferences write requests a refresh. There is no public HTTP
  // invoker, no browser credential, and no user-supplied target account.
  async function onPreferencesWrite(uid, before, after) {
    if (!after || after.ironcade?.show !== true) return { action: 'none', reason: 'show-off' };
    const marker = after.ironcadeRefreshId;
    const requested = before?.ironcade?.show !== true ||
      (typeof marker === 'string' && marker.length > 0 && marker.length <= 64 && marker !== before?.ironcadeRefreshId);
    if (!requested) return { action: 'none', reason: 'unchanged' };
    const user = await auth.getUser(uid);
    if (!validUser(user) || !(await approvedEmailRecipient(user, db))) return { action: 'none', reason: 'not-approved' };
    const previous = await externalRef(uid).get();
    const last = previous.exists ? previous.data() : null;
    if (last && Math.max(last.fetchedAt || 0, last.refreshAt || 0) > clock() - 30000) return { action: 'none', reason: 'recent' };
    try {
      return await pull(uid);
    } catch (e) {
      const code = e.code === 'unconfigured' ? 'unconfigured' : e.status === 404 ? 'no-account' : e.status === 403 || e.status === 409 ? 'not-admitted' : 'unavailable';
      await externalRef(uid).set({ refreshError: code, refreshAt: clock() }, { merge: true });
      return { ok: false, reason: code };
    }
  }

  return { onSessionWrite, onPreferencesWrite, pull, pullAll, call };
}

/* ── production wiring ───────────────────────────────────────────────── */
let bridge = null;
function production() {
  if (bridge) return bridge;
  const googleAuth = new GoogleAuth();
  bridge = createBridge({
    db: admin.firestore(),
    auth: admin.auth(),
    fetch: (...a) => fetch(...a),
    token: async audience => {
      const client = await googleAuth.getIdTokenClient(audience);
      const headers = await client.getRequestHeaders();
      return headers.Authorization || headers.authorization;
    },
    baseUrl: () => IRONCADE_BRIDGE_URL.value()
  });
  return bridge;
}

const onFocusSessionWritten = onDocumentWritten({ document: 'finiteUsers/{uid}/focus/{id}', timeoutSeconds: 60 }, async event => {
  const before = event.data && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after.exists ? event.data.after.data() : null;
  const r = await production().onSessionWrite(event.params.uid, event.params.id, before, after);
  if (r.action !== 'none') console.log('ironcade bridge', r.action, r.reason, r.ok ? 'ok' : 'failed');
});

const onIronCadePreferencesWritten = onDocumentWritten({ document: 'finiteUsers/{uid}/finite/preferences', timeoutSeconds: 60 }, async event => {
  const before = event.data?.before.exists ? event.data.before.data() : null;
  const after = event.data?.after.exists ? event.data.after.data() : null;
  return production().onPreferencesWrite(event.params.uid, before, after);
});

const pullIronCadeMinutesDaily = onSchedule({ schedule: 'every 24 hours', timeoutSeconds: 540 }, async () => {
  const r = await production().pullAll();
  console.log('ironcade bridge daily pull', JSON.stringify(r));
});

module.exports = {
  functions: { onFocusSessionWritten, onIronCadePreferencesWritten, pullIronCadeMinutesDaily },
  _test: { decide, payloadFor, externalDoc, rangeEndingToday, onlyShareStateChanged, factsChanged, createBridge, validUser, SHARED, PULL_DAYS }
};
