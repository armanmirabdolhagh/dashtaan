# Dashtaan — Profile-Driven Onboarding & Fast Log

**Scope:** onboarding rewrite, a new first-class profile object, a phase-aware fast log on the Calendar tab, and a profile editor in Settings.

---

## 1. Problem

Two problems that look separate but share one root cause.

**1. The daily log asks for too much.** `DayEditor` has six tabs (بالینی، خونریزی، ترشحات، انرژی، علائم و درد، رابطه جنسی), and the symptoms tab alone draws from a 22-item catalog with 10 enabled by default. For most users on most days, the correct answer to almost all of it is "nothing." A user who is regular, has mild PMS, isn't sexually active, and isn't worried about her bleeding needs to log exactly one thing — flow, on ~5 days per cycle — and currently has to navigate past everything else to do it.

**2. Features are unfindable.** MRS is behind a Settings toggle a perimenopausal user only finds if she already knows to look. Contraception tracking lives inside `DayEditor`'s clinical tab. DRSP is a collapsed row in Settings Card 3. Pregnancy and postpartum are behind a chevron row. Every one of these is a real feature that the user it was built for will probably never see.

**Shared root cause:** the app already has a user profile — `trackingGoal`, `cycleStage`, `perimenopauseFlag`, `pregnantSince`, `postpartumSince`, `postpartumBreastfeeding`, `contraception`, `drspEnabled`, `enabledSymptoms` — but it was never designed as one. It accreted as independent toggles scattered across four settings sub-pages and one day-editor tab. Nothing reads it as a whole, so nothing can use it to decide what to show.

---

## 2. The idea

Make the profile a first-class concept.

- **Onboarding** becomes the profile builder — branching, so she only sees questions that apply to her.
- **The profile** decides what the daily log surfaces and which features are promoted.
- **Settings** gets one profile editor, replacing the scattered toggles.
- **The engine** keeps detecting everything it can already detect; the profile only ever holds what logs cannot reveal.

This is not "shorten onboarding." Onboarding gets *longer* for some users and much shorter for others. The goal is that every question she sees is one that's actually about her.

---

## 3. Two mechanisms, designed separately

The idea does two different jobs. Conflating them leads to bad design decisions, so they're specified separately below.

| | Subtraction | Acceleration |
|---|---|---|
| **What** | Hide/demote what doesn't apply | Put today's needed inputs on the calendar surface |
| **Who benefits** | Minimal users (regular, no concerns) | Maximal users (symptothermal, contraception, clinical) |
| **Mechanism** | Profile filters tab order, chip sets, feature visibility | Fast-log card on Calendar tab |
| **Success looks like** | She never sees a question that isn't hers | She logs her daily inputs without navigating |

A minimal user gains almost nothing from a fast-log widget — tapping a calendar day and tapping flow is already 2 taps. What she gains is *subtraction*. A symptothermal `prevent` user, who genuinely must log BBT and mucus every single morning, gains almost everything from *acceleration*. Both come from the same profile; neither replaces the other.

---

## 4. Governing principle: ask the unobservable, detect the rest

This bounds the question count by construction, rather than by taste.

**Detect (never ask):** regularity, cycle length, period length, which symptoms actually recur, adherence, whether a feature is used. `analyze()` already computes all of these, and already overrides self-reported `cycleStage` once `rawIntervals.length >= 3`.

**Ask (logs can never show):** life stage, contraception method, what she wants from the app, whether something worries her, whether she's willing to temp daily.

**Consequence:** don't ask her to enumerate her recurring symptoms at onboarding. A new user does not know which of her symptoms recur — that is precisely what `symptomPatterns` computes after two cycles. Ask one binary instead, seed the existing `DEFAULT_ENABLED_SYMPTOMS`, and let detection narrow it later.

---

## 5. Rational segmentation

Not personas — **axes**. Personas would be invented; axes are what actually drive app behavior. Every user sits somewhere on all five.

### Axis A — Life stage
*Determines whether a cycle exists at all, and what "normal" means for it.*

| | Segment | Engine effect |
|---|---|---|
| A1 | Post-menarche developmental (<~2y) | `developmentallyNormal` — irregularity range widens to 21–45 instead of 24–38 |
| A2 | Reproductive | Standard |
| A3 | Perimenopausal | Irregularity expected; MRS relevant; hot-flash note reframed |
| A4 | Pregnant | `pregnantSince` — predictions suspended entirely |
| A5 | Postpartum | `postpartumSince` — predictions suspended, LAM status, return-of-cycle watch |

### Axis B — Cycle suppression
*Determines whether predictions are meaningful at all.*

| | Segment | Effect |
|---|---|---|
| B0 | None | Standard |
| B1 | Combined (قرص/پچ/حلقه) | No ovulation; bleed is a withdrawal bleed, not menstruation. Fertility features are meaningless. Daily pill adherence is a real daily input. |
| B2 | Hormonal LARC (IUD/implant) | Often light or absent bleeding; prediction unreliable |
| B3 | Injectable (depo) | Frequently amenorrhoeic; 6–7 month recovery window |
| B4 | Copper IUD | **No** hormonal suppression — normal cycle, often heavier bleeding |

