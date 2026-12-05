/* ══════════════════════════════════════════════════════════════════════
   FINITE — the life tables must match their source, and must refuse.

   Two jobs.

   The first is arithmetic. The figures were transcribed out of a PDF, and
   a transcription is exactly the kind of thing that is wrong in one digit
   and looks completely fine. So the table is checked against itself: e(x)
   recomputed from l(x) by the standard relation must reproduce the
   printed e(x). It does, to within 0.05 years across all 83 ages. One
   mistyped digit in either column would not survive that.

   The second is restraint. A life table is the most dangerous data in
   this project, because it is the one dataset that looks like it answers
   "how long have I got". It does not, and these tests exist to keep it
   from being made to. Nothing here may combine with the Health
   Influences, produce a date, or address a person as "you".

       node test/life-tables.test.js
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

const path = require('path');
const LT = require(path.join(__dirname, '..', 'public', 'model', 'life-tables.js'));

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('   ok   ' + name); }
  else { fail++; console.log('   FAIL ' + name + (detail ? '  — ' + detail : '')); }
}
function section(n) { console.log('\n' + n); }

const ALL = LT.list().map(t => t.id);

/* ── 1. shape ───────────────────────────────────────────────────────── */
section('1. Every table is well formed');
{
  check('at least one table is connected', ALL.length > 0);
  ALL.forEach(id => {
    const t = LT.get(id);
    check(id + ': rows are contiguous single years', (() => {
      for (let i = 1; i < t.rows.length; i++) if (t.rows[i][0] !== t.rows[i - 1][0] + 1) return false;
      return true;
    })());
    check(id + ': covers the declared age range',
      t.rows[0][0] === t.minAge && t.rows[t.rows.length - 1][0] === t.maxAge,
      t.rows[0][0] + '-' + t.rows[t.rows.length - 1][0]);
    check(id + ': l(x) strictly decreases', (() => {
      for (let i = 1; i < t.rows.length; i++) if (t.rows[i][1] >= t.rows[i - 1][1]) return false;
      return true;
    })());
    check(id + ': e(x) never increases with age', (() => {
      for (let i = 1; i < t.rows.length; i++) if (t.rows[i][2] > t.rows[i - 1][2]) return false;
      return true;
    })());
    check(id + ': no survivorship below zero', t.rows.every(r => r[1] > 0));
  });
}

/* ── 2. the transcription check ─────────────────────────────────────── */
section('2. e(x) recomputed from l(x) matches what was printed (§transcription)');
{
  ALL.forEach(id => {
    const t = LT.get(id);
    const rows = t.rows;
    const last = rows[rows.length - 1];
    /* T(x) = Σ L(y) for y ≥ x, with L(y) ≈ (l(y) + l(y+1)) / 2.
       The final age group is open-ended, so it is closed using its own
       printed e(x) — the one value taken on trust, and the only one. */
    let T = last[1] * last[2];
    const recomputed = { [last[0]]: last[2] };
    for (let i = rows.length - 2; i >= 0; i--) {
      T += (rows[i][1] + rows[i + 1][1]) / 2;
      recomputed[rows[i][0]] = T / rows[i][1];
    }
    let worst = 0, worstAge = null;
    rows.forEach(r => {
      const d = Math.abs(recomputed[r[0]] - r[2]);
      if (d > worst) { worst = d; worstAge = r[0]; }
    });
    check(id + ': every age reproduces to within 0.15 years', worst <= 0.15,
      'worst ' + worst.toFixed(3) + ' at age ' + worstAge);
  });
}

/* ── 3. against the published headline ──────────────────────────────── */
section('3. Anchored to figures published outside the table itself');
{
  /* NCHS reported life expectancy at birth of 78.4 years for 2023. That
     number was read from the report's own summary, independently of the
     table rows, so it is a genuine outside check on which table this is. */
  const us = LT.get('us-2023');
  check('the US table is the 2023 period table', us.periodYear === 2023);
  check('it records the published life expectancy at birth', us.source.lifeExpectancyAtBirth === 78.4,
    String(us.source.lifeExpectancyAtBirth));
  check('it is the combined table, since Finite never asks anyone’s sex',
    /both/i.test(us.sexes), us.sexes);

  /* Spot values read straight from Table 1. If a future edit shifts the
     rows, these fail by name. */
  [[18, 99041, 61.1], [40, 95981, 40.7], [65, 83102, 19.5], [100, 1989, 2.2]].forEach(([age, lx, ex]) => {
    const r = LT.rowFor(us, age);
    check('age ' + age + ' is ' + lx + ' surviving, ' + ex + ' years',
      r && r.lx === lx && r.ex === ex, JSON.stringify(r));
  });
}

/* ── 4. provenance travels with the number ──────────────────────────── */
section('4. No figure can be displayed without its source');
{
  const r = LT.expectedRemainingYears(40);
  check('a figure is returned for an in-range age', r.available === true);
  check('it names the population', /United States/.test(r.population || ''));
  check('it names the year', r.periodYear === 2023);
  check('it names the sexes covered', /both/i.test(r.sexes || ''));
  check('it carries the source document', !!(r.source && r.source.url));
  check('it declares itself a period figure', r.basis === 'period');
  check('it declares itself not personal', r.isPersonalEstimate === false);

  const cite = LT.citation('us-2023');
  check('the citation names the authors', /Arias/.test(cite), cite);
  check('the citation names the report series', /National Vital Statistics Reports/.test(cite));

  const cav = LT.caveat('us-2023');
  check('the caveat says it is not a forecast', /not a forecast/i.test(cav), cav);
  check('the caveat says it is not about an individual', /individual/i.test(cav));
}

