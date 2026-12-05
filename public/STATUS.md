# Build status

## Identity (18 October 2026) — Concrete and the Allotment

Finite is **Concrete**: a mid-grey ground (`#BDBEB9`), ink type (`#111111`), Hanken Grotesk with IBM Plex Mono figures, and a drawn lowercase **finite** wordmark. The mark is **the Allotment**: a square of this week's free hours cut into three unequal parts. The interface stays grey until something is finished; a finished part takes its bucket's single hint of colour. The night palette (navy, violet, cyan), the hourglass mark, Sora and the Open Ring are retired. Tokens in `DESIGN-TOKENS.md`; the full identity in `designbrief/`.

## Direction (18 October 2026)

Finite is time budgeting, **Measuring Life**. A week is 168 hours and some are spoken for; Finite budgets the hours you get to choose and shows where they went against what you intended. Six buckets: Work, Home, Quality time, Fitness, Meditation, Spirituality. Contract in `../docs/brand/FREE-TIME-SPEC.md`; purpose and voice in `../docs/brand/BRAND-PLATFORM.md`. Models stay as further reflection, found while using the app and never pushed.

## Working

- First run (four screens or fewer) and committed time: work hours, sleep per night and other fixed hours; free hours = 168 − sleep×7 − work − other.
- **This week**: the living Allotment, intended against lived per bucket, free hours left, Just living shown as plain ground, and the field of weeks for the year.
- **Log**: a timer framed at 25, 50 or 90 minutes or open-ended, or *Add hours* for time lived without one; Work carries subjects; pause with paused time subtracted; time derived from timestamps, never accumulated ticks.
- **Weekly check-in**: last week replayed, rough hours per bucket, an optional mood and line, then this week's intention. Keep going.
- **Time** views by day, week, month, six months and year; **Recaps** for the quarter, six months and year, against weeks lived, never weeks left.
- Private sync of logged time, weeks and committed time to the person's own account under owner-only rules, tombstoned rather than hard-deleted; Delete everything removes them.
- IronCade connection, off by default: Fitness and Meditation shared as activity minutes; IronCade fitness and breathwork minutes shown in Finite; switching off stops both. Spirituality's GUL link is not built yet.
- Models: Life, By age, Method, the Time, Scale, Money and Health Atlas, thirty interactive perspective models and three journeys, with sources and formulas. The Life model's hourglass is one model view among several, not the brand.
- Installable PWA with versioned offline shell; responsive layouts and accessible diagrams.
- Automated unit/component/browser checks; releases run locally through `scripts/release.sh` (the GitHub workflow is kept as a manual backup).

## Interpretation boundaries

A week's record shows where the free hours went. It is not a productivity score, a grade or a target, and Finite does not say what anyone owes. Unlogged free time is Just living, never waste.

The life table describes a population. It does not predict an individual's lifespan. Models are arithmetic scenarios with declared horizons, rates and sources. The app offers no personal medical diagnosis, guaranteed investment return or universal life score.

Perspective values reset on reload. Browser narration depends on the device's available speech synthesis and voices. References are bundled approximations, not live data feeds.

For the Models catalog and validation approach, see `../docs/PERSPECTIVES.md`. For release instructions, see `../DEPLOY.md`.
