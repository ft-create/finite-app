/* FINITE — Focus: the `<finite-focus>` element.

   The timer (view="timer"), Study (view="study": subjects, each with its own
   Study button) and the Time views (day · week · month · half · year).
   Everything shown is derived from timestamps and pauses through store.mjs;
   the one-second interval only refreshes the display. The in-progress timer
   lives in storage so a reload, or a phone that slept, resumes exactly
   where the clock says it is.

   Ethos (public/focus/README.md) is binding: no streaks, goals, scores or
   targets; no alarm that shames; nothing is kept until the person ends a
   session and names where it went. */

import * as S from './store.mjs';
import * as W from './week.mjs';
import * as P from '../freetime/periods.mjs';
import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)
const F = globalThis.FiniteFormat;

const root = new URL('./', import.meta.url);
const asset = p => new URL(p, root).href;
const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VIEWS = ['timer', 'study', ...S.VIEWS];
const VIEW_LABELS = { timer: 'Timer', study: 'Subjects', day: 'Day', week: 'Week', month: 'Month', half: '6 months', year: 'Year' };
const BUCKET_NOUN = { day: 'hours', week: 'days', month: 'days', half: 'weeks', year: 'months' };
const PERIOD_NOUN = { day: 'day', week: 'week', month: 'month', half: 'half-year', year: 'year' };
const STUDY_PERIODS = [['week', 'This week'], ['month', 'This month'], ['all', 'All time']];
const RING = 2 * Math.PI * 47; // circumference of the dial, r = 47 in a 100-unit box
const CHART_W = 1000, CHART_H = 1000; // the bar box; stretched by CSS
const STUDY = S.categoryById(S.SUBJECT_CATEGORY); // subjects belong to Work (study is part of Work)
const DUPLICATE = 'You already have that subject.';
/* How long the quiet "Removed from the record. Undo" line stays (I7). */
export const UNDO_MS = 6000;

const chip = (c, checked, attr) => `<button type="button" role="radio" aria-checked="${checked}" ${attr}="${c.id}" style="--hue:${c.hue}"><span class="dot" aria-hidden="true"></span>${escape(c.label)}</button>`;
const subjectChip = (s, checked, attr) => `<button type="button" role="radio" aria-checked="${checked}" ${attr}="${escape(s.id)}" data-name="${escape(s.name)}" dir="auto" style="--hue:${STUDY.hue}">${escape(s.name)}</button>`;

