# Modifiable Health Influences

> Translate population-level science into perspective, not individual destiny.

This directory is the evidence layer. It holds no scores and computes
nothing. It exists so there is exactly one place a health sentence can come
from, and that place carries its sources with it.

It was built first and alone — §101 puts the evidence review before a
factor goes active, and §121 puts this layer before any card ships. The
screen at `#influences` came second and renders through it entirely.

## The three files

| File | Holds | Does not hold |
|---|---|---|
| `sources.js` | Bibliography. Guidelines and studies, each with a URL, a design, and an honest record of how well it was retrieved. | Any health claim. Any inference. |
| `evidence.js` | The six factors, their evidence tiers, and the literal approved sentences. | Any rendering. Any user data. |
| `claims.js` | The gate. Screening, rendering, and the refusals. | Any claim text of its own. |

Tests live in `../../test/health-guardrails.test.js` — plain node, no
browser, no network, wired into `npm test` ahead of the browser suite.

## Why a gate rather than a convention

A convention holds until someone is in a hurry. Six months from now a card
needs one more line of copy, the registry entry is three files away, and a
plausible sentence gets typed inline. That sentence would have no source,
no caveat and no review date — and on screen it would look exactly like the
ones that do.

`render()` is what makes that impossible. A claim that is not in the
registry returns an error, not text. There is no fallback string anywhere
in the module, on purpose: quietly substituting plausible copy is how a
health app ends up saying something nobody approved.

## What is permanently absent

Each of these is a function that returns an explanation, not a comment
asking future authors to be careful:

- `combineFactors()` — refuses. The underlying studies each adjust for the
  other factors, so adding their estimates counts the same effect more than
  once. There is no total, no index, no score, and no numeric weight on any
  factor that could be summed into one.
- `toYearsOfLife()` — refuses. A hazard ratio is a rate of events over a
  follow-up period. It does not convert into years added to or removed from
  one person's life.
- `classify()` — refuses. A number a person typed is not a clinical
  finding.

A test asserts that the registry contains no field named `yearsGained`,
`yearsLost`, `lifeExpectancy`, `yearsOfLife` or `lifespan`. That is a
guardrail on the data shape rather than the copy, because copy gets
reviewed and a field just quietly gets populated.

## Evidence tiers

The tier describes the strength of the **causal** case, not the size of the
association. A large association from weak designs ranks below a modest one
from strong designs.

| Factor | Tier | Why |
|---|---|---|
| Tobacco | ESTABLISHED | Hazard ratios of 2.7–2.8 all-cause and 17.9 for lung cancer are too large for residual confounding. Mechanism, dose-response, randomised evidence on cessation aids, formal causal designation. |
| Body composition | ESTABLISHED | Nearly 4 million never-smokers free of baseline disease, five-year lag exclusion. The confounding was removed by design, not adjusted away. |
| Movement | STRONG EVIDENCE | 30 million participants and a clean dose-response — but no trial has measured the mortality endpoint, and short-follow-up estimates are visibly inflated. |
| Sleep | STRONG EVIDENCE | Short sleep has concordant genetic evidence. Long sleep and regularity are weaker and carry their own lower readings. |
| Alcohol | STRONG EVIDENCE | Cancer causation is established; the no-cardioprotection finding rests on three genetic studies, against which one national review dissents. |
| Food | ASSOCIATED | Very large, very long, very consistent cohort evidence — and contradicted by the one large randomised trial of a dietary pattern. |

Causal verbs (`causes`, `prevents`, `protects against`) are gated on
`causalSupport.causalLanguagePermitted`, checked against the sentence
itself. Everything else says *is associated with*, however large the effect
looks. Body composition is ESTABLISHED and still does not get causal verbs,
because its genetic estimate is directionally supportive but not
statistically significant — tier and verb are separate decisions.

A claim may hold a higher tier than its factor. `alcohol.cancer` is
ESTABLISHED inside a factor rated STRONG EVIDENCE, and is the only claim in
the module that uses the word *causes*.

## Retrieval honesty

Publishers block automated access constantly. Collapsing every failure into
one "unverified" flag either blocks good claims or waves through weak ones,
so there are four outcomes:

