# Finite — the free-time restructure (build contract)

Approved by the owner, 18 Oct 2026: "Yes, proceed with everything above. That's the direction that this should take." This file is the contract every builder works from. Where it disagrees with older docs (LIFE-FIRST-BRIEF, FOCUS.md, the old README), this file wins; BRAND-PLATFORM.md still sets the purpose and voice.

## 1. The idea in one line

A week is 168 hours. Some are already spoken for. **Finite budgets the hours you get to choose**, and shows where they went against what you intended.

## 2. The model

| Term | Meaning |
|---|---|
| **Committed time** | Set once, rarely changed: usual work hours per week, sleep per night, other fixed hours per week (commute, caregiving, school). Never scored. |
| **Free hours** | `168 − sleep×7 − work − other`, floored at 0. The budget. |
| **Buckets** (6) | Work · Home · Quality time · Fitness · Meditation · Spirituality. Study is part of Work (subjects live under Work). |
| **Chosen work** | Work time beyond the usual work hours. Only this part enters the free-hour budget. Shown neutrally: "Work used 6 of your free hours." |
| **Just living** | Free hours not logged to any bucket. Shown as plain ground, never as waste. |
| **Intention** | Per week: "A little of everything" or "Lean into ‹bucket›", optional target hours per bucket. |
| **Lived** | Per week and bucket: the person's own estimate from the weekly dialogue if given, else the sum of timed sessions and hour logs. Never both added together. |

Bucket ids and hints (PALETTE.md): `work` #222BA5 · `home` #7A5536 · `quality` #C75179 · `fitness` #C6CF2F · `meditation` #FFFFFF (ink outline) · `spirituality` #6EA353. Every hint also carries its initial (W H Q F M S) as a non-colour signal.

### Data (Firestore under `finiteUsers/{uid}`; same shapes in local storage)

- `finite/commitments` (one doc): `{ workHours 0–100, sleepHours 0–14 (per night), otherHours 0–100, updatedAt }`. Missing doc = not set yet → onboarding asks.
- `weeks/{weekId}` where `weekId` = ISO week `YYYY-Www` in the person's time zone, weeks start Monday:
  `{ weekId, tz, intention: { mode: 'balanced'|'lean', lean: bucketId|null, hours: { bucketId: number } }, estimate: { bucketId: number } (hours, 0–168 each), commitments: { workHours, sleepHours, otherHours } (snapshot, may be adjusted for that week), closedAt: ms|null, updatedAt, deletedAt: null|ms }`. Tombstone, never hard-delete. Owner-only rules with field validation and emulator tests.
- `focus/{sessionId}`: unchanged shape. Category list gains `spirituality`. Legacy ids stay readable and rule-valid: `friendship`, `family` → quality; `study` → work (subject and subjectId kept; subjects now belong to Work, and the rules let `subject`/`subjectId` be set on `work` and legacy `study`).

### Reconciling (never double-count)

For a week and bucket: `timed = Σ sessions + hour logs`. The dialogue pre-fills each estimate with `timed` rounded to the half hour; whatever the person saves becomes `estimate`. `lived = estimate ?? timed`. Chosen work = `max(0, livedWork − commitments.workHours)`. Free-budget parts = chosen work + the five other buckets; Just living = `max(0, free − Σ parts)`. If Σ parts exceeds free, scale the drawing to fit and say "This week ran fuller than your free hours" (no blame).

## 3. Information architecture (one row, five places; Settings in the account button)

**This week** (home) · **Log** · **Time** · **Recaps** · **Models**. About lives in the account menu and footer. Legacy routes redirect: `#focus`→Log, `#study`→Log (Work with subjects), `#time/*` stays, `#atlas`/`#models`→Models, `#reflections`→This week (mood sits in the weekly dialogue), `#about` keeps working.

- **This week:** living Allotment of free hours (intention → lived), the six buckets with intended vs lived hours, free hours left, "Log time" button. Below: the field of weeks for this year (one square per week, filled when closed).
- **Log:** two ways, one screen. *Timer* for a stretch you want to protect (any bucket; Work shows subjects). *Add hours* for anything lived without a timer (1, 2, 3, 5 h or custom; Quality time defaults to this). Fitness and Meditation show the optional companion line. Spirituality's companion row stays labelled Coming soon until one exists.
- **Weekly dialogue** (opens on the first visit of a new week while last week is not closed; also from This week): 1) "Last week" — living mark replays intention → lived, one plain sentence; 2) "Roughly how many hours went to…" — six rows pre-filled, steppers in half hours, plus mood (five words, optional) and one optional line; 3) "This week" — "A little of everything" or "Lean into…", optional hours; 4) "Keep going." Close the week; the week's square fills.
- **Time:** day / week / month / year views, now showing intended vs lived and free hours.
- **Recaps:** quarter, six months, year. Cards in the spirit of Wrapped, set against weeks lived ("Week 2,184 of your life" only if a birth date is given; never weeks remaining). Available for completed periods, "so far" for the current one.
- **Models:** unchanged hub (Life, By age, Scale, Money, Health, Perspectives, Method).
- **Onboarding** (first run, ≤ 4 screens): 1) what Finite is (one line + living mark); 2) committed time (work hours, sleep, other; defaults 40 / 7.5 / 5, all editable, "Skip for now"); 3) the six buckets on one screen; 4) first intention. Birth date asked later, only when the person opens Life or a recap with the life measure.

## 4. The living Allotment (mark and in-app motion)

Square = this week's free hours. Three regions: **People & home** (quality + home) · **Body & spirit** (fitness + meditation + spirituality) · **Chosen work**. Just living is the ground around them. Detail view splits regions into the six buckets. A thin committed-time band sits beside the square in the large view only. Motion rules: moves only when time is logged or a week is replayed; ease-out ≥ 600 ms; no region below 18% so the silhouette survives; reduced motion jumps. The app icon is one still, balanced, ink-only frame (icons cannot animate); the finished-week state may fill one part with a hint in-app only.

## 5. Voice (from BRAND-PLATFORM; short, plain, forward)

Headings ≤ 6 words, one line under them at most, lists not paragraphs. No streak, score, goal-crushed, "only N weeks left", "wasted". Key strings:
- Onboarding: "Some of your week is already spoken for." · "Finite helps with the rest."
- Dialogue: "Last week leaned into work." · "Roughly how many hours went to each?" · "What would you like more of this week?" · "Keep going."
- This week: "About 46 free hours this week." · "Work used 6 of your free hours." · "Just living: 12 h. That counts too."
- Recaps: "Of your 2,300 free hours this year, 610 went to the people you love."
- Empty: "Nothing logged yet. That's allowed."

## 6. Done means

Rules + emulator tests for `commitments` and `weeks`; store tests for free-hour maths, reconciliation, migration (study→work with subjects, spirituality); browser tests for onboarding, the dialogue, Log, This week, Recaps, legacy redirects; contrast test green; `index.html ≡ Finite.dc.html`; sw bump; screenshots at 390 and 1440; deploy by merge; live check on desktop and iPhone.
