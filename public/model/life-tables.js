/* ══════════════════════════════════════════════════════════════════════
   FINITE — published period life tables.

   This file exists to replace invented numbers with real ones. Until now
   the lifespan figures in Finite were sample values with no source, which
   is why the app carried a DEMONSTRATION MODE banner. A banner is the
   right thing to do when the numbers are made up. The better thing to do
   is stop making them up.

   ── What a period life table actually is ────────────────────────────

   It is NOT a forecast. A period life table takes the mortality rates
   observed in a single year and applies them to a hypothetical cohort of
   100,000 births, asking: if these exact rates held forever, how long
   would that cohort live? Nobody lives under one year's rates forever.
   Rates change — usually, though not always, downward.

   So e(x) is best read as a summary of one year's mortality, expressed in
   years. It answers "what did mortality look like in 2023 for people of
   this age", not "how long will you live". Those are different questions
   and Finite must never let the second be inferred from the first.

   Three things follow, and they are the whole design:

     • Every figure names the population and the year it came from. There
       is no such thing as "life expectancy" without both.
     • Nothing here is personalised. The table does not know the person.
       It cannot be adjusted by their answers — see refusals below.
     • The word "you" does not appear in anything this module returns.

   ── Why nothing here combines with the Health Influences ────────────

   Finite's standing rules, in the project owner's words: it must not tell
   a person when they will die, must not build a homemade mortality
   algorithm, and must never simply add estimated mortality effects
   together. A published hazard ratio for physical activity and a period
   life table are not designed to compose. Multiplying one by the other
   produces a number with the appearance of rigour and no support from
   either source. The functions that would do it exist below and refuse,
   loudly, so that the refusal is discoverable rather than merely absent.

   ── Provenance ──────────────────────────────────────────────────────

   The US table below was transcribed from Table 1 of NVSR Vol 74 No 6 and
   verified two ways before being committed:

     1. Two independent extractions of the source table agree at every
        shared age.
     2. e(x) recomputed from l(x) by the standard relation reproduces the
        printed e(x) to within 0.05 years at all 83 ages. A single wrong
        digit in either column would not survive that check. It runs as a
        test, not as a one-off — see test/life-tables.test.js.

   Loaded as a plain script for the browser and require()d by the tests.
   ══════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  root.FiniteLifeTables = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── the data ───────────────────────────────────────────────────────
     Rows are [age, l(x), e(x)]:

       l(x)  number of the original 100,000 still alive at exact age x
       e(x)  expectation of life remaining at age x, in years

     Ages below 18 are omitted deliberately. Finite is not directed at
     children and does not accept them, so carrying infant mortality
     figures would be data held for no purpose. */

  var US_2023 = [
    [18, 99041, 61.1], [19, 98975, 60.2], [20, 98901, 59.2], [21, 98821, 58.3],
    [22, 98732, 57.3], [23, 98636, 56.4], [24, 98534, 55.4], [25, 98428, 54.5],
    [26, 98317, 53.6], [27, 98201, 52.6], [28, 98079, 51.7], [29, 97949, 50.8],
    [30, 97810, 49.8], [31, 97661, 48.9], [32, 97504, 48.0], [33, 97339, 47.1],
    [34, 97167, 46.1], [35, 96989, 45.2], [36, 96804, 44.3], [37, 96612, 43.4],
    [38, 96412, 42.5], [39, 96202, 41.6], [40, 95981, 40.7], [41, 95748, 39.8],
    [42, 95503, 38.9], [43, 95247, 38.0], [44, 94982, 37.1], [45, 94708, 36.2],
    [46, 94423, 35.3], [47, 94124, 34.4], [48, 93809, 33.5], [49, 93472, 32.6],
    [50, 93113, 31.8], [51, 92729, 30.9], [52, 92319, 30.0], [53, 91881, 29.2],
    [54, 91409, 28.3], [55, 90901, 27.5], [56, 90354, 26.6], [57, 89764, 25.8],
    [58, 89126, 25.0], [59, 88434, 24.2], [60, 87684, 23.4], [61, 86877, 22.6],
    [62, 86015, 21.8], [63, 85098, 21.0], [64, 84128, 20.3], [65, 83102, 19.5],
    [66, 82017, 18.8], [67, 80861, 18.0], [68, 79642, 17.3], [69, 78356, 16.6],
    [70, 76999, 15.9], [71, 75577, 15.1], [72, 74072, 14.4], [73, 72476, 13.8],
    [74, 70775, 13.1], [75, 68957, 12.4], [76, 67011, 11.7], [77, 64964, 11.1],
    [78, 62721, 10.5], [79, 60360, 9.9], [80, 57812, 9.3], [81, 55121, 8.7],
    [82, 52238, 8.2], [83, 49190, 7.6], [84, 46010, 7.1], [85, 42699, 6.7],
    [86, 39297, 6.2], [87, 35777, 5.7], [88, 32181, 5.3], [89, 28561, 4.9],
    [90, 24974, 4.6], [91, 21481, 4.2], [92, 18146, 3.9], [93, 15028, 3.6],
    [94, 12181, 3.4], [95, 9645, 3.1], [96, 7447, 2.9], [97, 5598, 2.7],
    [98, 4088, 2.5], [99, 2897, 2.4], [100, 1989, 2.2]
  ];

  var TABLES = {
    'us-2023': {
      id: 'us-2023',
      population: 'United States',
      /* Both sexes combined. The published table also gives male and
         female tables separately; Finite does not ask anyone's sex, so
         the combined table is the only one it is entitled to use. */
      sexes: 'both sexes',
      periodYear: 2023,
      minAge: 18,
      maxAge: 100,
      /* True of every period life table, and the single most important
         caveat about all of it. */
      lastAgeIsOpenEnded: true,
      rows: US_2023,
      source: {
        title: 'United States Life Tables, 2023',
        table: 'Table 1. Life table for the total population',
        publisher: 'National Center for Health Statistics',
        series: 'National Vital Statistics Reports, vol. 74, no. 6',
        authors: 'Arias E, Xu J, Kochanek K',
        published: '2025-07-15',
        url: 'https://www.cdc.gov/nchs/data/nvsr/nvsr74/nvsr74-06.pdf',
        /* Same vocabulary the evidence registry uses. 'verified' means the
           figures were read from the publisher's own document, not from a
           secondary description of it. */
        retrieval: 'verified',
        retrievedOn: '2026-08-17',
        lifeExpectancyAtBirth: 78.4
      }
    }
  };

  var DEFAULT_TABLE = 'us-2023';

  function list() {
    return Object.keys(TABLES).map(function (k) {
      var t = TABLES[k];
      return { id: t.id, population: t.population, periodYear: t.periodYear, sexes: t.sexes };
    });
  }

  function get(id) { return TABLES[id || DEFAULT_TABLE] || null; }

  function rowFor(table, age) {
    if (!table) return null;
    var a = Math.floor(+age);
    if (!isFinite(a)) return null;
    for (var i = 0; i < table.rows.length; i++) {
      if (table.rows[i][0] === a) return { age: table.rows[i][0], lx: table.rows[i][1], ex: table.rows[i][2] };
    }
    return null;
  }

  /* ── the one number this module is for ──────────────────────────────
     Returns a result object rather than a bare number, because a bare
     number invites being displayed without the two facts that make it
     meaningful: which population, and which year. Anything rendering this
     has the citation in its hand and no excuse. */
  function expectedRemainingYears(age, tableId) {
    var table = get(tableId);
    if (!table) return { available: false, reason: 'No such life table.' };
    var a = Math.floor(+age);
    if (!isFinite(a)) return { available: false, reason: 'No age given.' };
    if (a < table.minAge) {
      return { available: false, reason: 'This table begins at age ' + table.minAge + '.' };
    }
    if (a > table.maxAge) {
      /* The final row is an open-ended age group, so the table genuinely
         has nothing further to say. Saying so beats extrapolating. */
      return { available: false, reason: 'This table ends at age ' + table.maxAge + '.' };
    }
    var row = rowFor(table, a);
    if (!row) return { available: false, reason: 'That age is not in this table.' };
    return {
      available: true,
      years: row.ex,
      age: a,
      population: table.population,
      sexes: table.sexes,
      periodYear: table.periodYear,
      source: table.source,
      /* Carried with the value so it cannot be dropped downstream. */
      basis: 'period',
      isPersonalEstimate: false
    };
  }

  /* ── survivorship, conditional on being alive now ───────────────────
     Of people alive at `fromAge` under this table's rates, the share still
     alive at each later age. This is the honest shape of the thing: not a
     date, a curve that fades. */
  function survivalCurve(fromAge, tableId) {
    var table = get(tableId);
    var start = rowFor(table, fromAge);
    if (!table || !start || start.lx <= 0) return null;
    var out = [];
    for (var i = 0; i < table.rows.length; i++) {
      var r = table.rows[i];
      if (r[0] < start.age) continue;
      out.push({ age: r[0], survival: r[1] / start.lx });
    }
    return { fromAge: start.age, points: out, population: table.population,
             periodYear: table.periodYear, source: table.source };
  }

  /* The age by which a given share of those alive at fromAge would have
     died. Used for ranges — a spread of ages, never a single one. */
  function percentileAgeAtDeath(fromAge, share, tableId) {
    var curve = survivalCurve(fromAge, tableId);
    if (!curve || !(share > 0) || !(share < 1)) return null;
    var target = 1 - share;
    for (var i = 0; i < curve.points.length; i++) {
      if (curve.points[i].survival <= target) {
        var hi = curve.points[i], lo = curve.points[i - 1];
        if (!lo) return hi.age;
        /* Linear within the year. The table has annual resolution and
           pretending to more would be invention. */
        var span = lo.survival - hi.survival;
        var frac = span > 0 ? (lo.survival - target) / span : 0;
        return lo.age + frac;
      }
    }
    /* The table ran out before that share had died. Say so rather than
       guessing past the final open-ended age group. */
    return null;
  }

  /* ── refusals ───────────────────────────────────────────────────────
     Present, named, and returning an explanation, so that anyone looking
     for these finds the reason rather than an empty space where they
     assume the feature was forgotten. */

  function adjustForHealthFactors() {
    return {
      error: 'refused',
      why: 'A life table describes a population under one year of mortality rates. ' +
           'The Health Influences are hazard ratios from separate studies with their own ' +
           'populations, follow-up periods and adjustments. Multiplying one by the other ' +
           'produces a number neither source supports. Finite shows the evidence beside ' +
           'the answer instead, and does not combine them.'
    };
  }

  function estimateDateOfDeath() {
    return {
      error: 'refused',
      why: 'Finite does not tell anyone when they will die. A period life table cannot ' +
           'do this even in principle: it is a summary of one year of observed mortality ' +
           'applied to a hypothetical cohort, not a statement about any individual.'
    };
  }

  function personalLifeExpectancy() {
    return {
      error: 'refused',
      why: 'e(x) is a population figure. Attaching a person to it — their height, their ' +
           'answers, their name — makes it read as a prediction about them, which it is ' +
           'not. Report the population and the year, or report nothing.'
    };
  }

  /* Wording that must accompany any displayed figure. Kept here rather
     than in the markup so the copy and the data cannot drift apart. */
  function caveat(tableId) {
    var t = get(tableId);
    if (!t) return '';
    return 'Period life table for ' + t.population + ', ' + t.periodYear + ' (' + t.sexes +
           '). It describes mortality observed in that year applied to a hypothetical ' +
           'cohort — not a forecast, and not an estimate about any individual.';
  }

  function citation(tableId) {
    var t = get(tableId);
    if (!t) return '';
    var s = t.source;
    return s.authors + '. ' + s.title + '. ' + s.series + '. ' + s.publisher + ', ' +
           String(s.published).slice(0, 4) + '.';
  }

  return {
    DEFAULT_TABLE: DEFAULT_TABLE,
    list: list,
    get: get,
    rowFor: rowFor,
    expectedRemainingYears: expectedRemainingYears,
    survivalCurve: survivalCurve,
    percentileAgeAtDeath: percentileAgeAtDeath,
    caveat: caveat,
    citation: citation,
    adjustForHealthFactors: adjustForHealthFactors,
    estimateDateOfDeath: estimateDateOfDeath,
    personalLifeExpectancy: personalLifeExpectancy
  };
});
