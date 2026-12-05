# FINITE — Focus (product spec)

Finite's daily use. A timer that starts a stretch of uninterrupted attention, and a record of where that attention went. Mission: *where is your deep focus going?* Uninterrupted focus in a distracted world.

Owner's direction, 13 October 2026: measuring life moves to its own section, **Models** (Comparative Models). Finite is functionally usable day by day because of Focus; the Models are things you find when you're there. "I don't want this to become tedious where someone just puts their life towards a timer. You can't just time your life. You have to live in moments."

The binding ethos for every Focus file is `public/focus/README.md`. This document is the product spec that follows from it. Since 18 October 2026 the free-time restructure contract, `docs/brand/FREE-TIME-SPEC.md`, wins wherever the two disagree; the data layer below follows it.

## Ethos

- A timer is a frame, not a leash. Finite times **sessions** — the stretches a person chose to protect — and nothing else. It does not want the whole day and does not ask where the rest of the time went.
- No streaks, goals, scores, targets, grades or nudges. The record shows where focus went, never what anyone owes.
- Nothing counts unless the person says it happened: a session is kept only when they end it and confirm where it went.
- Calm by default: no alarms that shame, no red, no congratulations. A finished session is a quiet fact.
- Time is derived from the clock (timestamps and pauses), never accumulated frame by frame.
- Private by design: sessions live on the device and in the person's own approved account. Nothing is shared unless they switch a connection on.
- Models are found, not pushed.

## The six buckets

Where time can go (FREE-TIME-SPEC §2). Fixed; the person does not add, rename or reorder them. Each hue is the **one hint of colour** in the Concrete identity, and every hue also carries its initial (W H Q F M S) so colour is never the only signal.

| id | Label | Hue | Initial | Connection |
|---|---|---|---|---|
| `work` | Work | `#222BA5` | W | — (holds subjects: study is part of Work) |
| `home` | Home | `#7A5536` | H | — |
| `quality` | Quality time | `#C75179` | Q | — |
| `fitness` | Fitness | `#C6CF2F` | F | IronCade |
| `meditation` | Meditation | `#FFFFFF` (ink outline) | M | IronCade |
| `spirituality` | Spirituality | `#6EA353` | S | companion not built; the Settings row says Coming soon |

Legacy ids stay readable and rule-valid (`LEGACY_CATEGORIES`): `friendship` and `family` read as `quality`; `study` reads as `work` and keeps its `subject` and `subjectId`. The device stores the canonical form once it has read a record; the cloud copy takes that form the next time the device pushes it. Until then the old document stays valid.

The six are places, not tasks. There is no "Other" and no free-text category. `Risk` (`#C77D7A`) is never used for a session or a view.

## Timer behaviour

1. **Start.** The person chooses a category and a planned length — 25, 50 or 90 minutes, or open (0). `startedAt` is the wall clock. The planned length is what was set, not what happened; it is kept on the record as `plannedMin` and is never compared against the result as success or failure.
2. **Running.** The display is a counting clock in tabular numerals, derived each tick from `now − startedAt − Σ pauses`. A phone that sleeps mid-session loses nothing. The clock counts up; a planned length shows as a frame around it, not a countdown that reaches zero and alarms.
3. **Pause.** An honest gap: `{at, until}` appended to `pauses`, oldest first. Paused time is subtracted from focused seconds. Pause is never counted, scored or shown as a lapse.
4. **Frame elapsed.** When the planned minutes pass, the clock keeps counting and the frame is marked as passed in a quiet way (no sound by default, no red, no modal). The person ends when they are done.
5. **End.** The person ends the session and confirms the category (and may change it). An optional one-line note (≤ 140 characters, single line) says what the stretch was for. Only on confirmation is a session built and stored. Dismissing the confirmation discards the stretch; nothing is kept.
6. **False starts.** Under 60 seconds is a false start, not focus. Finite asks before keeping it.
7. **Limits.** A single session is at most 12 hours (`seconds ≤ 43200`); longer is refused with a plain explanation, not an error tone.
8. **Edit and remove.** A kept session's category and note may be edited later; its times may not be invented. Removing a session sets `deletedAt` (a tombstone). Sessions are never hard-deleted while an account exists; Delete everything removes the whole collection.

### Quality time is a block, not a timer

Owner's direction, 17 October 2026: "No one's going to set a timer for quality time; they'll mention it in a block form with their friends and family." When Quality time is chosen, the timer asks instead: **"What quality time did you spend?"** — chips `1 h · 2 h · 3 h · 5 h`, an **Other** stepper in half-hour steps up to 12 h, an optional one-line note ("With whom, or what", ≤ 140 characters), and one button, **Keep**. What is kept is an ordinary session record (`store.makeBlock`): it ended now and started that many hours earlier, planned length 0, no pauses, `source: 'finite'`. It validates like any session, syncs like any session, appears in Today so far and all five views, and can be edited or removed afterwards. After a Keep the chips reset and one quiet line says what was kept ("2 h of Quality time kept.") — a fact, not a congratulation. Nothing is counted until the person says it happened, which is the ethos exactly.

