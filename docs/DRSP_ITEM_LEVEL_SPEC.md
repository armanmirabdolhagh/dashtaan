# Item-level DRSP severity tracking

Dashtaan can record the Daily Record of Severity of Problems (DRSP) item by item: all 24 items,
20 of them scored 1–6, in a per-day `drsp` field. It derives the quick-log symptom chips from those
answers, shows a clinician-readable grid in the doctor report, computes the C-PASS dimensions, and
reports patterns in Insights using the existing «الگوی علائم در سیکل» cards, with the actionable
output routed into "Quick Questions for the Doctor". It is opt-in and additive: `symptomPatterns`
(`engine.js`, `ENGINE_SCIENCE_EXPLAINER.md` §9) still runs on tap-log data. The app never emits a
PMDD or MRMD verdict (§2); C-PASS steps 8–10 are out of scope by design.

Two constraints fail silently if got wrong: **storage keys are canonical DRSP numbers, never screen
order** (§4a), and **per-item data sufficiency must gate scoring**, because C-PASS dimensions 3 and 4
fail *open* on missing data (§6.4).

---

## 1. What the instrument actually requires

The DRSP (Endicott, Harrison & Nee 2006) is a **24-item daily self-report**, items rated **1–6**
(not present → extreme). Items 20 and 22–24 are excluded from DSM-5 scoring, leaving **20 scored
items** mapping to **11 DSM-5 symptom domains**. It is prospective and requires **≥2 symptomatic
cycles**.

The scoring algorithm is **C-PASS** (Eisenlohr-Moul et al. 2016). Per DRSP item, per cycle, four
dimensions must all pass:

| # | Dimension | Rule |
|---|---|---|
| 1 | Absolute severity | max premenstrual rating **≥ 4** |
| 2 | Duration | **≥ 2** premenstrual days with rating ≥ 4 |
| 3 | Relative cyclical change | `(premMean − postMean) / (userMaxRatingEver − 1) × 100 ≥ 30` |
| 4 | Absolute clearance | max **postmenstrual** rating **≤ 3** |

Then: item passes → its DSM-5 domain passes (any one item in the domain suffices) → cycle-level
diagnosis needs **≥1 core emotional domain** (Depression / Anxiety / Mood Lability / Anger) for
MRMD, **plus ≥5 domains total** for PMDD. Two such cycles for a person-level diagnosis.

C-PASS phase definitions: **premenstrual = day −7 … −1**; **postmenstrual = day 4 … 10 of the
*next* cycle**. Note the unit: a C-PASS "cycle" is a *perimenstrual span* straddling one bleed
onset, not a bleed-to-bleed cycle. This differs from how `symptomPatterns` currently frames a
cycle and is the single most consequential structural difference (see §5).

