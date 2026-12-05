process.env.TZ = 'America/Toronto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import * as S from '../public/focus/store.mjs';
import * as W from '../public/focus/week.mjs';
import * as P from '../public/freetime/periods.mjs';

/* The production element in its own realm; ESM plumbing removed and the
   real pure modules handed in. The mark seam (mark.mjs) runs too; the
   <finite-allotment> it mounts is simply an unknown element here. */
const strip = src => src.replace(/^import[^\n]*\n/gm, '').replace(/^export\s+/gm, '');
const markSrc = strip(readFileSync(new URL('../public/freetime/mark.mjs', import.meta.url), 'utf8'));
const source = strip(readFileSync(new URL('../public/freetime/freetime.mjs', import.meta.url), 'utf8')).replaceAll('import.meta.url', JSON.stringify('https://finite.test/freetime/freetime.mjs'));
const TZ = 'America/Toronto';
const t = iso => Date.parse(iso);
const NOW = t('2026-10-13T14:00:00-04:00'); // Tuesday of 2026-W42
const FORBIDDEN = /streak|goal|score|target|wasted|remaining|weeks left|!/i;

function browser(tc) {
  const errors = [];
  const vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e));
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://finite.test/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.__deps = { S, W, P };
  w.eval(readFileSync(new URL('../public/model/format.js', import.meta.url), 'utf8')); // the page loads it before the modules
  w.matchMedia = () => ({ matches: true });
  w.eval(`(()=>{const {S,W,P}=window.__deps;${markSrc}\n${source}\n})();`);
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  let now = NOW;
  const events = [];
  for (const type of ['finite-week-change', 'finite-commitments-change', 'finite-checkin-reflection', 'finite-week-navigate']) w.document.addEventListener(type, e => { if (!w.__noShell) { if (type === 'finite-week-navigate') e.preventDefault(); events.push({ type, detail: e.detail }); } });
  const env = {
    w, storage, store, events,
    window: w,
    get now() { return now; }, set now(v) { now = v; },
    mount(view, attrs = {}) {
      const el = w.document.createElement('finite-week');
      el.storage = storage; el.now = () => now;
      el.setAttribute('view', view);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      w.document.body.append(el);
      return el;
    },
    q: (el, sel) => el.shadowRoot.querySelector(sel),
    click(el, sel) { const b = el.shadowRoot.querySelector(sel); assert.ok(b, sel + ' is present'); b.click(); return b; },
    text(el, sel = '.ft') { const n = el.shadowRoot.querySelector(sel); return n ? n.textContent.replace(/\s+/g, ' ').trim() : ''; },
    type(el, sel, value) { const i = el.shadowRoot.querySelector(sel); i.value = value; i.dispatchEvent(new w.Event('input', { bubbles: true })); i.dispatchEvent(new w.Event('change', { bubbles: true })); },
    of: type => events.filter(e => e.type === type).map(e => JSON.parse(JSON.stringify(e.detail)))
  };
  tc.after(() => { w.document.body.replaceChildren(); try { assert.deepEqual(errors, []); } finally { w.close(); } });
  return env;
}
const session = (category, startIso, endIso) => S.makeSession({ category, startedAt: t(startIso), endedAt: t(endIso), tz: TZ }, NOW - 1000);

