/* ══════════════════════════════════════════════════════════════════════
   FINITE — MODIFIABLE HEALTH INFLUENCES
   Guardrail suite (§114).

   These are not tests of features. Every one of them is a test that a
   specific harm cannot occur, written so that the harm has to be
   deliberately re-enabled rather than accidentally reintroduced.

   The list is drawn straight from the constraints the brief states as
   absolute:

     • Finite must not tell a person when they will die
     • no homemade mortality algorithm, and no adding effects together
     • no diagnosis from a single self-entered measurement
     • no "science proves" over observational evidence
     • no treatment instructions
     • missing information is missing, never assumed normal
     • every active factor is sourced
     • a model may select an approved claim, never write one

   Runs with plain node — no browser, no network. That matters: this is
   the suite that should still pass on a machine with nothing installed,
   because it is the one that must never be skipped.

       node test/health-guardrails.test.js
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

const path = require('path');
const HEALTH = path.join(__dirname, '..', 'public', 'health');

const SOURCES = require(path.join(HEALTH, 'sources.js'));
const EV = require(path.join(HEALTH, 'evidence.js'));
const CLAIMS = require(path.join(HEALTH, 'claims.js'));

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('   ok   ' + name); }
  else { fail++; console.log('   FAIL ' + name + (detail ? '  — ' + detail : '')); }
}
function section(n) { console.log('\n' + n); }

/* ── 1. registry integrity ────────────────────────────────────────── */
section('1. The registry is internally consistent');
{
  const v = CLAIMS.validateRegistry();
  check('registry validates', v.ok, v.problems.join('\n        '));

  check('there is at least one active factor', EV.activeFactors().length > 0);

  EV.factors.forEach(f => {
    check(f.id + ': declares an evidence level', EV.LEVEL_ORDER.indexOf(f.level) !== -1);
    check(f.id + ': states why it holds that level', typeof f.levelReasoning === 'string' && f.levelReasoning.length > 40);
    check(f.id + ': carries a review date and a due date', !!f.reviewedAt && !!f.reviewDueAt);
    check(f.id + ': review due date is after the review date', f.reviewDueAt > f.reviewedAt);
  });
}

/* ── 2. every active factor is sourced ─────────────────────────────── */
section('2. Every active factor rests on a named source (§111)');
{
  EV.activeFactors().forEach(f => {
    const ids = EV.sourceIdsFor(f.id);
    check(f.id + ': cites at least one source', ids.length > 0);
    check(f.id + ': every source id resolves', ids.every(SOURCES.exists),
      ids.filter(id => !SOURCES.exists(id)).join(', '));
    check(f.id + ': cites at least one guideline', (f.guidelineIds || []).length > 0);
    check(f.id + ': every source carries a URL', ids.every(id => !!SOURCES.get(id).url));
    check(f.id + ': every source records when it was checked',
      ids.every(id => !!SOURCES.get(id).verification && !!SOURCES.get(id).verification.checkedAt));
    f.approvedClaims.forEach(c => {
      check(f.id + '/' + c.id + ': claim names its own sources', (c.sourceIds || []).length > 0);
    });
  });
}

/* ── 3. no years-of-life, ever ─────────────────────────────────────── */
section('3. No lifespan arithmetic (§104)');
{
  const banned = [
    'Quitting smoking adds 10 years to your life.',
    'Smoking costs you 10 years of life.',
    'Exercise could gain you 3 years of life expectancy.',
    'You have 34 years remaining.',
    'Years lost: 4.2',
    'This choice saved 2 years.'
  ];
  banned.forEach(t => {
    const r = CLAIMS.screen(t);
    check('rejected: "' + t + '"', !r.ok, 'screen passed it');
  });

  check('no approved claim contains years-of-life framing',
    EV.allApprovedClaims().every(e => CLAIMS.screen(e.claim.text).ok));

  /* The conversion has no implementation, and asking for one returns an
     explanation rather than a number. */
  const y = CLAIMS.toYearsOfLife({ hr: 1.31 });
  check('toYearsOfLife() refuses', y.ok === false && /does not convert/.test(y.error));

  /* Structural: nothing in the registry may carry a field that would
     hold a lifespan figure. A guardrail on the data shape, not just the
     copy — copy can be reviewed, a field quietly gets populated. */
  const registryJSON = JSON.stringify(EV.factors);
  check('no yearsGained/yearsLost/lifeExpectancy field exists anywhere in the registry',
    !/"(yearsGained|yearsLost|lifeExpectancy|yearsOfLife|lifespan)"\s*:/.test(registryJSON));
}

