/* FINITE — numeric formatting engine (§115, §133).
 *
 * One place where numbers become words. SCALE and MONEY both need to say
 * "1.24 billion" and "1.24 × 10⁹" about the same value, and the moment two
 * modules format independently they drift — one rounds, one truncates, one
 * shows fourteen digits of an estimate. Centralizing this is also what
 * enforces the significant-digits rule: no display may carry more
 * precision than its source supports, so the formatter takes a sig-figs
 * argument and the callers cannot exceed it by accident.
 *
 * No Date.now, no locale surprises: grouping is explicit so the strings
 * that tests assert are the strings people see.
 *
 * It is also the one place a locale is named (startup audit I9):
 *  - Dates and times follow the reader. Finite's words are English, so the
 *    locale is English in the browser's region: en-GB in Britain, en-CA in
 *    Canada, en-DE in Germany. Each person gets their own date order and
 *    their own 12- or 24-hour clock, the same on every screen, without a
 *    French month inside an English sentence. With no usable browser
 *    language it is en-US.
 *  - Numbers keep one grouping, "1,234.5", everywhere, so Intl-grouped
 *    figures agree with human() and scientific() above on the same screen.
 * No other file names a locale; test/format-locale.test.cjs holds that.
 * ES modules import this file for its side effect and read
 * globalThis.FiniteFormat.
 */