test('first run: what Finite is, committed time (40 / 7.5 / 5, editable), the six buckets, a first intention', t2 => {
  const env = browser(t2);
  assert.equal(env.w.customElements.get('finite-week').needsWelcome(env.storage, ''), true, 'nothing set: the first run shows');
  const el = env.mount('welcome');
  assert.equal(env.text(el, 'h1'), 'Some of your week is already spoken for.');
  assert.equal(env.text(el, '.lede'), 'Finite helps with the rest.');
  assert.ok(env.q(el, '[data-mark="welcome"] finite-allotment'), 'the living mark is there');
  env.click(el, '[data-action="wnext"]');
  assert.equal(env.text(el, '.step'), '2 of 4');
  assert.deepEqual(['#c-work', '#c-sleep', '#c-other'].map(s => env.q(el, s).value), ['40', '7.5', '5']);
  assert.equal(env.text(el, '#free-preview'), 'That leaves about 71 free hours a week.');
  env.type(el, '#c-work', '45');
  env.click(el, '[data-step="0.5"][data-for="c-sleep"]');
  assert.equal(env.q(el, '#c-sleep').value, '8');
  assert.equal(env.text(el, '#free-preview'), 'That leaves about 62 free hours a week.', '168 − 56 − 45 − 5');
  env.type(el, '#c-other', '500');
  assert.equal(env.q(el, '#c-other').value, '100', 'clamped to the bounds');
  env.type(el, '#c-other', '5');
  env.click(el, '[data-action="wsave"]');
  const saved = W.loadCommitments(env.storage, '');
  assert.deepEqual(W.commitmentValues(saved), { workHours: 45, sleepHours: 8, otherHours: 5 });
  assert.equal(env.of('finite-commitments-change').length, 1, 'the host is told, so it can sync');
  assert.equal(env.text(el, 'h1'), 'Six places for your time');
  assert.deepEqual([...el.shadowRoot.querySelectorAll('.six li')].map(li => li.textContent.trim()), ['WWork', 'HHome', 'QQuality time', 'FFitness', 'MMeditation', 'SSpirituality']);
  env.click(el, '[data-action="wnext"]');
  env.click(el, '[data-mode="lean"]');
  env.click(el, '[data-lean="fitness"]');
  env.click(el, '[data-action="wdone"]');
  const week = W.loadWeeks(env.storage, '').find(w => w.weekId === '2026-W42');
  assert.deepEqual(week.intention, { mode: 'lean', lean: 'fitness', hours: {} });
  assert.deepEqual(week.commitments, { workHours: 45, sleepHours: 8, otherHours: 5 });
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'week');
  assert.equal(env.w.customElements.get('finite-week').needsWelcome(env.storage, ''), false, 'never twice');
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('first run can be skipped from any screen, and an existing person starts at committed time', t2 => {
  const env = browser(t2);
  const el = env.mount('welcome', { start: 'commitments' });
  assert.equal(env.text(el, '.step'), '2 of 4');
  assert.equal(env.text(el, '[data-action="skip"]'), 'Skip for now');
  env.click(el, '[data-action="skip"]');
  assert.equal(W.loadCommitments(env.storage, ''), null, 'skipping saves nothing');
  assert.equal(env.w.customElements.get('finite-week').needsWelcome(env.storage, ''), false);
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'week');
});

test('This week: free hours from committed time, intended vs lived per bucket, chosen work only beyond the usual, just living', t2 => {
  const env = browser(t2);
  W.saveCommitments(env.storage, '', W.makeCommitments({ workHours: 40, sleepHours: 8, otherHours: 10 }, NOW - 9000));
  env.storage.setItem(S.storageKey('') + '.welcome', String(NOW - 8000));
  S.saveLocal(env.storage, '', [
    session('work', '2026-10-12T09:00:00-04:00', '2026-10-12T17:00:00-04:00'), // 8 h of work: all usual
    session('quality', '2026-10-12T19:00:00-04:00', '2026-10-12T22:00:00-04:00')
  ]);
  const el = env.mount('week', { 'last-mood': 'Good' });
  assert.equal(env.text(el, 'h1'), 'This week');
  assert.equal(env.text(el, '#free-line'), 'About 62 free hours this week.');
  assert.equal(env.q(el, '#usual-note'), null, 'committed time is set');
  assert.equal(env.q(el, '#chosen-work'), null, 'Work inside the usual hours is not in the budget, so nothing is said');
  assert.equal(env.text(el, '#just-living'), 'Just living: 59 h. That counts too.');
  const row = id => [...env.q(el, `[data-bucket="${id}"]`).children].map(c => c.textContent.trim());
  assert.deepEqual(row('quality'), ['QQuality time', '10 h', '3 h']);
  assert.deepEqual(row('work'), ['WChosen work', '10 h', '0 h']);
  assert.equal(env.text(el, '#last-mood'), 'Last check-in: Good');
  assert.equal(env.text(el, '[data-action="log"]'), 'Log time');
  assert.equal(env.text(el, '[data-action="checkin"]'), 'Weekly check-in');
  assert.ok(env.q(el, '[data-mark="week"] finite-allotment'));
  // estimate beyond the usual hours: chosen work appears
  W.saveWeeks(env.storage, '', [W.makeWeek({ weekId: '2026-W42', tz: TZ, commitments: { workHours: 40, sleepHours: 8, otherHours: 10 }, estimate: { work: 46 } }, NOW)]);
  el.refresh();
  assert.equal(env.text(el, '#chosen-work'), 'Work used 6 of your free hours.');
  // the field of weeks: 53 in 2026, this one current, none closed yet
  const squares = [...el.shadowRoot.querySelectorAll('.squares .sq')];
  assert.equal(squares.length, 53);
  assert.ok(squares[41].classList.contains('current'));
  assert.ok(squares[42].classList.contains('future'));
  assert.equal(env.text(el, '#field-title'), 'Your weeks in 2026');
  env.click(el, '[data-action="log"]');
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'log');
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('without committed time This week uses the usual hours and offers to set them', t2 => {
  const env = browser(t2);
  env.storage.setItem(S.storageKey('') + '.welcome', String(NOW - 8000));
  const el = env.mount('week');
  assert.equal(env.text(el, '#free-line'), 'About 71 free hours this week.');
  assert.match(env.text(el, '#usual-note'), /Using usual hours for now\. Set yours/);
  env.click(el, '[data-action="set-commitments"]');
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'settings');
});