Sources: [DRSP reliability/validity — PubMed 16172836](https://pubmed.ncbi.nlm.nih.gov/16172836/) ·
[C-PASS — Am J Psychiatry](https://psychiatryonline.org/doi/10.1176/appi.ajp.2016.15121510) ·
[C-PASS cycle-level worksheet (PDF, UNC)](https://www.med.unc.edu/psych/wmd/wp-content/uploads/sites/799/2018/07/CPASSWorksheet.pdf) ·
[IAPMD on DRSP](https://faq.iapmd.org/en/articles/8232981-what-is-drsp-and-why-is-it-important-for-pmdd-diagnosis-and-research)

**Add these citations to `MENSTRUAL_SCIENCE_REFERENCES.md` when this ships, not before** — the
references doc is for adopted claims.

---

## 2. The hard constraint: Dashtaan must not run C-PASS to a verdict

`AGENTS.md`: *"Clinical/health copy must be non-diagnostic."* C-PASS's terminal output is literally
a DSM-5 diagnosis (`NO CYCLE DIAGNOSIS` / `MRMD` / `PMDD`). An offline app with no clinician in the
loop must not emit that, and a Persian-language app for users who may have poor psychiatric-care
access must especially not emit it.

**Therefore the scope of this feature is: collect DRSP-shaped data faithfully, compute the
per-item / per-domain C-PASS dimensions, and surface them as descriptive structure plus a
clinician-legible export — and stop short of steps 8–10 of the worksheet.**

Concretely:

- ✅ Ship: per-item severity logging; per-item four-dimension results; "this item showed a
  premenstrual severity pattern in N of your M cycles"; a printable DRSP grid for a doctor visit.
- ✅ Ship: count of domains meeting criteria, stated as a count, with no threshold language.
- ❌ Do not ship: the words PMDD / MRMD / PMDD-محتمل as an app conclusion, any ≥5-domains
  threshold test, any "you may have…" copy, any push notification derived from DRSP scores.
- Boundary case: may the *doctor report* name C-PASS and print the raw
  worksheet dimensions? Argued yes — the report is addressed to a clinician, and handing a
  clinician the standard instrument is the opposite of self-diagnosis. But the in-app framing of
  that report must not tell the user what a passing row means.

This mirrors the existing `hotFlashNote` posture (surface a pattern, route to a doctor, never name
a condition) and the `ovulation_pain` carve-out (silence beats a wrong label).

---

## 3. What already exists — the gap is smaller than "larger schema change" suggests

| Requirement | Today | Verdict |
|---|---|---|
| Per-symptom daily severity field | `sympLevels: {id → 1..3}`, written by DayEditor, validated in `sanitizeEntry` (`engine.js` L1013), carried in backups (`EXPORT_SCHEMA.md`), rendered in the doctor report (`components.jsx` L2173) | **exists, wrong granularity** (1–3, not 1–6) |
| Engine reads severity | **No.** The classifier is presence/absence only (`premHit[id]++`), severity never enters the math | **missing** |
| Per-user prospective luteal anchoring | Yes — `detectThermalShift` firstHigh → `personalLutealClassification` → fixed-7 cold start | **exists, better than C-PASS's fixed −7** |
| ≥2-cycle requirement | Yes — `present.length < 2` early-return | **exists** |
| Post-menstrual clearance window | No. Baseline is *mid-cycle* (`E.end+4 … nx.start−(lutealGuard+1)`), not C-PASS day 4–10 | **wrong window** (§5) |
| Daily prompting of all items | No. Users tap only what they feel; an unlogged item is indistinguishable from a 1 | **missing, and it's the expensive part** (§6, §7) |
| Item catalog coverage | 22 symptoms in `SYMPTOMS`; ~10 of the 20 scored DRSP items covered | **partial** (§4) |
| Decoy-mode protection for these fields | No — decoy strips only `sex` + `notes` | **missing, and it's a safety issue** (§8) |

The honest summary: **the storage primitive is 70% there; the instrument fidelity, the daily
capture UX, and the engine math are the real work.** The reason it is still a large change is §6 and
§7, not the schema.

---

## 4. Item catalog

New constant `DRSP_ITEMS` in a new module `src/drsp.jsx` (kept out of `symptoms.jsx` so the
existing catalog stays the free-form quick-log list and the two never get confused). Shape:

```js
{ n: 1, id: 'drsp_depressed', domain: 'depression', core: true,
  label: '…', prompt: '…', scored: true }
```

`domain` ∈ `depression | anxiety | mood_lability | anger | interest | concentration | lethargy |
appetite | sleep | overwhelm | physical`. `core: true` for depression/anxiety/mood_lability/anger.
`scored: false` for items 20, 22, 23, 24 (kept for the doctor report, excluded from dimension math).

Mapping to existing ids — reuse where the concept matches exactly, so historical presence data
stays interpretable alongside:

| DRSP | Existing `SYMPTOMS` id | Note |
|---|---|---|
| 4 Anxiety | `anxiety` | reuse |
| 5 Mood swings | `mood_swings` | reuse |
| 7 Anger/irritability | `irritability` | reuse |
| 10 Difficulty concentrating | `brainfog` | reuse — label already "مه‌مغزی / تمرکز" |
| 11 Lethargy / fatigue | `fatigue` | reuse |
| 13 Food cravings | `food_craving` | reuse |
| 15 Insomnia | `insomnia` | reuse |
| 18 Breast tenderness | `breast_tender` | reuse |
| 19 Swelling / bloating | `bloating` | reuse |
| 20 Headache *(unscored)* | `headache` | reuse; excluded from DSM-5 math |
| 1 Depressed/blue | ~`depression` | existing id is "افسردگی" — broader than DRSP item 1. **Do not silently equate**; new `drsp_depressed` item, existing id stays as-is |
| 2 Hopelessness | — | new |
| 3 Worthlessness / guilt | — | new |
| 6 Rejection sensitivity | — | new |
| 8 Interpersonal conflict | — | new |
| 9 Less interest in activities | — | new |
| 12 Appetite / overeating | — | new (distinct from cravings) |
| 14 Hypersomnia | — | new |
| 16 Overwhelmed | — | new |
| 17 Out of control | — | new |
| 21 Joint / muscle pain | ~`backache`, `cramps` | neither is a clean match — new item |
| 22–24 Interference (work / hobbies / relationships) *(unscored)* | — | new, 3 items |

**11 new item concepts.** Every label and prompt is new clinical/mental-health copy in Persian →
**needs native-speaker + clinician review before shipping** per `AGENTS.md`. Items 2, 3, 16, 17 are
the highest-stakes strings in the app if mistranslated; item 6 (rejection sensitivity) has no
settled colloquial Persian rendering and will need the most work. Budget this as its own review
pass, not a line item.

**Scored items.** The breakdown, per the C-PASS worksheet's own note that *"DRSP items 20
and 22–24 are not included in DSM-5 criteria"*:

| Count | What |
|---|---|
| **24** | total DRSP items — all of them ship and all appear in the doctor grid |
| **21** | *symptom* items (1–21); items 22–24 are functional-interference items |
| **20** | items that feed the DSM-5 / C-PASS math (1–19 and 21) |
| **4** | collected but **not** scored: 20 (headache), 22, 23, 24 (interference) |

Wherever this doc or a commit message says "21 scored items", read **20 scored, 24 collected**. The
practical effect on scope is nil — all 24 ship either way — but `scored: false` must be set on
exactly items 20, 22, 23, 24 in `DRSP_ITEMS`, no more and no fewer. See §4a for the per-item table.

### 4a. Persian copy

The 24 item prompts are clinician-reviewed (by a therapist) and native-speaker reviewed. Every prompt
is anchored to «امروز». Any resource or hotline ever attached to item 24 needs review by a
domestic-violence specialist, not only a clinician.

Verbatim copy lives with the implementation (`drsp.jsx`); the authoritative mapping is below.
`✅` = feeds the math, `➖` = collected only.

> ### ⚠️ Storage keys are **canonical DRSP numbers**, never the on-screen order
>
> The reviewed copy presents items in a reading order numbered 1–24 that is **not** the DRSP
> instrument's numbering. `drsp` keys are canonical DRSP numbers (§6.1) — the clinician-recognisable
> identity — so the two must never be conflated. The divergences are wide and mostly silent:
>
> | Screen position | Canonical DRSP | Item |
> |---|---|---|
> | 2 | **4** | اضطراب |
> | 3 | **5** | نوسانات خلقی |
> | 4 | **7** | خشم |
> | 5 | **8** | تنش‌های ارتباطی |
> | 6 | **2** | ناامیدی |
> | 7 | **3** | احساس گناه |
> | 8 | **6** | حساسیت به طرد شدن |
> | 11 | **16** | احساس درماندگی |
> | 12 | **17** | از دست دادن کنترل |
> | 13 | **11** | خستگی |
> | 14 | **13** | هوس غذایی |
> | 15 | **12** | پرخوری |
> | 16 | **15** | بی‌خوابی |
> | 17 | **14** | پرخوابی |
> | 20 | **21** | درد مفاصل — **swapped with the next row** |
> | 21 | **20** | سردرد — **swapped with the previous row** |
>
> Writing `drsp[screenPosition]` instead of `drsp[canonicalN]` would store اضطراب under key 2
> (hopelessness), scramble every C-PASS domain, and mislabel every row of the clinician grid — with
> no error and no visible symptom. `DRSP_ITEMS` must carry `n` (canonical, the storage key) and
> `order` (display) as separate fields.
>
> **Recommendation: do not render the display numbers in the UI at all.** They are an artifact of
> the copy document. A clinician comparing the app's grid to a paper DRSP expects canonical
> numbering, and showing «۵» beside تنش‌های ارتباطی — canonically item 8 — invites exactly the
> confusion this box exists to prevent.

| DRSP | Persian label (draft) | Domain | Scored | Section |
|---|---|---|---|---|
| 1 | احساس افسردگی | depression **(core)** | ✅ | 1 |
| 2 | ناامیدی | depression **(core)** | ✅ | 1 |
| 3 | احساس گناه | depression **(core)** | ✅ | 1 |
| 4 | اضطراب و تنش | anxiety **(core)** | ✅ | 1 |
| 5 | نوسانات خلقی | mood lability **(core)** | ✅ | 1 |
| 6 | حساسیت به طرد شدن | mood lability **(core)** | ✅ | 1 |
| 7 | خشم و کلافگی | anger **(core)** | ✅ | 1 |
| 8 | تنش‌های ارتباطی | anger **(core)** | ✅ | **4 ⚠️ see below** |
| 9 | کاهش علاقه | interest | ✅ | 2 |
| 10 | مه‌مغزی | concentration | ✅ | 2 |
| 11 | خستگی و بی‌رمقی | lethargy | ✅ | 2 |
| 12 | پرخوری | appetite | ✅ | 2 |
| 13 | هوس غذایی | appetite | ✅ | 2 |
| 14 | پرخوابی | sleep | ✅ | 3 |
| 15 | بی‌خوابی | sleep | ✅ | 3 |
| 16 | احساس درماندگی | overwhelm | ✅ | 1 |
| 17 | از دست دادن کنترل | overwhelm | ✅ | 1 |
| 18 | حساسیت سینه‌ها | physical | ✅ | 3 |
| 19 | نفخ و تورم | physical | ✅ | 3 |
| 20 | سردرد | — | ➖ | 3 |
| 21 | درد مفاصل یا عضلات | physical | ✅ | 3 |
| 22 | تداخل شغلی/تحصیلی | — | ➖ | 4 |
| 23 | تداخل تو سرگرمی‌ها | — | ➖ | 4 |
| 24 | تداخل تو روابط | — | ➖ | 4 |

Two deliberate details in the reviewed copy that a later "consistency" pass must **not** flatten:

- **بی‌خوابی (DRSP 15) reads «دیشب/امروز», not «امروز».** Correct and intentional — insomnia refers
  to the preceding night. Do not normalise it to «امروز» for symmetry.
- **The headache item carries user-facing helper text** explaining it is collected to complete the
  doctor's report. That framing is §2-safe and worth *showing*, not hiding in a comment; strip only
  the «یادآوری کپی‌رایتینگ:» authoring prefix.

### 4b. The 1–6 scale anchors (clinician-supplied)

Rendered beside each segment of the §7.2 6-segment control. The parenthetical gloss is what makes
the scale usable; it is not decoration and should not be dropped for space on small screens (wrap
or truncate the gloss, never the label).

| Value | Label | Gloss | DRSP anchor |
|---|---|---|---|
| ۱ | اصلاً | هیچ‌گونه علامتی نبود | Not at all |
| ۲ | ناچیز | خیلی کم و گذرا | Minimal |
| ۳ | خفیف | احساس می‌شد اما آزاردهنده نبود | Mild |
| **۴** | **متوسط** | **کاملاً حس می‌شد و کمی آزاردهنده بود** | **Moderate** |
| ۵ | شدید | آزاردهنده بود و کارها را سخت کرد | Severe |
| ۶ | بسیار شدید | غیرقابل تحمل بود | Extreme |

**«شدید» sits at 5 and position 3 is «خفیف»**, so the same word never means "3 = worst" in
`sympLevels` and "3 = mild" in `drsp`. That collision is one reason the two fields must never be
merged (§6.4).

**Row 4 is the load-bearing one.** C-PASS dimensions 1 and 2 both threshold at **≥4**, and dimension
4's clearance test is **≤3**. So «متوسط — کاملاً حس می‌شد و کمی آزاردهنده بود» *is* the operational
boundary between "counts" and "doesn't". Treat that string as engine-coupled: changing its wording
changes what the math detects, so any edit re-opens both the clinical review and the phase-4 test
vectors. Worth a comment at the constant saying exactly that.

### 4c. The surrounding strings

The Insights wording describes the math in the user's own scale words without publishing the
numeric cutoffs: **«به سطح متوسط یا بالاتر رسیده»** maps to dimension 1's ≥4 (§4b row 4 = متوسط) and
**«به سطح خفیف یا کمتر برگشته»** maps to dimension 4's ≤3 (§4b row 3 = خفیف).

#### The copy

**§7.1 opt-in screen** — title «ثبت روزانه؛ قدم به قدم تا شناخت الگوها», confirm
«متوجهم، بریم برای شروع»:

> برای اینکه متوجه بشیم تغییرات خلقی و جسمی تو چه ارتباطی با چرخه‌ات دارن، نیاز داریم که این فرم رو
> هر روز پر کنی. پیدا کردن الگوهای معنادارِ بدن تو معمولاً به ثبت مداوم تو حداقل ۲ چرخه نیاز داره.
> این اپلیکیشن روی داده‌هات هیچ تشخیصی نمی‌ذاره، اما در نهایت گزارشی بر پایهٔ پرسش‌نامهٔ استاندارد
> DRSP بهت می‌ده که می‌تونی اون رو برای بررسی بیشتر به پزشکت نشون بدی.

**§7.2 placement notice** — title «ردیابی روزانهٔ حال‌وهوا», button «شروع ثبت امروز»:

> بدن و ذهن ما در طول ماه تغییرات زیادی رو تجربه می‌کنن. با ثبت روزانهٔ احساساتت تو این بخش، به مرور
> متوجه الگوهای چرخه‌ات می‌شی و می‌تونی یک گزارش مستند برای پزشکت داشته باشی.
> (راستی، مواردی که اینجا وارد می‌کنی، همزمان تو بخش «علائم و درد» هم نمایش داده می‌شن تا نیازی به
> دوباره‌کاری نداشته باشی.)

**§7.4 state 1 — `insufficient`** — title «نیاز به جزئیات بیشتر»:

> تو این چرخه بیشتر روی احساسات اصلیت تمرکز کردی. برای اینکه بتونیم الگوهای خواب، انرژی و تغییرات
> جسمیت رو هم پیدا کنیم، پیشنهاد می‌کنیم در روزهای آینده بخش‌های بعدی فرم رو هم پر کنی.

**§7.4 state 2 — pattern detected** — title «یک الگوی تکرارشونده»:

> تو [N] چرخه از [M] چرخهٔ اخیر، ثبت‌هات نشون می‌ده که [نام علامت] تو روزهای قبل از پریود شدت گرفته
> (به سطح متوسط یا بالاتر رسیده) و تو روزهای ۴ تا ۱۰ بعد از شروع دوره، این حالت برطرف شده (به سطح
> خفیف یا کمتر برگشته).

**§7.4 state 3 — no pattern** — title «وضعیت [نام گروه علائم]»:

> بر اساس مواردی که تو چرخه‌های اخیر ثبت کردی، الگوی نوسانیِ مشخصی تو داده‌های مربوط به [گروه] دیده
> نشد.

**§7.5 doctor question** — section «برای گفت‌وگو با پزشک»:

> با توجه به شدت [اضطراب / نوسانات خلقی] تو روزهای قبل از پریودم و تکرار اون تو چرخه‌های مختلف، چه
> راهکارهای درمانی یا روش‌هایی رو برای مدیریت این وضعیت پیشنهاد می‌دین؟

**State routing is a rule, not a copy choice.** Item verdict `insufficient` → state 1; verdict
*fail* with sufficient coverage → state 3; verdict *pass* → state 2. State 3's wording would read
honestly for thin data too, which is exactly why the routing is enforced in code rather than left
to the string. `[نام گروه علائم]` in states 2–3 is the Persian label of one of the 11 C-PASS domains.

## 5. Interaction with the existing premenstrual-window anchor

This is where the spec has to make a real choice, because Dashtaan's window is *better* than
C-PASS's and they are not interchangeable.

**Premenstrual phase.** Keep Dashtaan's `premA` derivation verbatim (measured `firstHigh` →
`personalLutealClassification` → fixed −7 cold start), including the `prev.end+1` guard against
crossing prior menses. Rationale is already recorded in `ENGINE_SCIENCE_EXPLAINER.md` §9: DRSP's
own design philosophy is per-individual, and C-PASS's `−7` is a pragmatic fixed slab, not a
validated boundary. **But C-PASS's `premB` is day −1, whereas `symptomPatterns` uses
`addISO(E.start, +1)`** — i.e. Dashtaan includes onset day and day 2. That is deliberate (DSM-5's
symptomatic span includes the first days of menses) and matches the DRSP-based literature's
"final seven luteal days plus first two days of menses." **Keep `+1`. Record the deviation from the
C-PASS worksheet explicitly in the new EXPLAINER §13 rather than quietly following either.**

**Postmenstrual phase — this must change.** C-PASS dimensions 3 and 4 require a *postmenstrual*
comparison (day 4–10 after onset), specifically to test clearance. `symptomPatterns` instead uses a
*mid-cycle* baseline (`E.end+4 … nx.start−(lutealGuard+1)`), chosen to be a low-symptom span and
guarded so a wide luteal window can't double-count. These answer different questions:

- Mid-cycle baseline answers *"is this symptom cycle-linked at all?"* — right question for the
  two-bucket classifier.
- Postmenstrual day 4–10 answers *"does it clear after bleeding?"* — the DRSP clearance criterion.

**Decision: compute both, do not replace either.** The DRSP layer gets its own
`postA = addISO(E.start, 3)`, `postB = addISO(E.start, 9)` (day 4–10, 1-indexed from onset), taken
from the **onset that closes the premenstrual window** — so a DRSP "cycle" is
`[premA … premB] ∪ [postA … postB]` around a single onset, per C-PASS's perimenstrual definition.
`symptomPatterns` keeps its existing windows untouched, so V22–V25, V40 and every existing vector
stay green.

Consequence worth flagging: the DRSP unit needs only **one** bleed onset (plus 10 days after it),
whereas `symptomPatterns` needs a bounding `nx` onset. DRSP scoring therefore becomes available
slightly *earlier* than the two-bucket verdict for the same user — expect and test for the state
where a DRSP row exists but `symptomPatterns` is still empty. Do not let the UI imply the two
disagree.

**Overlap hazard.** With a long measured luteal phase, `premA` can reach back before the *previous*
onset's `postB` (day 10). The existing `prev.end+1` clamp guards menses overlap but not day 4–10
overlap. Add an explicit clamp: `premA = maxISO(premA, addISO(prev.start, 10))`. Without it, the
same day feeds both the premenstrual mean of cycle *n* and the postmenstrual mean of cycle *n−1*,
which inflates dimension 3 in exactly the long-luteal users the luteal anchor was built for. **This
is the bug most likely to ship silently; it needs its own test vector.**

---

## 6. Logging schema

### 6.1 Day-entry field

New optional field on a day entry, sibling to `sympLevels`, never replacing it:

```js
drsp: {
  '4': 3,   // key = DRSP item number as a string, value = 1..6
  '5': 5,
  '16': 2
}
```

Design notes, each load-bearing:

- **Keyed by item number, not by symptom id.** The numbers are the instrument's stable identity and
  are what a clinician recognises; ids would invite accidental merging with `sympLevels` (1–3) and
  silent scale corruption. Stringified because JSON object keys are strings anyway and it keeps
  `sanitizeEntry` simple.
- **1–6, integers only.** Rejected: reusing `sympLevels` with a widened range. `sympLevels` has
  shipped 1–3 data in real users' backups and in `importers.js` (L261) with `Math.max` merge
  semantics; widening in place would make old 3s ambiguous between "severe (old max)" and "moderate
  (new mid)". Non-negotiable — keep the fields separate.
- **Absent key ≠ 1.** A missing item means *not rated*, not *rated as absent*. This distinction is
  the whole reason C-PASS needs near-complete daily records, and conflating the two would let a
  sparse logger's `postMean` drop artificially and manufacture a passing dimension 3. See §6.4.
- **No free text.** The interference items (22–24) are 1–6 like the rest; no notes field. Notes are
  already the highest-risk field under the coercion model.

### 6.2 Sanitizer

In `sanitizeEntry` (`engine.js` ~L1013), alongside the `sympLevels` branch:

```js
if(e.drsp&&typeof e.drsp==='object'){o.drsp={};let n=0;
  for(const k in e.drsp){ if(n>=24)break;
    const num=Number(k); const v=e.drsp[k];
    if(Number.isInteger(num)&&num>=1&&num<=24&&typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=6){o.drsp[String(num)]=v;n++;} }
  if(!n) delete o.drsp; }
```

Cap at 24 keys, drop the field entirely if nothing survives (so an empty object never round-trips
and never makes a day look logged).

### 6.3 Migration

`SCHEMA_VERSION` **3 → 4**. Per `EXPORT_SCHEMA.md`'s own contract, a bump requires all three of:

1. a `sv<4` branch in `migrateBackup`,
2. a row in the version-history table in `EXPORT_SCHEMA.md`,
3. a vector in `test/migrate-backup.test.js`.

**The `sv<4` branch is a version-stamp no-op.** `drsp` is purely additive; no v3 field is renamed,
moved, or reinterpreted. This is stated positively so nobody later "helpfully" writes a backfill.

### 6.4 Migration path for existing `symptomPatterns` data — explicitly: no backfill

Three reasons, in descending order of how much they matter:

1. **Presence data cannot be lifted to severity.** A logged symptom with no `sympLevels` entry has
   unknown severity. Any imputation (mid-scale, or "logged ⇒ ≥4") would fabricate the exact
   quantity dimensions 1, 2 and 4 test.
2. **1–3 does not map onto 1–6.** Not linearly (the anchors differ), and not ordinally either —
   Dashtaan's 3 is "شدید", DRSP's 3 is "mild". Mapping 3→6 would make historical logs uniformly
   extreme; 3→3 would make them uniformly mild. Both are wrong in a direction that changes verdicts.
3. **C-PASS's dimension 3 divides by the user's own scale range across *all* DRSP responses.**
   Mixing scales poisons that denominator for every future cycle, permanently.

**So: `drsp` starts empty for everyone. The DRSP layer produces no output until the user has ≥2
complete perimenstrual spans of newly-captured 1–6 data.** The user-facing consequence is a
multi-month "not enough data yet" state after opting in, which the UI must state honestly and
up-front (§7) rather than showing a promising-looking empty chart.

`symptomPatterns` keeps running unchanged on presence data throughout, from all logged symptoms
including days where DRSP was also filled. No deprecation, no removal — it works with zero extra
user effort, which for most users will remain the only symptom insight they ever get. If a user
later abandons DRSP logging, nothing regresses.

**⚠️ Per-item data sufficiency — mandatory, and the hybrid fast path (§7.2a) makes it urgent.**

The span-level adherence gate below is **not sufficient on its own**. C-PASS dimensions are computed
*per item*, and with the approved hybrid most users will rate the four core items daily while
rating the other twenty only sometimes. A span can therefore pass the span gate while an individual
item has almost no data — and two of the four dimensions **fail open** on missing data:

- **Dimension 4 (clearance): "highest postmenstrual rating ≤ 3 → pass."** If the item was never
  rated in the postmenstrual window, a naive `Math.max` over an empty set yields `-Infinity`, which
  is ≤ 3. **Never rating an item reads as perfect clearance.**
- **Dimension 3 (relative change): `premMean − postMean`.** An absent `postMean` defaulting to 0
  inflates the change, and the ≥30 % test passes more easily.

Together these mean a fast-path user could accumulate **false passes on exactly the items they never
rate** — the non-core ones — and those feed domain counts and the §7.5 doctor prompt. This is a
silent false-positive path in the direction that matters most, so it is not optional hardening.

Required: an item is scored for a span only if it was rated on **≥5 of the 7 premenstrual days and
≥5 of the 7 postmenstrual days** of that span. Below that the item's verdict for that span is
**`insufficient`** — a third state, distinct from pass and fail — which is excluded from domain
counts and surfaced in the UI as "not enough data" rather than silently failing or passing. Empty
windows must be handled explicitly before any `Math.max` / mean is taken; no sentinel defaults.

Practical consequence worth stating plainly: **a user who only ever uses the fast path will produce
findings for the four core items and `insufficient` for the other sixteen** (20 scored items minus
the 4 core). That is the honest result, and the Insights and
doctor-prompt copy must not present it as "no other symptoms qualified".

**Adherence gate.** A perimenstrual span counts as usable only if the user rated on
**≥5 of 7 premenstrual days and ≥5 of 7 postmenstrual days** — with "rated" meaning ≥1 core
emotional item present. Below that, exclude the span entirely; do not partially score it. Surface
excluded spans in the UI as *"this cycle wasn't complete enough to include"* (reusing the
`lowAdherence` vocabulary already in `analyze()`), because a silently-dropped cycle looks like a
bug to the user. The 5/7 figure is a **judgment call, not sourced**. The C-PASS worksheet publishes no
missing-data minimum; the `cpass` reference implementation (Symul & Eisenlohr-Moul) hard-codes
`n_obs_min <- 4`, but that is the package's choice, not the instrument's rule. Dashtaan's 5-of-7 is
stricter than either; it is a hand-chosen constant, swept by `npm run sweep`, and must not be
presented as validated.

---

## 7. UI sketch

### 7.1 Opt-in, off by default

New row in `SymptomSettings` (the existing full-screen page reached from the Settings drawer's
"مدیریت"), not in the drawer itself. Off by default, with honest framing before the toggle: this
means rating up to 24 items **every day**, results take ~2 cycles to appear, and the app will not
tell you what they mean — it produces something to take to a doctor.

**Copy** (§4c): the body states the daily commitment, the ≥2-cycle wait, and
*«این اپلیکیشن روی داده‌هات هیچ تشخیصی نمی‌ذاره»*. That sentence is the clearest expression of §2 in
the copy set; keep it.

Rejected: enabling it for everyone, or prompting users into it. 21 daily items is a heavy ask on a
low-end phone, and it is worse than useless if abandoned at 1.5 cycles.

### 7.2 The daily card

**Placement.** The card lives inside `DayEditor`, in the **`energy` /
«انرژی» day-tab** — `DAY_TABS[3]` at `components.jsx` L1540, one of the six icon pills in the
day-editor tab strip. It is a **sub-tab of `DayEditor`, not a top-level app
tab**. Thematically it fits: that
pill already holds `ENERGY_LEVELS` (mood/energy state), and DRSP is majority mood/affect items.

Two consequences of that placement, both worth knowing before implementing:

- **Free lazy rendering.** The existing `{activeTab==='energy' && …}` conditional (L1589) means the
  21 six-segment controls (~126 buttons) only mount when the pill is open. Keep that pattern — do
  not hoist the card above the tab strip, or every day-editor open pays for it on a low-end phone.
- **The chip-sync feedback is no longer adjacent.** The mapped quick-log chips live in the
  *separate* `symptoms` / «علائم و درد» pill. So the §7.3 derived highlight still works, but the
  user cannot watch it happen. The §7.2 notice therefore has to *name* where to look — wording to
  the effect of "these also show in the علائم و درد section" — rather than "below". The §7.3
  constraint binds: it must not promise a *write*.

**Frequency: available every day, all cycle long.** No window gating.

This is a correction to the spec's original design, not just a preference — the original was
wrong. C-PASS's windows are defined against the **actual** onset (day −7…−1, day 4…10), which is
only knowable *retrospectively*. Gating the card on the *predicted* window meant that whenever a
prediction ran late or early — exactly the irregular/PCOS users this app targets — the app would
have failed to prompt on days that later turned out to be day −7…−1, and those ratings would be
unrecoverable. Always-available logging strictly dominates: the engine already derives the real
windows from real onsets at `analyze()` time (§5), so the UI never needs a window concept at all.

Two further benefits worth recording: it removes a subtle prediction leak (the card's presence no
longer tells anyone what the app thinks is coming), and it removes the
"is today in a window" branch entirely.

The cost is honest and should be stated in the opt-in copy: this is a year-round daily ask, not a
two-weeks-a-month one. See §8 — 30 days of ratings is a larger disclosure surface than 14.

Structure, top to bottom:

1. **4 core emotional items always expanded** (depressed, anxiety, mood swings, anger). These carry
   C-PASS criterion A alone; if a user rates nothing else, these are the ones worth having.
2. **Remaining 17 behind one collapsed "همهٔ موارد" toggle**, state remembered per-user. Not
   per-domain accordions — that's 11 taps to open.
3. **Sticky footer: "همه را ثبت نکردم" / done.** Explicit, because an un-rated item must stay
   un-rated (§6.1) and users will otherwise assume closing the sheet means "all fine".

### 7.2a Wizard vs. 4+17 — hybrid

The reviewed copy proposes a **multi-step wizard**, one themed section per screen, instead
of 24 items on one page. The section structure is good and maps cleanly onto DRSP domains (§4a).
But a pure 4-screen wizard conflicts with the already-approved 4+17 layout, and the conflict is
substantive rather than cosmetic:

- **A wizard optimises the wrong case.** Wizards suit long forms filled *once*. This is filled
  **every day, indefinitely** (§7.2). Paging 4 screens daily adds navigation cost on every single
  entry — the interaction most sensitive to abandonment, which is already the feature's top risk.
- **It removes the fast path.** 4+17 exists so a user in a hurry rates the four core-domain items
  and leaves in ~45s. A wizard makes "done" reachable only at the end, so the realistic hurried
  behaviour becomes *abandon on screen 2* — which produces exactly the partial spans the adherence
  gate then has to discard (§6.4). Worse data than the fast path, not better.
- **Section 1 is 9 items, not 4.** The draft's first screen already exceeds the intended fast path.

**Proposed hybrid — keep both properties:**

1. **Screen 1 = the four core-domain items** (1 افسردگی · 4 اضطراب · 5 نوسانات خلقی · 7 خشم), in the
   draft's warm register, with **«ثبت و بستن» available immediately**. This is the ~45s path and it
   alone satisfies C-PASS criterion A, since one passing core domain is all criterion A needs.
2. **«ادامه» then walks the draft's remaining sections** as its own screens — rest of section 1,
   then 2, 3, 4 — for users who want completeness. Progress indicator, back navigation, every screen
   exitable with what's already entered saved.
3. Nothing is ever auto-filled on exit; an un-rated item stays un-rated (§6.1).

This keeps the draft's structure and tone, keeps daily completion cheap, and lets motivated users
supply the full 24.

**Decided: hybrid adopted**, with the clinician-reviewed copy laid out exactly this way —
screen 1 = افسردگی · اضطراب · نوسانات خلقی · خشم (canonical DRSP 1 · 4 · 5 · 7, one per core
domain), with «ثبت و خروج» and «ادامه (ثبت جزئیات بیشتر)» side by side, then three further screens
(هیجانات تکمیلی و شناخت · انرژی، خواب و تغذیه · علائم جسمانی) plus the interference screen.

**The one consequence to carry forward:** the fast path is a *subset* of each core domain — it
offers item 1 of depression (not 2, 3), item 5 of mood lability (not 6), item 7 of anger (not 8).
Criterion A still works, since a domain passes if any of its items passes. But fast-path-only users
have fewer chances to pass, and the twenty non-core items will be sparsely rated. That is precisely
what makes the per-item sufficiency rule in §6.4 mandatory rather than nice-to-have — without it,
sparse items *fail open* into false passes.

Per item: label + a **6-segment horizontal control**, RTL, segment 1 at the inline-start. Six
labelled steps, not a range input — `<input type=range>` gives no discrete labels, is hostile on
old Android WebViews, and 6 taps of a 44px target is faster than dragging. Numerals via `toFa`.
Touch targets ≥44px per the existing invisible-`::before` pattern (`ARCHITECTURE.md` §4a). Selected
state must be distinguishable without colour alone.

Target: **≤45 seconds for the 4-item core path.** If a prototype can't hit that, cut items before
cutting the target — an instrument nobody completes yields nothing.

### 7.3 State synchronisation with the quick-log catalog — derived, not written

**Decided.** The user requirement is: *rating a DRSP item at ≥2 highlights its
corresponding quick-log chip; users never log the same item twice.* Accepted — but implemented as a
**render-time derivation, not a data write.** The DRSP card must never call `setSymptomLevel` or
otherwise put anything into `symptoms[]` / `sympLevels`.

Chip appearance is computed in `poolSymptoms` (or a thin wrapper beside it): a chip renders as
selected if it is in `symptoms[]` **or** its mapped DRSP item (§4) is rated ≥2 that day. `drsp`
remains the single source of truth for DRSP ratings; `symptoms`/`sympLevels` remain the single
source of truth for quick-log. Nothing is duplicated on disk.

The ≥2 threshold is right and worth keeping: DRSP 1 is "not at all", so ≥2 is the correct
present/absent boundary and a 1 must leave the chip unlit.

Three concrete failures this avoids — all verified against current code, all silent:

1. **Decoy mode leak (safety-critical).** `App.jsx` L253 strips exactly `const { sex, notes,
   ...rest } = days[k]` — `symptoms` passes straight through. If DRSP ratings were written into
   `symptoms[]`, stripping `drsp` per §8 would hide nothing: the decoy view would show lit
   "افسردگی / اضطراب / تحریک‌پذیری" chips on fourteen consecutive days. That is the psychiatric
   record §8 exists to hide, reconstructable from the chips alone. With derived rendering, the
   chips go dark the moment `drsp` is stripped, for free and with no second strip site to forget.
2. **Silent scale corruption.** `setSymptomLevel` (L241) writes `levels[sid] = level`, and
   `sanitizeEntry` accepts `sympLevels` values **1–3 only**. Writing a DRSP 1–6 rating through that
   path means 4/5/6 are silently dropped on the next backup round-trip — chip still lit, severity
   gone. Mapping 6→3 to fit instead is precisely the scale conflation §6.4 (reason 2) forbids, and
   it would poison the C-PASS dimension-3 denominator permanently.
3. **`symptomPatterns` contamination.** DRSP prompts daily across *both* the premenstrual and the
   day 4–10 postmenstrual window. Day 4–10 partially overlaps the existing mid-cycle baseline
   (`E.end+4 …`), so writing those ratings into `symptoms[]` would inflate `baseMean` for every
   rated item. With `baseMean > 0.12` as the "recurring" trigger, a diligent DRSP user's genuinely
   premenstrual symptoms would reclassify as *"تکرارشونده — بدون ارتباط با فازهای سیکل"*. The
   classifier's `1.3×` dominance and `0.12` thresholds were tuned on sparse tap-logging; daily
   prompted logging is a different data-generating process. **Deriving instead of writing keeps
   `symptomPatterns` on untouched tap-log data, so the two layers stay independent** — which §5
   already required for a different reason.

**Sync is strictly one-way (DRSP → chip appearance).** Tapping a quick-log chip must **not** create
or modify a `drsp` rating. A tap carries no 1–6 severity, and inventing one fabricates the exact
quantity C-PASS dimensions 1, 2 and 4 test (§6.4 reason 1). If a user taps a chip whose DRSP item
is unrated, that writes to `symptoms[]` as it does today and the DRSP item stays unrated.

**Consequence for the §7.2 notice.** The copy must not say the app *records* the item in the
symptom list — it doesn't; it shows it there. It says, in effect, "these will
also show in your symptom list", never "will be saved to". A user who later turns DRSP
off will see those chips go dark, which is correct and must not read as data loss.

«ثبت می‌شن» (*are recorded*) is the natural way to describe the feature in Persian and it will keep
resurfacing, so treat any edit to this string as touching an invariant, not as copy polish. The correct verb is
«نمایش داده می‌شن».

Test additions: a `ui-smoke` assertion that a DRSP rating of 3 lights the mapped chip while leaving
`days[iso].symptoms` empty; a decoy-mode assertion that the same chip is dark; and a `sanitizeEntry`
round-trip proving no `sympLevels` entry was created.

### 7.4 Insights output — reuse the existing PMS paradigm, no new section

**Decided.** Do not
build a separate, diagnostic-looking DRSP block. Instead, DRSP items that pass the C-PASS
dimensions render **inside the existing «الگوی علائم در سیکل» paradigm** in `Insights.jsx`
(L466–515), in the same visual format already used for cyclical symptoms: item label, and
"در N سیکل از M سیکل" via `toFa`.

Rationale: a user already understands that block. Presenting DRSP findings in an unfamiliar,
heavier-looking panel is what would make them read as a diagnosis. Same format = same interpretive
weight.

**One implementation constraint that must not be lost.** The existing bar's width comes from
`premMean` — a *rate* (share of days in the window on which the symptom was logged). A DRSP item's
natural number is a **1–6 severity mean**, which is a different quantity. Do not feed severity into
that bar; it would read as the same measure and silently overstate. Two acceptable options:

- drive the bar from **N/M cycles passing** (a genuine proportion, and the number this decision
  asks to show), or
- show no bar for DRSP rows and rely on the "در N سیکل از M سیکل" label alone.

Recommendation: the first — it keeps the visual parity the decision is asking for while the
underlying quantity stays a rate.

Also carried over from the original design: state the empty/insufficient case with the same weight
as the populated one (how many usable spans exist, how many are needed, which spans were excluded
for adherence and why), and never print a domain count against the threshold of 5.

Whether DRSP rows sit interleaved with tap-log rows or in a labelled sub-group under the same
heading is a prototype call. Interleaving risks implying the two came from the same measurement;
a sub-group under the same heading is the safer default.

**Three copy states — and they must stay three (§4c).** `insufficient` («نیاز به جزئیات بیشتر»), pattern-detected (N-of-M + clearance, never a "peaks X days before" offset the
engine doesn't compute), and no-pattern (describes the record — «الگویی دیده نشد» — never asserts
the user was stable). The first and third must never merge; they carry different meanings
— *we couldn't look* versus *we looked and found nothing* — and merging them reintroduces the
false-reassurance risk that §6.4's `insufficient` state exists to prevent.

### 7.5 Actionable output — route into "Quick Questions for the Doctor"

**Decided.** The actionable end of the feature is a prompt in the existing doctor-visit
questions flow (`buildDoctorQuestions`, `components.jsx` L740): when the C-PASS math finds a strong
pattern, add a question-row prompting the user to generate the DRSP grid (§7.6) and show it to
their clinician.

This is the right destination and strengthens the §2 posture — the app's terminal action becomes
*"take this record to a professional"*, which is the opposite of self-diagnosis, and it makes the
phase-3 grid the payoff rather than a dead-end export.

Four concrete implementation notes, all verified against current code:

1. **New parameter + two call sites.** `buildDoctorQuestions` takes an explicit destructured
   parameter object. Adding a `drspItems` input means updating **both** callers:
   `generateMedicalBrief` (L867) and `generateYearMedicalBrief` (L923).
2. **The per-year variant should pass `null`.** The comment at L737–739 sets the precedent: where
   `analyze()` has no per-year equivalent, year-scoped callers pass `null` so a priority simply
   doesn't fire "rather than misattributing a whole-history signal to one year". DRSP spans are
   whole-history and need ≥2 of them, so year-scoping would either under-report or misattribute.
   Follow the existing precedent.
3. The `ovulationPatternNote` branches in `buildDoctorQuestions` carry their own clinical-review
   status; the DRSP branch neither depends on them nor changes it.
4. The prompt points at the doctor-report grid (§7.6), so the grid must exist for it to make sense.

The prompt copy must describe the record, not the finding — *"this pattern is worth showing to a
doctor; here is the record"* — and must not name PMDD/MRMD or state that criteria were "met".

**Selection and volume.** Trigger on *which scored items met all four dimensions,
mapped to their domain* — there is no C-PASS score or ranking to sort by, and inventing one would
re-open §2. **Emit at most one DRSP question per report**, by domain precedence core emotional →
**functional/behavioral** → physical (not "interference": items 22–24 are never
scored), in a defined priority slot: this list already carries severe-pain,
prolonged-bleeding, irregularity and spotting entries, and DRSP must not crowd out a
prolonged-bleeding question. Question copy must not enumerate treatment categories.

### 7.6 Doctor report

The clearest win, and the artifact §7.5 points at. Extend the existing report
(`components.jsx` ~L2140–2189) with a per-span DRSP grid: rows = items, columns = days −7…−1 and
4…10, cells = 1–6. This is the artifact a clinician can actually read, and it's the standard
instrument's own layout. Keep it behind the same include-toggle pattern as `includeSex`.

---

## 8. Privacy, coercion, and decoy mode

**Non-negotiable and easy to miss: `drsp` must be stripped from `displayDays` in decoy mode.**

Rationale is stronger than for `sex` and `notes`. A period log is defensible to a hostile family
member — tracking your cycle is unremarkable. A dated daily grid of hopelessness, worthlessness,
loss of control and relationship interference ratings is a psychiatric record, and under this app's
threat model that is materially more dangerous than the fields decoy mode already hides.

**The all-days decision (§7.2) roughly doubles this surface** — a continuous year-round record
rather than ~14 days per cycle, with no gaps. That does not change the mitigation, which already
covers the whole field, but it does raise the cost of getting the strip wrong, and it means a
decoy-mode failure would expose a continuous psychiatric timeline rather than fragments. Treat the
§8 tests as release-blocking, not best-effort.

**This is only cheap because of §7.3.** The strip works precisely because DRSP ratings live in one
field and are never mirrored into `symptoms[]`. If a later change makes the quick-log sync a real
write, the decoy strip silently stops protecting anything — the chips reconstruct the record. Any
PR that touches the sync direction must re-check `App.jsx`'s `displayDays` destructure.

Follow the existing invariant exactly: strip in the same place `sex` and `notes` are stripped, so
`analyze()` runs on stripped data and cannot derive DRSP structure from hidden fields. Corollary —
in decoy mode the DRSP Insights section and the report grid must be **absent**, and the daily card
must not appear in `DayEditor`. Per the existing reasoning ("a blank-looking app is itself a tell"),
the decoy profile should look like a normal user who simply never turned the feature on, which is
true of most users. Add a `ui-smoke` guard.

`store.clear()` needs no change — `drsp` lives inside day entries, already covered by the
localStorage-mirror wipe. Confirm, don't assume, in the storage-mirror test.

No network implications; nothing here weakens the offline model.

---
