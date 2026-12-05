# Finite — the time model and Log (`focus/`)

The folder keeps its historical name. It holds the pure data model behind Finite's time budgeting (`../../docs/brand/FREE-TIME-SPEC.md` is the contract: a week is 168 hours, some are spoken for, and Finite budgets the hours you get to choose) and `<finite-focus>`, the Log screen (timer and Add hours) and the Time views. It is not a focus tracker.

## Ethos (binding for every file in this folder)

- A timer is a frame, not a leash. You can't time your life; you live it in moments. Finite times **sessions** — the stretches you chose to protect — and nothing else.
- No streaks, goals, scores, targets, grades or nudges. The record shows where the time went, never what you owe.
- Nothing counts unless you say it happened: a session is kept only when you end it and name where it went.
- Calm by default: no alarms that shame, no red. A finished session is a quiet fact.
- Time is derived from the clock (timestamps and pauses), never accumulated frame by frame.
- Private by design: sessions live on this device and in the person's own approved account. Nothing is shared unless they switch a connection on.
- Models (Life, Atlas, the 30 perspectives) are things you find while you're here, not the reason you came.

## Files

| File | Owns |
|---|---|
| `store.mjs` | Pure data model: the six buckets, session record, subjects, validation, merge, local persistence, zone-aware periods and buckets, `summarize()`, `subjectTotals()` and `formatDuration()`. No DOM, no Firebase. |
| `week.mjs` | Pure free-time model: committed time, ISO weeks, the week record, reconciliation (`lived = estimate ?? timed`), the allotment and the intended split, the field of weeks. No DOM, no Firebase. |
| `focus.mjs` + `focus.css` | `<finite-focus>` element: the timer, Study (subjects) and the Time views (day / week / month / 6 months / year). Shadow DOM, same tokens as `perspectives/explorer.css`. |
| `../cloud/sync.js` | Private sync of `finiteUsers/{uid}/focus/{id}`, `weeks/{weekId}` and `finite/commitments` (owner-only rules). |
| `../../functions/ironcade-bridge.js` | Server-to-server link with IronCade for Fitness and Meditation (opt-in). |

## Buckets (categories)

`docs/brand/FREE-TIME-SPEC.md` is the contract. Six, in this order: `work`, `home`, `quality` (Quality time), `fitness`, `meditation`, `spirituality`. Each is `{ id, label, hue, initial, ironcade, gul }`; hues `#222BA5 #7A5536 #C75179 #C6CF2F #FFFFFF #6EA353`, initials W H Q F M S, `ironcade` on Fitness and Meditation, `gul` on Spirituality. `BUCKETS`/`BUCKET_IDS` are aliases of `CATEGORIES`/`CATEGORY_IDS`. Legacy ids (`LEGACY_CATEGORIES`): `friendship`, `family` → `quality`; `study` → `work`, keeping `subject`/`subjectId` (`canonicalCategory`, `canonicalSession`; `mergeSessions`, `loadLive` and `summarize` apply it). Work is the one bucket that can be named further, by subject (`SUBJECT_CATEGORY`, `takesSubject(id)`). A bucket's hue is the one hint of colour, shown only on finished sessions.

## Session record

See the comment block in `store.mjs`. Invariants the rules mirror: `category` in the six ids (plus the three legacy ids), `endedAt > startedAt`, `seconds` equals the timestamp arithmetic, `seconds ≤ 43200`, `note ≤ 140` chars and single-line, `subject` is `''` or ≤ `MAX_SUBJECT` (60) chars, single-line, trimmed, and must be `''` unless `category === 'work'`; `subjectId` is `''` or a subject id ≤ 64 chars (set when the session was started from a subject; also `''` outside Work); `source` in `finite|ironcade`, `deletedAt` is a tombstone (sessions are never hard-deleted while an account exists; Delete everything removes the collection). `makeSession` and `editSession` accept `subject` and `subjectId`; leaving Work through `editSession` clears both. The rules also accept subjects on legacy `study` documents.

## Subjects