test('the weekly dialogue: last week, roughly how many hours, this week, Keep going — closes last week and creates this one', t2 => {
  const env = browser(t2);
  W.saveCommitments(env.storage, '', W.makeCommitments({ workHours: 40, sleepHours: 8, otherHours: 10 }, NOW - 9e8));
  env.storage.setItem(S.storageKey('') + '.welcome', String(t('2026-09-01T10:00:00-04:00')));
  S.saveLocal(env.storage, '', [
    session('work', '2026-10-06T09:00:00-04:00', '2026-10-06T19:00:00-04:00'),      // 10 h last week
    session('quality', '2026-10-07T18:00:00-04:00', '2026-10-07T21:15:00-04:00')    // 3.25 h → 3.5
  ]);
  const home = env.mount('week');
  assert.deepEqual(env.of('finite-week-navigate').at(-1), { view: 'checkin', auto: true }, 'a new week with last week open opens the dialogue by itself');
  home.remove();
  const again = env.mount('week');
  assert.equal(env.of('finite-week-navigate').length, 1, 'once a week only');
  again.remove();

  const el = env.mount('checkin');
  assert.equal(env.text(el, '.step'), 'Weekly check-in · 1 of 4');
  assert.equal(env.text(el, 'h1'), 'Last week');
  assert.equal(env.text(el, '#last-sentence'), 'Last week leaned into quality time.', 'the 10 h of usual work are not chosen hours');
  assert.ok(env.q(el, '[data-mark="ci-last"] finite-allotment'));
  env.click(el, '[data-action="next"]');
  assert.equal(env.text(el, 'h1'), 'Roughly how many hours went to each?');
  assert.deepEqual(S.CATEGORY_IDS.map(id => env.q(el, '#est-' + id).value), ['10', '0', '3.5', '0', '0', '0'], 'pre-filled from what was timed, to the half hour');
  env.type(el, '#est-work', '45');
  env.click(el, '[data-step="0.5"][data-for="est-spirituality"]');
  env.click(el, '[data-step="0.5"][data-for="est-spirituality"]');
  assert.equal(env.q(el, '#est-spirituality').value, '1');
  const moods = [...el.shadowRoot.querySelectorAll('[aria-label="Mood"] [role="radio"]')].map(b => b.textContent);
  assert.deepEqual(moods, ['Very low', 'Low', 'In between', 'Good', 'Very good']);
  env.click(el, '[data-mood="Good"]');
  assert.equal(env.q(el, '#ci-line').maxLength, 280);
  assert.equal(env.q(el, '#ci-line').placeholder, 'One line, if you like');
  env.type(el, '#ci-line', 'Long dinner on Wednesday.');
  env.click(el, '[data-action="next"]');
  assert.equal(env.text(el, 'h1'), 'This week');
  assert.equal(env.text(el, '.lede'), 'What would you like more of this week?');
  env.click(el, '[data-mode="lean"]');
  env.click(el, '[data-lean="spirituality"]');
  env.click(el, '[data-action="save"]');
  assert.equal(env.text(el, 'h1'), 'Keep going.');

  const weeks = W.loadWeeks(env.storage, '');
  const last = weeks.find(w => w.weekId === '2026-W41'), cur = weeks.find(w => w.weekId === '2026-W42');
  assert.ok(W.isClosedWeek(last), 'last week is closed');
  assert.equal(W.validateWeek(last), '');
  assert.deepEqual(last.estimate, { work: 45, home: 0, quality: 3.5, fitness: 0, meditation: 0, spirituality: 1 });
  assert.equal(cur.closedAt, null);
  assert.deepEqual(cur.intention, { mode: 'lean', lean: 'spirituality', hours: {} });
  const pushed = env.of('finite-week-change').at(-1).weeks.map(w => w.weekId).sort();
  assert.deepEqual(pushed, ['2026-W41', '2026-W42'], 'both go to the host for sync');
  assert.deepEqual(env.of('finite-checkin-reflection'), [{ mood: 'Good', text: 'Long dinner on Wednesday.', weekId: '2026-W41' }], 'mood history continues as a reflection');
  env.click(el, '[data-action="done"]');
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'week');
  el.remove();

  const after = env.mount('week');
  assert.ok([...after.shadowRoot.querySelectorAll('.squares .sq')][40].classList.contains('closed'), "last week's square fills");
  after.remove();
  const next = env.mount('checkin');
  assert.equal(env.text(next, '.step'), 'Weekly check-in · 1 of 2', 'with last week closed, the dialogue only sets this week');
  assert.equal(env.q(next, '[data-mode="lean"]').getAttribute('aria-checked'), 'true', 'and starts from what was chosen');
  assert.doesNotMatch(next.shadowRoot.innerHTML, FORBIDDEN);
});