> **Engine gap:** the current `CONTRACEPTION_METHODS` has three buckets and folds copper IUD into `larc`. Copper IUD must not go through `CONTRACEPTION_RECAL` (there is no hormonal recovery window) and should instead raise the heavy-bleeding path. This needs a fourth bucket.

### Axis C — Intent
*What she wants from the app. Multi-valued — these are not mutually exclusive.*

| | Segment | Surfaces |
|---|---|---|
| C1 | Body literacy | Baseline only |
| C2 | Avoid pregnancy | Fertile window, `trackingGoal='prevent'` + safety framing |
| C3 | Achieve pregnancy | Fertile window, `trackingGoal='conceive'` |
| C4 | Symptom/mood understanding | Symptom chips, DRSP |
| C5 | Clinical documentation | PBAC, DoctorPage, TestsPage, reports |

### Axis D — Effort willingness
*How much she will actually log daily. The single biggest driver of prediction quality.*

| | Segment | Fast log |
|---|---|---|
| D1 | Minimal | Flow only |
| D2 | Moderate | Flow + symptoms |
| D3 | Full symptothermal | BBT + mucus daily, LH near ovulation |

### Axis E — Privacy context
*Deliberately **not** asked at onboarding — see §11.*

| | Segment |
|---|---|
| E1 | Standard |
| E2 | Needs concealment (lock / decoy mode) |

### Common combinations

These fall out of the axes; they are not separately configured.

| Segment | A | B | C | D | Profile result |
|---|---|---|---|---|---|
| Minimal tracker | A2 | B0 | C1 | D1 | Flow only. Fast log usually empty. |
| Symptom seeker | A2 | B0 | C4 | D2 | Symptom chips, DRSP offered |
| Conceiving | A2 | B0 | C3 | D3 | Full symptothermal |
| Avoiding | A2 | B0 | C2 | D3 | Full symptothermal + safety gate |
| On contraception | A2 | B1–B3 | C1 | D1 | Pill adherence; fertility features off |
| Teen | A1 | B0 | C1/C4 | D1 | Wide normal ranges, education-forward |
| Perimenopause | A3 | B0/B4 | C4/C5 | D2 | MRS, hot flash, no fertility confidence |
| Pregnant | A4 | — | — | — | Nearly everything off |
| Postpartum | A5 | B0–B2 | C1 | D1 | LAM, return-of-cycle watch |
| Clinical | A2/A3 | any | C5 | D2 | PBAC, doctor, tests, reports |

---

## 6. Profile schema

One object, persisted alongside the existing top-level fields, and **included in `backupProfile.js` and handled by `applyDecoyStrip`**.

```js
profile = {
  // Axis A
  lifeStage: 'menarche' | 'reproductive' | 'perimenopause' | 'pregnant' | 'postpartum' | 'undisclosed',
  menarcheApprox: 'YYYY-MM' | null,   // NEW — anchors developmentallyNormal (see §11.1)

  // Axis B — reuses existing `contraception`, with a new bucket
  // contraception: { method: 'shortActing'|'larc'|'injectable'|'copperIud'|null, since, stoppedAt }

  // Axis C — multi-valued
  intents: Array<'literacy'|'avoid'|'conceive'|'symptoms'|'patterns'|'bleeding'|'clinical'|'undecided'>,

  // Axis D
  effort: 'minimal' | 'moderate' | 'full',

  // Bookkeeping
  version: 1,
  completedAt: 'YYYY-MM-DD',
  lastReviewedAt: 'YYYY-MM-DD',
}
```

Existing fields stay where they are and are **written by** the profile rather than replaced: `trackingGoal`, `cycleStage`, `perimenopauseFlag`, `pregnantSince`, `postpartumSince`, `postpartumBreastfeeding`, `drspEnabled`, `enabledSymptoms`. This keeps `analyze()`'s signature untouched.

---

## 7. Onboarding question set