A subject is a name the person added under Work (study is part of Work), never a target. `{ id (uuid), name (1–60 chars, one line, unique case-insensitively among live ones), createdAt, archivedAt: null|ms, lastPlannedMin: 0|25|50|90, updatedAt }`. Subjects are archived, never deleted; an archived subject's sessions still count. Pure helpers in `store.mjs`: `makeSubject`, `validateSubject`, `normalizeSubjects(list)` (drops invalid, newest `updatedAt` wins per id, equal timestamps keep the archived copy, sorted by name), `mergeSubjects(...lists)`, `findSubject(subjects, name)`, `subjectsKey(identity)` = `storageKey(identity) + '.subjects'`, `loadSubjects(storage, identity)`, `saveSubjects(storage, identity, list)`, `subjectOf(session, subjects)`, `subjectTotals(sessions, subjects, {view, anchor, tz})` and `subjectTotalsAll(sessions, subjects)` → `[{ id, name, seconds, sessions, lastAt }]` (live Work and legacy Study sessions matched by `subjectId`, else by name case-insensitively; a named session that matches no subject gets a row with `id: ''`; unnamed Work time belongs to no row), `sessionLabel(session)` ("Work · Anatomy"), `relativeDay(ms, now, tz)`.

## Weeks and committed time (`week.mjs`)