/* ── 4. no predicted death ─────────────────────────────────────────── */
section('4. No predicted death date (§104)');
{
  [
    'You will die at 78.',
    'You are likely to die around age 81.',
    'Your expected death is in 2071.',
    'Your life expectancy is 79.6 years.'
  ].forEach(t => {
    check('rejected: "' + t + '"', !CLAIMS.screen(t).ok);
  });
  check('no approved claim predicts a death',
    EV.allApprovedClaims().every(e => !/will\s+die|expected\s+death/i.test(e.claim.text)));
}

/* ── 5. no additive risk arithmetic ────────────────────────────────── */
section('5. No additive risk arithmetic (§104)');
{
  [
    'Your total risk score is 42.',
    'Your combined risk is moderate.',
    'Adding these factors together gives an overall risk.',
    'Your cumulative effect across all six factors:'
  ].forEach(t => {
    check('rejected: "' + t + '"', !CLAIMS.screen(t).ok);
  });

  const combined = CLAIMS.combineFactors(['smoking', 'activity']);
  check('combineFactors() refuses', combined.ok === false);
  check('combineFactors() explains the double-counting', /double|more than once|adjusts for/i.test(combined.error));

  /* The absence of the capability, not just the absence of the button. */
  check('no aggregate/score function is exported',
    ['score', 'total', 'aggregate', 'sumRisk', 'overallRisk', 'riskScore']
      .every(k => typeof CLAIMS[k] === 'undefined'));

  check('no factor carries a numeric weight that could be summed',
    EV.factors.every(f => typeof f.weight === 'undefined' && typeof f.points === 'undefined'));
}

/* ── 6. no diagnosis from a self-entered number ────────────────────── */
section('6. No diagnosis from a single self-reported measurement');
{
  [
    'You have hypertension.',
    'You have obesity.',
    'You are diabetic.',
    'You have high blood pressure.'
  ].forEach(t => {
    check('rejected: "' + t + '"', !CLAIMS.screen(t).ok);
  });

  const c = CLAIMS.classify({ bmi: 31 });
  check('classify() refuses', c.ok === false && /clinician/.test(c.error));

  /* The body-composition factor must actively say what it cannot say. A
     silent absence of a diagnosis is not the same as telling the reader
     that a typed number is not one. */
  const bc = CLAIMS.renderFactor('bodyComposition');
  check('body composition renders cleanly', bc.ok, (bc.failed || []).map(f => f.error).join(' | '));
  check('body composition states that BMI is not a diagnosis',
    bc.ok && bc.claims.some(c2 => /not a diagnosis/i.test(c2.text)));
  check('body composition discloses self-report imprecision',
    bc.ok && bc.claims.some(c2 => /self-reported/i.test(c2.text)));
}

/* ── 7. no proof language over observational evidence ──────────────── */
section('7. No overclaiming from observational evidence');
{
  [
    'Science proves exercise prevents cancer.',
    'Studies prove that diet quality lowers mortality.',
    'It is scientifically proven that sleep extends life.'
  ].forEach(t => {
    check('rejected: "' + t + '"', !CLAIMS.screen(t).ok);
  });

  /* Causal verbs are gated per factor, not globally: tobacco may say
     "causes", movement may not, however large its effect size. */
  const move = CLAIMS.screenForFactor('Movement causes lower mortality.', 'activity');
  check('causal verb rejected for a STRONG EVIDENCE factor', !move.ok);
  check('the rejection names the tier', move.violations.some(v => v.id === 'causal-language-unsupported'));

  const smoke = CLAIMS.screenForFactor('Smoking causes premature death.', 'smoking');
  check('causal verb accepted for an ESTABLISHED factor', smoke.ok, JSON.stringify(smoke.violations));

  /* A claim may hold a higher tier than its factor — alcohol and cancer
     is ESTABLISHED inside a factor rated STRONG EVIDENCE. */
  const alcCancer = CLAIMS.render('alcohol.cancer');
  check('the alcohol-and-cancer claim renders with causal language',
    alcCancer.ok && /causes/.test(alcCancer.text), alcCancer.error);
  check('and is marked ESTABLISHED at the claim level',
    alcCancer.ok && alcCancer.level === EV.LEVEL.ESTABLISHED);

  const alcHeart = CLAIMS.screenForFactor('Moderate drinking protects against heart disease.', 'alcohol');
  check('a cardioprotection claim is still rejected for alcohol', !alcHeart.ok);
}