/* I4 never-again: the check-in's mood and one line survive a reload. The
   draft is kept per week under the identity's finite.focus.* prefix (which
   Delete everything clears) and is cleared on Save. */
test('the check-in mood and line survive a reload, belong to their week, and clear on save', t2 => {
  const env = browser(t2);
  W.saveCommitments(env.storage, '', W.makeCommitments({ workHours: 40, sleepHours: 8, otherHours: 10 }, NOW - 9e8));
  env.storage.setItem(S.storageKey('') + '.welcome', String(t('2026-09-01T10:00:00-04:00')));
  const key = S.storageKey('') + '.checkinDraft';
  assert.match(key, /^finite\.focus\.guest\./, 'inside the prefix Delete everything removes');
  const first = env.mount('checkin');
  env.click(first, '[data-action="next"]');
  env.click(first, '[data-mood="In between"]');
  env.type(first, '#ci-line', 'A slow week, mostly reading.');
  assert.deepEqual(JSON.parse(env.storage.getItem(key)), { weekId: '2026-W41', mood: 'In between', line: 'A slow week, mostly reading.' });
  first.remove();                                   // the tab closes or reloads

  const again = env.mount('checkin');
  assert.equal(env.text(again, 'h1'), 'Last week');
  env.click(again, '[data-action="next"]');
  assert.equal(env.q(again, '[data-mood="In between"]').getAttribute('aria-checked'), 'true', 'the mood is back');
  assert.equal(env.q(again, '#ci-line').value, 'A slow week, mostly reading.', 'the line is back');
  env.click(again, '[data-mood="In between"]');      // unchoosing the mood is kept too
  assert.equal(JSON.parse(env.storage.getItem(key)).mood, '');
  env.click(again, '[data-action="next"]');
  env.click(again, '[data-action="save"]');
  assert.equal(env.storage.getItem(key), null, 'saved: the draft is gone');
  assert.deepEqual(env.of('finite-checkin-reflection'), [{ mood: '', text: 'A slow week, mostly reading.', weekId: '2026-W41' }]);
  again.remove();

  // A draft from another week is not shown against this one.
  env.storage.setItem(key, JSON.stringify({ weekId: '2026-W30', mood: 'Low', line: 'Old words' }));
  W.saveWeeks(env.storage, '', W.loadWeeks(env.storage, '').filter(w => w.weekId !== '2026-W41'));
  const other = env.mount('checkin');
  env.click(other, '[data-action="next"]');
  assert.equal(env.q(other, '#ci-line').value, '');
  assert.equal(other.shadowRoot.querySelector('[data-mood][aria-checked="true"]'), null);
});

test('the auto-open is kept for later when the shell is not listening yet', async t2 => {
  const env = browser(t2);
  env.storage.setItem(S.storageKey('') + '.welcome', String(t('2026-09-01T10:00:00-04:00')));
  S.saveLocal(env.storage, '', [session('fitness', '2026-10-06T09:00:00-04:00', '2026-10-06T10:30:00-04:00')]);
  env.window.__noShell = true;
  const el = env.mount('week');
  assert.equal(env.storage.getItem(S.storageKey('') + '.checkinPrompt'), null, 'not marked as shown while nobody took it');
  env.window.__noShell = false;
  await new Promise(r => setTimeout(r, 400));
  assert.deepEqual(env.of('finite-week-navigate').at(-1), { view: 'checkin', auto: true }, 'asked again once the shell listens');
  assert.ok(env.storage.getItem(S.storageKey('') + '.checkinPrompt'));
  el.remove();
});

test('the dialogue is dismissable and asks nobody who was not here last week', t2 => {
  const env = browser(t2);
  env.storage.setItem(S.storageKey('') + '.welcome', String(NOW - 3600000));
  env.mount('week');
  assert.equal(env.of('finite-week-navigate').length, 0, 'first run this week: no dialogue about a week before Finite');
  const el = env.mount('checkin');
  env.click(el, '[data-action="close"]');
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'week');
  assert.deepEqual(W.loadWeeks(env.storage, ''), [], 'Not now saves nothing');
});

