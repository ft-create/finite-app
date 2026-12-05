/* FINITE — Free time: the `<finite-week>` element.

   view="week"         This week: the living Allotment, intended vs lived,
                       and the field of weeks for this year (home).
   view="checkin"      The weekly dialogue: last week, roughly how many
                       hours, this week, "Keep going."
   view="recaps"       Quarter, six months, year: one fact per card.
   view="welcome"      First run: what Finite is, committed time, the six
                       buckets, a first intention. Skippable.
   view="commitments"  The committed-time editor (Settings).

   It reads the same local records the timer writes (store.mjs sessions,
   week.mjs weeks and committed time) and writes weeks and committed time
   back, telling the host so it can sync them:
     finite-week-change         { weeks: [changed week records] }
     finite-commitments-change  { commitments }
     finite-checkin-reflection  { mood, text, weekId }  (mood history)
     finite-week-navigate       { view, auto? }   cancelable; the host routes

   Voice: docs/brand/FREE-TIME-SPEC.md §5. No streaks, scores or verdicts;
   "Just living" is never waste; weeks lived, never weeks left. */

import * as S from '../focus/store.mjs';
import * as W from '../focus/week.mjs';
import * as P from './periods.mjs';
import { mountMark, replayMark } from './mark.mjs';
import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)
const F = globalThis.FiniteFormat;

const root = new URL('./', import.meta.url);
const asset = p => new URL(p, root).href;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VIEWS = ['week', 'checkin', 'recaps', 'welcome', 'commitments'];
const MOODS = ['Very low', 'Low', 'In between', 'Good', 'Very good'];
const ON_HUE = { work: '#E4E4E0', home: '#E4E4E0' };
const BOUNDS = W.COMMITMENT_BOUNDS;
const STEP_HOURS = 0.5;
const MAX_LINE = 280;
const PHRASE = {
  quarter: c => (c ? 'this quarter' : 'in '),
  half: c => (c ? 'these six months' : 'in '),
  year: c => (c ? 'this year' : 'in ')
};

const badge = c => `<span class="ini" style="--hue:${c.hue};--on:${ON_HUE[c.id] || '#111111'}" aria-hidden="true">${c.initial}</span>`;
const clampTo = (v, lo, hi, step) => Math.min(hi, Math.max(lo, Math.round(v / step) * step));
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const fmtNum = v => String(Math.round(v * 2) / 2);

export class FiniteWeek extends HTMLElement {
  static get observedAttributes() { return ['view', 'identity', 'reduced-motion', 'dob', 'last-mood', 'start']; }

  /* Should the first-run screens show? Not when committed time is set, and
     not once they were finished or skipped on this device. */
  static needsWelcome(storage, identity) {
    try { return !W.loadCommitments(storage, identity) && !storage.getItem(S.storageKey(identity) + '.welcome'); } catch (e) { return false; }
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.now = () => Date.now();
    this._storage = null;
    this._marks = {};
    this.sessions = []; this.weeks = []; this.commitments = null;
    this.ci = null;           // the weekly dialogue in progress
    this.wl = null;           // the first-run screens in progress
    this.edit = null;         // the committed-time editor draft
    this.recap = { kind: 'year', index: 0 };
    this._replay = null;
  }