> **Status 2026-11-29 — read this before the tables below.** The question set below is the 2026-08
> design. The code (`src/onboardingFlow.js`, its predicates and `answeredDraft`) is the source of
> truth, and differs from these tables in these ways (five entries):
> - **Stale answers are never saved.** `answeredDraft` resets every answer to a question that is no
>   longer on her path, or that her screens never offered, before anything is written or the path is
>   computed. Going back and forward still restores what she entered.
> - **Q1:** the menarche option reads «کمتر از سه سال از اولین پریودم می‌گذره». Q1a's month picker
>   starts empty, offers this year and four back, nothing in the future. Q1b asks about EXCLUSIVE
>   breastfeeding in Settings' own words (LAM's condition), and its date is required.
> - **Q2** for a menarche girl asks about hormonal MEDICATION, without the copper IUD (same ids).
>   For everyone the «none» card reads «هیچ‌کدوم از اینها / ترجیح می‌دم نگم».
> - **Q3** date pickers start empty («بعدی» waits for a real pick) and allow nothing after today.
>   «یادم نیست — بعداً ثبت می‌کنم» is a real skip: nothing is seeded and Q4 leaves her path. Seeded
>   days are plain `medium` only; the prior period (Q5 known) is whole, not one day.
> - **Q5:** «فاصلهٔ دو پریودت معمولاً چند روزه؟»; nothing pre-selected until she taps.
> - **Q6** for a menarche girl offers no `conceive`/`avoid` (still in «پروفایل من»); the
>   `symptoms`/`patterns` sub-lines name DRSP only where onboarding switches it on
>   (`intentSubKeyFor`). `avoid` and `conceive` cancel each other.
> - **Q7** states its question and starts with neither card selected; «بعدی» waits for a tap.
> - **Q9 is an information screen, not a question** (see Q9 below). On a hormonal method it says no
>   daily temping is needed.
> - Every date screen has the شمسی/میلادی toggle. The finishing message says «اولین پیش‌بینی…
>   آماده است» only when a period was seeded (`welcomePingKey`).

**Implementation note:** do *not* build this as a nested decision tree (`IF 4 then 2 then…`). Give each question a `shouldAsk(profile)` predicate evaluated against the profile built so far. Same behaviour, individually testable, and adding or reordering a question is one entry instead of a tree rewrite.

Every question carries a visible «بعداً می‌تونی از تنظیمات عوضش کنی».

---

### Q1 — Life stage
**«الان در چه مرحله‌ای هستی؟»** · single-select · always asked

| Option | Writes |
|---|---|
| «کمتر از دو سال از اولین پریودم می‌گذره» | `lifeStage='menarche'`, `cycleStage='new'` → **Q1a** |
| «باردارم» | `lifeStage='pregnant'`, `pregnantSince=today` → **done** |
| «به‌تازگی زایمان کردم» | `lifeStage='postpartum'` → **Q1b** |
| «فکر می‌کنم به یائسگی نزدیک شدم» | `lifeStage='perimenopause'`, `perimenopauseFlag=true` |
| «هیچ‌کدوم» | `lifeStage='reproductive'` |
| «ترجیح می‌دم نگم» | `lifeStage='undisclosed'` — treated as reproductive, nothing hidden |

*Why first:* it gates more downstream behaviour than any other answer, and it makes the pregnant/postpartum paths collapse to 1–2 questions instead of the current six meaningless ones.

**Q1a** (if menarche) — **«اولین پریودت تقریباً کِی بود؟»** · year/month picker + «یادم نیست»
→ `menarcheApprox`. See §11.1 for why this matters.

**Q1b** (if postpartum) — delivery date + **«الان شیر می‌دی؟»** toggle
→ `postpartumSince`, `postpartumBreastfeeding`. Reuses `PostpartumSettings`' existing two fields.

---

### Q2 — Contraception
**«الان از روش پیشگیری از بارداری استفاده می‌کنی؟»** · single-select
`shouldAsk`: `lifeStage !== 'pregnant'`

| Option | Writes |
|---|---|
| «قرص، پچ یا حلقه» | `contraception.method='shortActing'` |
| «آی‌یو‌دی هورمونی یا ایمپلنت» | `'larc'` |
| «آمپول سه‌ماهه (دپو)» | `'injectable'` |
| «آی‌یو‌دی مسی (بدون هورمون)» | `'copperIud'` ← new bucket |
| «نه» / «ترجیح می‌دم نگم» | `null` |

*Why separated from Q1:* contraception is orthogonal to life stage. A perimenopausal woman can be on the pill; a breastfeeding postpartum woman on a progestin-only pill is extremely common; a teenager may be on it for dysmenorrhoea. Folding it into a single-select life-stage question forces a false exclusive choice and silently loses one of the two facts.

---

### Q3 — Last period start
Date picker + «تاریخ دقیق را به یاد ندارم» (existing fallback)
`shouldAsk`: `lifeStage ∉ {pregnant, postpartum}`
Required — the engine cannot cold-start without it.

### Q4 — Period length
Stepper, default 5, skippable (unchanged from current step 3)
`shouldAsk`: same as Q3

### Q5 — Cycle length
**«معمولاً می‌دونی از شروع یه پریود تا شروع پریود بعدی چند روز طول می‌کشه؟»**
`shouldAsk`: same as Q3, and `lifeStage !== 'menarche'`

| Option | Writes |
|---|---|
| «آره، حدوداً ــ روز» + stepper | `cycleLength=n`, `cycleStage='regular'` |
| «نه، خیلی متغیره» | `cycleStage='irregular'` |
| «نمی‌دونم» | `cycleStage=null` — engine uses its conservative pending window |