export class FiniteFocus extends HTMLElement {
  static get observedAttributes() { return ['view', 'identity', 'reduced-motion', 'ironcade']; }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    /* Injectable clock and storage, so tests can hold time still. */
    this.now = () => Date.now();
    this._storage = null;
    this._sessions = [];
    this._subjects = [];       // live and archived, sorted by name (see store.normalizeSubjects)
    this.live = null;          // the in-progress timer (see store.loadLive)
    this.draft = { category: 'work', plannedMin: 25, subject: '', subjectId: '' };
    this.mode = 'timer';      // the Log screen: 'timer' or 'hours' (Add hours)
    this.block = { category: 'quality', hours: 1, other: false, note: '', kept: '' }; // Add hours; kept: the quiet line after a Keep
    this.anchor = null;        // ms inside the period being viewed; null means now
    this.ending = null;        // { endedAt, category, subject, subjectId, note } while the end sheet is open
    this.menu = null;          // { id, mode: 'menu'|'category'|'subject'|'note' } for a recent session
    this.undo = null;          // { record, until } for ~6 s after a Remove; Undo writes the record back
    this._undoTimer = null;
    this.study = { period: 'week', showArchived: false, menu: null, notice: null }; // the Study view; menu: { id, mode: 'menu'|'rename' }; notice: { where: 'add'|'rename'|'archived', text }
    this.addingSubject = false; // the inline "Add subject" form in the timer
    this._external = null;
    this._titleBefore = null;
    this._interval = null;
  }

  /* ── public surface ─────────────────────────────────────────────────── */
  get storage() { if (this._storage) return this._storage; try { return window.localStorage; } catch (e) { return null; } }
  set storage(value) { this._storage = value; if (this.isConnected) this.reload(); }
  get external() { return this._external; }
  set external(value) { this._external = value; if (this.isConnected && this.view !== 'timer') this.backgroundRender(); }
  get view() { const v = this.getAttribute('view'); return VIEWS.includes(v) ? v : 'timer'; }
  get identity() { return this.getAttribute('identity') || ''; }
  get tz() { return S.localZone(); }
  get ironcade() { return this.getAttribute('ironcade') === 'on'; }
  get reducedMotion() {
    if (this.getAttribute('reduced-motion') === 'true') return true;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  /* Every record, tombstones included, oldest first. Filter with store.isLive. */
  get sessions() { return this._sessions.slice(); }
  /* Every subject, archived included, sorted by name. Filter with store.isLiveSubject. */
  get subjects() { return this._subjects.slice(); }
  get running() { return !!this.live; }

  applyRemote(list) {
    this._sessions = S.mergeSessions(this._sessions, list || []);
    this.persist();
    if (this.isConnected) this.backgroundRender();
    return this.sessions;
  }

  applyRemoteSubjects(list) {
    this._subjects = S.mergeSubjects(this._subjects, list || []);
    this.persistSubjects();
    if (this.isConnected) this.backgroundRender();
    return this.subjects;
  }

  navigate(view) { this._userNav = true; return this._navigate(view); }
  _navigate(view) {
    if (!VIEWS.includes(view)) return;
    const ok = this.dispatchEvent(new CustomEvent('finite-focus-navigate', { detail: { view }, bubbles: true, composed: true, cancelable: true }));
    if (ok) this.setAttribute('view', view);
  }

  /* ── lifecycle ──────────────────────────────────────────────────────── */
  connectedCallback() {
    this.abort?.abort();
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.shadowRoot.addEventListener('focusout', () => {
      setTimeout(() => { if (this._paintAfterEditing && this.isConnected) this.backgroundRender(); }, 0);
    }, { signal });
    this.shadowRoot.addEventListener('click', ev => this.onClick(ev), { signal });
    this.shadowRoot.addEventListener('input', ev => this.onInput(ev), { signal });
    this.shadowRoot.addEventListener('submit', ev => this.onSubmit(ev), { signal });
    this.shadowRoot.addEventListener('keydown', ev => this.onKeydown(ev), { signal });
    try {
      document.addEventListener('visibilitychange', () => this.tick(), { signal });
      window.addEventListener('focus', () => this.tick(), { signal });
    } catch (e) { /* no document */ }
    this.reload();
  }

  disconnectedCallback() {
    this.abort?.abort();
    this.dropUndo();
    this.stopClock();
    this.restoreTitle();
  }

  attributeChangedCallback(name, old, value) {
    if (old === value || !this.isConnected) return;
    if (name === 'identity') this.reload();
    else { if (name === 'view') { this.block.kept = ''; this.render(); } else this.backgroundRender(); /* Only a navigation the person made moves focus; a plain page load must not draw a ring. */ if (name === 'view' && this._userNav) { this._userNav = false; this.shadowRoot.querySelector('h1')?.focus({ preventScroll: true }); } }
  }

  reload() {
    this.stopClock(); this.restoreTitle();
    const st = this.storage;
    this._sessions = st ? S.loadLocal(st, this.identity) : [];
    this._subjects = st ? S.loadSubjects(st, this.identity) : [];
    this.live = st ? S.loadLive(st, this.identity) : null;
    this.ending = null; this.menu = null; this.study.menu = null; this.study.notice = null; this.addingSubject = false; this.block.kept = '';
    this.render();
    this.syncClock();
  }

  persist() { const st = this.storage; if (st) S.saveLocal(st, this.identity, this._sessions); }
  persistLive() { const st = this.storage; if (st) S.saveLive(st, this.identity, this.live); }
  persistSubjects() { const st = this.storage; if (st) S.saveSubjects(st, this.identity, this._subjects); }

  emitChange(changed) {
    this.dispatchEvent(new CustomEvent('finite-focus-change', { detail: { sessions: this.sessions, changed }, bubbles: true, composed: true }));
  }

  emitSubjectsChange() {
    this.dispatchEvent(new CustomEvent('finite-focus-subjects-change', { detail: { subjects: this.subjects }, bubbles: true, composed: true }));
  }

  /* ── subjects ───────────────────────────────────────────────────────── */
  liveSubjects() { return this._subjects.filter(S.isLiveSubject); }
  archivedSubjects() { return this._subjects.filter(s => !S.isLiveSubject(s)); }
  subjectById(id) { return this._subjects.find(s => s.id === id) || null; }

  commitSubject(next) {
    this._subjects = S.mergeSubjects(this._subjects, [next]);
    this.persistSubjects();
    this.emitSubjectsChange();
    return this.subjectById(next.id);
  }

  /* Returns the new subject, or null with a notice set (empty or duplicate name). */
  addSubject(name) {
    const clean = S.cleanSubjectName(name);
    if (!clean) { this.notice('add', 'Give the subject a name first.'); return null; }
    if (S.findSubject(this._subjects, clean)) { this.notice('add', DUPLICATE); return null; }
    this.study.notice = null;
    return this.commitSubject(S.makeSubject(clean, this.now()));
  }

  renameSubject(id, name) {
    const s = this.subjectById(id); if (!s) return null;
    const clean = S.cleanSubjectName(name);
    if (!clean) { this.notice('rename', 'Give the subject a name first.'); return null; }
    const other = S.findSubject(this._subjects, clean);
    if (other && other.id !== id) { this.notice('rename', DUPLICATE); return null; }
    this.study.notice = null;
    const next = this.commitSubject({ ...s, name: clean, updatedAt: this.bump(s) });
    if (this.draft.subjectId === id) this.draft.subject = clean;
    return next;
  }

  archiveSubject(id) {
    const s = this.subjectById(id); if (!s || !S.isLiveSubject(s)) return null;
    const now = this.bump(s);
    const next = this.commitSubject({ ...s, archivedAt: now, updatedAt: now });
    if (this.draft.subjectId === id) { this.draft.subject = ''; this.draft.subjectId = ''; }
    return next;
  }

  restoreSubject(id) {
    const s = this.subjectById(id); if (!s || S.isLiveSubject(s)) return null;
    const other = S.findSubject(this._subjects, s.name);
    if (other) { this.notice('archived', DUPLICATE); return null; }
    this.study.notice = null;
    return this.commitSubject({ ...s, archivedAt: null, updatedAt: this.bump(s) });
  }

  /* A subject was used: remember the planned length it was used with. */
  touchSubject(id, plannedMin) {
    const s = this.subjectById(id); if (!s) return;
    this.commitSubject({ ...s, lastPlannedMin: S.PLANNED_MINUTES.includes(plannedMin) ? plannedMin : s.lastPlannedMin, updatedAt: this.bump(s) });
  }

  notice(where, text) { this.study.notice = { where, text }; }
  /* After a re-render the live region is fresh; say the notice again. */
  sayNotice() { if (this.study.notice) this.announce(this.study.notice.text); }
  noticeFor(where) { const n = this.study.notice; return n && n.where === where ? n.text : ''; }

  /* Strictly newer than the record it replaces (see store.editSession). */
  bump(s) { return Math.max(Math.round(this.now()), (Number(s.updatedAt) || 0) + 1); }

  /* The Study button on a subject: begin at once, with its last planned
     length (or 25), and go to the timer. */
  startSubject(id) {
    const s = this.subjectById(id); if (!s) return;
    if (this.live) { this.announce('A session is already running.'); this.navigate('timer'); return; }
    this.draft = { category: S.SUBJECT_CATEGORY, plannedMin: s.lastPlannedMin || 25, subject: s.name, subjectId: s.id };
    this.start();
    this.navigate('timer');
  }

  /* ── quality time: a block, said rather than timed ──────────────────── */
  /* Keeps "3 hours with the family" as an ordinary session that ended now.
     Emits the same change event as a timed session, so it syncs the same way. */
  keepBlock() {
    let session;
    try {
      session = S.makeBlock({ category: this.block.category, hours: this.block.hours, note: this.block.note, now: this.now(), tz: this.tz });
    } catch (err) { this.announce('That could not be kept: ' + err.message); return; }
    this._sessions = S.mergeSessions(this._sessions, [session]);
    this.persist();
    const line = S.formatDuration(session.seconds) + ' of ' + S.sessionLabel(session) + ' kept.';
    this.block = { category: this.block.category, hours: 1, other: false, note: '', kept: line };
    this.render();
    this.emitChange([session.id]);
    this.announce(line);
    this.shadowRoot.querySelector('#block-kept')?.focus({ preventScroll: true });
  }

  setBlockHours(hours) {
    if (!S.validBlockHours(hours)) return;
    this.block.hours = hours; this.block.kept = '';
    this.render();
  }

  /* The host owns Settings; this only asks. Nothing happens if nobody answers. */
  requestSettings() {
    this.dispatchEvent(new CustomEvent('finite-focus-navigate', { detail: { view: 'settings' }, bubbles: true, composed: true, cancelable: true }));
  }

  /* Which shape the picker takes for a category: the timer, the timer with
     a subject row, the timer with an IronCade line, or the quick log. */
  pickerShape(category) {
    if (category === S.SUBJECT_CATEGORY) return 'study';
    if (category === 'quality') return 'block';
    const c = S.categoryById(category);
    return c?.ironcade ? 'ironcade' : c?.gul ? 'gul' : 'plain';
  }

  /* ── the timer ──────────────────────────────────────────────────────── */
  start() {
    if (this.live || this.draft.category === 'quality' || this.mode === 'hours') return;
    const now = this.now();
    const study = this.draft.category === S.SUBJECT_CATEGORY;
    this.live = { id: S.newId(), category: this.draft.category, subject: study ? this.draft.subject : '', subjectId: study ? this.draft.subjectId : '', startedAt: now, plannedMin: this.draft.plannedMin, pauses: [], pausedAt: null, tz: this.tz, remind: false, notified: false };
    this.persistLive();
    if (study && this.live.subjectId) this.touchSubject(this.live.subjectId, this.live.plannedMin);
    this.addingSubject = false;
    this.render();
    this.syncClock();
    this.announce(S.sessionLabel(this.live) + ' started.');
  }

  pause() {
    if (!this.live || this.live.pausedAt !== null) return;
    this.live.pausedAt = this.now();
    this.persistLive(); this.render(); this.syncClock();
  }

  resume() {
    if (!this.live || this.live.pausedAt === null) return;
    const now = this.now();
    this.live.pauses.push({ at: this.live.pausedAt, until: Math.max(now, this.live.pausedAt) });
    this.live.pausedAt = null;
    this.persistLive(); this.render(); this.syncClock();
  }

  /* End opens the sheet; the clock stops at this instant. */
  openEnd() {
    if (!this.live || this.ending) return;
    this.ending = { endedAt: Math.max(this.now(), this.live.startedAt + 1), category: this.live.category, subject: this.live.subject || '', subjectId: this.live.subjectId || '', note: '', error: '' };
    /* A timer left running for days cannot be kept as it is (a session holds at most 12 hours). Ask how long
       it really was, and keep that much, ending now, marked as entered by hand. */
    if (S.liveState(this.live, this.ending.endedAt).focused > S.MAX_SECONDS) {
      this.ending.runaway = true;
      this.ending.hours = Math.min(S.MAX_BLOCK_HOURS, Math.max(S.BLOCK_STEP_HOURS, Math.round((this.live.plannedMin || 60) / 30) / 2));
    }
    this.render(); this.syncClock();
    this.shadowRoot.querySelector('#sheet-title')?.focus({ preventScroll: true });
  }

  cancelEnd() { this.ending = null; this.render(); this.syncClock(); }

  keep() {
    const live = this.live, e = this.ending;
    if (!live || !e) return;
    const st = S.liveState(live, e.endedAt);
    const pauses = st.pauses.map(p => ({ at: Math.min(p.at, e.endedAt), until: Math.min(p.until, e.endedAt) }));
    const study = e.category === S.SUBJECT_CATEGORY;
    let session;
    try {
      if (e.runaway) {
        const now = this.now();
        session = S.makeSession({ id: live.id, category: e.category, subject: study ? e.subject : '', subjectId: study ? e.subjectId : '', startedAt: now - e.hours * 3600000, endedAt: now, pauses: [], plannedMin: 0, note: e.note, tz: live.tz, recording: 'manual' }, now);
      } else {
        session = S.makeSession({ id: live.id, category: e.category, subject: study ? e.subject : '', subjectId: study ? e.subjectId : '', startedAt: live.startedAt, endedAt: e.endedAt, pauses, plannedMin: live.plannedMin, note: e.note, tz: live.tz }, this.now());
      }
    } catch (err) {
      e.error = 'That session could not be kept (' + err.message + '). Try Discard, or go back to the timer.';
      this.render(); this.syncClock();
      this.announce(e.error);
      this.shadowRoot.querySelector('#sheet-error')?.focus({ preventScroll: true });
      return;
    }
    this._sessions = S.mergeSessions(this._sessions, [session]);
    this.persist();
    this.finishLive();
    this.emitChange([session.id]);
    this.announce(S.formatDuration(session.seconds) + ' of ' + S.sessionLabel(session) + ' kept.');
  }

  discard() { this.finishLive(); this.announce('Discarded. Nothing was kept.'); }

  finishLive() {
    this.live = null; this.ending = null;
    this.persistLive();
    this.restoreTitle();
    this.render(); this.syncClock();
  }

  canRemind() {
    try { return typeof Notification !== 'undefined' && Notification.permission !== 'denied'; } catch (e) { return false; }
  }

  /* Permission is asked for only here, at the person's own tap. */
  async remind() {
    if (!this.live || !this.canRemind()) return;
    try {
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (!this.live) return;
      if (permission === 'granted') { this.live.remind = true; this.persistLive(); this.backgroundRender(); this.announce('You will be told once, when the planned length is reached.'); }
      else this.announce('Notifications are off here. The ring will still fill quietly.');
    } catch (e) { /* nothing to do */ }
  }

  notifyDone() {
    const live = this.live;
    if (!live || !live.remind) return;
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('Finite', { body: live.plannedMin + ' minutes for ' + S.sessionLabel(live) + ', as planned. Carry on, or end when you like.', tag: 'finite-focus', silent: true });
      }
    } catch (e) { /* nothing to do */ }
  }

  /* ── the clock: display only, never the source of time ──────────────── */
  syncClock() {
    if (this.live && !this.ending) {
      if (!this._interval) this._interval = setInterval(() => this.tick(), 1000);
      this.tick();
    } else this.stopClock();
  }

  stopClock() { if (this._interval) { clearInterval(this._interval); this._interval = null; } }

  tick() {
    const live = this.live;
    if (!live || this.ending) return;
    const st = S.liveState(live, this.now());
    const label = S.sessionLabel(live);
    const clock = S.formatClock(st.remaining === null ? st.focused : st.remaining);
    try {
      if (this._titleBefore === null) this._titleBefore = document.title;
      document.title = clock + ' · ' + label + ' — Finite';
    } catch (e) { /* no document */ }
    const root = this.shadowRoot;
    const readout = root.querySelector('#readout');
    if (readout && readout.textContent !== clock) readout.textContent = clock;
    const fill = root.querySelector('.ring .fill');
    if (fill) fill.style.strokeDashoffset = String(RING * (1 - st.progress));
    const running = root.querySelector('.running');
    if (running) { running.classList.toggle('done', st.done); running.classList.toggle('paused', st.paused); }
    const note = root.querySelector('#run-note');
    if (note) note.textContent = this.runNote(st);
    const strip = root.querySelector('#live-strip-clock');
    if (strip) strip.textContent = clock;
    if (st.done && !live.notified) {
      live.notified = true;
      this.persistLive();
      this.notifyDone();
      this.announce(live.plannedMin + ' minutes for ' + label + ', as planned.');
    }
  }

  restoreTitle() {
    if (this._titleBefore === null) return;
    try { document.title = this._titleBefore; } catch (e) { /* no document */ }
    this._titleBefore = null;
  }

  /* ── session edits (recent list) ────────────────────────────────────── */
  updateSession(id, patch) {
    const s = this._sessions.find(x => x.id === id);
    if (!s || s.source === 'den') return;
    let next;
    try { next = S.editSession(s, patch, this.now()); } catch (err) { this.announce('That change could not be kept: ' + err.message); return; }
    this._sessions = S.mergeSessions(this._sessions, [next]);
    this.persist(); this.menu = null; this.render(); this.emitChange([id]);
  }

  /* Remove is one tap with no confirm; a quiet line with Undo stays for
     UNDO_MS. The tombstone stays in history: Undo writes the record as it
     was before the Remove, with a newer updatedAt, so newest-wins merging
     (here, in sync and in the IronCade bridge) treats it as live again. */
  removeSession(id) {
    const s = this._sessions.find(x => x.id === id);
    if (!s || s.source === 'den') return;
    this._sessions = S.mergeSessions(this._sessions, [S.tombstone(s, this.now())]);
    this.dropUndo();
    this.undo = { record: s, until: this.now() + UNDO_MS };
    try { this._undoTimer = setTimeout(() => { this._undoTimer = null; this.dropUndo(); this.shadowRoot.querySelector('#undo-line')?.remove(); }, UNDO_MS); } catch (e) { /* no timers */ }
    this.persist(); this.menu = null; this.render(); this.emitChange([id]);
    this.announce('Removed from the record.');
    this.shadowRoot.querySelector('[data-action="undo-remove"]')?.focus({ preventScroll: true });
  }

  undoRemove() {
    const u = this.undo;
    this.dropUndo();
    if (!u || this.now() > u.until) { this.render(); return; }
    const cur = this._sessions.find(x => x.id === u.record.id);
    const back = { ...u.record, deletedAt: null, updatedAt: Math.max(Math.round(this.now()), (Number(cur?.updatedAt) || 0) + 1) };
    this._sessions = S.mergeSessions(this._sessions, [back]);
    this.persist(); this.render(); this.emitChange([back.id]);
    this.announce('Back in the record.');
  }

  dropUndo() {
    if (this._undoTimer !== null) { try { clearTimeout(this._undoTimer); } catch (e) { /* no timers */ } }
    this._undoTimer = null; this.undo = null;
  }

  renderUndo() {
    if (!this.undo || this.now() > this.undo.until) return '';
    return `<p class="undo-line" id="undo-line"><span>Removed from the record.</span><button type="button" class="link" data-action="undo-remove">Undo</button></p>`;
  }

  /* ── rendering ──────────────────────────────────────────────────────── */
  frame(content) {
    return `<link rel="stylesheet" href="${asset('focus.css')}"><section class="focus${this.reducedMotion ? ' reduced' : ''}" data-view="${this.view}">${content}<div class="sr-only" role="status" aria-live="polite" id="announcer"></div></section>`;
  }

  backgroundRender() {
    const active = this.shadowRoot.activeElement;
    // These editors keep their draft in the form until Save/Cancel. Cloud echoes
    // must not discard it, even if the user briefly taps outside the field.
    const draftForm = Array.from(this.shadowRoot.querySelectorAll('form[data-form="note"] input, form[data-form="add-subject"] input, form[data-form="rename-subject"] input')).some(input => input.value !== input.defaultValue);
    if (draftForm || active?.matches('input, textarea, select, [contenteditable="true"]')) {
      this._paintAfterEditing = true; return;
    }
    this._paintAfterEditing = false;
    this.render();
  }

  render() {
    this._paintAfterEditing = false;
    const view = this.view;
    this.shadowRoot.innerHTML = this.frame(view === 'timer' ? this.renderTimer() : view === 'study' ? this.renderStudy() : this.renderTime());
  }

  announce(text) { const el = this.shadowRoot.querySelector('#announcer'); if (el) el.textContent = text; }

  fmtTime(ms) {
    try { return F.time(ms, { timeZone: this.tz }); } catch (e) { return ''; }
  }

  runNote(st) {
    const live = this.live;
    const started = 'Started ' + this.fmtTime(live.startedAt);
    if (st.paused) return 'Paused · ' + S.formatDuration(st.focused) + ' so far';
    if (st.done) return live.plannedMin + ' minutes, as planned. Carry on, or end when you like.';
    if (live.plannedMin) return started + ' · ' + live.plannedMin + ' min planned';
    return started + ' · open-ended · ' + S.formatDuration(st.focused) + ' so far';
  }

  renderTimer() {
    const top = this.ending ? this.renderSheet() : this.live ? this.renderRunning() : this.renderPicker();
    /* No bar of links here: Time and Study are in the host's one navigation. */
    return `<div class="timer-grid"><div class="timer-col">${top}</div>${this.renderToday()}</div>`;
  }

  /* The inline "Add a subject" form, used in the Study view and in the timer. */
  renderAddSubject(where) {
    const text = this.noticeFor('add');
    const notice = text ? `<p class="form-note" id="add-note">${escape(text)}</p>` : '';
    return `<form class="add-subject" data-form="add-subject" data-where="${where}"><label class="sr-only" for="new-subject">Subject name</label><input id="new-subject" type="text" dir="auto" maxlength="${S.MAX_SUBJECT}" autocomplete="off" placeholder="A subject, e.g. Anatomy" ${text ? 'aria-describedby="add-note" aria-invalid="true"' : ''}><button type="submit">Add</button>${where === 'timer' ? '<button type="button" class="link" data-action="cancel-add">Cancel</button>' : ''}</form>${notice}`;
  }

  /* The subject row of the picker: only when Study is chosen. Starting
     without a subject is allowed. */
  renderSubjectRow() {
    const d = this.draft, live = this.liveSubjects();
    const chips = `<button type="button" role="radio" aria-checked="${!d.subjectId}" data-subject="" data-name="" style="--hue:${STUDY.hue}">No subject</button>` + live.map(s => subjectChip(s, s.id === d.subjectId, 'data-subject')).join('');
    return `<div class="subject-row" id="subject-row"><span class="row-label" id="subject-row-label">Subject <span class="dim">(optional)</span></span>
<div class="chips subjects-chips" role="radiogroup" aria-labelledby="subject-row-label">${chips}</div>
<div class="subject-links">${this.addingSubject ? this.renderAddSubject('timer') : `<button type="button" class="link add-link" data-action="add-subject">Add subject</button>`}<button type="button" class="link" data-view="study">All subjects</button></div></div>`;
  }

  renderPicker() {
    const hours = this.mode === 'hours';
    const d = this.draft, shape = this.pickerShape(d.category);
    const modes = `<nav class="segments modes" aria-label="How to log"><button type="button" data-mode="timer" aria-pressed="${!hours}">Timer</button><button type="button" data-mode="hours" aria-pressed="${hours}">Add hours</button></nav>`;
    const head = `<header class="heading"><h1 tabindex="-1">Where is this going?</h1><p>Time a stretch, or add hours.</p></header>${modes}`;
    if (hours) {
      const cat = this.block.category;
      return `${head}
<div class="picker" id="timer-focus" role="group" aria-label="Add hours. Say how long, then Keep." tabindex="0">
<div class="chips" role="radiogroup" aria-label="Where the time went">${S.CATEGORIES.map(c => chip(c, c.id === cat, 'data-block-category')).join('')}</div>
${this.renderConnect(cat)}
${this.renderBlock()}
</div>`;
    }
    const body = `${shape === 'study' ? this.renderSubjectRow() : this.renderConnect(d.category)}
<div class="lengths" role="radiogroup" aria-label="Planned length">${S.PLANNED_MINUTES.map(m => `<button type="button" role="radio" aria-checked="${m === d.plannedMin}" data-planned="${m}">${m ? m + ' min' : 'Open'}</button>`).join('')}</div>
<button type="button" class="start primary" data-action="start">Start</button>`;
    return `${head}
<div class="picker" id="timer-focus" role="group" aria-label="Timer. Press Space or Enter to start." tabindex="0">
<div class="chips" role="radiogroup" aria-label="Where this time is going">${S.CATEGORIES.map(c => chip(c, c.id === d.category, 'data-category')).join('')}</div>
${body}
</div>`;
  }

  /* Hours lived without a timer: any bucket, 1, 2, 3, 5 h or Other in half
     hours. Kept as an ordinary session that ended now (store.makeBlock). */
  renderBlock() {
    const b = this.block, hours = b.hours, preset = S.BLOCK_HOURS.includes(hours) && !b.other;
    const hoursLabel = h => S.formatDuration(h * 3600);
    const quality = b.category === 'quality', label = S.categoryById(b.category).label;
    const chips = S.BLOCK_HOURS.map(h => `<button type="button" role="radio" aria-checked="${preset && h === hours}" data-block-hours="${h}">${h} h</button>`).join('')
      + `<button type="button" role="radio" aria-checked="${!preset}" data-block-other="1">Other</button>`;
    const stepper = preset ? '' : `<div class="stepper" role="group" aria-label="How long, in half hours"><button type="button" data-block-step="-${S.BLOCK_STEP_HOURS}" aria-label="Half an hour less" ${hours <= S.BLOCK_STEP_HOURS ? 'disabled' : ''}>−</button><span class="num stepper-value" id="block-hours" aria-live="polite">${escape(hoursLabel(hours))}</span><button type="button" data-block-step="${S.BLOCK_STEP_HOURS}" aria-label="Half an hour more" ${hours >= S.MAX_BLOCK_HOURS ? 'disabled' : ''}>+</button></div>`;
    const kept = b.kept ? `<p class="form-note block-kept" id="block-kept" tabindex="-1">${escape(b.kept)}</p>` : '';
    return `<form class="block" data-form="block" aria-labelledby="block-title">
<h2 class="block-title" id="block-title">${quality ? 'What quality time did you spend?' : 'How many hours of ' + escape(label.toLowerCase()) + '?'}</h2>
<div class="lengths" role="radiogroup" aria-label="How long">${chips}</div>
${stepper}
<label class="note-field"><span>Note <span class="dim">(optional)</span></span><input id="block-note" type="text" dir="auto" maxlength="${S.MAX_NOTE}" autocomplete="off" placeholder="${quality ? 'With whom, or what' : 'One line, if you like'}" value="${escape(b.note)}"></label>
<button type="submit" class="start primary">Keep</button>
${kept}
</form>`;
  }

  /* One calm line under the chips for Fitness and Meditation: the IronCade
     connection, or an offer to make it. The host owns Settings. */
  renderConnect(category) {
    const c = S.categoryById(category), label = c.label;
    /* GUL's side does not exist yet: say so, and link nowhere. */
    if (c.gul) return `<p class="connect-line" id="gul-line">${escape(label)} can link with GUL. <span class="dim">Coming soon.</span></p>`;
    if (!c.ironcade) return '';
    if (this.ironcade) return `<p class="connect-line dim" id="ironcade-line">Connected to IronCade</p>`;
    return `<p class="connect-line" id="ironcade-line">${escape(label)} can be tracked automatically from IronCade. <button type="button" class="link" data-action="connect-ironcade">Connect IronCade</button></p>`;
  }

  renderRunning() {
    const live = this.live, st = S.liveState(live, this.now()), c = S.categoryById(live.category);
    const clock = S.formatClock(st.remaining === null ? st.focused : st.remaining);
    const label = S.sessionLabel(live);
    const remind = live.plannedMin && this.canRemind()
      ? (live.remind ? `<span class="remind-on">You'll be told when the ${live.plannedMin} minutes are up.</span>` : `<button type="button" class="link remind" data-action="remind">Remind me</button>`)
      : '';
    return `<div class="running${st.paused ? ' paused' : ''}${st.done ? ' done' : ''}${live.plannedMin ? '' : ' open'}" id="timer-focus" role="group" aria-label="Timer running, ${escape(label)}. Press Space or Enter to end." tabindex="0" style="--hue:${c.hue}">
<div class="dial"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle class="track" cx="50" cy="50" r="47"/><circle class="fill" cx="50" cy="50" r="47" style="stroke-dasharray:${RING};stroke-dashoffset:${RING * (1 - st.progress)}"/></svg>
<div class="dial-text"><div class="readout" id="readout">${clock}</div><div class="cat"><span class="dot" aria-hidden="true"></span><span class="cat-label">${escape(label)}</span></div></div></div>
<p class="run-note" id="run-note">${escape(this.runNote(st))}</p>
<div class="controls"><button type="button" data-action="${st.paused ? 'resume' : 'pause'}">${st.paused ? 'Resume' : 'Pause'}</button><button type="button" class="primary" data-action="end">End</button></div>
<div class="remind-row">${remind}</div>
</div>`;
  }

  /* Subject chips for a kept or ending study session: the live subjects,
     plus the one it already names when that one is archived. */
  renderSubjectChoice(current, attr, id) {
    const list = this.liveSubjects().slice();
    const cur = current.subjectId ? this.subjectById(current.subjectId) : null;
    if (cur && !list.includes(cur)) list.push(cur);
    const idAttr = id ? ` data-id="${escape(id)}"` : '';
    const none = `<button type="button" role="radio" aria-checked="${!current.subjectId && !current.subject}" ${attr}="" data-name=""${idAttr} style="--hue:${STUDY.hue}">No subject</button>`;
    const chips = list.map(s => `<button type="button" role="radio" aria-checked="${s.id === current.subjectId || (!current.subjectId && S.sameName(s.name, current.subject))}" ${attr}="${escape(s.id)}" data-name="${escape(s.name)}"${idAttr} dir="auto" style="--hue:${STUDY.hue}">${escape(s.name)}</button>`).join('');
    return `<div class="chips subjects-chips" role="radiogroup" aria-label="Which subject">${none}${chips}</div>`;
  }

  renderSheet() {
    const live = this.live, e = this.ending;
    const seconds = S.liveState(live, e.endedAt).focused;
    const short = seconds < S.MIN_SECONDS;
    const subject = e.category === S.SUBJECT_CATEGORY ? `<div class="subject-row" id="subject-row"><span class="row-label">Subject <span class="dim">(optional)</span></span>${this.renderSubjectChoice(e, 'data-end-subject')}</div>` : '';
    const title = e.runaway ? 'This timer was left running.' : short ? 'That was under a minute. Keep it anyway?' : 'Where did this go?';
    const sum = e.runaway
      ? `It ran for ${escape(S.formatDuration(seconds))}, since ${escape(new Date(live.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))}. A session can hold up to 12 hours. How long did you actually spend?`
      : `${escape(S.formatDuration(seconds))} · ${escape(this.fmtTime(live.startedAt))}–${escape(this.fmtTime(e.endedAt))}`;
    const stepper = e.runaway ? `<div class="stepper" role="group" aria-label="How long, in half hours"><button type="button" data-end-step="-${S.BLOCK_STEP_HOURS}" aria-label="Half an hour less" ${e.hours <= S.BLOCK_STEP_HOURS ? 'disabled' : ''}>−</button><span class="num stepper-value" id="end-hours" aria-live="polite">${escape(S.formatDuration(Math.round(e.hours * 3600)))}</span><button type="button" data-end-step="${S.BLOCK_STEP_HOURS}" aria-label="Half an hour more" ${e.hours >= S.MAX_BLOCK_HOURS ? 'disabled' : ''}>+</button></div>` : '';
    return `<form class="sheet" role="dialog" aria-labelledby="sheet-title" aria-describedby="sheet-sum" data-form="keep">
<h2 id="sheet-title" tabindex="-1">${title}</h2>
<p class="sheet-sum" id="sheet-sum">${sum}<span id="sheet-subject">${e.category === S.SUBJECT_CATEGORY && e.subject ? ' · ' + escape(e.subject) : ''}</span></p>
${stepper}
<div class="chips" role="radiogroup" aria-label="Where this time went">${S.CATEGORIES.map(c => chip(c, c.id === e.category, 'data-end-category')).join('')}</div>
${subject}
<label class="note-field"><span>Note <span class="dim">(optional)</span></span><input id="end-note" type="text" dir="auto" maxlength="${S.MAX_NOTE}" autocomplete="off" placeholder="One line, if you like" value="${escape(e.note)}"></label>
${e.error ? `<p class="form-note sheet-error" id="sheet-error" role="alert" tabindex="-1">${escape(e.error)}</p>` : ''}
<div class="sheet-actions"><button type="submit" class="primary">${e.runaway ? 'Keep ' + escape(S.formatDuration(Math.round(e.hours * 3600))) : 'Keep'}</button><button type="button" data-action="discard">Discard</button><button type="button" class="link" data-action="back">Back to the timer</button></div>
</form>`;
  }

  renderToday() {
    const now = this.now(), tz = this.tz;
    const r = S.summarize(this._sessions, { view: 'day', anchor: now, tz });
    const recent = this._sessions.filter(S.isLive).sort((a, b) => b.startedAt - a.startedAt).slice(0, 3);
    const head = r.seconds ? `<span class="num">${escape(S.formatDuration(r.seconds))} · ${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'}</span>` : '';
    const stack = r.seconds ? `<div class="stack" role="img" aria-label="${escape('Today so far: ' + S.CATEGORIES.filter(c => r.totals[c.id]).map(c => c.label + ' ' + S.formatDuration(r.totals[c.id])).join(', '))}">${S.CATEGORIES.filter(c => r.totals[c.id]).map(c => `<span style="flex:${r.totals[c.id]};background:${c.hue}"></span>`).join('')}</div>
<ul class="legend small">${S.CATEGORIES.filter(c => r.totals[c.id]).map(c => `<li><span class="dot" style="--hue:${c.hue}" aria-hidden="true"></span><span>${escape(c.label)}</span><span class="num">${escape(S.formatDuration(r.totals[c.id]))}</span>${c.id === S.SUBJECT_CATEGORY ? this.renderSubjectSub(r) : ''}</li>`).join('')}</ul>` : `<p class="empty">Nothing recorded yet. That's allowed.</p>`;
    return `<section class="today" aria-labelledby="today-title"><div class="today-head"><h2 id="today-title">Today so far</h2>${head}</div>${stack}${recent.length ? `<h3 class="recent-title">Recent</h3><ul class="recent">${recent.map(s => this.renderRecent(s)).join('')}</ul>` : ''}${this.renderUndo()}</section>`;
  }

  renderRecent(s) {
    if (s.source === 'den') return `<li><div class="rec-row"><div class="rec-main"><span class="rec-cat">Work · Den</span><span class="rec-when">${escape(this.fmtTime(s.endedAt))} · ${s.alreadyLogged ? 'Already logged in Finite' : 'Confirmed task time; timer overlaps count once'}</span><a href="https://timer.example.com/#/life?item=${encodeURIComponent(s.id.slice(4))}" target="_blank" rel="noopener noreferrer">Correct in Den</a></div><span class="num rec-dur">${escape(S.formatDuration(s.seconds))}</span></div></li>`;
    const c = S.categoryById(s.category), open = this.menu && this.menu.id === s.id, label = S.sessionLabel(s);
    let menu = '';
    if (open && this.menu.mode === 'menu') menu = `<div class="menu" role="menu" aria-label="This session"><button type="button" role="menuitem" data-edit="category" data-id="${escape(s.id)}">Change category</button>${s.category === S.SUBJECT_CATEGORY ? `<button type="button" role="menuitem" data-edit="subject" data-id="${escape(s.id)}">Change subject</button>` : ''}<button type="button" role="menuitem" data-edit="note" data-id="${escape(s.id)}">${s.note ? 'Edit note' : 'Add a note'}</button><button type="button" role="menuitem" data-edit="remove" data-id="${escape(s.id)}">Remove</button></div>`;
    else if (open && this.menu.mode === 'category') menu = `<div class="menu wide"><div class="chips" role="radiogroup" aria-label="Change category">${S.CATEGORIES.map(c => `<button type="button" role="radio" aria-checked="${c.id === s.category}" data-set-category="${c.id}" data-id="${escape(s.id)}" style="--hue:${c.hue}"><span class="dot" aria-hidden="true"></span>${escape(c.label)}</button>`).join('')}</div><button type="button" class="link" data-action="close-menu">Cancel</button></div>`;
    else if (open && this.menu.mode === 'subject') menu = `<div class="menu wide">${this.renderSubjectChoice(s, 'data-set-subject', s.id)}<button type="button" class="link" data-action="close-menu">Cancel</button></div>`;
    else if (open && this.menu.mode === 'note') menu = `<form class="menu wide note-form" data-form="note" data-id="${escape(s.id)}"><label class="note-field"><span>Note</span><input id="edit-note" type="text" dir="auto" maxlength="${S.MAX_NOTE}" autocomplete="off" value="${escape(s.note)}" placeholder="One line"></label><div class="sheet-actions"><button type="submit" class="primary small">Save</button><button type="button" class="link" data-action="close-menu">Cancel</button></div></form>`;
    return `<li data-id="${escape(s.id)}" style="--hue:${c.hue}"><div class="rec-row"><span class="dot" aria-hidden="true"></span><div class="rec-main"><span class="rec-cat">${escape(label)}</span><span class="rec-when">${escape(this.fmtTime(s.startedAt))}–${escape(this.fmtTime(s.endedAt))}${s.pauses.length ? ' · ' + s.pauses.length + (s.pauses.length === 1 ? ' pause' : ' pauses') : ''}</span>${s.note ? `<span class="rec-note" dir="auto">${escape(s.note)}</span>` : ''}</div><span class="num rec-dur">${escape(S.formatDuration(s.seconds))}</span><button type="button" class="more" data-menu="${escape(s.id)}" aria-haspopup="menu" aria-expanded="${!!open}" aria-label="More for this ${escape(label)} session">···</button></div>${menu}</li>`;
  }

  /* ── the Study view ─────────────────────────────────────────────────── */
  renderStudy() {
    const now = this.now(), tz = this.tz, st = this.study;
    const live = this.liveSubjects(), archived = this.archivedSubjects();
    const all = S.subjectTotalsAll(this._sessions, this._subjects);
    const inPeriod = st.period === 'all' ? all : S.subjectTotals(this._sessions, this._subjects, { view: st.period, anchor: now, tz });
    const row = (list, id) => list.find(x => x.id === id) || { seconds: 0, sessions: 0, lastAt: null };
    const periodLabel = STUDY_PERIODS.find(p => p[0] === st.period)[1];
    const cards = live.map(s => {
      const p = row(inPeriod, s.id), a = row(all, s.id), open = st.menu && st.menu.id === s.id;
      const last = a.lastAt === null ? 'Not yet' : 'Last studied ' + S.relativeDay(a.lastAt, now, tz);
      const name = open && st.menu.mode === 'rename'
        ? `<form class="rename-subject" data-form="rename-subject" data-id="${escape(s.id)}"><label class="note-field"><span>Name</span><input id="rename-subject" type="text" dir="auto" maxlength="${S.MAX_SUBJECT}" autocomplete="off" value="${escape(s.name)}" ${this.noticeFor('rename') ? 'aria-describedby="rename-note" aria-invalid="true"' : ''}></label>${this.noticeFor('rename') ? `<p class="form-note" id="rename-note">${escape(this.noticeFor('rename'))}</p>` : ''}<div class="sheet-actions"><button type="submit" class="primary small">Save</button><button type="button" class="link" data-action="close-subject-menu">Cancel</button></div></form>`
        : `<h2 class="subject-name" dir="auto" id="subject-${escape(s.id)}">${escape(s.name)}</h2>`;
      const menu = open && st.menu.mode === 'menu' ? `<div class="menu" role="menu" aria-label="${escape(s.name)}"><button type="button" role="menuitem" data-subject-edit="rename" data-id="${escape(s.id)}">Rename</button><button type="button" role="menuitem" data-subject-edit="archive" data-id="${escape(s.id)}">Archive</button></div>` : '';
      return `<li class="subject" data-id="${escape(s.id)}" style="--hue:${STUDY.hue}">
<div class="subject-head">${name}<button type="button" class="more" data-subject-menu="${escape(s.id)}" aria-haspopup="menu" aria-expanded="${!!open}" aria-label="More for ${escape(s.name)}">···</button></div>
${menu}
<dl class="subject-facts"><div><dt>${escape(periodLabel)}</dt><dd class="num">${escape(S.formatDuration(p.seconds))}</dd></div>${st.period === 'all' ? '' : `<div><dt>All time</dt><dd class="num">${escape(S.formatDuration(a.seconds))}</dd></div>`}<div><dt>Sessions</dt><dd class="num">${a.sessions}</dd></div></dl>
<p class="subject-last">${escape(last)}</p>
<button type="button" class="primary study-start" data-study="${escape(s.id)}" aria-label="Study ${escape(s.name)}">Study</button>
</li>`;
    }).join('');
    const archivedList = archived.length ? `<div class="archived"><button type="button" class="link" data-action="toggle-archived" aria-expanded="${st.showArchived}">${st.showArchived ? 'Hide archived' : 'Show archived'} (${archived.length})</button>
${st.showArchived ? `<ul class="archived-list">${archived.map(s => { const a = row(all, s.id); return `<li data-id="${escape(s.id)}"><span class="arch-name" dir="auto">${escape(s.name)}</span><span class="num dim">${escape(S.formatDuration(a.seconds))}</span><button type="button" class="small-btn" data-subject-edit="restore" data-id="${escape(s.id)}">Restore</button></li>`; }).join('')}</ul>${this.noticeFor('archived') ? `<p class="form-note">${escape(this.noticeFor('archived'))}</p>` : ''}` : ''}</div>` : '';
    const running = this.live ? `<div class="live-strip"><span class="dot" style="--hue:${S.categoryById(this.live.category).hue}" aria-hidden="true"></span><span>${escape(S.sessionLabel(this.live))} in progress · <span id="live-strip-clock" class="num">${escape(S.formatClock(S.liveState(this.live, now).remaining ?? S.liveState(this.live, now).focused))}</span></span><button type="button" class="link" data-view="timer">Back to the timer</button></div>` : '';
    return `<div class="bar"><span class="bar-title">Work subjects</span><button type="button" class="link" data-view="timer"><span aria-hidden="true">←</span> Log</button></div><header class="heading"><h1 tabindex="-1">What are you studying?</h1><p>Add a subject, then press Study.</p></header>
${running}
<div class="study-tools"><nav class="segments" aria-label="Period for the numbers">${STUDY_PERIODS.map(([id, label]) => `<button type="button" data-study-period="${id}" aria-pressed="${id === st.period}">${label}</button>`).join('')}</nav></div>
${live.length ? `<ul class="subjects">${cards}</ul>` : `<div class="empty-panel"><p class="empty">No subjects yet. Add one to begin.</p></div>`}
<section class="add-panel" aria-labelledby="add-title"><h3 id="add-title">Add a subject</h3>${this.renderAddSubject('study')}</section>
${archivedList}`;
  }

  /* ── time views ─────────────────────────────────────────────────────── */
  renderTime() {
    const view = this.view, tz = this.tz, now = this.now(), anchor = this.anchor ?? now;
    const r = S.summarize(this._sessions, { view, anchor, tz });
    const title = S.periodTitle(view, r.period, tz, now);
    const current = now >= r.period.start && now < r.period.end;
    const ext = this.ironcade && this._external ? S.externalMinutes(this._external, r.period, tz) : null;
    const live = this.live ? `<div class="live-strip"><span class="dot" style="--hue:${S.categoryById(this.live.category).hue}" aria-hidden="true"></span><span>${escape(S.sessionLabel(this.live))} in progress · <span id="live-strip-clock" class="num">${escape(S.formatClock(S.liveState(this.live, now).remaining ?? S.liveState(this.live, now).focused))}</span></span><button type="button" class="link" data-view="timer">Back to the timer</button></div>` : '';
    return `<div class="bar"><span class="bar-title">Where it went</span></div>
<nav class="segments" aria-label="Period length">${S.VIEWS.map(v => `<button type="button" data-view="${v}" aria-pressed="${v === view}">${VIEW_LABELS[v]}</button>`).join('')}</nav>
<div class="period"><button type="button" class="arrow" data-shift="-1" aria-label="Previous ${PERIOD_NOUN[view]}">‹</button><h1 tabindex="-1" id="period-title">${escape(title)}</h1><button type="button" class="arrow" data-shift="1" aria-label="Next ${PERIOD_NOUN[view]}">›</button><button type="button" class="link today-btn" data-action="today" ${current ? 'disabled' : ''}>Today</button></div>
${live}
${r.seconds || (ext && (ext.fitness || ext.meditation)) ? this.renderChart(r, title) + this.renderLegend(r, ext) : `<div class="empty-panel"><p class="empty">Nothing recorded yet. That's allowed.</p></div>`}
${r.seconds ? `<p class="sentence">${escape(S.focusSentence(r, now))}</p>` : ''}
${this.renderFree(view, r.period)}`;
  }

  /* Free hours in the period: what was intended for them and where they
     went, bucket by bucket (FREE-TIME-SPEC §3). A week belongs to the
     period its Monday is in; weeks still to come are not counted. */
  renderFree(view, period) {
    if (view === 'day') return '';
    const st = this.storage, tz = this.tz, now = this.now();
    const weeks = st ? W.loadWeeks(st, this.identity) : [];
    const c = W.normalizeCommitments((st && W.loadCommitments(st, this.identity)) || W.COMMITMENT_DEFAULTS);
    const b = P.periodBudget({ sessions: this._sessions, weeks, commitments: c, start: period.start, end: period.end, tz, now });
    if (!b.weeks) return '';
    const rows = S.CATEGORIES.map(cat => `<tr><th scope="row"><span class="dot" style="--hue:${cat.hue}" aria-hidden="true"></span>${escape(cat.id === 'work' ? 'Chosen work' : cat.label)}</th><td class="num">${escape(P.hoursLabel(b.intended[cat.id]))}</td><td class="num">${escape(P.hoursLabel(b.parts[cat.id]))}</td></tr>`).join('');
    const span = b.weeks === 1 ? '' : ' across ' + b.weeks + ' weeks';
    return `<section class="free" aria-labelledby="free-title"><h2 id="free-title">Free hours</h2><p class="free-line" id="free-total">About ${escape(P.roundHours(b.free))} free hours${escape(span)}. Just living: ${escape(P.hoursLabel(b.justLiving))}.</p>
<table class="free-table"><thead><tr><th scope="col"><span class="sr-only">Bucket</span></th><th scope="col">Intended</th><th scope="col">Lived</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }

  /* Weeks or committed time changed (the cloud mirror, the dialogue). */
  reloadFreeTime() { if (this.isConnected && this.view !== 'timer' && this.view !== 'study') this.backgroundRender(); }

  /* Bars are drawn in a 1000-unit box stretched to the container
     (preserveAspectRatio none) so they fill any width; the labels are
     HTML so they stay readable at phone sizes. */
  renderChart(r, title) {
    const n = r.buckets.length, max = Math.max(1, ...r.buckets.map(b => b.seconds));
    const slot = CHART_W / n, gap = Math.min(10, slot * 0.25), bw = slot - gap;
    const every = { day: 6, week: 1, month: 7, half: 4, year: 1 }[r.view];
    const bars = r.buckets.map((b, i) => {
      let y = CHART_H, out = '';
      for (const c of S.CATEGORIES) {
        const sec = b.totals[c.id]; if (!sec) continue;
        const h = Math.max(2, sec / max * CHART_H); y -= h;
        out += `<rect x="${(i * slot + gap / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${c.hue}" stroke="#111111" stroke-opacity=".35" stroke-width=".6"><title>${escape(b.label + ': ' + c.label + ' ' + S.formatDuration(sec))}</title></rect>`;
      }
      return out;
    }).join('');
    const labels = r.buckets.map((b, i) => `<span>${i % every === 0 ? escape(b.label) : ''}</span>`).join('');
    const cats = S.CATEGORIES.filter(c => r.totals[c.id]);
    const rows = r.buckets.filter(b => b.seconds).map(b => `<tr><th scope="row">${escape(b.label)}</th>${cats.map(c => `<td>${escape(S.formatDuration(b.totals[c.id]))}</td>`).join('')}<td>${escape(S.formatDuration(b.seconds))}</td></tr>`).join('');
    return `<figure class="chart"><div class="axis-max" aria-hidden="true">${escape(S.formatDuration(max))}</div><svg class="bars" viewBox="0 0 ${CHART_W} ${CHART_H}" preserveAspectRatio="none" role="img" aria-label="${escape('Where time went, ' + title + ': ' + S.formatDuration(r.seconds) + ' across ' + n + ' ' + BUCKET_NOUN[r.view] + '.')}">${bars}</svg><div class="axis-labels" aria-hidden="true">${labels}</div>
<div class="sr-only"><table><caption>${escape('Where time went, ' + title)}</caption><thead><tr><th scope="col">${escape(BUCKET_NOUN[r.view])}</th>${cats.map(c => `<th scope="col">${escape(c.label)}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${rows}</tbody></table></div></figure>`;
  }

  /* The muted sub-list under a Study legend row: where study time went,
     by subject, inside the summarized period. Top five, then "+ n more". */
  renderSubjectSub(r) {
    const rows = S.subjectTotals(this._sessions, this._subjects, { view: r.view, anchor: r.period.start, tz: this.tz }).filter(x => x.seconds);
    if (!rows.length) return '';
    const shown = rows.slice(0, 5), more = rows.length - shown.length;
    return `<ul class="sub" aria-label="Study, by subject">${shown.map(x => `<li><span class="sub-name" dir="auto">${escape(x.name)}</span><span class="num">${escape(S.formatDuration(x.seconds))}</span></li>`).join('')}${more ? `<li class="sub-more">+ ${more} more</li>` : ''}</ul>`;
  }

  renderLegend(r, ext) {
    const rows = S.CATEGORIES.filter(c => r.totals[c.id] || (ext && c.ironcade && ext[c.id])).map(c => {
      const extra = ext && c.ironcade && ext[c.id] ? `<span class="ext">+ ${escape(S.formatDuration(ext[c.id] * 60))} in IronCade</span>` : '';
      const sub = c.id === S.SUBJECT_CATEGORY && r.totals[S.SUBJECT_CATEGORY] ? this.renderSubjectSub(r) : '';
      return `<li><span class="dot" style="--hue:${c.hue}" aria-hidden="true"></span><span class="legend-label">${escape(c.label)}</span><span class="num">${escape(S.formatDuration(r.totals[c.id]))}</span>${extra}${sub}</li>`;
    }).join('');
    const longest = r.longest ? ` · Longest ${escape(S.formatDuration(r.longest.seconds))} (${escape(S.categoryById(r.longest.category).label)})` : '';
    return `<ul class="legend">${rows}</ul><p class="totals">Total <span class="num">${escape(S.formatDuration(r.seconds))}</span> · ${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'}${longest}</p>`;
  }

  /* ── events ─────────────────────────────────────────────────────────── */
  /* Handler names avoid HTMLElement's own click()/remove()/focus(). */
  onClick(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.view) { this.navigate(d.view); return; }
    if (d.action === 'undo-remove') { this.undoRemove(); return; }
    if (d.mode) {
      if (this.mode === d.mode) return;
      this.mode = d.mode; this.block.kept = '';
      if (d.mode === 'hours') { this.block.category = this.draft.category; this.block.hours = 1; this.block.other = false; }
      else if (this.block.category !== 'quality') this.draft.category = this.block.category;
      this.addingSubject = false;
      this.render(); this.shadowRoot.querySelector('[data-mode="' + d.mode + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (d.blockCategory) { this.block.category = d.blockCategory; this.block.kept = ''; this.render(); this.shadowRoot.querySelector('[data-block-category="' + d.blockCategory + '"]')?.focus({ preventScroll: true }); return; }
    /* Quality time is said, not timed: its chip opens Add hours. */
    if (d.category === 'quality') { this.mode = 'hours'; this.block = { ...this.block, category: 'quality', hours: 1, other: false, kept: '' }; this.addingSubject = false; this.render(); this.shadowRoot.querySelector('[data-block-category="quality"]')?.focus({ preventScroll: true }); return; }
    if (d.category) {
      const was = this.pickerShape(this.draft.category), is = this.pickerShape(d.category);
      this.draft.category = d.category;
      if (was !== is) { this.addingSubject = false; this.block.kept = ''; this.render(); this.shadowRoot.querySelector('[data-category="' + d.category + '"]')?.focus({ preventScroll: true }); }
      else { this.shadowRoot.querySelectorAll('[data-category]').forEach(x => x.setAttribute('aria-checked', String(x === b))); if (is === 'ironcade' || is === 'gul') { const line = this.shadowRoot.querySelector('#ironcade-line, #gul-line'); if (line) line.outerHTML = this.renderConnect(d.category); } }
      return;
    }
    if (d.blockHours !== undefined) { this.block.other = false; this.setBlockHours(Number(d.blockHours)); this.shadowRoot.querySelector('[data-block-hours="' + d.blockHours + '"]')?.focus({ preventScroll: true }); return; }
    if (d.blockOther) { this.block.other = true; this.block.kept = ''; this.render(); this.shadowRoot.querySelector('[data-block-other]')?.focus({ preventScroll: true }); return; }
    if (d.endStep && this.ending?.runaway) {
      const h = Math.round((this.ending.hours + Number(d.endStep)) * 2) / 2;
      this.ending.hours = Math.min(S.MAX_BLOCK_HOURS, Math.max(S.BLOCK_STEP_HOURS, h)); this.ending.error = '';
      this.render(); this.syncClock();
      this.shadowRoot.querySelector('[data-end-step="' + d.endStep + '"]')?.focus({ preventScroll: true }); return;
    }
    if (d.blockStep) { const step = Number(d.blockStep); this.setBlockHours(Math.round((this.block.hours + step) * 2) / 2); this.shadowRoot.querySelector('[data-block-step="' + d.blockStep + '"]')?.focus({ preventScroll: true }); return; }
    if (d.subject !== undefined) { this.draft.subjectId = d.subject; this.draft.subject = d.name || ''; this.shadowRoot.querySelectorAll('[data-subject]').forEach(x => x.setAttribute('aria-checked', String(x === b))); return; }
    if (d.planned !== undefined) { this.draft.plannedMin = Number(d.planned); this.shadowRoot.querySelectorAll('[data-planned]').forEach(x => x.setAttribute('aria-checked', String(x === b))); return; }
    if (d.endCategory) {
      if (!this.ending) return;
      const wasStudy = this.ending.category === S.SUBJECT_CATEGORY, isStudy = d.endCategory === S.SUBJECT_CATEGORY;
      this.ending.category = d.endCategory;
      if (wasStudy !== isStudy) { this.render(); this.shadowRoot.querySelector('[data-end-category="' + d.endCategory + '"]')?.focus({ preventScroll: true }); }
      else this.shadowRoot.querySelectorAll('[data-end-category]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      return;
    }
    if (d.endSubject !== undefined) { if (this.ending) { this.ending.subjectId = d.endSubject; this.ending.subject = d.name || ''; } this.shadowRoot.querySelectorAll('[data-end-subject]').forEach(x => x.setAttribute('aria-checked', String(x === b))); const sub = this.shadowRoot.querySelector('#sheet-subject'); if (sub && this.ending) sub.textContent = this.ending.subject ? ' · ' + this.ending.subject : ''; return; }
    if (d.shift) { this.anchor = S.shiftPeriod(this.view, this.anchor ?? this.now(), this.tz, Number(d.shift)); this.render(); this.shadowRoot.querySelector('[data-shift="' + d.shift + '"]')?.focus({ preventScroll: true }); this.announce(this.shadowRoot.querySelector('#period-title')?.textContent || ''); return; }
    if (d.menu) { this.menu = this.menu && this.menu.id === d.menu ? null : { id: d.menu, mode: 'menu' }; this.render(); const target = this.shadowRoot.querySelector(this.menu ? '[role="menuitem"]' : '[data-menu="' + d.menu + '"]'); target?.focus({ preventScroll: true }); return; }
    if (d.edit) {
      if (d.edit === 'remove') this.removeSession(d.id);
      else { this.menu = { id: d.id, mode: d.edit }; this.render(); this.shadowRoot.querySelector(d.edit === 'note' ? '#edit-note' : d.edit === 'subject' ? '[data-set-subject][aria-checked="true"]' : '[data-set-category][aria-checked="true"]')?.focus({ preventScroll: true }); }
      return;
    }
    if (d.setCategory) { this.updateSession(d.id, { category: d.setCategory }); return; }
    if (d.setSubject !== undefined) { this.updateSession(d.id, { subject: d.name || '', subjectId: d.setSubject }); return; }
    /* Study view */
    if (d.study) { this.startSubject(d.study); return; }
    if (d.studyPeriod) { this.study.period = d.studyPeriod; this.render(); this.shadowRoot.querySelector('[data-study-period="' + d.studyPeriod + '"]')?.focus({ preventScroll: true }); return; }
    if (d.subjectMenu) { const st = this.study; st.menu = st.menu && st.menu.id === d.subjectMenu ? null : { id: d.subjectMenu, mode: 'menu' }; st.notice = null; this.render(); this.shadowRoot.querySelector(st.menu ? '[role="menuitem"]' : '[data-subject-menu="' + d.subjectMenu + '"]')?.focus({ preventScroll: true }); return; }
    if (d.subjectEdit) {
      const id = d.id;
      if (d.subjectEdit === 'rename') { this.study.menu = { id, mode: 'rename' }; this.study.notice = null; this.render(); const input = this.shadowRoot.querySelector('#rename-subject'); input?.focus({ preventScroll: true }); input?.select?.(); }
      else if (d.subjectEdit === 'archive') { this.study.menu = null; const s = this.archiveSubject(id); this.render(); if (s) this.announce(s.name + ' archived. Its time stays in the record.'); this.shadowRoot.querySelector('[data-action="toggle-archived"]')?.focus({ preventScroll: true }); }
      else if (d.subjectEdit === 'restore') { const ok = this.restoreSubject(id); this.render(); this.sayNotice(); if (ok) this.announce(ok.name + ' restored.'); this.shadowRoot.querySelector(ok ? '[data-subject-menu="' + id + '"]' : '[data-subject-edit="restore"][data-id="' + id + '"]')?.focus({ preventScroll: true }); }
      return;
    }
    switch (d.action) {
      case 'start': this.start(); break;
      case 'connect-ironcade': this.requestSettings(); break;
      case 'pause': this.pause(); break;
      case 'resume': this.resume(); break;
      case 'end': this.openEnd(); break;
      case 'remind': this.remind(); break;
      case 'discard': this.discard(); break;
      case 'back': this.cancelEnd(); break;
      case 'today': this.anchor = null; this.render(); this.shadowRoot.querySelector('#period-title')?.focus({ preventScroll: true }); break;
      case 'close-menu': { const id = this.menu?.id; this.menu = null; this.render(); this.shadowRoot.querySelector('[data-menu="' + id + '"]')?.focus({ preventScroll: true }); break; }
      case 'add-subject': this.addingSubject = true; this.study.notice = null; this.render(); this.shadowRoot.querySelector('#new-subject')?.focus({ preventScroll: true }); break;
      case 'cancel-add': this.addingSubject = false; this.study.notice = null; this.render(); this.shadowRoot.querySelector('[data-action="add-subject"]')?.focus({ preventScroll: true }); break;
      case 'toggle-archived': this.study.showArchived = !this.study.showArchived; this.study.notice = null; this.render(); this.shadowRoot.querySelector('[data-action="toggle-archived"]')?.focus({ preventScroll: true }); break;
      case 'close-subject-menu': { const id = this.study.menu?.id; this.study.menu = null; this.study.notice = null; this.render(); this.shadowRoot.querySelector('[data-subject-menu="' + id + '"]')?.focus({ preventScroll: true }); break; }
    }
  }

  onInput(ev) {
    if (ev.target.id === 'end-note' && this.ending) this.ending.note = ev.target.value;
    else if (ev.target.id === 'block-note') { this.block.note = ev.target.value; this.block.kept = ''; this.shadowRoot.querySelector('#block-kept')?.remove(); }
  }

  onSubmit(ev) {
    ev.preventDefault();
    const form = ev.target.closest('form');
    if (!form) return;
    const kind = form.dataset.form;
    if (kind === 'keep') this.keep();
    else if (kind === 'block') this.keepBlock();
    else if (kind === 'note') this.updateSession(form.dataset.id, { note: form.querySelector('input')?.value || '' });
    else if (kind === 'add-subject') {
      const added = this.addSubject(form.querySelector('input')?.value || '');
      if (added && form.dataset.where === 'timer') { this.draft.subject = added.name; this.draft.subjectId = added.id; this.addingSubject = false; }
      this.render(); this.sayNotice();
      if (added) this.announce(added.name + ' added.');
      const next = this.shadowRoot.querySelector(added && form.dataset.where === 'timer' ? '[data-subject="' + added.id + '"]' : '#new-subject');
      next?.focus({ preventScroll: true });
    }
    else if (kind === 'rename-subject') {
      const ok = this.renameSubject(form.dataset.id, form.querySelector('input')?.value || '');
      if (ok) this.study.menu = null;
      this.render(); this.sayNotice();
      if (ok) this.announce('Renamed to ' + ok.name + '.');
      this.shadowRoot.querySelector(ok ? '[data-subject-menu="' + form.dataset.id + '"]' : '#rename-subject')?.focus({ preventScroll: true });
    }
  }

  onKeydown(ev) {
    if (ev.key === 'Escape') {
      if (this.menu) { const id = this.menu.id; this.menu = null; this.render(); this.shadowRoot.querySelector('[data-menu="' + id + '"]')?.focus({ preventScroll: true }); ev.preventDefault(); }
      else if (this.study.menu) { const id = this.study.menu.id; this.study.menu = null; this.study.notice = null; this.render(); this.shadowRoot.querySelector('[data-subject-menu="' + id + '"]')?.focus({ preventScroll: true }); ev.preventDefault(); }
      else if (this.addingSubject) { this.addingSubject = false; this.study.notice = null; this.render(); this.shadowRoot.querySelector('[data-action="add-subject"]')?.focus({ preventScroll: true }); ev.preventDefault(); }
      else if (this.ending) { this.cancelEnd(); this.shadowRoot.querySelector('#timer-focus')?.focus({ preventScroll: true }); ev.preventDefault(); }
      return;
    }
    if ((ev.key === ' ' || ev.key === 'Enter') && ev.target.id === 'timer-focus') {
      /* Quality time is kept with its Keep button, never by a stray key. */
      if (!this.live && (this.draft.category === 'quality' || this.mode === 'hours')) return;
      ev.preventDefault();
      if (!this.live) this.start(); else this.openEnd();
      this.shadowRoot.querySelector('#timer-focus, #sheet-title')?.focus({ preventScroll: true });
    }
  }
}

if (!customElements.get('finite-focus')) customElements.define('finite-focus', FiniteFocus);