- **verified** — the primary document was read.
- **mirror** — the full text was read via an alternate host (an official
  bookshelf, an institutional repository, an author's open-access copy).
- **corroborated** — the primary was unreachable; the figure was confirmed
  across two or more independent authoritative summaries.
- **partial** — the figure came from a single secondary route. The study
  may be **named**; its numbers may not be printed.

Numbers render for the first three. Not for the last. This is enforced in
`claims.js`, not left to judgement at the call site — and it has already
cost the registry a figure: the salt-substitution trial is named and linked
with its population stated, and its relative risk is absent until someone
opens the paper.

## Findings from the August 2026 review

Live verification, not recall. Several beliefs that would have been written
straight from memory turned out to be wrong:

1. **The Lung Health Study is null at 32.5 years** for all-cause mortality
   (HR 1.05, 95% CI 0.97–1.18), reversing the well-known positive 14.5-year
   result. Any copy asserting that a randomised trial proved cessation
   reduces death from all causes is out of date. It is in the registry as
   an approved claim rather than omitted.
2. **The Dietary Guidelines for Americans 2025–2030 exist**, published
   January 2026, and **removed the numeric alcohol limits** that stood since
   1990. The government's own alcohol page was still displaying the
   superseded figures on the review date.
3. **Cho et al. 2024 reports 99% confidence intervals**, not 95%, and its
   age-stratified figures are the percentage of *excess risk avoided*, not
   hazard ratios. Both are easy to mis-cite; both have dedicated tests.
4. **Several default citations are superseded**: Ding 2025 replaces Paluch
   2022 for steps; Joshy 2025 replaces Banks 2015 for the Australian
   cohort (and its first author is Joshy, not Banks); Cochrane pub10
   replaces pub8 for e-cigarettes; NICE NG246 replaces CG189.
5. **"Collider bias explains the obesity paradox" is an overclaim** —
   contradicted by the dedicated methodological paper on that question.
6. **SELECT does not show that losing weight prevents heart attacks.**
   About two-thirds of the benefit was independent of weight change.
7. **Unintentional weight loss carries higher mortality** (RR 1.38,
   95% CI 1.23–1.53), and most studies never separated it from intentional
   loss. Reported weight loss is not on its own good news — which is why
   "Well done on losing weight" is a prohibited claim.

Dissenting evidence is kept rather than deleted: the null dietary trial,
the null cessation trial, and the National Academies review that disagrees
with the genetic evidence on alcohol are all present as approved claims.

## Review cadence

Every factor carries `reviewedAt` and `reviewDueAt`. The window is six
months, which is short on purpose — two of these six factors changed
materially in the eighteen months before this review. Past its due date a
claim still renders, but with `stale: true` and a notice naming the review
date. Ageing evidence is disclosed, never silently served.

**Next review due: 2027-02-16.**

Open items for that review, recorded so they are not rediscovered:

- Ding 2025 step figures need confirming against the publisher PDF.
- The 2022 Mendelian randomisation review of smoking is identified but
  unread; no effect size from it may be cited until someone with access
  pulls the numbers.
- The USPSTF tobacco recommendation is under active revision. The
  e-cigarette Grade I is the element most likely to move.
- PREDIMED's confidence intervals remain unconfirmed; no figure from it is
  cited anywhere.

## Models

A language model may **select** an approved claim. It may not **write** one.
`fromModel()` compares candidate text against the registry verbatim and
rejects anything that does not match — rejects, not sanitises. Sanitising
would let a model get most of the way to an invented medical claim and have
the app finish the sentence.

## Privacy

Every factor is marked `sensitive: true` and declares which provenances its
data may arrive through (`self_report`, `device`, `lab`, `clinician`,
`import`). This directory is reference data only: no user values, no
identifiers, and no route that would carry a health value in a URL. The
existing `firestore.rules` already deny cross-user reads by default and
there are no shared health collections; nothing here changes that.

## The screen

`#influences` — reachable from Overview, the Factors review panel and the
footer. Six cards, registry order, never ranked by effect size, because
ordering by impact is how a list quietly becomes a scoreboard.

Each card shows the person's own answer as context. All six influences now
have a question behind them: Movement, Food, Tobacco and weight trajectory
were already asked, and Sleep and Alcohol were added. Only fields marked
`touched` are read — the prototype ships a sample value for every field,
and echoing one back as "you said" would be showing a stranger's answer in
the person's own words.

An unanswered influence reads *"You have not answered this yet"*, in the
same weight of type as an answer. It is never rendered as settled or fine.

The Sleep and Alcohol answer bands are taken from the guidance rather than
invented: the sleep bands sit either side of the seven-hour consensus, and
the drink bands follow the continuum Canada's guidance body uses, with a
boundary at the UK Chief Medical Officers' fourteen. A made-up scale would
have quietly become a scale Finite endorsed.

Adding those two fields was deliberately **not** a schema bump. The state
layer merges its defaults under whatever was stored, so a record written by
an older build gains the new keys with sample values and — its `touched`
map not mentioning them — reads correctly as unanswered. Bumping the schema
version instead would have sent every existing record down the migration's
`return null` path and wiped it. Neither Firestore rules nor the sync
payload needed changing: only `touched` fields are ever uploaded, and the
document-size ceiling was nowhere near.

Body composition deliberately does **not** compute or display a BMI from
the entered height and weight. Finite has a number a person typed; deriving
a second number from it and putting it on screen is a step this pass does
not take. The card carries the weight-trajectory answer instead, which is
what the app actually asks.

Where a card has no `render()` output for a claim, the failure is shown on
the card rather than swallowed. A card quietly short by one sentence is how
a broken registry survives a release.

### Accessibility

Each factor name is a level-2 heading, so the six sections are navigable
rather than being one wall of text under a single `h1`. Each accordion
toggle carries `aria-expanded`, and each citation link carries an
`aria-label` that keeps the full citation as its accessible name and adds
the one thing the visual cue conveys and the text does not — that it opens
in a new tab.

All text meets 4.5:1 against its effective background, checked in the test
suite rather than by eye. The first version failed that: the *"You have not
answered this yet"* line sat at 3.58:1, dimmer than an answer — the exact
opposite of what this screen claims to do. All four answer states now share
one colour, so a blank reads with the same weight as a reply.

The contrast test composites alpha layers rather than walking up to the
first non-transparent background. That distinction is not pedantry: this
app puts a 6%-alpha tint over its banner, and treating that layer as opaque
reports a ratio of 1.0 for text that actually measures 7.85. An audit that
cries wolf gets ignored, which is worse than no audit.

Known and untouched: the footer tagline elsewhere in the app measures
3.78:1. It is pre-existing chrome using a token shared across every screen,
so it is reported rather than changed here — fixing it in one place would
just make the app inconsistent.

## Not yet built

Deliberately, and in this order:

1. The six remaining factors from the twelve-factor brief, each blocked on
   its own evidence review before `status` becomes `active`.
2. A considered decision on whether a derived BMI belongs on screen at
   all, given how imprecise self-reported height and weight are near a
   category boundary.
3. Sleep *regularity* as distinct from duration. The evidence is there and
   tiered, but no guideline sets a number, so there is nothing honest to
   ask for yet.