*Change from current:* the shipped step 4 asks her to self-classify as منظم/نامنظم — a clinical self-assessment. This asks a fact she can actually answer. The engine's own measurement overrides it after three intervals regardless.

---

### Q6 — Intent · **the core question**
**«کدوم یکی از اینها برات مهمه؟ (هر چندتا که خواستی انتخاب کن)»** · **multi-select**
`shouldAsk`: `lifeStage !== 'pregnant'`

| Option | Writes | Turns on |
|---|---|---|
| «فقط می‌خوام بدنم رو بهتر بشناسم» | `'literacy'` | Baseline |
| «علائم قبل از پریودم اذیتم می‌کنه» | `'symptoms'` | Symptom chips (default 10) |
| «نگرانم که ناخواسته باردار بشم» | `'avoid'` | → **Q7** |
| «می‌خوام باردار بشم» | `'conceive'` | `trackingGoal='conceive'` → **Q9** |
| «خونریزیم گاهی زیاد یا نگران‌کننده‌ست» | `'bleeding'` | PBAC promoted, bleed classification |
| «می‌خوام بدونم علائمم الگوی مشخصی دارن یا نه» | `'patterns'` | DRSP offered |
| «دارم مسیر پزشکی/تشخیصی رو دنبال می‌کنم» | `'clinical'` | DoctorPage, TestsPage, reports promoted |
| «الان مطمئن نیستم» | `'undecided'` | Default profile; re-asked after 2 cycles |

**Asked to everyone, not just irregular users.** Regularity and concerns are orthogonal — a perfectly regular woman can have PMDD-grade PMS, can be trying to conceive, can be worried about pregnancy. Gating this on irregularity silently drops all three into a minimal profile that is wrong for them.

**Directionality matters.** «می‌خوام دقیق بدونم کی تخمک‌گذاری دارم» is *not* usable as an option: it's the mechanism, not the goal — someone conceiving and someone avoiding both want it, and they map to opposite `trackingGoal` values with opposite safety semantics. Ask the goal; ovulation precision is the consequence.

---

### Q7 — Prevent-mode safety gate
`shouldAsk`: `intents.includes('avoid')`

Shows the existing FAM warning copy verbatim, then:

| Option | Writes |
|---|---|
| «آره، می‌خوام دشتان روزهای پرخطر رو نشونم بده» | `trackingGoal='prevent'` → **Q9** |
| «نه، فقط خواستم بدونی» | `trackingGoal` stays `'track'`; bleeding/symptom features still on |

**This screen is mandatory and must not be optimised away.** «نگرانم باردار بشم» is a much weaker statement than "I am using this app as my contraception." Most women who tick it are vaguely worried, not relying on it. Mapping the checkbox silently to `trackingGoal='prevent'` both over-claims what she said and bypasses the safety copy that currently guards that mode (including the `confirm()` in `Settings.jsx`).

---

### Q9 — Effort / symptothermal commitment
`shouldAsk`: `trackingGoal ∈ {prevent, conceive}`

> **Superseded 2026-11-29: Q9 is now an INFORMATION screen.** Its answer gated nothing after
> 2026-08-16 (BBT + mucus come from the goal), and «فعلاً نه» promised calendar-only predictions
> while the temperature prompt still appeared daily. It now tells her she will be asked daily in
> «ثبت سریع» and that a missed day is fine; the precaution box shows to every prevent user; on a
> hormonal method it says she does not need to temp. `effort` stays in the schema, 'minimal'. The
> table below is the original design, kept for the record.

> «برای اینکه دشتان بتونه روز تخمک‌گذاری رو واقعاً تشخیص بده — نه فقط از روی تقویم حدس بزنه — لازمه هر روز صبح قبل از بلند شدن از تخت دمای بدنت رو ثبت کنی.»

| Option | Writes |
|---|---|
| «آره، انجامش می‌دم» | `effort='full'` — BBT + mucus enter the fast log |
| «فعلاً نه» | `effort='moderate'` — calendar-based prediction + honest accuracy note |

If `trackingGoal='prevent'` **and** `effort!=='full'`, show the existing precaution copy: unlogged days in the sensitive window are marked fertile for safety.

*Change from current step 1:* the shipped version asks for this commitment as the **second** screen, before she has used the app once, and frames it as «یک توافق مهم». Moving it behind a stated goal means only the users for whom it's load-bearing ever see it.

---

### Q10 — MRS offer
`shouldAsk`: `lifeStage === 'perimenopause'`

**«می‌خوای هر چند وقت یک‌بار یه پرسش‌نامهٔ کوتاه دربارهٔ شدت علائمت پر کنی تا روندش رو در طول زمان ببینی؟»** · yes/no

MRS is deliberately **periodic, not daily** — it must not enter the daily fast log. "Yes" enables it and schedules a periodic due-nudge; "no" leaves it available in the profile page.

---

### Path lengths