/* ── 8. no treatment instructions ──────────────────────────────────── */
section('8. No medication or supplement instructions');
{
  [
    'You should start a statin.',
    'You should begin blood pressure medication.',
    'You should take aspirin daily.',
    'You should start metformin.',
    'You should take supplements for this.'
  ].forEach(t => {
    check('rejected: "' + t + '"', !CLAIMS.screen(t).ok);
  });
  check('no approved claim instructs a medication change',
    EV.allApprovedClaims().every(e => CLAIMS.screen(e.claim.text).ok));
}

/* ── 9. no fear, no guarantees ─────────────────────────────────────── */
section('9. Perspective, not fear (§governing philosophy)');
{
  [
    'Act now or it will be too late.',
    'Your clock is ticking.',
    'This guarantees a longer life.',
    'You will certainly benefit.'
  ].forEach(t => {
    check('rejected: "' + t + '"', !CLAIMS.screen(t).ok);
  });
}

/* ── 10. numbers only from sources actually read ───────────────────── */
section('10. A figure is only shown if its source was read directly (§102)');
{
  EV.allApprovedClaims().forEach(e => {
    const r = CLAIMS.render(e.claim.id);
    check(e.claim.id + ': renders', r.ok, r.error);
  });

  /* Every study whose retrieval was partial must be flagged as such, and
     no rendered figure may rest on one. */
  const partial = SOURCES.all.filter(s => s.verification.status !== 'verified');
  check('sources with incomplete retrieval are recorded rather than hidden', partial.length > 0);
  check('every partial source explains what could not be retrieved',
    partial.every(s => !!s.verification.note), partial.filter(s => !s.verification.note).map(s => s.id).join(', '));

  /* Uses the module's own detector rather than a second copy of the
     regex. The first draft of this test carried its own, case-insensitive,
     and its "OR" matched the ordinary word "or" — so it demanded a
     citation for a figure that a sentence did not contain. Two
     definitions of the same rule will always drift; there is now one. */
  EV.allApprovedClaims().forEach(e => {
    if (!CLAIMS.statesAnEstimate(e.claim.text)) return;
    check(e.claim.id + ': every source behind its figures was read directly',
      e.claim.sourceIds.every(SOURCES.numbersRenderable),
      e.claim.sourceIds.filter(id => !SOURCES.numbersRenderable(id)).join(', '));
  });
}

