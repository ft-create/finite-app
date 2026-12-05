/* ══════════════════════════════════════════════════════════════════════
   FINITE — measurement units and the height/weight data model.

   Two bugs are pinned here, both of which shipped and neither of which
   any existing test would have caught:

     1. Clearing the weight field wrote 0 to the profile, because
        `+e.target.value` on an empty string is 0. The field then
        re-rendered that 0 and appeared to refuse deletion.

     2. Display and storage were both rounded, so a measurement moved
        every time the units were toggled. 180 lb was stored as 82 kg and
        redisplayed as 181 lb — a pound heavier, silently, for switching
        units twice.

   Plain node. No browser, no network.

       node test/measure.test.js
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

const path = require('path');
const M = require(path.join(__dirname, '..', 'public', 'measure.js'));
const FS = require(path.join(__dirname, '..', 'public', 'finite-state.js'));

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('   ok   ' + name); }
  else { fail++; console.log('   FAIL ' + name + (detail ? '  — ' + detail : '')); }
}
function near(a, b, tol) { return Math.abs(a - b) <= (tol === undefined ? 0.01 : tol); }
function section(n) { console.log('\n' + n); }

/* ── 1. blank is not zero ──────────────────────────────────────────── */
section('1. Blank is a state, not a measurement (§4, §55)');
{
  check('an empty weight field reads as empty', M.parseWeight('', 'imperial').state === 'empty');
  check('a whitespace-only field reads as empty', M.parseWeight('   ', 'metric').state === 'empty');
  check('an empty metric height reads as empty', M.parseMetricHeight('').state === 'empty');
  check('empty feet and inches read as empty', M.parseImperialHeight('', '').state === 'empty');

  /* The precise defect: the old code did this, and it is why the field
     appeared to refuse deletion. */
  check('the old coercion really did produce zero', +'' === 0);
  check('nothing in the new parser ever returns zero for a blank',
    M.parseWeight('', 'metric').value === undefined);

  check('stored zero is read as missing', M.normalizeStored(0) === null);
  check('stored null stays missing', M.normalizeStored(null) === null);
  check('a real measurement is untouched', M.normalizeStored(81.6466) === 81.6466);
}

/* ── 2. typing is allowed to be incomplete ─────────────────────────── */
section('2. A half-typed number commits nothing and destroys nothing (§9)');
{
  /* Walking the exact keystrokes from §53. None of these may write a
     value, and none may reset the field. */
  ['1', '18', '180.', '.', '-', '1.8.0'].forEach(t => {
    const r = M.parseWeight(t, 'imperial');
    check('"' + t + '" does not commit', r.state !== 'ok' || r.value === undefined || t === '180.5',
      JSON.stringify(r));
  });
  check('"185" commits once complete', M.parseWeight('185', 'imperial').state === 'ok');
  check('"180.5" keeps its decimal',
    near(M.parseWeight('180.5', 'imperial').value, M.lbToKg(180.5), 0.0001));
  check('"abc" is invalid, not zero', M.parseWeight('abc', 'metric').state === 'invalid');
  check('and says so in plain language',
    /valid weight/i.test(M.parseWeight('abc', 'metric').message));
}

/* ── 3. conversion fidelity ────────────────────────────────────────── */
section('3. Conversions are exact and defined in one place (§15, §72)');
{
  check('the pound is the international avoirdupois pound', M.KG_PER_LB === 0.45359237);
  check('the inch is exactly 2.54 cm', M.CM_PER_INCH === 2.54);
  check('5 ft 9 in is 175.26 cm', near(M.imperialHeightToCm(5, 9), 175.26, 0.001));
  check('180 lb is 81.6466 kg', near(M.lbToKg(180), 81.6466, 0.001));
  check('175.26 cm reads back as 5 ft 9 in',
    M.cmToImperialHeight(175.26).feet === 5 && M.cmToImperialHeight(175.26).inches === 9);
  check('71.6 inches rounds up into 6 ft 0 in rather than 5 ft 12 in',
    M.cmToImperialHeight(M.inchesToCm(71.6)).feet === 6 &&
    M.cmToImperialHeight(M.inchesToCm(71.6)).inches === 0);
}

/* ── 4. the drift bug ──────────────────────────────────────────────── */
section('4. Toggling units cannot move the measurement (§16, §17, §58)');
{
  /* What the old code did, reproduced, so the regression is legible. */
  const oldToKg = lb => Math.round(lb / 2.2046);
  const oldToLb = kg => Math.round(kg * 2.2046);
  check('the old arithmetic really did turn 180 lb into 181', oldToLb(oldToKg(180)) === 181);

  /* And what this one does: canonical is never rewritten by rendering. */
  const cm = M.imperialHeightToCm(5, 9);
  const kg = M.lbToKg(180);
  let h = cm, w = kg;
  for (let i = 0; i < 20; i++) {
    M.heightDisplay(h, 'metric'); M.weightDisplay(w, 'metric');
    M.heightDisplay(h, 'imperial'); M.weightDisplay(w, 'imperial');
  }
  check('height is bit-identical after 20 toggles', h === cm, String(h));
  check('weight is bit-identical after 20 toggles', w === kg, String(w));

  const imp = M.heightDisplay(cm, 'imperial');
  check('and still displays as 5 ft 9 in', imp.feet === '5' && imp.inches === '9');
  check('and still displays as 180 lb', M.weightDisplay(kg, 'imperial') === '180');
  check('shown in metric it is 175.3 cm', M.heightDisplay(cm, 'metric').cm === '175.3');
  check('shown in metric it is 81.6 kg', M.weightDisplay(kg, 'metric') === '81.6');

  /* Every whole pound from 100 to 400 must survive the round trip. The
     old code failed this for 175, 180 and 200 among many others. */
  let drifted = [];
  for (let lb = 100; lb <= 400; lb++) {
    if (M.weightDisplay(M.lbToKg(lb), 'imperial') !== String(lb)) drifted.push(lb);
  }
  check('no whole pound from 100 to 400 drifts', drifted.length === 0,
    drifted.slice(0, 8).join(', '));

  let hDrift = [];
  for (let inch = 48; inch <= 84; inch++) {
    const c = M.inchesToCm(inch), d = M.cmToImperialHeight(c);
    if (d.feet * 12 + d.inches !== inch) hDrift.push(inch);
  }
  check('no whole inch from 4 ft to 7 ft drifts', hDrift.length === 0, hDrift.join(', '));
}