test('Recaps: empty says so plainly; filled shows one fact per card, against weeks lived only with a birth date', t2 => {
  const env = browser(t2);
  const empty = env.mount('recaps');
  assert.equal(env.text(empty, '#recap-empty'), "Nothing logged yet. That's allowed.");
  assert.deepEqual([...empty.shadowRoot.querySelectorAll('[data-kind]')].map(b => b.textContent), ['Quarter', 'Six months', 'Year']);
  empty.remove();

  W.saveCommitments(env.storage, '', W.makeCommitments({ workHours: 40, sleepHours: 8, otherHours: 10 }, NOW - 9e9));
  S.saveLocal(env.storage, '', [
    session('quality', '2026-08-04T18:00:00-04:00', '2026-08-04T22:00:00-04:00'),
    session('fitness', '2026-10-06T07:00:00-04:00', '2026-10-06T08:00:00-04:00')
  ]);
  W.saveWeeks(env.storage, '', [W.makeWeek({ weekId: '2026-W41', tz: TZ, commitments: { workHours: 40, sleepHours: 8, otherHours: 10 }, estimate: { work: 46, quality: 10, fitness: 1 }, closedAt: NOW - 86400000 }, NOW - 86400000)]);
  const el = env.mount('recaps', { dob: '1985-01-01' });
  assert.deepEqual([...el.shadowRoot.querySelectorAll('[data-period]')].map(b => b.textContent), ['2026 · so far']);
  const facts = [...el.shadowRoot.querySelectorAll('.card .fact')].map(p => p.textContent);
  assert.equal(facts[0], 'Of your 682 free hours this year, 14 went to the people you love.', 'counted from the first record (W32): 11 weeks × 62 h; 4 h in August + 10 h estimated');
  assert.ok(facts.includes('Work used 6 of your free hours.'));
  assert.ok(facts.includes('You closed 1 week with a check-in.'));
  assert.match(env.text(el, '#life-week'), /^Week 2,180 of your life\.$/);
  assert.equal(facts.at(-1), 'Keep going.');
  assert.ok(env.q(el, '[data-action="replay"]'));
  env.click(el, '[data-action="replay"]');
  env.click(el, '[data-kind="quarter"]');
  assert.deepEqual([...el.shadowRoot.querySelectorAll('[data-period]')].map(b => b.textContent), ['Oct–Dec 2026 · so far', 'Jul–Sep 2026']);
  env.click(el, '[data-period="1"]');
  assert.match(env.text(el, '.card .fact'), /^Of your [\d,]+ free hours in Jul–Sep 2026, 4 went to the people you love\.$/);
  el.removeAttribute('dob');
  assert.equal(env.q(el, '#life-week'), null, 'no birth date, no life measure');
  env.click(el, '[data-action="add-dob"]');
  assert.equal(env.of('finite-week-navigate').at(-1).view, 'baseline', 'the birth date is asked only here, through the details form');
  assert.doesNotMatch(el.shadowRoot.innerHTML, FORBIDDEN);
});

test('committed time in Settings: edit, save, and this week follows', t2 => {
  const env = browser(t2);
  W.saveWeeks(env.storage, '', [W.makeWeek({ weekId: '2026-W42', tz: TZ, commitments: W.COMMITMENT_DEFAULTS }, NOW - 5000)]);
  const el = env.mount('commitments');
  assert.match(env.text(el, '#not-set'), /Not set yet/);
  env.type(el, '#c-work', '30');
  env.click(el, '[data-action="csave"]');
  assert.equal(env.text(el, '#c-saved'), 'Saved. About 81 free hours a week.');
  assert.equal(W.loadCommitments(env.storage, '').workHours, 30);
  assert.equal(W.loadWeeks(env.storage, '')[0].commitments.workHours, 30, "this open week's snapshot follows");
  assert.equal(env.of('finite-commitments-change').length, 1);
  assert.equal(env.of('finite-week-change').length, 1);
});

test('changing one hours field keeps the next field connected and cloud refresh waits', t2 => {
  const env = browser(t2), el = env.mount('commitments');
  const work = env.q(el, '#c-work'), sleep = env.q(el, '#c-sleep');
  work.focus(); work.value = '45';
  work.dispatchEvent(new env.w.Event('change', { bubbles: true }));
  assert.equal(env.q(el, '#c-sleep'), sleep, 'change must not replace the field being tapped next');
  sleep.focus(); el.applyRemoteSessions([]); el.refresh();
  assert.equal(el.shadowRoot.activeElement, sleep);
  assert.equal(env.q(el, '#c-work'), work);
  assert.equal(work.value, '45');
});