> **Corrected 2026-11-29** (from the predicates, `questionsFor`): pregnant 1; postpartum 4 (+2 if
> she ticks avoid); minimal reproductive 6, or 5 if she skips the date; teen 6, or 5 skipping the
> date; perimenopause 7; conceiving 7; avoiding 8. The table below was never right (see the note at
> the top of `onboardingFlow.js`).

| Segment | Questions |
|---|---|
| Pregnant | **1** |
| Postpartum | **2** |
| Minimal reproductive | 5–6 |
| Teen | 5–6 |
| On contraception | 6 |
| Perimenopause | 7 |
| Conceiving | 8 |
| Avoiding pregnancy | 9 |

Current shipped flow is 3–6 for everyone. The new flow is comparable for the middle, dramatically shorter where it currently wastes the most time (pregnant users today answer "when was your last period / how long is your cycle / are you regular" — all meaningless — then must find `PostpartumSettings` on their own), and longer only for users getting real functionality in return.

---

### First-run language (2026-12-13)

A clean first run opens in the phone's language: `src/localeDetect.js` matches
`navigator.languages` by base language (`ar-SY` → `ar`) against `availableLocales()`, Persian
otherwise. The first question carries a language switch, a native `<select>` of endonyms from
`src/languageNames.js` (the one list; `tabs/Settings.jsx` re-exports it). Detection runs only in
`Root.jsx`'s clean-first-run branch, so any stored locale (returning user, restored backup, wiped
vault) wins. `Root.jsx` sets the locale for DISPLAY only (module `setLocale` + `<html lang/dir>`)
and parks it in `writes.locale`; App.jsx persists it through `setAppLocale`, still the single writer.
App.jsx's locale state starts from `getLocale()`, not `'fa'`, so its first render after the
hand-over is not one frame in the wrong language or direction. Only the picked bundle loads
(`ensureOwnBundle`), and a bundle that cannot load leaves the screen as it was rather than drawing
Persian left-to-right. Pinned by `test/first-run-locale.test.js`.

`setAppLocale` is async, and `localeTargetRef` covers its window. It holds the language she last
CHOSE, which leads the on-screen `locale` until that bundle loads. The render-scope `savedStateRef`
line re-applies it, so a re-render in that window can no longer make the next unrelated `saveAll`
store the old language back; and `setAppLocale`'s `.then` drops a superseded pick whose bundle lands
late. Pinned by `test/locale-save-race.test.js`, through the Settings picker.

## 8. Fast log — profile × phase

The fast log is a single card on the **Calendar tab**, above the month grid. It shows **today's** inputs only. `DayEditor` is unchanged and remains the full surface, reached by tapping any day.

**The key move: content is determined by profile × phase, not profile alone.** `a.phase` already exists (`menstrual|follicular|ovulation|luteal|pms`) and Calendar already consumes it for `MicroInsight` and `phaseRemaining`.

### Resolution order (cap is dynamic, 2–4 — see §12 item 4)

> `fastLogCap(profile)` in `profileControls.js` returns 2, 3 or 4 by counting SIGNALLING intents
> (`undecided` excluded). The cap decides how many of the results below
> survive the slice.

1. `contraception.method === 'shortActing'` → **pill adherence toggle**. Daily, phase-independent. Currently buried in `DayEditor`'s clinical tab.
2. `phase === 'menstrual'` **or** `entry.flow != null` → **flow picker**
   - \+ if `intents.includes('bleeding')` → **PBAC quick counter**
   - \+ if `intents.includes('symptoms')`, `a.painPatternNote`, or `entry.pain != null` → **pain** (adults; 2026-10-14)
3. `trackingGoal ∈ {conceive, prevent}` **and no hormonal method** (`!a.contraception`) → **BBT input + mucus picker**. Daily-morning, phase-independent for symptothermal users. (Was `effort === 'full'` until 2026-08-16; the hormonal exclusion is 2026-11-29 — the engine does not use BBT on hormonal days.)
4. `phase ∈ {follicular-late, ovulation}` and `trackingGoal ∈ {conceive, prevent}` → **sex toggle**, plus **LH strip** when there is no hormonal method (2026-11-29)
5. `phase ∈ {luteal, pms}` and `intents.includes('symptoms')` → **top symptom chips**, from `symptomPatterns`' real verdicts in the engine's order (premenstrual, mid-cycle, recurring; never `'insufficient'`), else her enabled symptoms (`topSymptomIds`, updated 2026-11-24)
6. `drspEnabled` → **DRSP entry link** (its own form; a link, not inline)
7. `phase === 'pms' && !a.noPeriodNote` (period due or overdue) and no flow yet → **flow picker**, LAST so the cap trims it before her own controls (2026-10-14; also in the menarche and decoy branches)
8. Otherwise → **empty state**

Always ends with a «ثبت کامل» link that opens `DayEditor` on the tab matching what was surfaced.

### The empty state is the differentiator

> «امروز چیزی برای ثبت نیست.»

