/* FINITE — cloud layer. Firebase Auth + Firestore sync, offline-first.
 *
 * Optional cloud sync, with Finite's boundaries:
 *   - The private app requires verified Google sign-in and the owner's approval.
 *     Saved device records remain intact when access is locked.
 *   - Only user-AUTHORED data crosses the wire. FiniteState.syncablePayload
 *     drops sample reflections and untouched prototype form fields, so a
 *     stranger's demo values can never become someone's health record.
 *   - Connecting this layer does not validate any model. Nothing in here
 *     touches model mode; the demonstration banner is not its business.
 *
 * Data model (mirrors gulUsers/{uid} convention):
 *   finiteUsers/{uid}                      account doc (server-managed fields)
 *   finiteUsers/{uid}/finite/profile       authored baseline+lifestyle fields
 *   finiteUsers/{uid}/finite/preferences   display preferences
 *   finiteUsers/{uid}/reflections/{id}     one doc per reflection (merge by id,
 *                                          tombstoned via deletedAt: deleted stays deleted)
 *   finiteUsers/{uid}/finite/commitments   committed time (work, sleep, other)
 *   finiteUsers/{uid}/focus/{id}           one doc per Focus session (merge by id,
 *                                          tombstoned via deletedAt, never removed
 *                                          while the account exists)
 *   finiteUsers/{uid}/weeks/{weekId}       one doc per ISO week (intention, estimate,
 *                                          commitments snapshot; tombstoned via deletedAt)
 *
 * Weeks and commitments are mirrored into local storage under the keys
 * public/focus/week.mjs reads (weeksKey / commitmentsKey), newest updatedAt
 * winning, so a reload shows what the cloud last said even offline.
 *   finiteUsers/{uid}/external/ironcade    written only by the IronCade bridge
 *                                          function (Admin SDK); read-only here
 */