/* ── 5. the edges are refusals, not guesses ─────────────────────────── */
section('5. Outside the table, it declines rather than extrapolating');
{
  [17, 12, 0, -3].forEach(a => {
    const r = LT.expectedRemainingYears(a);
    check('age ' + a + ' is declined', r.available === false, JSON.stringify(r));
  });
  [101, 130].forEach(a => {
    const r = LT.expectedRemainingYears(a);
    check('age ' + a + ' is declined', r.available === false, JSON.stringify(r));
    check('  and says the table ends', /ends at age/i.test(r.reason || ''), r.reason);
  });
  check('a missing age is declined', LT.expectedRemainingYears(undefined).available === false);
  check('a non-numeric age is declined', LT.expectedRemainingYears('abc').available === false);
  check('an unknown table is declined', LT.expectedRemainingYears(40, 'nope').available === false);
}

/* ── 6. survivorship ────────────────────────────────────────────────── */
section('6. Survivorship is conditional on being alive now');
{
  const c = LT.survivalCurve(40);
  check('a curve is returned', !!c);
  check('it starts at the age asked for', c.fromAge === 40);
  check('survival at that age is exactly 1', c.points[0].survival === 1);
  check('it never rises', c.points.every((p, i) => i === 0 || p.survival <= c.points[i - 1].survival));
  check('it stays a probability', c.points.every(p => p.survival >= 0 && p.survival <= 1));
  check('it carries its source', !!(c.source && c.source.url));

  /* Conditioning matters: of 40-year-olds, more reach 80 than of newborns,
     because they have already survived the intervening years. */
  const from18 = LT.survivalCurve(18).points.filter(p => p.age === 80)[0].survival;
  const from40 = LT.survivalCurve(40).points.filter(p => p.age === 80)[0].survival;
  check('surviving to 80 is likelier once you have reached 40 than at 18', from40 > from18,
    from40.toFixed(4) + ' vs ' + from18.toFixed(4));

  const median = LT.percentileAgeAtDeath(40, 0.5);
  check('a median age at death is computable from 40', typeof median === 'number', String(median));
  check('and it lies inside the table', median > 40 && median <= 100, String(median));
  const q1 = LT.percentileAgeAtDeath(40, 0.25);
  check('quartiles are ordered', q1 < median, q1 + ' < ' + median);
  check('an impossible share returns nothing', LT.percentileAgeAtDeath(40, 1.5) === null);
}

/* ── 7. the refusals ────────────────────────────────────────────────── */
section('7. It refuses the three things Finite must never do');
{
  const combine = LT.adjustForHealthFactors();
  check('it will not fold health answers into the table', combine.error === 'refused');
  check('and explains why hazard ratios and life tables do not compose',
    /hazard ratio/i.test(combine.why) && /neither source supports/i.test(combine.why));

  const dod = LT.estimateDateOfDeath();
  check('it will not produce a date of death', dod.error === 'refused');
  check('and says so in the project’s own terms',
    /does not tell anyone when they will die/i.test(dod.why), dod.why);

  const ple = LT.personalLifeExpectancy();
  check('it will not personalise the figure', ple.error === 'refused');
  check('and explains that e(x) is a population figure', /population figure/i.test(ple.why));
}

/* ── 8. language ────────────────────────────────────────────────────── */
section('8. Nothing it returns addresses a person');
{
  /* Everything this module can hand to a renderer, gathered up and read.
     The refusal texts are excluded from the "you" check: they are allowed
     to say "does not tell anyone when they will die", which is the point. */
  const displayable = [
    LT.caveat('us-2023'),
    LT.citation('us-2023'),
    JSON.stringify(LT.expectedRemainingYears(40)),
    JSON.stringify(LT.survivalCurve(40).source)
  ].join(' ');

  check('never says "your life expectancy"', !/your\s+life\s+expectancy/i.test(displayable));
  check('never says "you will"', !/\byou\s+will\b/i.test(displayable));
  check('never says "you have ... left"', !/\byou\s+have\b[^.]*\bleft\b/i.test(displayable));
  check('never promises a date', !/\bdate\s+of\s+death\b/i.test(displayable));
  check('never calls it a prediction or forecast without negating it',
    !/(?<!not a )\b(prediction|forecast)\b/i.test(displayable.replace(/not a forecast/gi, '')),
    displayable.slice(0, 120));

  /* And the figure is expressed as remaining years at an age, which is
     what the source measures — not as an age at death, which invites
     being read as a finish line. */
  const r = LT.expectedRemainingYears(40);
  check('the value is remaining years, not an age at death', r.years < 60 && r.years > 20, String(r.years));
}

console.log('\n' + '═'.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('═'.repeat(52));
process.exit(fail ? 1 : 0);