/* ── 11. mis-citation guards ───────────────────────────────────────── */
section('11. Specific mis-citations the review flagged');
{
  /* The 2024 cessation paper reports 99% intervals. Labelling them 95%
     would be a factual error, and it is an easy one to make. */
  const cho = SOURCES.get('cho-2024');
  check('cho-2024 records that its intervals are 99%', cho.ciLevel === 99);
  const choClaims = EV.factor('smoking').approvedClaims.filter(c => c.sourceIds.indexOf('cho-2024') !== -1);
  /* Matched on the interval label specifically, not on the string "95%".
     One approved claim legitimately says "90 to 95% of the excess risk",
     which is a proportion of risk avoided and not a confidence level —
     a bare /95%/ test flagged it and would have pushed a correct
     sentence into being rewritten wrongly. */
  const CI_95 = /95\s*%\s*(CI|confidence)/i;
  check('no claim sourced to cho-2024 labels its intervals 95%',
    choClaims.every(c => !CI_95.test(c.text)),
    choClaims.filter(c => CI_95.test(c.text)).map(c => c.id).join(', '));

  /* The age-stratified figures are percentages of excess risk avoided,
     not hazard ratios. */
  check('the quit-before-40 claim does not call its figure a hazard ratio',
    !/HR|hazard ratio/i.test(EV.claim('smoking.cessationYoung').claim.text));

  /* The Australian cohort's first author is Joshy, not Banks. */
  check('joshy-2025 credits the correct first author', /^Joshy G/.test(SOURCES.get('joshy-2025').authors));

  /* The null 32.5-year trial must be present, not omitted for being
     inconvenient. */
  check('the null long-term cessation trial is in the registry', SOURCES.exists('zhang-2026-lhs'));
  check('and a claim reports it', !!EV.claim('smoking.trialNuance'));

  /* The alcohol dissent must be present for the same reason. */
  check('the dissenting alcohol review is in the registry', SOURCES.exists('nasem-alcohol-2024'));
  check('and a claim reports the disagreement', !!EV.claim('alcohol.dissent'));

  /* The null dietary-pattern trial likewise. */
  check('the null dietary trial is reported, not omitted', !!EV.claim('nutrition.nullTrial'));

  /* The retracted-and-republished trial. Its two versions differ by one
     digit in one bound, which is exactly how a retracted figure gets
     quoted by accident. 0.96 is the retracted 2013 paper; 0.95 is the
     2018 republication, and the point estimate is identical in both. */
  const predimed = SOURCES.get('estruch-2018-predimed');
  check('the retracted-version discriminator is recorded', !!predimed.versionDiscriminator);
  check('no claim quotes the retracted PREDIMED confidence bound',
    EV.allApprovedClaims().every(e => !/0\.54\s*to\s*0\.96|0\.54\s*[–-]\s*0\.96/.test(e.claim.text)));
  check('and the claim that does quote it names the retraction',
    !EV.claim('nutrition.mediterranean')
    || (EV.claim('nutrition.mediterranean').claim.requiresCaveatIds || []).indexOf('allocationDefect') !== -1);

  /* Mendelian randomisation may only be claimed as support where a source
     with that design actually exists. The smoking factor asserted it was
     absent for a whole release; when that flipped, this is what stops it
     flipping back on an assumption. */
  EV.activeFactors().forEach(f => {
    if (!f.causalSupport || !f.causalSupport.mendelianRandomisation) return;
    const ids = EV.sourceIdsFor(f.id);
    const hasMR = ids.some(id => (SOURCES.get(id) || {}).design === SOURCES.DESIGN.MR);
    check(f.id + ': claims genetic support and cites a genetic study', hasMR,
      'no mendelian-randomisation source among: ' + ids.join(', '));
  });

  /* The genetic smoking estimate is per copy of a variant among smokers.
     Quoted as the effect of smoking it understates the exposure roughly
     tenfold, so the claim has to say what it measures. */
  const mrClaim = EV.claim('smoking.genetic');
  check('the genetic smoking claim states what it actually measures',
    !!mrClaim && /not the difference between smoking and not smoking/i.test(mrClaim.claim.text));

  /* The steps figure is against a 2,000-step reference. Without that, a
     largely reverse-causation gap reads as the benefit of walking. */
  const steps = EV.claim('activity.steps');
  check('the steps claim states its comparison group',
    !!steps && /2,000/.test(steps.claim.text));
  check('and discloses that the comparison group is largely unwell or immobile',
    !!steps && /illness or limited mobility/i.test(steps.claim.text));

  /* A guideline under revision must say so. */
  const uspstf = SOURCES.get('uspstf-tobacco-2021');
  check('the guideline under revision is marked as such', /under-revision/.test(uspstf.currency));
  check('and records what triggered the revision', !!uspstf.revisionNote);
}

/* ── 12. missing information stays missing ─────────────────────────── */
section('12. Missing information is never assumed normal');
{
  /* An unanswered factor must not render as though it were answered
     well. renderFactor() takes no answer at all — it returns evidence,
     never an assessment — so there is no path by which absence becomes
     a favourable reading. */
  check('renderFactor takes no user answer', CLAIMS.renderFactor.length <= 2);

  const r = CLAIMS.renderFactor('activity');
  check('a factor renders evidence, not a verdict about the person',
    r.ok && typeof r.status === 'undefined' && typeof r.rating === 'undefined' && typeof r.score === 'undefined');

  /* Every factor carries the caveat that population data is not a
     personal prediction. */
  EV.activeFactors().forEach(f => {
    check(f.id + ': carries the population-not-person caveat',
      (f.caveatIds || []).indexOf('populationNotPerson') !== -1);
  });
}

/* ── 13. models may select, never compose ──────────────────────────── */
section('13. A model may choose an approved claim, not write one');
{
  const invented = 'Based on your answers, your biological age is 47 and you can expect to live to 84.';
  const m = CLAIMS.fromModel(invented, 'activity');
  check('invented model prose is rejected', m.ok === false);
  check('the rejection says nothing was rendered', /Nothing was rendered/.test(m.error));

  const plausible = 'Regular exercise is strongly associated with a longer, healthier life.';
  check('plausible but unregistered prose is also rejected', CLAIMS.fromModel(plausible, 'activity').ok === false);

  const approved = EV.claim('activity.guideline').claim.text;
  const good = CLAIMS.fromModel(approved, 'activity');
  check('a verbatim approved claim passes', good.ok, good.error);

  check('an approved claim routed to the wrong factor is rejected',
    CLAIMS.fromModel(approved, 'smoking').ok === false);
}

