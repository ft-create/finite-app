/* ══════════════════════════════════════════════════════════════════════
   FINITE — MODIFIABLE HEALTH INFLUENCES
   Source registry.

   Every health statement Finite is permitted to show is traceable to a
   record in this file. Nothing here is written from recall: each entry
   was retrieved live on the `checkedAt` date, and where retrieval failed
   the record says so in `verification` rather than being quietly filled
   in from memory. A record marked 'partial' or 'unverified' may still be
   cited for its existence, but its numbers must not be rendered — see
   claims.js, which enforces that.

   This file contains bibliography only. It states no health claims and
   makes no inference. Claims live in evidence.js; rendering lives in
   claims.js. The separation is deliberate: a source can be updated
   without touching a claim, and a claim cannot be written without
   naming a source.

   §102 (verify current guidelines before activation) and §111 (every
   active factor carries a source) are satisfied here.

   Loaded as a plain script for the browser and require()d by the tests.
   ══════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  root.FiniteSources = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var REGISTRY_VERSION = '1.0.0';
  var REVIEWED_AT = '2026-08-16';

  /* Retrieval outcome vocabulary.

     There are four of these rather than two because "I could not open
     the publisher's page" covers several genuinely different situations,
     and collapsing them either blocks good claims or waves through weak
     ones. The line that matters is the last one: which of these permit a
     NUMBER to be shown to a person.

     verified     — the primary document was read directly.
     mirror       — the full text was read, but via an alternate host
                    (an official bookshelf, an institutional repository,
                    an author's open-access copy). Same words, different
                    server.
     corroborated — the primary text was unreachable, but the figure was
                    confirmed across two or more independent authoritative
                    summaries. Weaker than reading it, stronger than
                    trusting one press release.
     partial      — citation, design and date confirmed, but the figures
                    came from a single secondary route. The study may be
                    NAMED; its numbers may not be printed.
     unverified   — the document exists and nothing was extracted from it.
                    It may be listed as further reading. Nothing may be
                    claimed from it.

     Numbers render for verified, mirror and corroborated. Not for the
     other two. That rule is enforced in claims.js, not left to judgement
     at the call site.

     Access failures during the 2026-08-16 review, recorded so the next
     reviewer does not repeat them: PubMed and PMC CAPTCHA-walled;
     thelancet.com, nejm.org, sciencedirect.com, wiley.com,
     ahajournals.org and jsad.com returned 403; cochranelibrary.com 412;
     acpjournals.org and LWW paywalled; europepmc.org robots-disallowed. */

  var DESIGN = {
    GUIDELINE: 'guideline',
    CONSENSUS: 'consensus-statement',
    RCT: 'randomised-controlled-trial',
    COHORT: 'prospective-cohort',
    POOLED_COHORT: 'pooled-analysis-of-cohorts',
    META_COHORT: 'meta-analysis-of-cohorts',
    META_RCT: 'meta-analysis-of-randomised-trials',
    UMBRELLA: 'umbrella-review',
    MR: 'mendelian-randomisation',
    EXPERT_REVIEW: 'expert-committee-review'
  };

  /* ── guidelines ───────────────────────────────────────────────────── */

  var GUIDELINES = [
    {
      id: 'who-pa-2020',
      design: DESIGN.GUIDELINE,
      body: 'World Health Organization',
      title: 'WHO guidelines on physical activity and sedentary behaviour',
      year: 2020,
      published: '2020-11-25',
      url: 'https://www.who.int/publications/i/item/9789240015128',
      currency: 'current',
      /* Checked explicitly: no successor guideline, no supersession
         notice. The WHO Global Action Plan on Physical Activity
         2018-2030 is a policy plan, not a revision of these
         recommendations, and must not be described as one. */
      recommendation: {
        aerobicModerateMinPerWeek: [150, 300],
        aerobicVigorousMinPerWeek: [75, 150],
        strengtheningDaysPerWeek: 2,
        sedentary: 'Limit sedentary time; replace with activity of any intensity.',
        olderAdults: 'Ages 65+: additionally, multicomponent activity emphasising functional balance and strength on 3 or more days per week.'
      },
      /* WHO grades its own certainty as Moderate on every one of these.
         "Strong recommendation" is a statement about the benefit-harm
         balance, not about the evidence being certain. Finite must not
         present these as certainties. */
      gradeCertainty: 'moderate',
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'who-tobacco-2024',
      design: DESIGN.GUIDELINE,
      body: 'World Health Organization',
      title: 'WHO clinical treatment guideline for tobacco cessation in adults',
      year: 2024,
      published: '2024-07-02',
      url: 'https://iris.who.int/handle/10665/377825',
      currency: 'current',
      recommendation: {
        pharmacotherapy: ['varenicline', 'nicotine replacement therapy', 'bupropion', 'cytisine'],
        behavioural: 'Brief advice of 30 seconds to 3 minutes delivered routinely in healthcare settings; intensive counselling for those interested.',
        combination: 'Pharmacotherapy combined with behavioural support increases success rates.'
      },
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'uspstf-tobacco-2021',
      design: DESIGN.GUIDELINE,
      body: 'US Preventive Services Task Force',
      title: 'Tobacco Smoking Cessation in Adults, Including Pregnant Persons: Interventions',
      year: 2021,
      published: '2021-01-19',
      url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/tobacco-use-in-adults-and-pregnant-women-counseling-and-interventions',
      /* Operative, but the Task Force published a Final Research Plan on
         2025-07-17 and the topic is flagged "being updated". Finite must
         say so wherever this is cited: an unqualified citation of a
         guideline known to be under revision reads as more settled than
         it is. See eCigarettesInScope below — the first pass guessed the
         e-cigarette Grade I would move, and that guess was wrong. */
      currency: 'current-under-revision',
      revisionNote: 'Final Research Plan issued 2025-07-17. Checked again 2026-08-16 on the Task Force\'s own site: the update sits at "Developing the Draft Recommendation Statement". No draft recommendation, no draft evidence review, no open comment period. The 2021 statement is operative.',
      /* A correction to the first pass, which flagged the e-cigarette
         Grade I as the element most likely to move. It is not moving.
         The Final Research Plan scopes e-cigarettes OUT of the review
         entirely — along with nicotine pouches and cytisinicline — by
         restricting eligible interventions to therapies the FDA has
         approved for cessation. The Grade I stands and is not under
         review, so it must not be presented as pending. */
      eCigarettesInScope: false,
      scopeNote: 'The forthcoming statement excludes e-cigarettes, nicotine pouches and cytisinicline by design, not for want of evidence. The topic has also been renamed from "Tobacco Smoking Cessation" to "Tobacco Cessation", broadening it beyond combustibles; pregnant people remain in all three key questions despite leaving the title.',
      recommendation: {
        nonPregnantAdults: 'Grade A — behavioural interventions and FDA-approved pharmacotherapy.',
        pregnantPersons: 'Grade A — behavioural interventions.',
        pharmacotherapyInPregnancy: 'Grade I — insufficient evidence.',
        eCigarettes: 'Grade I — insufficient evidence.'
      },
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'aasm-srs-sleep-2015',
      design: DESIGN.CONSENSUS,
      body: 'American Academy of Sleep Medicine and Sleep Research Society',
      title: 'Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement',
      year: 2015,
      url: 'https://aasm.org/resources/pdf/adultsleepdurationconsensus.pdf',
      currency: 'current',
      /* Eleven years without revision. Checked against the full AASM
         position-statement index: post-2015 statements cover sleepiness,
         permanent standard time, telehealth, CPAP, opioids and school
         start times. None revises the duration consensus. */
      recommendation: {
        adultHoursPerNight: 'Seven or more hours per night on a regular basis, ages 18-60.',
        upperBound: 'None set. The panel stated it is uncertain whether sleeping more than 9 hours is associated with health risk.'
      },
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'nsf-regularity-2023',
      design: DESIGN.CONSENSUS,
      body: 'National Sleep Foundation',
      title: 'The importance of sleep regularity: a consensus statement of the National Sleep Foundation sleep timing and variability panel',
      authors: 'Sletten TL, Weaver MD, Foster RG, et al.',
      year: 2023,
      journal: 'Sleep Health 9(6):801-820',
      url: 'https://www.thensf.org/sleep-schedules-sleep-timing-guideline/',
      currency: 'current',
      recommendation: {
        regularity: 'Consistency of sleep onset and offset timing is important for health, safety and performance.',
        numericTarget: null
      },
      /* The absence of a numeric target is the operative fact. Finite may
         not invent one, and may not imply that a regularity guideline
         with a threshold exists. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'aha-sleep-2025',
      design: DESIGN.CONSENSUS,
      body: 'American Heart Association',
      title: 'Multidimensional Sleep Health: Definitions and Implications for Cardiometabolic Health',
      year: 2025,
      published: '2025-04-14',
      journal: 'Circulation: Cardiovascular Quality and Outcomes',
      url: 'https://www.ahajournals.org/doi/10.1161/HCQ.0000000000000139',
      currency: 'current',
      recommendation: {
        dimensions: ['duration', 'quality', 'continuity', 'timing', 'satisfaction', 'regularity', 'daytime function', 'architecture'],
        numericTarget: null,
        note: 'Documents associations and calls for research. Duration alone remains in Life’s Essential 8 scoring because the other components lack validated research.'
      },
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'dga-2025-2030',
      design: DESIGN.GUIDELINE,
      body: 'US Department of Health and Human Services and US Department of Agriculture',
      title: 'Dietary Guidelines for Americans, 2025-2030',
      year: 2026,
      published: '2026-01',
      url: 'https://www.dietaryguidelines.gov/',
      currency: 'current',
      /* This edition supersedes 2020-2025. Two things to carry forward:
         the numeric alcohol limits that stood since 1990 were removed,
         and the government's own web estate is internally inconsistent —
         dietaryguidelines.gov/alcohol/info was still displaying the
         superseded limits on the review date. Finite cites the published
         guideline, not the stale page. */
      supersedes: ['dga-2020-2025'],
      recommendation: {
        saturatedFat: 'Should not exceed 10% of total daily calories.',
        addedSugars: 'No amount of added sugars or non-nutritive sweeteners is recommended; operational target of 10 g or less per meal.',
        sodiumMgPerDay: 2300,
        proteinGPerKg: [1.2, 1.6],
        alcohol: 'Consume less alcohol for better overall health. No numeric limit is given.'
      },
      /* Recorded because it bears on how much weight Finite gives this
         edition, and because a reader deserves to know: the supplemental
         scientific analysis bypassed the standard advisory-committee
         process, and academic commentary has noted an internal
         contradiction between the saturated-fat text and the accompanying
         graphic. Finite reports the guideline as the guideline; it does
         not adjudicate the dispute. */
      contestedNote: 'Process criticism published by Harvard T.H. Chan School of Public Health (2026-01-09) and the Academy of Nutrition and Dietetics. The alcohol section does not mention cancer, in tension with the 2025 Surgeon General advisory from the same department.',
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'who-sodium-2012',
      design: DESIGN.GUIDELINE,
      body: 'World Health Organization',
      title: 'Guideline: sodium intake for adults and children',
      year: 2012,
      url: 'https://www.who.int/news-room/fact-sheets/detail/sodium-reduction',
      currency: 'current',
      recommendation: { sodiumMgPerDay: 2000, saltGPerDay: 5 },
      /* WHO says under 2,000 mg; the US says under 2,300 mg. Finite shows
         both. Presenting either alone as "the" sodium guideline is a
         misrepresentation of the state of guidance. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'Fact sheet last updated 2026-05-11, still citing this figure.' }
    },
    {
      id: 'who-fats-2023',
      design: DESIGN.GUIDELINE,
      body: 'World Health Organization',
      title: 'Saturated fatty acid and trans-fatty acid intake for adults and children: WHO guideline',
      year: 2023,
      published: '2023-07-17',
      url: 'https://www.who.int/publications/i/item/9789240073630',
      currency: 'current',
      recommendation: { saturatedFatPctEnergy: 10, totalFatPctEnergy: 30, transFatPctEnergy: 1 },
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'who-sugars-2015',
      design: DESIGN.GUIDELINE,
      body: 'World Health Organization',
      title: 'Guideline: Sugars intake for adults and children',
      year: 2015,
      url: 'https://www.ncbi.nlm.nih.gov/books/NBK285525/',
      currency: 'current',
      recommendation: { freeSugarsPctEnergyStrong: 10, freeSugarsPctEnergyConditional: 5 },
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'Not revised since 2015.' }
    },
    {
      id: 'who-alcohol-2023',
      design: DESIGN.GUIDELINE,
      body: 'World Health Organization',
      title: 'No level of alcohol consumption is safe for our health',
      year: 2023,
      published: '2023-01-04',
      url: 'https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health',
      currency: 'current',
      recommendation: { safeThreshold: null, note: 'Risk starts from the first drop. Ethanol is an IARC Group 1 carcinogen.' },
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'sg-alcohol-2025',
      design: DESIGN.GUIDELINE,
      body: 'Office of the US Surgeon General',
      title: 'Surgeon General’s Advisory on Alcohol and Cancer Risk',
      year: 2025,
      url: 'https://www.hhs.gov/surgeongeneral/reports-and-publications/alcohol-cancer/index.html',
      currency: 'current',
      recommendation: {
        cancersLinked: 7,
        note: 'Risk for breast, mouth and throat cancers may begin to increase around one or fewer drinks per day.'
      },
      /* Still published, no rescission notice. Its warning-label
         recommendation requires Congress and has not been enacted. The
         document's own citation year, the HHS "issued" metadata and the
         public release date disagree; cite it by name and year, never by
         a precise date. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'Issue date ambiguous across HHS metadata; cite by name and year only.' }
    },
    {
      id: 'ccsa-alcohol-2023',
      design: DESIGN.GUIDELINE,
      body: 'Canadian Centre on Substance Use and Addiction',
      title: 'Canada’s Guidance on Alcohol and Health',
      year: 2023,
      url: 'https://www.ccsa.ca/en/guidance-tools-resources/substance-use-and-addiction/alcohol/canadas-guidance-alcohol-and-health',
      currency: 'current-not-adopted-by-government',
      recommendation: {
        continuum: '0 drinks/week best; 1-2/week low risk; 3-6/week moderate; 7+/week increasingly high. No more than 2 on any single occasion.'
      },
      /* Canada holds two contradictory positions. Health Canada's own
         page still carried the superseded 2011 limits (10/week for women,
         15/week for men) on the review date. Finite shows the
         contradiction rather than choosing a side. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'uk-cmo-alcohol-2016',
      design: DESIGN.GUIDELINE,
      body: 'UK Chief Medical Officers',
      title: 'UK Chief Medical Officers’ Low Risk Drinking Guidelines',
      year: 2016,
      published: '2016-08',
      url: 'https://assets.publishing.service.gov.uk/media/5a80b7ed40f0b623026951db/UK_CMOs__report.pdf',
      currency: 'current',
      recommendation: { unitsPerWeek: 14, note: 'Both sexes, spread over three or more days. Framed as low-risk, not no-risk.' },
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'Not revised since 2016.' }
    },
    {
      id: 'lancet-obesity-commission-2025',
      design: DESIGN.EXPERT_REVIEW,
      body: 'Lancet Diabetes & Endocrinology Commission',
      authors: 'Rubino F, et al.',
      title: 'Definition and diagnostic criteria of clinical obesity',
      year: 2025,
      published: '2025-01-14',
      journal: 'The Lancet Diabetes & Endocrinology',
      url: 'https://www.thelancet.com/journals/landia/article/PIIS2213-8587(24)00316-4/fulltext',
      currency: 'published-contested',
      recommendation: {
        bmiRole: 'BMI should be used only as a surrogate measure of health risk at a population level, for epidemiological studies, or for screening, rather than as an individual measure of health.',
        confirmation: 'Excess adiposity should be confirmed by direct body-fat measurement or at least one anthropometric criterion, using cutoffs appropriate to age, sex and ethnicity.'
      },
      /* Directly load-bearing for Finite: this is the authority for
         refusing to call a self-entered BMI a diagnosis. Note that it is
         contested — WHO has not adopted it, and the Endocrine Society
         formally opposed it in April 2026. Finite cites it for the BMI
         position, which is not the contested part. */
      contestedNote: 'WHO has not adopted this framing (fact sheet of 2025-12-08 retains BMI 30 cutoff). The Endocrine Society published formal opposition on 2026-04-02.',
      verification: { status: 'mirror', checkedAt: REVIEWED_AT, note: 'thelancet.com returned 403; the full text was read from an institutional mirror and the quoted positions cross-checked against the launch press release. No numeric effect sizes are cited from it in any case.' }
    },
    {
      id: 'nice-ng246-2026',
      design: DESIGN.GUIDELINE,
      body: 'National Institute for Health and Care Excellence (UK)',
      title: 'Overweight and obesity management (NG246)',
      year: 2026,
      published: '2026-01-08',
      url: 'https://www.nice.org.uk/guidance/ng246',
      currency: 'current',
      supersedes: ['nice-cg189'],
      recommendation: {
        waistToHeightRatio: 'For adults with BMI under 35: below 0.5 healthy; 0.5 to 0.59 increased risk; 0.6 or above high risk.',
        ethnicityAdjusted: 'For South Asian, Chinese, other Asian, Middle Eastern, Black African and African-Caribbean backgrounds: overweight 23 to 27.4, obesity 27.5 or above.'
      },
      verification: { status: 'mirror', checkedAt: REVIEWED_AT, note: 'nice.org.uk returned 403; the full guideline text was read from the NCBI Bookshelf mirror. Same document, different host.' }
    }
  ];

  /* ── studies ──────────────────────────────────────────────────────── */

  var STUDIES = [
    /* movement */
    {
      id: 'ekelund-2019',
      design: DESIGN.META_COHORT,
      authors: 'Ekelund U, et al.',
      year: 2019,
      title: 'Dose-response associations between accelerometry measured physical activity and sedentary time and all cause mortality',
      journal: 'BMJ 366:l4570',
      url: 'https://www.bmj.com/content/366/bmj.l4570',
      participants: 36383,
      followUpYears: 5.8,
      /* Device-measured exposure, which removes self-report error. But
         5.8 years is short, and short follow-up amplifies reverse
         causation — the Q4 hazard ratio of 0.27 is not a credible causal
         magnitude. Finite does not render this study's headline number. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'garcia-2023',
      design: DESIGN.META_COHORT,
      authors: 'Garcia L, Pearce M, Abbas A, et al.',
      year: 2023,
      title: 'Non-occupational physical activity and risk of cardiovascular disease, cancer and mortality outcomes: a dose-response meta-analysis of large prospective studies',
      journal: 'British Journal of Sports Medicine 57(15):979-989',
      url: 'https://bjsm.bmj.com/content/57/15/979',
      participants: 30000000,
      cohorts: 94,
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'DOI carries a 2020 online-first stub; final publication year is 2023.' }
    },
    {
      id: 'ding-2025',
      design: DESIGN.META_COHORT,
      authors: 'Ding D, et al.',
      year: 2025,
      published: '2025-07-23',
      title: 'Daily steps and health outcomes in adults: a systematic review and dose-response meta-analysis',
      journal: 'The Lancet Public Health',
      url: 'https://www.thelancet.com/journals/lanpub/article/PIIS2468-2667(25)00164-1/fulltext',
      /* Recorded as superseding Paluch on the first pass. It does not.
         Ding cites Paluch and positions itself as broader, not corrective,
         and Ding's own stated limitation is the lack of age-specific
         analysis — which is the one thing Paluch still uniquely provides.
         Both stay, with different jobs. */
      reference: '2,000 steps/day, described by the authors as the lower bound of the normal range for older adults.',
      verification: { status: 'mirror', checkedAt: '2026-08-16', note: 'thelancet.com and ScienceDirect returned 403 throughout. The published CC BY-NC PDF was read in full from an alternate host and matched exactly against the publisher-deposited abstract on an independent index. Figures are usable.' }
    },

    {
      id: 'paluch-2022',
      design: DESIGN.META_COHORT,
      authors: 'Paluch AE, Bajpai S, Bassett DR, et al.',
      year: 2022,
      title: 'Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts',
      journal: 'The Lancet Public Health 7:e219-e228',
      url: 'https://discovery.ucl.ac.uk/id/eprint/10170017/1/1-s2.0-S2468266721003029-main.pdf',
      participants: 47471,
      deaths: 3013,
      followUpYears: 7.1,
      /* Kept alongside Ding 2025 rather than retired by it. This is the
         only source in the set with an age-stratified plateau, which is
         precisely what Ding lists as its own limitation. */
      verification: { status: 'mirror', checkedAt: '2026-08-16', note: 'Read in full from the UCL Discovery institutional repository.' }
    },

    /* tobacco */
    {
      id: 'cho-2024',
      design: DESIGN.POOLED_COHORT,
      authors: 'Cho ER, Brill IK, Gram IT, Brown PE, Jha P',
      year: 2024,
      published: '2024-02-08',
      title: 'Smoking Cessation and Short- and Longer-Term Mortality',
      journal: 'NEJM Evidence',
      url: 'https://evidence.nejm.org/doi/full/10.1056/EVIDoa2300272',
      openAccessCopy: 'https://www.cghr.org/wordpress/wp-content/uploads/Cho-et-al.-Smoking-Cessation.-NEJM-Feb-2024.pdf',
      participants: 1480000,
      deaths: 122697,
      followUpYearsMean: 14.8,
      /* Two things that are routinely mis-cited and are enforced against
         in the tests: the confidence intervals are 99%, not 95%; and the
         age-stratified figures are the percentage of EXCESS risk avoided
         by quitting, which is a different quantity from a hazard ratio
         and must never be rendered as one. */
      ciLevel: 99,
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'Citation confirmed exactly as supplied in the brief. Read from the open-access author copy.' }
    },
    {
      id: 'vie-2019',
      design: DESIGN.MR,
      authors: 'Vie GÅ, Wootton RE, Bjørngaard JH, et al.',
      year: 2019,
      title: 'The effect of smoking intensity on all-cause and cause-specific mortality — a Mendelian randomization analysis',
      journal: 'International Journal of Epidemiology 48(5):1438-1446',
      url: 'https://academic.oup.com/ije/article/48/5/1438/5487405',
      participants: 393122,
      instrument: 'rs1051730 in the CHRNA5-A3-B4 cluster, in perfect linkage disequilibrium with rs16969968.',
      /* The first review looked for smoking Mendelian randomisation
         through four access routes and came away with nothing, so the
         factor was tiered ESTABLISHED without it. It is here now.

         Read this one precisely or not at all. The effect is per EFFECT
         ALLELE among ever-smokers — it is not per cigarette, and it is
         not smoker versus non-smoker. The instrument indexes smoking
         heaviness among people who already smoke, so it says nothing
         about initiation, duration or cessation, and the authors state
         plainly that a full instrumental-variable estimate per cigarette
         was not possible. The magnitude is small for that reason, and
         quoting it as "the causal effect of smoking" would understate
         the exposure by an order of magnitude.

         No F-statistic or R-squared is reported. Recorded as not
         reported by the authors rather than imputed. */
      instrumentStrengthReported: false,
      verification: { status: 'verified', checkedAt: '2026-08-16', note: 'Publisher full text read directly, and the limitations cross-checked against the author accepted manuscript in the University of Bristol repository.' }
    },
    {
      id: 'joshy-2025',
      design: DESIGN.COHORT,
      authors: 'Joshy G, Soga K, Thurber KA, ... Banks E',
      year: 2025,
      title: 'Relationship of tobacco smoking to cause-specific mortality: contemporary estimates from Australia',
      journal: 'BMC Medicine 23(1):115',
      url: 'https://link.springer.com/article/10.1186/s12916-025-03883-9',
      participants: 178169,
      deaths: 13608,
      supersedes: ['banks-2015'],
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'First author is Joshy, not Banks. Banks is senior author. A first-author error here is a citation error, not a formatting one.' }
    },
    {
      id: 'lindson-2025',
      design: DESIGN.META_RCT,
      authors: 'Lindson N, Livingstone-Banks J, Butler AR, et al.',
      year: 2025,
      published: '2025-11-10',
      title: 'Electronic cigarettes for smoking cessation',
      journal: 'Cochrane Database of Systematic Reviews, Issue 11, CD010216 (pub10)',
      url: 'https://www.cochranelibrary.com/cdsr/doi/10.1002/14651858.CD010216.pub10/full',
      trials: 49,
      participants: 29044,
      supersedes: ['lindson-cochrane-pub8'],
      verification: { status: 'mirror', checkedAt: REVIEWED_AT, note: 'Full text returned 412; figures read from Cochrane’s own official plain-language summary of this review, which carries the same numbers and GRADE ratings.' }
    },
    {
      id: 'zhang-2026-lhs',
      design: DESIGN.RCT,
      authors: 'Zhang J, Connett J, Small D',
      year: 2026,
      title: 'The effects of a smoking cessation intervention on mortality after a 32.5-year follow-up period: a randomized clinical trial',
      journal: 'American Journal of Epidemiology 195(4):975-979',
      url: 'https://academic.oup.com/aje/article-abstract/195/4/975/8306442',
      participants: 5279,
      followUpYears: 32.5,
      /* The most important single record in this file. The well-known
         14.5-year Lung Health Study result was a significant all-cause
         mortality benefit for the intervention arm. At 32.5 years the
         all-cause result is null. Any copy asserting that a randomised
         trial proved cessation reduces all-cause death is out of date.

         Read it precisely: this is an intention-to-treat test of a
         cessation PROGRAMME, not of quitting. Usual-care participants
         quit on their own over three decades, which erodes the contrast.
         That is an explanation, not an escape hatch. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },

    /* sleep */
    {
      id: 'windred-2024',
      design: DESIGN.COHORT,
      authors: 'Windred DP, et al.',
      year: 2024,
      title: 'Sleep regularity is a stronger predictor of mortality risk than sleep duration: A prospective cohort study',
      journal: 'SLEEP 47(1):zsad253',
      url: 'https://academic.oup.com/sleep/article/47/1/zsad253/7280269',
      participants: 60977,
      followUpYears: 6.3,
      cohortOverlapWith: ['cribb-2023'],
      /* The paper's title is a claim about relative predictive strength
         from a single cohort with no causal design. Finite does not
         repeat the title as a finding. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'cribb-2023',
      design: DESIGN.COHORT,
      authors: 'Cribb L, et al.',
      year: 2023,
      title: 'Sleep regularity and mortality: a prospective analysis in the UK Biobank',
      journal: 'eLife 12:88359',
      url: 'https://elifesciences.org/articles/88359',
      participants: 88975,
      followUpYears: 7.1,
      cohortOverlapWith: ['windred-2024'],
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'ungvari-2025',
      design: DESIGN.META_COHORT,
      authors: 'Ungvari Z, et al.',
      year: 2025,
      title: 'Imbalanced sleep increases mortality risk: a meta-analysis',
      journal: 'GeroScience',
      url: 'https://link.springer.com/article/10.1007/s11357-025-01592-y',
      studies: 79,
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'daghlas-2019',
      design: DESIGN.MR,
      authors: 'Daghlas I, et al.',
      year: 2019,
      title: 'Sleep Duration and Myocardial Infarction',
      journal: 'Journal of the American College of Cardiology 74(10)',
      url: 'https://www.jacc.org/doi/10.1016/j.jacc.2019.07.022',
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'The only causal-inference design in the sleep set. Applies to short sleep and coronary events; does not extend to long sleep or to regularity.' }
    },

    /* nutrition */
    {
      id: 'howard-2006-whi',
      design: DESIGN.RCT,
      authors: 'Howard BV, et al.',
      year: 2006,
      title: 'Low-Fat Dietary Pattern and Risk of Cardiovascular Disease: The Women’s Health Initiative Randomized Controlled Dietary Modification Trial',
      journal: 'JAMA 295(6):655-666',
      url: 'https://jamanetwork.com/journals/jama/fullarticle/202339',
      participants: 48835,
      followUpYears: 8.1,
      /* The strongest available null. Large, long, guideline-endorsed
         pattern change, no cardiovascular benefit. Any Finite claim that
         changing diet lowers cardiovascular risk has to survive it, and
         the honest thing is to show it rather than omit it. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'neal-2021-ssass',
      design: DESIGN.RCT,
      authors: 'Neal B, et al.',
      year: 2021,
      title: 'Effect of Salt Substitution on Cardiovascular Events and Death',
      journal: 'New England Journal of Medicine 385:1067-1077',
      url: 'https://www.nejm.org/doi/full/10.1056/NEJMoa2105675',
      participants: 20995,
      followUpYears: 4.74,
      /* The best hard-outcome dietary trial that exists. Also narrow:
         one substitution, in high-risk rural Chinese villagers with prior
         stroke or uncontrolled hypertension. Generalising it to a
         low-risk app user is an extrapolation, and Finite says so. */
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'nejm.org returned 403; effect sizes came from the American College of Cardiology trial summary alone. One secondary route is not enough to print the figure — the trial may be named, its numbers may not.' }
    },
    {
      id: 'shan-2023',
      design: DESIGN.COHORT,
      authors: 'Shan Z, et al.',
      year: 2023,
      title: 'Healthy Eating Patterns and Risk of Total and Cause-Specific Mortality',
      journal: 'JAMA Internal Medicine 183(2):142-153',
      url: 'https://jamanetwork.com/journals/jamainternalmedicine/fullarticle/2800411',
      participants: 119315,
      followUpYears: 36,
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'lane-2024-upf',
      design: DESIGN.UMBRELLA,
      authors: 'Lane MM, et al.',
      year: 2024,
      title: 'Ultra-processed food exposure and adverse health outcomes: umbrella review of epidemiological meta-analyses',
      journal: 'BMJ 384:e077310',
      url: 'https://www.bmj.com/content/384/bmj-2023-077310',
      /* Graded low and very low by its own authors. The point estimates
         are widely quoted without the grade, which is how a very-low
         certainty finding becomes a headline. Finite renders the grade
         with the number or renders neither. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'estruch-2018-predimed',
      design: DESIGN.RCT,
      authors: 'Estruch R, et al.',
      year: 2018,
      title: 'Primary Prevention of Cardiovascular Disease with a Mediterranean Diet Supplemented with Extra-Virgin Olive Oil or Nuts',
      journal: 'New England Journal of Medicine 378:e34 (retracted and republished from NEJM 2013;368:1279-90)',
      url: 'https://www.nejm.org/doi/full/10.1056/NEJMoa1800389',
      /* Retracted and republished. The republication disclosed enrolment
         of household members without randomisation, allocation of whole
         clinics at one site, and inconsistent randomisation tables at
         another. Describe it as a trial with partially non-randomised
         allocation. Its effect sizes are NOT rendered by Finite: the
         secondary sources disagree about which confidence interval
         belongs to which version, and nobody has opened the 2018 paper. */
      retractionNote: 'Retracted and republished in 2018 following disclosure of allocation defects: enrolment of household members without randomisation, assignment without randomisation at one of eleven sites, and inconsistent use of randomisation tables at another.',
      /* The 2013 and 2018 figures are close enough that secondary sources
         routinely mix them, which is why this record could not be trusted
         on the first pass. Both versions have now been read separately.

           2018 republication  EVOO 0.69 (0.53-0.91)   nuts 0.72 (0.54-0.95)
           2013 original       EVOO 0.70 (0.54-0.92)   nuts 0.72 (0.54-0.96)

         The nuts arm is the trap: the point estimate is identical and only
         the upper bound moved, 0.96 to 0.95. Anything citing
         "0.72 (0.54-0.96)" as the republished figure is quoting the
         retracted paper. There is a test for exactly that. */
      versionDiscriminator: 'Nuts arm upper CI bound: 0.96 is the retracted 2013 paper, 0.95 is the 2018 republication.',
      verification: { status: 'mirror', checkedAt: '2026-08-16', note: 'nejm.org returned 403 on every path. The published article was read in full from the Universitat de Barcelona institutional repository and matched exactly against the publisher-deposited abstract; the 2013 original was read separately from a second mirror to distinguish the two.' }
    },

    /* alcohol */
    {
      id: 'zhao-2023',
      design: DESIGN.META_COHORT,
      authors: 'Zhao J, et al.',
      year: 2023,
      title: 'Association Between Daily Alcohol Intake and Risk of All-Cause Mortality: A Systematic Review and Meta-analyses',
      journal: 'JAMA Network Open 6(3):e236185',
      url: 'https://jamanetwork.com/journals/jamanetworkopen/fullarticle/2802963',
      studies: 107,
      participants: 4800000,
      /* Its value is not that it proves harm. It is that it measures the
         bias: excluding studies that misclassify former drinkers as
         non-drinkers makes the apparent protection disappear and reverse.
         That is an empirical measurement of sick-quitter bias. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'millwood-2019',
      design: DESIGN.MR,
      authors: 'Millwood IY, et al.',
      year: 2019,
      title: 'Conventional and genetic evidence on alcohol and vascular disease aetiology: a prospective study of 500,000 men and women in China',
      journal: 'The Lancet 393:1831-1842',
      url: 'https://www.thelancet.com/journals/lancet/article/PIIS0140-6736(18)31772-0/fulltext',
      participants: 512000,
      /* The genuinely independent replication: different population,
         different genetic architecture from the UK Biobank studies. The
         conventional analysis in this same cohort showed the familiar
         U-shape; the genetic analysis did not. */
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'thelancet.com 403; magnitudes read from the China Kadoorie Biobank institutional summary. Exact figures require confirmation before rendering.' }
    },
    {
      id: 'biddinger-2022',
      design: DESIGN.MR,
      authors: 'Biddinger KJ, et al.',
      year: 2022,
      title: 'Association of Habitual Alcohol Intake With Risk of Cardiovascular Disease',
      journal: 'JAMA Network Open 5(3):e223849',
      participants: 371463,
      url: 'https://jamanetwork.com/journals/jamanetworkopen/fullarticle/2790520',
      cohortOverlapWith: ['kassaw-2024'],
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'kassaw-2024',
      design: DESIGN.MR,
      authors: 'Kassaw NA, et al.',
      year: 2024,
      title: 'Alcohol consumption and the risk of all-cause and cause-specific mortality: a linear and nonlinear Mendelian randomization study',
      journal: 'International Journal of Epidemiology 53(2):dyae046',
      url: 'https://academic.oup.com/ije/article/53/2/dyae046/7632292',
      participants: 278093,
      cohortOverlapWith: ['biddinger-2022'],
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'nasem-alcohol-2024',
      design: DESIGN.EXPERT_REVIEW,
      body: 'National Academies of Sciences, Engineering, and Medicine',
      year: 2024,
      published: '2024-12',
      title: 'Review of Evidence on Alcohol and Health',
      url: 'https://nap.nationalacademies.org/resource/28582/Highlights_Alcohol_and_Health.pdf',
      /* Held deliberately. NASEM concluded at moderate certainty that
         moderate drinking is associated with lower all-cause mortality —
         the opposite direction from the genetic evidence. Its methods are
         seriously criticised. Finite's job is to represent this as a live
         dispute with a clear direction of travel, not to delete the
         dissent because it is inconvenient. */
      dissentingFinding: true,
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'Only the Highlights PDF was reachable; it explicitly withholds point estimates and confidence intervals. No relative risk may be attributed to NASEM.' }
    },

    /* body composition */
    {
      id: 'global-bmi-2016',
      design: DESIGN.POOLED_COHORT,
      authors: 'Di Angelantonio E, et al. (Global BMI Mortality Collaboration)',
      year: 2016,
      title: 'Body-mass index and all-cause mortality: individual-participant-data meta-analysis of 239 prospective studies',
      journal: 'The Lancet 388(10046):776-786',
      url: 'https://www.thelancet.com/journals/lancet/article/PIIS0140-6736(16)30175-1/fulltext',
      participants: 3951455,
      deaths: 385879,
      /* The design is why this one carries weight: restricted to
         never-smokers with no known chronic disease at baseline, and the
         first five years of follow-up excluded. That is the analysis
         that dissolves the "obesity paradox" — it does not assume the
         confounding away, it removes it. */
      confounderHandling: 'Never-smokers only; no known chronic disease at baseline; first 5 years of follow-up excluded.',
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'wade-mr-bmi',
      design: DESIGN.MR,
      authors: 'Wade KH, Carslake D, Sattar N, Davey Smith G, Timpson NJ',
      year: 2018,
      title: 'BMI and mortality in UK Biobank: revised estimates using Mendelian randomization',
      journal: 'Obesity 26(11):1796-1806',
      url: 'https://doi.org/10.1002/oby.22313',
      /* Directionally supportive, statistically imprecise, and it moves
         the mortality nadir down from about 26 to about 23 — meaning the
         apparent harm of LOW body weight in observational data is
         substantially not causal. Finite cites the direction, not a
         magnitude. */
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'Wiley returned 403; read from the bioRxiv preprint (10.1101/281436). Peer-reviewed figures may differ. No magnitude is rendered from this source.' }
    },
    {
      id: 'patel-2025-whtr',
      design: DESIGN.COHORT,
      authors: 'Patel AV, et al.',
      year: 2025,
      published: '2025-08-13',
      title: 'Waist-to-height ratio and mortality in US adults',
      journal: 'PLOS ONE 20(8):e0328760',
      url: 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0328760',
      participants: 94401,
      deaths: 48323,
      verification: { status: 'verified', checkedAt: REVIEWED_AT, note: 'Largest direct head-to-head. Concludes waist-to-height ratio predicts at a magnitude SIMILAR to BMI, not better than it.' }
    },
    {
      id: 'lookahead-2013',
      design: DESIGN.RCT,
      authors: 'Look AHEAD Research Group',
      year: 2013,
      title: 'Cardiovascular Effects of Intensive Lifestyle Intervention in Type 2 Diabetes',
      journal: 'New England Journal of Medicine 369(2):145-154',
      url: 'https://www.nejm.org/doi/full/10.1056/NEJMoa1212914',
      participants: 5145,
      followUpYears: 9.6,
      /* Stopped early for futility. This is the trial that any claim
         about intentional weight loss and cardiovascular outcomes has to
         answer to. */
      verification: { status: 'corroborated', checkedAt: REVIEWED_AT, note: 'nejm.org returned 403; the hazard ratio was confirmed across two independent institutional abstract records and the American College of Cardiology trial summary.' }
    },
    {
      id: 'select-2023',
      design: DESIGN.RCT,
      authors: 'Lincoff AM, et al.',
      year: 2023,
      title: 'Semaglutide and Cardiovascular Outcomes in Obesity without Diabetes',
      journal: 'New England Journal of Medicine 389(24):2221-2232',
      url: 'https://www.nejm.org/doi/full/10.1056/NEJMoa2307563',
      participants: 17604,
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'nejm.org 403; figures via ACC trial summary.' }
    },
    {
      id: 'deanfield-2025-select-mediation',
      design: DESIGN.RCT,
      authors: 'Deanfield J, Lincoff AM, Kahn SE, et al.',
      year: 2025,
      published: '2025-10-24',
      title: 'Prespecified adiposity analysis of the SELECT trial',
      journal: 'The Lancet',
      url: 'https://www.thelancet.com/journals/lancet/article/PIIS0140-6736(25)01592-3/fulltext',
      /* This is why SELECT does not license "losing weight prevents heart
         attacks". Only about a third of the cardiovascular benefit was
         mediated by reduction in waist circumference; the benefit was not
         related to how much weight participants lost. */
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'thelancet.com 403; mediation result read from TCTMD reporting of the publication.' }
    },
    {
      id: 'baena-2018',
      design: DESIGN.META_COHORT,
      authors: 'Baena CP, et al.',
      year: 2018,
      title: 'Unintentional weight loss and mortality: a systematic review and meta-analysis',
      journal: 'Scientific Reports 8:15447',
      url: 'https://www.nature.com/articles/s41598-018-33563-z',
      studies: 14,
      participants: 178644,
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'alharbi-2021',
      design: DESIGN.META_COHORT,
      authors: 'Alharbi TA, et al.',
      year: 2021,
      title: 'The association of weight change and all-cause mortality in older adults: a systematic review and meta-analysis',
      journal: 'Age and Ageing 50(3):697-704',
      url: 'https://academic.oup.com/ageing/article/50/3/697/6146799',
      /* The finding that shapes Finite's weight-change question: 29 of 30
         studies did not separate intentional from unintentional loss. The
         two that did pooled to null. So "lost weight" in a self-report
         field is not, on its own, good news or bad news. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'hodge-2020',
      design: DESIGN.COHORT,
      authors: 'Hodge JM, et al.',
      year: 2020,
      title: 'Validation of self-reported height and weight in a large, nationwide cohort of U.S. adults',
      journal: 'PLOS ONE 15(4):e0231229',
      url: 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0231229',
      /* Load-bearing for the whole self-report question. Error grows with
         actual BMI: 15.5% of men with obesity self-report into the merely
         overweight category. A self-entered BMI near any threshold is
         genuinely indeterminate, which is an evidentiary reason for the
         no-diagnosis rule, not only an ethical one. */
      verification: { status: 'verified', checkedAt: REVIEWED_AT }
    },
    {
      id: 'sperrin-2016',
      design: DESIGN.EXPERT_REVIEW,
      authors: 'Sperrin M, Candlish J, Badrick E, Renehan A, Buchan I',
      year: 2016,
      title: 'Collider Bias Is Only a Partial Explanation for the Obesity Paradox',
      journal: 'Epidemiology 27(4):525-530',
      url: 'https://doi.org/10.1097/EDE.0000000000000493',
      /* Kept because the popular summary — "collider bias explains the
         obesity paradox" — is contradicted by the dedicated paper on
         exactly that question. Finite does not repeat a tidy explanation
         that the methodological literature rejects. */
      verification: { status: 'partial', checkedAt: REVIEWED_AT, note: 'LWW paywalled; abstract read from the University of Manchester repository.' }
    }
  ];

  var ALL = GUIDELINES.concat(STUDIES);

  var BY_ID = ALL.reduce(function (acc, s) { acc[s.id] = s; return acc; }, {});

  function get(id) { return BY_ID[id] || null; }

  function exists(id) { return Object.prototype.hasOwnProperty.call(BY_ID, id); }

  /* Retrieval outcomes that permit a figure to be shown. A source below
     this bar may still be named and linked — it just cannot be quoted.
     claims.js calls this before rendering any claim stating an estimate. */
  var NUMBERS_OK = ['verified', 'mirror', 'corroborated'];

  function numbersRenderable(id) {
    var s = get(id);
    return !!s && !!s.verification && NUMBERS_OK.indexOf(s.verification.status) !== -1;
  }

  function formatted(id) {
    var s = get(id);
    if (!s) return '';
    var who = s.authors || s.body || '';
    var where = s.journal || '';
    /* "et al." already ends in a full stop; never print "et al..". */
    return [who, s.title, where, s.year].filter(Boolean).map(function (p) { return String(p).replace(/\.+$/, ''); }).join('. ') + '.';
  }

  return {
    REGISTRY_VERSION: REGISTRY_VERSION,
    REVIEWED_AT: REVIEWED_AT,
    DESIGN: DESIGN,
    guidelines: GUIDELINES,
    studies: STUDIES,
    all: ALL,
    get: get,
    exists: exists,
    NUMBERS_OK: NUMBERS_OK,
    numbersRenderable: numbersRenderable,
    formatted: formatted
  };
});