(function (root) {
  'use strict';

  var V = '10.12.5';
  var CDN = 'https://www.gstatic.com/firebasejs/' + V;
  /* Same list as FiniteState.MOODS and firestore.rules. Kept here as well
     so this file stands alone (the tests load it without finite-state.js). */
  var REFLECTION_MOODS = ['Very low', 'Low', 'In between', 'Good', 'Very good'];
  /* Same list as BUCKET_IDS in public/focus/store.mjs and the weeks rule. */
  var BUCKETS = ['work', 'home', 'quality', 'fitness', 'meditation', 'spirituality'];
  var LOCAL_VERSION = 1; // store.mjs SCHEMA_VERSION

  function num(v) { return typeof v === 'number' && isFinite(v); }
  /* Bucket → hours with only the six ids and numbers: the rule's shape. */
  function hoursOf(m) {
    var out = {};
    if (!m || typeof m !== 'object') return out;
    BUCKETS.forEach(function (k) { if (num(m[k])) out[k] = m[k]; });
    return out;
  }
  /* Newest updatedAt wins per key; equal timestamps: a tombstone wins. */
  function newest(a, b) {
    if (!a) return b;
    var ua = Number(a.updatedAt) || 0, ub = Number(b.updatedAt) || 0;
    if (ub > ua) return b;
    if (ub === ua && b.deletedAt != null && a.deletedAt == null) return b;
    return a;
  }
  /* Reflections carry ISO strings (createdAt, updatedAt, deletedAt), the
     oldest documents numbers; both read as milliseconds. */
  function when(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var t = Date.parse(v);
    return isFinite(t) ? t : 0;
  }
  /* Two copies of one reflection: deleted stays deleted (a tombstone on
     either side wins, whatever the clocks say, so a device that was
     offline during a delete can never bring the line back); otherwise the
     newest updatedAt wins, the first argument on a tie. */
  function reflectionWinner(a, b) {
    if (!a) return b;
    if (!b) return a;
    if (b.deletedAt != null && a.deletedAt == null) return b;
    if (a.deletedAt != null) return a;
    return when(b.updatedAt) > when(a.updatedAt) ? b : a;
  }
  var TOMBSTONE_CAP = 1000;

  var FiniteSync = {
    user: null,
    ready: false,        // SDK loaded and auth state known
    online: false,       // signed in and Firestore reachable
    synced: false,       // proof, not intent: the cloud has answered
    lastError: null,
    lastPush: null,
    onChange: null,      // () => void — re-render account UI
    onRemoteProfile: null,
    onRemotePreferences: null,
    onRemoteReflection: null,  // (id, data) => void — merge one reflection
    onRemoteReflectionRemoved: null, // (id) => void — deleted on another device
    onRemoteFocus: null, // (sessions[]) => void — merge Focus sessions (plain store.mjs records)
    onRemoteWeeks: null, // (weeks[]) => void — week.mjs records changed in the cloud (already mirrored locally)
    onRemoteCommitments: null, // (commitments) => void — the cloud's committed time (already mirrored locally)
    onRemoteIroncade: null,
    onFirstSync: null,   // () => void — push local-authored data after first snapshot
    _fb: null,
    _unsub: [],

    async init() {
      if(this._started)return;this._started=true;
      var cfg = root.FINITE_FIREBASE_CONFIG || {};
      /* No project configured: stay on this device. Sync is optional. */
      if(!cfg.apiKey || !cfg.projectId){
        this.localOnly = true;
        this.ready = true;
        this.accessStatus = 'local';
        if (this.onChange) this.onChange();
        if (this.onAccess) this.onAccess();
        return;
      }
      try {
        var mods = await Promise.all([
          import(CDN + '/firebase-app.js'),
          import(CDN + '/firebase-auth.js'),
          import(CDN + '/firebase-firestore.js')
        ]);
        var initializeApp = mods[0].initializeApp;
        var auth = mods[1];
        var fs = mods[2];
        var app = initializeApp(root.FINITE_FIREBASE_CONFIG);

        // App Check activates only when a site key is configured.
        if (root.FINITE_APPCHECK_SITE_KEY) {
          try {
            var ac = await import(CDN + '/firebase-app-check.js');
            ac.initializeAppCheck(app, {
              provider: new ac.ReCaptchaV3Provider(root.FINITE_APPCHECK_SITE_KEY),
              isTokenAutoRefreshEnabled: true
            });
          } catch (e) { console.warn('Finite: App Check init failed', e); }
        }

        var a = auth.getAuth(app);
        var db = fs.getFirestore(app);
        this._fb = { auth: a, db: db, fs: fs, authMod: auth };
        /* A Google sign-in that fell back to a full-page redirect finishes
           here on the way back in; onAuthStateChanged is the source of
           truth either way. */
        auth.getRedirectResult(a).catch(function () {});
        var self = this;
        auth.onAuthStateChanged(a, function (u) { self._setUser(u); });
      } catch (e) {
        this.accessError='Google could not connect. Reload to try again.';this.onAccess?.();
      }
      this.ready = true;
      if (this.onChange) this.onChange();
    },

  approved:false,
  onAccess:null,
  /* The owner's own account is always admitted, whatever Google's letter-casing of the address. */
  isOwner(u){var owner=String(root.FINITE_OWNER_EMAIL||'owner@example.com').trim().toLowerCase();return String(u?.email||'').trim().toLowerCase()===owner;},
  _accessEpoch:0,
  async _setUser(u) {
    const epoch=++this._accessEpoch;
    clearTimeout(this._accessDeadline);
    this._unsub.forEach(f=>f());this._unsub=[];this._stopAccess?.();this._stopAccess=null;
    clearTimeout(this._pushTimer);clearTimeout(this._focusTimer);this._focusPending=null;clearTimeout(this._weeksTimer);this._weeksPending=null;clearTimeout(this._commitmentsTimer);this._commitmentsPending=null;this.user=u;this.approved=false;this.online=false;this.synced=false;this.accessStatus='checking';this.accessError=null;
    this.onRemoteIroncade?.(null);this.onAccess?.();this.onChange?.();
    if(!u){this.accessStatus='signed-out';this.onAccess?.();return;}
    this._accessDeadline=setTimeout(()=>{if(epoch===this._accessEpoch&&!this.approved){this.accessStatus='error';this.accessError='Approval is taking too long to connect. Reload to try again.';this.onAccess?.();}},20000);
    this._accessDeadline.unref?.();
    try{
      const token=await u.getIdTokenResult();if(epoch!==this._accessEpoch)return;
      if(!u.emailVerified||token.claims.firebase?.sign_in_provider!=='google.com'){clearTimeout(this._accessDeadline);this.accessStatus='google-required';this.onAccess?.();return;}
      const apply=async approved=>{
        if(epoch!==this._accessEpoch)return;
        clearTimeout(this._accessDeadline);this.accessError=null;
        const was=this.approved;this.approved=approved;this.online=approved;
        this.onAccess?.();this.onChange?.();
        if(!approved){this._unsub.forEach(f=>f());this._unsub=[];this.synced=false;this.onRemoteIroncade?.(null);}
        else if(!was&&this._appReady)await this._subscribe();
      };
      if(this.isOwner(u)){this.accessStatus='approved';await apply(true);return;}
      const {fs,db}=this._fb;
      this._stopAccess=fs.onSnapshot(fs.doc(db,'appAccess',u.uid),{includeMetadataChanges:true},snapshot=>{
        if(epoch!==this._accessEpoch||snapshot.metadata.fromCache)return;
        const data=snapshot.exists()?snapshot.data():null;
        this.accessStatus=data?.status||'pending';apply(data?.status==='approved'&&data.email===u.email);
      },()=>{apply(false);this.accessStatus='error';this.accessError='Your approval could not be checked. Reload to try again.';this.onAccess?.();});
    }catch{if(epoch===this._accessEpoch){clearTimeout(this._accessDeadline);this.accessStatus='error';this.accessError='Google could not verify this account. Sign in again.';this.onAccess?.();}}
  },
  async requestAccess(){
    if(!this.user?.emailVerified||!navigator.onLine)throw new Error('Connect and use your verified Google account.');
    const {fs,db}=this._fb,u=this.user,ref=fs.doc(db,'accessRequests',u.uid);
    await fs.runTransaction(db,async tx=>{const existing=await tx.get(ref);if(!existing.exists())tx.set(ref,{email:u.email,name:(u.displayName||u.email).slice(0,120),status:'pending',requestedAt:fs.serverTimestamp()});});
  },
  async hasRequestedAccess(){
    if(!this.user||!this._fb)return false;
    try{const {fs,db}=this._fb;return (await fs.getDoc(fs.doc(db,'accessRequests',this.user.uid))).exists();}catch(e){return false;}
  },
  watchAccessAdmin(callback){
    if(!this.approved||!this.isOwner(this.user))throw new Error('Administrator access required.');
    const {fs,db}=this._fb,state={requests:[],decisions:[],audit:[]};
    const stops=['accessRequests','appAccess','accessAudit'].map((name,i)=>fs.onSnapshot(fs.collection(db,name),snapshot=>{
      state[['requests','decisions','audit'][i]]=snapshot.docs.map(d=>({id:d.id,...d.data()}));callback({...state});
    },()=>callback({...state,error:'Access controls could not connect.'})));
    return()=>stops.forEach(f=>f());
  },
  async decideAccess(person,status){
    if(!this.approved||!this.isOwner(this.user)||person.id===this.user.uid||!navigator.onLine)throw new Error('Only the owner can change access while connected.');
    const {fs,db}=this._fb,id=crypto.randomUUID(),batch=fs.writeBatch(db);
    batch.set(fs.doc(db,'appAccess',person.id),{email:person.email,status,updatedAt:fs.serverTimestamp(),updatedBy:this.user.uid,eventId:id});
    batch.set(fs.doc(db,'accessAudit',id),{actor:this.user.uid,target:person.id,status,at:fs.serverTimestamp()});await batch.commit();
  },

    startPrivateSync(){this._appReady=true;if(this.approved)this._subscribe();},

    async _subscribe() {
      if(!this.approved)return;
      var fb = this._fb, db = fb.db, fs = fb.fs, uid = this.user.uid, epoch=this._accessEpoch;
      var self = this;

      try {
        var first = true;
        var u1 = fs.onSnapshot(
          fs.collection(db, 'finiteUsers', uid, 'reflections'),
          function (qs) {
            if(epoch!==self._accessEpoch||!self.approved)return;
            qs.docChanges().forEach(function (ch) {
              var id = ch.doc.id, d = ch.doc.data();
              /* Deleted on another device: tell the page, so it drops its
                 copy instead of pushing the reflection back up. A removed
                 document is the old hard delete (or Delete everything); a
                 tombstone (deletedAt) is how a reflection is deleted now. */
              if (ch.type === 'removed' || (d && d.deletedAt != null)) {
                if (ch.type !== 'removed') self._rememberReflectionTombstone(uid, id, d.deletedAt);
                if (self.onRemoteReflectionRemoved) self.onRemoteReflectionRemoved(id);
                return;
              }
              /* Deleted here while the cloud was out of reach: the cloud copy
                 is still live, so the tombstone goes up again and the live
                 copy is not handed to the page. Deleted stays deleted. */
              var mine = self._reflectionTombstones(uid)[id];
              if (mine != null) { self._writeReflectionTombstone(uid, id, mine); return; }
              if (self.onRemoteReflection) self.onRemoteReflection(id, d);
            });
            /* Reflections are pushed only after the cloud has said which
               ones are tombstoned, so a stale copy is never offered up. */
            self._reflectionsEpoch = epoch;
            /* Proof, not intent: the cloud answered, so reads work.
               A permission error must surface; a silent failure looks like success. */
            self.synced = true;
            self.lastError = null;
            if (first) { first = false; if (self.onFirstSync) self.onFirstSync(); }
            if (self.onChange) self.onChange();
          },
          function (err) {
            console.warn('Finite: sync listen failed', err);
            self.lastError = err;
            self.synced = false;
            if (self.onChange) self.onChange();
          }
        );
        this._unsub.push(u1);

        var u2 = fs.onSnapshot(fs.doc(db, 'finiteUsers', uid, 'finite', 'profile'), function (snap) {
          if (epoch===self._accessEpoch && self.approved && snap.exists() && self.onRemoteProfile) self.onRemoteProfile(snap.data());
        });
        this._unsub.push(u2);

        var u3 = fs.onSnapshot(fs.doc(db, 'finiteUsers', uid, 'finite', 'preferences'), function (snap) {
          if (epoch===self._accessEpoch && self.approved && snap.exists() && self.onRemotePreferences) self.onRemotePreferences(snap.data());
        });
        this._unsub.push(u3);

        /* Focus sessions: one document each, merged by id on the host via
           store.mjs mergeSessions (newest updatedAt wins). Deletion is a
           tombstone (deletedAt), so a document vanishing is not part of the
           design — but if one ever does, it is delivered as a tombstone so
           the host never resurrects a session the cloud no longer holds. */
        var u4 = fs.onSnapshot(
          fs.collection(db, 'finiteUsers', uid, 'focus'),
          function (qs) {
            if(epoch!==self._accessEpoch||!self.approved)return;
            var sessions = [];
            qs.docChanges().forEach(function (ch) {
              var d = ch.doc.data();
              if (!d || typeof d !== 'object') return;
              if (ch.type === 'removed') {
                var now = Date.now();
                d = Object.assign({}, d, {
                  deletedAt: d.deletedAt == null ? now : d.deletedAt,
                  updatedAt: Math.max(Number(d.updatedAt) || 0, now)
                });
              }
              sessions.push(d);
            });
            if (sessions.length && self.onRemoteFocus) self.onRemoteFocus(sessions);
          },
          function (err) {
            console.warn('Finite: focus listen failed', err);
            self.lastError = err;
            if (self.onChange) self.onChange();
          }
        );
        this._unsub.push(u4);
        this._unsub.push(fs.onSnapshot(fs.collection(db, 'finiteUsers', uid, 'denWork'), function(qs) {
          if (epoch !== self._accessEpoch || !self.approved) return;
          var records = qs.docChanges().map(function(ch) {
            var d = ch.doc.data();
            return ch.type === 'removed' ? Object.assign({}, d, { deletedAt: Date.now(), revision: (d.revision || 0) + 1 }) : d;
          });
          // Persist immediately even when Log/Time is not mounted, scoped to this account.
          try {
            var key = 'finite.focus.uid_' + uid, cache = JSON.parse(localStorage.getItem(key) || '{"version":1,"sessions":[]}');
            var byId = new Map((cache.sessions || []).map(function(s) { return [s.id, s]; }));
            records.forEach(function(s) { var old = byId.get(s.id); if (!old || s.revision > (old.revision || 0)) byId.set(s.id, s); });
            localStorage.setItem(key, JSON.stringify({ version: 1, savedAt: Date.now(), sessions: Array.from(byId.values()) }));
          } catch (e) { self.lastError = e; }
          if (records.length && self.onRemoteFocus) self.onRemoteFocus(records);
        }, function(err) { self.lastError = err; if (self.onChange) self.onChange(); }));

        /* Weeks: one document each, the same tombstone discipline as
           focus. Every change is mirrored into local storage (newest
           updatedAt wins) before the host hears of it. */
        this._unsub.push(fs.onSnapshot(
          fs.collection(db, 'finiteUsers', uid, 'weeks'),
          function (qs) {
            if (epoch !== self._accessEpoch || !self.approved) return;
            var weeks = [];
            qs.docChanges().forEach(function (ch) {
              var d = ch.doc.data();
              if (!d || typeof d !== 'object' || typeof d.weekId !== 'string') return;
              if (ch.type === 'removed') {
                var now = Date.now();
                d = Object.assign({}, d, {
                  deletedAt: d.deletedAt == null ? now : d.deletedAt,
                  updatedAt: Math.max(Number(d.updatedAt) || 0, now)
                });
              }
              weeks.push(self._weekDoc(d));
            });
            if (!weeks.length) return;
            self._mirrorWeeks(uid, weeks);
            if (self.onRemoteWeeks) self.onRemoteWeeks(weeks);
          },
          function (err) {
            console.warn('Finite: weeks listen failed', err);
            self.lastError = err;
            if (self.onChange) self.onChange();
          }
        ));

        /* Committed time: one document. Absent means not set yet, which
           is the host's cue for onboarding, so nothing is reported. */
        this._unsub.push(fs.onSnapshot(fs.doc(db, 'finiteUsers', uid, 'finite', 'commitments'), function (snap) {
          if (epoch !== self._accessEpoch || !self.approved || !snap.exists()) return;
          var c = self._commitmentsDoc(snap.data() || {});
          self._mirrorCommitments(uid, c);
          if (self.onRemoteCommitments) self.onRemoteCommitments(c);
        }, function (err) {
          console.warn('Finite: commitments listen failed', err);
          self.lastError = err;
          if (self.onChange) self.onChange();
        }));

        this._unsub.push(fs.onSnapshot(fs.doc(db, 'finiteUsers', uid, 'external', 'ironcade'), function (snap) {
          if(epoch !== self._accessEpoch || !self.approved) return;
          if(self.onRemoteIroncade) self.onRemoteIroncade(snap.exists() ? snap.data() : null);
        }, function () {
          if(epoch === self._accessEpoch && self.onRemoteIroncade) self.onRemoteIroncade(null);
        }));
      } catch (e) { console.warn('Finite: subscribe failed', e); }
    },

    async requestIroncadeRefresh() {
      if (!this.approved || !this.user || !this._fb || !navigator.onLine) throw new Error('Connect with your approved Google account first.');
      var fb = this._fb;
      await fb.fs.setDoc(fb.fs.doc(fb.db, 'finiteUsers', this.user.uid, 'finite', 'preferences'),
        { ironcadeRefreshId: crypto.randomUUID() }, { merge: true });
    },

    /* ── auth surface ───────────────────────────────────────────────────
       Google only. Production admits approved Google accounts (access.js,
       isOwner below), so an email-and-password account can never exist
       here; the sign-in, sign-up and reset paths for one were unreachable
       and are gone. */

    /* Preflight against the open authorizedDomains endpoint. An
       unauthorized domain makes Google bounce the visitor to a generic
       signup page with no way back, so never start a flow known to fail.
       A failed probe returns true — a network hiccup should not disable a
       working button. */
    async googleAvailable() {
      if (this._googleOK !== undefined) return this._googleOK;
      try {
        var r = await fetch('https://identitytoolkit.googleapis.com/v1/projects?key='
          + root.FINITE_FIREBASE_CONFIG.apiKey);
        var cfg = await r.json();
        this._googleOK = (cfg.authorizedDomains || []).indexOf(location.hostname) !== -1;
      } catch (e) { this._googleOK = true; }
      return this._googleOK;
    },

    async signInWithGoogle() {
      if (!await this.googleAvailable()) {
        var e = new Error('This domain is not authorized for Google sign-in.');
        e.code = 'auth/unauthorized-domain';
        throw e;
      }
      var fb = this._fb;
      var provider = new fb.authMod.GoogleAuthProvider();
      /* Always ask which account: a shared laptop must not silently sign
         someone into the last person's record. */
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        return await fb.authMod.signInWithPopup(fb.auth, provider);
      } catch (err) {
        var fallback = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'];
        if (fallback.indexOf(err && err.code) !== -1) {
          return fb.authMod.signInWithRedirect(fb.auth, provider);
        }
        throw err;
      }
    },

    async signOut() {
      var fb = this._fb;
      return fb.authMod.signOut(fb.auth);
    },

    /* ── writes: only what FiniteState declares syncable ────────────── */

    /* Debounced, and driven from a FiniteState.syncablePayload(state, meta)
       object — never from raw component state (§40: no clocks, no routes,
       no scrub positions). */
    pushAuthored(payload) {
      var self = this;
      clearTimeout(this._pushTimer);
      if(!this.approved)return;
      var epoch=this._accessEpoch,uid=this.user.uid;
      this._pushTimer = setTimeout(function () { if(self.approved&&epoch===self._accessEpoch&&uid===self.user?.uid)self._pushNow(payload); }, 1200);
    },

    async _pushNow(payload) {
      if (!this.approved || !this.user || !this._fb) return;
      var fb = this._fb, db = fb.db, fs = fb.fs, uid = this.user.uid;
      try {
        var writes = [];
        if (payload.profile && Object.keys(payload.profile).length) {
          writes.push(fs.setDoc(
            fs.doc(db, 'finiteUsers', uid, 'finite', 'profile'),
            Object.assign({}, payload.profile, {
              onboarding: payload.onboarding,
              dataSchemaVersion: payload.dataSchemaVersion,
              updatedAt: Date.now()
            }),
            { merge: true }
          ));
        }
        writes.push(fs.setDoc(
          fs.doc(db, 'finiteUsers', uid, 'finite', 'preferences'),
          Object.assign({}, payload.preferences, { updatedAt: Date.now() }),
          { merge: true }
        ));
        var gone = this._reflectionTombstones(uid);
        var reflectionsReady = this._reflectionsEpoch === this._accessEpoch;
        (reflectionsReady ? payload.reflections || [] : []).forEach(function (r) {
          if (!r || typeof r.id !== 'string' || gone[r.id] != null) return;
          var doc = { when: r.when, text: r.text, createdAt: r.createdAt,
              updatedAt: r.updatedAt || r.createdAt };
          /* A mood is one of five words (firestore.rules checks the same
             list). It is sent only when present: a text-only reflection
             stays exactly the shape it always was. */
          if (REFLECTION_MOODS.indexOf(r.mood) !== -1) doc.mood = r.mood;
          writes.push(fs.setDoc(
            fs.doc(db, 'finiteUsers', uid, 'reflections', r.id),
            doc,
            { merge: true }
          ));
        });
        await Promise.all(writes);
        this.lastPush = Date.now();
        this.lastError = null;
      } catch (e) {
        /* §57 hard invariant: a failed cloud write never touches local
           state. Record, surface, keep the local copy authoritative. */
        this.lastError = e;
        console.warn('Finite: push failed', e);
      }
      if (this.onChange) this.onChange();
    },

    /* ── Focus sessions ───────────────────────────────────────────────
       Debounced like pushAuthored, on its own timer, and accumulating:
       two changes inside the window both reach the cloud (newest
       updatedAt per id), where pushAuthored's replace-the-payload would
       be wrong for a list of distinct records. Exactly the store.mjs
       fields cross the wire — nothing the host may have hung on the
       object for rendering. */
    _focusTimer: undefined,
    _focusPending: null,

    pushFocus(sessions) {
      var self = this;
      if(!this.approved)return;
      var epoch=this._accessEpoch,uid=this.user.uid;
      if (!this._focusPending) this._focusPending = {};
      (sessions || []).forEach(function (s) {
        if (!s || s.source === 'den' || typeof s.id !== 'string' || !s.id) return;
        var cur = self._focusPending[s.id];
        if (!cur || (Number(s.updatedAt) || 0) >= (Number(cur.updatedAt) || 0)) self._focusPending[s.id] = s;
      });
      clearTimeout(this._focusTimer);
      this._focusTimer = setTimeout(function () {
        if(!(self.approved&&epoch===self._accessEpoch&&uid===self.user?.uid))return;
        var pending = self._focusPending; self._focusPending = null;
        if (!pending) return;
        var list = Object.keys(pending).map(function (k) { return pending[k]; });
        if (list.length) self._pushFocusNow(list);
      }, 1200);
    },

    /* The record as the rules expect it: the store.mjs field set and no
       more. Unknown keys would be refused by the rules as a whole batch. */
    _focusDoc(s) {
      var ic = s.ironcade && typeof s.ironcade === 'object' ? s.ironcade : { state: 'off' };
      var ironcade = { state: ic.state };
      if (typeof ic.at === 'number') ironcade.at = ic.at;
      return {
        id: s.id,
        category: s.category,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
        pauses: Array.isArray(s.pauses) ? s.pauses.map(function (p) { return { at: p.at, until: p.until }; }) : [],
        seconds: s.seconds,
        plannedMin: s.plannedMin,
        note: typeof s.note === 'string' ? s.note : '',
        subject: typeof s.subject === 'string' ? s.subject : '',
        subjectId: typeof s.subjectId === 'string' ? s.subjectId : '',
        tz: s.tz,
        source: s.source,
        ...(s.recording === 'timer' || s.recording === 'manual' ? { recording: s.recording } : {}),
        ironcade: ironcade,
        updatedAt: s.updatedAt,
        deletedAt: s.deletedAt == null ? null : s.deletedAt
      };
    },

    async _pushFocusNow(sessions) {
      if (!this.approved || !this.user || !this._fb) return;
      var fb = this._fb, db = fb.db, fs = fb.fs, uid = this.user.uid, self = this;
      try {
        /* writeBatch caps at 500 operations; 400 leaves headroom. */
        for (var i = 0; i < sessions.length; i += 400) {
          var batch = fs.writeBatch(db);
          sessions.slice(i, i + 400).forEach(function (s) {
            batch.set(fs.doc(db, 'finiteUsers', uid, 'focus', s.id), self._focusDoc(s), { merge: true });
          });
          await batch.commit();
        }
        this.lastPush = Date.now();
        this.lastError = null;
      } catch (e) {
        /* §57 hard invariant: a failed cloud write never touches local
           state. The device copy stays authoritative; the next change
           pushes the merged list again. */
        this.lastError = e;
        console.warn('Finite: focus push failed', e);
      }
      if (this.onChange) this.onChange();
    },

    /* ── Weeks ──────────────────────────────────────────────────────────
       Debounced and accumulating like pushFocus (newest updatedAt per
       weekId), batched, and written as whole documents: set without merge,
       because a merge would keep an hour the person removed from a map. */
    _weeksTimer: undefined,
    _weeksPending: null,

    pushWeeks(weeks) {
      var self = this;
      if (!this.approved) return;
      var epoch = this._accessEpoch, uid = this.user.uid;
      if (!this._weeksPending) this._weeksPending = {};
      (weeks || []).forEach(function (w) {
        if (!w || typeof w.weekId !== 'string' || !w.weekId) return;
        var cur = self._weeksPending[w.weekId];
        if (!cur || (Number(w.updatedAt) || 0) >= (Number(cur.updatedAt) || 0)) self._weeksPending[w.weekId] = w;
      });
      clearTimeout(this._weeksTimer);
      this._weeksTimer = setTimeout(function () {
        if (!(self.approved && epoch === self._accessEpoch && uid === self.user?.uid)) return;
        var pending = self._weeksPending; self._weeksPending = null;
        if (!pending) return;
        var list = Object.keys(pending).map(function (k) { return pending[k]; });
        if (list.length) self._pushWeeksNow(list);
      }, 1200);
    },

    /* The record as the rules expect it: the week.mjs field set, no more. */
    _weekDoc(w) {
      var i = w.intention && typeof w.intention === 'object' ? w.intention : {};
      var c = w.commitments && typeof w.commitments === 'object' ? w.commitments : {};
      return {
        weekId: w.weekId,
        tz: w.tz,
        intention: { mode: i.mode, lean: i.lean == null ? null : i.lean, hours: hoursOf(i.hours) },
        estimate: hoursOf(w.estimate),
        commitments: { workHours: c.workHours, sleepHours: c.sleepHours, otherHours: c.otherHours },
        closedAt: w.closedAt == null ? null : w.closedAt,
        updatedAt: w.updatedAt,
        deletedAt: w.deletedAt == null ? null : w.deletedAt
      };
    },

    async _pushWeeksNow(weeks) {
      if (!this.approved || !this.user || !this._fb) return;
      var fb = this._fb, db = fb.db, fs = fb.fs, uid = this.user.uid, self = this;
      try {
        for (var i = 0; i < weeks.length; i += 400) {
          var batch = fs.writeBatch(db);
          weeks.slice(i, i + 400).forEach(function (w) {
            batch.set(fs.doc(db, 'finiteUsers', uid, 'weeks', w.weekId), self._weekDoc(w));
          });
          await batch.commit();
        }
        this._mirrorWeeks(uid, weeks.map(function (w) { return self._weekDoc(w); }));
        this.lastPush = Date.now();
        this.lastError = null;
      } catch (e) {
        /* §57: a failed cloud write never touches local state. */
        this.lastError = e;
        console.warn('Finite: weeks push failed', e);
      }
      if (this.onChange) this.onChange();
    },

    /* ── Committed time ─────────────────────────────────────────────────
       One document, debounced; the newest pending record wins. */
    _commitmentsTimer: undefined,
    _commitmentsPending: null,

    pushCommitments(c) {
      var self = this;
      if (!this.approved || !c || typeof c !== 'object') return;
      var epoch = this._accessEpoch, uid = this.user.uid;
      this._commitmentsPending = newest(this._commitmentsPending, c);
      clearTimeout(this._commitmentsTimer);
      this._commitmentsTimer = setTimeout(function () {
        if (!(self.approved && epoch === self._accessEpoch && uid === self.user?.uid)) return;
        var pending = self._commitmentsPending; self._commitmentsPending = null;
        if (pending) self._pushCommitmentsNow(pending);
      }, 1200);
    },

    _commitmentsDoc(c) {
      return { workHours: c.workHours, sleepHours: c.sleepHours, otherHours: c.otherHours, updatedAt: c.updatedAt };
    },

    async _pushCommitmentsNow(c) {
      if (!this.approved || !this.user || !this._fb) return;
      var fb = this._fb, uid = this.user.uid, doc = this._commitmentsDoc(c);
      try {
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'finiteUsers', uid, 'finite', 'commitments'), doc);
        this._mirrorCommitments(uid, doc);
        this.lastPush = Date.now();
        this.lastError = null;
      } catch (e) {
        this.lastError = e;
        console.warn('Finite: commitments push failed', e);
      }
      if (this.onChange) this.onChange();
    },

    /* One read of the cloud's committed time: the record, or null when it
       is not set yet (or cannot be read). */
    async fetchCommitments() {
      if (!this.approved || !this.user || !this._fb) return null;
      var fb = this._fb, uid = this.user.uid;
      try {
        var snap = await fb.fs.getDoc(fb.fs.doc(fb.db, 'finiteUsers', uid, 'finite', 'commitments'));
        if (!snap.exists()) return null;
        var c = this._commitmentsDoc(snap.data() || {});
        this._mirrorCommitments(uid, c);
        return c;
      } catch (e) {
        this.lastError = e;
        return null;
      }
    },

    /* ── the local mirror (same keys and envelope as week.mjs) ───────── */
    _storage() { try { return root.localStorage || null; } catch (e) { return null; } },
    _localKey(uid, suffix) { return 'finite.focus.' + (uid ? 'uid_' + uid : 'guest') + '.' + suffix; },
    _readLocal(uid, suffix) {
      var st = this._storage(); if (!st) return null;
      try { var rec = JSON.parse(st.getItem(this._localKey(uid, suffix)) || 'null'); return rec && rec.version === LOCAL_VERSION ? rec : null; } catch (e) { return null; }
    },
    _writeLocal(uid, suffix, field, value) {
      var st = this._storage(); if (!st) return;
      var rec = { version: LOCAL_VERSION, savedAt: Date.now() }; rec[field] = value;
      try { st.setItem(this._localKey(uid, suffix), JSON.stringify(rec)); } catch (e) { /* full or blocked: the cloud copy stands */ }
    },
    _mirrorWeeks(uid, weeks) {
      var rec = this._readLocal(uid, 'weeks'), byId = {};
      ((rec && Array.isArray(rec.weeks)) ? rec.weeks : []).concat(weeks || []).forEach(function (w) {
        if (w && typeof w.weekId === 'string') byId[w.weekId] = newest(byId[w.weekId], w);
      });
      var list = Object.keys(byId).sort().map(function (k) { return byId[k]; });
      this._writeLocal(uid, 'weeks', 'weeks', list);
      return list;
    },
    _mirrorCommitments(uid, c) {
      var rec = this._readLocal(uid, 'commitments');
      var kept = newest(rec && rec.commitments, c);
      if (kept === c) this._writeLocal(uid, 'commitments', 'commitments', c);
      return kept;
    },

    /* ── reflection tombstones ─────────────────────────────────────
       A reflection is deleted by a tombstone, never by removing the
       document: { text: '', updatedAt, deletedAt } and nothing else, so
       the words are gone from the cloud while the fact of the delete
       survives for every other device to see. This device also keeps
       {id: deletedAt} locally, so a delete made offline is sent when the
       cloud is next reachable and a live cloud copy is never taken back
       in. Removed only with the account (Delete everything). */
    _reflectionTombstones(uid) {
      var rec = uid ? this._readLocal(uid, 'reflectionTombstones') : null;
      return rec && rec.tombstones && typeof rec.tombstones === 'object' ? rec.tombstones : {};
    },
    _rememberReflectionTombstone(uid, id, deletedAt) {
      if (!uid || typeof id !== 'string' || !id) return;
      var t = this._reflectionTombstones(uid);
      if (t[id] != null) return;
      t[id] = deletedAt == null ? new Date().toISOString() : deletedAt;
      var ids = Object.keys(t);
      if (ids.length > TOMBSTONE_CAP) {
        ids.sort(function (a, b) { return when(t[a]) - when(t[b]); })
          .slice(0, ids.length - TOMBSTONE_CAP).forEach(function (k) { delete t[k]; });
      }
      this._writeLocal(uid, 'reflectionTombstones', 'tombstones', t);
    },
    _reflectionTombstoneDoc(deletedAt) {
      var at = typeof deletedAt === 'string' ? deletedAt : new Date(when(deletedAt) || Date.now()).toISOString();
      return { text: '', updatedAt: at, deletedAt: at };
    },
    async _writeReflectionTombstone(uid, id, deletedAt) {
      if (!this.approved || !this.user || this.user.uid !== uid || !this._fb) return false;
      var fb = this._fb;
      try {
        /* set without merge: the line, the mood and the week label go. */
        await fb.fs.setDoc(fb.fs.doc(fb.db, 'finiteUsers', uid, 'reflections', id), this._reflectionTombstoneDoc(deletedAt));
        this.lastError = null;
        return true;
      } catch (e) {
        this.lastError = e;
        console.warn('Finite: reflection delete failed', e);
        return false;
      } finally {
        if (this.onChange) this.onChange();
      }
    },
    async deleteReflection(id) {
      if (!this.user || typeof id !== 'string' || !id) return;
      var uid = this.user.uid, at = new Date().toISOString();
      this._rememberReflectionTombstone(uid, id, at);
      await this._writeReflectionTombstone(uid, id, this._reflectionTombstones(uid)[id]);
    },

    /* ══════════════════════════════════════════════════════════════
       Erase the cloud copy and the account.

       The privacy policy has promised this for as long as it has
       existed — "Settings has a separate control for your synced data
       and account" — and until now nothing implemented it. The rule on
       finiteUsers/{uid} said `allow delete: if false` with a comment
       deferring to a server workflow that was never written.

       ORDER IS THE ENTIRE SAFETY PROPERTY, and it is not a preference.

         children → parent document → Auth identity

       Firestore does not cascade: deleting finiteUsers/{uid} first would
       strand its subcollections permanently. And every rule in this
       project keys on request.auth.uid, so deleting the Auth user first
       would make every remaining document unreadable and undeletable by
       anyone, forever. Interrupted in the order below, the account still
       exists and the whole thing can simply be run again. Interrupted in
       either wrong order, the person's data outlives their ability to
       remove it — which is the precise failure a deletion feature exists
       to prevent.

       Nothing here touches local data. Erasing the cloud copy and
       erasing this device are two decisions, and the policy says they
       are separate controls, so removing one must never silently remove
       the other.
       ═══════════════════════════════════════════════════════════════ */
    /* ═══════════════════════════════════════════════════════════════
       Prove it is still the same person — BEFORE anything is destroyed.

       Firebase refuses to delete an account unless the sign-in is
       recent. Asking for that proof *after* the data is gone is what
       produced the state nobody could read: cloud emptied, account
       alive, and a dialog asking for another press. Worse, a popup
       opened that late is several awaits away from the click that
       started it, and Safari blocks it outright.

       So the proof comes first. Either the whole erase runs, or
       nothing is touched at all. There is no in-between to explain.
       ═══════════════════════════════════════════════════════════════ */
    async _ensureFreshLogin(step, opts) {
      var fb = this._fb, u = this.user;
      var pid = '';
      try { pid = (u.providerData[0] || {}).providerId || ''; } catch (e) {}

      /* F-003: a confirmation made moments ago, in this session, by this same
         account, still counts. Tied to the uid so it can never carry over to
         someone else who signs in on the same page. */
      if (this._fresh && this._fresh.uid === u.uid && Date.now() < this._fresh.until) return { ok: true };

      /* A sign-in from the last few minutes already satisfies Firebase,
         so do not interrupt someone who just signed in. */
      try {
        var t = await u.getIdTokenResult();
        var at = t && t.authTime ? Date.parse(t.authTime) : NaN;
        if (at && Date.now() - at < 4 * 60 * 1000) return { ok: true };
      } catch (e) { /* fall through and ask properly */ }

      if (pid === 'google.com') {
        /* F-003: the final Delete press never opens a window. If the proof
           has lapsed, say so and let the dialog ask again as its own step. */
        if (opts && opts.noPopup) return { ok: false, reason: 'reauth-needed' };
        if (!fb.authMod.reauthenticateWithPopup) return { ok: false, reason: 'reauth-unavailable' };
        try {
          step('Confirming it’s you — finish the Google window…');
          await fb.authMod.reauthenticateWithPopup(u, new fb.authMod.GoogleAuthProvider());
          this._fresh = { uid: u.uid, until: Date.now() + 4 * 60 * 1000 };
          return { ok: true };
        } catch (e) {
          var c = (e && e.code) || '';
          return {
            ok: false,
            reason: c === 'auth/popup-blocked' ? 'reauth-popup-blocked' : 'reauth-cancelled',
            error: e
          };
        }
      }

      /* Any other provider (this build creates only Google accounts): let
         the delete attempt speak for itself rather than inventing a rule
         for a case that cannot occur here. */
      return { ok: true };
    },

    /* F-003: proving it is you is its own step, taken before the final
       Delete press, so that press finishes the job and opens nothing. It
       deletes nothing and changes nothing; it only refreshes the proof. */
    async confirmIdentity(onStep) {
      if (!this.user || !this._fb) return { ok: false, reason: 'not-signed-in' };
      return this._ensureFreshLogin(onStep || function () {});
    },

    async deleteAccountAndCloudData(onStep, opts) {
      if (!this.user || !this._fb) {
        return { ok: false, reason: 'not-signed-in' };
      }
      var fb = this._fb, fs = fb.fs, db = fb.db;
      var uid = this.user.uid;
      var step = onStep || function () {};
      var removed = { reflections: 0, profile: 0, preferences: 0, commitments: 0, modelRuns: 0, focus: 0, weeks: 0, external: 0, account: 0 };

      /* IDENTITY FIRST. Nothing below runs until this passes, so a
         refusal here leaves every byte exactly where it was. */
      var fresh = await this._ensureFreshLogin(step, opts);
      if (!fresh.ok) {
        this.lastError = fresh.error || null;
        return { ok: false, reason: fresh.reason, error: fresh.error, dataRemoved: false, removed: removed };
      }

      /* Stop listening first. Otherwise every delete below fires a
         snapshot callback that writes the now-absent document back into
         local state, and the UI narrates its own erasure. */
      try { this._unsub.forEach(function (u) { try { u(); } catch (e) {} }); this._unsub = []; } catch (e) {}
      /* And drop any queued pushes: a debounced write landing after the
         collection is gone would recreate it under an account being closed. */
      clearTimeout(this._pushTimer); clearTimeout(this._focusTimer); this._focusPending = null;
      clearTimeout(this._weeksTimer); this._weeksPending = null;
      clearTimeout(this._commitmentsTimer); this._commitmentsPending = null;

      async function delAll(collName, counter) {
        var snap = await fs.getDocs(fs.collection(db, 'finiteUsers', uid, collName));
        for (var i = 0; i < snap.docs.length; i++) {
          await fs.deleteDoc(snap.docs[i].ref);
          removed[counter] += 1;
        }
      }

      try {
        step('Removing your reflections…');
        await delAll('reflections', 'reflections');

        step('Removing your profile…');
        /* Named rather than listed: these are the ids Finite writes
           under finite/, and asking for a collection listing that the
           rules may narrow later is a fragile way to find them. */
        var named = ['profile', 'preferences', 'commitments'];
        for (var d = 0; d < named.length; d++) {
          try {
            await fs.deleteDoc(fs.doc(db, 'finiteUsers', uid, 'finite', named[d]));
            removed[named[d]] += 1;
          } catch (e) { /* absent is success */ }
        }

        step('Removing stored model runs…');
        try { await delAll('modelRuns', 'modelRuns'); } catch (e) { /* none exist yet */ }

        /* Focus sessions are tombstoned in normal use, never removed; the
           one time the whole collection goes is here, with the account. */
        step('Removing your logged time…');
        /* A Fitness or Meditation session shared with IronCade is first
           tombstoned, so the bridge takes IronCade's copy back through its
           ordinary tombstone path while this account (and so the email the
           bridge joins on) still exists. The bridge also handles the hard
           delete below, but by then Auth may be gone. */
        await this._takeBackShared(uid);
        await delAll('focus', 'focus');
        await delAll('denWork', 'focus');

        /* Weeks, likewise tombstoned in use and removed only here. */
        step('Removing your weeks…');
        await delAll('weeks', 'weeks');

        /* The IronCade bridge's server-written record of the connection.
           Named rather than listed, like finite/: the rules let the owner
           read and remove it and the function alone author it. Absent is
           success. */
        step('Removing your connection records…');
        try {
          await fs.deleteDoc(fs.doc(db, 'finiteUsers', uid, 'external', 'ironcade'));
          removed.external += 1;
        } catch (e) { /* absent is success */ }

        step('Removing your account record…');
        await fs.deleteDoc(fs.doc(db, 'finiteUsers', uid));
        removed.account = 1;
      } catch (e) {
        this.lastError = e;
        console.warn('Finite: cloud erase failed', e);
        /* Reported honestly: the Auth account is untouched, so the person
           still owns everything above and can try again. Never report a
           partial erase as done. */
        return { ok: false, reason: 'firestore', error: e, removed: removed };
      }

      /* AUTH LAST. Never before the data — if this step were first and
         the data removal then failed, the cloud copy would be stranded
         behind an account nobody can sign into. */
      step('Closing your account…');
      try {
        await this.user.delete();
      } catch (e) {
        /* Identity was already proved above, so reaching here means
           something genuinely unexpected. Say so plainly instead of
           sending anyone back around the loop. */
        this.lastError = e;
        console.warn('Finite: auth delete failed after data removal', e);
        return {
          ok: false,
          reason: 'auth',
          error: e,
          dataRemoved: true,
          removed: removed
        };
      }

      this.approved = false;
      this.user = null;
      this.online = false;
      this.synced = false;
      this.lastError = null;
      if (this.onChange) this.onChange();
      return { ok: true, removed: removed };
    },

    /* Tombstone every session IronCade holds (ironcade.state 'sent'),
       then wait, bounded, for the bridge to mark each one 'off'. A
       timeout is not a failure: the erase carries on and the bridge's
       hard-delete path makes a second attempt. Returns the count. */
    _takeBackWaitMs: 15000,
    async _takeBackShared(uid) {
      var fb = this._fb, fs = fb.fs, db = fb.db;
      var snap = await fs.getDocs(fs.collection(db, 'finiteUsers', uid, 'focus'));
      var now = Date.now(), shared = [];
      snap.docs.forEach(function (d) {
        var x = typeof d.data === 'function' ? d.data() : null;
        if (x && x.ironcade && x.ironcade.state === 'sent') shared.push({ ref: d.ref, deletedAt: x.deletedAt });
      });
      if (!shared.length) return 0;
      for (var i = 0; i < shared.length; i++) {
        /* An already-tombstoned one keeps its deletedAt; the fresh
           updatedAt alone re-fires the bridge's take-back. */
        await fs.setDoc(shared[i].ref, {
          deletedAt: shared[i].deletedAt == null ? now : shared[i].deletedAt,
          updatedAt: now
        }, { merge: true });
      }
      var deadline = Date.now() + this._takeBackWaitMs, waiting = shared.slice();
      while (waiting.length && Date.now() < deadline) {
        await new Promise(function (r) { setTimeout(r, 750); });
        var still = [];
        for (var j = 0; j < waiting.length; j++) {
          try {
            var s = await fs.getDoc(waiting[j].ref);
            var v = s && s.exists() ? s.data() : null;
            if (v && v.ironcade && v.ironcade.state === 'sent') still.push(waiting[j]);
          } catch (e) { /* unreadable: stop waiting on it */ }
        }
        waiting = still;
      }
      return shared.length;
    },

    /* One human-readable line for Settings (§15). */
    statusLine() {
      if (!this.ready) return 'Checking account service…';
      if (!this.user) return 'Local only';
      if (this.lastError) return 'Needs attention';
      if (!navigator.onLine) return 'Offline · changes saved on this device';
      if (this.synced) return 'Synced' + (this.lastPush ? ' · just now' : '');
      return 'Syncing…';
    }
  };

  FiniteSync._reflectionWinner = reflectionWinner;
  root.FiniteSync = FiniteSync;
})(typeof self !== 'undefined' ? self : this);