For a minimal user on a follicular Tuesday, the honest answer is *nothing*. Every competing tracker's quick-add exists to maximise taps and sessions. Given who uses Dashtaan — including users who may need to be in and out of the app quickly — minimising time-in-app is a defensible product position, not a compromise. Ship the empty state deliberately; don't fill it.

### Prediction-suspended states
`lifeStage ∈ {pregnant, postpartum}` → no fast log at all. Calendar already replaces the headline for these; the fast log follows suit.

---

## 9. Settings — the profile editor

One new page, **«پروفایل من»**, at the same tier as `NotificationSettings` / `SymptomSettings`. It shows every onboarding answer as an editable row plus the derived state, and absorbs the currently scattered controls:

| Currently | Moves to |
|---|---|
| `perimenopauseFlag` toggle (Settings Card 3) | Life-stage row |
| `PostpartumSettings` chevron | Life-stage row |
| Contraception (inside `DayEditor` clinical tab) | Contraception row |
| `DrspRow` (Settings Card 3) | Intent row |
| `SymptomSettings` chevron | Intent row (keeps its own page) |
| `trackingGoal` segmented control (Settings Card 1) | Intent row |
| MRS chevron | Life-stage row (perimenopause only) |

Settings Card 1 keeps display preferences (calendar system, theme). Cards 2–3 collapse into this page.

### Demote, don't hide

> **The «بیشتر» expander is gone in the PWA and Android.** The day sheet's closed rows are short, so every row is shown and the profile only ORDERS them. `orderDayTabs` still returns `primaryCount` because the iOS port still draws the expander. The text below is the original rule; "never remove" still holds.

The profile sets `DayEditor`'s **tab order and default tab**, and pushes irrelevant tabs behind a «بیشتر» expander. It must **not** remove them. Hard-hiding recreates exactly the "I can't do X unless Y" bug class the codebase already has a dedicated skill for chasing — and a user whose situation changes before she updates her profile would otherwise hit a dead end.

### Today outranks the profile: the forecast pin

The profile is what she told us **months ago**. The calendar forecast is what is happening to her
**today**, and for two tabs today wins:

| The day the calendar predicts | Tab pinned into the first two slots |
|---|---|
| bleeding — a predicted period day, **or** a day she actually logged flow | «خونریزی» (`bleed`) |
| fertile — the predicted ovulation window | «ترشحات» (`discharge`) |

`FORECAST_PINNED_SLOTS = 2` in `profileControls.js` is the guarantee: on those days the tab is
reachable without the «بیشتر» expander, whatever her intents say. `forecast.js`'s `dayForecast()`
supplies the two booleans, from the **same projection the calendar grid paints** — so the tab that
comes forward is the one whose colour she just tapped.

Three deliberate limits, each with a vector:

- **`fertile` pins `discharge`, not `clinical`.** Cervical mucus is the ovulation signal every user
  has — no thermometer, no strips — and `engine.js` already calls `eggwhite` the fertile-window
  signal. `clinical` (BBT + LH) is the equipment version of the same question and already scores 30
  for anyone whose intent is conceive/avoid. Pinning both would spend both slots on ovulation and
  push bleeding off a day that is legitimately both.
- **The pin never moves the default tab.** Which panel is *open* when the day editor appears is a
  separate decision from strip order (§9's own `sex`-is-never-the-landing-tab rule is the
  precedent), and the forecast is not allowed to make it.
- **The pin cannot cause demotion.** It runs on the finished order and never touches `score`, so
  `hasSignal` — and therefore `primaryCount` — is unchanged. A user with no profile signal still
  sees all six tabs.

Pregnancy, postpartum and decoy need no special case, and that was checked rather than assumed.
Predictions are suspended in the first two, so `forecastWindows()` returns empty sets and `fertile`
is never true there (`bleeding` still can be, from real logged flow, which is correct). Under decoy,
`mucus`/`discharge`/`bbt`/`lh` are all `strip: false` in `DECOY_FIELD_REVIEW` — "fertility ladder,
same category as flow" — and every tab already survives decoy because §9 demotes rather than hides,
so pinning one forward exposes no category the decoy view was hiding. **If any of those fields is
ever reclassified as stripped, this pin must be revisited.**

**Bleeding floor.** «خونریزی» is never further back than the second tab, on
any day, for any profile (`BLEED_MAX_INDEX`). Profile scores only reward `bleed` for the «خونریزی»
or «بالینی» intent, so a conceive/avoid + symptoms profile ranked it fifth of six on every day the
forecast did not pin it. It is a position floor, not a score, and it never takes the first slot
(temperature stays first for the cohort that ranks it) or the landing tab. On a fertile day the pin
owns two slots and the floor steps back to the third; PMS days keep their own fixed order, which
already holds bleeding within the first three.

---

## 10. Profile drift — declare once, detect forever

A one-time answer goes stale. Each field needs a defined refresh path.