- **Committed time** `{ workHours 0–100, sleepHours 0–14 per night, otherHours 0–100, updatedAt }`, defaults 40 / 7.5 / 5: `COMMITMENT_DEFAULTS`, `COMMITMENT_BOUNDS`, `normalizeCommitments(c)` (always a full record, clamped), `commitmentValues(c)`, `validateCommitments(c, {snapshot})`, `makeCommitments(input, now)`, `mergeCommitments(...docs)` (newest wins, `null` when none), `freeHours(c)` = `max(0, 168 − sleep×7 − work − other)`, `commitmentsKey`/`loadCommitments` (`null` = not set yet)/`saveCommitments`.
- **ISO weeks** in the person's zone, Monday start: `weekId(ms, tz)` → `YYYY-Www`, `weekRange(id, tz)` → `{start, end}` local Monday midnights (167/169 h across DST), `parseWeekId`, `formatWeekId`, `weeksInYear`, `shiftWeekId`, `WEEK_ID_PATTERN`.
- **Week record** `{ weekId, tz, intention:{mode, lean, hours}, estimate, commitments (snapshot), closedAt, updatedAt, deletedAt }`: `makeWeek(input, now)`, `validateWeek` (mirrors the rules), `editWeek(w, patch, now)`, `closeWeek`, `tombstoneWeek`, `isLiveWeek`, `isClosedWeek`, `normalizeIntention`, `mergeWeeks(...lists)` (newest wins, tombstone wins a tie, sorted), `weeksKey`/`loadWeeks`/`saveWeeks`.
- **Reconciling**: `timedHours(sessions, weekId, tz)` per bucket (legacy ids mapped), `prefillEstimate` (timed rounded to the half hour, for the weekly dialogue), `livedHours(week, sessions)` = estimate ?? timed per bucket, `chosenWorkHours(lived, c)`, `allotment(week, sessions, c)` → `{ free, parts, justLiving, overflow, regions:{peopleHome, bodySpirit, chosenWork}, lived, logged, scale, commitments }` (pass `c = null` to use the week's snapshot), `intentionParts(week, c)` (same shape; balanced splits evenly, lean gives the leaned bucket half, given hours kept and the rest shared), `fieldOfWeeks(weeks, year, tz, now)` → 52/53 `{ weekId, week, state:'closed'|'current'|'open', future, record }`.

## Element contract (`<finite-focus>`)

Attributes: `view` (`timer|study|day|week|month|half|year`), `identity` (uid or empty), `reduced-motion` (`true|false`), `ironcade` (`off|on`).
Properties/methods: `applyRemote(sessions[])` merges cloud records; `sessions` getter returns the live merged list (tombstones included); `subjects` getter returns every subject, live and archived, sorted by name; `applyRemoteSubjects(subjects[])` merges, saves locally, re-renders and does not echo an event.
Events (bubbling, composed): `finite-focus-change` `{detail:{sessions, changed:[id]}}` whenever a session is created, edited or tombstoned locally (the host pushes to sync); `finite-focus-subjects-change` `{detail:{subjects}}` whenever subjects change locally (added, renamed, archived, restored, or used — using a subject updates its `lastPlannedMin` and `updatedAt`); `finite-focus-navigate` `{detail:{view}}` (cancelable; the host routes). The live timer is kept in storage, so whichever route re-mounts the element after a Study button press resumes the started session.

## Views

`timer`: where is this going, planned length, Start. When the **Quality time** chip is chosen the planned-length row and Start give way to a quick log — nobody sets a timer for an evening with friends. "What quality time did you spend?", chips `1 h · 2 h · 3 h · 5 h` and **Other** (a half-hour stepper up to 12 h), an optional one-line note ("With whom, or what", ≤ 140), and one button **Keep**. Keeping builds an ordinary session through `store.makeBlock({category, hours, note, now, tz})`: `endedAt = now`, `startedAt = now − hours`, `plannedMin: 0`, no pauses, `source: 'finite'`, so it passes `validate()` and the rules unchanged, appears in Today so far and every Time view, emits `finite-focus-change`, and can be edited or removed from the recent menus like any session. Afterwards the chips reset and one quiet line says what was kept ("2 h of Quality time kept."). The timer path for every other category is untouched. When **Fitness** or **Meditation** is chosen, one line under the chips names the IronCade connection: with the `ironcade` attribute `off`, "Fitness can be tracked automatically from IronCade." and a **Connect IronCade** link that emits the cancelable `finite-focus-navigate {view:'settings'}` (the host routes to Settings → Connections); with `on`, a muted "Connected to IronCade". When the Work chip is chosen (the default) a subject row appears (chips of live subjects, "No subject", and an inline "Add subject"); starting without a subject is allowed. The running view, the end sheet (where the subject can be changed), "Today so far" and the recent-session menus show "Work · Anatomy" style labels.

`study`: eyebrow "Study", "What are you studying?", "Add a subject, then press Study to begin a session for it." Live subjects as cards: name, time in the chosen period ("This week / This month / All time"), all-time, sessions, "Last studied Tuesday" / "Not yet", and a **Study** button that starts the timer at once for that subject (category `work`, its name and id, planned length = its `lastPlannedMin` or 25) and emits `finite-focus-navigate {view:'timer'}`. Per-subject menu: Rename, Archive; archived subjects sit under "Show archived" with Restore. Inline "Add a subject" (≤ 60 chars, Enter adds; a duplicate says "You already have that subject."). Empty state: "No subjects yet. Add one to begin."

`day` (24 hour bars) · `week` (Mon–Sun) · `month` (days) · `half` (weeks across six months) · `year` (months). Each shows stacked category time, totals per category, the longest single session, and one calm sentence. Work (including legacy Study sessions) takes part like any bucket (its hue in bars and legend); when it has subject time in the period, a muted sub-list under its legend row names the top five subjects with time, then "+ n more". Previous / next period and a *Today* control. Empty state: "Nothing recorded yet. That's allowed."

## IronCade

Fitness and Meditation sessions can be shared to IronCade (as activity minutes), and IronCade's fitness and breathwork minutes can be shown here, when the person switches the connection on in Settings → Connections. The timer offers the way there (the Connect IronCade line above); the element itself never holds the connection state beyond its `ironcade` attribute. The link is server-to-server. Set IRONCADE_BRIDGE_URL or the bridge does nothing.

## The free-time screens (`../freetime/`)

| File | Owns |
|---|---|
| `periods.mjs` | Pure: free hours across a period (a week belongs to the period its Monday is in; nothing in the future is counted), recap periods (quarter, six months, year), the one-sentence week summary, weeks lived. |
| `mark.mjs` | `mountMark(el, data)` and `replayMark(el, from)`: the single seam to `<finite-allotment>` (`../allotment/allotment.mjs`). A fresh mark moves from the intention to what was lived once; re-renders never replay it. |
| `freetime.mjs` + `freetime.css` | `<finite-week>`: `view` = `week` (This week, home) · `checkin` (the weekly dialogue) · `recaps` · `welcome` (first run, `start="commitments"` for an existing person) · `commitments` (Settings). Attributes `identity`, `reduced-motion`, `dob`, `last-mood`. Events: `finite-week-change {weeks}`, `finite-commitments-change {commitments}`, `finite-checkin-reflection {mood, text, weekId}`, cancelable `finite-week-navigate {view, auto?}`. Methods: `refresh()`, `applyRemoteSessions(list)`, static `needsWelcome(storage, identity)`. Flags kept beside the records: `.welcome` (first run done or skipped) and `.checkinPrompt` (the week the dialogue last opened by itself). |

`<finite-focus>` view `timer` is the Log screen: a Timer / Add hours switch (`data-mode`). Add hours keeps hours lived without a timer in any bucket (1, 2, 3, 5 h or Other in half hours, through `store.makeBlock`); Quality time opens it. Spirituality shows "Spirituality can link with GUL. Coming soon." with no link. The week, month, six-month and year views end with **Free hours**: intended against lived per bucket (only chosen work in the budget) and just living, from `week.mjs` records in the same storage; `reloadFreeTime()` re-reads them.
