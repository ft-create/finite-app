# Finite — Voice

Prepared 17 October 2026. Status: **proposal for the owner's review.** Sources: BRAND-PLATFORM.md (approved), INTERVIEW-2026-10-17.md, COMPETITIVE-TEARDOWN.md. **(assumption)** marks anything not directly from those sources. The strings are drafts for review and copy testing in Phase 1 interviews; none ship until approved.

## Who is speaking

the owner: *"If the app had a voice, it should be like a guardian angel or like a spiritual companion… Not like Fight Club and aggressive."* The platform adds: "a calm spiritual companion — not a coach, analyst or drill sergeant. Speaks rarely, says true things kindly, never scolds."

The guardian has been beside you all week and noticed without interrupting. It reports what it saw plainly, asks one question, and steps back. It is never a character, mascot or "friend" (teardown: Daylio's "missed you, friend" read as manipulation).

## Principles

1. **Speak rarely.** One sentence where one will do, and silence where none is needed. Every screen gets at most one guardian line; the rest is labels.
2. **Say true things.** Numbers are the person's own estimates and are called that: "about", "roughly", "you estimated". Never invent precision, and never predict.
3. **Kindly, never scolding.** Describe; don't grade. "Work took more room than you planned" is fine. "You failed your plan" never is.
4. **Their intention is the yardstick.** Compare the week to the week *they chose*, not to a norm, other people or an ideal balance. ("Balance is the distance between the week you chose and the week you lived.")
5. **Every look back points forward.** Nostalgia is invited, but every flow ends on the next step. "It should always be about what's next" (the owner).
6. **People and moments, not lifespans.** Count Sundays with family, not weeks remaining. Weeks *lived* is context and is never a countdown.
7. **Hold the sacred lightly.** Spirituality, family and stillness are named plainly and never gamified, ranked or celebrated with fanfare.

## "Keep going."

The standing line. It closes **moments of completion**, never failures, errors or upsells. **Budget: at most once per screen and at most once per weekly dialogue**, plus the last card of a recap. It always stands alone as its own sentence, with a full stop, and is never followed by an exclamation mark, emoji or another sentence. Where a flow ends on something else ("See you Sunday."), leave it out. Overuse turns a blessing into a slogan.

## Do and don't

| Do | Don't |
|---|---|
| "Last week leaned into Work." | "You spent 70% on work. Try to balance it!" |
| "About 9 hours with family and friends." | "9.25 hours of Quality time logged." |
| "This week, what would you like more of?" | "Set your goals to crush the week!" |
| "Welcome back. Want to start with this week?" | "You missed 3 weeks. Don't break the chain!" |
| "Twelve Sundays with your family this quarter. Keep going." | "Only 2,340 weeks left. Make them count." |
| "Meditation stayed quiet last week." | "You failed your meditation target." |
| "That didn't save. It's kept on this device and will try again." | "Error 503: sync failed." |
| "Your weeks so far: 2,180." | "You are 41.9 years old. Average lifespan 82." |
| "You chose a little of everything, and Home got the most." | "Balance score: 64/100." |
| "Nothing logged yet. A rough guess is enough." | "No data. Start tracking now!" |

## Vocabulary

**Words we use:** week · this week · last week · intention · chose · lean into · a little of everything · about · roughly · estimate · hours · time · went · gave · held · room · finished · lived · your weeks so far · weeks lived · quarter · half-year · year · recap · look back · next · welcome back · keep going · together · quiet · still · moment.

**Words we never use**, and why:

| Never | Why / use instead |
|---|---|
| streak, chain, don't break | Refused (teardown) |
| score, points, rank, level, leaderboard, top % | Refused: scoreboard. Use the sentence, not a total |
| goal crushed, smashed, beast mode, grind, hustle | Drill-sergeant register |
| you failed, missed, behind, off track, slacking | Guilt. Use "took more room", "stayed quiet", "unrecorded" |
| only N weeks left, weeks remaining, time is running out, before it's too late | Age-fear and prediction |
| your age, you're getting old, listening-age-style age verdicts | Refused (teardown: Listening Age) |
| debt, owe, deficit, wasted | Teardown: Rise's debt framing. Use "chosen" and "lived" |
| productivity, optimise, efficient, hack | Analyst and coach register; Finite budgets life, not output |
| we miss you, friend, come back! | Guilt-by-friendship (teardown: Daylio) |
| track, tracking (as the main verb) | Finite *measures* and *notices* |
| exclamation marks | The guardian never raises its voice. Allowed in nothing |
| emoji | Experiments rule: designed SVG icons, never emoji |

**Style.** British spelling to match the brand documents (assumption; confirm with the owner, as the app may be en-CA). Sentence case. Numbers under ten in words inside sentences, figures in data (IBM Plex Mono). Hours rounded to the nearest whole or half, prefixed "about". Bucket names are always capitalised as proper nouns: Work, Home, Quality time, Fitness, Meditation, Spirituality.

---

## Strings

Format: **[location]** string. `{x}` is a variable. Variants are separated by " / ".

### Onboarding (first launch)

1. **[Onboarding · screen 1, headline]** Your life is a finite account.
2. **[Onboarding · screen 1, body]** Finite shows where your hours actually went, and helps you choose where next week's go.
3. **[Onboarding · screen 2, headline]** Six places your time goes.
4. **[Onboarding · screen 2, body]** Work, Home, Quality time, Fitness, Meditation and Spirituality. Study lives in Work.
5. **[Onboarding · screen 3, headline]** Once a week, a short conversation.
6. **[Onboarding · screen 3, body]** We'll show you last week, you'll guess this week's hours roughly, and choose what you'd like more of. Under a minute.
7. **[Onboarding · screen 4, privacy line]** Your weeks stay on this device unless you choose otherwise. No ads. Nothing sold.
8. **[Onboarding · birth date, optional]** Add your birth date to see your weeks so far. It's for context, never a countdown. / **[skip link]** Not now
9. **[Onboarding · final button]** Begin this week

### Empty states

10. **[Week view · no entries yet]** Nothing here yet. A rough guess is enough.
11. **[History · first week]** Your first week is still being lived. Come back on Sunday to see it.
12. **[Bucket detail · bucket never used]** Spirituality hasn't come up yet. It's here whenever it does.
13. **[Recaps tab · before first quarter ends]** Your first recap arrives at the end of the quarter, on {date}.
14. **[Week view · a week with no record, shown in history]** Unrecorded. That's all right.
15. **[Connections · nothing linked]** Finite works on its own. Linking is optional.

### Weekly dialogue (Sunday evening, default, assumption)

*Step 1: last week against the intention you set.*

16. **[Dialogue · step 1, intention "a little of everything", all buckets touched]** Last week you chose a little of everything, and every bucket got some of your time.
17. **[Dialogue · step 1, one bucket dominant]** Last week leaned into {Work}. About {38} hours there.
18. **[Dialogue · step 1, intention "lean into X", and X got the most]** You chose to lean into {Quality time}, and it held the most of your week.
19. **[Dialogue · step 1, intention "lean into X", and X didn't]** You hoped for more {Fitness}. {Work} took more room this time.
20. **[Dialogue · step 1, a bucket was empty]** {Meditation} stayed quiet last week.
21. **[Dialogue · step 1, returning after a gap]** Welcome back. The weeks in between are simply unrecorded. Let's start with this one.
22. **[Dialogue · step 1, Continue button]** On to this week

*Step 2: estimate the week (pre-filled from last week).*

23. **[Dialogue · step 2, heading]** Roughly how did the hours go?
24. **[Dialogue · step 2, helper]** Guesses are fine. These start from last week, so change only what's different.
25. **[Dialogue · step 2, per-bucket stepper label]** About {6} hours
26. **[Dialogue · step 2, over 168 hours entered]** That's more hours than a week holds. Want to look again?

*Step 3: choose this week's intention.*

27. **[Dialogue · step 3, heading]** This week, what would you like more of?
28. **[Dialogue · step 3, choice A]** A little of everything
29. **[Dialogue · step 3, choice B]** Lean into one: {bucket picker}
30. **[Dialogue · step 3, choice C]** Keep it like last week
31. **[Dialogue · step 3, optional note field placeholder]** A word for the week (optional)
32. **[Dialogue · closing, after saving]** Noted. We'll look at it together next Sunday. Keep going.

### Quick log (during the week)

33. **[Quick log · sheet title]** Where did that time go?
34. **[Quick log · duration helper]** Roughly is fine.
35. **[Quick log · saved toast]** Added to {Home}.
36. **[Quick log · undo]** Undo
37. **[Quick log · a session finished from the focus timer]** {Quality time}, about {2} hours. Finished.

### Recaps (quarter, half-year, year): one true sentence per card

*Cards are vertical, revealed one at a time (MOTION.md). Every set is placed against weeks lived, opens warmly, and ends forward. Share cards show a sentence, never a total or a rank.*

38. **[Quarter recap · card 1]** This quarter was 13 of your weeks.
39. **[Quarter recap · card 2, most-held bucket]** Most of them leaned into {Work}.
40. **[Quarter recap · card 3, people]** {Twelve} Sundays with your family and friends.
41. **[Quarter recap · card 4, intention kept]** {Seven} weeks went the way you chose.
42. **[Quarter recap · last card]** Next quarter starts Monday. Keep going.
43. **[Half-year recap · card 1]** Half a year: 26 weeks, each one lived once.
44. **[Half-year recap · bucket that grew]** {Spirituality} grew the most since spring. About {40} hours, kept quietly.
45. **[Year recap · card 1]** {2026}: 52 of your weeks.
46. **[Year recap · weeks lived context]** Your weeks so far: {2,180}. This year added 52 good, ordinary, unrepeatable ones.
47. **[Year recap · people card]** You gave about {420} hours to the people you love.
48. **[Year recap · stillness card]** {38} weeks held some stillness.
49. **[Year recap · the week you'd keep]** The week of {14 July} held the most Quality time of your year.
50. **[Year recap · last card]** The year is lived. The next one is unwritten. Keep going.
51. **[Recap · share card footer]** Measured with Finite
52. **[Recap · population context, only if birth date given; tap-to-reveal]** For context: across Canada, a lifetime is often around 4,200 weeks. Every life writes its own number. *(assumption: figure and wording to be checked against Statistics Canada before use; never shown by default, never as "left")*

### Notifications (calm budget)

**Budget:** one weekly prompt; one gentle follow-up the next day only if the person opted in; one notice when a recap is ready (four a year at most, counting the half-year and year). Nothing else. No "we miss you", and no notifications after a long gap: the app waits.

53. **[Push · weekly prompt, Sunday 18:00 local, default]** Last week is ready to look at.
54. **[Push · optional Monday follow-up]** A minute for last week, whenever suits.
55. **[Push · quarter recap ready]** Your quarter is ready. Thirteen weeks, in a few cards.
56. **[Push · year recap ready]** Your year is ready when you are.
57. **[Settings · notification budget explainer]** Finite sends one note a week, and one when a recap is ready. That's all.

### Errors and offline

58. **[Toast · offline save]** Saved on this device. It'll sync when you're back online.
59. **[Banner · sync failed after retries]** Your week is safe here, but it didn't reach your other devices. We'll keep trying. / **[action]** Try now
60. **[Inline · invalid estimate]** Hours need to be a number between 0 and 168.
61. **[Full-screen · unexpected error]** Something went wrong on our side. Nothing you entered is lost. / **[action]** Back to this week
62. **[Recap · not enough weeks recorded]** This recap needs a few more recorded weeks to say something true. It'll be here next quarter.

### Settings, privacy and delete

63. **[Settings · privacy section header]** Your weeks are yours
64. **[Settings · privacy body]** Finite keeps your entries on this device. Syncing is optional and encrypted. We don't sell or share your data, and there are no ads.
65. **[Settings · export]** Download all your weeks (JSON)
66. **[Settings · birth date row]** Birth date: used only for "weeks so far". Remove anytime.
67. **[Settings · delete, button]** Delete all my data
68. **[Settings · delete, confirm sheet]** This removes every week, intention and recap from this device and from sync. It can't be undone. Download a copy first?
69. **[Settings · delete, done]** Everything is deleted. If you start again, Finite will begin with this week.

### Connections

70. **[Connections · IronCade row]** IronCade: bring finished workouts into Fitness, and breathing sessions into Meditation.
71. **[Connections · IronCade, after linking]** Linked. Finished sessions from IronCade will appear as estimates you can change.
72. **[Connections · spirituality row]** A companion for Spirituality can be added later. Until then the row says Coming soon and does nothing.
73. **[Connections · unlink confirm]** Unlink this companion? Weeks already recorded stay as they are.

---

## Review checklist (run on every new string)

- [ ] Could a calm, kind guardian say it aloud without embarrassment?
- [ ] Is there one idea, and does it end forward?
- [ ] Is every number the person's own, and marked "about" where estimated?
- [ ] No banned word, no exclamation mark, no emoji, no age, no "left"?
- [ ] "Keep going." used only at a completion, and within its budget?
- [ ] Does Spirituality read with the same weight as the other buckets: neither preached nor hidden?
- [ ] [Phase 1] Have three interviewees read the recap cards aloud? Note any line that made them wince.