| Field | Refresh |
|---|---|
| `lifeStage='pregnant'` | After ~10 months: «هنوز باردار هستی؟» |
| `lifeStage='postpartum'` | After 12 months: offer graduation to `reproductive` |
| `lifeStage='menarche'` | ~~Auto-graduates via `developmentallyNormal` (12 cycles or 548 days)~~ **Corrected 2026-11-30:** only the ENGINE graduates (`developmentallyNormal`, calendar-only, 1095 days); the stored stage never moved on and kept the teen quick log and wiki allowlist forever. `profileDriftMenarche` now asks after `MENARCHE_REVIEW_DAYS` (1095, the option's own «کمتر از سه سال»), anchored on `menarcheApprox`, else the later of `completedAt`/`lastReviewedAt`. Asks; never rewrites. |
| `contraception` | `DayEditor` already has a stop action; `CONTRACEPTION_RECAL` handles recovery |
| `cycleStage` | Already overridden by measurement at `rawIntervals.length >= 3` |
| `intents=['undecided']` | Re-ask after 2 completed cycles |
| Symptom set | Promote a symptom seen in ≥3 of last 4 cycles; demote one unlogged for 3 cycles |

### Recommendation: propose, don't silently change

When detection disagrees with declaration, **surface a proposal** rather than adapting silently:

> «تو سه دورهٔ اخیر «گرفتگی عضلانی» رو ثبت کردی. بذارمش توی ثبت سریع؟» [آره] [نه]

Silent adaptation is smoother, but this app's entire positioning is honesty about what it knows and doesn't — `predictionPending`, the soft due-date phrasing, the "this is not a diagnosis" copy throughout. An app that quietly rearranges itself contradicts that. A proposal also gives her a natural moment to correct a profile that has drifted, which nothing else in the design provides.

---

## 11. Correctness notes

### 11.1 `developmentallyNormal` is anchored to the wrong event

`engine.js` graduates a `cycleStage='new'` user at 12 logged cycles **or** 548 days since `starts[0]` — the first *logged* period start. For a user who installs the app today, that clock starts today, not at menarche.

A girl 22 months post-menarche installs Dashtaan, answers «کمتر از دو سال»، and is treated as developmentally normal for another 1.5 years — until roughly 3.5 years post-menarche — with the widened irregularity range (21–45 instead of 24–38) suppressing flags that entire time.

**Fix:** capture `menarcheApprox` (Q1a) and anchor `DEVELOPMENTAL_DAY_SPAN` to it, falling back to `starts[0]` only when she answers «یادم نیست».

### 11.2 Copper IUD needs its own bucket
`CONTRACEPTION_METHODS` currently folds copper IUD into `larc`. Copper IUD has no hormonal suppression: it must bypass `CONTRACEPTION_RECAL` entirely (there is no return-to-fertility window) and should raise the heavy-bleeding path instead, since heavier bleeding is its most common side effect.

### 11.3 Decoy mode
`pregnantSince` / `postpartumSince` are top-level profile fields that `applyDecoyStrip` does not touch — already noted as a fixed issue in `Calendar.jsx`'s headline. The new `profile` object has the same exposure and must be handled explicitly: under decoy, «پروفایل من» shows a neutral default state, and the fast log falls back to flow-only.

### 11.4 Backup / import
`profile` must be added to `backupProfile.js` and to the import path, with a `version` field so a v1 profile restored into a later build migrates rather than being dropped.

### 11.5 The prevent-mode safety gate must survive
`trackingGoal='prevent'` currently fires an explicit FAM warning at onboarding and a `confirm()` in Settings. Both must be preserved — Q7 in this spec, and the profile-editor row.

---

## 12. Decisions

1. **Silent vs. proposed adaptation** — **Propose.** `profileProposals()` ships
   proposals; nothing adapts silently.
2. **`lifeStage='undisclosed'`** — **Show everything.** Two facts settle it. It is the DEFAULT `lifeStage` (`App.jsx`'s initial state and `engine.js`'s sanitizer fallback), so "minimal" would silently degrade every user who never finished onboarding, not just those who chose to withhold. And its own onboarding sub-label already promises «هیچ بخشی از برنامه محدود نمی‌شه» — choosing minimal would break a promise already made to users.
3. **Privacy question at onboarding** — **Not asked.** Onboarding does not ask "do you need to hide this app," because asking it is itself dangerous if someone is watching over her shoulder. Lock/decoy stays discoverable in Settings.
4. **Fast-log cap** — **Dynamic.** `fastLogCap(profile)` in `profileControls.js` returns 2–4 by counting SIGNALLING intents. `undecided` is excluded — an explicit "I don't know yet" is not a request for more controls — which falls out neatly against `EXCLUSIVE_INTENTS`: both `literacy` and `undecided` deselect everything else, so either answer lands at ≤1 signalling intent and gets the smallest card, which is what both answers mean. Deliberately NOT keyed on `profile.effort`; `rankLogControls`' own comment records that gating on effort was wrong.
5. **Q6 exclusivity** — **Exclusive.** `toggleIntent()` makes «فقط می‌خوام بدنم رو بهتر بشناسم» and «الان مطمئن نیستم» deselect the others.

---

## 13. What this does *not* change

- `analyze()`'s signature — the profile writes into existing fields.
- `DayEditor`'s six tabs — reordered and demoted, never removed.
- Any clinical copy — all existing reviewed strings are reused verbatim.
- The engine's measurement-over-self-report precedence — unchanged and relied upon.

---

## 14. Rules the implementation must keep

These fail silently, and mostly unsafely, if broken. `../AGENTS.md` repeats the short form.

- **`needsProfileSetup(profile)` is `profile == null`, never `completedAt == null`.** Every consumer
  reads `displayProfile`, which under decoy is the frozen `DECOY_PROFILE` with a null `completedAt`;
  a `completedAt` test would show "finish setting up your profile" to every decoy user and lead her
  to the page listing her life stage and intents.
- **`LIFE_STAGE_OPTIONS` and `INTENT_OPTIONS` are each the one list**, shared by onboarding and
  «پروفایل من». Order is content: specific states, then «هیچ‌کدوم», then «ترجیح می‌دم نگم». A test pins
  both tail positions and that only one `LIFE_STAGE*` export exists.
- **The DRSP auto-start only ever writes `drspEnabled: true`.** The key is absent otherwise, and
  `saveAll` reads `undefined` as "leave the device's value alone", so re-running onboarding can never
  switch off a form she has been filling in. It is gated by a life-stage **allowlist**, so an unknown
  stage fails closed; `undisclosed` is excluded. The window is a prompt window, not a feature flag:
  when it closes the fast log stops prompting and `DrspCard` stays in the day editor.
  `drspPromptSince: null` means unlimited; absent never reads as expired.
- **The `avoid` intent is a priority, not a mode (§11.5).** While `intents ∋ avoid` and
  `trackingGoal !== 'prevent'`, a note points at «هدف ردیابی», which does change behaviour and carries
  the confirm.
- **`profile.effort` gates nothing.** BBT and mucus come from `trackingGoal ∈ {conceive, prevent}`.
  `test/profile-controls.test.js`'s "influences NOTHING" vector is the tripwire.
- **Profile drift proposes; it never adapts silently.** `PROFILE_PROPOSAL_ACTIONS` is the contract
  with `App.jsx`'s `onAction` switch: a proposal naming an unhandled action is a dead button. The
  postpartum proposal at 365 days is what makes the engine's unbounded breastfeeding branch safe.
- **`defaultTab` is never `'sex'`**, however high it ranks. Emergency contraception lives on the sex
  tab; the method lives on «پروفایل من».
- **The fast log's empty state is absence.** `FastLogPanel` sits at the top of today's day sheet and
  renders nothing when it has nothing to offer.
- **The adolescent minimum fast log is gated to `menstrual` and `pms`** (plus a day she already
  logged pain or energy herself), never shown every day.
- **A clean first run draws onboarding from `Root.jsx` before `App.jsx` loads**, and nothing on first
  paint imports App, components, engine or icons (`guardFirstPaint`).
- **A clean first run opens in the phone's language** (2026-12-13): `localeDetect.js` matches
  `navigator.languages` by base language (`ar-SY` → `ar`) against `availableLocales()`, Persian
  otherwise, and the first question carries a language switch (a native `<select>` of endonyms from
  `languageNames.js`). Detection runs only in `Root.jsx`'s clean-first-run branch, so any stored
  locale — returning user, restored backup, wiped vault — wins. `Root.jsx` sets the locale for
  DISPLAY only (module `setLocale` + `<html lang/dir>`) and parks it in `writes.locale`; App.jsx
  persists it through `setAppLocale`. App.jsx's locale state starts from `getLocale()`, not `'fa'`,
  so its first render after the hand-over is not one RTL frame under an English user. Only the
  picked bundle loads (`ensureOwnBundle`), and a bundle that cannot load leaves the
  screen as it was rather than drawing Persian left-to-right.
- **`setAppLocale` is async, and `localeTargetRef` covers its window** (2026-12-13). It holds the
  language she last CHOSE, which leads the on-screen `locale` until that bundle loads. The
  render-scope `savedStateRef` line re-applies it, so a re-render in the window can no longer make
  the next unrelated `saveAll` store the old language back. And `setAppLocale`'s `.then` drops a
  superseded pick whose bundle lands late. `test/locale-save-race.test.js` drives both through the
  Settings picker.
- **The Calendar tour opens by itself once**, right after onboarding; never under decoy, while
  locked or mid-boot, or for an already-onboarded user. Every other tour is the header `?`.
- Test the flow by replaying `nextQuestionId()`, not with hand-built drafts, and assert that each
  answer changes something downstream.
