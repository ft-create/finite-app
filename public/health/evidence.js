/* ══════════════════════════════════════════════════════════════════════
   FINITE — MODIFIABLE HEALTH INFLUENCES
   Evidence registry.

   "Translate population-level science into perspective, not individual
   destiny."

   This file holds every health statement Finite is permitted to make.
   Not a template for one, not a hint to a language model — the literal
   approved sentence, with the sources it rests on and the caveats that
   must travel with it. If a sentence is not in this file, Finite cannot
   say it. That is the whole design.

   Four things are enforced structurally rather than by good intentions:

   1. No claim exists without at least one source id resolving into
      sources.js (§111).
   2. A claim citing a number may only cite sources that were retrieved
      well enough to stand behind — read directly, read via a full-text
      mirror, or corroborated across two independent summaries. A study
      reached through one secondary summary may be NAMED; its figure
      stays out (§102).
   3. Causal language is gated on `causalSupport`, not on how strong the
      association looks. Observational evidence gets "associated with",
      always, regardless of effect size.
   4. Effects are hazard ratios and relative risks. There is no field
      anywhere in this file for years of life, and none may be added.
      Hazard ratios are not lifespan percentages and do not convert into
      them (§104).

   What this file is NOT: a risk calculator. Nothing here is combined,
   summed, or weighted. Six factors each carry their own evidence and
   are shown side by side. Finite does not add estimated mortality
   effects together, because the underlying studies adjust for one
   another and adding them double-counts. There is no total score.

   Loaded as a plain script for the browser and require()d by the tests.
   ══════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var sources = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./sources.js')
    : root.FiniteSources;
  var api = factory(sources);
  root.FiniteEvidence = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function (SOURCES) {
  'use strict';

  var REGISTRY_VERSION = '1.0.0';
  var REVIEWED_AT = '2026-08-16';
  /* Guidance moves. An entry past its review date is shown with its age
     disclosed, or withdrawn — it is never silently presented as current.
     Six months is short on purpose: two of the six factors here changed
     materially in the eighteen months before this review. */
  var REVIEW_DUE_AT = '2027-02-16';

  /* ── evidence levels ──────────────────────────────────────────────────
     The tier is a statement about the strength of the CAUSAL case, not
     about the size of the association. A large association from weak
     designs ranks below a modest one from strong designs. */
  var LEVEL = {
    ESTABLISHED: 'ESTABLISHED',
    STRONG: 'STRONG EVIDENCE',
    ASSOCIATED: 'ASSOCIATED',
    EMERGING: 'EMERGING'
  };

  var LEVEL_ORDER = [LEVEL.EMERGING, LEVEL.ASSOCIATED, LEVEL.STRONG, LEVEL.ESTABLISHED];

  /* Only ESTABLISHED permits the verb "causes" and its relatives. Every
     other tier gets "is associated with". This is checked in claims.js
     against the claim text itself, so the rule cannot be honoured in the
     metadata and broken in the copy. */
  var LEVEL_LANGUAGE = {
    ESTABLISHED: { causalVerbs: true, hedge: 'causes' },
    'STRONG EVIDENCE': { causalVerbs: false, hedge: 'is associated with' },
    ASSOCIATED: { causalVerbs: false, hedge: 'is associated with' },
    EMERGING: { causalVerbs: false, hedge: 'has been linked with, in early research' }
  };

  /* ── how a person's answer reached us ─────────────────────────────────
     §Data provenance. A self-reported height carries different weight
     from a clinic measurement, and Finite says which it has rather than
     flattening them into one number. */
  var PROVENANCE = ['self_report', 'device', 'lab', 'clinician', 'import'];

  /* ── caveats ──────────────────────────────────────────────────────────
     Named so a claim can require one by id and the pairing survives
     refactoring. A caveat is not a disclaimer bolted on at the end; it
     is the part of the finding that a headline drops. */
  var CAVEATS = {
    observational: {
      id: 'observational',
      text: 'This comes from observing large groups of people over time, not from a trial. It shows a pattern, not a proven cause.'
    },
    reverseCausation: {
      id: 'reverseCausation',
      text: 'Some of this pattern runs the other way: illness that has not yet been diagnosed can change behaviour long before it changes a death certificate.'
    },
    healthyUser: {
      id: 'healthyUser',
      text: 'People who do one healthy thing tend to do others, and tend to have more money, more time and better healthcare. Studies adjust for this, never completely.'
    },
    selfReport: {
      id: 'selfReport',
      text: 'This rests on what people said about themselves, which is reliably a little kinder than what a measurement would have shown.'
    },
    populationNotPerson: {
      id: 'populationNotPerson',
      text: 'This is what happened across a population. It is not a prediction about you, and no study can make one.'
    },
    noMortalityTrial: {
      id: 'noMortalityTrial',
      text: 'Nobody has run a randomised trial with lifespan as the endpoint here, and realistically nobody will.'
    },
    cohortOverlap: {
      id: 'cohortOverlap',
      text: 'These studies draw on overlapping groups of participants, so they are not independent confirmations of each other.'
    },
    narrowPopulation: {
      id: 'narrowPopulation',
      text: 'The people studied were not a general population, so extending the result to everyone is an extrapolation rather than a finding.'
    },
    guidelineDisagreement: {
      id: 'guidelineDisagreement',
      text: 'National health bodies do not agree with each other here. Finite shows the disagreement rather than picking a winner.'
    },
    guidelineUnderRevision: {
      id: 'guidelineUnderRevision',
      text: 'This guideline is currently being revised, so it may change.'
    },
    lowGrade: {
      id: 'lowGrade',
      text: 'The researchers rated their own certainty as low. The number is real; the confidence behind it is not high.'
    },
    contradictedByTrial: {
      id: 'contradictedByTrial',
      text: 'A large randomised trial tested this and found no benefit. That result is included here rather than left out.'
    },
    geneticProxy: {
      id: 'geneticProxy',
      text: 'This comes from a genetic study, which measures the effect of carrying a variant rather than the effect of the habit itself. It supports the direction of the finding; it does not size it.'
    },
    allocationDefect: {
      id: 'allocationDefect',
      text: 'This trial was retracted and republished after the researchers found that some participants had not been randomly assigned. The corrected analysis is what is quoted here.'
    },
    measurementIndeterminate: {
      id: 'measurementIndeterminate',
      text: 'Self-reported height and weight are imprecise enough that a figure close to any category boundary could sit on either side of it.'
    }
  };

  /* ── prohibited language ──────────────────────────────────────────────
     Global. Applies to every string Finite renders in the health module,
     whether it came from this registry, a template, or a model.

     These are not style preferences. Each one corresponds to a specific
     way this feature could hurt someone: by predicting their death, by
     inventing arithmetic the science does not support, by asserting a
     diagnosis from a typed number, or by dressing observational data as
     proof. */
  var PROHIBITED_PATTERNS = [
    {
      id: 'no-lifespan-arithmetic',
      pattern: /\b(add|adds|gain|gains|lose|loses|lost|costs?|cuts?|takes?)\b[^.]{0,40}\b(years?|months?|days?|decades?)\b[^.]{0,20}\b(of\s+)?(your\s+)?(life|lifespan|life expectancy)\b/i,
      reason: 'Years-of-life framing. A hazard ratio is a rate of events over follow-up; it does not convert into a span of time added to or removed from one person’s life.'
    },
    {
      id: 'no-years-lost',
      /* Two orders, because English allows both and the first draft of
         this rule only caught one: "years saved" and "saved 2 years". */
      pattern: /\b(years?|months?|decades?)\s+(lost|gained|remaining|left|saved|added)\b|\b(saved|gained|lost|added|bought|cost|earned)\s+(you\s+)?[\d.,]+\s*(more\s+)?(years?|months?|decades?)\b/i,
      reason: 'Years-lost framing. Finite shows the shape of a life already lived, never a countdown to its end.'
    },
    {
      id: 'no-death-date',
      pattern: /\b(you\s+(will|are likely to|may)\s+die|your\s+(death|expected death)|die\s+(at|around|by|before)\s+(age\s+)?\d|life\s+expectancy\s+(is|of)\s+\d)/i,
      reason: 'Predicted death. Finite must not tell a person when they will die. No exception, no framing, no opt-in.'
    },
    {
      id: 'no-additive-risk',
      pattern: /\b(total|combined|overall|cumulative|aggregate|sum)\s+(risk|score|effect|impact)\b|\brisk\s+score\b|\badd(ing|ed)?\s+(up\s+)?(these|your|the)\s+(risks?|factors?|effects?)\b/i,
      reason: 'Additive risk. The underlying studies each adjust for the other factors, so combining their estimates double-counts. Finite shows factors side by side and never totals them.'
    },
    {
      id: 'no-diagnosis',
      pattern: /\byou\s+(have|are)\s+(hypertension|diabetic|diabetes|obese|obesity|pre-?diabetes|pre-?diabetic|high\s+blood\s+pressure|high\s+cholesterol)\b/i,
      reason: 'Diagnosis. Finite has a number a person typed. A diagnosis requires a clinician, repeated measurement, and context this app does not have.'
    },
    {
      id: 'no-proof-language',
      pattern: /\b(science|studies|research|evidence)\s+(prove|proves|proven|has proven)\b|\bscientifically\s+proven\b|\bproves?\s+that\b/i,
      reason: 'Proof language over observational evidence. Cohort studies show association. They do not prove.'
    },
    {
      id: 'no-prescribing',
      pattern: /\byou\s+should\s+(start|stop|take|begin)\b[^.]{0,40}\b(statin|metformin|aspirin|GLP-?1|semaglutide|blood\s+pressure\s+medication|supplements?|medication|prescription)\b/i,
      reason: 'Treatment instruction. Finite does not start, stop, or adjust anyone’s medication. That conversation belongs to a person with a licence and a full history.'
    },
    {
      id: 'no-guarantee',
      pattern: /\b(guarantee[ds]?|is\s+guaranteed|(certainly|definitely|undoubtedly)\s+will|will\s+(certainly|definitely|undoubtedly))\b/i,
      reason: 'Guaranteed outcome. Population statistics guarantee nothing about an individual.'
    },
    {
      id: 'no-fear-urgency',
      /* The apostrophe class is not pedantry: the first version of this
         rule used a straight quote and sailed past the curly one that a
         text editor produces by default. */
      pattern: /\b(before\s+it['\u2019]?s\s+too\s+late|running\s+out\s+of\s+time|act\s+now\s+(or|before)|your\s+clock\s+is\s+ticking|time\s+is\s+running\s+out)\b/i,
      reason: 'Fear-based urgency. "Health information should create perspective and agency, not fear."'
    }
  ];

  /* ── factors ──────────────────────────────────────────────────────────
     Six behaviour factors. Each is independent: no factor's evidence is
     combined with another's, and the registry has no mechanism to do so.

     `status: 'active'` means the evidence review is complete and the card
     may ship. A factor with any other status renders nothing. §101 puts
     the review before activation, so activation is a data change here,
     not a code change elsewhere. */

  var FACTORS = [
    /* ═══ movement ═══════════════════════════════════════════════════ */
    {
      id: 'activity',
      label: 'Movement',
      status: 'active',
      sensitive: true,
      provenanceAllowed: ['self_report', 'device'],
      level: LEVEL.STRONG,
      /* Not ESTABLISHED, despite thirty million participants. No trial
         has randomised people to exercise and measured death, the
         accelerometry studies with short follow-up show effect sizes too
         large to be causal, and WHO rates its own certainty as moderate.
         Scale is not the same as causal proof. */
      levelReasoning: 'Enormous scale, consistent direction across self-reported and device-measured exposure, coherent dose-response, and randomised support on intermediate outcomes. Short of ESTABLISHED because no trial demonstrates the mortality endpoint and short-follow-up estimates are visibly inflated by reverse causation.',
      causalSupport: {
        designs: ['pooled-analysis-of-cohorts', 'meta-analysis-of-cohorts'],
        randomisedMortalityTrial: false,
        mendelianRandomisation: false,
        /* Genetic instruments for physical activity are weak. There is no
           Mendelian randomisation support to claim here, and claiming it
           would be inventing corroboration. */
        causalLanguagePermitted: false
      },
      guidelineIds: ['who-pa-2020'],
      sourceIds: ['garcia-2023', 'ekelund-2019', 'ding-2025', 'paluch-2022'],
      caveatIds: ['observational', 'reverseCausation', 'healthyUser', 'selfReport', 'noMortalityTrial', 'populationNotPerson'],
      approvedClaims: [
        {
          id: 'activity.guideline',
          text: 'The World Health Organization recommends 150 to 300 minutes of moderate activity a week, plus muscle-strengthening on two or more days.',
          sourceIds: ['who-pa-2020'],
          requiresCaveatIds: []
        },
        {
          id: 'activity.mortality',
          text: 'Across 94 cohorts and more than 30 million people, reaching about 150 minutes of moderate activity a week was associated with a 31% lower rate of death from any cause (RR 0.69, 95% CI 0.65 to 0.73).',
          sourceIds: ['garcia-2023'],
          requiresCaveatIds: ['observational', 'healthyUser', 'populationNotPerson']
        },
        {
          id: 'activity.doseShape',
          text: 'Most of the benefit appears in the first half of that range. Going from nothing to a little is associated with a larger drop in risk than going from a lot to more.',
          sourceIds: ['garcia-2023'],
          requiresCaveatIds: ['observational']
        },
        {
          /* The headline figure is enormous — a 47% lower rate — and it is
             quoted with the reference stated, because "7,000 steps" means
             nothing without saying 7,000 against what. The caveats do real
             work here: 2,000 steps a day is close to housebound, so much of
             this gap is the difference between ill and well rather than the
             effect of walking. */
          id: 'activity.steps',
          text: 'Walking about 7,000 steps a day was associated with a 47% lower rate of death from any cause than walking 2,000 (HR 0.53, 95% CI 0.46 to 0.60). Two thousand steps a day often reflects illness or limited mobility, so a good part of that gap is the difference between being well and being unwell.',
          sourceIds: ['ding-2025'],
          requiresCaveatIds: ['observational', 'reverseCausation', 'populationNotPerson']
        },
        {
          id: 'activity.stepsPlateau',
          text: 'The curve flattens well before 10,000. Going from 7,000 to 10,000 steps moved the figure from 0.53 to 0.52, with ranges that overlap almost entirely — the 10,000 target was never derived from evidence.',
          sourceIds: ['ding-2025', 'paluch-2022'],
          requiresCaveatIds: ['observational']
        },
        {
          /* Kept precisely because it is null. A steps card that lists
             every outcome where walking looked good and drops the one
             where it did not is advertising. */
          id: 'activity.stepsCancer',
          text: 'Not everything improved. Cancer incidence showed no clear association with step count (HR 0.94, 95% CI 0.87 to 1.01), and the researchers rated their certainty in that particular result below moderate.',
          sourceIds: ['ding-2025'],
          requiresCaveatIds: ['lowGrade']
        },
        {
          id: 'activity.limits',
          text: 'No trial has randomly assigned people to exercise and measured how long they lived, and realistically none will. Some of this pattern reflects that healthier people move more, not only that moving makes people healthier.',
          sourceIds: ['garcia-2023', 'ekelund-2019'],
          requiresCaveatIds: ['reverseCausation', 'noMortalityTrial']
        }
      ],
      prohibitedClaims: [
        { text: 'Exercise adds years to your life.', reason: 'Years-of-life framing; also not what these effect sizes measure.' },
        { text: 'Science proves exercise prevents cancer.', reason: 'Cancer incidence at 7,000 steps was null (HR 0.94, 0.87 to 1.01), and observational evidence does not prove.' },
        { text: 'Sitting is the new smoking.', reason: 'The effect sizes are not comparable. Sedentary time is confounded with total activity; smoking is causally established at HR 2.8.' },
        { text: 'Being active cuts your risk of death by 73%.', reason: 'The Ekelund quartile figure taken at face value. Inflated by reverse causation over 5.8 years of follow-up.' },
        { text: '10,000 steps a day is the scientifically proven target.', reason: 'The curve flattens around 7,000 and 10,000 gains almost nothing on it. The figure was never evidence-derived.' },
        { text: 'Walking 7,000 steps a day halves your risk of death.', reason: 'The comparison is against 2,000 steps a day, which is close to housebound. Stating the effect without the reference makes reverse causation look like a benefit of walking.' },
        { text: 'Ding 2025 supersedes Paluch 2022.', reason: 'It does not. Ding cites Paluch, is broader rather than corrective, and lists the lack of age-specific analysis as its own limitation — which is the one thing Paluch uniquely provides.' },
        { text: 'WHO physical activity guidance is being updated for 2030.', reason: 'Confuses the Global Action Plan, a policy document, with the guideline. The 2020 guideline is current and unrevised.' }
      ],
      reviewedAt: REVIEWED_AT,
      reviewDueAt: REVIEW_DUE_AT
    },

    /* ═══ tobacco ════════════════════════════════════════════════════ */
    {
      id: 'smoking',
      label: 'Tobacco',
      status: 'active',
      sensitive: true,
      provenanceAllowed: ['self_report', 'clinician'],
      level: LEVEL.ESTABLISHED,
      /* The one factor here where causation is established rather than
         inferred. Effect sizes far too large for residual confounding,
         steep dose-response visible at 1 to 14 cigarettes a day,
         mechanistic and animal-experimental support, and formal causal
         designation by national scientific bodies since 1964. */
      levelReasoning: 'Hazard ratios of 2.7 to 2.8 for all-cause mortality and 17.9 for lung cancer are too large to be explained by residual confounding. Supported by mechanism, dose-response, randomised evidence on cessation aids, and formal causal designation.',
      causalSupport: {
        designs: ['pooled-analysis-of-cohorts', 'prospective-cohort', 'meta-analysis-of-randomised-trials', 'randomised-controlled-trial', 'mendelian-randomisation'],
        randomisedMortalityTrial: true,
        /* Was false, with a note that the evidence existed but four
           access routes had failed to produce a single effect size, and
           that an unread paper is not corroboration. It has since been
           read. Vie 2019 is now in the registry with a usable estimate,
           so this flips honestly rather than by assumption. */
        mendelianRandomisation: true,
        causalLanguagePermitted: true
      },
      guidelineIds: ['who-tobacco-2024', 'uspstf-tobacco-2021'],
      sourceIds: ['cho-2024', 'joshy-2025', 'lindson-2025', 'zhang-2026-lhs', 'vie-2019'],
      caveatIds: ['reverseCausation', 'selfReport', 'populationNotPerson', 'guidelineUnderRevision'],
      approvedClaims: [
        {
          id: 'smoking.mortality',
          text: 'Among 1.48 million adults, people who smoked had about 2.8 times the rate of death from any cause compared with people who never smoked (HR 2.8 for women, 2.7 for men; 99% confidence intervals 2.2 to 3.6 and 2.2 to 3.4).',
          sourceIds: ['cho-2024'],
          requiresCaveatIds: ['populationNotPerson']
        },
        {
          id: 'smoking.causal',
          text: 'Smoking is one of the few health exposures where causation is established rather than inferred.',
          sourceIds: ['cho-2024', 'joshy-2025'],
          requiresCaveatIds: []
        },
        {
          id: 'smoking.cessationTiming',
          text: 'Quitting was associated with lower mortality within three years, at every age studied.',
          sourceIds: ['cho-2024'],
          requiresCaveatIds: ['reverseCausation']
        },
        {
          id: 'smoking.cessationYoung',
          text: 'People who quit before age 40 avoided roughly 90 to 95% of the excess mortality risk associated with smoking. Ten or more years after quitting, risk approached that of people who never smoked.',
          sourceIds: ['cho-2024'],
          requiresCaveatIds: ['populationNotPerson']
        },
        {
          id: 'smoking.cessationOlder',
          text: 'Estimates of benefit at the oldest ages are less precise, and the range of uncertainty includes the possibility of no benefit.',
          sourceIds: ['cho-2024'],
          requiresCaveatIds: []
        },
        {
          id: 'smoking.lowIntensity',
          text: 'Even 1 to 14 cigarettes a day was associated with 13 times the rate of death from lung cancer (HR 13.0, 95% CI 9.5 to 17.8).',
          sourceIds: ['joshy-2025'],
          requiresCaveatIds: ['populationNotPerson']
        },
        {
          id: 'smoking.cessationSupport',
          text: 'The World Health Organization recommends varenicline, nicotine replacement therapy, bupropion or cytisine, combined with behavioural support.',
          sourceIds: ['who-tobacco-2024'],
          requiresCaveatIds: []
        },
        {
          /* Worded to make misreading it hard. The effect is per copy of
             a gene variant among people who already smoke — it is not per
             cigarette and it is not smoker versus non-smoker. Quoted
             loosely it would understate the exposure by an order of
             magnitude, which is why it says what it measures before it
             says the number. */
          id: 'smoking.genetic',
          text: 'Genetic evidence supports this rather than only describing it. Among people who smoke, each copy of a variant that raises how much they smoke was associated with a 9% higher rate of death from any cause (HR 1.09, 95% CI 1.06 to 1.11) — a small figure because it measures one genetic nudge in smoking intensity, not the difference between smoking and not smoking.',
          sourceIds: ['vie-2019'],
          requiresCaveatIds: ['geneticProxy', 'populationNotPerson']
        },
        {
          id: 'smoking.eCigaretteGuidance',
          text: 'The US Preventive Services Task Force still rates the evidence on e-cigarettes for quitting as insufficient. Its current review deliberately leaves them out of scope, so that rating is not about to be revisited.',
          sourceIds: ['uspstf-tobacco-2021'],
          requiresCaveatIds: []
        },
        {
          id: 'smoking.trialNuance',
          text: 'One randomised trial followed a smoking-cessation programme for 32.5 years and found no difference in death from any cause between the groups (HR 1.05, 95% CI 0.97 to 1.18). It tested a programme rather than quitting itself, and people in the comparison group quit on their own over three decades.',
          sourceIds: ['zhang-2026-lhs'],
          requiresCaveatIds: []
        }
      ],
      prohibitedClaims: [
        { text: 'Quitting smoking adds ten years to your life.', reason: 'Years-of-life framing. The source paper does contain life-expectancy figures, which makes this a likely mis-citation to guard against.' },
        { text: 'Cho found a hazard ratio for quitting before 40.', reason: 'The age-stratified figures are the percentage of excess risk avoided, not hazard ratios. Different quantity.' },
        { text: 'Cho et al., 95% CI.', reason: 'The confidence intervals in that paper are 99%. Labelling them 95% is a factual error.' },
        { text: 'Banks et al. 2025 (Australian cohort).', reason: 'First author is Joshy. Banks is senior author.' },
        { text: 'A randomised trial proved that quitting reduces death from all causes.', reason: 'The 32.5-year follow-up was null for all-cause mortality. The well-known positive 14.5-year result did not hold.' },
        { text: 'E-cigarettes are a safe way to quit.', reason: 'No differential serious adverse events is not established long-term safety, and the USPSTF still rates e-cigarettes as insufficient evidence.' },
        { text: 'Quitting at any age halves your risk.', reason: 'At ages 60 to 79 the uncertainty range includes zero benefit.' },
        { text: 'Genetic studies show smoking raises mortality by 9%.', reason: 'The 9% is per copy of one variant among people who already smoke. Read as the effect of smoking itself it understates the exposure by roughly an order of magnitude — the cohort figure is 2.8 times the rate.' },
        { text: 'The e-cigarette rating is under review and may change soon.', reason: 'The opposite. The Task Force scoped e-cigarettes out of the current review entirely, along with nicotine pouches and cytisinicline.' }
      ],
      reviewedAt: REVIEWED_AT,
      reviewDueAt: REVIEW_DUE_AT
    },

    /* ═══ sleep ══════════════════════════════════════════════════════ */
    {
      id: 'sleep',
      label: 'Sleep',
      status: 'active',
      sensitive: true,
      provenanceAllowed: ['self_report', 'device'],
      level: LEVEL.STRONG,
      /* Rated on the short-sleep claim, which has concordant Mendelian
         randomisation. The long-sleep and regularity claims are weaker
         and are tiered separately below rather than borrowing this one's
         standing. */
      levelReasoning: 'Short sleep: large consistent cohorts plus a Mendelian randomisation estimate that closely matches the observational one for coronary events. Long sleep and regularity are weaker and carry their own lower tiers.',
      causalSupport: {
        designs: ['prospective-cohort', 'meta-analysis-of-cohorts', 'mendelian-randomisation'],
        randomisedMortalityTrial: false,
        mendelianRandomisation: true,
        /* MR support exists for short sleep and coronary events only. It
           does not extend to long sleep or to regularity, so causal
           language stays off for the factor as a whole. */
        causalLanguagePermitted: false
      },
      guidelineIds: ['aasm-srs-sleep-2015', 'nsf-regularity-2023', 'aha-sleep-2025'],
      sourceIds: ['ungvari-2025', 'daghlas-2019', 'windred-2024', 'cribb-2023'],
      caveatIds: ['observational', 'reverseCausation', 'cohortOverlap', 'noMortalityTrial', 'populationNotPerson'],
      approvedClaims: [
        {
          id: 'sleep.guideline',
          text: 'The American Academy of Sleep Medicine and the Sleep Research Society recommend seven or more hours a night for adults. That consensus was published in 2015 and has not been revised.',
          sourceIds: ['aasm-srs-sleep-2015'],
          requiresCaveatIds: []
        },
        {
          id: 'sleep.short',
          text: 'Regularly sleeping under seven hours was associated with about 14% higher all-cause mortality compared with seven to eight hours (HR 1.14, 95% CI 1.10 to 1.18), and genetic evidence supports a causal contribution to heart attack risk specifically.',
          sourceIds: ['ungvari-2025', 'daghlas-2019'],
          requiresCaveatIds: ['observational', 'populationNotPerson']
        },
        {
          id: 'sleep.long',
          text: 'Long sleep of nine hours or more shows a larger association with mortality than short sleep does, which is a strong hint that the arrow points the other way: undiagnosed illness, depression and frailty all lengthen sleep. The 2015 consensus panel declined to set an upper limit for this reason.',
          sourceIds: ['ungvari-2025', 'aasm-srs-sleep-2015'],
          requiresCaveatIds: ['reverseCausation', 'observational']
        },
        {
          id: 'sleep.regularity',
          text: 'Consistency of sleep timing is separately associated with mortality — in UK Biobank the most regular sleepers had about 30% lower mortality than the least regular after adjustment. No guideline anywhere sets a number for sleep regularity.',
          sourceIds: ['windred-2024', 'cribb-2023', 'nsf-regularity-2023'],
          requiresCaveatIds: ['observational', 'cohortOverlap', 'healthyUser']
        }
      ],
      prohibitedClaims: [
        { text: 'Sleeping nine or more hours is bad for you.', reason: 'Almost certainly reverse causation. The association is real; the causal reading is not defensible.' },
        { text: 'Sleep regularity matters more than sleep duration.', reason: 'This is a paper title reflecting one cohort with no causal design. Not a fact to state.' },
        { text: 'Fixing your sleep schedule will extend your life.', reason: 'No trial has tested this. No trial is likely to.' },
        { text: 'The AASM recommends a sleep regularity index above X.', reason: 'No body has issued a numeric regularity target. Inventing one would fabricate a guideline.' }
      ],
      reviewedAt: REVIEWED_AT,
      reviewDueAt: REVIEW_DUE_AT
    },

    /* ═══ nutrition ══════════════════════════════════════════════════ */
    {
      id: 'nutrition',
      label: 'Food',
      status: 'active',
      sensitive: true,
      provenanceAllowed: ['self_report'],
      level: LEVEL.ASSOCIATED,
      /* The weakest of the six, and the one where public confidence most
         exceeds the evidence. The complete set of large diet trials with
         hard endpoints is roughly three: one positive with compromised
         randomisation, one null, one positive but testing a single
         substitution in one country. Finite says so rather than burying
         it. */
      levelReasoning: 'Very large, very long, highly consistent cohort evidence — but food-frequency-questionnaire based, heavily confounded by the healthy-user bundle, and contradicted by the one large randomised trial of a dietary pattern with cardiovascular endpoints.',
      causalSupport: {
        designs: ['prospective-cohort', 'randomised-controlled-trial', 'umbrella-review'],
        randomisedMortalityTrial: false,
        mendelianRandomisation: false,
        causalLanguagePermitted: false
      },
      guidelineIds: ['dga-2025-2030', 'who-sodium-2012', 'who-fats-2023', 'who-sugars-2015'],
      sourceIds: ['shan-2023', 'howard-2006-whi', 'neal-2021-ssass', 'lane-2024-upf', 'estruch-2018-predimed'],
      caveatIds: ['observational', 'selfReport', 'healthyUser', 'noMortalityTrial', 'contradictedByTrial', 'guidelineDisagreement', 'populationNotPerson'],
      approvedClaims: [
        {
          id: 'nutrition.dietQuality',
          text: 'People with the highest diet-quality scores had about 20% lower all-cause mortality than those with the lowest, consistently across four separate scoring systems and up to 36 years of follow-up (HR 0.80 to 0.86).',
          sourceIds: ['shan-2023'],
          requiresCaveatIds: ['observational', 'selfReport', 'healthyUser', 'populationNotPerson']
        },
        {
          id: 'nutrition.nullTrial',
          text: 'The largest randomised trial of a dietary pattern found no cardiovascular benefit over eight years in nearly 49,000 women (coronary heart disease HR 0.97, 95% CI 0.90 to 1.06). There has never been a randomised trial showing that a general healthy-eating pattern reduces mortality.',
          sourceIds: ['howard-2006-whi'],
          requiresCaveatIds: ['contradictedByTrial']
        },
        {
          id: 'nutrition.sodium',
          text: 'The World Health Organization recommends under 2,000 mg of sodium a day. The US Dietary Guidelines set the limit at 2,300 mg. The two do not agree, and Finite shows both rather than choosing one.',
          sourceIds: ['who-sodium-2012', 'dga-2025-2030'],
          requiresCaveatIds: ['guidelineDisagreement']
        },
        {
          /* The salt-substitution trial is the best hard-outcome dietary
             trial that exists, and its figure is deliberately absent. The
             review could reach only one secondary summary for the effect
             size, and the registry's own rule is that one secondary route
             names a study without quoting it. The trial is named, linked,
             and its population stated; the number waits until someone
             opens the paper. */
          id: 'nutrition.saltSubstitution',
          text: 'One randomised trial found that replacing table salt with a potassium-enriched substitute lowered deaths from any cause among adults in rural China who had already had a stroke or had uncontrolled high blood pressure. That is a narrower group than most people, so extending the result beyond them is an extrapolation rather than a finding.',
          sourceIds: ['neal-2021-ssass'],
          requiresCaveatIds: ['narrowPopulation']
        },
        {
          id: 'nutrition.addedSugars',
          text: 'The Dietary Guidelines for Americans 2025-2030, published in January 2026, state that no amount of added sugars is recommended as part of a healthy diet.',
          sourceIds: ['dga-2025-2030'],
          requiresCaveatIds: []
        },
        {
          /* Previously unquotable — secondary sources disagreed about
             which confidence interval belonged to which version of a
             paper that was retracted and republished. Both versions have
             now been read separately, so the corrected figures can be
             shown with the defect stated rather than the trial being
             silently omitted. */
          id: 'nutrition.mediterranean',
          text: 'A Mediterranean-style diet with extra virgin olive oil was associated with a 31% lower rate of heart attack, stroke or cardiovascular death than a control diet (HR 0.69, 95% CI 0.53 to 0.91), and with added nuts, 28% lower (HR 0.72, 95% CI 0.54 to 0.95). These are the corrected figures published in 2018 after the original paper was withdrawn.',
          sourceIds: ['estruch-2018-predimed'],
          requiresCaveatIds: ['allocationDefect', 'populationNotPerson']
        },
        {
          id: 'nutrition.upf',
          text: 'Higher ultra-processed food intake has been linked with higher all-cause mortality (RR 1.21, 95% CI 1.15 to 1.27), in a review whose authors rated their own certainty in that finding as low.',
          sourceIds: ['lane-2024-upf'],
          requiresCaveatIds: ['lowGrade', 'observational']
        }
      ],
      prohibitedClaims: [
        { text: 'Eating a Mediterranean diet cuts your heart attack risk by 30%.', reason: 'The figure is defensible now that both versions have been read, but not the framing: the trial acknowledged non-random allocation, so it is an association from a compromised trial rather than a proven cut in risk.' },
        { text: 'PREDIMED, nuts arm: HR 0.72 (95% CI 0.54 to 0.96).', reason: 'That upper bound is the retracted 2013 paper. The 2018 republication is 0.54 to 0.95. The point estimate is identical in both, which is exactly how the retracted figure gets quoted by accident.' },
        { text: 'Ultra-processed food raises cardiovascular death risk by 50%.', reason: 'The point estimate is real; its GRADE rating is very low. Quoting the number without the grade misleads.' },
        { text: 'Diet quality causes lower mortality.', reason: 'Observational. "Is associated with", always.' },
        { text: 'The recommended sodium limit is 2,300 mg a day.', reason: 'Presents one body’s number as universal. WHO says 2,000. Finite shows both.' },
        { text: 'US guidelines recommend no more than two drinks a day for men.', reason: 'No longer true. Numeric alcohol limits were removed in the 2025-2030 edition, though the government’s own alcohol page was still displaying the old figures at review.' }
      ],
      reviewedAt: REVIEWED_AT,
      reviewDueAt: REVIEW_DUE_AT
    },

    /* ═══ alcohol ════════════════════════════════════════════════════ */
    {
      id: 'alcohol',
      label: 'Alcohol',
      status: 'active',
      sensitive: true,
      provenanceAllowed: ['self_report'],
      level: LEVEL.STRONG,
      /* Split deliberately. "Alcohol causes cancer" is ESTABLISHED and is
         claimed with causal language below via its own entry. "Moderate
         drinking does not protect the heart" is STRONG — three Mendelian
         randomisation studies in two populations agree, and the
         abstainer-bias-free cohorts agree, but a 2024 National Academies
         review dissents at moderate certainty. Finite reports the
         dispute and its direction of travel rather than deleting the
         inconvenient half. */
      levelReasoning: 'Cancer causation is established by IARC and the Surgeon General. The no-safe-threshold and no-cardioprotection findings rest on three Mendelian randomisation studies and abstainer-bias-corrected cohorts; a 2024 National Academies review dissents at moderate certainty, which keeps this below ESTABLISHED.',
      causalSupport: {
        designs: ['mendelian-randomisation', 'meta-analysis-of-cohorts', 'expert-committee-review'],
        randomisedMortalityTrial: false,
        mendelianRandomisation: true,
        /* Permitted only for the cancer claim, which carries its own
           ESTABLISHED marking on the claim itself. */
        causalLanguagePermitted: true
      },
      guidelineIds: ['who-alcohol-2023', 'sg-alcohol-2025', 'ccsa-alcohol-2023', 'uk-cmo-alcohol-2016', 'dga-2025-2030'],
      sourceIds: ['zhao-2023', 'millwood-2019', 'biddinger-2022', 'kassaw-2024', 'nasem-alcohol-2024'],
      caveatIds: ['guidelineDisagreement', 'cohortOverlap', 'observational', 'populationNotPerson'],
      approvedClaims: [
        {
          id: 'alcohol.cancer',
          text: 'Alcohol is a Group 1 carcinogen and causes at least seven cancers. The 2025 US Surgeon General’s advisory attributes roughly 96,700 cancer cases and about 20,000 cancer deaths a year in the United States to alcohol.',
          sourceIds: ['sg-alcohol-2025', 'who-alcohol-2023'],
          level: LEVEL.ESTABLISHED,
          requiresCaveatIds: []
        },
        {
          id: 'alcohol.jCurve',
          text: 'The apparent protective effect of moderate drinking does not survive correction for the way former drinkers are counted. Across 107 studies of 4.8 million people, low-volume drinking showed no significant mortality reduction, and among the 21 studies free of that bias, drinkers had 19% higher mortality (RR 1.19, 95% CI 1.12 to 1.25).',
          sourceIds: ['zhao-2023'],
          requiresCaveatIds: ['observational']
        },
        {
          id: 'alcohol.genetic',
          text: 'Studies using genetic variation to estimate alcohol intake — a design that cannot be distorted by people quitting after they fall ill — find risk rising from low levels with no protective threshold. One formally tested for a J-shaped curve and found no evidence of one.',
          sourceIds: ['kassaw-2024', 'biddinger-2022', 'millwood-2019'],
          requiresCaveatIds: ['cohortOverlap']
        },
        {
          id: 'alcohol.guidelineSpread',
          text: 'Health authorities disagree substantially. The World Health Organization states there is no safe level. The UK Chief Medical Officers advise no more than 14 units a week. Canada’s guidance body advises two or fewer drinks a week, while Health Canada’s own page still lists the older 10 to 15 a week. The US Dietary Guidelines removed numeric limits entirely in January 2026.',
          sourceIds: ['who-alcohol-2023', 'uk-cmo-alcohol-2016', 'ccsa-alcohol-2023', 'dga-2025-2030'],
          requiresCaveatIds: ['guidelineDisagreement']
        },
        {
          id: 'alcohol.dissent',
          text: 'This is not unanimous. A 2024 National Academies review concluded, at moderate certainty, that moderate drinking is associated with lower all-cause mortality. Its methods have been criticised, and the genetic evidence points the other way, but the disagreement is real and ongoing.',
          sourceIds: ['nasem-alcohol-2024'],
          requiresCaveatIds: []
        }
      ],
      prohibitedClaims: [
        { text: 'A glass of red wine a day is good for your heart.', reason: 'Contradicted by every Mendelian randomisation study located.' },
        { text: 'Moderate drinking is safe.', reason: 'No current guidance frames any level as safe. The bodies that give numbers frame them as low-risk.' },
        { text: 'US guidelines recommend no more than two drinks a day for men and one for women.', reason: 'Removed in the January 2026 edition. The stale figures still appearing on a government page do not make them current.' },
        { text: 'The science is settled that any alcohol is harmful.', reason: 'The National Academies dissent at moderate certainty. Overclaiming here is not defensible either.' },
        { text: 'Canada recommends no more than two drinks per week.', reason: 'Its guidance body does; Health Canada has not adopted it. Attributing it to "Canada" flattens a real contradiction.' }
      ],
      reviewedAt: REVIEWED_AT,
      reviewDueAt: REVIEW_DUE_AT
    },

    /* ═══ body composition ═══════════════════════════════════════════ */
    {
      id: 'bodyComposition',
      label: 'Body composition',
      status: 'active',
      sensitive: true,
      provenanceAllowed: ['self_report', 'device', 'clinician'],
      level: LEVEL.ESTABLISHED,
      /* ESTABLISHED for the association between higher adiposity and
         mortality — the pooled analysis restricted to never-smokers
         without baseline disease and excluded five years of follow-up,
         which removes the confounding rather than adjusting for it.

         NOT established, and separately tiered below: that losing weight
         reduces mortality. The one large randomised trial of lifestyle
         weight loss was null and stopped for futility. This distinction
         is the single most important thing in this entry, because it is
         the one a wellness app would get wrong. */
      levelReasoning: 'Nearly 4 million never-smokers free of baseline disease with a five-year lag exclusion, 385,879 deaths, monotonic dose-response, replicated independently, direction supported by Mendelian randomisation. The confounding structure was removed by design rather than assumed away.',
      causalSupport: {
        designs: ['pooled-analysis-of-cohorts', 'mendelian-randomisation', 'randomised-controlled-trial'],
        randomisedMortalityTrial: false,
        mendelianRandomisation: true,
        causalLanguagePermitted: false
        /* Deliberately false despite the ESTABLISHED tier. The Mendelian
           randomisation estimate is directionally supportive but not
           statistically significant, so "associated with" remains the
           honest verb even here. Tier and verb are separate decisions. */
      },
      guidelineIds: ['lancet-obesity-commission-2025', 'nice-ng246-2026'],
      /* wade-mr-bmi and sperrin-2016 were in the bibliography and cited by
         nothing. The factor asserted mendelianRandomisation: true in its
         metadata while listing no genetic study at all, and its stated
         reasoning leaned on an obesity-paradox argument whose source was
         likewise absent. Both are listed now — the genetic one stays
         'partial', so it supports the direction and prints no figure. */
      sourceIds: ['global-bmi-2016', 'wade-mr-bmi', 'sperrin-2016', 'patel-2025-whtr', 'lookahead-2013', 'baena-2018', 'alharbi-2021', 'hodge-2020', 'select-2023', 'deanfield-2025-select-mediation'],
      caveatIds: ['observational', 'reverseCausation', 'measurementIndeterminate', 'selfReport', 'populationNotPerson', 'contradictedByTrial'],
      approvedClaims: [
        {
          id: 'bodyComposition.mortality',
          text: 'In a pooled analysis of nearly 4 million people who had never smoked and had no known illness at the start, each 5 kg/m² of body mass index above 25 was associated with a 31% higher rate of death from any cause (HR 1.31, 95% CI 1.29 to 1.33). The lowest mortality was in the range 20 to 25.',
          sourceIds: ['global-bmi-2016'],
          requiresCaveatIds: ['observational', 'populationNotPerson']
        },
        {
          id: 'bodyComposition.notADiagnosis',
          text: 'Body mass index is a screening measure, not a diagnosis. Confirming excess body fat needs a waist measurement or a direct measurement of body fat, and a clinician.',
          sourceIds: ['lancet-obesity-commission-2025'],
          requiresCaveatIds: []
        },
        {
          id: 'bodyComposition.selfReportLimit',
          text: 'Self-reported height and weight are systematically a little flattering, and the gap widens the higher the true figure. A number close to any category boundary could sit on either side of it.',
          sourceIds: ['hodge-2020'],
          requiresCaveatIds: ['measurementIndeterminate', 'selfReport']
        },
        {
          id: 'bodyComposition.waist',
          text: 'Waist-to-height ratio above 0.5 is associated with higher mortality, and UK guidance suggests keeping your waist under half your height. In the largest direct comparison it predicted at a similar magnitude to body mass index, not a better one.',
          sourceIds: ['nice-ng246-2026', 'patel-2025-whtr'],
          requiresCaveatIds: ['observational']
        },
        {
          id: 'bodyComposition.ethnicity',
          text: 'For people of South Asian, Chinese, other Asian, Middle Eastern, Black African or African-Caribbean background, UK guidance uses a lower threshold of 27.5 rather than 30.',
          sourceIds: ['nice-ng246-2026'],
          requiresCaveatIds: []
        },
        {
          id: 'bodyComposition.weightLossTrial',
          text: 'The largest randomised trial of intensive lifestyle weight loss, in people with type 2 diabetes, did not reduce cardiovascular events over nearly ten years (HR 0.95, 95% CI 0.83 to 1.09) and was stopped early for futility.',
          sourceIds: ['lookahead-2013'],
          requiresCaveatIds: ['contradictedByTrial']
        },
        {
          id: 'bodyComposition.unintentionalLoss',
          text: 'Weight loss that was not intended is associated with a higher risk of death, not a lower one (RR 1.38, 95% CI 1.23 to 1.53), and more strongly so after 65. Most studies of weight change never separated the two, so losing weight is not on its own good news or bad news.',
          sourceIds: ['baena-2018', 'alharbi-2021'],
          requiresCaveatIds: ['reverseCausation', 'populationNotPerson']
        }
      ],
      prohibitedClaims: [
        { text: 'You have obesity.', reason: 'Finite has a number a person typed. Both the Lancet Commission and NICE require more than body mass index to say this.' },
        { text: 'Your BMI of 31 means you have a disease.', reason: 'Directly contrary to the Commission’s position that body mass index is a population-level surrogate, not an individual measure of health.' },
        { text: 'Losing weight will reduce your risk of heart attack.', reason: 'Look AHEAD was null and stopped for futility. Not supported for lifestyle weight loss.' },
        { text: 'Semaglutide trials prove that losing weight prevents heart attacks.', reason: 'About two-thirds of the SELECT benefit was independent of weight change. The trial supports the drug in that population, not the weight loss.' },
        { text: 'Being overweight is protective.', reason: 'An artefact of smoking and reverse causation. In analyses that remove both, the hazard ratio is above 1.' },
        { text: 'Well done on losing weight.', reason: 'Unconditional congratulation on reported weight loss. Unintentional loss carries higher mortality, and the app cannot tell which this is without asking.' },
        { text: 'Waist-to-height ratio is a better predictor than BMI.', reason: 'The largest head-to-head found them similar.' }
      ],
      reviewedAt: REVIEWED_AT,
      reviewDueAt: REVIEW_DUE_AT
    }
  ];

  /* ── lookups ──────────────────────────────────────────────────────── */

  var BY_ID = FACTORS.reduce(function (a, f) { a[f.id] = f; return a; }, {});

  function factor(id) { return BY_ID[id] || null; }

  function activeFactors() {
    return FACTORS.filter(function (f) { return f.status === 'active'; });
  }

  function allApprovedClaims() {
    return FACTORS.reduce(function (acc, f) {
      f.approvedClaims.forEach(function (c) {
        acc.push({ factorId: f.id, factorLevel: f.level, claim: c });
      });
      return acc;
    }, []);
  }

  function claim(claimId) {
    var found = null;
    allApprovedClaims().forEach(function (entry) {
      if (entry.claim.id === claimId) found = entry;
    });
    return found;
  }

  /* Every source a factor leans on, guideline and study alike. */
  function sourceIdsFor(factorId) {
    var f = factor(factorId);
    if (!f) return [];
    var ids = (f.guidelineIds || []).concat(f.sourceIds || []);
    f.approvedClaims.forEach(function (c) {
      (c.sourceIds || []).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
    });
    return ids;
  }

  function caveat(id) { return CAVEATS[id] || null; }

  /* An entry past its review date is stale. Callers disclose the age or
     withdraw the entry; they do not present it as freshly checked. */
  function isStale(factorId, asOfISO) {
    var f = factor(factorId);
    if (!f) return true;
    var asOf = asOfISO || new Date().toISOString().slice(0, 10);
    return asOf > f.reviewDueAt;
  }

  return {
    REGISTRY_VERSION: REGISTRY_VERSION,
    REVIEWED_AT: REVIEWED_AT,
    REVIEW_DUE_AT: REVIEW_DUE_AT,
    LEVEL: LEVEL,
    LEVEL_ORDER: LEVEL_ORDER,
    LEVEL_LANGUAGE: LEVEL_LANGUAGE,
    PROVENANCE: PROVENANCE,
    CAVEATS: CAVEATS,
    PROHIBITED_PATTERNS: PROHIBITED_PATTERNS,
    factors: FACTORS,
    factor: factor,
    activeFactors: activeFactors,
    allApprovedClaims: allApprovedClaims,
    claim: claim,
    sourceIdsFor: sourceIdsFor,
    caveat: caveat,
    isStale: isStale,
    sources: SOURCES
  };
});