There is only one running session at a time. Finite never starts a session itself, never infers one from the device being face-down or an app being open, and never reminds anyone to start one.

## The five views

`day` · `week` · `month` · `half` (six months) · `year`, each in the person's zone, with previous / next period and a *Today* control.

| View | Buckets | Shows |
|---|---|---|
| Day | 24 hours | stacked category time per hour |
| Week | Mon–Sun | stacked category time per day |
| Month | days | stacked category time per day |
| Six months | weeks | stacked category time per week |
| Year | months | stacked category time per month |

Every view also shows: total time per category, the longest single session in the period, and **one calm sentence** describing where focus went (e.g. "This week, 6 h 40 min of focus, most of it on Work."). Nothing is compared with a previous period as better or worse, nothing is projected forward, and nothing is coloured as good or bad. Empty state: *"Nothing recorded yet. That's allowed."*

A session that crosses midnight belongs to the day it started in. Periods and buckets are zone-aware (`tz` on each record), including daylight-saving boundaries.

## What is stored

One record per kept session (`public/focus/store.mjs` is authoritative):

```
id          uuid
category    one of the six bucket ids (legacy ids stay valid)
startedAt   ms epoch
endedAt     ms epoch, > startedAt
pauses      [{at, until}] oldest first
seconds     focused seconds = (endedAt − startedAt − Σ pauses) / 1000, integer, ≤ 43200
plannedMin  0 | 25 | 50 | 90 (what was set)
note        '' | ≤ 140 chars, one line
subject     '' | ≤ 60 chars, one line; only on work (or legacy study)
subjectId   '' | ≤ 64 chars; only on work (or legacy study)
tz          IANA zone the session started in
source      'finite' | 'ironcade'
ironcade    {state: off|pending|sent|failed, at?}   outbound share state
updatedAt   ms epoch (merge key: newest wins)
deletedAt   null | ms (tombstone)
```

Stored on the device (local persistence owned by `store.mjs`) and, for a signed-in approved account, privately in Firestore at `finiteUsers/{uid}/focus/{id}` under owner-only rules that mirror the invariants above. Merge is per record, newest `updatedAt` wins. Nothing about a session appears in a URL, a page title, a share link or any telemetry; Finite loads no analytics.

Not stored, ever: streak counts, goals, targets, scores, grades, daily quotas, "missed" days, idle time, what the person did between sessions, or anything inferred rather than confirmed.

## IronCade connection

Off by default. The person switches it on in Settings → Connections, whose intro reads: "Connect IronCade for automatic fitness tracking. Fitness and Meditation sessions you keep here can be sent to IronCade, and IronCade's fitness and breathwork minutes can be shown here." The timer also shows the way there: when Fitness or Meditation is the chosen chip and the connection is off, one calm line says "Fitness can be tracked automatically from IronCade." with a **Connect IronCade** link that routes to Settings; when it is on, a muted "Connected to IronCade". Never a nudge elsewhere.

- **Outbound.** Fitness and Meditation sessions (times, focused seconds, category, note) and the account email are sent to IronCade, where they appear as activity minutes. Sessions in the other buckets are never sent. Each record's `ironcade.state` tracks the share: `off`, `pending`, `sent`, `failed`. A failed share is retried quietly; it is never shown as the person's fault.
- **Inbound.** IronCade's fitness and breathwork minutes are shown in Finite's views, as records with `source: 'ironcade'`, in Fitness and Meditation respectively. They are shown as time, not as targets.
- **Off.** Switching the connection off stops both directions at once. Delete everything removes the sessions and the connection.
- **Mechanism.** Server-to-server (`functions/ironcade-bridge.js`). The companion URL is the parameter `IRONCADE_BRIDGE_URL`. Empty means the bridge does nothing. No companion credentials are held in the browser.

The public policy text for both of these paragraphs is in `public/privacy.html` ("Focus sessions", "IronCade connection") and must stay in step with this section.

## What Finite will never add

- **Streaks.** Nothing to keep up and nothing to break. A gap in the record is a gap.
- **Goals and targets.** No daily minimum, weekly quota or planned-versus-actual.
- **Scores and grades.** No focus score, productivity index, percentile, ranking or trend arrow.
- **Nags.** No reminders to start, no notifications that a day has passed, no "you usually focus at this time", no badges, no confetti, no sounds that shame.
- **Inference.** No session is created from device state, calendar, location or app usage. Only the person's own start, end and confirmation count.
- **Social.** No sharing between Finite users, no leaderboards, no community features.
- **Pushing Models.** Focus never suggests, unlocks, counts or advertises Life, the Atlas or the perspectives.