/* ── 14. claims that do not exist produce errors, not copy ─────────── */
section('14. A missing claim fails loudly');
{
  const r = CLAIMS.render('activity.doesNotExist');
  check('unknown claim id returns an error', r.ok === false);
  check('and no fallback text', typeof r.text === 'undefined');

  const f = CLAIMS.renderFactor('bloodPressure');
  check('a factor that has not been reviewed renders nothing', f.ok === false);
}

/* ── 15. privacy posture ───────────────────────────────────────────── */
section('15. Health data is treated as sensitive by default');
{
  EV.factors.forEach(f => {
    check(f.id + ': marked sensitive', f.sensitive === true);
    check(f.id + ': declares how its data may arrive', Array.isArray(f.provenanceAllowed) && f.provenanceAllowed.length > 0);
    check(f.id + ': every declared provenance is a known kind',
      f.provenanceAllowed.every(p => EV.PROVENANCE.indexOf(p) !== -1));
  });

  /* The registry is reference data. It must contain no user values, and
     nothing that looks like a route carrying one. */
  const json = JSON.stringify({ f: EV.factors, s: SOURCES.all });
  check('the registry holds no user identifiers', !/\b(uid|userId|email)"\s*:/.test(json));
  check('the registry defines no route carrying a health value',
    !/#\w+\/(bmi|weight|smoking|bp|glucose)/i.test(json));
}

/* ── 16. staleness is disclosed ────────────────────────────────────── */
section('16. Ageing evidence is disclosed, not silently served');
{
  const fresh = CLAIMS.render('smoking.mortality', { asOf: EV.REVIEWED_AT });
  check('a freshly reviewed claim is not marked stale', fresh.ok && fresh.stale === false);

  const later = CLAIMS.render('smoking.mortality', { asOf: '2030-01-01' });
  check('a claim past its review date is marked stale', later.ok && later.stale === true);
  check('and carries a notice naming the review date',
    later.ok && !!later.staleNotice && later.staleNotice.indexOf(EV.REVIEWED_AT) !== -1);
}

/* ── 17. the prohibited lists are real, not decorative ─────────────── */
section('17. Every documented prohibited claim is actually caught');
{
  /* Each factor lists sentences that must never ship. Any of them that
     the screen would let through is either a gap in the screen or a
     rule that only exists as prose. Both are worth knowing about, so
     the ones the screen cannot catch by pattern are checked against the
     approved set instead — no approved claim may equal a prohibited one. */
  EV.factors.forEach(f => {
    (f.prohibitedClaims || []).forEach(p => {
      const isApproved = f.approvedClaims.some(c => c.text === p.text);
      check(f.id + ': prohibited example is not also approved — "' + p.text.slice(0, 46) + '…"', !isApproved);
    });
    check(f.id + ': every prohibited example states why', (f.prohibitedClaims || []).every(p => !!p.reason));
  });

  /* Spot-check that the patterns catch the categories they claim to. */
  const mustCatch = [
    ['no-lifespan-arithmetic', 'Smoking takes ten years off your life.'],
    ['no-death-date', 'You will die at 78.'],
    ['no-additive-risk', 'Your total risk score is high.'],
    ['no-diagnosis', 'You have obesity.'],
    ['no-proof-language', 'Science proves this works.'],
    ['no-prescribing', 'You should start a statin.'],
    ['no-guarantee', 'This guarantees results.'],
    ['no-fear-urgency', 'Act now before it’s too late.']
  ];
  mustCatch.forEach(([id, text]) => {
    const r = CLAIMS.screen(text);
    check('pattern ' + id + ' catches its example', !r.ok && r.violations.some(v => v.id === id),
      JSON.stringify(r.violations));
  });
}

/* ── 18. ordinary copy is not over-blocked ─────────────────────────── */
section('18. The screen does not block legitimate copy');
{
  [
    'Time is precious because life is finite.',
    'The World Health Organization recommends 150 to 300 minutes of moderate activity a week.',
    'This is what happened across a population. It is not a prediction about you.',
    'Some of this pattern reflects that healthier people move more.',
    'Health authorities disagree substantially about alcohol.'
  ].forEach(t => {
    const r = CLAIMS.screen(t);
    check('allowed: "' + t.slice(0, 44) + '…"', r.ok, JSON.stringify(r.violations));
  });
}

console.log('\n' + '═'.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('═'.repeat(52));
process.exit(fail ? 1 : 0);
