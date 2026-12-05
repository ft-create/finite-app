/* ══════════════════════════════════════════════════════════════════════
   FINITE — local state: identity namespacing, schema migration, and the
   distinction between "the prototype's sample values" and "what a human
   actually typed".

   That last distinction is the whole reason this file exists. Before it,
   Finite wrote DEFAULT_FORM to localStorage on first paint, so a visitor
   who touched nothing already had a date of birth, height, weight and
   smoking history saved as though they were theirs. Sync that to a cloud
   account and you have uploaded a stranger's health data under a real
   person's name. Everything below is arranged so that cannot happen:
   nothing persists until a human changes something, and every field
   carries a record of whether a human is the one who set it.

   Loaded as a plain script before the component. Exposes window.FiniteState.
   ══════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  root.FiniteState = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Schema 1 was the single-key prototype format. Schema 2 adds identity
     namespacing, reflection IDs and the touched/onboarding metadata. */
  var SCHEMA_VERSION = 2;
  var STORAGE_PREFIX = 'finite.local';
  var LEGACY_KEY = 'finite.local.v1';
  var GUEST = 'guest';

  /* Adding a field here is deliberately NOT a schema bump. normalizeState
     merges DEFAULT_FORM under whatever was stored, so a record written by
     an older build gains the new keys with sample values and — because
     its `touched` map does not mention them — is correctly read as "not
     answered". Bumping SCHEMA_VERSION instead would send every existing
     v2 record down migrate()'s `return null` path and wipe it, which is
     the precise failure this file was written to prevent.

     Rolling backwards is also safe: an older build keeps unknown form
     values it does not recognise. It does drop `touched.sleep` and
     `touched.alcohol` when it next saves, so a downgrade-then-upgrade
     leaves those two answers present but marked unauthored, and they
     read as unanswered until re-entered. That is the conservative
     direction to fail in, and it loses no data. */
  var DEFAULT_FORM = {
    dob: '1991-11-02', unit: 'metric', height: 170, weight: 68,
    activity: 'Moderate', nutrition: 'Mixed', region: 'North America',
    smoking: 'Never', diabetes: 'None', weightChange: 'Stable',
    sleep: '7 to 8 hours', alcohol: '1 to 2 a week'
  };

  /* Marked, deliberately and redundantly: `createdAt: 'sample'` is the
     machine-readable flag, the "· sample" suffix is the human-readable one.
     Both are checked, because either alone has been lost in a refactor. */
  var DEFAULT_REFLECTIONS = [
    { when: 'Week 1,950 · sample', text: 'Fictional sample. Morgan Hale kept Tuesday evening for the river path.', createdAt: 'sample' },
    { when: 'Week 1,944 · sample', text: 'Fictional sample. A quiet hour with a book, not a real diary.', createdAt: 'sample' }
  ];

  var FORM_FIELDS = Object.keys(DEFAULT_FORM);

  /* ── identity ─────────────────────────────────────────────────────────
     §81: two people using one browser must never inherit each other's
     date of birth. The key carries the identity, so signing out and in as
     someone else reads a different record rather than the same one. */
  function keyFor(identity) {
    return STORAGE_PREFIX + '.' + (identity ? 'uid_' + identity : GUEST);
  }

  function uuid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
      var h = [].map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }
    /* No crypto: still needs to be collision-free per device, and it is
       only ever a local join key, never a security token. */
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /* ── sample detection ─────────────────────────────────────────────────
     §95/§99. A reflection is sample-authored if either marker survives. */
  function isSampleReflection(r) {
    return !!r && (r.createdAt === 'sample' || /·\s*sample\s*$/.test(String(r.when || '')));
  }

  function emptyMeta() {
    return {
      /* Field-level record of human authorship. Absent or false means the
         value on screen is the prototype's, not the user's. */
      touched: {},
      onboarding: { baselineComplete: false, lifestyleComplete: false, atlasIntroSeen: false, version: 1 },
      schemaVersion: SCHEMA_VERSION
    };
  }

  function normalizeMeta(meta) {
    var m = emptyMeta();
    if (!meta || typeof meta !== 'object') return m;
    if (meta.touched && typeof meta.touched === 'object') {
      FORM_FIELDS.forEach(function (f) { if (meta.touched[f]) m.touched[f] = true; });
    }
    if (meta.onboarding && typeof meta.onboarding === 'object') {
      m.onboarding.baselineComplete = !!meta.onboarding.baselineComplete;
      m.onboarding.lifestyleComplete = !!meta.onboarding.lifestyleComplete;
      m.onboarding.atlasIntroSeen = meta.onboarding.atlasIntroSeen === true;
      m.onboarding.version = meta.onboarding.version || 1;
    }
    return m;
  }

  /* The five moods a reflection may carry, in order. A reflection written
     before moods existed has none, and stays exactly as it was. */
  var MOODS = ['Very low', 'Low', 'In between', 'Good', 'Very good'];
  function validMood(m) { return MOODS.indexOf(m) !== -1; }

  /* §23: stable IDs, assigned without touching text or `when` labels. */
  function normalizeReflections(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (r) {
      if (!r || typeof r !== 'object') return null;
      var sample = isSampleReflection(r);
      var out = {
        id: r.id || uuid(),
        when: r.when || '',
        text: r.text || '',
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || r.createdAt || new Date().toISOString(),
        sample: sample
      };
      /* Only one of the five words is kept; anything else is dropped
         rather than guessed at. */
      if (validMood(r.mood)) out.mood = r.mood;
      return out;
    }).filter(Boolean);
  }

  /* A stored height or weight of 0 can only be an artefact of the old
     input handling: `+e.target.value` on an emptied field is 0, and that
     was written straight to the profile. Nobody is 0 cm or 0 kg, and the
     interface never offered a way to type it deliberately — clearing the
     box was the only route there.

     So a zero is read as "not answered" rather than preserved as a
     measurement. This is a read-time normalisation, not a destructive
     rewrite: the record on disk only changes when the person next saves,
     and every other value is passed through untouched.

     null is preserved rather than replaced by the sample default, because
     Object.assign only substitutes for `undefined`. Cleared stays cleared. */
  function normalizeMeasurements(form) {
    ['height', 'weight'].forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(form, k)) return;
      var v = form[k];
      if (v === null || v === '') { form[k] = null; return; }
      var n = +v;
      form[k] = (!isFinite(n) || n === 0) ? null : n;
    });
    return form;
  }

  function normalizeState(state) {
    var s = state && typeof state === 'object' ? state : {};
    return {
      form: normalizeMeasurements(Object.assign({}, DEFAULT_FORM, s.form && typeof s.form === 'object' ? s.form : {})),
      reflections: normalizeReflections(s.reflections),
      paused: !!s.paused,
      density: s.density || 'medium',
      scenario: s.scenario || 'current',
      zoom: s.zoom || 'life',
      vis: s.vis || 'hourglass'
    };
  }

  /* ── migration ────────────────────────────────────────────────────────
     §17/§71. The prototype's reader was `d.version === 1 ? d.state : null`,
     which means the day anyone bumped the version every existing user was
     silently reset to sample values on next paint. This accepts a range and
     migrates forward; an unrecognised future version is left alone rather
     than destroyed, because a user who opened a newer build on another
     device should not lose data by opening an older one here. */
  function migrate(record) {
    if (!record || typeof record !== 'object') return null;
    var v = record.version;
    if (v === 1) {
      /* v1 had no metadata at all, so authorship is unknowable. The honest
         reading is "we do not know", which normalizeMeta encodes as all-false.
         The caller then asks the user rather than guessing — see §99. */
      return {
        version: SCHEMA_VERSION,
        savedAt: record.savedAt || null,
        migratedFrom: 1,
        meta: emptyMeta(),
        state: normalizeState(record.state)
      };
    }
    if (v === SCHEMA_VERSION) {
      return {
        version: SCHEMA_VERSION,
        savedAt: record.savedAt || null,
        migratedFrom: record.migratedFrom || null,
        meta: normalizeMeta(record.meta),
        state: normalizeState(record.state)
      };
    }
    if (typeof v === 'number' && v > SCHEMA_VERSION) return null;
    return null;
  }

  function readKey(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return null;
      return migrate(JSON.parse(raw));
    } catch (e) { return null; }
  }

  /* ── load ─────────────────────────────────────────────────────────────
     §82: the pre-existing `finite.local.v1` key is guest data. It is read
     and copied into the guest namespace, and NOT deleted — if this build
     is rolled back, the old key is still there and the user loses nothing.
     Rollback safety is worth one duplicated record. */
  function load(identity) {
    var key = keyFor(identity);
    var found = readKey(key);
    if (found) return found;

    if (!identity) {
      var legacy = readKey(LEGACY_KEY);
      if (legacy) {
        try { localStorage.setItem(key, JSON.stringify(legacy)); } catch (e) {}
        return legacy;
      }
    }
    return null;
  }

  function save(identity, state, meta) {
    var record = {
      version: SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      mode: 'sample',
      meta: normalizeMeta(meta),
      state: normalizeState(state)
    };
    try {
      localStorage.setItem(keyFor(identity), JSON.stringify(record));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e };
    }
  }

  function clear(identity) {
    try { localStorage.removeItem(keyFor(identity)); } catch (e) {}
    /* The legacy key is only the guest's. Clearing a signed-in user's data
       must never reach across and delete the guest record. */
    if (!identity) { try { localStorage.removeItem(LEGACY_KEY); } catch (e) {} }
  }

  /* ── authorship questions the sync layer will ask ─────────────────────── */

  function touchedFields(meta) {
    var t = (meta && meta.touched) || {};
    return FORM_FIELDS.filter(function (f) { return !!t[f]; });
  }

  /* True when every visible profile value is still the prototype's. §98:
     an account created in this state must be initialised empty, never
     seeded with 1991-11-02. */
  function isPristineProfile(meta) {
    return touchedFields(meta).length === 0;
  }

  function realReflections(list) {
    return (list || []).filter(function (r) { return !isSampleReflection(r); });
  }

  /* The single question the guest-to-account migration turns on (§18): is
     there anything here a human actually made? */
  function hasUserAuthoredData(state, meta) {
    return !isPristineProfile(meta) || realReflections(state && state.reflections).length > 0;
  }

  /* What may cross into a cloud account. Sample reflections are dropped and
     untouched form fields are omitted entirely rather than sent as nulls,
     so the server can tell "not answered" from "answered as empty". */
  function syncablePayload(state, meta) {
    var touched = touchedFields(meta);
    var profile = {};
    touched.forEach(function (f) { profile[f] = state.form[f]; });
    return {
      dataSchemaVersion: SCHEMA_VERSION,
      profile: profile,
      profileComplete: !!(meta && meta.onboarding && meta.onboarding.baselineComplete),
      onboarding: normalizeMeta(meta).onboarding,
      reflections: realReflections(state.reflections),
      preferences: {
        paused: !!state.paused, density: state.density,
        scenario: state.scenario, zoom: state.zoom, vis: state.vis
      }
    };
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    STORAGE_PREFIX: STORAGE_PREFIX,
    LEGACY_KEY: LEGACY_KEY,
    DEFAULT_FORM: DEFAULT_FORM,
    DEFAULT_REFLECTIONS: DEFAULT_REFLECTIONS,
    MOODS: MOODS,
    validMood: validMood,
    FORM_FIELDS: FORM_FIELDS,
    keyFor: keyFor,
    uuid: uuid,
    emptyMeta: emptyMeta,
    normalizeMeta: normalizeMeta,
    normalizeReflections: normalizeReflections,
    normalizeMeasurements: normalizeMeasurements,
    normalizeState: normalizeState,
    migrate: migrate,
    load: load,
    save: save,
    clear: clear,
    isSampleReflection: isSampleReflection,
    touchedFields: touchedFields,
    isPristineProfile: isPristineProfile,
    realReflections: realReflections,
    hasUserAuthoredData: hasUserAuthoredData,
    syncablePayload: syncablePayload
  };
});