  /* ── public surface ─────────────────────────────────────────────────── */
  get storage() { if (this._storage) return this._storage; try { return window.localStorage; } catch (e) { return null; } }
  set storage(v) { this._storage = v; if (this.isConnected) this.reload(); }
  get view() { const v = this.getAttribute('view'); return VIEWS.includes(v) ? v : 'week'; }
  get identity() { return this.getAttribute('identity') || ''; }
  get tz() { return S.localZone(); }
  get reducedMotion() {
    if (this.getAttribute('reduced-motion') === 'true') return true;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  /* Committed time as used: the person's own, or the defaults until set. */
  get c() { return W.normalizeCommitments(this.commitments || W.COMMITMENT_DEFAULTS); }

  /* Cloud sessions arriving while the timer is not mounted. */
  applyRemoteSessions(list) {
    const st = this.storage; if (!st) return;
    this.sessions = S.mergeSessions(S.loadLocal(st, this.identity), list || []);
    S.saveLocal(st, this.identity, this.sessions);
    if (this.isConnected) this.backgroundRender();
  }

  /* Weeks or committed time changed elsewhere (the cloud mirror). */
  refresh() { this.load(); if (this.isConnected && !this.ci) this.backgroundRender(); }

  connectedCallback() {
    this.abort?.abort();
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.shadowRoot.addEventListener('focusout', () => {
      setTimeout(() => { if (this._paintAfterEditing && this.isConnected) this.backgroundRender(); }, 0);
    }, { signal });
    this.shadowRoot.addEventListener('click', e => this.onClick(e), { signal });
    this.shadowRoot.addEventListener('change', e => this.onChange(e), { signal });
    this.shadowRoot.addEventListener('input', e => this.onInput(e), { signal });
    this.shadowRoot.addEventListener('submit', e => e.preventDefault(), { signal });
    this.reload();
  }

  disconnectedCallback() { this.abort?.abort(); clearTimeout(this._replay); clearTimeout(this._autoRetry); }

  attributeChangedCallback(name, old, value) {
    if (old === value || !this.isConnected) return;
    if (name === 'identity') { this.reload(); return; }
    if (name === 'view') { this.ci = null; this.wl = null; this.edit = null; this.load(); }
    if (name === 'view') this.render(); else this.backgroundRender();
    if (name === 'view') this.maybeAutoCheckin();
  }

  load() {
    const st = this.storage;
    this.sessions = st ? S.loadLocal(st, this.identity) : [];
    this.weeks = st ? W.loadWeeks(st, this.identity) : [];
    this.commitments = st ? W.loadCommitments(st, this.identity) : null;
  }

  reload() { this.load(); this.ci = null; this.wl = null; this.edit = null; this.render(); this.maybeAutoCheckin(); }

  flag(name) { try { return this.storage?.getItem(S.storageKey(this.identity) + '.' + name) || null; } catch (e) { return null; } }
  setFlag(name, v) { try { this.storage?.setItem(S.storageKey(this.identity) + '.' + name, String(v)); } catch (e) { /* blocked storage */ } }
  /* The check-in's mood and one line, kept on this device while the
     dialogue is open so a reload or a closed tab does not lose them (I4).
     Keyed by the week being closed, under the identity's finite.focus.*
     prefix, so Delete everything removes it; cleared on Save. */
  draftKey() { return S.storageKey(this.identity) + '.checkinDraft'; }
  loadDraft(weekId) {
    try {
      const d = JSON.parse(this.storage?.getItem(this.draftKey()) || 'null');
      if (!d || d.weekId !== weekId) return null;
      return { mood: MOODS.includes(d.mood) ? d.mood : '', line: typeof d.line === 'string' ? d.line.slice(0, MAX_LINE) : '' };
    } catch (e) { return null; }
  }
  saveDraft() {
    const ci = this.ci; if (!ci || !ci.steps.includes(1)) return;
    try {
      if (!ci.mood && !ci.line) this.storage?.removeItem(this.draftKey());
      else this.storage?.setItem(this.draftKey(), JSON.stringify({ weekId: this.lastId(), mood: ci.mood, line: ci.line }));
    } catch (e) { /* blocked storage: the draft lives only in memory */ }
  }
  clearDraft() { try { this.storage?.removeItem(this.draftKey()); } catch (e) { /* blocked storage */ } }

  navigate(view, extra = {}) {
    return this.dispatchEvent(new CustomEvent('finite-week-navigate', { detail: { view, ...extra }, bubbles: true, composed: true, cancelable: true }));
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })); }
  announce(t) { const a = this.shadowRoot.querySelector('#announcer'); if (a) a.textContent = t; }

  /* ── weeks ──────────────────────────────────────────────────────────── */
  currentId() { return W.weekId(this.now(), this.tz); }
  lastId() { return W.shiftWeekId(this.currentId(), -1); }
  record(id) { return this.weeks.find(w => w.weekId === id && W.isLiveWeek(w)) || null; }
  picture(id) { return P.weekPicture(id, { sessions: this.sessions, weeks: this.weeks, commitments: this.c, tz: this.tz }); }
  lastOpen() { return !W.isClosedWeek(this.record(this.lastId())); }

  saveWeeks(changed) {
    this.weeks = W.mergeWeeks(this.weeks, changed);
    const st = this.storage; if (st) W.saveWeeks(st, this.identity, this.weeks);
    this.emit('finite-week-change', { weeks: changed });
  }

  saveCommitments(values) {
    const rec = W.makeCommitments(values, Math.max(this.now(), ((this.commitments && this.commitments.updatedAt) || 0) + 1));
    this.commitments = rec;
    const st = this.storage; if (st) W.saveCommitments(st, this.identity, rec);
    /* This week's snapshot follows, so its free hours are the new ones. */
    const cur = this.record(this.currentId());
    if (cur && !W.isClosedWeek(cur)) this.saveWeeks([W.editWeek(cur, { commitments: rec }, this.now())]);
    this.emit('finite-commitments-change', { commitments: rec });
  }

  /* The weekly dialogue opens by itself on the first visit of a new week
     while last week is not closed: once a week, and only for someone who
     was here last week (a record, a session, or first run before it). */
  maybeAutoCheckin() {
    if (this.view !== 'week') return;
    const cur = this.currentId();
    if (this.flag('checkinPrompt') === cur || !this.lastOpen()) return;
    const { start, end } = W.weekRange(this.lastId(), this.tz);
    const welcomed = Number(this.flag('welcome')) || 0;
    const wasHere = !!this.record(this.lastId()) || (welcomed && welcomed < end) || this.sessions.some(s => S.isLive(s) && s.startedAt < end && s.endedAt > start);
    if (!wasHere) return;
    /* Only count the prompt as shown once the shell has taken it. */
    if (!this.navigate('checkin', { auto: true })) { this.setFlag('checkinPrompt', cur); return; }
    clearTimeout(this._autoRetry);
    if ((this._autoTries = (this._autoTries || 0) + 1) <= 10) this._autoRetry = setTimeout(() => { if (this.isConnected) this.maybeAutoCheckin(); }, 300);
  }

  /* ── rendering ──────────────────────────────────────────────────────── */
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
    const v = this.view;
    const body = v === 'checkin' ? this.renderCheckin() : v === 'recaps' ? this.renderRecaps() : v === 'welcome' ? this.renderWelcome() : v === 'commitments' ? this.renderCommitments() : this.renderWeek();
    this.shadowRoot.innerHTML = `<link rel="stylesheet" href="${asset('freetime.css')}"><section class="ft${this.reducedMotion ? ' reduced' : ''}" data-view="${v}">${body}<div class="sr-only" role="status" aria-live="polite" id="announcer"></div></section>`;
    this.mountMarks();
  }

  /* Marks survive re-renders: the same element is moved into its slot. */
  mountMarks() {
    for (const slot of this.shadowRoot.querySelectorAll('[data-mark]')) {
      const key = slot.dataset.mark, data = this._markData?.[key];
      if (!data) continue;
      const holder = this._marks[key] || (this._marks[key] = this.ownerDocument.createElement('div'));
      holder.className = 'mark-holder';
      slot.append(holder);
      mountMark(holder, { ...data, reduced: this.reducedMotion });
    }
  }
  markData(key, data) { (this._markData ||= {})[key] = data; return `<div class="mark-slot" data-mark="${key}"></div>`; }

  rows(intended, lived, { caption }) {
    return `<table class="buckets"><caption class="sr-only">${esc(caption)}</caption><thead><tr><th scope="col"><span class="sr-only">Bucket</span></th><th scope="col">Intended</th><th scope="col">Lived</th></tr></thead><tbody>${S.CATEGORIES.map(c => `<tr data-bucket="${c.id}"><th scope="row"><span class="bk">${badge(c)}<span>${esc(c.id === 'work' ? 'Chosen work' : c.label)}</span></span></th><td class="num">${P.hoursLabel(intended[c.id])}</td><td class="num">${P.hoursLabel(lived[c.id])}</td></tr>`).join('')}</tbody></table>`;
  }

  /* This week (home) */
  renderWeek() {
    const now = this.now(), tz = this.tz, cur = this.currentId(), pic = this.picture(cur);
    const year = W.parseWeekId(cur).year;
    const field = W.fieldOfWeeks(this.weeks, year, tz, now);
    const mood = this.getAttribute('last-mood');
    const unset = !this.commitments;
    const work = pic.parts.work;
    const lines = [
      work > 0 ? `<p class="line" id="chosen-work">Work used ${P.roundHours(work)} of your free hours.</p>` : '',
      pic.overflow ? `<p class="line">This week ran fuller than your free hours.</p>` : '',
      `<p class="line" id="just-living">Just living: ${P.hoursLabel(pic.justLiving)}. That counts too.</p>`
    ].join('');
    const squares = field.map(f => {
      const state = f.state === 'closed' ? 'closed' : f.state === 'current' ? 'current' : f.future ? 'future' : 'open';
      const word = { closed: 'closed', current: 'this week', future: 'to come', open: 'not closed' }[state];
      return `<li class="sq ${state}" title="Week ${f.week}, ${word}"><span class="sr-only">Week ${f.week}, ${word}</span></li>`;
    }).join('');
    const closed = field.filter(f => f.state === 'closed').length;
    return `<header class="heading"><h1 tabindex="-1">This week</h1><p id="free-line">About ${P.roundHours(pic.free)} free hours this week.</p>${unset ? `<p class="note" id="usual-note">Using usual hours for now. <button type="button" class="link" data-action="set-commitments">Set yours</button></p>` : ''}</header>
<div class="week-grid">
  <div class="mark-col">${this.markData('week', { free: pic.free, parts: pic.parts, intention: pic.intended, committed: 168 - pic.free })}</div>
  <div class="rows-col">
    ${this.rows(pic.intended, pic.parts, { caption: 'This week, intended and lived hours' })}
    ${lines}
    <div class="actions"><button type="button" class="primary" data-action="log">Log time</button><button type="button" data-action="checkin">Weekly check-in</button></div>
    ${mood ? `<p class="mood" id="last-mood">Last check-in: ${esc(mood)}</p>` : ''}
  </div>
</div>
<section class="weeks-field" aria-labelledby="field-title"><h2 id="field-title">Your weeks in ${year}</h2><p class="dim">${closed ? `Filled weeks are closed. ${closed} so far.` : 'A week fills when you close it.'}</p><ol class="squares" aria-label="${esc('Weeks of ' + year + ': ' + closed + ' closed')}">${squares}</ol></section>`;
  }

  /* ── steppers and choices shared by the dialogue, first run, Settings ─ */
  stepper(id, label, value, { min = 0, max = 168, step = STEP_HOURS, hint = '', unit = 'h' } = {}) {
    return `<div class="field" data-field="${id}"><label for="${id}">${esc(label)}</label><div class="stepper"><button type="button" data-step="-${step}" data-for="${id}" aria-label="${esc('Less ' + label)}" ${value <= min ? 'disabled' : ''}>−</button><input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${fmtNum(value)}" data-min="${min}" data-max="${max}" data-stepsize="${step}" aria-describedby="${id}-unit"><span class="unit" id="${id}-unit">${esc(unit)}</span><button type="button" data-step="${step}" data-for="${id}" aria-label="${esc('More ' + label)}" ${value >= max ? 'disabled' : ''}>+</button></div>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}</div>`;
  }

  intentionPicker(draft, { hours = true } = {}) {
    const lean = draft.mode === 'lean';
    const leanRow = lean ? `<div class="chips" role="radiogroup" aria-label="Lean into">${S.CATEGORIES.map(c => `<button type="button" role="radio" aria-checked="${draft.lean === c.id}" data-lean="${c.id}">${badge(c)}${esc(c.label)}</button>`).join('')}</div>` : '';
    const hourRows = hours ? `<details class="more"${Object.keys(draft.hours).length ? ' open' : ''}><summary>Add hours <span class="dim">(optional)</span></summary>${S.CATEGORIES.map(c => this.stepper('ih-' + c.id, c.id === 'work' ? 'Chosen work' : c.label, draft.hours[c.id] || 0, { max: 168 })).join('')}</details>` : '';
    return `<div class="chips" role="radiogroup" aria-label="This week">${[['balanced', 'A little of everything'], ['lean', 'Lean into…']].map(([m, l]) => `<button type="button" role="radio" aria-checked="${draft.mode === m}" data-mode="${m}">${l}</button>`).join('')}</div>${leanRow}${hourRows}`;
  }

  /* ── the weekly dialogue ────────────────────────────────────────────── */
  startCheckin() {
    const lastId = this.lastId(), rec = this.record(lastId), open = this.lastOpen();
    const prefill = W.prefillEstimate(this.sessions, lastId, this.tz);
    const estimate = {};
    for (const k of S.CATEGORY_IDS) estimate[k] = rec && typeof rec.estimate[k] === 'number' ? rec.estimate[k] : prefill[k];
    const curRec = this.record(this.currentId());
    const i = W.normalizeIntention(curRec && curRec.intention);
    const kept = open ? this.loadDraft(lastId) : null;
    this.ci = { steps: open ? [1, 2, 3, 4] : [3, 4], at: 0, estimate, mood: kept ? kept.mood : '', line: kept ? kept.line : '', mode: i.mode, lean: i.lean, hours: { ...i.hours } };
  }

  renderCheckin() {
    if (!this.ci) this.startCheckin();
    const ci = this.ci, step = ci.steps[ci.at], n = ci.steps.length;
    const head = `<p class="step">Weekly check-in · ${ci.at + 1} of ${n}</p>`;
    const close = `<button type="button" class="link" data-action="close">Not now</button>`;
    if (step === 1) {
      const pic = this.picture(this.lastId());
      return `${head}<h1 tabindex="-1">Last week</h1><p class="lede" id="last-sentence">${esc(P.weekSentence(pic))}</p>
${this.markData('ci-last', { free: pic.free, parts: pic.parts, intention: pic.intended, detail: true })}
<div class="actions"><button type="button" class="primary" data-action="next">Next</button>${close}</div>`;
    }
    if (step === 2) {
      const c = this.c;
      return `${head}<h1 tabindex="-1">Roughly how many hours went to each?</h1>
<form class="estimates" aria-label="Hours last week">${S.CATEGORIES.map(b => this.stepper('est-' + b.id, b.label, ci.estimate[b.id], { hint: b.id === 'work' ? 'All work. Your usual ' + fmtNum(c.workHours) + ' h are committed time.' : '' })).join('')}</form>
<fieldset class="mood-set"><legend>How did it feel? <span class="dim">(optional)</span></legend><div class="moods" role="radiogroup" aria-label="Mood">${MOODS.map(m => `<button type="button" role="radio" aria-checked="${ci.mood === m}" data-mood="${esc(m)}">${esc(m)}</button>`).join('')}</div>
<label class="sr-only" for="ci-line">One line, optional</label><input id="ci-line" type="text" dir="auto" maxlength="${MAX_LINE}" autocomplete="off" placeholder="One line, if you like" value="${esc(ci.line)}"></fieldset>
<div class="actions"><button type="button" class="primary" data-action="next">Next</button><button type="button" data-action="back">Back</button></div>`;
    }
    if (step === 3) {
      return `${head}<h1 tabindex="-1">This week</h1><p class="lede">What would you like more of this week?</p>
${this.intentionPicker(ci)}
<div class="actions"><button type="button" class="primary" data-action="save">Save</button>${ci.at ? '<button type="button" data-action="back">Back</button>' : close}</div>`;
    }
    const pic = this.picture(this.currentId());
    return `${head}<h1 tabindex="-1">Keep going.</h1>
${this.markData('ci-next', { free: pic.free, parts: pic.intended })}
<div class="actions"><button type="button" class="primary" data-action="done">See this week</button></div>`;
  }

  saveCheckin() {
    const ci = this.ci, now = this.now(), tz = this.tz, c = this.c;
    const changed = [];
    const vals = { workHours: c.workHours, sleepHours: c.sleepHours, otherHours: c.otherHours };
    if (ci.steps.includes(1)) {
      const id = this.lastId(), rec = this.record(id);
      const estimate = { ...ci.estimate };
      changed.push(rec ? W.editWeek(rec, { estimate, closedAt: now }, now) : W.makeWeek({ weekId: id, tz, commitments: vals, estimate, closedAt: now }, now));
    }
    const intention = { mode: ci.mode === 'lean' && ci.lean ? 'lean' : 'balanced', lean: ci.mode === 'lean' ? ci.lean : null, hours: ci.hours };
    const curId = this.currentId(), cur = this.record(curId);
    changed.push(cur ? W.editWeek(cur, { intention }, now) : W.makeWeek({ weekId: curId, tz, commitments: vals, intention }, now));
    this.saveWeeks(changed);
    if (ci.steps.includes(1) && (ci.mood || ci.line.trim())) this.emit('finite-checkin-reflection', { mood: ci.mood, text: ci.line.trim().slice(0, MAX_LINE), weekId: this.lastId() });
    this.setFlag('checkinPrompt', curId);
    this.clearDraft();
  }

  /* ── recaps ─────────────────────────────────────────────────────────── */
  renderRecaps() {
    const now = this.now(), tz = this.tz, r = this.recap;
    const since = P.firstRecorded(this.sessions, this.weeks, tz);
    const periods = P.recapPeriods(r.kind, { now, tz, since });
    const idx = Math.min(r.index, periods.length - 1), per = periods[idx];
    /* Counted from the first week anything was recorded: free hours before
       Finite was here are nobody's to recap. */
    const b = P.periodBudget({ sessions: this.sessions, weeks: this.weeks, commitments: this.c, start: Math.max(per.start, since == null ? per.start : W.weekRange(W.weekId(since, tz), tz).start), end: per.end, tz, now });
    const kinds = `<nav class="segments" aria-label="Recap length">${P.RECAP_KINDS.map(k => `<button type="button" data-kind="${k}" aria-pressed="${k === r.kind}">${P.RECAP_LABELS[k]}</button>`).join('')}</nav>`;
    const chips = `<div class="chips periods" role="radiogroup" aria-label="Which period">${periods.map((p, i) => `<button type="button" role="radio" aria-checked="${i === idx}" data-period="${i}">${esc(p.label)}${p.current ? ' · so far' : ''}</button>`).join('')}</div>`;
    const head = `<header class="heading"><h1 tabindex="-1">Recaps</h1><p>Where your free hours went.</p></header>${kinds}${chips}`;
    if (!b.logged) return `${head}<div class="empty-panel"><p class="empty" id="recap-empty">Nothing logged yet. That's allowed.</p></div>`;
    const when = per.current ? PHRASE[r.kind](true) : PHRASE[r.kind](false) + per.label;
    const cards = [];
    const R = b.parts;
    if (R.quality > 0) cards.push(`Of your ${P.roundHours(b.free)} free hours ${when}, ${P.roundHours(R.quality)} went to the people you love.`);
    else cards.push(`About ${P.roundHours(b.free)} free hours ${when}.`);
    const lean = P.leaning(R);
    if (lean.top) { const c = S.categoryById(lean.top); cards.push(`Most of your chosen hours went to ${lean.top === 'work' ? 'chosen work' : c.label.toLowerCase()}: ${P.hoursLabel(R[lean.top])}.`); }
    const body = R.fitness + R.meditation + R.spirituality;
    if (body > 0) cards.push(`${P.hoursLabel(body)} went to body and spirit.`);
    if (R.work > 0) cards.push(`Work used ${P.roundHours(R.work)} of your free hours.`);
    cards.push(`Just living: ${P.hoursLabel(b.justLiving)}. That counts too.`);
    if (b.closed) cards.push(`You closed ${b.closed} ${b.closed === 1 ? 'week' : 'weeks'} with a check-in.`);
    const lived = P.weeksLived(this.getAttribute('dob'), Math.min(now, per.end - 1));
    const life = lived != null
      ? `<li class="card life"><p class="fact" id="life-week">Week ${F.number(lived)} of your life.</p><p class="dim">Weeks lived so far.</p></li>`
      : `<li class="card life"><p class="fact">Set against weeks lived?</p><p class="dim">Add your birth date. <button type="button" class="link" data-action="add-dob">Add it</button></p></li>`;
    const last = b.perWeek.length ? b.perWeek[b.perWeek.length - 1] : null;
    return `${head}
<ol class="cards" aria-label="${esc('Recap, ' + per.label)}">
<li class="card replay">${this.markData('recap', last ? { free: last.free, parts: last.parts } : { free: 0, parts: null })}<button type="button" data-action="replay">Replay ${esc(per.current ? 'so far' : per.label)}</button></li>
${cards.map(t => `<li class="card"><p class="fact">${esc(t)}</p></li>`).join('')}
${life}
<li class="card"><p class="fact">Keep going.</p></li>
</ol>`;
  }

  /* Steps the mark through each week of the period, then rests on the last. */
  replayRecap() {
    clearTimeout(this._replay);
    const now = this.now(), tz = this.tz, r = this.recap;
    const since = P.firstRecorded(this.sessions, this.weeks, tz);
    const periods = P.recapPeriods(r.kind, { now, tz, since });
    const per = periods[Math.min(r.index, periods.length - 1)];
    const weeks = P.periodBudget({ sessions: this.sessions, weeks: this.weeks, commitments: this.c, start: Math.max(per.start, since == null ? per.start : W.weekRange(W.weekId(since, tz), tz).start), end: per.end, tz, now }).perWeek;
    const holder = this._marks.recap; if (!holder || !weeks.length) return;
    if (this.reducedMotion) { const w = weeks[weeks.length - 1]; mountMark(holder, { free: w.free, parts: w.parts, reduced: true }); return; }
    let i = 0;
    const step = () => { const w = weeks[i]; mountMark(holder, { free: w.free, parts: w.parts }); if (++i < weeks.length) this._replay = setTimeout(step, 700); };
    replayMark(holder, weeks[0].intended);
    step();
  }

  /* ── first run ──────────────────────────────────────────────────────── */
  renderWelcome() {
    if (!this.wl) {
      const c = this.c, cur = this.record(this.currentId()), i = W.normalizeIntention(cur && cur.intention);
      this.wl = { at: this.getAttribute('start') === 'commitments' ? 1 : 0, values: { workHours: c.workHours, sleepHours: c.sleepHours, otherHours: c.otherHours }, mode: i.mode, lean: i.lean, hours: {} };
    }
    const wl = this.wl, skip = `<button type="button" class="link" data-action="skip">Skip for now</button>`;
    const head = `<p class="step">${wl.at + 1} of 4</p>`;
    if (wl.at === 0) {
      return `${head}<div class="welcome-mark">${this.markData('welcome', { free: 46, parts: { work: 6, home: 8, quality: 13, fitness: 4, meditation: 2, spirituality: 3 }, intention: { work: 4, home: 7, quality: 8, fitness: 6, meditation: 4, spirituality: 4 }, label: 'The Finite mark: a square of free hours in three parts' })}</div>
<h1 tabindex="-1">Some of your week is already spoken for.</h1><p class="lede">Finite helps with the rest.</p>
<div class="actions"><button type="button" class="primary" data-action="wnext">Begin</button>${skip}</div>`;
    }
    if (wl.at === 1) {
      return `${head}<h1 tabindex="-1">Your committed time</h1><p class="lede">Set once. Change it any time.</p>
${this.commitmentFields(wl.values)}
<div class="actions"><button type="button" class="primary" data-action="wsave">Next</button>${skip}</div>`;
    }
    if (wl.at === 2) {
      return `${head}<h1 tabindex="-1">Six places for your time</h1><p class="lede">Log to any of them. Leave the rest as living.</p>
<ul class="six">${S.CATEGORIES.map(c => `<li>${badge(c)}<span>${esc(c.label)}</span></li>`).join('')}</ul>
<div class="actions"><button type="button" class="primary" data-action="wnext">Next</button>${skip}</div>`;
    }
    return `${head}<h1 tabindex="-1">This week</h1><p class="lede">What would you like more of this week?</p>
${this.intentionPicker(wl, { hours: false })}
<div class="actions"><button type="button" class="primary" data-action="wdone">Start</button>${skip}</div>`;
  }

  commitmentFields(v) {
    const free = W.freeHours(v);
    return `<form class="commitments" aria-label="Committed time">
${this.stepper('c-work', 'Work, hours a week', v.workHours, { max: BOUNDS.workHours.max })}
${this.stepper('c-sleep', 'Sleep, hours a night', v.sleepHours, { max: BOUNDS.sleepHours.max })}
${this.stepper('c-other', 'Other, hours a week', v.otherHours, { max: BOUNDS.otherHours.max, hint: 'Commute, caregiving, school.' })}
</form><p class="line" id="free-preview">That leaves about ${P.roundHours(free)} free hours a week.</p>`;
  }

  finishWelcome(save) {
    const now = this.now();
    if (save) {
      const wl = this.wl, curId = this.currentId(), cur = this.record(curId), c = this.c;
      const intention = { mode: wl.mode === 'lean' && wl.lean ? 'lean' : 'balanced', lean: wl.mode === 'lean' ? wl.lean : null, hours: {} };
      this.saveWeeks([cur ? W.editWeek(cur, { intention }, now) : W.makeWeek({ weekId: curId, tz: this.tz, commitments: { workHours: c.workHours, sleepHours: c.sleepHours, otherHours: c.otherHours }, intention }, now)]);
    }
    this.setFlag('welcome', now);
    this.setFlag('checkinPrompt', this.currentId());
    this.navigate('week');
  }

  /* ── committed time in Settings ─────────────────────────────────────── */
  renderCommitments() {
    if (!this.edit) { const c = this.c; this.edit = { values: { workHours: c.workHours, sleepHours: c.sleepHours, otherHours: c.otherHours }, saved: '' }; }
    return `${this.commitmentFields(this.edit.values)}<div class="actions"><button type="button" class="primary" data-action="csave">Save</button>${this.commitments ? '' : '<span class="dim" id="not-set">Not set yet. These are the usual hours.</span>'}</div>${this.edit.saved ? `<p class="line" id="c-saved" tabindex="-1">${esc(this.edit.saved)}</p>` : ''}`;
  }

  /* ── events ─────────────────────────────────────────────────────────── */
  fieldTarget(id) {
    if (id.startsWith('est-')) return [this.ci.estimate, id.slice(4)];
    if (id.startsWith('ih-')) return [(this.ci || this.wl).hours, id.slice(3)];
    const key = { 'c-work': 'workHours', 'c-sleep': 'sleepHours', 'c-other': 'otherHours' }[id];
    return key ? [(this.view === 'welcome' ? this.wl : this.edit).values, key] : [null, null];
  }

  setField(id, value, rerender) {
    const input = this.shadowRoot.getElementById(id); if (!input) return;
    const min = +input.dataset.min, max = +input.dataset.max, step = +input.dataset.stepsize;
    const [obj, key] = this.fieldTarget(id); if (!obj) return;
    const n = num(value);
    if (n === null) { input.value = fmtNum(obj[key] || 0); return; }
    const v = clampTo(n, min, max, step);
    if (id.startsWith('ih-') && v === 0) delete obj[key]; else obj[key] = v;
    if (rerender) { this.render(); this.shadowRoot.getElementById(id)?.focus?.({ preventScroll: true }); }
    else { input.value = fmtNum(v); this.syncPreview(); }
  }

  syncPreview() {
    const p = this.shadowRoot.querySelector('#free-preview');
    const vals = this.view === 'welcome' ? this.wl?.values : this.edit?.values;
    if (p && vals) p.textContent = 'That leaves about ' + P.roundHours(W.freeHours(vals)) + ' free hours a week.';
  }

  focusFirst() { this.shadowRoot.querySelector('h1')?.focus({ preventScroll: true }); }

  onClick(ev) {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.step) {
      const input = this.shadowRoot.getElementById(d.for); if (!input) return;
      const [obj, key] = this.fieldTarget(d.for);
      this.setField(d.for, (obj && obj[key] || 0) + Number(d.step), false);
      this.render();
      this.shadowRoot.querySelector(`[data-step="${d.step}"][data-for="${d.for}"]`)?.focus({ preventScroll: true });
      return;
    }
    const draft = this.ci || this.wl;
    if (d.mode && draft) { draft.mode = d.mode; if (d.mode === 'lean' && !draft.lean) draft.lean = 'quality'; if (d.mode === 'balanced') draft.lean = null; this.render(); this.shadowRoot.querySelector(`[data-mode="${d.mode}"]`)?.focus({ preventScroll: true }); return; }
    if (d.lean && draft) { draft.lean = d.lean; this.shadowRoot.querySelectorAll('[data-lean]').forEach(x => x.setAttribute('aria-checked', String(x === b))); return; }
    if (d.mood !== undefined && this.ci) { this.ci.mood = this.ci.mood === d.mood ? '' : d.mood; this.shadowRoot.querySelectorAll('[data-mood]').forEach(x => x.setAttribute('aria-checked', String(x.dataset.mood === this.ci.mood))); this.saveDraft(); return; }
    if (d.kind) { this.recap = { kind: d.kind, index: 0 }; this.render(); this.shadowRoot.querySelector(`[data-kind="${d.kind}"]`)?.focus({ preventScroll: true }); return; }
    if (d.period !== undefined) { this.recap.index = Number(d.period); this.render(); this.shadowRoot.querySelector(`[data-period="${d.period}"]`)?.focus({ preventScroll: true }); return; }
    switch (d.action) {
      case 'log': this.navigate('log'); break;
      case 'checkin': this.navigate('checkin'); break;
      case 'set-commitments': this.navigate('settings', { section: 'commitments' }); break;
      case 'add-dob': this.navigate('baseline'); break;
      case 'close': this.ci = null; this.navigate('week'); break;
      case 'next': this.ci.at = Math.min(this.ci.at + 1, this.ci.steps.length - 1); this.render(); this.focusFirst(); break;
      case 'back': this.ci.at = Math.max(0, this.ci.at - 1); this.render(); this.focusFirst(); break;
      case 'save': this.saveCheckin(); this.ci.at = this.ci.steps.length - 1; this.render(); this.focusFirst(); this.announce('Saved. Last week is closed.'); break;
      case 'done': this.ci = null; this.navigate('week'); break;
      case 'replay': this.replayRecap(); break;
      case 'wnext': this.wl.at = Math.min(3, this.wl.at + 1); this.render(); this.focusFirst(); break;
      case 'wsave': this.saveCommitments(this.wl.values); this.wl.at = 2; this.render(); this.focusFirst(); break;
      case 'wdone': this.finishWelcome(true); break;
      case 'skip': this.finishWelcome(false); break;
      case 'csave': this.saveCommitments(this.edit.values); this.edit.saved = 'Saved. About ' + P.roundHours(W.freeHours(this.edit.values)) + ' free hours a week.'; this.render(); this.shadowRoot.querySelector('#c-saved')?.focus({ preventScroll: true }); break;
    }
  }

  onChange(ev) {
    const t = ev.target;
    if (t.matches && t.matches('.stepper input')) { this.setField(t.id, t.value, false); }
  }

  onInput(ev) {
    const t = ev.target;
    if (t.id === 'ci-line' && this.ci) { this.ci.line = t.value.slice(0, MAX_LINE); this.saveDraft(); }
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('finite-week')) customElements.define('finite-week', FiniteWeek);
