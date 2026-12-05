/* ══════════════════════════════════════════════════════════════════════
   FINITE — measurement units.

   One canonical measurement, displayed in whichever units the person
   prefers. Centimetres and kilograms are the truth; feet, inches and
   pounds are a rendering of it.

   This file exists because the arithmetic was previously inline in the
   component, in four expressions, and it was wrong in two distinct ways:

     1. `+e.target.value` on an empty field is 0, so clearing the weight
        box stored a bodyweight of zero and rendered it straight back —
        the field appeared to refuse deletion.

     2. Both the display AND the stored value were rounded, so a value
        made a round trip through a rounded intermediate every time the
        units were toggled. 180 lb stored as round(180/2.2046) = 82 kg
        redisplays as round(82 × 2.2046) = 181 lb. A person who switched
        units twice weighed a pound more, and Finite never told them.

   The rules that follow from that:

     • Convert from the canonical value, never from what is on screen.
     • Round for DISPLAY only. Never round the stored measurement.
     • Missing is null. Zero is a measurement — an impossible one — and
       must never be used to mean "not answered".

   Loaded as a plain script for the browser and require()d by the tests.
   ══════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  root.FiniteMeasure = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CM_PER_INCH = 2.54;
  var INCHES_PER_FOOT = 12;
  /* The international avoirdupois pound, exactly. The old code used
     2.2046, which is the reciprocal rounded to five digits and is a
     second, smaller source of drift on top of the rounding. */
  var KG_PER_LB = 0.45359237;

  /* Input-error detection, not medical judgement. These are deliberately
     wide: the job is to catch a typo or a unit muddle, not to tell anyone
     their body is unusual (§22, §48). */
  var LIMITS = {
    heightCm: { min: 50, max: 250 },
    weightKg: { min: 20, max: 500 }
  };

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /* ── the missing/present distinction ───────────────────────────────
     null, undefined, '' and NaN all mean "not answered". Zero does not:
     zero is a value, it is just an impossible one, so it is treated as a
     measurement that fails validation rather than as an absence. The one
     exception is legacy data — see normalizeStored below. */
  function isProvided(v) { return v !== null && v !== undefined && v !== '' && isNum(+v); }

  /* ── conversion. Canonical in, display out. ────────────────────────── */

  function cmToInches(cm) { return cm / CM_PER_INCH; }
  function inchesToCm(inches) { return inches * CM_PER_INCH; }
  function kgToLb(kg) { return kg / KG_PER_LB; }
  function lbToKg(lb) { return lb * KG_PER_LB; }

  /* Feet and inches for display. Inches are rounded to whole numbers and
     the result is re-normalised, because rounding 71.6 inches gives 72,
     which is 6 ft 0 in and not 5 ft 12 in. */
  function cmToImperialHeight(cm) {
    if (!isProvided(cm)) return { feet: null, inches: null };
    var totalInches = Math.round(cmToInches(+cm));
    return {
      feet: Math.floor(totalInches / INCHES_PER_FOOT),
      inches: totalInches % INCHES_PER_FOOT
    };
  }

  /* Twelve inches is a foot. Rather than refusing "5 ft 14 in", carry it
     — the person's meaning is unambiguous and correcting it silently in
     their favour is kinder than an error message (§19, preferred). */
  function imperialHeightToCm(feet, inches) {
    var f = isProvided(feet) ? +feet : 0;
    var i = isProvided(inches) ? +inches : 0;
    if (!isProvided(feet) && !isProvided(inches)) return null;
    return inchesToCm(f * INCHES_PER_FOOT + i);
  }

  function normalizeImperialHeight(feet, inches) {
    var f = isProvided(feet) ? Math.trunc(+feet) : 0;
    var i = isProvided(inches) ? +inches : 0;
    var total = f * INCHES_PER_FOOT + i;
    return {
      feet: Math.floor(total / INCHES_PER_FOOT),
      inches: Math.round(total % INCHES_PER_FOOT)
    };
  }

  /* ── display formatting ─────────────────────────────────────────────
     Rounds for the eye only. Trailing '.0' is dropped so a whole number
     reads as a whole number. */
  function fmt(value, decimals) {
    if (!isProvided(value)) return '';
    var n = +(+value).toFixed(decimals);
    return String(n);
  }

  function heightDisplay(cm, unit) {
    if (!isProvided(cm)) return unit === 'metric' ? { cm: '' } : { feet: '', inches: '' };
    if (unit === 'metric') return { cm: fmt(cm, 1) };
    var im = cmToImperialHeight(cm);
    return { feet: String(im.feet), inches: String(im.inches) };
  }

  function weightDisplay(kg, unit) {
    if (!isProvided(kg)) return '';
    return unit === 'metric' ? fmt(kg, 1) : fmt(kgToLb(+kg), 1);
  }

  /* ── parsing what a person typed ────────────────────────────────────
     Returns one of three outcomes, because there are three states and
     collapsing them is what caused the original bug:

       { state: 'empty' }              the field was cleared
       { state: 'invalid', message }   it cannot be read as a number
       { state: 'ok', value }          a usable canonical value

     Note that a partially typed number — '180.', '.5', '-' — is reported
     as invalid rather than empty, so nothing is committed mid-keystroke
     and nothing already saved is destroyed. */
  function parseWeight(raw, unit) {
    var s = String(raw == null ? '' : raw).trim();
    if (s === '') return { state: 'empty' };
    if (!/^\d*\.?\d+$/.test(s)) return { state: 'invalid', message: 'Enter a valid weight.' };
    var n = parseFloat(s);
    if (!isFinite(n)) return { state: 'invalid', message: 'Enter a valid weight.' };
    var kg = unit === 'metric' ? n : lbToKg(n);
    if (kg < LIMITS.weightKg.min || kg > LIMITS.weightKg.max) {
      return { state: 'invalid', message: 'Please check this weight.' };
    }
    return { state: 'ok', value: kg };
  }

  function parseMetricHeight(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (s === '') return { state: 'empty' };
    if (!/^\d*\.?\d+$/.test(s)) return { state: 'invalid', message: 'Enter a valid height.' };
    var n = parseFloat(s);
    if (!isFinite(n)) return { state: 'invalid', message: 'Enter a valid height.' };
    if (n < LIMITS.heightCm.min || n > LIMITS.heightCm.max) {
      return { state: 'invalid', message: 'Please check this height.' };
    }
    return { state: 'ok', value: n };
  }

  function parseImperialHeight(rawFeet, rawInches) {
    var f = String(rawFeet == null ? '' : rawFeet).trim();
    var i = String(rawInches == null ? '' : rawInches).trim();
    if (f === '' && i === '') return { state: 'empty' };
    /* Inches alone is not a height. Feet alone is — "6 ft" is a complete
       thought and the inches simply default to zero. */
    if (f === '') return { state: 'invalid', message: 'Enter feet as well.' };
    if (!/^\d+$/.test(f) || (i !== '' && !/^\d+$/.test(i))) {
      return { state: 'invalid', message: 'Enter a valid height.' };
    }
    var norm = normalizeImperialHeight(f, i === '' ? 0 : i);
    var cm = imperialHeightToCm(norm.feet, norm.inches);
    if (cm === null || cm < LIMITS.heightCm.min || cm > LIMITS.heightCm.max) {
      return { state: 'invalid', message: 'Please check this height.' };
    }
    return { state: 'ok', value: cm, normalized: norm };
  }

  /* ── legacy data ────────────────────────────────────────────────────
     A stored 0 can only have come from the coercion bug: no adult is 0 cm
     or 0 kg, and the app never offered a way to type it deliberately —
     clearing the field was the only route to it. It is read as "not
     answered" rather than preserved as a measurement (§5, §62).

     Anything else valid is left exactly as it is. This is a read-time
     normalisation, not a destructive rewrite: the stored record is only
     changed when the person next saves. */
  function normalizeStored(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = +value;
    if (!isFinite(n)) return null;
    if (n === 0) return null;
    return n;
  }

  return {
    CM_PER_INCH: CM_PER_INCH,
    KG_PER_LB: KG_PER_LB,
    INCHES_PER_FOOT: INCHES_PER_FOOT,
    LIMITS: LIMITS,
    isProvided: isProvided,
    cmToInches: cmToInches,
    inchesToCm: inchesToCm,
    kgToLb: kgToLb,
    lbToKg: lbToKg,
    cmToImperialHeight: cmToImperialHeight,
    imperialHeightToCm: imperialHeightToCm,
    normalizeImperialHeight: normalizeImperialHeight,
    heightDisplay: heightDisplay,
    weightDisplay: weightDisplay,
    parseWeight: parseWeight,
    parseMetricHeight: parseMetricHeight,
    parseImperialHeight: parseImperialHeight,
    normalizeStored: normalizeStored
  };
});