(function (global) {
  'use strict';

  var SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function sup(n) {
    return String(n).split('').map(function (c) { return SUP[c] || c; }).join('');
  }

  /* Round to n significant digits. Returns a Number, so callers can keep
     calculating; display formatting happens after. */
  function sig(value, digits) {
    if (!isFinite(value) || value === 0) return 0;
    var d = Math.max(1, Math.floor(digits || 3));
    var mag = Math.floor(Math.log10(Math.abs(value)));
    var factor = Math.pow(10, d - 1 - mag);
    return Math.round(value * factor) / factor;
  }

  function group(intString) {
    return intString.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* "1,240" below a million; "1.24 million / billion / trillion" above.
     Beyond 10^15 the names stop helping, so scientific notation takes
     over rather than inventing "quadrillion" copy nobody can feel. */
  var NAMES = [
    { floor: 1e12, div: 1e12, name: 'trillion' },
    { floor: 1e9, div: 1e9, name: 'billion' },
    { floor: 1e6, div: 1e6, name: 'million' }
  ];
  function human(value, opts) {
    opts = opts || {};
    var digits = opts.sig || 3;
    if (!isFinite(value)) return '—';
    var neg = value < 0;
    var v = Math.abs(value);
    if (v >= 1e15) return scientific(value, { sig: digits });
    for (var i = 0; i < NAMES.length; i++) {
      if (v >= NAMES[i].floor) {
        var scaled = sig(v / NAMES[i].div, digits);
        return (neg ? '−' : '') + trim(scaled) + ' ' + NAMES[i].name;
      }
    }
    if (v >= 1000) return (neg ? '−' : '') + group(String(Math.round(v)));
    return (neg ? '−' : '') + trim(sig(v, digits));
  }

  /* "1.24 × 10¹²". */
  function scientific(value, opts) {
    opts = opts || {};
    var digits = opts.sig || 3;
    if (!isFinite(value)) return '—';
    if (value === 0) return '0';
    var neg = value < 0;
    var v = Math.abs(value);
    var exp = Math.floor(Math.log10(v));
    var mant = sig(v / Math.pow(10, exp), digits);
    if (mant >= 10) { mant = sig(mant / 10, digits); exp += 1; }
    return (neg ? '−' : '') + trim(mant) + ' × 10' + sup(exp);
  }

  function trim(n) {
    var s = String(n);
    return s.indexOf('e') === -1 ? s : n.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
  }

  /* Length in metres → a unit a person actually uses at that magnitude.
     Conversion constants are exact SI prefixes; the light-year is the IAU
     definition (9.4607 × 10¹⁵ m). */
  var LY = 9.4607e15;
  function length(metres, opts) {
    opts = opts || {};
    var digits = opts.sig || 3;
    if (!isFinite(metres) || metres <= 0) return { human: '—', scientific: '—' };
    var h;
    /* "2.51 million light-years", not "2510000 light-years"; one is singular. */
    if (metres >= LY) { var ly = metres / LY; h = human(ly, { sig: digits }) + (Math.abs(sig(ly, digits) - 1) < 1e-9 ? ' light-year' : ' light-years'); }
    else if (metres >= 1e9) h = human(metres / 1000, { sig: digits }) + ' km';
    /* 100 km – 1M km: whole kilometres, grouped, at source precision —
       "12,742 km", not a rounded 12,700 that the source never printed. */
    else if (metres >= 1e5) h = group(String(Math.round(metres / 1000))) + ' km';
    else if (metres >= 1e3) h = group(String(Math.round(metres))) + ' m';
    else if (metres >= 1) h = trim(sig(metres, digits)) + ' m';
    else if (metres >= 1e-2) h = trim(sig(metres * 100, digits)) + ' cm';
    else if (metres >= 1e-3) h = trim(sig(metres * 1000, digits)) + ' mm';
    else if (metres >= 1e-6) h = trim(sig(metres * 1e6, digits)) + ' µm';
    else if (metres >= 1e-9) h = trim(sig(metres * 1e9, digits)) + ' nm';
    else if (metres >= 1e-12) h = trim(sig(metres * 1e12, digits)) + ' pm';
    else h = trim(sig(metres * 1e15, digits)) + ' fm';
    return { human: h, scientific: scientific(metres, { sig: digits }) + ' m' };
  }

  /* "≈ 7.3 million ×" — the ratio between two magnitudes, said humanly.
     Below 10 the decimal matters; above it, it does not. */
  function ratio(a, b, opts) {
    if (!isFinite(a) || !isFinite(b) || a <= 0 || b <= 0) return null;
    var r = a / b;
    var invert = r < 1;
    if (invert) r = 1 / r;
    var digits = (opts && opts.sig) || (r < 10 ? 2 : 3);
    return { times: r, text: '≈ ' + human(sig(r, digits), { sig: digits }) + ' ×', inverted: invert };
  }

  /* Money. Whole dollars below $1M; named magnitudes above. */
  function money(value, opts) {
    opts = opts || {};
    if (!isFinite(value)) return '—';
    var v = Math.abs(value);
    if (v >= 1e6) return '$' + human(value, opts);
    return '$' + group(String(Math.round(v)));
  }

  /* ── locale ─────────────────────────────────────────────────────────── */
  /* FIXED_LOCALE: numbers, the date fallback, and reading a date's parts
     back as numbers (formatToParts), where digits and field order must
     not depend on the reader. */
  var FIXED_LOCALE = 'en-US';
  var FALLBACK_LOCALE = FIXED_LOCALE;

  function englishFor(tag) {
    try {
      var canon = Intl.getCanonicalLocales(tag)[0];
      var parts = canon.split('-');
      var region = null;
      for (var i = 1; i < parts.length; i++) if (/^([A-Z]{2}|\d{3})$/.test(parts[i])) { region = parts[i]; break; }
      var en = region ? 'en-' + region : (parts[0] === 'en' ? 'en' : null);
      if (!en) return null;
      return Intl.DateTimeFormat.supportedLocalesOf([en]).length ? Intl.getCanonicalLocales(en)[0] : null;
    } catch (e) { return null; }
  }
  function pickLocale(nav) {
    var list = [];
    try { if (nav) list = [].concat(nav.languages || [], nav.language ? [nav.language] : []); } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) { var en = englishFor(list[i]); if (en) return en; }
    return FALLBACK_LOCALE;
  }
  var LOCALE = pickLocale(typeof navigator !== 'undefined' ? navigator : null);

  var numberCache = new Map(), dateCache = new Map();
  function cached(cache, Ctor, locale, opts) {
    var key = JSON.stringify(opts || {});
    var f = cache.get(key);
    if (!f) { f = new Ctor(locale, opts || {}); cache.set(key, f); }
    return f;
  }
  /* Intl-grouped number, one grouping everywhere: "1,234.5". */
  function number(value, opts) { return cached(numberCache, Intl.NumberFormat, FIXED_LOCALE, opts).format(value); }
  /* Whole number: "1,234". */
  function integer(value) { return number(value, { maximumFractionDigits: 0 }); }
  /* A date (Date or ms) with Intl options: date(d, { month: 'short', day: 'numeric' }). */
  function date(value, opts) { return cached(dateCache, Intl.DateTimeFormat, LOCALE, opts).format(value instanceof Date ? value : new Date(value)); }
  /* A clock time, "2:05 PM" or "14:05" by the reader's locale; one choice
     for every time Finite shows. opts may add timeZone. */
  function time(value, opts) {
    var o = { hour: 'numeric', minute: '2-digit' };
    if (opts && opts.timeZone) o.timeZone = opts.timeZone;
    return date(value, o);
  }

  global.FiniteFormat = {
    version: '1.1',
    LOCALE: LOCALE,
    FIXED_LOCALE: FIXED_LOCALE,
    FALLBACK_LOCALE: FALLBACK_LOCALE,
    pickLocale: pickLocale,
    number: number,
    integer: integer,
    date: date,
    time: time,
    sig: sig,
    sup: sup,
    human: human,
    scientific: scientific,
    length: length,
    ratio: ratio,
    money: money,
    LIGHT_YEAR_M: LY
  };
  /* A test realm can have a window that is not globalThis; ES modules read
     globalThis.FiniteFormat. */
  if (typeof globalThis !== 'undefined' && globalThis !== global) globalThis.FiniteFormat = global.FiniteFormat;
})(typeof window !== 'undefined' ? window : globalThis);

/* CommonJS bridge so the node test suites exercise the same object the page loads. */
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).FiniteFormat;