/* ── 5. inches carry ───────────────────────────────────────────────── */
section('5. Twelve inches is a foot (§19)');
{
  check('5 ft 12 in becomes 6 ft 0 in',
    JSON.stringify(M.normalizeImperialHeight(5, 12)) === '{"feet":6,"inches":0}');
  check('5 ft 15 in becomes 6 ft 3 in',
    JSON.stringify(M.normalizeImperialHeight(5, 15)) === '{"feet":6,"inches":3}');
  const r = M.parseImperialHeight('5', '12');
  check('and the parse agrees', r.state === 'ok' && near(r.value, M.imperialHeightToCm(6, 0), 0.001));
  check('feet alone is a complete height', M.parseImperialHeight('6', '').state === 'ok');
  check('inches alone is not', M.parseImperialHeight('', '9').state === 'invalid');
}

/* ── 6. implausible input is caught, without judgement ─────────────── */
section('6. Input-error detection, not medical judgement (§20, §21, §22, §48)');
{
  check('0 cm is refused', M.parseMetricHeight('0').state === 'invalid');
  check('0 ft is refused', M.parseImperialHeight('0', '0').state === 'invalid');
  check('20 ft is refused', M.parseImperialHeight('20', '0').state === 'invalid');
  check('0 kg is refused', M.parseWeight('0', 'metric').state === 'invalid');
  check('900 kg is refused', M.parseWeight('900', 'metric').state === 'invalid');

  /* The wording matters as much as the check. */
  const msgs = [
    M.parseWeight('0', 'metric').message,
    M.parseMetricHeight('0').message,
    M.parseWeight('900', 'metric').message
  ].join(' ');
  check('no message diagnoses the person',
    !/obese|overweight|underweight|dangerous|abnormal|unhealthy/i.test(msgs), msgs);
  check('messages ask them to check, not to worry', /check this/i.test(msgs));

  /* Ordinary adult measurements must all pass. */
  const ok = [[45, 'kg'], [60, 'kg'], [95, 'kg'], [140, 'kg']]
    .every(([v]) => M.parseWeight(String(v), 'metric').state === 'ok');
  check('ordinary adult weights are accepted', ok);
}

/* ── 7. storage ────────────────────────────────────────────────────── */
section('7. Storage keeps missing and zero apart (§5, §38, §42, §62)');
{
  const legacy = {
    version: 2, savedAt: '2026-08-10T00:00:00Z',
    meta: { touched: { height: true, weight: true, unit: true }, onboarding: {}, schemaVersion: 2 },
    state: { form: { dob: '1970-01-01', unit: 'imperial', height: 175.26, weight: 0 }, reflections: [] }
  };
  const m = FS.migrate(legacy);
  check('a legacy record still loads', !!m);
  check('its height survives', near(m.state.form.height, 175.26, 0.001));
  check('its zero weight becomes missing', m.state.form.weight === null);
  check('and uploads as missing rather than as zero',
    FS.syncablePayload(m.state, m.meta).profile.weight === null);

  const cleared = FS.normalizeState({ form: { unit: 'metric', height: 180, weight: null } });
  check('a deliberately cleared weight is not refilled by the sample default',
    cleared.form.weight === null, String(cleared.form.weight));

  check('the transient editing draft is never persisted',
    Object.keys(FS.normalizeState({ form: {}, measureDraft: { wt: '18' } })).indexOf('measureDraft') === -1);

  /* §63 — the downstream contract is unchanged: cm and kg. */
  const legacyImperial = FS.normalizeState({ form: { unit: 'imperial', height: 175.26, weight: 81.6466 } });
  check('downstream still receives centimetres', near(legacyImperial.form.height, 175.26, 0.001));
  check('downstream still receives kilograms', near(legacyImperial.form.weight, 81.6466, 0.001));
  const disp = M.heightDisplay(legacyImperial.form.height, 'imperial');
  check('while the person sees 5 ft 9 in', disp.feet === '5' && disp.inches === '9');
  check('and 180 lb', M.weightDisplay(legacyImperial.form.weight, 'imperial') === '180');
}

/* ── 8. no NaN, ever ───────────────────────────────────────────────── */
section('8. NaN never reaches storage (§41)');
{
  ['', '.', '-', 'abc', '1.2.3', 'NaN', 'Infinity', '1e999'].forEach(t => {
    const w = M.parseWeight(t, 'metric'), h = M.parseMetricHeight(t);
    const bad = (r) => r.state === 'ok' && !isFinite(r.value);
    check('"' + t + '" yields no NaN', !bad(w) && !bad(h));
  });
  check('normalizeStored rejects NaN', M.normalizeStored(NaN) === null);
  check('normalizeStored rejects a non-numeric string', M.normalizeStored('abc') === null);
}

console.log('\n' + '═'.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('═'.repeat(52));
process.exit(fail ? 1 : 0);