Any proposal that needs one of these to work is a different product.

## Relationship to Models

Models (Comparative Models) is the app's second section: Life (hourglass, weeks, timeline), By age, the Atlas of Scale, Money and Health, and the thirty perspectives with their journeys — see `PERSPECTIVES.md`. Focus and Models share the identity tokens and the private account, nothing else. The hourglass mark stays as it is and stays still; it now reads as a vessel for a stretch of attention as much as for a life.

## Verification

Pure behaviour (`store.mjs`: buckets and legacy mapping, `focusedSeconds`, `makeSession` validation, merge, periods and buckets, `summarize`, `formatDuration`; `week.mjs`: free hours, ISO weeks across DST and week 53, reconciliation, the allotment and intention) is unit-tested without a browser (`npm run test:focus`). The element is covered by the browser suite: start / pause / end / confirm, false-start and 12-hour refusals, the five views at phone and desktop widths, reduced motion, and the empty state. Firestore rules for `focus`, `weeks` and `finite/commitments` are tested in the emulator before each release. The design brief test (`test/designbrief.test.js`) pins the hourglass mark and its three sentences, which this spec relies on.


## Subjects (under Work)

Study is part of **Work**. A Work session can name a **subject** — Anatomy, Implant CE, a language — and the Study screen lists subjects, each with a button that starts a Work session for it with the last length used. Subjects are never deleted: archive one and its time stays in the record. Older Study sessions read as Work with their subject. The list of subjects syncs as a preference (name, created, archived, last length).

## Free time: committed time and weeks (data)

Pure model in `public/focus/week.mjs`; synced by `public/cloud/sync.js`; same shapes on the device.

- **Committed time** — `finiteUsers/{uid}/finite/commitments`: `{ workHours 0–100, sleepHours 0–14 per night, otherHours 0–100, updatedAt }`. Defaults 40 / 7.5 / 5. Missing means not set yet. **Free hours** = `max(0, 168 − sleep×7 − work − other)`.
- **Weeks** — `finiteUsers/{uid}/weeks/{weekId}`, `weekId` = ISO week `YYYY-Www` in the person's zone, Monday start: `{ weekId, tz, intention:{ mode 'balanced'|'lean', lean bucket|null, hours{bucket:0–168} }, estimate{bucket:0–168}, commitments{workHours, sleepHours, otherHours}, closedAt, updatedAt, deletedAt }`. Tombstoned, never hard-deleted in use; newest `updatedAt` wins, a tombstone wins a tie.
- **Reconciling** — per bucket `lived = estimate ?? timed` (timed = sessions and hour logs inside the week), never both. **Chosen work** = `max(0, lived work − usual work hours)`; only it enters the budget. **Just living** = `max(0, free − Σ parts)`. When Σ parts exceeds free hours the week is flagged `overflow` and drawn scaled to fit.
- Both collections are owner-only with field validation in `firestore.rules` (emulator-tested), and both go with Delete everything and into the JSON export.

## Reflections and mood

A reflection is a **mood**, an optional **line**, or both. The mood is one of five words, in order: *Very low*, *Low*, *In between*, *Good*, *Very good*. The line is one sentence, up to 280 characters; the prompt chips only fill it in. Past reflections are listed with Edit and Delete, and "Last 4 weeks" shows how many times each mood was chosen — a count, never a score, an average or a streak.

What is stored: the record keeps its id, `when`, `text`, `createdAt` and `updatedAt`, plus `mood` when one was chosen. Reflections written before moods existed keep exactly their old shape and stay valid. `firestore.rules` admits `mood` only as one of the five words, and lets `text` be empty only when a mood is present. Delete removes the reflection from this device and its document from the account (`FiniteSync.deleteReflection`); other signed-in devices drop it when the removal reaches them.

Nothing about a mood is sent anywhere unless optional cloud sync is configured, and then only to that person's own account.

## The screens (October 2026)

Places: **This week** (`#week`, home) · **Log** (`#log`, Work subjects at `#log/subjects`) · **Time** (`#time/*`) · **Recaps** (`#recaps`) · **Models** (`#models`). The weekly dialogue is `#checkin`, the first run `#welcome`, past check-in moods `#moods` (from the Models hub's Reflections entry). Settings and About are in the account button's menu; About is also in the footer. Old hashes redirect and are rewritten: `#focus` → `#log`, `#study` → `#log/subjects`, `#reflections` → `#week`, `#atlas` → `#models`. The weekly dialogue writes its mood and line as an ordinary reflection record, so the mood history above carries on. Element contracts: `public/focus/README.md`.
