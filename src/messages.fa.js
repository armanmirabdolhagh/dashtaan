
/* =============================================================================
   Persian message bundle — the SOURCE language.

   Persian is where the copy is written and where the native-speaker + clinician review
   (the clinical-copy review list) happens. `ar` and `en` will be translations OF
   this file, and `i18n.js` falls back here for any key they are missing.

   MIGRATION STATUS (2026-08-23). Migrated so far: the Calendar headline sub-line
   (`cycleHeadline.js`), the Insights cycle-trend sentences, all six `symptoms.jsx` catalogs, and
   the KEYED half of `content.jsx`. Everything else in the app is still a hardcoded literal.
   Strings move in scoped passes, not one sweep; the first pilot was `cycleHeadline.js` because
   it is pure and already had 7 tests, so "the tests pass unchanged" was real proof the layer is
   behaviour-neutral.

   WHAT DOES NOT BELONG HERE. `t()` keys suit strings that some id, phase or screen can NAME.
   They suit two things badly, and both are still literals in `content.jsx` on purpose:
     · **Long structured documents** — the six guides and three self-checks. Flattening prose into
       `guide.bbt.howTo.0` … numbers the sentences without naming them, breaks up documents a
       translator needs to read whole, and separates each string from the clinical-review comment
       sitting beside it in content.jsx, which IS the record of what was approved.
     · **A body of quotations, not UI strings** — DAILY_QUOTES. Do not hardcode the count; it
       moves. ⚠️ This bullet used to say an Arabic build wants its OWN set rather than a
       translation. **That rule was retired on 2026-09-13.** It was never actually followed, and
       the sets built under it turned out to be translations with the author names falsified.
       Every locale now carries the SAME audited set, translated, each line credited to its real
       author — a Persian reader seeing a translated Pashto blessing is intended. It stays a
       per-locale DATA module because it is prose with attributions attached, not numbered keys.
   The intended answer for both is a per-locale module exporting the same shape. Not built yet;
   see content.jsx's header.

   RULES FOR ADDING A KEY

   1. **Copy moves VERBATIM.** Moving a string and rewording it in the same pass destroys the
      only evidence that the migration was safe, and silently launders reviewed clinical copy
      into unreviewed copy. If a string needs rewording, that is a separate change with its own
      review — see AGENTS.md's standing rule that any edit to reviewed copy needs re-review.
   2. **Name by surface, not by content**, in at least three dot-separated segments —
      `calendar.headline.today`, not `todayLabel`. The key is read far from the screen it appears
      on, and `test/i18n.test.js`'s scanner depends on the three-segment shape to find keys in
      source at all: a two-segment key is invisible to BOTH the missing-key and orphan guards.
      Segments may contain underscores, because the last one is usually an existing app id
      (`symptom.label.breast_tender`).
   3. **Never build a sentence from two keys.** A hedge, a prefix or a trailing clause that
      moves position between languages is a SEPARATE COMPLETE key, not a fragment to
      concatenate. `daysUntil` and `daysUntilApprox` below are the worked example: they look
      redundant in Persian and are not redundant in English or Arabic.
   4b. **`zero`/`one`/`two`/`few`/`many`/`other` are RESERVED as a key's FINAL segment.** i18n.js
      appends them to form plural variants, so `foo.bar.zero` is indistinguishable from the zero
      form of `foo.bar`. A real key called `pbac.scoreBar.zero` existed until 2026-08-24 and broke
      two guards the moment Arabic reached full coverage — it is `pbac.scoreBar.zeroLabel` now.
      A test enforces the reservation.
   4. **Placeholders are `{name}`, and numbers passed as numbers get localized digits
      automatically** (see `renderValue` in i18n.js). Do not wrap a value in
      `toLocaleDigits()` before passing it — that produces a string, which then bypasses the
      conversion and, worse, hardcodes the digit script at the call site.
   ============================================================================= */

export const MESSAGES_FA = {

  // --- Calendar headline sub-line (src/cycleHeadline.js) ------------------------------
  // The three rules governing WHICH of these is shown live in cycleHeadline.js's own header;
  // this file only holds the words. Two of them carry constraints from that header worth
  // repeating where the text actually is:
  //   · `cycleLongerThanUsual` must NOT read as a claim that the period is late — there is no
  //     confirmed ovulation in that branch, so there is no luteal clock to be late against —
  //     and must not read as a diagnosis. It states only that this cycle is longer than her
  //     own usual, which is exactly what the engine flag means. Unreviewed (2026-08-18).
  //   · `daysOverdue` is the ONLY one of these that may imply lateness, and it is reachable
  //     only with a confirmed thermal shift.
  'calendar.headline.cycleLongerThanUsual': 'این سیکل از حالت معمولت طولانی‌تر شده',
  'calendar.headline.mayStartSoon': 'ممکنه همین روزها شروع بشه',
  'calendar.headline.daysOverdue': '{count} روز گذشته',
  'calendar.headline.dueToday': 'طبق پیش‌بینی، پریودت امروز شروع می‌شه',
  // Rule 3 above, in practice. These were ONE string plus a conditional 'حدود ' prefix glued
  // on the front. In Persian the hedge leads; in English it also leads ("about 5 more days")
  // but the number and noun swap around it; in Arabic the whole shape differs again. Keeping
  // them as two complete sentences is what lets each locale answer independently.
  'calendar.headline.daysUntil': '{count} روز دیگه',
  'calendar.headline.daysUntilApprox': 'حدود {count} روز دیگه',
  // Shown INSTEAD of daysUntilApprox once cycle-accuracy.js says the mean error has passed
  // ACCURACY_STOP_PREDICTING_DAYS — a complete sentence, because Calendar renders the soft slot
  // without the «تا پریود بعدی» suffix. No {count}, so no plural categories: a range never reads
  // as one day.
  'calendar.headline.daysUntilRange': 'احتمالاً بین {from} تا {to} روز دیگه',
  'calendar.headline.withinDays': 'احتمالاً تا {count} روز دیگه',

  // --- Insights → cycle trend (src/tabs/Insights.jsx) ---------------------------------
  // `{from}`/`{to}` are bold <b className="num"> elements, not numbers — these render through
  // <T> / tParts(), which is the case this whole message format exists for. In Persian the
  // averages sit mid-sentence; a translation is free to move them.
  //
  // NOTE on `stableIrregular`: it exists because `cycleTrend` and `regularity` measure
  // different axes (mean shift vs. std-dev variability) and can legitimately disagree, which
  // once put «طول سیکل‌های تو نسبتاً ثابت مانده است» on the same screen as an «نامنظم» tile.
  // Its copy is unreviewed — see AGENTS.md's 2026-07-28 entry. Do not merge it back into
  // `stable`.
  'insights.trend.shortening': 'سیکل‌هات کوتاه‌تر شدن: از میانگین {from} روز به {to} روز. اگه قبلاً خیلی طولانی بودن، این می‌تونه نشونهٔ منظم‌تر شدن باشه.',
  'insights.trend.lengthening': 'سیکل‌هات طولانی‌تر شدن: از میانگین {from} روز به {to} روز.',
  'insights.trend.stable': 'طول سیکل‌هات تقریباً ثابت مونده؛ حدود {avg} روز.',
  'insights.trend.stableIrregular': 'میانگین طول سیکل‌هات توی این مدت عوض نشده و حدود {avg} روزه، ولی این به معنی منظم بودن نیست؛ طول هر سیکل هنوز می‌تونه با قبلی خیلی فرق کنه.',

  // mucusCorroboratesShift confidence-explainer branches (task 13, added 2026-09-06 —
  // the Sensiplan double-check). Non-diagnostic;
  // never names anovulation, a hormonal condition, or a mistimed-observation verdict as fact —
  // review outstanding, same bar as everything on AGENTS.md's clinical-copy list.
  'insights.confidence.mucusCorroborates': 'ترشحاتی که ثبت کردی هم با این جهش دما جور درمیاد؛ یعنی دو نشونهٔ جدا از بدنت (دما و ترشحات) یک تخمک‌گذاری رو تأیید می‌کنن. برای همین این عدد کمی بالاتر رفته.',
  'insights.confidence.mucusDisagrees': 'دمای پایه‌ت جهش داشته، ولی اوج ترشحاتی که ثبت کردی با تاریخش جور نیست. این لزوماً مشکلی نیست و گاهی فقط زمان ثبت ترشحات دقیق نبوده، ولی باعث شده این عدد کمی محتاطانه‌تر باشه. اگه باز هم تکرار شد، دفعهٔ بعد که پیش پزشک رفتی مطرحش کن.',

  // --- Symptom / energy / mucus catalogs (src/symptoms.jsx) ---------------------------
  // Extracted 2026-08-23 by script, not by hand, and each value verified byte-identical to the
  // literal it replaced before the originals were removed — these are clinical symptom names and
  // a retyping slip is not something review would reliably catch.
  //
  // The catalogs now carry `labelKey`/`descKey` instead of `label`/`desc`. A KEY rather than a
  // dynamic `t('symptom.label.'+id)` lookup on purpose: the key literal stays in the catalog, so
  // test/i18n.test.js's static scanner still sees every one of them and the missing-key and
  // orphan guards keep working with no allowlist. Dynamic keys would have bought slightly shorter
  // code and blinded both guards.
  //
  // 67 literals collapsed to 50 keys: ids repeat across SYMPTOMS_PERIOD / SYMPTOMS_PMS /
  // SYMPTOMS_POSTPERIOD / SYMPTOMS (bloating, fatigue, breast_tender…) and every repeat carried
  // an identical Persian string. Checked before the move — no id had two different labels — so a
  // single namespace is a de-duplication, not a collision. It also means a translator sees each
  // symptom once, and the four catalogs cannot drift apart in a future edit.
  'energy.level.1': 'خیلی کم',
  'energy.level.2': 'کم',
  'energy.level.3': 'متوسط',
  'energy.level.4': 'خوب',
  'energy.level.5': 'عالی',
  'symptom.label.cramps': 'گرفتگی زیر شکم',
  'symptom.label.bloating': 'نفخ',
  'symptom.label.fatigue': 'خستگی',
  'symptom.label.headache': 'سردرد',
  'symptom.label.backache': 'کمردرد',
  'symptom.label.nausea': 'حالت تهوع',
  'symptom.label.breast_tender': 'حساسیت سینه',
  'mucus.type.dry': 'خشک',
  'mucus.desc.dry': 'هیچ رطوبتی حس نمی‌کنی و لباس زیرت خشکه.',
  'mucus.type.moist': 'نم‌دار',
  'mucus.desc.moist': 'یه نم ملایم حس می‌کنی، ولی روی دستمال یا لباس زیر چیزی دیده نمی‌شه.',
  'mucus.type.sticky': 'چسبناک',
  'mucus.desc.sticky': 'ترشح کم، خمیری یا چسبناک می‌بینی که کش نمیاد.',
  'mucus.type.creamy': 'لوسیونی',
  'mucus.desc.creamy': 'سفید یا کدر، نرم مثل کرم دست، ولی کش نمیاد.',
  'mucus.type.eggwhite': 'سفیدهٔ تخم‌مرغ',
  'mucus.desc.eggwhite': 'شفاف و کش‌دار مثل سفیدهٔ تخم‌مرغ، یا خیس و لیز حتی اگه کش نیاد؛ بارورترین حالت.',
  'symptom.label.mood_swings': 'نوسان خلق',
  'symptom.label.irritability': 'زودرنجی و عصبانیت',
  'symptom.label.anxiety': 'اضطراب',
  'symptom.label.depression': 'احساس افسردگی',
  'symptom.label.food_craving': 'هوس خوراکی',
  'symptom.label.insomnia': 'بی‌خوابی',
  'symptom.label.acne': 'جوش',
  'symptom.label.pp_cramps': 'گرفتگی بعد از پریود',
  'symptom.label.pp_stomach': 'دل‌درد / دل‌پیچه',
  'symptom.label.pp_pelvic_heavy': 'سنگینی لگن',
  'symptom.label.pp_bloating': 'نفخ',
  'symptom.label.pp_digestive': 'مشکلات گوارشی',
  'symptom.label.pp_fatigue': 'خستگی',
  'symptom.label.pp_headache': 'سردرد',
  'symptom.label.pp_backache': 'کمردرد',
  'symptom.label.pp_breast_tender': 'حساسیت سینه',
  'symptom.label.pp_dizziness': 'سرگیجه',
  'symptom.label.pp_brainfog': 'گیجی و حواس‌پرتی',
  'symptom.label.pp_mood': 'نوسان خلق',
  'symptom.label.stomach': 'دل‌درد',
  'symptom.label.pelvic_heavy': 'سنگینی لگن',
  'symptom.label.digestive': 'اسهال یا یبوست',
  'symptom.label.dizziness': 'سرگیجه',
  'symptom.label.leg_weakness': 'ضعف پاها',
  'symptom.label.brainfog': 'گیجی و حواس‌پرتی',
  'symptom.label.ovulation_pain': 'درد تخمک‌گذاری',
  'symptom.label.hot_flash': 'گرگرفتگی',
  'symptom.label.vaginal_burning': 'سوزش واژن',
  'symptom.label.vaginal_itching': 'خارش واژن',
  'symptom.label.vaginal_dryness': 'خشکی واژن',
  // dyschezia / dyspareunia (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // Both labels keep the everyday description first and the clinical term in parentheses — the
  // term is what a doctor will recognise, the description is what she will recognise, and the
  // chip has to work for both readers. Neither label may be shortened to the bare clinical term.
  // Pelvic-floor trio (added 2026-08-30, audit item C4). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // Three separate labels, never merged into one "leakage" chip: the clinical distinction between
  // leaking on EXERTION and leaking after a sudden URGE is the whole question, and a merged chip
  // would answer neither. The labels describe the trigger, since that is what she can actually
  // observe and what a clinician will ask about first.
  'symptom.label.exertion_leakage': 'نشت ادرار با سرفه، خنده یا ورزش',
  'symptom.label.urge_leakage': 'نشت ادرار با نیاز ناگهانی',
  'symptom.label.pelvic_bulge': 'برآمدگی یا سنگینی واژن',
  'symptom.label.dyschezia': 'درد موقع اجابت مزاج',
  'symptom.label.dysuria': 'درد موقع ادرار',
  'symptom.label.dyspareunia': 'درد موقع رابطه',

  // --- content.jsx: the KEYED copy (extracted 2026-08-23, scripted + verbatim-verified) --------
  // Only the strings that are addressable by an id or a cycle phase came here. content.jsx's other
  // 243 Persian strings — DAILY_QUOTES and the six guides/self-checks — deliberately did NOT move;
  // see that file's own header for why they need per-locale modules instead of keys.
  //
  // Several of these carry clinical review status recorded in comments that stayed behind in
  // content.jsx next to their constant. That separation is the cost of this move and it is why the
  // review comments there now point here.
  'disturbance.label.alcohol': 'الکل',
  'disturbance.label.fasting': 'روزه',
  'disturbance.label.illness': 'بیماری یا تب',
  'disturbance.label.late_wake': 'دیر بیدار شدن',
  'disturbance.label.poor_sleep': 'خواب بد',
  'disturbance.label.stress': 'استرس',
  'disturbance.label.travel': 'سفر',
  'phase.label.follicular': 'فولیکولی',
  'phase.label.luteal': 'لوتئال',
  'phase.label.menstrual': 'پریود',
  'phase.label.pms': 'PMS',
  'regularity.label.fairlyRegular': 'نسبتاً منظم',
  'regularity.label.irregular': 'نامنظم',
  'regularity.label.regular': 'منظم',
  'regularity.label.unknown': 'نامشخص',
  'phase.explain.follicular.text': 'از روز اول پریود شروع می‌شه؛ فولیکول‌ها توی تخمدان رشد می‌کنن و استروژن کم‌کم بالا می‌ره. بعضی‌ها این روزها انرژی بیشتری حس می‌کنن و بعضی‌ها فرقی نمی‌بینن.',
  'phase.explain.follicular.title': 'فاز فولیکولی',
  'phase.explain.luteal.text': 'از تخمک‌گذاری تا پریود بعدی. توی این فاز پروژسترون هورمون غالبه و بدن رو برای بارداری احتمالی یا شروع یه سیکل تازه آماده می‌کنه.',
  'phase.explain.luteal.title': 'فاز لوتئال',
  'phase.explain.menstrual.text': 'روزهایی که لایهٔ داخلی رحم (اندومتر) می‌ریزه و دفع می‌شه. فاز فولیکولی هم از همین روزها شروع می‌شه.',
  'phase.explain.menstrual.title': 'پریود (روزهای خونریزی)',
  'phase.explain.pms.text': 'روزهای آخر سیکل. هورمون‌ها سریع افت می‌کنن. علائم خفیف جسمی شایعه و بعضی‌ها تغییر خلق هم حس می‌کنن.',
  'phase.explain.pms.title': 'روزهای پیش از پریود (PMS)',
  'insight.micro.follicular.line1': 'تخمدان داره تخمک این سیکل رو آماده می‌کنه و استروژن داره بالا می‌ره.',
  'insight.micro.follicular.line2': 'بعضی‌ها بعد از تموم شدن پریود حال بهتری دارن؛ بعضی‌ها هم فرقی نمی‌بینن.',
  'insight.micro.follicular.line3': 'طول این فاز معمولاً بیشتر از بقیهٔ سیکل تغییر می‌کنه.',
  'insight.micro.follicular.title': 'فاز فولیکولی',
  'insight.micro.luteal.line1': 'پروژسترون بالا رفته؛ برای همین دمای پایه‌ت کمی بالاتره و شاید بیشتر گرمت بشه.',
  'insight.micro.luteal.line2': 'بدنت کمی انرژی بیشتری می‌سوزونه؛ بیشتر گرسنه شدن توی این روزها طبیعیه.',
  'insight.micro.luteal.line3': 'ورم خفیف یا حساس شدن سینه‌ها توی این فاز شایعه و معمولاً با شروع پریود برطرف می‌شه.',
  'insight.micro.luteal.title': 'فاز لوتئال',
  'insight.micro.menstrual.line1': 'لایهٔ داخلی رحم داره نو می‌شه؛ خستگی و نیاز به استراحت بیشتر توی این روزها شایعه.',
  'insight.micro.menstrual.line2': 'هورمون‌ها الان توی پایین‌ترین سطح خودشونن؛ انرژیت ممکنه موقتاً کم بشه و کم‌کم برمی‌گرده.',
  'insight.micro.menstrual.line3': 'گرفتگی توی ۲ تا ۳ روز اول خیلی شایعه؛ گرما روی شکم می‌تونه آروم‌ترش کنه.',
  'insight.micro.menstrual.title': 'روزهای پریود',
  'insight.micro.fertile.line1': 'شاید به تخمک‌گذاری نزدیک باشی. دشتان فقط بعد از تخمک‌گذاری می‌تونه تأییدش کنه، اون هم اگه دمای صبحت رو ثبت کنی.',
  'insight.micro.fertile.line2': 'ترشحات شفاف، لیز و کش‌دار می‌تونه نشونهٔ نزدیک شدن تخمک‌گذاری باشه.',
  'insight.micro.fertile.line3': 'بعضی‌ها حوالی تخمک‌گذاری یه درد خفیف یک طرف لگن حس می‌کنن (میتل‌اشمرز). درد شدید رو باید پزشک ببینه.',
  'insight.micro.fertile.title': 'روزهای باروری (تخمینی)',
  'insight.micro.pms.line1': 'نوسان خلق یا هوس خوراکی نشونهٔ ضعف تو نیست؛ بدن بعضی‌ها به تغییر طبیعی هورمون‌ها حساس‌تره.',
  'insight.micro.pms.line2': 'این علائم معمولاً چند روز بعد از شروع پریود کم می‌شن. اگه بعد از پریود هم ادامه داشتن، با پزشک حرف بزن.',
  'insight.micro.pms.line3': 'اگه می‌تونی، بیشتر استراحت کن و کارهای فکری سنگین رو سبک‌تر بگیر.',
  'insight.micro.pms.title': 'روزهای PMS',
  'symptom.context.acne.normal': 'جوش زدن قبل از پریود شایعه؛ تغییر هورمون‌ها پوست رو چرب‌تر می‌کنه.',
  'symptom.context.acne.seeDoctor': 'اگه جوش‌هات خیلی شدید و دردناکن یا با درمان‌های معمول خوب نمی‌شن، ارزش داره با پزشک مشورت کنی.',
  'symptom.context.anxiety.normal': 'اضطراب خفیف قبل از پریود شایعه؛ پروژسترون می‌تونه روی گیرنده‌های آرامش‌بخش مغز (GABA) اثر بذاره.',
  'symptom.context.anxiety.seeDoctor': 'اگه اضطرابت شدید و مداومه، یا با علائم جسمی مثل تنگی نفس و تپش قلب همراهه، حتماً باید بررسی بشه.',
  'symptom.context.backache.normal': 'درد پایین کمر توی روزهای پریود شایعه؛ انقباض‌های رحم می‌تونه به این ناحیه هم تیر بکشه.',
  'symptom.context.backache.seeDoctor': 'اگه درد به پاهات تیر می‌کشه یا با بی‌حسی همراهه، باید پزشک ببینه.',
  'symptom.context.bloating.normal': 'نفخ قبل از پریود و توی روزهای پریود خیلی شایعه؛ پروژسترون حرکت روده‌ها رو کند می‌کنه.',
  'symptom.context.bloating.seeDoctor': 'اگه نفخت تا چند روز بعد از پریود هم ادامه داشت یا با درد شدید همراه بود، بهتره با پزشک در میون بذاری.',
  'symptom.context.brainfog.normal': 'گیجی، حواس‌پرتی و سخت تمرکز کردن توی پریود و فاز لوتئال شایع و موقتیه.',
  'symptom.context.brainfog.seeDoctor': 'اگه با سردرد شدید، تغییر توی دید یا علائم عصبی دیگه همراه شد، باید سریع بررسی بشه.',
  'symptom.context.breast_tender.normal': 'حساس شدن سینه‌ها توی فاز لوتئال و قبل از پریود شایعه و معمولاً خودش برطرف می‌شه.',
  'symptom.context.breast_tender.seeDoctor': 'اگه تودهٔ تازه‌ای حس کردی، از نوک سینه ترشح داشتی یا درد فقط توی یه نقطهٔ مشخص بود، باید پزشک ببینه.',
  'symptom.context.cramps.normal': 'گرفتگی و درد شکم توی ۲ تا ۳ روز اول پریود شایعه. گرما روی شکم می‌تونه آروم‌ترش کنه.',
  'symptom.context.cramps.seeDoctor': 'اگه دردت اون‌قدر شدیده که جلوی کارهای روزمره‌ت رو می‌گیره، با مسکن معمولی آروم نمی‌شه، یا بیرون از روزهای پریود هم ادامه داره، بهتره با پزشک مشورت کنی.',
  'symptom.context.depression.normal': 'غم خفیف یا بی‌حوصلگی قبل از پریود شایعه و با تغییر سطح سروتونین ارتباط داره.',
  'symptom.context.depression.seeDoctor': 'اگه این حس خیلی عمیق و مداومه، بیشتر از دو هفته طول کشیده یا به آسیب زدن به خودت فکر می‌کنی، حتماً و بدون معطلی از یه متخصص کمک بگیر.',
  'symptom.context.digestive.normal': 'یبوست یا اسهال توی روزهای پریود شایعه؛ تغییر هورمون‌ها روی کار روده‌ها هم اثر می‌ذاره.',
  'symptom.context.digestive.seeDoctor': 'اگه خیلی شدید و مداومه یا خون می‌بینی، حتماً باید پزشک بررسی کنه.',
  'symptom.context.dizziness.normal': 'سرگیجهٔ خفیف توی پریود می‌تونه از افت فشار یا خونریزی باشه؛ این روزها بیشتر آب بخور.',
  'symptom.context.dizziness.seeDoctor': 'اگه سرگیجه‌هات شدیده و تکرار می‌شه، یا از حال رفتی، حتماً باید بررسی بشه.',
  'symptom.context.fatigue.normal': 'خستگی توی پریود و فاز لوتئال شایعه.',
  'symptom.context.fatigue.seeDoctor': 'اگه خستگیت شدیده و مدام ادامه داره، با استراحت بهتر نمی‌شه، جلوی کارهای روزمره‌ت رو گرفته یا پریودهات سنگینه، بهتره پزشک بررسیش کنه؛ شاید کمبود آهن داشته باشی.',
  'symptom.context.food_craving.normal': 'هوس خوراکی، مخصوصاً شیرینی، قبل از پریود خیلی شایعه و به هورمون‌های این روزها مربوطه؛ نشونهٔ ضعف اراده نیست.',
  'symptom.context.food_craving.seeDoctor': 'اگه با عذاب وجدان شدید یا سخت‌گیری زیاد توی غذا خوردن همراهه، بهتره با یه متخصص حرف بزنی.',
  'symptom.context.headache.normal': 'سردرد نزدیک پریود شایعه؛ افت استروژن می‌تونه شروعش کنه.',
  'symptom.context.headache.seeDoctor': 'سردرد شدید و ناگهانی، یا سردردی که با علائم عصبی مثل تاری دید و بی‌حسی همراهه، باید فوراً بررسی بشه.',
  'symptom.context.hot_flash.normal': 'گرگرفتگی خفیف قبل از پریود می‌تونه پیش بیاد؛ هورمون‌ها روی دمای بدن اثر می‌ذارن.',
  'symptom.context.hot_flash.seeDoctor': 'اگه گرگرفتگی‌هات زیاد یا شدیدن، مخصوصاً اگه بیرون از روزهای پریود هم پیش میان، ارزش داره با پزشک صحبت کنی.',
  'symptom.context.insomnia.normal': 'بی‌خوابی قبل از پریود شایعه؛ تغییر دمای بدن و هورمون‌ها می‌تونه خوابت رو به هم بزنه.',
  'symptom.context.insomnia.seeDoctor': 'اگه بی‌خوابیت بیشتر از ۳ هفته طول کشیده و روزهات رو مختل کرده، بهتره با پزشک مشورت کنی.',
  'symptom.context.irritability.normal': 'زودرنجی و عصبی شدن توی فاز لوتئال و روزهای PMS شایعه و معمولاً چند روز بعد از شروع پریود کم می‌شه.',
  'symptom.context.irritability.seeDoctor': 'اگه خیلی شدیده و رابطه‌ها یا کارهای روزمره‌ت رو به هم می‌زنه، بهتره بررسی بشه.',
  'symptom.context.leg_weakness.normal': 'سستی یا خالی کردن پاها توی روزهای اول پریود شایعه؛ پروستاگلاندین‌ها، همون موادی که باعث گرفتگی می‌شن، می‌تونن رگ‌ها رو گشاد کنن و فشار خون رو موقتاً کمی پایین بیارن.',
  'symptom.context.leg_weakness.seeDoctor': 'اگه ضعفت شدید و مداومه و با استراحت یا خوردن مایعات برطرف نمی‌شه، از حال رفتی، یا تنگی نفس و تپش قلب شدید داری، حتماً باید پزشک ببینه.',
  'symptom.context.mood_swings.normal': 'بعضی‌ها قبل از پریود نوسان خلق دارن؛ بدنشون به تغییر طبیعی هورمون‌ها حساس‌تره.',
  'symptom.context.mood_swings.seeDoctor': 'اگه شدیده و رابطه‌ها یا کارت رو به هم زده، حرف زدن با یه متخصص می‌تونه کمک کنه احتمال PMDD (اختلال ملال پیش از قاعدگی) بررسی بشه.',
  'symptom.context.nausea.normal': 'تهوع خفیف توی روزهای اول پریود، مخصوصاً همراه با گرفتگی شکم، شایعه.',
  'symptom.context.nausea.seeDoctor': 'اگه تهوعت شدید یا مداومه و نمی‌ذاره غذا یا مایعات بخوری، حتماً باید بررسی بشه.',
  'symptom.context.ovulation_pain.normal': 'بعضی‌ها موقع تخمک‌گذاری یه درد خفیف یک طرف لگن حس می‌کنن (میتل‌اشمرز). معمولاً از چند دقیقه تا چند ساعت طول می‌کشه و گاهی تا دو روز.',
  'symptom.context.ovulation_pain.seeDoctor': 'اگه دردت شدیده یا داره بدتر می‌شه، یا تب، استفراغ، سرگیجه یا غش داری، همین الان برو اورژانس. اگه بیشتر از ۲ روز طول کشیده یا احتمال بارداری هست، زود به پزشک مراجعه کن.',
  'symptom.context.pelvic_heavy.normal': 'سنگینی خفیف لگن قبل از پریود یا توی روزهای پریود شایعه.',
  'symptom.context.pelvic_heavy.seeDoctor': 'اگه این سنگینی شدیده، مدام تکرار می‌شه یا اصلاً ربطی به زمان پریودت نداره، باید پزشک ببینه.',
  'symptom.context.stomach.normal': 'دل‌درد خفیف توی روزهای پریود شایعه؛ هورمون‌ها روی گوارش هم اثر می‌ذارن.',
  'symptom.context.stomach.seeDoctor': 'اگه دل‌دردت شدید یا مداومه، یا تب و استفراغ هم داری، حتماً باید پزشک بررسی کنه.',
  'symptom.context.vaginal_burning.normal': 'سوزش خفیف و گذرای واژن می‌تونه کلی دلیل ساده داشته باشه؛ از تغییر طبیعی رطوبت و اسیدیته توی سیکل تا حساسیت پوست به پد، تامپون، شویندهٔ معطر یا لباس زیر تنگ. اگه فقط یکی دو روز طول بکشه و علامت دیگه‌ای نداشته باشی، معمولاً جای نگرانی نیست.',
  'symptom.context.vaginal_burning.seeDoctor': 'اگه سوزش بیشتر از چند روز ادامه داشت، هر ماه سر یه زمان مشخص برگشت، یا با تغییر بو یا رنگ ترشحات، خارش، تب، درد لگن یا سوزش ادرار همراه شد، بهتره به پزشک زنان بگی. خوددرمانی با داروهای بدون نسخه، مخصوصاً وقتی تکرار می‌شه، می‌تونه علت اصلی رو پنهون کنه.',
  'symptom.context.vaginal_dryness.normal': 'رطوبت طبیعی این ناحیه توی سیکل بالا و پایین می‌شه و روزهای خشک‌تر، مخصوصاً بعد از پریود، طبیعیه. افت استروژن بعد از زایمان، توی شیردهی، با بعضی روش‌های هورمونی و نزدیک یائسگی هم می‌تونه باعث خشکی بشه.',
  'symptom.context.vaginal_dryness.seeDoctor': 'اگه خشکی مداومه، رابطه رو دردناک یا سوزش‌دار کرده، یا بعد از رابطه خونریزی خفیف داری، حتماً به پزشک بگو؛ راه‌های مؤثری برای کنترلش هست و لازم نیست باهاش کنار بیای.',
  // dyschezia / dyspareunia context (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // Same hard rule as the vulvovaginal trio: NEVER name a condition — not endometriosis, whatever
  // the literature says about these two being its strongest discriminators. The `normal` half must
  // stay genuinely reassuring rather than a soft warning, because both symptoms have ordinary
  // explanations that are more common than the notable one; the `seeDoctor` half carries the
  // recurrence framing, which is what actually distinguishes them.
  // Pelvic-floor context (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // Two constraints beyond the usual bar, both of which a rewrite could quietly lose:
  //   1. NAME NO CONDITION — not stress incontinence, not prolapse. Same rule as everything else
  //      on this list.
  //   2. The `normal` half must say these are COMMON and TREATABLE without implying they are
  //      something to accept. This is the one symptom family women are most often told to live
  //      with, and a reassurance that slides into "so don't worry about it" would do real harm:
  //      pelvic-floor physiotherapy is effective and under-used, and the whole point of surfacing
  //      the symptom is that she can act on it.
  'symptom.context.exertion_leakage.normal': 'نشت ادرار موقع سرفه، عطسه، خنده یا ورزش خیلی شایعه، مخصوصاً بعد از زایمان و توی سال‌های نزدیک یائسگی. تنها نیستی و چیز عجیبی برات پیش نیومده.',
  'symptom.context.exertion_leakage.seeDoctor': 'شایع بودن دلیل نمی‌شه باهاش کنار بیای. تمرین عضلات کف لگن و فیزیوتراپی تخصصیش بیشتر وقت‌ها جواب می‌ده و هرچی زودتر شروع بشه، نتیجه‌ش بهتره. اگه روی زندگی روزمره‌ت اثر گذاشته یا خودت اذیتی، همین برای گفتنش به پزشک کافیه.',
  'symptom.context.urge_leakage.normal': 'گاهی آدم یه‌دفعه دستشوییش می‌گیره و به‌موقع نمی‌رسه؛ کافئین یا مایعات زیاد هم گاهی بدترش می‌کنه.',
  'symptom.context.urge_leakage.seeDoctor': 'اگه تکرار می‌شه، خوابت رو به هم می‌زنه یا برنامه‌هات رو محدود کرده، ارزش داره به پزشک بگی. نکته‌ای که براش مهمه: نشتی که بعد از یه فوریت ناگهانی میاد با نشت موقع سرفه و فعالیت فرق داره و درمانشون هم یکی نیست؛ پس اگه هر دو رو داری، هر دو رو بگو.',
  'symptom.context.pelvic_bulge.normal': 'سنگینی توی لگن، مخصوصاً آخر روز یا بعد از زیاد ایستادن، می‌تونه دلیل ساده‌ای مثل خستگی عضلات داشته باشه.',
  'symptom.context.pelvic_bulge.seeDoctor': 'اگه حس می‌کنی چیزی توی واژن برآمده یا پایین اومده، یا این حس داره بیشتر می‌شه، باید پزشک ببینه. درمان‌های مؤثری داره و هرچی زودتر بررسی بشه، انتخاب‌های بیشتری داری.',
  'symptom.context.dyschezia.normal': 'درد یا فشار موقع اجابت مزاج توی روزهای پریود می‌تونه دلیل سادهٔ گوارشی داشته باشه؛ یبوست، نفخ، یا همون انقباض‌هایی که باعث درد پریود می‌شن و روی روده هم اثر می‌ذارن. اگه فقط یه بار پیش اومده، معمولاً جای نگرانی نیست.',
  'symptom.context.dyschezia.seeDoctor': 'اگه این درد هر ماه با پریودت برمی‌گرده، شدیده یا توی مدفوع خون می‌بینی، ارزش داره به پزشک بگی. براش مهمه بدونه فقط توی روزهای پریود پیش میاد یا همیشه؛ این رو هم بهش بگو.',
  'symptom.context.dysuria.normal': 'سوزش یا درد خفیف موقع ادرار توی روزهای پریود ممکنه از تماس ادرار با پوست حساس‌شده یا نوار بهداشتی باشه. اگه فقط یه بار پیش اومده، معمولاً جای نگرانی نیست.',
  'symptom.context.dysuria.seeDoctor': 'اگه این درد هر ماه با پریودت برمی‌گرده، یا خون توی ادرار، تب، یا درد پهلو و کمر هم داری، به پزشک بگو. براش مهمه بدونه فقط توی روزهای پریود پیش میاد یا همیشه.',
  'symptom.context.dyspareunia.normal': 'درد موقع رابطه دلیل‌های شایعی داره که بیشترشون حل می‌شن: خشکی، تحریک ناکافی، سفت شدن عضلات کف لگن از تنش یا اضطراب، یا التهاب موقتی. هیچ‌کدوم از این‌ها لزوماً نشونهٔ مشکل جدی نیست.',
  'symptom.context.dyspareunia.seeDoctor': 'اگه درد عمقیه (نه توی ورودی)، تکرار می‌شه یا نزدیک پریود بدتر می‌شه، ارزش داره پزشک بررسیش کنه. گفتنش سخته، ولی درمان‌های مؤثری داره و لازم نیست باهاش کنار بیای.',
  'symptom.context.vaginal_itching.normal': 'خارش خفیف و گاه‌به‌گاه شایعه و بیشتر وقت‌ها دلیلش پوستیه: مواد معطر پد و دستمال مرطوب، پودر لباس‌شویی یا خشکی موقت پوست. زیاد شستن و استفاده از محصولات بهداشتی داخل واژن خارش رو خوب نمی‌کنه و حتی می‌تونه باعثش بشه.',
  'symptom.context.vaginal_itching.seeDoctor': 'اگه خارش مداومه، خواب یا کارهات رو به هم زده، با ترشحات غیرعادی یا زخم و ترک پوست همراهه، یا با کنار گذاشتن محصولی که بهش شک داری باز برمی‌گرده، باید پزشک ببینه.',
  'symptom.metabolic.fatigue': 'خستگی قبل از پریود شایعه. بعضی مطالعه‌ها نشون دادن حساسیت به انسولین توی فاز لوتئال کمی کمتر می‌شه؛ وعده‌ای که کربوهیدرات رو با پروتئین و فیبر همراه کنه، انرژیت رو یکنواخت‌تر نگه می‌داره.',
  'symptom.metabolic.food_craving': 'هوس خوراکی قبل از پریود شایعه و نشونهٔ ضعف اراده نیست. بعضی مطالعه‌ها نشون دادن حساسیت به انسولین توی فاز لوتئال کمی کمتر می‌شه؛ خوردن غلات کامل همراه با پروتئین یا چربی سالم (مثل مغزها) کمک می‌کنه قند خونت پایدارتر بمونه.',
  'cluster.note.endometriosis_leaning.label': 'درد شدید + مشکلات گوارشی + خونریزی نامنظم',
  'cluster.note.endometriosis_leaning.text': 'اگه چند تا از این‌ها رو با هم و مدام داری، ارزش داره به پزشک بگی: درد شدید پریود که با مسکن معمولی خوب نمی‌شه، درد موقع رابطهٔ جنسی، درد موقع ادرار یا اجابت مزاج، نفخ و مشکلات گوارشی هماهنگ با سیکلت، یا خونریزی و لکه‌بینی بین پریودها. کنار هم بودن این‌ها مهم‌تر از هر کدوم به‌تنهاییه و می‌تونه به اندومتریوز اشاره داشته باشه.',
  'cluster.note.pcos_leaning.label': 'بی‌نظمی سیکل + تغییر پوست، مو یا وزن',
  'cluster.note.pcos_leaning.text': 'اگه سیکل‌هات نامنظم یا خیلی دور از همن (یا گاهی قطع می‌شن) و هم‌زمان موهای زائد روی صورت یا بدن، جوش مقاوم، ریزش مو یا اضافه‌وزن نسبتاً ناگهانی داری، این‌ها کنار هم می‌تونه به سندروم تخمدان پلی‌کیستیک (PCOS؛ اسم جدیدش از ۱۴۰۵: PMOS) اشاره داشته باشه. ارزش داره با پزشک در میون بذاری، مخصوصاً اگه به بارداری هم فکر می‌کنی.',
  'share.follicular.friend': 'این روزا دلم یه برنامهٔ خوب می‌خواد. 🌱 این هفته چی‌کاره‌اید؟',
  'share.follicular.partner': 'اگه کار یا برنامهٔ مهمی داریم، این روزا وقت خوبیه بشینیم درباره‌ش حرف بزنیم. 🌱',
  'share.luteal.friend': 'این روزا بیشتر تو حال‌وهوای خونه و آرامشم. ☕ برنامه‌های خلوت‌تر بیشتر بهم می‌چسبه.',
  'share.luteal.partner': 'این چند روز دلم آرامش و خلوت می‌خواد. ☕ یه شب آروم توی خونه خیلی می‌چسبه.',
  'share.menstrual.friend': 'بچه‌ها من پریودم و امروز حالم زیاد خوب نیست. 🩸 اگه دیر جواب دادم نگران نشید، دارم استراحت می‌کنم.',
  'share.menstrual.partner': 'پریود شدم؛ امروز درد دارم و انرژیم کمه. 🩸 ممنون می‌شم امروز هوامو بیشتر داشته باشی و یه کم از کارها رو تو جلو ببری.',
  'share.pms.friend': 'این روزا PMS دارم و ممکنه یه کم کم‌حرف یا زودرنج باشم. 🍂 تقصیر تو نیست، هورمون‌هامه.',
  'share.pms.partner': 'این چند روز به خاطر PMS یه کم حساس و بی‌حوصله‌ام. 🍂 اگه سر چیزای کوچیک واکنش نشون دادم، به خاطر همینه؛ فقط یه کم صبوری می‌خوام.',

  // --- Calendar month and weekday names (src/format.js) --------------------------------
  // Moved out of format.js 2026-08-23, VERBATIM. Two things a reader will wonder about:
  //
  // 1. The Gregorian names are PERSIAN (a deliberate product decision, 2026-08-23: "calendar is different from
  //    language"). They were English until then — a Persian user who picked «میلادی» got
  //    "21 March 2026" in Latin script inside an RTL Persian interface, because the calendar
  //    SYSTEM was silently deciding the language. It no longer does: calSystem picks which
  //    calendar, locale picks the words and numerals, and they are independent. These twelve are
  //    the only NEW Persian copy in the whole fa/ar/en migration — everything else moved
  //    verbatim — so they are unreviewed, though they are conventional renderings rather than
  //    anything clinical.
  // 1b. `weekday.gregorian.*` is the same single-letter set as the Jalali one, ROTATED, because
  //    the Gregorian week starts Sunday and the Jalali week starts Saturday. Same letters, and
  //    that is correct: they name the same seven days.
  // 2. Weekday sets stay per-CALENDAR, not just per-language: the Jalali week starts
  //    Saturday and the Gregorian week starts Sunday, so the array choice carries
  //    ordering, not only wording. Do not collapse them into one list.
  'month.jalali.1': 'فروردین',
  'month.jalali.2': 'اردیبهشت',
  'month.jalali.3': 'خرداد',
  'month.jalali.4': 'تیر',
  'month.jalali.5': 'مرداد',
  'month.jalali.6': 'شهریور',
  'month.jalali.7': 'مهر',
  'month.jalali.8': 'آبان',
  'month.jalali.9': 'آذر',
  'month.jalali.10': 'دی',
  'month.jalali.11': 'بهمن',
  'month.jalali.12': 'اسفند',
  'month.gregorian.1': 'ژانویه',
  'month.gregorian.2': 'فوریه',
  'month.gregorian.3': 'مارس',
  'month.gregorian.4': 'آوریل',
  'month.gregorian.5': 'مه',
  'month.gregorian.6': 'ژوئن',
  'month.gregorian.7': 'ژوئیه',
  'month.gregorian.8': 'اوت',
  'month.gregorian.9': 'سپتامبر',
  'month.gregorian.10': 'اکتبر',
  'month.gregorian.11': 'نوامبر',
  'month.gregorian.12': 'دسامبر',
  'weekday.jalali.0': 'ش',
  'weekday.jalali.1': 'ی',
  'weekday.jalali.2': 'د',
  'weekday.jalali.3': 'س',
  'weekday.jalali.4': 'چ',
  'weekday.jalali.5': 'پ',
  'weekday.jalali.6': 'ج',
  'weekday.gregorian.0': 'ی',
  'weekday.gregorian.1': 'د',
  'weekday.gregorian.2': 'س',
  'weekday.gregorian.3': 'چ',
  'weekday.gregorian.4': 'پ',
  'weekday.gregorian.5': 'ج',
  'weekday.gregorian.6': 'ش',
  'weekday.full.0': 'یکشنبه',
  'weekday.full.1': 'دوشنبه',
  'weekday.full.2': 'سه‌شنبه',
  'weekday.full.3': 'چهارشنبه',
  'weekday.full.4': 'پنجشنبه',
  'weekday.full.5': 'جمعه',
  'weekday.full.6': 'شنبه',
  'calendar.dayHeading.today': 'امروز، {date}',
  'calendar.dayHeading.weekday': '{weekday}، {date}',

  // --- Day-editor controls (src/components.jsx) ----------------------------------------
  // First pass over components.jsx, 2026-08-23: the option and tab LABEL catalogs only. That file
  // holds ~351 Persian-bearing lines and most of the rest is prose inside JSX, a large share of it
  // the reviewed clinical copy AGENTS.md tracks — so it is being migrated in passes, and these are
  // the mechanical ones: plain labels on controls a user taps every day.
  //
  // `pain.severity.*` and `symptom.severity.*` are deliberately SEPARATE namespaces even though
  // both read خفیف/متوسط/شدید-ish. They are different scales on different controls (abdominal pain
  // 1-3 vs. symptom intensity 1-3) and a translator must be free to word them differently; merging
  // them to save three keys would silently couple two unrelated controls.
  'dayTab.label.bleed': 'خونریزی',
  'dayTab.label.clinical': 'دما و تخمک‌گذاری',
  'dayTab.label.discharge': 'ترشحات',
  'dayTab.label.energy': 'انرژی',
  'dayTab.label.sex': 'رابطهٔ جنسی و پیشگیری',
  'dayTab.label.symptoms': 'علائم و درد',
  'flow.label.heavy': 'زیاد',
  'flow.label.light': 'کم',
  'flow.label.medium': 'متوسط',
  'flow.label.spotting': 'لکه‌بینی',
  'symptom.severity.1': 'خفیف',
  'symptom.severity.2': 'متوسط',
  'symptom.severity.3': 'شدید',
  'pain.side.center': 'وسط',
  'pain.side.left': 'سمت چپ',
  'pain.side.right': 'سمت راست',
  'pain.side.unsure': 'نمی‌دونم',
  'pain.location.lower_abdomen': 'پایین شکم',
  'pain.location.lower_back': 'کمر',
  'pain.location.pelvic': 'لگن',
  'pain.location.upper_abdomen': 'بالای شکم',
  'pain.severity.1': 'خفیف',
  'pain.severity.2': 'متوسط',
  'pain.severity.3': 'شدید',
  'pain.duration.all_day': 'کل روز',
  'pain.relief.not_taken': 'نخوردم',
  'pain.relief.helped': 'اثر کرد',
  'pain.relief.not_helped': 'اثر نکرد',
  'pain.impact.none': 'نه',
  'pain.impact.limited': 'مجبور شدم کمترشون کنم',
  'pain.impact.stopped': 'نتونستم انجامشون بدم',
  'pain.duration.brief': 'چند دقیقه',
  'pain.duration.hours': 'چند ساعت',

  // --- BleedClassificationCard (src/components.jsx) -------------------------------------
  // Second pass over components.jsx, 2026-08-23 (see the i18n migration plan — this
  // region was picked first because it already has a dedicated regression test,
  // test/bleed-classification-header.test.js, which asserts these exact Persian strings and
  // therefore proves the move verbatim, unchanged. Copy status is UNCHANGED by this move:
  // the ovulation-anchored/luteal-anchored/fertile-signal/personal-baseline(-coldstart)
  // reasonText strings were reviewed and approved by a clinician 2026-07-04; the
  // premenstrual-precursor and postpartum-lochia reasonText/header strings, and every
  // header-only string added in the 2026-08-17 bug fix, are still DRAFT/unreviewed — see
  // AGENTS.md's clinical-copy-review list. Do not reword anything here; that is a separate
  // change with its own review.
  'bleed.classification.reason.manual': 'خودت گفتی این خونریزی پریود حساب نشه.',
  'bleed.classification.reason.spotting_only': 'چون فقط لکه‌بینی ثبت شده، نه خونریزی.',
  'bleed.classification.reason.ovulation_anchored': 'خونریزی سبکی نزدیک تخمک‌گذاری تأییدشده‌ت؛ به لکه‌بینی طبیعی روزهای تخمک‌گذاری می‌خوره.',
  'bleed.classification.reason.fertile_signal': 'خونریزی سبکی هم‌زمان با نشونه‌های باروری (مثل ترشحات یا مثبت شدن تست LH)؛ به لکه‌بینی وسط سیکل می‌خوره.',
  'bleed.classification.reason.personal_baseline': 'این خونریزی از پریودهای همیشگی خودت سبک‌تر و کوتاه‌تره.',
  'bleed.classification.reason.personal_baseline_coldstart': 'خونریزی سبک و کوتاهیه. دشتان هنوز پریودهات رو خوب نمی‌شناسه، برای همین فعلاً محض احتیاط لکه‌بینی حسابش می‌کنه.',
  'bleed.classification.reason.luteal_anchored': 'فاصلهٔ این خونریزی با تخمک‌گذاری تأییدشده‌ت به طول معمول فاز لوتئالت می‌خوره، پس شروع پریود جدیدته.',
  'bleed.classification.reason.premenstrual_precursor': 'این خونریزی سبک چند روز قبل از یه خونریزی پررنگ‌تر ثبت شده؛ برای همین لکه‌بینی پیش از پریود حساب شده، نه شروع خود پریود.',
  'bleed.classification.reason.postpartum_lochia': 'این خونریزی توی چند هفتهٔ اول بعد از زایمانیه که ثبت کردی؛ برای همین خونریزی پس از زایمان (لوشیا) حساب شده، نه شروع پریود. اگه یک نوار بهداشتی رو در یک ساعت یا کمتر خیس می‌کنه، لخته‌های بزرگ داره، یا بعد از کم شدن دوباره زیاد شده، این اورژانسیه؛ همین حالا به اورژانس برو.',
  'bleed.classification.reason.default': 'مقدار این خونریزی و فاصله‌ش از پریود قبلی به شروع یه پریود می‌خوره.',
  'bleed.classification.header.period_start': 'شروع پریود حساب شد',
  'bleed.classification.header.period_continuation': 'جزو همین پریود حساب شد',
  'bleed.classification.header.lochia': 'خونریزی پس از زایمان حساب شد',
  'bleed.classification.header.manual': 'خودت گفتی حساب نشه',
  'bleed.classification.header.premenstrual_precursor': 'لکه‌بینی پیش از پریود حساب شد',
  'bleed.classification.header.mid_cycle': 'لکه‌بینی وسط سیکل حساب شد',
  'bleed.classification.header.shorter_than_pattern': 'لکه‌بینی حساب شد (کوتاه‌تر از پریودهات)',
  'bleed.classification.header.default': 'لکه‌بینی حساب شد',
  'bleed.classification.reason_suffix': 'دشتان این رو خودش از روی ثبت‌هات تشخیص می‌ده؛ لازم نیست تو تصمیم بگیری.',
  'bleed.classification.colorNote.period': 'رنگ خون پریود معمولاً روزبه‌روز عوض می‌شه؛ قرمز روشن یعنی خون تازه‌تره.',
  'bleed.classification.colorNote.spotting': 'خون قهوه‌ای یا تیره توی لکه‌بینی شایعه، چون کندتر خارج شده و کمی اکسید شده. این یکی از دلیل‌هاییه که دشتان لکه‌بینی حسابش کرده، نه پریود.',
  'bleed.classification.excludeButton': 'مطمئنم این پریود نبوده، حسابش نکن',
  'bleed.classification.excludeNote': 'اگه مطمئن نیستی، لازم نیست کاری کنی؛ دشتان خودش حسابش رو داره.',
  'bleed.classification.restoreButton': 'دوباره پریود حسابش کن',
  'bleed.classification.confirmButton': 'این پریودم بود',
  'bleed.classification.unconfirmButton': 'بذار دشتان خودش تشخیص بده',
  'bleed.classification.reason.confirmed': 'چون خودت گفتی این پریودت بوده، پریود حساب شد.',

  // --- DrspCard / DrspCoreDomainChart / DrspLegend / DrspReportGrid (components.jsx) ----
  // Third pass over components.jsx, 2026-08-23.
  // Covers every DRSP-prefixed component ahead of MedicalReport: the day-editor entry card, its
  // per-item row's fixed chrome, the per-span trend chart, the legend, and the report grid. Moved
  // verbatim, no rewording. Review status, unchanged by the move:
  //   - `drsp.card.placement*` — reviewed 2026-07-27 (§4c); «نمایش داده می‌شن» not «ثبت می‌شن»
  //     is the invariant that review pinned, and it is still the emphasized clause here.
  //   - `drsp.reportGrid.legend*`/`.introHeading`/`.introBody` — REVIEWED AND ADOPTED 2026-08-02
  //     (native-speaker + clinician pass, three rounds: چرخه -> سیکل (چرخه); «میان‌سیکل» split to
  //     «میان سیکل (چرخه)»).
  //   - Everything else below (DrspCard's screen titles/nav buttons, the chart's fallback/aria/
  //     axis text, the report grid's empty-state and table-header strings) has no prior review
  //     record and is unreviewed, same bar as everything else on AGENTS.md's clinical-copy list.
  // Any future edit to a reviewed key re-opens review — see AGENTS.md.
  'drsp.card.placementTitle': 'ثبت روزانهٔ حال‌وهوا',
  'drsp.card.placementBody': 'حالت توی طول ماه بالا و پایین می‌شه. اگه هر روز این‌ها رو ثبت کنی، کم‌کم الگوش رو می‌بینی و یه گزارش مستند هم برای پزشکت داری. چیزهایی که اینجا وارد می‌کنی، توی «علائم و درد» هم {emphasis} تا لازم نباشه دوباره ثبتشون کنی.',
  'drsp.card.placementEmphasis': 'نمایش داده می‌شن',
  'drsp.card.screenTitle.core': 'احساسات اصلی',
  'drsp.card.moreDetailsButton': '+ ثبت جزئیات بیشتر',
  'drsp.card.screenTitle.screen2': 'احساسات دیگه و تمرکز',
  'drsp.card.screenTitle.screen3': 'انرژی، خواب و تغذیه',
  'drsp.card.screenTitle.screen4': 'علائم جسمی',
  'drsp.card.screenTitle.screen5': 'اثرش روی کارهای روزانه',
  'drsp.card.continueButton': 'ادامه ←',
  'drsp.card.prevButton': '→ قبلی',
  'drsp.card.nextButton': 'بعدی ←',
  'drsp.coreChart.insufficientData': '{item}: برای کشیدن این نمودار حداقل ۲ ثبت لازمه.',
  'drsp.coreChart.ariaSummary': 'نمودار روند {item}: {count} ثبت، مقیاس ۱ تا ۶، در طول این سیکل.',
  'drsp.coreChart.cpassThreshold': 'آستانهٔ C-PASS',
  'drsp.coreChart.dayAxisLabel': 'روز {day}',
  'drsp.reportGrid.legend.pre': 'بازه پیش از قاعدگی (۷ روز آخر سیکل (چرخه))',
  'drsp.reportGrid.legend.post': 'بازه پس از قاعدگی (روز +۴ تا +۱۰)',
  'drsp.reportGrid.legend.mid': 'میان سیکل (چرخه) (خارج از محاسبهٔ C-PASS)',
  'drsp.reportGrid.legend.scale': 'مقیاس: ۱=اصلاً … ۶=بسیار شدید؛ خط‌چین در نمودارها = آستانهٔ C-PASS (≥۴ / ≤۳)',
  'drsp.reportGrid.emptyHeading': 'گزارش DRSP — پرسش‌نامه ثبت روزانه شدت علائم',
  'drsp.reportGrid.emptyBody': 'هنوز داده‌ای در بازه‌های پیش و پس از قاعدگی ثبت نشده است.',
  'drsp.reportGrid.introHeading': 'گزارش DRSP — پرسش‌نامه ثبت روزانه شدت علائم (Daily Record of Severity of Problems)',
  'drsp.reportGrid.introBody': 'این گزارش تمام روزهای ثبت‌شدهٔ هر سیکل (چرخه) را نشان می‌دهد، نه فقط دو بازهٔ C-PASS را — به‌همین دلیل هر سیکل (چرخه) در چند بلوکِ ۱۴روزهٔ پشت‌سرهم آمده و بالای هر بخش، یک نمودار روند برای چهار حوزهٔ اصلی و یک راهنمای رنگ/مقیاس تکرار می‌شود تا خواندن هر بخش نیازی به مراجعه به صفحات قبل نداشته باشد. تفسیر بالینی و تشخیص نهایی بر عهده متخصص است.',
  'drsp.reportGrid.spanTitle': 'شروع قاعدگی: {date}',
  'drsp.reportGrid.inProgressBadge': ' (در جریان)',
  'drsp.reportGrid.blockTitle': 'روزهای {from} تا {to}',
  'drsp.reportGrid.itemColHeader': 'علامت (DRSP)',
  'drsp.reportGrid.domainColHeader': 'حوزه',
  'drsp.reportGrid.unscoredDomainLabel': 'تداخل عملکردی',
  'drsp.reportGrid.unscoredNote': ' (خارج از معیار DSM-5)',

  // --- PbacScoreBar / PbacCounterRow / PbacCard (components.jsx) ------------------------
  // Fourth pass over components.jsx, 2026-08-23.
  // Had no dedicated test before this pass — see test/pbac-card.test.js, added in the same
  // commit, same mounting technique as drsp-card.test.js. Moved verbatim, no rewording.
  // NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED throughout, same as before the move — see the
  // "NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED copy throughout" comment above PbacScoreBar in
  // components.jsx and AGENTS.md's clinical-copy-review list.
  // `pbac.label.*` is reused across the pads/tampons counter rows (کم‌رنگ/متوسط/کاملاً خیس are
  // identical wording in both groups) — same dedup reasoning as symptoms.jsx's shared catalog.
  'pbac.scoreBar.zeroLabel': '۰',
  'pbac.scoreBar.thresholdLabel': 'آستانهٔ خونریزی سنگین: {threshold}',
  'pbac.counterRow.decreaseAriaLabel': 'کم کردن {label}',
  'pbac.counterRow.increaseAriaLabel': 'زیاد کردن {label}',
  'pbac.card.collapsedLabel': 'شمارش پد و لخته (PBAC)',
  'pbac.card.periodTotalSuffix': ' · مجموع این پریود: {total}',
  'pbac.card.title': 'شمارش پد و لخته (PBAC)',
  'pbac.card.closeAriaLabel': 'بستن',
  'pbac.card.intro': 'پدها، تامپون‌ها و لخته‌های امروز رو بشمار. این‌طوری مقدار خونریزی دقیق‌تر تخمین زده می‌شه؛ جای «شدت» بالا رو نمی‌گیره.',
  // Every `expert.*` key was removed 2026-08-30 when the Bayesian clinical assistant was taken out
  // of the app entirely. The orphan guard in i18n.test.js is what forces
  // this cleanup to happen in the same pass as the feature removal rather than years later.
  // Urgent red-flag guidance (added 2026-08-30, audit item B3). NOT-YET-CLINICIAN/
  // NATIVE-SPEAKER-REVIEWED — and of everything on this list, this is the copy where an
  // over-softening edit does the most damage. Three constraints:
  //   1. THE RATE MUST STAY A RATE. "Heavy bleeding" is not the criterion; a pad or tampon soaked
  //      through every hour for more than two hours in a row is (ACOG / standard urgent-care
  //      guidance). Blurring it into "if bleeding is very heavy" makes it unusable, because
  //      "very heavy" is exactly what she cannot judge and why she is counting in the first place.
  //   2. `redFlagCannotDetect` MUST NOT BE REMOVED OR SOFTENED. It is the whole safety argument
  //      for the block: this card counts, scores and compares against a medical threshold, which
  //      reads as "the app is watching this". It cannot see a rate — there are no timestamps — so
  //      it has to say so, or its implied promise is false at the one moment that matters.
  //   3. It says GO / SEEK CARE NOW, not "mention it to your doctor". Every other clinical string
  //      in this app is deliberately non-urgent; this one is the exception and must stay one.
  // SPLIT from one run-on sentence into three scannable triggers + one instruction (2026-08-30,
  // same day). The clinical content is UNCHANGED — every clause is its original wording, just
  // separated — because three triggers welded into a single sentence is guide prose whatever
  // colour the box is, and a criterion that has to be parsed is not usable at the moment it
  // applies. Keep them as separate items; do not re-merge them into a paragraph.
  'pbac.card.redFlagTitle': 'کِی باید فوراً کمک بگیری',
  'pbac.card.redFlagRate': 'هر ساعت یک پد یا تامپون کاملاً خیس، بیشتر از دو ساعت پشت سر هم',
  'pbac.card.redFlagClots': 'لخته‌های بزرگ‌تر از یه سکه (حدود ۲٫۵ سانت)، پشت سر هم',
  'pbac.card.redFlagSymptoms': 'سرگیجه، ضعف، تپش قلب یا حس غش همراه با خونریزی',
  'pbac.card.redFlagAction': 'منتظر تموم شدن پریود نمون؛ همون موقع به پزشک یا اورژانس مراجعه کن.',
  'pbac.card.redFlagCannotDetect': 'دشتان نمی‌تونه این وضعیت رو خودش تشخیص بده، چون ساعت ثبت نمی‌شه؛ به قضاوت خودت تکیه کن، نه به این عدد.',
  'pbac.card.todayScoreLabel': 'امتیاز امروز: {score}',
  'pbac.card.periodTotalLabel': 'مجموع این پریود: {total}',
  'pbac.card.groupTitle.pads': 'پد',
  'pbac.card.groupTitle.tampons': 'تامپون',
  'pbac.card.groupTitle.clots': 'لخته',
  'pbac.card.groupTitle.flooding': 'خونریزی ناگهانی و شدید (سرریز)',
  'pbac.label.light': 'کمی خونی',
  'pbac.label.moderate': 'متوسط',
  'pbac.label.soaked': 'کاملاً خیس',
  // pbac.hint.* (added 2026-09-07, decision D2) — the textual staining anchors that stand in for
  // the pictorial chart. They describe HOW MUCH OF THE SURFACE is soaked, which is the dimension
  // Higham's illustrations encode, and are worded to work for both pads and tampons since one key
  // serves both groups. Semantic constraint, not a tone preference: these must stay descriptions of
  // an OBSERVABLE PROPORTION («حدود نصفش») and must never become severity words («زیاد», «شدید») —
  // a severity word is exactly the unanchored self-judgement they exist to replace.
  'pbac.hint.light': 'چند لکه؛ کمتر از یک‌چهارمش خیس',
  'pbac.hint.moderate': 'حدود نصفش خیس شده',
  'pbac.hint.soaked': 'کاملاً خیس، تقریباً همه‌ش',
  'pbac.label.clotSmall': 'کوچک',
  'pbac.label.clotLarge': 'بزرگ (بیش از ۲٫۵ سانت)',
  'pbac.label.floodingToday': 'چند بار امروز',
  'pbac.card.menorrhagiaNote': 'مجموع این پریود به حدی رسیده که این چک‌لیست برای بررسی خونریزی سنگین در نظر می‌گیره. جای نگرانی نیست؛ دفعهٔ بعد که پیش پزشک رفتی بهش بگو.',

  // --- MucusPicker / LhPicker / ContraceptionControl (components.jsx) --------------------
  // Fifth pass over components.jsx, 2026-08-23.
  // Moved verbatim, no rewording. NOT-YET-NATIVE-SPEAKER-REVIEWED throughout — same bar as
  // before the move; see AGENTS.md's clinical-copy-review list (the contraception section in
  // particular is flagged there under the 2026-08-16 copperIud/sex-tab-move entries).
  // Both LhPicker and ContraceptionControl destructured their option arrays as `[v, t]` before
  // this pass, shadowing the imported message helper — renamed to `[v, labelKey]` at the call
  // site as part of the migration.
  'mucusPicker.card.collapsedLabel': 'ثبت ترشحات (اختیاری)',
  'mucusPicker.card.title': 'ترشحات دهانهٔ رحم',
  'mucusPicker.card.subtitle': 'از چیزهایی که امروز دیدی یا حس کردی، بارورترینش رو انتخاب کن.',
  'mucusPicker.card.confounders': 'دو چیز ممکنه شبیه ترشحات بارور باشه: خیسی موقع برانگیختگی جنسی، و منی یا ژل روان‌کننده تا یه روز بعد از رابطه. برای ثبت امروز، ببین بقیهٔ روز چی دیدی یا حس کردی؛ مثلاً موقع دستشویی رفتن.',
  'mucusPicker.card.confoundersToggle': 'چه چیزهایی با ترشحات روزهای باروری اشتباه می‌شه؟',
  'lhPicker.card.title': 'کیت تخمک‌گذاری (LH)',
  'lhPicker.card.subtitle': 'تست ادرار',
  'lhPicker.card.groupAriaLabel': 'کیت تخمک‌گذاری',
  'lhPicker.result.negative': 'منفی',
  'lhPicker.result.positive': 'مثبت',
  'lhPicker.result.peak': 'اوج',
  'lhPicker.status.empty': 'نتیجهٔ کیت رو انتخاب کن',
  'lhPicker.status.negative': 'یک خط، یا خط دوم کم‌رنگ‌تر',
  'lhPicker.status.positive': 'خط دوم هم‌رنگ خط کنترل',
  'lhPicker.status.peak': 'خط دوم پررنگ‌تر از خط کنترل',
  'contraception.card.sectionTitle': 'پیشگیری از بارداری',
  'contraception.card.groupAriaLabel': 'روش پیشگیری فعلی',
  'contraception.method.shortActing': 'قرص، پچ یا حلقه',
  'contraception.method.larc': 'آی‌یودی هورمونی یا ایمپلنت',
  'contraception.method.injectable': 'آمپول سه‌ماهه (دپو)',
  'contraception.method.copperIud': 'آی‌یودی مسی (بدون هورمون)',
  'contraception.status.injectableActive': 'آمپول جدید زدی؟ دوباره انتخابش کن تا تاریخش به‌روز بشه',
  'contraception.status.copperIudActive': 'ثبت شده. هورمون نداره و جلوی تخمک‌گذاری رو نمی‌گیره؛ برای همین دشتان همچنان از دما و ترشحاتت استفاده می‌کنه',
  'contraception.status.otherActive': 'ثبت شده و تا وقتی «دیگه استفاده نمی‌کنم» رو نزنی همین‌طور می‌مونه؛ لازم نیست هر روز ثبتش کنی',
  'contraception.status.inactive': 'اگه از روشی استفاده می‌کنی، انتخابش کن',
  'contraception.card.stopButton': 'دیگه استفاده نمی‌کنم',
  'contraception.since.label': 'از {date}',
  'contraception.since.editButton': 'تاریخش رو عوض کن',
  'contraception.since.editHint': 'اگه قبل از امروز شروعش کردی، روزی که شروع کردی رو انتخاب کن.',
  'contraception.since.errorFuture': 'تاریخ شروع نمی‌تونه بعد از امروز باشه.',
  'contraception.since.errorBeforePrevious': 'این تاریخ قبل از شروع روش قبلیته؛ یه روز بعدتر رو انتخاب کن.',
  'contraception.since.saveButton': 'ذخیره',
  'contraception.since.cancelButton': 'انصراف',
  'contraception.card.justStoppedNote': 'بدنت داره به سیکل طبیعی خودش برمی‌گرده؛ تا الگوی واقعیت معلوم بشه، پیش‌بینی‌ها محتاط‌ترن.',
  'contraception.missedDose.cancelButton': 'نه، فراموش نکرده بودم',
  'contraception.missedDose.toggleButton': 'یه نوبتش رو یادم رفت',
  'contraception.missedDose.activeNote': 'ممکنه این روش تا چند روز کمتر از همیشه ازت محافظت کنه. برای اینکه بدونی الان چی‌کار کنی، مثلاً کاندوم یا قرص اورژانسی لازمه یا نه، بروشور توی جعبه رو بخون یا از داروساز بپرس. پیش‌بینی‌ها هم فعلاً محتاط‌ترن؛ ثبت دمای پایه کمک می‌کنه زودتر بفهمیم تخمک‌گذاری برگشته یا نه.',
  'contraception.missedDose.autoOnlyNote': 'این رو خودت ثبت نکردی؛ چون بیشتر از ۱۵ هفته از آخرین آمپولت گذشته، خودش فعال شد.',

  // --- DayEditor (components.jsx) --------------------------------------------------------
  // Sixth pass over components.jsx, 2026-08-23.
  // Covers DayEditor's own JSX literals only — its sub-components (FlowPicker, BleedClassification
  // Card, PbacCard, MucusPicker, LhPicker, ContraceptionControl, PainCard, SexControl, the various
  // guide/self-check cards) were migrated in earlier passes or are out of scope for this one.
  // Includes EMERGENCY_CONTRACEPTION_TYPES (a small module-scope array read only by DayEditor's own
  // EC section) for the same reason CONTRACEPTION_METHODS moved with ContraceptionControl in the
  // previous pass — its map callback also shadowed `t` as `[v,t]`, fixed here to `[v,labelKey]`,
  // same shadowing pitfall as before.
  // Moved verbatim, no rewording. NOT-YET-NATIVE-SPEAKER-REVIEWED throughout, same bar as the rest
  // of AGENTS.md's clinical-copy list — the BBT/disturbances/EC copy in particular is flagged there.
  // test/ui-smoke.test.js asserts substrings 'دمای بیدارباش' and 'قرص اورژانسی' — both survive
  // verbatim inside dayEditor.clinical.bbtLabel / dayEditor.ec.sectionTitle unchanged.
  'dayEditor.tablist.ariaLabel': 'بخش‌های ثبت روزانه',
  'dayEditor.rows.loggedAriaLabel': 'ثبت‌شده',
  'dayEditor.clinical.bbtLabel': 'دمای پایهٔ بدن (BBT)',
  'dayEditor.clinical.bbtHint': 'قبل از بلند شدن از تخت',
  'dayEditor.clinical.disturbancesTitle': 'چیزهایی که دما رو به هم می‌زنن',
  'dayEditor.clinical.disturbancesHint': 'اگه یکی از این‌ها بود، بزن؛ دمای اون روز توی محاسبه نمیاد.',
  'dayEditor.discharge.mirrorTitle': 'علائم این ناحیه',
  'dayEditor.symptoms.subtitle': 'هر علامتی داشتی بزن؛ دشتان خودش علائم پریود و PMS رو از هم جدا می‌کنه.',
  'dayEditor.ec.sectionTitle': 'قرص اورژانسی',
  'dayEditor.sex.feelTitle': 'چطور بود؟',
  'dayEditor.sex.feel.pain': 'درد',
  'dayEditor.sex.feel.dry': 'خشکی',
  'dayEditor.sex.feel.good': 'خوب',
  'dayEditor.ec.groupAriaLabel': 'نوع قرص اورژانسی',
  'dayEditor.ec.type.lng': 'لوونورژسترل',
  'dayEditor.ec.dose.lng': '(۲ قرص)',
  'dayEditor.ec.type.upa': 'اولیپریستال',
  'dayEditor.ec.dose.upa': '(یک قرص)',
  'dayEditor.ec.activeNote': 'تا پریود بعدی، پیش‌بینی‌ها محتاط‌ترن؛ ممکنه تخمک‌گذاری عقب بیفته، و خونریزی نامنظم طبیعیه',
  'dayEditor.ec.inactiveNote': 'قرص اورژانسی خوردی؟ نوعش رو انتخاب کن',
  'dayEditor.notes.title': 'یادداشت',
  'dayEditor.notes.saveAriaLabel': 'ذخیرهٔ یادداشت',
  'dayEditor.notes.placeholder': 'هر چی دوست داری بنویس...',
  'dayEditor.notes.ariaLabel': 'یادداشت روز',

  // --- MedicalReport (components.jsx) -----------------------------------------------------
  // Seventh pass over components.jsx, 2026-08-23. Moved verbatim, no rewording.
  // NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED throughout, same bar as before the move — this is
  // clinical/doctor-facing copy, same category as the DRSP report grid and PBAC checklist.
  // Reuses existing keys where the text is byte-identical (flow.label.*, lhPicker.result.
  // negative/positive, pain.side.*, pain.severity.*, pain.duration.*, and three of the four
  // pain.location.* keys) rather than duplicating them — this report's own tables render the
  // exact same flow/LH/pain vocabulary FlowPicker/LhPicker/PainCard already use elsewhere, so a
  // translator only has to word each of those once. The one exception is
  // `medicalReport.painLocation.lowerBack`: this report's own table literally read 'کمر/فیله'
  // (reversed order, no spaces) where PainCard's `pain.location.lower_back` reads 'فیله / کمر' —
  // two different strings for the same concept in the pre-migration source, so verbatim-moves-as-
  // is means keeping them as two distinct keys rather than quietly unifying the wording.
  'medicalReport.header.title': 'گزارش سیکل قاعدگی بر پایهٔ روش سمپتوترمال (Symptothermal)',
  'medicalReport.header.meta': 'تهیه‌شده در برنامهٔ دشتان، از ثبت‌های خود کاربر • تاریخ گزارش: {date}',
  'medicalReport.header.disclaimer': 'تفسیر بالینی و تشخیص نهایی بر عهدهٔ متخصص است.',
  'medicalReport.stat.avgCycleLength': 'میانگین طول سیکل (روز)',
  'medicalReport.stat.avgPeriodLength': 'میانگین مدت خونریزی (روز)',
  'medicalReport.stat.regularityStatus': 'نظم سیکل‌ها',
  'medicalReport.stat.recordedCycles': 'تعداد سیکل‌های ثبت‌شده',
  'medicalReport.stat.confirmedOvulations': 'جهش حرارتی تأییدشده / سیکل‌های با ثبت کافی دما',
  'medicalReport.stat.lutealPhaseLength': 'طول محاسبه‌شدهٔ فاز لوتئال (روز)',
  'medicalReport.stat.samplesSuffix': ' (از {n} سیکل)',
  'medicalReport.stat.cycleLengthRange': 'دامنهٔ تغییرات طول سیکل (روز)',
  'medicalReport.stat.irregular': 'نوسان زیاد (Irregular)',
  'medicalReport.stat.normalRange': 'در محدودهٔ طبیعی',
  'medicalReport.stat.regularityPattern': 'الگوی نظم',
  'medicalReport.alert.developmentalLabel': 'ملاحظهٔ بالینی:',
  'medicalReport.alert.developmentalText': 'طبق اظهار کاربر، قاعدگی به‌تازگی شروع شده است (سال‌های نخست پس از منارک). نوسان شدید طول سیکل و سیکل‌های بدون تخمک‌گذاری در این سال‌ها از نظر فیزیولوژیک شایع است و لزوماً نشانهٔ اختلال ساختاری یا هورمونی نیست.',
  'medicalReport.alert.developmentalOutOfRange': 'دست‌کم یک سیکل خارج از محدودهٔ معمول نوجوانی ({min} تا {max} روز، ACOG) ثبت شده است.',
  'medicalReport.alert.developmentalHeavyBleeding': 'خونریزی سنگین (امتیاز PBAC ۱۰۰ یا بیشتر) ثبت شده است؛ این در نوجوانی طبیعی تلقی نمی‌شود و بررسی کم‌خونی و اختلالات انعقادی را مطرح می‌کند.',
  'medicalReport.alert.irregularLabel': 'توجه بالینی:',
  'medicalReport.alert.irregularText': 'طول سیکل‌ها نوسان زیادی داشته و در چند سیکل، تخمک‌گذاری با تأخیر زیاد همراه بوده یا جهش حرارتی ثبت نشده است. این الگو با معیارهای بالینی الیگو/آن‌اوولاسیون (Oligo/Anovulation) هم‌خوانی دارد؛ ارزیابی هورمونی تکمیلی پیشنهاد می‌شود.',
  'medicalReport.alert.irregularTextNoBbt': 'طول سیکل‌ها نوسان زیادی داشته است. دمای پایهٔ بدن به اندازهٔ کافی ثبت نشده، بنابراین وضعیت تخمک‌گذاری از این داده‌ها قابل ارزیابی نیست.',
  'medicalReport.alert.perimenopauseEarlyText': 'اختلاف ۷ روز یا بیشتر بین طول سیکل‌های پی‌درپی، به‌طور مکرر، همراه با گرگرفتگی غیرچرخه‌ای ثبت شده است؛ این الگو با مرحلهٔ گذار اولیهٔ یائسگی (STRAW+10، مرحلهٔ ‎-2) هم‌خوانی دارد. دلایل دیگر، از جمله بارداری و اختلال تیروئید، کنار گذاشته نشده‌اند.',
  'medicalReport.alert.perimenopauseLateText': 'دو بازهٔ پی‌درپی بدون خونریزی، هرکدام ۶۰ روز یا بیشتر، ثبت شده است؛ این الگو با مرحلهٔ گذار دیررس یائسگی (STRAW+10، مرحلهٔ ‎-1) هم‌خوانی دارد. دلایل دیگر، از جمله بارداری و اختلال تیروئید، کنار گذاشته نشده‌اند.',
  'medicalReport.chart.heading': 'نمودار دمای پایهٔ بدن (BBT): آخرین سیکل دارای داده',
  'medicalReport.history.heading': 'تاریخچهٔ سیکل‌ها (حداکثر ۶ سیکل اخیر)',
  'medicalReport.history.startDate': 'تاریخ شروع سیکل',
  'medicalReport.history.cycleLength': 'طول سیکل (روز)',
  'medicalReport.history.periodLength': 'مدت خونریزی (روز)',
  'medicalReport.history.inProgress': 'در جریان',
  'medicalReport.history.postpartumBleed': 'خونریزی پس از زایمان',
  'feed.alert.pregnancyDanger.text': 'چیزی که این روزها ثبت کردی، توی بارداری یعنی نباید منتظر بمونی و باید همین حالا به اورژانس بری یا با پزشک یا ماما تماس بگیری: خونریزی همراه با درد، خونریزی زیاد، درد شدید یا یک‌طرفهٔ شکم، یا سرگیجه همراه با خونریزی یا درد.',
  'feed.alert.injectableLate.title': 'وقت آمپولت گذشته',
  'feed.alert.injectableLate.text': 'بیشتر از ۱۵ هفته از آخرین آمپولت گذشته، پس دیگه نمی‌شه برای پیشگیری از بارداری روش حساب کرد. تا آمپول بعدی از کاندوم استفاده کن. اگه رابطهٔ بدون محافظت داشتی، دربارهٔ قرص اورژانسی و تست بارداری با پزشک یا داروساز صحبت کن، و برای آمپول بعدی به مرکز درمانی برو.',
  'feed.alert.frequentCycles.title': 'پریودهای نزدیک به هم',
  'feed.alert.frequentCycles.text': 'پریودهات معمولاً با فاصلهٔ کمتر از ۲۴ روز شروع می‌شن. اگه همین‌طور ادامه پیدا کرد، بهتره با پزشک مشورت کنی.',
  'doctorQuestions.frequentCycles.question': 'پریودهایم معمولاً با فاصلهٔ کمتر از ۲۴ روز شروع می‌شوند؛ آیا نیاز به بررسی دارد؟',
  'medicalReport.alert.frequentText': 'فاصلهٔ شروع پریودها به‌طور پیوسته کوتاه‌تر از ۲۴ روز (حد پایین محدودهٔ طبیعی FIGO) بوده است.',
  'medicalReport.stat.frequent': 'پرتکرار (Frequent)',
  'feed.alert.infrequentCycles.title': 'فاصلهٔ زیاد بین پریودها',
  'feed.alert.infrequentCycles.text': 'بین شروع پریودهات معمولاً بیشتر از ۳۸ روز فاصله‌ست. اگه همین‌طور ادامه پیدا کرد، بهتره با پزشک مشورت کنی.',
  'doctorQuestions.infrequentCycles.question': 'بین شروع پریودهایم معمولاً بیشتر از ۳۸ روز فاصله است؛ آیا نیاز به بررسی دارد؟',
  'medicalReport.alert.infrequentText': 'فاصلهٔ شروع پریودها بیشتر از ۳۸ روز (حد بالای محدودهٔ طبیعی FIGO) بوده است.',
  'medicalReport.stat.infrequent': 'با فاصلهٔ زیاد (Infrequent)',
  'medicalReport.history.pregnancyEndBleed': 'خونریزی پایان بارداری',
  'medicalReport.history.pregnancy': 'بارداری',
  'medicalReport.dailyLog.heading': 'ثبت روزانه (دما، ترشحات و علائم)',
  'medicalReport.dailyLog.date': 'تاریخ',
  'medicalReport.dailyLog.cycleDay': 'روز سیکل',
  'medicalReport.dailyLog.bleedStatus': 'وضعیت خونریزی',
  'medicalReport.dailyLog.bbt': 'دمای پایه (BBT)',
  'medicalReport.dailyLog.lh': 'کیت تخمک‌گذاری (LH)',
  'medicalReport.dailyLog.symptoms': 'علائم جسمی و خلقی ثبت‌شده',
  'medicalReport.dailyLog.sexActivity': 'فعالیت جنسی',
  'medicalReport.lhLabel.peak': 'اوج (Peak)',
  'medicalReport.sex.logged': 'ثبت‌شده',
  'medicalReport.sex.protected': ' (با محافظت)',
  'medicalReport.sex.unprotected': ' (بدون محافظت)',
  'medicalReport.pain.heading': 'ثبت درد لگن و شکم',
  'medicalReport.pain.location': 'محل درد',
  'medicalReport.pain.severity': 'شدت درد',
  'medicalReport.pain.duration': 'مدت درد',
  'medicalReport.pain.relief': 'اثر مسکن',
  'medicalReport.pain.impact': 'اثر بر کارهای روزمره',
  'medicalReport.pain.note': 'یادداشت کاربر',
  'medicalReport.painLocation.lowerBack': 'کمر',
  'medicalReport.alert.noPeriodText': 'از آخرین پریود ثبت‌شده {days} روز گذشته و در این مدت ثبت روزانه ادامه داشته است، پس نبود پریود در داده‌ها ناشی از ثبت‌نکردن نیست. این با تعریف قطع قاعدگی ثانویه (۳ ماه یا بیشتر، یا ۶ ماه اگر پیش‌تر نامنظم بوده) هم‌خوانی دارد. بارداری، اختلال تیروئید و افزایش پرولاکتین از این داده‌ها کنار گذاشته نشده‌اند.',
  'medicalReport.pbac.heading': 'امتیاز چک‌لیست شدت خونریزی (PBAC) در پریودهای اخیر',
  'medicalReport.pbac.periodStart': 'تاریخ شروع پریود',
  'medicalReport.pbac.score': 'امتیاز PBAC',
  'medicalReport.pbac.reached': 'به ۱۰۰ رسیده؟',
  'medicalReport.pbac.yes': 'بله',
  'medicalReport.pbac.no': 'خیر',
  'medicalReport.pbac.note': 'امتیازها از شمارش روزانهٔ پد/تامپون، لخته و سیلانی است که خود بیمار ثبت کرده (وزن‌های Higham ۱۹۹۰؛ آستانهٔ خونریزی سنگین قاعدگی: ۱۰۰). تصاویر مرجع چک‌لیست اصلی در اپ نیست و نوع و جذب محصول در نظر گرفته نشده؛ این عدد یک تخمین ساختاریافته است، نه اندازه‌گیری حجم خون.',
  'medicalReport.mrs.date': 'تاریخ ارزیابی',
  'medicalReport.mrs.somatic': 'جسمانی (از ۱۶)',
  'medicalReport.mrs.psychological': 'روانی (از ۱۶)',
  'medicalReport.mrs.urogenital': 'ادراری‌تناسلی (از ۱۲)',
  'medicalReport.mrs.total': 'نمرهٔ کل (از ۴۴)',
  'medicalReport.drspSummary.heading': 'خلاصهٔ DRSP بر پایهٔ معیارهای C-PASS',
  'medicalReport.drspSummary.result': 'نتیجه در سیکل‌های بررسی‌شده',
  'medicalReport.drspSummary.pattern': 'هر چهار معیار C-PASS در {passed} سیکل از {evaluated} سیکل',
  'medicalReport.drspSummary.persistent': 'شدید، ولی پس از پریود فروکش نکرده: {persistent} سیکل از {evaluated} سیکل',
  'medicalReport.drspSummary.noPattern': 'الگوی پیش از قاعدگی دیده نشد ({evaluated} سیکل)',
  'medicalReport.drspSummary.insufficient': 'دادهٔ کافی نیست',
  'medicalReport.drspSummary.note': 'هر ردیف یک آیتم DRSP است و نتیجه با همان محاسبهٔ C-PASS خود اپ به دست آمده (بازهٔ پیش از قاعدگی: ۷ روز آخر سیکل؛ پس از قاعدگی: روز ۴ تا ۱۰). جدول روزانهٔ کامل فقط وقتی چاپ می‌شود که بیمار آن را انتخاب کند.',
  'medicalReport.dailyLog.bbtOnlyNote': 'روزهایی که فقط دمای پایه در آن‌ها ثبت شده در این جدول نیامده‌اند؛ دمای آخرین سیکل دارای داده در نمودار بالا هست.',
  'medicalReport.dailyLog.windowNote': 'این جدول فقط دو سیکل اخیر را نشان می‌دهد.',
  'medicalReport.pain.windowNote': 'این جدول فقط ثبت‌های درد سه سیکل اخیر را نشان می‌دهد.',

  // --- buildDoctorQuestions (components.jsx) ---------------------------------------------
  // Eighth pass over components.jsx, 2026-08-23.
  // CLINICAL — priority-numbered doctor questions, most already flagged unreviewed on AGENTS.md's
  // clinical-copy list. Moved verbatim, no rewording, extra care taken with multi-clause `ev`
  // strings that were built with string concatenation rather than one template: each conditional
  // clause is its own key (never glued mid-word), matching the "never build a sentence from two
  // keys" rule while preserving the exact original concatenation logic and the leading RLM mark
  // (U+200F, '‏') several `ev` strings start with, which controls how the number that follows
  // is bidi-rendered and must not be dropped.
  // `doctorQuestions.drspPattern.*`/`doctorQuestions.drspPersistent.*` are the REVIEWED AND ADOPTED
  // 2026-08-02 DRSP copy (native-speaker + clinician pass, three rounds) — moved byte-identical;
  // per AGENTS.md, any future edit re-opens review. Everything else in this file is
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, unchanged by the move.
  // `doctorQuestions.painLocation.lowerBack` ('کمر') is a THIRD distinct rendering of the same
  // concept alongside `pain.location.lower_back` ('فیله / کمر') and
  // `medicalReport.painLocation.lowerBack` ('کمر/فیله') — the pre-migration source already had
  // three different strings for this location across three call sites; verbatim-moves-as-is means
  // keeping all three distinct, not quietly unifying them in a migration pass.
  // test/doctor-questions-imb.test.js and test/drsp-insights.test.js both assert substrings of
  // these questions verbatim (e.g. 'لکه‌بینی خارج از زمان پریود', 'روزهای قبل از پریودم',
  // 'محدود به روزهای پیش از پریود (خونریزی) نباشن') — every assertion still passes because each
  // question stays ONE key, never split around the asserted substring.
  'doctorQuestions.painLocation.lowerBack': 'کمر',
  'doctorQuestions.severePain.question': 'چند روز درد شدید شکم یا لگن ثبت کرده‌ام؛ آیا لازم است علتش بررسی شود؟',
  'doctorQuestions.severePain.evBase': '‏{days} روز درد شدید',
  'doctorQuestions.severePain.evLocation': '، بیشتر در {location}',
  'doctorQuestions.severePain.evOverlap': '، {days} روز هم‌زمان با خونریزی',
  'doctorQuestions.prolongedBleeding.question': 'در بعضی سیکل‌ها خونریزی‌ام ۸ روز یا بیشتر طول کشیده؛ آیا نیاز به بررسی دارد؟',
  'doctorQuestions.prolongedBleeding.ev': '‏{count} سیکل با خونریزی ≥۸ روز (مرجع: ACOG خونریزی بیش از ۷ روز را نیازمند بررسی می‌داند؛ حد بالای طبیعی در FIGO ۸ روز است)',
  'insights.heavyFlow.title': 'چند پریود سنگین پشت سر هم',
  'insights.heavyFlow.body': 'توی {periods} پریود از {evaluated} پریود آخرت، دست‌کم ۳ روز خونریزی «زیاد» ثبت کردی. پریود سنگینی که زندگی روزمره‌ت رو مختل می‌کنه چیزی نیست که مجبور باشی تحملش کنی و درمان داره. ارزش داره به پزشک بگی، مخصوصاً اگه خستگی، سرگیجه یا تنگی نفس هم داری، چون خونریزی زیاد می‌تونه ذخیرهٔ آهن بدن رو کم کنه. اگه خواستی، «شمارش پد و لخته (PBAC)» توی ثبت روزانه تصویر دقیق‌تری به پزشک می‌ده.',
  'doctorQuestions.heavyFlow.question': 'در چند پریود اخیر، چند روز خونریزی زیاد داشته‌ام؛ آیا بررسی علت آن و آزمایش خون برای کم‌خونی و ذخیرهٔ آهن (فریتین) لازم است؟',
  'doctorQuestions.heavyFlow.ev': '‏{periods} پریود از {evaluated} پریود اخیر با دست‌کم ۳ روز خونریزی «زیاد»، بر اساس شدتی که خود کاربر ثبت کرده، نه اندازه‌گیری حجم خون',
  'doctorQuestions.offPeriodPain.ev': '‏درد لگن خارج از روزهای پریود در {months} ماه از شش ماه گذشته',
  'doctorQuestions.offPeriodPain.evAll': '‏درد لگن خارج از روزهای پریود در هر شش ماه گذشته',
  'doctorQuestions.offPeriodPain.question': 'در ماه‌های اخیر، روزهایی که پریود نیستم هم درد لگن دارم. آیا نیاز به بررسی دارد؟',
  'doctorQuestions.postcoital.ev': '‏{count} بار خونریزی غیر از پریود در روز رابطه یا روز بعد از آن ثبت شده',
  'doctorQuestions.postcoital.question': 'بعد از رابطهٔ جنسی چند بار خونریزی یا لکه‌بینی داشته‌ام. آیا معاینه یا آزمایش لازم است؟',
  'doctorQuestions.noPeriod.ev': '‏{days} روز از آخرین پریود ثبت‌شده، با ثبت منظم در این مدت',
  'doctorQuestions.noPeriod.question': 'مدت زیادی است که پریود نشده‌ام. چه آزمایش‌هایی لازم است؛ مثلاً تست بارداری، تیروئید، پرولاکتین و هورمون‌های دیگر؟',
  'doctorQuestions.pbacMenorrhagia.question': 'طبق چک‌لیست PBAC که پر کرده‌ام، امتیاز یک یا چند پریودم به آستانه‌ای رسیده که معمولاً با خونریزی سنگین قاعدگی (HMB) مرتبط دانسته می‌شود؛ آیا نیاز به بررسی دارد؟ برای بررسی کمبود آهن، علاوه بر شمارش کامل خون (CBC)، فریتین هم باید اندازه‌گیری شود؟',
  'doctorQuestions.pbacMenorrhagia.evBase': 'بالاترین امتیاز ثبت‌شده: {score} (آستانهٔ مرجع چک‌لیست Higham/PBAC برای خونریزی سنگین قاعدگی: ≥۱۰۰، که با از دست رفتن بیش از حدود ۸۰ میلی‌لیتر خون مرتبط دانسته شده)',
  'doctorQuestions.pbacMenorrhagia.evCount': '؛ در {count} پریود امتیاز به این آستانه رسیده',
  // evNoChart (added 2026-09-07, decision D2) — the doctor-facing honesty clause. Naming
  // Higham/PBAC implies the PICTORIAL chart was used; it was not, so this says so. Semantic
  // constraint: it must state the LIMITATION (no reference images, product absorbency unmodelled)
  // without inviting the clinician to discard the number — the score is still her own prospective
  // record across cycles, which is the part a clinician cannot reconstruct in an appointment.
  'doctorQuestions.pbacMenorrhagia.evNoChart': '. توجه: این امتیاز بدون تصاویر مرجع چک‌لیست اصلی و بدون در نظر گرفتن نوع و جذب محصول بهداشتی ثبت شده است؛ بهتر است تخمینی ساختاریافته و روندی در طول چند سیکل در نظر گرفته شود، نه اندازه‌گیری دقیق حجم',
  'doctorQuestions.pbacMenorrhagiaNearMenarche.question': 'پریودهایم از همان اولین بار سنگین بوده‌اند؛ آیا لازم است برای احتمال یک اختلال انعقادی زمینه‌ای آزمایش خون بدهم؟',
  'doctorQuestions.pbacMenorrhagiaNearMenarche.evSuffix': '. خونریزی سنگینی که از همان اولین پریودها شروع شده، در نوجوانان با احتمال بیشتری با یک اختلال انعقادی زمینه‌ای مرتبط است؛ با وجود توصیهٔ بالینی دیرینه به غربالگری این موارد، این آزمایش معمولاً کمتر از حد لازم انجام می‌شود',
  'doctorQuestions.highIrregularity.question': 'طول سیکل‌هایم نوسان زیادی دارد؛ آیا بررسی هورمونی (مثلاً تیروئید، پرولاکتین، FSH/LH) لازم است؟',
  'doctorQuestions.highIrregularity.ev': 'طول سیکل بین {min} تا {max} روز در {count} سیکل (محدودهٔ مرجع FIGO: ۲۴ تا ۳۸ روز)',
  'doctorQuestions.anovulatory.question': 'با اینکه دمای بدنم را منظم ثبت کرده‌ام، در چند سیکل اخیر جهش حرارتی دیده نشده؛ آیا نیاز به پیگیری دارد؟',
  'doctorQuestions.anovulatory.ev': 'در چند سیکل اخیر با پوشش خوب دمای پایه، الگوی دوفازی ثبت نشده است. دمای پایه نشانهٔ غیرمستقیمی است؛ یک آزمایش خون پروژسترون در اواسط فاز لوتئال می‌تواند تخمک‌گذاری را قطعی‌تر بررسی کند',
  'doctorQuestions.shortLuteal.question': 'در چند سیکل اخیر، فاصلهٔ تخمک‌گذاری تا شروع پریودم (فاز لوتئال) کوتاه بوده؛ آیا نیاز به بررسی دارد؟',
  'doctorQuestions.shortLuteal.ev': 'میانگین محاسبه‌شدهٔ فاز لوتئال: {avgLuteal} روز، بر پایهٔ چند سیکل با جهش حرارتی تأییدشده. این عدد از اولین روز دمای بالا تا پریود بعدی شمرده شده و معمولاً حدود ۲ روز کوتاه‌تر از شمارش از روز جهش LH است؛ آستانهٔ رایج برای «فاز لوتئال کوتاه» (ASRM)، با شمارش از جهش LH، ۱۰ روز یا کمتر است. این تخمین از روی دمای پایه است؛ آزمایش پروژسترون در اواسط فاز لوتئال می‌تواند تخمک‌گذاری را تأیید کند، ولی هیچ آزمایش واحدی فاز لوتئال کوتاه را به‌طور قطعی تشخیص نمی‌دهد',
  'doctorQuestions.veryShortHighPhase.question': 'در چند سیکل اخیر جهش حرارتی تأیید شده، ولی دوره‌ای که دما بالا می‌ماند خیلی کوتاه بوده؛ آیا نیاز به بررسی دارد؟',
  'doctorQuestions.veryShortHighPhase.ev': 'در ۳ سیکل یا بیشتر از ۴ سیکل اخیر با پوشش خوب دمای پایه، فاصلهٔ جهش حرارتی تا پریود کمتر از ۷ روز بوده است؛ این می‌تواند خطای اندازه‌گیری دما باشد و نه لزوماً فاز لوتئال واقعاً کوتاه. یک آزمایش خون پروژسترون در اواسط فاز لوتئال می‌تواند آن را قطعی‌تر بررسی کند',
  'doctorQuestions.unexplainedSpotting.question': 'چند بار خارج از زمان پریود لکه‌بینی داشته‌ام که با تخمک‌گذاری هم‌زمان نبوده؛ آیا نیاز به بررسی دارد؟',
  'doctorQuestions.unexplainedSpotting.ev': '‏{count} نوبت لکه‌بینی که با الگوی سیکل توضیح داده نمی‌شود',
  'doctorQuestions.hotFlashes.question': 'خارج از روزهای پریود هم گرگرفتگی دارم؛ آیا لازم است علتش بررسی شود؟',
  'doctorQuestions.hotFlashes.ev': 'گرگرفتگی در روزهای خارج از خونریزی ثبت شده است',
  'doctorQuestions.premenstrualSpotting.question': 'در چند سیکل اخیر، چند روز قبل از شروع پریودم لکه‌بینی داشته‌ام؛ آیا این الگو نیاز به بررسی دارد؟',
  'doctorQuestions.premenstrualSpotting.ev': 'لکه‌بینی پیش از پریود (۲ روز یا بیشتر) در چند سیکل اخیر تکرار شده است. در یک مطالعه روی زنانی که برای ناباروری بررسی می‌شدند (Heitmann و همکاران، ۲۰۱۴)، این الگو با اندومتریوز مرتبط بوده؛ این یافته در زنان به‌طور کلی تأیید نشده است',
  'doctorQuestions.vaginal.postMenstrual.question': 'سوزش، خارش یا خشکی واژن را بیشتر در روزهای بعد از پریودم ثبت کرده‌ام؛ آیا این زمان‌بندی به پیدا کردن علت کمک می‌کند؟',
  'doctorQuestions.vaginal.postMenstrual.ev': 'در {n} سیکل اخیر، این علامت بیشتر در بازهٔ بعد از پایان خونریزی تا حدود روز ۱۳ سیکل ثبت شده تا سایر روزها',
  'doctorQuestions.vaginal.premenstrual.question': 'سوزش، خارش یا خشکی واژن را بیشتر در روزهای پیش از پریودم ثبت کرده‌ام؛ آیا این زمان‌بندی به پیدا کردن علت کمک می‌کند؟',
  'doctorQuestions.vaginal.premenstrual.ev': 'در {n} سیکل اخیر، این علامت بیشتر در بازهٔ پیش از شروع خونریزی ثبت شده تا سایر روزهای سیکل',
  'doctorQuestions.vaginal.persistent.question': 'سوزش، خارش یا خشکی واژن دارم که به بازهٔ خاصی از سیکلم محدود نیست؛ بررسی را از کجا باید شروع کنیم؟',
  'doctorQuestions.vaginal.persistent.ev': 'در {n} سیکل اخیر، این علامت در هر سه بازهٔ پس از قاعدگی، میان‌سیکل و پیش از قاعدگی ثبت شده است؛ یعنی الگوی وابسته به فاز سیکل ندارد',
  'doctorQuestions.vaginal.noCycleAnchor.question': 'سوزش، خارش یا خشکی واژن دارم که تکرار می‌شود؛ با توجه به وضعیت فعلی‌ام از کجا شروع کنیم؟',
  'doctorQuestions.vaginal.noCycleAnchor.ev': 'در {n} ماه اخیر ثبت شده. در این دوره پیش‌بینی سیکل متوقف است، بنابراین زمان‌بندی نسبت به فاز سیکل قابل ارزیابی نیست و فقط تکرار گزارش می‌شود',
  'doctorQuestions.drspPattern.question': '{domain} در روزهای قبل از پریودم شدید است و در سیکل‌های مختلف تکرار شده؛ برای مدیریت آن چه درمان یا روش‌هایی پیشنهاد می‌کنید؟',
  'doctorQuestions.drspPattern.ev': '‏در {passed} از {evaluated} سیکل اخیر، بر پایهٔ ثبت روزانهٔ پرسش‌نامهٔ استاندارد DRSP',
  'doctorQuestions.drspPersistent.question': '{domain} در من فقط مربوط به قبل از پریود نیست، در بیشتر روزهای سیکل هم هست و بعد از پایان خونریزی هم کامل از بین نمی‌رود؛ چه گزینه‌های درمانی، به‌خصوص روش‌هایی که به روزهای پیش از پریود محدود نباشند، پیشنهاد می‌کنید؟',
  'doctorQuestions.drspPersistent.ev': '‏در {persistent} از {evaluated} سیکل اخیر، بر پایهٔ ثبت روزانهٔ پرسش‌نامهٔ استاندارد DRSP',
  // painPatternNote questions (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // The `cyclic` question is phrased as a management question, not a "what's wrong with me"
  // question, on purpose: period pain is near-universal, and a question that implies pathology
  // would be wrong for most of the users it fires for. Neither string may name a condition.
  'doctorQuestions.painCyclic.question': 'درد پریودم چند سیکل پشت سر هم تکرار شده؛ برای بررسی علت و کنترل بهتر آن چه کاری می‌توانیم انجام دهیم؟',
  'doctorQuestions.painCyclic.ev': 'درد با شدت متوسط یا بیشتر، ثبت‌شده عمدتاً در روزهای قاعدگی، در {cycles} سیکل اخیر',
  'doctorQuestions.painCyclic.evLowIntensity': 'درد ثبت‌شده همیشه با شدت «متوسط» یا بیشتر نبوده، اما در {cycles} سیکل اخیر عمدتاً در روزهای قاعدگی تکرار شده',
  'doctorQuestions.painNonCyclic.question': 'دردی که ثبت کرده‌ام به روزهای پریودم محدود نیست و در بقیهٔ روزهای سیکل هم تکرار می‌شود؛ برای پیدا کردن علتش از کجا باید شروع کنیم؟',
  'doctorQuestions.painNonCyclic.ev': 'درد با شدت متوسط یا بیشتر، ثبت‌شده عمدتاً خارج از روزهای قاعدگی، در {cycles} سیکل اخیر',
  'doctorQuestions.painNonCyclic.evLowIntensity': 'درد ثبت‌شده همیشه با شدت «متوسط» یا بیشتر نبوده، اما در {cycles} سیکل اخیر عمدتاً خارج از روزهای قاعدگی تکرار شده',
  'doctorQuestions.painPattern.worseningSuffix': '؛ این درد در سیکل‌های اخیر نسبت به قبل شدیدتر هم شده',
  'doctorQuestions.painPattern.lingeringSuffix': '؛ گاهی چند روز بعد از تمام‌شدن پریود هم ادامه پیدا کرده',
  'doctorQuestions.painPattern.reliefFailedSuffix': '؛ در چند سیکل، مسکن معمولی اثر نکرده',
  'doctorQuestions.painPattern.dailyLifeImpactSuffix': '؛ در چند سیکل، مانع کارهای روزمره شده',
  'doctorQuestions.perimenopauseEarly.question': 'در چند سیکل اخیر، هم طول سیکل‌هایم نوسان محسوسی داشته و هم گرگرفتگی‌ای داشته‌ام که به فاز خاصی از سیکل محدود نیست؛ آیا این می‌تواند به پیرایائسگی (گذار به یائسگی) مربوط باشد؟',
  'doctorQuestions.perimenopauseEarly.ev': 'اختلاف مکرر و پایدار (۷ روز یا بیشتر) بین طول سیکل‌های پی‌درپی، همراه با گرگرفتگی غیرچرخه‌ای ثبت‌شده در چند سیکل اخیر',
  'doctorQuestions.perimenopauseLate.question': 'دو بار پشت سر هم، بیش از ۶۰ روز پریود نشده‌ام؛ آیا نیاز به بررسی دارد؟',
  'doctorQuestions.perimenopauseLate.ev': 'دو بازهٔ متوالی بدون خونریزی، هرکدام ۶۰ روز یا بیشتر',
  'doctorQuestions.fallback.question': 'با توجه به این سابقه، آیا آزمایش یا معاینهٔ دوره‌ای خاصی را پیشنهاد می‌کنید؟',

  // --- PrivacyPolicy (components.jsx) -----------------------------------------------------
  // Ninth and FINAL pass over components.jsx's original 8-row table, 2026-08-23.
  // Done LAST on purpose,
  // and per components.jsx's own top-of-file comment: this text is load-bearing for the app's
  // privacy CLAIMS, not merely their accuracy — it is the one place a user learns the opt-in
  // push-relay feature talks to a server at all. Moved verbatim, no rewording — a claim about
  // what the app does or doesn't do must stay exactly true, not just get re-approved. PRIVACY.md
  // (root) already matches this content and needed no edit, since nothing here changed except
  // where the string lives.
  // Six list items each pair a bold lead-in with the rest of the sentence — split into
  // `.label`/`.text` per item, rendered as `<b>{t(label)}</b> — {t(text)}` (the " — " separator
  // stays literal JSX chrome, the same treatment prior passes gave arrows/× symbols, not
  // translatable content).
  'privacyPolicy.dialog.title': 'حریم خصوصی',
  'privacyPolicy.dialog.intro': 'دشتان هیچ دادهٔ سیکل یا سلامتی‌ای از تو جمع‌آوری، ذخیره یا ارسال نمی‌کنه؛ حتی وقتی «اعلان پس‌زمینه از طریق سرور» روشنه.',
  // Android's privacy page: the intro above without its clause about a push relay the app does not have
  // (2026-11-05; a verbatim prefix of the reviewed sentence).
  'privacyPolicy.dialog.introNative': 'دشتان هیچ دادهٔ سیکل یا سلامتی‌ای از تو جمع‌آوری، ذخیره یا ارسال نمی‌کنه.',
  'privacyPolicy.item.noAccount.label': 'بدون حساب کاربری',
  'privacyPolicy.item.noAccount.text': 'نه ثبت‌نام لازمه، نه هیچ شناسه‌ای.',
  'privacyPolicy.item.offline.label': 'بدون نیاز به اینترنت برای کار اصلی برنامه',
  'privacyPolicy.item.offline.text': 'دشتان آفلاین کار می‌کنه و هیچ درخواست شبکه‌ای برای داده‌های سیکل یا سلامتیت نمی‌فرسته.',
  'privacyPolicy.item.deviceOnly.label': 'همه‌چیز فقط روی همین گوشی',
  'privacyPolicy.item.deviceOnly.text': 'تاریخ‌ها، علائم، یادداشت‌ها و هر دادهٔ دیگه‌ای فقط توی حافظهٔ همین دستگاه می‌مونه.',
  'privacyPolicy.item.noTracking.label': 'بدون ردیابی یا تحلیل رفتار',
  'privacyPolicy.item.noTracking.text': 'توی دشتان هیچ ابزار آمارگیری یا تبلیغاتی نیست.',
  'privacyPolicy.item.localErrors.label': 'گزارش خطا فقط روی خود دستگاه',
  'privacyPolicy.item.localErrors.text': 'پیام خطاها هیچ‌جا فرستاده نمی‌شن.',
  'privacyPolicy.item.lockScreenHiding.label': 'پنهان بودن متن اعلان‌ها روی صفحهٔ قفل',
  'privacyPolicy.item.lockScreenHiding.text': 'به‌طور پیش‌فرض روشنه؛ از تنظیمات ← «تنظیم اعلان‌ها» می‌تونی ببینی یا عوضش کنی.',
  'privacyPolicy.dialog.backupParagraph': 'داده‌های سیکل و سلامتیت فقط وقتی از این دستگاه بیرون می‌رن که خودت دستی پشتیبان بگیری. می‌تونی فایل رو با رمزی که خودت انتخاب می‌کنی رمزنگاری کنی. این فایل فقط با کار خودت ساخته می‌شه و فقط خودت می‌تونی به کسی بدیش.',
  'privacyPolicy.dialog.pinParagraph': 'رمز قفل برنامه فقط روی همین دستگاه می‌مونه و قابل بازیابی نیست. «حالت فریب» برای شرایط پرخطر ساخته شده، ولی تضمین امنیتی مطلق نیست.',
  // 2026-12-16: the one thing the Screening tab can store, and only on her tap. Review outstanding.
  'privacyPolicy.dialog.screeningParagraph': 'پاسخ‌هات به پرسش‌نامه‌ها هیچ‌وقت ذخیره نمی‌شن. نتیجه (فقط تاریخ، نمره و سطحش) فقط وقتی خودت «ذخیره» رو بزنی روی همین دستگاه می‌مونه؛ توی فایل پشتیبان هم میاد و با «حذف همهٔ داده‌هام» پاک می‌شه.',
  // CORRECTED 2026-09-06 (D1). Said «اختیاری، خاموش‌به‌طور‌پیش‌فرض» while the code shipped
  // pushRelay:true — the in-app policy is where a user actually reads this, so it mattered more
  // than PRIVACY.md. The body below must keep saying the server never sees cycle data (true) AND
  // that the switch is already on (now also true); do not restore «اگر روشنش کنید».
  'privacyPolicy.pushRelay.title': 'اعلان پس‌زمینه از طریق سرور (روشن به‌طور پیش‌فرض)',
  'privacyPolicy.pushRelay.body': 'تنها قابلیت دشتان که با یک سرور حرف می‌زنه همینه، و همون هم دادهٔ سیکل یا سلامتیت رو نمی‌بینه. این کلید به‌طور پیش‌فرض روشنه و از «تنظیمات ← تنظیم اعلان‌ها» می‌تونی خاموشش کنی. تا وقتی روشنه، گوشیت یه توکن ناشناس (که خود مرورگرت می‌سازه) روی یه سرور رلهٔ کوچیک (Cloudflare) ثبت می‌کنه تا یادآوری‌ها حتی وقتی برنامه کاملاً بسته‌ست هم برسن. این سرور فقط یه پیام خالی و یکسان «بیدار شو» می‌فرسته؛ خود گوشیت از روی داده‌های همین دستگاه تصمیم می‌گیره چه اعلانی نشون بده و سرور این تصمیم رو نمی‌بینه. اگه این کلید رو خاموش کنی یا «حذف همهٔ داده‌هام» رو بزنی، توکن دستگاهت هم از مرورگر و هم از سرور پاک می‌شه.',
  'privacyPolicy.pushRelay.diagnostic': 'یه مسیر عیب‌یابی هم هست که فقط با کلید مدیریتی سرور رله کار می‌کنه؛ نه پیام‌های روزانه می‌تونن فعالش کنن، نه کاربرهای دیگه. باهاش می‌شه یه اعلان آزمایشی فرستاد تا معلوم بشه اعلان‌ها به گوشی می‌رسن یا نه. متن این اعلان آزمایشی از سمت سرور میاد و برخلاف همهٔ اعلان‌های دیگهٔ برنامه، از تنظیم «پنهان کردن متن اعلان‌ها روی صفحهٔ قفل» رد می‌شه. توی این مسیر هم هیچ دادهٔ سیکل یا سلامتی رد و بدل نمی‌شه.',
  'privacyPolicy.dialog.footer': 'نسخهٔ کامل‌تر این متن (با خلاصهٔ انگلیسی برای بازبینی فروشگاه‌های برنامه) توی فایل PRIVACY.md کنار کدهای برنامه هست.',
  'privacyPolicy.dialog.closeButton': 'بستن',

  // --- ShareMessage (components.jsx) ------------------------------------------------------
  // First pass of the components.jsx §4A REMAINDER (the ~95 lines left in ~20 smaller
  // components after the original 8-row table closed — see the i18n migration plan). This component's own
  // share-sheet chrome only — the actual per-phase message text it shows (SHARE_MESSAGES) was
  // already migrated to keyed `partnerKey`/`friendKey` lookups in an earlier pass. Moved
  // verbatim, no rewording. NOT-YET-NATIVE-SPEAKER-REVIEWED — non-clinical UI chrome, but still
  // unreviewed the way everything else on AGENTS.md's list is until checked.
  'shareMessage.card.lead': 'وقتی اطرافیانت بدونن حالت چطوره، بهتر درکت می‌کنن. اگه حوصلهٔ توضیح دادن نداری، پیام آمادهٔ امروز رو براشون بفرست.',
  'shareMessage.card.title': 'به بقیه بگو',
  'shareMessage.toggle.ariaLabel': 'گیرندهٔ پیام',
  'shareMessage.audience.partner': 'پارتنرم',
  'shareMessage.audience.friend': 'دوستام',
  'shareMessage.preview.label': 'پیش‌نمایش پیام',
  'shareMessage.actions.send': 'ارسال',
  'shareMessage.actions.copy': 'کپی متن',

  // --- InstallBanner (components.jsx) -----------------------------------------------------
  // Second pass of the components.jsx §4A REMAINDER. The PWA install prompt. Non-clinical. Moved
  // verbatim, no rewording. The ios/iosSafari strings embed <b> elements mid-sentence, so their
  // call sites use <T> with named values rather than t() — same pattern as insights.trend.*.
  'installBanner.region.ariaLabel': 'نصب برنامه',
  'installBanner.android.text': 'دشتان رو روی گوشیت نصب کن تا سریع‌تر باز بشه و کامل آفلاین کار کنه.',
  'installBanner.android.installButton': 'نصب',
  'installBanner.ios.intro': 'نصب روی صفحهٔ اصلی:',
  'installBanner.ios.step1': '۱. دکمهٔ {icon} (اشتراک‌گذاری) رو از نوار پایین سافاری بزن',
  'installBanner.ios.step2': '۲. گزینهٔ {addHome} رو انتخاب کن',
  'installBanner.iosSafari.text': 'برای نصب، این صفحه رو توی مرورگر {safari} باز کن، بعد دکمهٔ {icon} (اشتراک‌گذاری) و بعد {addHome} رو بزن. روی آیفون فقط با سافاری می‌شه نصبش کرد.',
  'installBanner.close.ariaLabel': 'بستن',

  // --- GranularSymptomGrid (components.jsx) -----------------------------------------------
  // Third pass of the components.jsx §4A REMAINDER. Pass 1
  // of the original table migrated this component's `levelLabels` catalog only; this pass covers
  // the prose left behind — the «بیشتر»/«کمتر» expander, and the severity-editing bottom sheet
  // (title, subtitle, the three mild/moderate/severe options, delete/close). Moved verbatim, no
  // rewording. `granularSymptomGrid.expand.more` takes a raw `{count}` number rather than a
  // pre-localized string, per the numbers-passed-as-numbers rule.
  'granularSymptomGrid.expand.less': 'کمتر',
  'granularSymptomGrid.expand.more': 'بیشتر ({count})',
  'granularSymptomGrid.drawer.title': 'شدت {name}',
  'granularSymptomGrid.drawer.subtitle': 'بگو چقدر شدیده، یا حذفش کن.',
  'granularSymptomGrid.level.mild': 'خفیف',
  'granularSymptomGrid.level.moderate': 'متوسط',
  'granularSymptomGrid.level.severe': 'شدید',
  'granularSymptomGrid.drawer.deleteButton': 'حذف این علامت',
  'granularSymptomGrid.drawer.closeButton': 'بستن',
  'granularSymptomGrid.chip.drspAria': '{name} (از ثبت روزانهٔ حال‌وهوا)',
  'granularSymptomGrid.drawer.drspTitle': '{name}: از ثبت حال‌وهوا',
  'granularSymptomGrid.drawer.drspBody': 'توی «ثبت روزانهٔ حال‌وهوا» (بخش انرژی) به این مورد امتیاز دادی، برای همین اینجا هم روشنه. برای خاموش کردنش، امتیازش رو همون‌جا پاک کن یا «اصلاً» رو بزن.',
  'granularSymptomGrid.drawer.drspBodyOff': 'قبلاً توی «ثبت روزانهٔ حال‌وهوا» به این مورد امتیاز دادی، برای همین اینجا روشنه. برای عوض کردن امتیازش، «ثبت روزانهٔ DRSP» رو از «پروفایل من» دوباره روشن کن.',
  'granularSymptomGrid.drawer.drspAlsoNote': 'این مورد از «ثبت روزانهٔ حال‌وهوا» هم روشنه؛ حذفش از اینجا اون امتیاز رو پاک نمی‌کنه، پس روشن می‌مونه.',
  'granularSymptomGrid.drawer.openDrspButton': 'رفتن به ثبت حال‌وهوا',

  // --- PainCard (components.jsx) -----------------------------------------------------------
  // Fourth pass of the components.jsx §4A REMAINDER. Pass 1
  // of the original table migrated only this component's four option arrays (sideOpts/locOpts/
  // sevOpts/durOpts, built from pain.side.*/pain.location.*/pain.severity.*/pain.duration.*); this
  // pass covers the surrounding section labels, the clear button, and the free-text note field.
  // Moved verbatim, no rewording.
  'painCard.card.title': 'جزئیات درد',
  'painCard.actions.clear': 'پاک کردن',
  'painCard.side.label': 'سمت درد',
  'painCard.location.label': 'محل درد',
  'painCard.radiatesToLeg.label': 'به پا تیر می‌کشه',
  'painCard.radiatesToLeg.note': 'اگه این درد هر بار با پریود به پا تیر می‌کشه، یا با بی‌حسی، سوزن‌سوزن شدن یا ضعف پا همراهه، به پزشک بگو. اگه یه‌دفعه هر دو پات ضعیف شد، دور مقعد یا ناحیهٔ تناسلیت بی‌حس شد، یا نتونستی ادرار کنی یا ادرار و مدفوعت رو نگه داری، همین الان به اورژانس برو.',
  'painCard.severity.label': 'شدت درد',
  'painCard.duration.label': 'چقدر طول کشید؟',
  'painCard.note.label': 'توضیح (اختیاری)',
  'painCard.relief.label': 'مسکن خوردی؟ اثر کرد؟',
  'painCard.impact.label': 'جلوی کارهای روزمره‌ت رو گرفت؟',
  'painCard.note.placeholder': 'مثلاً مبهم، تیرکشنده، همراه با تهوع...',

  // --- BBTChart (components.jsx) -----------------------------------------------------------
  // Fifth pass of the components.jsx §4A REMAINDER. The BBT
  // chart's own axis/legend text and its aria summary. Moved verbatim, no rewording.
  // `bbtChart.aria.summary` is the always-present lead-in sentence; `shiftConfirmed`/`shiftPending`
  // are the two mutually exclusive continuations the original code concatenated onto it — kept as
  // three keys (not glued into one) since the two continuations are complete alternate sentences,
  // not a hedge that shifts position. `cover` in `shiftConfirmed` is passed pre-formatted
  // (`toLocaleDigits(cover.toFixed(1))`) rather than as a raw number, because the one-decimal
  // rounding is a display requirement `t()`'s automatic number localization can't reproduce
  // (it stringifies the raw float, not a toFixed(1) result) — passing a STRING value is the
  // documented escape hatch for exactly this case. The numeric axis tick labels themselves
  // (yticks, the coverline value) are pure chart-rendering number formatting, not literal text,
  // and are intentionally left as direct `toLocaleDigits()` calls, not extracted here.
  'bbtChart.empty.text': 'برای کشیدن نمودار، حداقل ۳ روز از این سیکل دمای پایه‌ت رو ثبت کن.',
  'bbtChart.chart.coverLabel': 'خط پوشش',
  // The mark on a reading taken under a disturbance (illness, alcohol, poor sleep…): a symbol, not a word.
  'bbtChart.chart.disturbedMark': '×',
  'bbtChart.aria.summary': 'نمودار دمای پایهٔ بدن: {count} ثبت دما. ',
  'bbtChart.aria.shiftConfirmed': 'جهش دما در روز {day} سیکل تأیید شد، خط پوشش حدود {cover} درجه.',
  'bbtChart.aria.shiftPending': 'هنوز جهش دما تأیید نشده.',
  'insights.bbtChart.ruleLowThird': 'با استثنای اول قاعده تأیید شد: سومین دمای بالای خط پوشش کمتر از ۰٫۲ درجه با اون فاصله داشت، برای همین یه ثبت چهارم بالای خط هم لازم شد.',
  'insights.bbtChart.ruleTransientDrop': 'با استثنای دوم قاعده تأیید شد: یکی از دماهای بعد از جهش دوباره تا خط پوشش پایین اومد. طبق قاعده، اون ثبت کنار گذاشته شد و ثبت چهارم، دست‌کم ۰٫۲ درجه بالاتر از خط پوشش، تأیید رو کامل کرد.',
  'insights.bbtChart.ruleThinBaseline': 'خط پوشش از {count} ثبت قابل‌استفاده حساب شده، نه از ۶ ثبت کامل؛ برای همین این تأیید ضعیف‌تره. اگه روزهای اول سیکل منظم‌تر دما بگیری، بهتر می‌شه.',
  'insights.bbtChart.mucusHint': 'ردیف پایین نمودار، ترشحات توئه؛ هرچی نقطه بالاتر باشه، به اوج باروری (سفیدهٔ تخم‌مرغ، با حلقه دور نقطه) نزدیک‌تره. روش سمپتوترمال دما و ترشحات رو کنار هم می‌خونه، نه جدا از هم.',
  'bbtChart.chart.baselineLabel': 'پایهٔ {count} روزه',
  'bbtChart.legend.mucus': 'ترشحات',
  'bbtChart.aria.mucusTrack': ' ردیف ترشحات: {count} مشاهده ثبت‌شده.',
  'bbtChart.aria.mucusPeak': ' اوج ترشحات در روز {day} سیکل.',
  'bbtChart.axis.dayOne': 'روز ۱',
  'bbtChart.axis.dayN': 'روز {day}',

  // --- LockScreen (components.jsx) ---------------------------------------------------------
  // Sixth pass of the components.jsx §4A REMAINDER. PIN
  // entry. Security-adjacent wording — moved verbatim, no rewording, extra care taken not to
  // alter meaning (e.g. the error text must keep saying the PIN itself was wrong, not something
  // vaguer).
  'lockScreen.dialog.ariaLabel': 'قفل برنامه',
  'lockScreen.dialog.title': 'دشتان قفله',
  'lockScreen.dialog.subtitle': 'رمزت رو وارد کن',
  'lockScreen.dialog.errorText': 'رمز اشتباهه',
  'lockScreen.dialog.waitText': 'چند بار رمز رو اشتباه زدی. {time} دیگه دوباره امتحان کن.',
  'lockScreen.dialog.unlockButton': 'باز کردن',

  // --- DischargeSelfCheck / PainSelfCheck / BleedSelfCheck (components.jsx) --------------------
  // Seventh pass of the components.jsx §4A REMAINDER. Only
  // the renderer chrome around these three collapsed-by-default guides — the collapsed trigger
  // label, the expanded panel title, the shared close-guide aria-label, and the intro sentence
  // above each tier list. The tier CONTENT itself (DISCHARGE_SELF_CHECK/PAIN_SELF_CHECK/
  // BLEED_SELF_CHECK — each tier's own label/text) stays in content.jsx per §4C, untouched here.
  // `selfCheck.common.closeAriaLabel` is genuinely shared: all three components render the
  // byte-identical "بستن راهنما" string for the same control, so one key covers all three call
  // sites rather than three copies that could drift. Moved verbatim, no rewording.
  'selfCheck.common.closeAriaLabel': 'بستن راهنما',
  'dischargeSelfCheck.trigger.label': 'ترشحاتم طبیعیه؟',
  'dischargeSelfCheck.panel.title': 'راهنمای ترشحات',
  'dischargeSelfCheck.panel.intro': 'این راهنما چیزی رو تشخیص نمی‌ده؛ کمک می‌کنه بدونی کِی با پزشک مشورت کنی. رنگ به‌تنهایی معیار نیست؛ رنگ، بو، غلظت و علائم دیگه رو کنار هم ببین.',
  'painSelfCheck.trigger.label': 'دردم طبیعیه؟',
  'painSelfCheck.panel.title': 'راهنمای شدت درد پریود',
  'painSelfCheck.panel.intro': 'این راهنما چیزی رو تشخیص نمی‌ده؛ کمک می‌کنه بفهمی دردت معموله یا بهتره بررسی بشه.',
  'bleedSelfCheck.trigger.label': 'رنگ و مقدار خونریزیم طبیعیه؟',
  'bleedSelfCheck.panel.title': 'راهنمای رنگ و مقدار خونریزی',
  'bleedSelfCheck.panel.intro': 'این راهنما چیزی رو تشخیص نمی‌ده؛ کمک می‌کنه بفهمی خونریزیت معموله یا بهتره به پزشک بگی.',

  // --- SexControl (components.jsx) ---------------------------------------------------------
  // Eighth pass of the components.jsx §4A REMAINDER. The
  // main sex-logging toggle, the protected/unprotected segment, and the emergency-contraception
  // nudge that appears after logging unprotected sex. Moved verbatim, no rewording.
  'sexControl.toggle.happened': 'رابطهٔ جنسی داشتم',
  'sexControl.protection.protected': 'با محافظت',
  'sexControl.protection.unprotected': 'بدون محافظت',
  'sexControl.ecNudge.label': 'قرص اورژانسی خوردی؟ ثبتش کن',

  // --- Ninth pass, components.jsx §4A REMAINDER final catch-all -----------------------------
  // Scattered leftovers around already-migrated parts: JalaliPicker's day/month/year select
  // aria-labels, FlowPicker's group aria-label, SymptomContextCard's own prose, BBTField's three
  // range-check warnings, the guide-card chrome for BBTGuideCard/GuideCard (shared close
  // aria-label reuses `selfCheck.common.closeAriaLabel` — byte-identical "بستن راهنما"),
  // FeverTSSGuide/PainReliefGuide/EmergencyContraceptionGuide/BirthControlComparisonGuide's own
  // wrapper chrome (their g.title/content strings stay in content.jsx per §4C — only the
  // "— دوز و زمان‌بندی"-style trailing clauses and section labels around them are here), and two
  // symptom-severity suffixes in MedicalReport that pass 7 missed. `drspDayLabel`'s 'روز {day}'
  // mid-cycle branch reuses the pre-existing `drsp.coreChart.dayAxisLabel` key rather than adding
  // a duplicate — the two are byte-identical. Moved verbatim throughout.
  'jalaliPicker.aria.day': 'روز',
  'jalaliPicker.aria.month': 'ماه',
  'jalaliPicker.aria.year': 'سال',
  // The visible names over the three date fields (2026-12-26). Not the aria keys above: those name an action for a
  // screen reader («Select day» in English) and read as a verb when shown. A noun in every language.
  'jalaliPicker.label.day': 'روز',
  'jalaliPicker.label.month': 'ماه',
  'jalaliPicker.label.year': 'سال',
  // The unit beside the onboarding steppers (period and cycle length). Was jalaliPicker.aria.day, so English read «5 Select day».
  'onboarding.stepper.days': 'روز',
  'flowPicker.group.ariaLabel': 'شدت خونریزی',
  'flowPicker.hint.text': 'قطرهٔ امروز رو بزن؛ دوباره بزنی پاک می‌شه.',
  'symptomContextCard.header.question': 'این علامت طبیعیه؟',
  'symptomContextCard.header.namedQuestion': '{name} طبیعیه؟',
  'symptomContextCard.toggle.less': 'کمتر',
  'symptomContextCard.toggle.more': 'بیشتر',
  'symptomContextCard.seeDoctor.label': 'کِی با پزشک صحبت کنی؟',
  'bbtField.warning.fahrenheit': 'انگار این دما فارنهایته؛ به سانتی‌گراد واردش کن.',
  'bbtField.warning.tooLow': 'این دما خیلی پایین‌تر از دمای بدن آدمه؛ شاید عدد رو ناقص زدی؟',
  // Native only (iOS's BBT field, 2026-12-03): what she typed is not a complete temperature yet, so it is not saved.
  'bbtField.warning.incomplete': 'عدد ناقصه؛ وقتی کامل بشه ثبت می‌شه.',
  'bbtField.warning.outOfRange': 'از محدودهٔ معمول بدن (۳۵ تا ۳۸) بیرونه؛ مطمئنی؟',
  'bbtGuideCard.trigger.suffix': '(چطور اندازه بگیرم؟)',
  'bbtGuideCard.panel.howToLabel': 'چطور اندازه بگیرم؟',
  'feverTssGuide.panel.redFlagsLabel': 'اگه این نشونه‌ها رو با هم داری، جدی بگیر:',
  'pregnancyWarning.card.note': 'هر لکه‌بینی یا خونریزی خفیف در بارداری رو همین امروز به پزشک یا ماما بگو، حتی اگه دردی نداری. اگه درد یا خونریزی زیاد نداری، لازم نیست به اورژانس بری.',
  'pregnancyWarning.card.signs.fever': 'تب یا لرز',
  'pregnancyWarning.card.signs.headache': 'سردرد شدید، تاری دید، یا ورم ناگهانی صورت، دست‌ها یا پاها',
  'pregnancyWarning.card.signs.fluid': 'نشت مایع از واژن، چه یه‌دفعه و زیاد، چه کم‌کم',
  'pregnancyWarning.card.signs.movements': 'کم شدن یا تغییر حرکات جنین (توی نیمهٔ دوم بارداری)',
  'pregnancyWarning.card.signs.vomiting': 'استفراغ شدید، طوری که هیچ غذا یا مایعی توی معده‌ت نمی‌مونه',
  'pregnancyWarning.card.signs.faint': 'سرگیجهٔ شدید یا غش',
  'pregnancyWarning.card.signs.shoulder': 'درد نوک شونه',
  'pregnancyWarning.card.signs.pain': 'درد شدید شکم یا لگن، به‌خصوص اگه یک‌طرفه باشه',
  'pregnancyWarning.card.signs.bleeding': 'خونریزی زیاد، یا خونریزی همراه با درد',
  'pregnancyWarning.card.intro': 'اگه توی هر زمانی از بارداری یکی از این‌ها رو داری، منتظر نمون: همین حالا به اورژانس برو یا با پزشک یا ماما تماس بگیر:',
  'pregnancyWarning.card.title': 'نشونه‌های خطر توی بارداری',
  'postpartumWarning.card.header': 'نشونه‌های خطر بعد از زایمان',
  'postpartumWarning.card.intro': 'اگه تا یک سال بعد از زایمان یکی از این‌ها رو داری، منتظر نمون: همین حالا به اورژانس برو یا با پزشک یا ماما تماس بگیر:',
  'postpartumWarning.card.signs.bleeding': 'خیس شدن یک نوار بهداشتی در یک ساعت یا کمتر، دفع لخته‌های بزرگ، یا خونریزی‌ای که به‌جای کم شدن، دوباره زیاد می‌شه',
  'postpartumWarning.card.signs.fever': 'تب یا لرز',
  'postpartumWarning.card.signs.discharge': 'ترشح بدبو از واژن',
  'postpartumWarning.card.signs.pain': 'درد شکم یا لگن که به‌جای بهتر شدن، بدتر می‌شه',
  'postpartumWarning.card.signs.headache': 'سردرد شدید، تاری دید، یا ورم ناگهانی صورت، دست‌ها یا پاها',
  'postpartumWarning.card.signs.breath': 'درد قفسهٔ سینه یا تنگی نفس ناگهانی',
  'postpartumWarning.card.signs.leg': 'درد، ورم یا قرمزی توی ساق یکی از پاها',
  'postpartumWarning.card.signs.faint': 'سرگیجهٔ شدید یا غش',
  'postpartumWarning.card.signs.mood': 'فکر آسیب زدن به خودت یا نوزادت',
  'postpartumWarning.card.note': 'خونریزی بعد از زایمان معمولاً کم‌کم کمتر و کم‌رنگ‌تر می‌شه. اگه بعد از کم شدن دوباره قرمز و زیاد شد، حتی چند هفته بعد، همین حالا به اورژانس برو.',
  'pregnancyWarning.card.header': 'نشونه‌های خطر توی بارداری',
  'pregnancyEnd.card.feelings': 'ممکنه بعد از این اتفاق احساس‌های قوی و متفاوتی داشته باشی: غم، آرامش، یا هر دو با هم. همه‌شون طبیعیه. حرف زدن با کسی که بهش اعتماد داری یا با یه مشاور کمک می‌کنه.',
  'pregnancyEnd.card.test': 'اگه سه هفته بعد، تست بارداری هنوز مثبت بود، به پزشک بگو.',
  'pregnancyEnd.card.redFlags.faint': 'سرگیجهٔ شدید یا غش',
  'pregnancyEnd.card.redFlags.shoulder': 'درد نوک شونه، یا درد یک‌طرفهٔ شکم',
  'pregnancyEnd.card.redFlags.pain': 'درد شدید شکم، یا دردی که به‌جای کمتر شدن بدتر می‌شه',
  'pregnancyEnd.card.redFlags.discharge': 'ترشح بدبو از واژن',
  'pregnancyEnd.card.redFlags.fever': 'تب یا لرز',
  'pregnancyEnd.card.redFlags.bleeding': 'خیس شدن دو نوار بهداشتی یا بیشتر توی یک ساعت، دو ساعت پشت سر هم',
  'pregnancyEnd.card.redFlagsLabel': 'اگه یکی از این‌ها رو داری، منتظر نمون: همین حالا به اورژانس برو یا با پزشک تماس بگیر:',
  'pregnancyEnd.card.expect': 'خونریزی و دردی شبیه پریود معمولاً چند روز تا دو هفته ادامه داره و کم‌کم کمتر می‌شه. پریود بعدی معمولاً ۴ تا ۶ هفته بعد برمی‌گرده. تخمک‌گذاری ممکنه قبل از اولین پریود اتفاق بیفته؛ اگه نمی‌خوای دوباره باردار بشی، از همین حالا پیشگیری لازمه.',
  'pregnancyEnd.card.title': 'بعد از تموم شدن بارداری',
  'pregnancyEnd.card.header': 'بعد از تموم شدن بارداری: چی پیش میاد و کِی کمک بگیری',
  'painReliefGuide.trigger.suffix': '(چقدر و هر چند ساعت؟)',
  'painReliefGuide.adolescent.doseLine': 'دوز برای زیر ۱۶ سال به سن و وزن بستگی داره؛ از داروساز بپرس',
  'emergencyContraceptionGuide.trigger.suffix': '(چطور مصرف کنم؟)',
  'emergencyContraceptionGuide.panel.dosLabel': 'این کارها رو بکن:',
  'emergencyContraceptionGuide.panel.dontsLabel': 'این کارها رو نکن:',
  'birthControlComparisonGuide.trigger.suffix': '(کدوم روش مؤثرتره؟)',
  'birthControlComparisonGuide.method.typicalLabel': 'استفادهٔ معمول',
  'birthControlComparisonGuide.method.perfectLabel': 'استفادهٔ بی‌نقص',
  'medicalReport.symptomSeverity.mild': ' (خفیف)',
  // Punctuation, not copy: what joins the symptoms in one report row, in this language.
  'medicalReport.symptomList.separator': '، ',
  'medicalReport.symptomSeverity.severe': ' (شدید)',

  // --- src/games/* (games UI chrome, NOT gamesContent.jsx's data) -----------------------------
  // First i18n pass over the Games/Relax hub, of the i18n migration. Scope is the
  // game COMPONENTS' own chrome (buttons, statuses, aria-labels) — deliberately NOT
  // gamesContent.jsx's BREATH_PATTERNS/YOGA_POSES/GROUNDING_STEPS/AMBIENT_TRACKS catalogs, which
  // stay untouched for the same reason content.jsx's §4C prose does: they are documents (cue
  // paragraphs bound to holdSec/img/note fields, not standalone sentences), and YOGA_POSES
  // specifically is already flagged in AGENTS.md as needing clinical review before its wording is
  // touched at all — key-fragmenting it now would be premature. `games.common.*` holds the two
  // words reused byte-identical across multiple games (رestart button "دوباره" in Grounding/
  // MemoryMatch/SimonGame; "شروع" in BreathingGuide/SimonGame; the "رکورد: {value}" record label
  // in GamesHub/SimonGame) — one key per string rather than duplicates that could drift.
  'games.common.restartButton': 'دوباره',
  'games.common.startButton': 'شروع',
  'games.common.recordLabel': 'رکورد: {value}',
  'ambientPlayer.toggle.stop': 'قطع صدای پس‌زمینه',
  'ambientPlayer.toggle.play': 'پخش صدای پس‌زمینه',
  'ambientPlayer.volume.ariaLabel': 'بلندی صدا',
  'breathingGuide.circle.ready': 'برای شروع، گل رو لمس کن',
  'breathingGuide.actions.stop': 'توقف',
  'gamesHub.titles.breathing': 'تنفس',
  'gamesHub.titles.yoga': 'کشش',
  'gamesHub.titles.grounding': 'حس کن',
  'gamesHub.titles.memory': 'کارت‌ها',
  'gamesHub.titles.simon': 'به خاطر بسپار',
  'gamesHub.header.title': 'وقت آرامش',
  'gamesHub.resetScores.confirm': 'امتیاز همهٔ بازی‌ها (نقطه‌ها، دوز، کارت‌ها، به خاطر بسپار) صفر بشه؟ داده‌های سیکل و بقیهٔ تنظیماتت سر جاشون می‌مونن.',
  'gamesHub.resetScores.button': 'صفر کردن امتیازها',
  // Rest-tab redesign (2026-10-12): Listen / Won / Care pages, dots-and-boxes, the new controls.
  'gamesHub.titles.listen': 'گوش بده',
  'gamesHub.titles.versus': 'رقابت',
  'gamesHub.titles.care': 'مراقبت',
  'gamesHub.actions.close': 'بستن',
  'ambientPlayer.favorite.add': 'اضافه کردن به محبوب‌ها',
  'ambientPlayer.favorite.remove': 'برداشتن از محبوب‌ها',
  'ambientPlayer.skip.previous': 'صدای قبلی',
  'ambientPlayer.skip.next': 'صدای بعدی',
  'breathingGuide.done.message': 'پنج دور کامل شد. آفرین.',
  'breathingGuide.rounds.ariaLabel': '{done} دور از {total}',
  'grounding.nav.previous': 'حس قبلی',
  'grounding.nav.next': 'حس بعدی',
  'simonGame.score.label': 'امتیاز',
  'versus.mode.dots': 'نقطه‌ها',
  'versus.mode.ttt': 'دوز',
  'dotsGame.score.you': 'تو',
  'dotsGame.score.dashtan': 'دشتان',
  'dotsGame.status.yourTurn': 'نوبت توئه؛ یه خط بکش',
  'dotsGame.status.dashtanTurn': 'نوبت دشتان…',
  'dotsGame.status.win': 'بردی! 🎉',
  'dotsGame.status.loss': 'این‌بار دشتان برد.',
  'dotsGame.status.draw': 'مساوی شد.',
  'dotsGame.board.ariaLabel': 'بازی نقطه‌ها',
  'dotsGame.line.ariaLabel': 'کشیدن خط',
  'dotsGame.actions.playAgain': 'بازی دوباره',
  'dotsGame.stats.summary': 'برد {wins} · باخت {losses} · مساوی {draws}',
  'careOrgs.intro.text': 'مؤسسه‌هایی که از زنان، کودکان، حیوانات و طبیعت مراقبت می‌کنن. هر لینک بیرون از برنامه باز می‌شه؛ کمک مالی توی سایت خود مؤسسه انجام می‌شه و دشتان ازش خبردار نمی‌شه.',
  'careOrgs.actions.donate': 'کمک مالی',
  'grounding.done.message': 'آفرین! حالا بیشتر توی همین لحظه‌ای.',
  'memoryMatch.status.moves': 'حرکت‌ها: {value}',
  'memoryMatch.status.record': ' · رکورد: {value}',
  'memoryMatch.grid.ariaLabel': 'بازی حافظه با کارت',
  'memoryMatch.card.faceUp': 'کارت باز',
  'memoryMatch.card.faceDown': 'کارت بسته',
  'memoryMatch.win.message': 'تموم شد! با {value} حرکت',
  'simonGame.status.idle': 'رنگ‌ها و صداها رو به ترتیب یادت نگه دار و تکرار کن',
  'simonGame.status.show': 'نگاه کن…',
  'simonGame.status.pause': 'درست بود!',
  'simonGame.status.inputTurn': 'نوبت تو، مرحلهٔ {value}',
  'simonGame.status.overResult': 'تموم شد! تا مرحلهٔ {value} رسیدی',
  'simonGame.pads.ariaLabel': 'بازی به خاطر بسپار',
  'simonGame.pad.ariaLabel': 'دکمهٔ {value}',
  'ticTacToe.difficulty.normal': 'معمولی',
  'ticTacToe.difficulty.hard': 'سخت',
  'ticTacToe.board.ariaLabel': 'بازی دوز',
  'ticTacToe.cell.mine': 'من',
  'ticTacToe.cell.opponent': 'حریف',
  'ticTacToe.cell.empty': 'خالی',
  'ticTacToe.status.win': 'بردی! 🎉',
  'ticTacToe.status.loss': 'این‌بار حریف برد.',
  'ticTacToe.status.draw': 'مساوی شد.',
  'ticTacToe.status.yourTurn': 'نوبت توئه',
  'ticTacToe.status.opponentTurn': 'نوبت حریف…',
  'ticTacToe.stats.summary': 'برد {wins} · باخت {losses} · مساوی {draws}',
  'ticTacToe.actions.playAgain': 'بازی دوباره',
  'yogaFlow.progress.label': 'حرکت {current} از {total}',
  'yogaFlow.timer.stop': 'توقف تایمر',
  'yogaFlow.timer.start': 'شروع تایمر',
  'yogaFlow.hold.remaining': '{value} ثانیه نگه دار',
  'yogaFlow.hold.done': 'تموم شد ✓',
  'yogaFlow.nav.previous': 'قبلی',
  'yogaFlow.nav.next': 'بعدی',
  'yogaFlow.nav.restart': 'از اول',

  'dataTab.healthConnect.error.notInstalled': 'برنامهٔ Health Connect روی این گوشی نصب نیست.',
  'dataTab.healthConnect.error.notSupported': 'این گوشی از Health Connect پشتیبانی نمی‌کنه.',
  'dataTab.healthConnect.error.permissionDenied': 'اجازهٔ خوندن دمای پایه داده نشد.',
  'dataTab.healthConnect.error.readError': 'داده‌ها از Health Connect خونده نشد.',
  'dataTab.profileName.placeholder': 'اسمت رو بنویس',
  'dataTab.profileName.save': 'ذخیره',
  'dataTab.profileName.placeholderButton': 'اسمت رو بنویس',
  'dataTab.doctor.title': 'پزشک‌ها و ویزیت‌ها',
  'dataTab.doctor.subtitleWithData': '{doctors} پزشک، {visits} ویزیت ثبت‌شده',
  'dataTab.doctor.subtitleEmpty': 'مشخصات پزشک و یادداشت ویزیت‌ها',
  'dataTab.test.title': 'آزمایش‌ها',
  'dataTab.test.subtitleWithData': '{count} آزمایش ثبت‌شده',
  'dataTab.test.subtitleEmpty': 'نتیجهٔ تست بارداری یا آزمایش هورمونی',
  'dataTab.visitPrep.title': 'آماده شدن برای ویزیت',
  'dataTab.visitPrep.subtitle': 'سؤال‌های پیشنهادی و گزارش PDF برای پزشکت',
  'dataTab.visitPrep.ticksNote': 'تیک‌ها فقط تا بسته یا قفل شدن برنامه می‌مونن و هیچ‌جا ذخیره نمی‌شن.',
  'dataTab.brief.pingNoData': 'وقتی اولین پریودت رو ثبت کنی، این بخش فعال می‌شه.',
  'dataTab.visitReminder.title': 'یادآوری معاینهٔ سالانه',
  'dataTab.visitReminder.subtitleLast': 'آخرین: {date}',
  'dataTab.visitReminder.subtitleEmpty': 'ثبت نشده',
  'dataTab.visitReminder.desc': 'تاریخ آخرین معاینه‌ت رو ثبت کن. یک سال بعد، دشتان یادت می‌ندازه که شاید وقت معاینهٔ سالانه باشه.',
  'dataTab.visitReminder.addButton': 'ثبت این تاریخ',
  'dataTab.visitReminder.removeAriaLabel': 'حذف این ویزیت',
  'dataTab.visitReminder.pingAdded': 'ویزیت ثبت شد.',
  'dataTab.overview.title': 'فقط روی این دستگاه',
  'dataTab.overview.subtitle': '{count} روز ثبت‌شده',
  'dataTab.overview.loggedDaysLabel': 'روزهای ثبت‌شده',
  'dataTab.overview.loggedDaysValue': '{count} روز',
  'dataTab.overview.periodsLabel': 'پریودهای ثبت‌شده',
  'dataTab.overview.cycleLengthLabel': 'طول سیکل',
  'dataTab.overview.cycleLengthValue': '{count} روز',
  'dataTab.overview.regularityLabel': 'نظم سیکل',
  'dataTab.overview.footer': 'داده‌هات فقط روی همین دستگاه ذخیره شده و به هیچ سروری نمی‌ره.',
  'dataTab.pdf.sensitiveTitle': 'بخش‌های حساس گزارش',
  'dataTab.pdf.sexLabel': 'فعالیت جنسی (رابطه و محافظت)',
  'dataTab.pdf.drspLabel': 'گزارش DRSP (شدت روزانهٔ علائم)',
  'dataTab.pdf.drspDetailLabel': 'جدول روزانهٔ کامل DRSP (چند صفحه)',
  'dataTab.pdf.defaultNote': 'این موارد خودبه‌خود توی گزارش نمیان؛ فقط اگه تیک بزنی اضافه می‌شن.',
  'dataTab.pdf.previewButton': 'دیدن و گرفتن گزارش',
  // Preview page (2026-09-21). NOT clinical copy — these describe the export flow, not health
  // content, so they are outside the clinician-review gate. The report's own strings are
  // unchanged and keep whatever review state they already had.
  'reportPreview.header.title': 'گزارش پزشکی',
  'reportPreview.header.closeAriaLabel': 'بستن گزارش',
  'reportPreview.header.closeGlyph': '×',
  'reportPreview.header.intro': 'این همون چیزیه که به پزشکت نشون می‌دی یا براش می‌فرستی. اول ببینش، بعد ذخیره یا اشتراک‌گذاری کن.',
  'reportPreview.action.export': 'ذخیره یا اشتراک‌گذاری PDF',
  'reportPreview.action.hint': 'گوشیت پنجرهٔ چاپ رو باز می‌کنه؛ از همون‌جا می‌تونی PDF رو ذخیره کنی یا مستقیم بفرستی.',
  'dataTab.foreign.title': 'وارد کردن از برنامهٔ دیگه',
  'dataTab.foreign.subtitle': 'سابقه‌ت رو از برنامهٔ قبلیت بیار',
  'dataTab.foreign.desc': 'فایل فقط روی همین دستگاه خونده می‌شه و به هیچ سروری نمی‌ره.',
  'dataTab.foreign.sourceAriaLabel': 'برنامهٔ قبلی',
  'dataTab.foreign.chooseFile': 'انتخاب فایل',
  'dataTab.foreign.noneAvailable': 'فعلاً نمی‌شه از هیچ برنامه‌ای داده وارد کرد.',
  'dataTab.foreign.pingUnrecognized': 'توی این فایل داده‌ای پیدا نشد.',
  'dataTab.foreign.pingUnreadable': 'فایل خونده نشد یا فرمتش رو نمی‌شناسیم.',
  'dataTab.healthConnect.title': 'گرفتن دما از Health Connect',
  'dataTab.healthConnect.subtitle': 'دمای پایه از ساعت هوشمند (Wear OS)',
  'dataTab.healthConnect.desc': 'اگه ساعت هوشمندت (مثلاً Wear OS) دمای پایهٔ بدن رو ثبت می‌کنه، می‌تونی از Health Connect بخونیش؛ کاملاً روی همین گوشی و بدون وصل شدن به هیچ سروری. فقط «دمای پایه» (Basal Body Temperature) خونده می‌شه، نه دمای بدن موقع تب یا بیماری.',
  'dataTab.healthConnect.syncing': 'در حال خوندن…',
  'dataTab.healthConnect.syncButton': 'گرفتن دمای {days} روز اخیر',
  'dataTab.healthConnect.noNewData': 'توی این بازه، دمای پایهٔ تازه‌ای توی Health Connect نبود.',
  'dataTab.healthConnect.outOfRangeToken': 'دمای خارج از محدودهٔ معتبر ({count} مورد)',
  // ios-native only (Data tab, «Apple Health» row, row E2 of the iOS parity audit, 2026-12-04). Read-only:
  // Dashtan never writes to Health. iOS does not say whether a READ permission was refused (a refused read looks
  // like an empty store), so noNewData names both causes. syncing/syncButton/outOfRangeToken are Health Connect's.
  // Not clinical copy; native-speaker review outstanding.
  'dataTab.healthKit.title': 'گرفتن دما از Apple Health',
  'dataTab.healthKit.subtitle': 'دمای پایه از برنامهٔ Health آیفون',
  'dataTab.healthKit.desc': 'اگه ساعت یا دماسنجت دمای پایهٔ بدن رو توی برنامهٔ Health ثبت می‌کنه، می‌تونی از اونجا بخونیش؛ کاملاً روی همین گوشی و بدون وصل شدن به هیچ سروری. فقط «دمای پایه» (Basal Body Temperature) خونده می‌شه، نه دمای بدن موقع تب یا بیماری. دشتان هیچ‌وقت چیزی توی Health نمی‌نویسه.',
  'dataTab.healthKit.noNewData': 'توی این بازه، دمای پایهٔ تازه‌ای از Apple Health خونده نشد. اگه اجازهٔ خوندن ندادی، از Health › پروفایل › برنامه‌ها › دشتان روشنش کن.',
  'dataTab.healthKit.error.notSupported': 'این دستگاه از Apple Health پشتیبانی نمی‌کنه.',
  'dataTab.healthKit.error.readError': 'داده‌ها از Apple Health خونده نشد.',
  'dataTab.backup.title': 'فایل پشتیبان',
  'dataTab.backup.subtitleLast': 'آخرین: {date}',
  'dataTab.backup.subtitleNever': 'هنوز نگرفتی',
  'dataTab.backup.desc': 'اگه گوشیت عوض شد یا برنامه پاک شد، با این فایل همه‌چیز رو برمی‌گردونی؛ حساب کاربری هم لازم نیست.',
  'dataTab.backup.neverWarning': '⚠ هنوز پشتیبان نگرفتی. مرورگر ممکنه داده‌های ذخیره‌شده رو پاک کنه؛ یه فایل پشتیبان نگه دار.',
  'dataTab.backup.today': 'آخرین پشتیبان: امروز.',
  'dataTab.backup.daysAgo': 'آخرین پشتیبان: {days} روز پیش.',
  'dataTab.backup.staleSuffix': ' بهتره یه نسخهٔ تازه بگیری.',
  'dataTab.backup.exportButton': 'ساختن فایل پشتیبان',
  'dataTab.backup.restoreButton': 'برگردوندن داده‌ها از فایل',
  'dataTab.backup.confirmPlaintext': 'این فایل رمز نداره و هرکی بهش دسترسی پیدا کنه، می‌تونه همهٔ داده‌هات رو بخونه. اگه فایل امن می‌خوای، «ساختن فایل رمزدار» رو بزن. با همین فایل بدون رمز ادامه بدیم؟',
  'dataTab.backup.pingReady': 'فایل پشتیبان آماده‌ست.',
  'dataTab.backup.pingNotDashtan': 'این فایل پشتیبان دشتان نیست.',
  'dataTab.backup.pingUnreadable': 'فایل خونده نشد.',
  // Native only (android-native, ios-native; C1, 2026-12-18): the plain backup file could not be written where she
  // chose. The PWA's download cannot fail this way. Not clinical; native-speaker review outstanding.
  'dataTab.backup.pingSaveError': 'فایل ذخیره نشد.',
  // Native only (android-native, ios-native): «پشتیبان خودکار ماهانه», 2026-12-18.
  // fa and en approved by the maintainers; the other five await native-speaker review.
  'settings.autoBackup.title': 'پشتیبان خودکار ماهانه',
  'settings.autoBackup.desc': 'هر ماه وقتی برنامه رو باز می‌کنی، یه نسخهٔ پشتیبان توی پوشه‌ای که خودت انتخاب کردی ذخیره می‌شه. اگه اون پوشه توی Google Drive یا iCloud Drive باشه، خود گوشی آپلودش می‌کنه؛ دشتان به هیچ سروری چیزی نمی‌فرسته.',
  'settings.autoBackup.formatEncrypted': 'رمزدار (پیشنهاد ما)',
  'settings.autoBackup.formatPlain': 'بدون رمز',
  'settings.autoBackup.plainWarning': 'فایل بدون رمز توی اون پوشه ذخیره می‌شه و هرکی به اون حساب دسترسی داشته باشه می‌تونه بخوندش. ادامه بدیم؟',
  'settings.autoBackup.passphraseNote': 'این رمز رو جای امنی نگه دار؛ بدونش فایل باز نمی‌شه.',
  'settings.autoBackup.chooseFolder': 'انتخاب پوشه',
  'settings.autoBackup.changeFolder': 'تغییر پوشه',
  'settings.autoBackup.runNow': 'الان پشتیبان بگیر',
  'settings.autoBackup.turnOff': 'خاموش کردن',
  'settings.autoBackup.statusOff': 'خاموش',
  'settings.autoBackup.statusLast': 'آخرین: {date}',
  'settings.autoBackup.statusFailed': 'دفعهٔ آخر ذخیره نشد. پوشه رو دوباره انتخاب کن.',
  'settings.autoBackup.folderRefused': 'از این پوشه نمی‌شه استفاده کرد. یه پوشهٔ دیگه انتخاب کن.',
  'dataTab.wipe.confirmAutoBackupNote': 'یه نسخه از پشتیبان خودکار ممکنه توی پوشه‌ای که انتخاب کردی بمونه؛ اون رو باید خودت پاک کنی.',
  'privacyPolicy.dialog.autoBackupParagraph': 'دشتان خودش داده‌هات رو هیچ‌جا نمی‌فرسته. اگه پشتیبان خودکار ماهانه رو روشن کنی، یه فایل توی پوشه‌ای که خودت انتخاب می‌کنی ذخیره می‌کنه؛ اگه اون پوشه توی Google Drive یا iCloud Drive باشه، خود گوشی آپلودش می‌کنه.',
  'dataTab.encrypted.title': 'پشتیبان رمزدار',
  'dataTab.encrypted.subtitle': 'با رمزی که خودت می‌ذاری',
  'dataTab.encrypted.desc': 'یه فایل رمزدار از داده‌هات بگیر که فقط با رمز خودت باز می‌شه. می‌تونی توی تلگرام، ایمیل یا فضای ابری نگهش داری.',
  'dataTab.encrypted.exportButton': 'ساختن فایل رمزدار',
  'dataTab.encrypted.restoreButton': 'برگردوندن داده‌ها از فایل رمزدار',
  // Raised 6 -> 10 on 2026-09-06 (index task 23). The message must say WHY, because 10 characters
  // is real friction and an unexplained rule reads as arbitrary — and because a passphrase she
  // forgets is a backup she cannot restore. See BACKUP_PASSPHRASE_MIN in tabs/DataTab.jsx.
  'dataTab.encrypted.pingShort': 'رمز باید حداقل ۱۰ کاراکتر باشه؛ این فایل از گوشیت بیرون می‌ره و رمز کوتاه براش امن نیست.',
  // The keyspace rule, and the one that actually does the work: 6 digits and 6 alphanumeric are the
  // same length and four orders of magnitude apart. Must not shame her — she typed digits because
  // this app taught her a 4-digit PIN.
  'dataTab.encrypted.pingAllDigits': 'فقط عدد نباشه؛ حداقل چند تا حرف هم اضافه کن. رمزی که فقط عدده خیلی سریع‌تر شکسته می‌شه.',
  'dataTab.encrypted.pingReady': 'فایل رمزدار آماده‌ست.',
  'dataTab.encrypted.pingEncryptError': 'فایل رمزگذاری نشد. دوباره امتحان کن.',
  'dataTab.encrypted.pingNotDashtan': 'این فایل دشتان نیست.',
  'dataTab.encrypted.confirmReplace': 'این داده‌ها جای داده‌های فعلیت رو بگیرن؟ (فایل رمزدار رو نمی‌شه به داده‌های فعلی اضافه کرد.)',
  'dataTab.encrypted.pingRestored': 'داده‌هات از فایل رمزدار برگشت.',
  'dataTab.encrypted.pingWrongPassOrCorrupt': 'رمز اشتباهه یا فایل خرابه.',
  // dataTab.passphrase.* (added 2026-09-07) — the masked dialog that REPLACED the two native
  // prompt() calls. The old `promptPassphrase`/`promptRestorePassphrase` keys are gone with them.
  // THREE semantic constraints, none stylistic:
  //   (a) `exportDesc` must say there is NO recovery. It is the reason the dialog asks twice, and a
  //       user who does not know it has no way to weigh how carefully to choose. Never soften this
  //       into «یادت نره» — forgetting is not the failure mode being described; losing the file's
  //       only key is.
  //   (b) `rule` states the requirement BEFORE she types, and must name BOTH halves — the length and
  //       the not-only-digits part. Naming only the length is what would send a user primed by this
  //       app's own 4-digit PIN straight to a ten-digit string, which is the exact case the rule
  //       exists to reject.
  //   (c) `restoreHint` must NOT repeat the strength rule. Restore deliberately validates nothing so
  //       old backups still open; printing the rule there would tell her a true statement about a
  //       check that is not running, and imply her old file is invalid when it is not.
  'dataTab.passphrase.exportTitle': 'رمز فایل پشتیبان',
  'dataTab.passphrase.exportDesc': 'این رمز تنها کلید این فایله. اگه فراموشش کنی، هیچ راهی برای باز کردن فایل نیست، حتی برای ما. برای همین دو بار ازت می‌پرسیم.',
  'dataTab.passphrase.restoreTitle': 'رمز فایل',
  'dataTab.passphrase.restoreDesc': 'رمزی رو وارد کن که موقع ساختن این فایل گذاشتی.',
  'dataTab.passphrase.placeholder': 'رمز',
  'dataTab.passphrase.repeatPlaceholder': 'تکرار رمز',
  'dataTab.passphrase.fieldAria': 'رمز فایل پشتیبان',
  'dataTab.passphrase.repeatAria': 'تکرار رمز فایل پشتیبان',
  'dataTab.passphrase.rule': 'حداقل ۱۰ کاراکتر، و فقط عدد نباشه.',
  'dataTab.passphrase.restoreHint': 'اگه این فایل رو قبلاً با رمز کوتاه‌تری ساخته بودی، همون رمز کار می‌کنه.',
  'dataTab.passphrase.errMismatch': 'دو تا رمز یکی نیستن.',
  'dataTab.passphrase.exportAction': 'ساختن فایل رمزدار',
  'dataTab.passphrase.cancel': 'انصراف',
  // ConfirmDialog.jsx, the app's own yes/no question that replaced native confirm() (2026-11-15).
  'confirmDialog.button.confirm': 'بله',
  'confirmDialog.button.cancel': 'انصراف',
  // Iranian help lines (src/crisisLines.js, 2026-11-15). UNREVIEWED crisis copy — see
  // the clinical-copy review list. The numbers are not in the strings; each is a tel: link beside them.
  'crisisLines.header.title': 'اگه توی ایرانی و همین الان کمک لازم داری',
  'crisisLines.desc.social': 'اورژانس اجتماعی بهزیستی؛ شبانه‌روزی، رایگان و محرمانه، برای خشونت توی خونه یا یه بحران فوری',
  'crisisLines.desc.counsel': 'صدای مشاور بهزیستی؛ مشاورهٔ تلفنی رایگان، لازم نیست بگی کی هستی',
  'crisisLines.desc.medical': 'اورژانس پزشکی',
  'crisisLines.desc.police': 'پلیس',
  'crisisLines.generic.line': 'اگه همین الان در خطری، با شمارهٔ اورژانس کشورت تماس بگیر.',
  'dataTab.wipe.title': 'پاک کردن داده‌ها',
  'dataTab.wipe.subtitle': 'همه‌چیز از این دستگاه پاک می‌شه',
  'dataTab.wipe.button': 'همهٔ داده‌هام رو پاک کن',
  'dataTab.wipe.desc': 'یه بار می‌زنی، یه بار تأیید می‌کنی و همه‌چیز از این دستگاه پاک می‌شه. برگشتی هم نداره.',
  'dataTab.wipe.confirm': 'همهٔ داده‌هات روی این دستگاه پاک می‌شه، حتی رمز قفل. برگشتی نداره. مطمئنی؟',
  'dataTab.importDrawer.title': 'وارد کردن داده‌ها',
  'dataTab.importDrawer.fromForeign': 'این فایل از {label} تبدیل شد. ',
  'dataTab.importDrawer.fileContains': 'این فایل {count} روز داده داره.',
  'dataTab.importDrawer.currentlyHave': ' الان {count} روز روی این دستگاه داری.',
  'dataTab.importDrawer.newerVersion': 'این فایل با نسخهٔ جدیدتری از دشتان ساخته شده و شاید بعضی چیزهاش توی این نسخه خونده نشه و از بین بره. بهتره اول دشتان رو به‌روز کنی.',
  'dataTab.importDrawer.periodsDetected': '{count} پریود پیدا شد. اون برنامه شدت خونریزی رو ثبت نمی‌کرد، پس همهٔ روزها «متوسط» وارد شدن؛ بعداً می‌تونی هر روز رو ویرایش کنی.',
  'dataTab.importDrawer.weightSkipped': '{count} مورد وزن وارد نشد (دشتان جایی برای ثبت وزن نداره).',
  'dataTab.importDrawer.malformedLines': '{count} خط از فایل خونده نشد.',
  'dataTab.importDrawer.unmapped': '{count} علامت رو نشناختیم (مثل «{tokens}»)؛ توی یادداشت همون روز نگهشون داشتیم تا چیزی گم نشه.',
  // Punctuation, not copy: what joins the unmapped tokens above, in this language.
  'dataTab.importDrawer.tokenSeparator': '، ',
  'dataTab.importDrawer.mergeButton': 'اضافه کن: {count} روز جدید میاد و داده‌های فعلیت می‌مونن',
  'dataTab.importDrawer.overlapNote': '{count} روز هم توی فایل هست، هم روی این دستگاه. اگه اضافه کنی، همونی که الان داری می‌مونه.',
  'dataTab.importDrawer.replaceButton': 'جایگزین کن: داده‌های فعلیت پاک می‌شن',
  'dataTab.importDrawer.replaceConfirm': 'همهٔ داده‌های فعلی این دستگاه پاک می‌شه و این فایل جاش رو می‌گیره. مطمئنی؟',
  'dataTab.importDrawer.cancelButton': 'انصراف',
  'dataTab.importDrawer.pingMerged': 'داده‌ها اضافه شد.',
  'dataTab.importDrawer.pingReplaced': 'داده‌ها جایگزین شد.',
  'dataTab.importDrawer.pingClinicalHint': 'داده‌هات برگشت. این فایل دما یا ترشحات هم داره؛ برای اینکه توی «ثبت سریع» هم بیان، «هدف ردیابی» رو توی «پروفایل من» عوض کن.',

  // deferredPanels.jsx — migrated 2026-08-24, §4B third row.
  'lockSettings.panel.eyebrow': 'قفل برنامه',
  'lockSettings.panel.desc': 'با قفل، دشتان موقع باز شدن رمز می‌خواد تا اگه گوشیت دست کسی افتاد، داده‌هات جلوی چشمش نباشه.',
  'lockSettings.panel.webLimit': 'این قفل داده‌ها رو رمزگذاری نمی‌کنه: کسی که دانش فنی داره و گوشی بازت دستشه، هنوز می‌تونه از حافظهٔ مرورگر بخوندشون.',
  'lockSettings.panel.enableButton': 'روشن کردن قفل',
  'lockSettings.panel.warningBox': '⚠ این رمز فقط روی همین دستگاه ذخیره می‌شه و {bold}. اگه فراموشش کنی، تنها راه باز کردن برنامه پاک کردن همهٔ داده‌هاست. رمزی انتخاب کن که یادت بمونه و جایی ننویسش که کس دیگه‌ای پیداش کنه.',
  'lockSettings.panel.warningBox.bold': 'قابل بازیابی نیست',
  'lockSettings.panel.newPinPlaceholder': 'رمز جدید (۴ تا ۱۲ رقم)',
  'lockSettings.panel.repeatPinPlaceholder': 'تکرار رمز',
  // Native only (Android, 2026-11-12): there the PIN is the key that opens her data (PinVault), so a longer
  // one is much harder to try exhaustively. Unreviewed.
  'lockSettings.panel.pinLengthHint': 'روی این گوشی، داده‌هات با همین رمز باز می‌شه. حدس زدن رمز ۶ رقمی یا بلندتر خیلی سخت‌تره.',
  'lockSettings.panel.saveButton': 'ذخیره',
  'lockSettings.panel.cancelButton': 'انصراف',
  'lockSettings.panel.activeStatus': '✓ قفل روشنه',
  'lockSettings.panel.turnOffButton': 'خاموش کردن',
  'lockSettings.panel.currentPinPlaceholder': 'رمز فعلی',
  'lockSettings.panel.confirmTurnOffButton': 'خاموش کن',
  'lockSettings.decoy.heading': 'حالت فریب',
  'lockSettings.decoy.desc': 'اگه با «رمز فریب» وارد بشی، دشتان تقویم و پریودهات رو عادی نشون می‌ده ولی {bold} رو پنهان می‌کنه. خود گزینهٔ «رمز فریب» هم از تنظیمات پنهان می‌شه تا کسی نفهمه این حالت روشنه. با رمز اصلی که وارد بشی، همه‌چیز مثل قبل برمی‌گرده.',
  'lockSettings.decoy.desc.bold': 'یادداشت‌ها، اطلاعات رابطهٔ جنسی، جواب‌های DRSP و یادداشت‌های درد',
  'lockSettings.decoy.deviceCopyNote': 'چیزی که با رمز فریب دیده می‌شه، از جمله پریودهات، یه نسخهٔ جدا روی گوشی داره که با کلید خود گوشی محافظت می‌شه، نه با رمز تو. برای خوندنش دسترسی ویژه به سیستم گوشی لازمه.',
  'lockSettings.decoy.newPinPlaceholder': 'رمز فریب (۴ تا ۱۲ رقم)',
  'lockSettings.decoy.repeatPinPlaceholder': 'تکرار رمز فریب',
  'lockSettings.decoy.pingSet': 'رمز فریب ذخیره شد.',
  'lockSettings.decoy.pingSameAsMain': 'رمز فریب باید با رمز اصلی فرق داشته باشه.',
  'lockSettings.decoy.setButton': 'گذاشتن رمز فریب',
  'lockSettings.decoy.activeLabel': 'رمز فریب روشنه',
  'lockSettings.decoy.confirmRemove': 'رمز فریب حذف بشه؟',
  'lockSettings.decoy.pingRemoved': 'رمز فریب حذف شد.',
  'lockSettings.decoy.removeButton': 'حذف رمز فریب',
  'lockSettings.ping.pinTooShort': 'رمز باید حداقل ۴ رقم باشه.',
  'lockSettings.ping.pinMismatch': 'دو تا رمز یکی نیستن.',
  'lockSettings.confirm.enable': 'مهم: اگه این رمز رو فراموش کنی، هیچ راهی برای باز کردن یا برگردوندن داده‌هات نیست و تنها راه، پاک کردن کامل برنامه‌ست. مطمئن شو که یادت می‌مونه. ادامه بدیم؟',
  'lockSettings.ping.enabled': 'قفل برنامه روشن شد.',
  'lockSettings.ping.wrongCurrentPin': 'رمز فعلی اشتباهه.',
  'lockSettings.ping.disabled': 'قفل برنامه خاموش شد.',
  'installRow.row.label': 'نصب برنامه',
  'installRow.row.installableDesc': 'سریع‌تر باز می‌شه و کامل آفلاین کار می‌کنه',
  'installRow.row.installButton': 'نصب',
  'installRow.row.iosSafariDesc': 'اضافه کردن دشتان به صفحهٔ اصلی گوشی',
  'installRow.row.iosSafariSteps': '۱. دکمهٔ {shareIcon} (اشتراک‌گذاری) رو از نوار پایین سافاری بزن  ۲. گزینهٔ {addToHome} رو انتخاب کن.',
  'installRow.row.iosSafariSteps.shareIcon': '□↑',
  'installRow.row.iosSafariSteps.addToHome': '«Add to Home Screen»',
  'installRow.row.iosOtherDesc': 'روی آیفون فقط با مرورگر Safari می‌شه نصبش کرد',
  'installRow.row.standardDesc': 'اگه مرورگرت پشتیبانی کنه، از منوی مرورگر (⋮ یا ⋯) گزینهٔ «Install App» یا «Add to Home Screen» رو بزن',
  'medicalBrief.fact.lastPeriod': 'آخرین پریود',
  'medicalBrief.fact.currentCycleDayLabel': 'روز سیکل فعلی',
  'medicalBrief.fact.currentCycleDayValue': '{days} روز',
  'medicalBrief.fact.cycleLength': 'طول سیکل',
  'medicalBrief.fact.cycleLengthValue': 'میانگین {avg} روز',
  'medicalBrief.fact.cycleLengthRangeSuffix': ' (بین {min} تا {max})',
  'medicalBrief.fact.periodLength': 'مدت خونریزی',
  'medicalBrief.fact.periodLengthValue': 'میانگین {avg} روز',
  'medicalBrief.fact.loggedCycles': 'سیکل‌های ثبت‌شده',
  'medicalBrief.year.factLoggedCycles': 'پریودهای ثبت‌شده در {year}',
  'medicalBrief.year.factAvgPeriodLength': 'میانگین طول پریود',
  'medicalBrief.year.factAvgCycleLength': 'میانگین طول سیکل',
  'medicalBrief.year.factFirstPeriod': 'اولین پریود سال',
  'medicalBrief.year.factLastPeriod': 'آخرین پریود سال',
  'medicalBrief.year.valueDaysOrDash': '{avg} روز',
  'medicalBrief.year.summary': 'در سال {year}، {count} پریود ثبت شده؛ میانگین طول پریود {avgLen} روز و میانگین طول سیکل {avgCl} روز. اولین پریود در {firstDate} و آخرین در {lastDate} ثبت شده است.',
  'phaseChip.label.menstrual': 'پریود',
  'phaseChip.label.follicular': 'فولیکولی',
  'phaseChip.label.pms': 'PMS',
  'phaseChip.label.luteal': 'لوتئال',
  'phaseChip.info.ariaLabel': 'توضیح فاز',
  // 2026-11-24 — her own usual premenstrual symptoms under the PMS explanation (Insights' «؟»).
  // Says what she LOGGED in past cycles, never what she will feel. Unreviewed: the clinical-copy review list.
  'phaseChip.usualSymptoms.line': 'توی سیکل‌های قبلت، این روزها بیشتر این‌ها رو ثبت کرده بودی: {symptoms}',
  'phaseChip.usualSymptoms.separator': '، ',
  'irregularCycleGuide.trigger.suffix': '(سیکلم نامنظمه؟)',
  'irregularCycleGuide.flagPoints.heading': 'بهتره پیگیری کنی اگه:',
  'cycleHistoryChart.svg.ariaLabel': 'تاریخچهٔ طول سیکل، میانگین {avg} روز',
  'cycleHistoryChart.bar.ariaLabel': 'سیکل {index}، {days} روز',
  'cycleHistoryChart.detail.dateRange': '{from} تا {to}',
  'cycleHistoryChart.detail.closeAriaLabel': 'بستن جزئیات سیکل',
  'cycleHistoryChart.detail.cycleLength': 'این سیکل {n} روز طول کشید',
  'cycleHistoryChart.detail.periodLength': '{n} روز خونریزی',
  'insights.skippedCycle.title': 'یه پریود جا افتاده؟',
  'insights.skippedCycle.text': 'سیکلی که {from} شروع شد {days} روز طول کشید؛ حدود {multiple} برابر سیکل‌های معمولت. تا وقتی جواب ندی، توی میانگین و نظم سیکل‌هات حسابش نمی‌کنیم.',
  'insights.skippedCycle.yes': 'آره، یه پریود رو ثبت نکردم',
  'insights.skippedCycle.yesHint': 'روز شروع اون پریود رو از تقویم ثبت کن تا این سیکل دو تا بشه.',
  'insights.skippedCycle.no': 'نه، واقعاً همین‌قدر طول کشید',
  'cycleHistoryChart.detail.lengthConfirmed': 'گفتی این سیکل واقعاً همین‌قدر طول کشیده.',
  'cycleHistoryChart.detail.undoLengthConfirmed': 'برگردون',
  'visitBrief.dialog.title': 'خلاصه برای ویزیت',
  'visitBrief.copy.header': 'خلاصه برای ویزیت، {date}',
  'visitBrief.copy.questionsHeader': 'سؤال‌های پیشنهادی:',
  'visitBrief.copy.evidence': '   بر اساس: {ev}',
  'visitBrief.panel.questionsHeading': 'سؤال‌های پیشنهادی',
  'visitBrief.panel.evidence': 'بر اساس: {ev}',
  'visitBrief.panel.defaultReportTabLabel': 'همین صفحه',
  'visitBrief.panel.pointerNote': 'جزئیات کامل (جدول سیکل‌ها، نمودار دما و ثبت روزانه) توی «گزارش پزشکی (PDF)» {reportTab} هست. این خلاصه فایلی روی گوشی ذخیره نمی‌کنه.',
  'visitBrief.actions.copyButton': 'کپی متن',
  'visitBrief.actions.closeButton': 'بستن',

  // drsp.jsx — migrated 2026-08-24, §4B fourth row. CLINICAL: this is the DRSP item-level catalog
  // REVIEWED AND ADOPTED 2026-08-02 (see AGENTS.md). Copy moved byte-identical, per-key, using the
  // labelKey/promptKey/glossKey catalog pattern symptoms.jsx already established — moving into a
  // key does NOT change review status; treat any future EDIT to these strings as reopening review,
  // same as before the move. DRSP_SCALE/DRSP_ITEMS/DRSP_DOMAIN_LABEL_KEYS keep the raw label/
  // prompt/gloss fields OUT entirely (not just deprecated) so a consumer can't silently read the
  // stale un-keyed string, same discipline as symptoms.jsx's catalogs.
  'drspScale.v1.label': 'اصلاً',
  'drspScale.v1.gloss': 'هیچ‌گونه علامتی نبود',
  'drspScale.v2.label': 'ناچیز',
  'drspScale.v2.gloss': 'خیلی کم و گذرا',
  'drspScale.v3.label': 'خفیف',
  'drspScale.v3.gloss': 'احساس می‌شد اما آزاردهنده نبود',
  'drspScale.v4.label': 'متوسط',
  'drspScale.v4.gloss': 'کاملاً حس می‌شد و کمی آزاردهنده بود',
  'drspScale.v5.label': 'شدید',
  'drspScale.v5.gloss': 'آزاردهنده بود و کارها را سخت کرد',
  'drspScale.v6.label': 'بسیار شدید',
  'drspScale.v6.gloss': 'غیرقابل تحمل بود',
  'drspDomain.label.depression': 'احساسات منفی',
  'drspDomain.label.anxiety': 'اضطراب',
  'drspDomain.label.mood_lability': 'نوسانات خلقی',
  'drspDomain.label.anger': 'خشم و تنش',
  'drspDomain.label.interest': 'علاقه و انگیزه',
  'drspDomain.label.concentration': 'تمرکز',
  'drspDomain.label.lethargy': 'انرژی و خستگی',
  'drspDomain.label.appetite': 'اشتها و تغذیه',
  'drspDomain.label.sleep': 'خواب',
  'drspDomain.label.overwhelm': 'احساس درماندگی',
  'drspDomain.label.physical': 'علائم جسمی',
  'drspItem.n1.label': 'احساس افسردگی',
  'drspItem.n1.prompt': 'امروز چقدر احساس افسردگی، غم یا ناشادی داشتی؟',
  'drspItem.n4.label': 'اضطراب و تنش',
  'drspItem.n4.prompt': 'امروز چقدر احساس اضطراب، تنش یا بی‌قراری داشتی؟',
  'drspItem.n5.label': 'نوسانات خلقی',
  'drspItem.n5.prompt': 'امروز چقدر نوسانات خلقی ناگهانی داشتی؟',
  'drspItem.n7.label': 'خشم و کلافگی',
  'drspItem.n7.prompt': 'امروز چقدر احساس خشم، تحریک‌پذیری یا کلافگی داشتی؟',
  'drspItem.n8.label': 'تنش‌های ارتباطی',
  'drspItem.n8.prompt': 'امروز چقدر در روابطت با دیگران تنش یا درگیری داشتی؟',
  'drspItem.n2.label': 'ناامیدی',
  'drspItem.n2.prompt': 'امروز چقدر احساس ناامیدی یا این داشتی که هیچ‌چیز تغییر نمی‌کنه؟',
  'drspItem.n3.label': 'احساس گناه',
  'drspItem.n3.prompt': 'امروز چقدر احساس گناه، بی‌ارزشی یا سرزنش خودت رو داشتی؟',
  'drspItem.n6.label': 'حساسیت به طرد شدن',
  'drspItem.n6.prompt': 'امروز چقدر نسبت به انتقاد یا طرد شدن از طرف دیگران حساس بودی؟',
  'drspItem.n16.label': 'احساس درماندگی',
  'drspItem.n16.prompt': 'امروز چقدر احساس می‌کردی که از پس کارها برنمیای یا همه‌چیز خارج از کنترلته؟',
  'drspItem.n17.label': 'از دست دادن کنترل',
  'drspItem.n17.prompt': 'امروز چقدر احساس می‌کردی که کنترل احساسات یا رفتارت رو از دست دادی؟',
  'drspItem.n9.label': 'کاهش علاقه',
  'drspItem.n9.prompt': 'امروز چقدر علاقه‌ات به کارهایی که معمولاً دوست داری کمتر شده بود؟',
  'drspItem.n10.label': 'مه‌مغزی',
  'drspItem.n10.prompt': 'امروز چقدر در تمرکز کردن، یادآوری یا تصمیم‌گیری مشکل داشتی؟',
  'drspItem.n11.label': 'خستگی و بی‌رمقی',
  'drspItem.n11.prompt': 'امروز چقدر احساس خستگی، بی‌حالی یا کمبود انرژی داشتی؟',
  'drspItem.n13.label': 'هوس غذایی',
  'drspItem.n13.prompt': 'امروز چقدر هوس غذاهای خاصی داشتی؟',
  'drspItem.n12.label': 'پرخوری',
  'drspItem.n12.prompt': 'امروز چقدر بیشتر از معمول غذا خوردی یا احساس می‌کردی که کنترلی روی خوردنت نداری؟',
  'drspItem.n15.label': 'بی‌خوابی',
  'drspItem.n15.prompt': 'دیشب/امروز چقدر در به خواب رفتن یا خوابیدن مشکل داشتی؟',
  'drspItem.n14.label': 'پرخوابی',
  'drspItem.n14.prompt': 'امروز چقدر بیشتر از معمول خوابیدی یا احساس می‌کردی که نمی‌تونی از جات بلند شی؟',
  'drspItem.n18.label': 'حساسیت سینه‌ها',
  'drspItem.n18.prompt': 'امروز چقدر سینه‌هات حساس یا دردناک بودن؟',
  'drspItem.n19.label': 'نفخ و تورم',
  'drspItem.n19.prompt': 'امروز چقدر احساس نفخ، تورم یا سنگینی شکم داشتی؟',
  'drspItem.n21.label': 'درد مفاصل یا عضلات',
  'drspItem.n21.prompt': 'امروز چقدر درد مفاصل یا عضلات داشتی؟',
  'drspItem.n20.label': 'سردرد',
  'drspItem.n20.prompt': 'امروز چقدر سردرد داشتی؟ (این سؤال اطلاعات کامل‌تری برای گزارش پزشکت فراهم می‌کنه.)',
  'drspItem.n22.label': 'تداخل شغلی/تحصیلی',
  'drspItem.n22.prompt': 'امروز این حالت‌ها چقدر در کار یا تحصیلت اختلال ایجاد کرد؟',
  'drspItem.n23.label': 'تداخل در سرگرمی‌ها',
  'drspItem.n23.prompt': 'امروز این حالت‌ها چقدر تو سرگرمی‌ها و فعالیت‌های روزمره‌ات اختلال ایجاد کرد؟',
  'drspItem.n24.label': 'تداخل در روابط',
  'drspItem.n24.prompt': 'امروز این حالت‌ها چقدر در روابطت با خانواده، دوستان یا شریک زندگیت اختلال ایجاد کرد؟',

  // Onboarding.jsx — migrated 2026-08-24, §4B fifth row.
  'onboarding.stepper.decreaseAriaLabel': 'کم کردن',
  'onboarding.stepper.increaseAriaLabel': 'زیاد کردن',
  'onboarding.contraceptionOption.shortActing': 'قرص، پچ یا حلقه',
  'onboarding.contraceptionOption.shortActingMenarche': 'قرص هورمونی، پچ یا حلقه',
  'onboarding.contraceptionOption.larc': 'آی‌یودی هورمونی یا ایمپلنت',
  'onboarding.contraceptionOption.injectable': 'آمپول سه‌ماهه (دپو)',
  'onboarding.contraceptionOption.copperIud': 'آی‌یودی مسی (بدون هورمون)',
  'onboarding.contraceptionOption.none': 'هیچ‌کدوم / ترجیح می‌دم نگم',
  'onboarding.lifeStage.title': 'به دشتان خوش اومدی.{br}الان توی کدوم مرحله‌ای؟',
  'onboarding.lifeStage.sub': 'با این جواب معلوم می‌شه بقیهٔ سؤال‌ها چی باشن؛ بعضی‌هاشون رو اصلاً ازت نمی‌پرسیم.',
  'onboarding.menarcheMonth.title': 'اولین پریودت تقریباً کِی بود؟',
  'onboarding.menarcheMonth.sub': 'لازم نیست دقیق باشه؛ ماه و سال تقریبی کافیه. این‌طوری دشتان می‌دونه چقدر از اولین پریودت گذشته و الان چی برای تو طبیعیه.',
  'onboarding.menarcheMonth.skip': 'یادم نیست، رد شو',
  'onboarding.postpartumDetails.title': 'زایمانت کِی بود؟',
  'onboarding.postpartumDetails.sub': 'خونریزی چند هفتهٔ اول، خونریزی پس از زایمان حساب می‌شه، نه شروع پریود.',
  'onboarding.contraception.title': 'الان از روش پیشگیری استفاده می‌کنی؟',
  'onboarding.contraception.sub': 'بعضی روش‌ها روی پریود و پیش‌بینی‌ها اثر می‌ذارن، برای همین می‌پرسیم.',
  'onboarding.contraception.titleMenarche': 'الان قرص یا داروی هورمونی مصرف می‌کنی؟',
  'onboarding.contraception.subMenarche': 'بعضی‌ها برای درد پریود، خونریزی زیاد یا جوش صورت داروی هورمونی مصرف می‌کنن. این روی پیش‌بینی‌ها اثر می‌ذاره، برای همین می‌پرسیم.',
  'onboarding.lastPeriod.title': 'آخرین پریودت کِی شروع شد؟',
  'onboarding.lastPeriod.sub': 'روز اول خونریزی رو انتخاب کن تا اولین پیش‌بینیت آماده بشه.',
  'onboarding.lastPeriod.jalaliToggle': 'شمسی',
  'onboarding.lastPeriod.gregorianToggle': 'میلادی',
  'onboarding.lastPeriod.skipButton': 'یادم نیست، بعداً ثبت می‌کنم',
  'onboarding.periodLength.title': 'پریودت معمولاً چند روز طول می‌کشه؟',
  'onboarding.periodLength.sub': 'این‌طوری روزهای پریودت رو دقیق‌تر نشون می‌دیم. اگه مطمئن نیستی، رد شو.',
  'onboarding.periodLength.skip': 'نمی‌دونم، رد شو',
  'onboarding.cycleLength.title': 'فاصلهٔ دو پریودت معمولاً چند روزه؟',
  'onboarding.cycleLength.sub': 'از روز اول یه پریود تا روز اول پریود بعدی. اگه نمی‌دونی اشکالی نداره؛ دشتان بعد از چند ماه خودش حسابش می‌کنه.',
  'onboarding.cycleLength.knowTitle': 'تقریباً می‌دونم',
  'onboarding.cycleLength.knowSub': 'عدد رو پایین تنظیم کن.',
  'onboarding.cycleLength.irregularTitle': 'خیلی کم و زیاد می‌شه',
  'onboarding.cycleLength.irregularSub': 'پیش‌بینی‌ها محتاطانه‌تر می‌شن و به‌جای یه روز، یه بازه نشون می‌دن.',
  'onboarding.cycleLength.unknownTitle': 'نمی‌دونم',
  'onboarding.cycleLength.unknownSub': 'دشتان تا وقتی مطمئن نشده، عدد قطعی نشون نمی‌ده.',
  'onboarding.intent.title': 'چی برات مهمه؟',
  'onboarding.intent.sub': 'هر چند تا که خواستی انتخاب کن. با این جواب‌ها دشتان می‌فهمه چی رو جلوی چشمت بذاره و چی رو کنار.',
  'onboarding.preventGate.title': 'قبل از اینکه ادامه بدیم',
  'onboarding.preventGate.famWarning': 'حالت «پیشگیری» بر پایهٔ آگاهی از باروری (FAM) کار می‌کنه و یه روش ضدبارداری قطعی و صددرصدی نیست. این روش ذاتاً خطا داره و، مخصوصاً اگه سیکل‌هات نامنظم باشه، به‌تنهایی قابل‌اعتماد نیست. برای پیشگیری مطمئن باید با پزشک مشورت کنی و کنارش از یه روش پزشکی هم استفاده کنی.',
  'onboarding.preventGate.question': 'می‌خوای دشتان روزهای پرخطر رو بهت نشون بده؟',
  'onboarding.preventGate.confirmTitle': 'آره، می‌خوام دشتان روزهای پرخطر رو نشونم بده',
  'onboarding.preventGate.declineTitle': 'نه، فعلاً نه',
  'onboarding.preventGate.declineSub': 'بقیهٔ امکانات (خونریزی، علائم) مثل قبل فعال می‌مونن.',
  'onboarding.effort.sub': 'برای اینکه دشتان بتونه روز تخمک‌گذاری رو واقعاً تشخیص بده، نه اینکه فقط از روی تقویم حدس بزنه، باید هر روز صبح قبل از بلند شدن از تخت دمای بدنت رو ثبت کنی.',
  'onboarding.effort.precautionBox': '{bold} اگه توی روزهای حساس چیزی ثبت نکنی، دشتان برای احتیاط اون روزها رو «باروری تأییدنشده» علامت می‌زنه.',
  'onboarding.effort.precautionBox.bold': 'برای احتیاط:',
  'onboarding.effort.infoTitle': 'ثبت روزانهٔ دما و ترشحات',
  'onboarding.effort.infoNote': 'دشتان هر روز توی «ثبت سریع» تقویم دما و ترشحات رو ازت می‌پرسه. اگه یه روز ثبت نکردی اشکالی نداره؛ وقتی داده برای تشخیص کم باشه، خودش بهت می‌گه.',
  'onboarding.effort.hormonalTitle': 'لازم نیست هر روز دما ثبت کنی',
  'onboarding.effort.hormonalNote': 'با روش پیشگیری‌ای که انتخاب کردی، دشتان از دما و ترشحات برای پیدا کردن تخمک‌گذاری استفاده نمی‌کنه، پس هر روز ازت نمی‌خوادشون. هر وقت این روش رو کنار گذاشتی، توی تنظیمات ← «پروفایل من» ثبتش کن تا دوباره پیشنهاد بشن.',
  'onboarding.mrsOffer.title': 'یه چیز دیگه که شاید به کارت بیاد',
  'onboarding.mrsOffer.sub': 'دشتان یه پرسش‌نامهٔ کوتاه و استاندارد (MRS) داره که می‌تونی هر چند وقت یه بار پرش کنی و ببینی شدت علائمت با گذشت زمان چه تغییری کرده. روزانه نیست و هیچ‌وقت ازت نمی‌خوایمش.',
  'onboarding.mrsOffer.note': 'هر وقت خواستی: تنظیمات ← «پروفایل من» ← «پرسش‌نامهٔ علائم یائسگی (MRS)».',
  'onboarding.footer.startButton': 'شروع کنیم ←',
  'onboarding.footer.nextButton': 'بعدی ←',
  'onboarding.footer.note': 'بعداً می‌تونی از تنظیمات عوضش کنی.',
  'onboarding.footer.backButton': '→ برگرد',

  // profileControls.js — migrated 2026-08-24, §4B sixth row. LIFE_STAGE_OPTIONS/INTENT_OPTIONS
  // converted to the labelKey/subKey catalog pattern (symptoms.jsx/drsp.jsx precedent). Consumed
  // by Onboarding.jsx (o.labelKey/o.subKey) and ProfileSettings.jsx (title only, sub never
  // rendered there). Moved verbatim.
  'lifeStageOption.menarche.label': 'کمتر از سه سال از اولین پریودم می‌گذره',
  'lifeStageOption.menarche.sub': 'توی سال‌های اول، نامنظم بودن سیکل‌ها کاملاً طبیعیه.',
  'lifeStageOption.pregnant.label': 'باردارم',
  'lifeStageOption.pregnant.sub': 'پیش‌بینی سیکل تا بعد از زایمان متوقف می‌شه.',
  'lifeStageOption.postpartum.label': 'به‌تازگی زایمان کردم',
  'lifeStageOption.postpartum.sub': 'پیش‌بینی‌ها تا چند پریود بعد از برگشتن پریودت متوقف می‌مونن.',
  'lifeStageOption.perimenopause.label': 'فکر می‌کنم نزدیک یائسگی‌ام',
  'lifeStageOption.perimenopause.sub': 'نامنظم شدن توی این دوره عادیه.',
  'lifeStageOption.reproductive.label': 'هیچ‌کدوم از این‌ها',
  'lifeStageOption.undisclosed.label': 'ترجیح می‌دم نگم',
  'lifeStageOption.undisclosed.sub': 'هیچ بخشی از برنامه برات بسته نمی‌شه.',

  'intentOption.literacy.label': 'فقط می‌خوام بدنم رو بشناسم',
  'intentOption.literacy.sub': 'همین که بدونم کِی چی اتفاق می‌افته برام کافیه.',
  'intentOption.symptoms.label': 'علائم قبل از پریود اذیتم می‌کنه',
  'intentOption.symptoms.sub': 'بخش «علائم و درد» توی ثبت هر روز جلوتر میاد و یه فرم روزانه برای علائم قبل از پریود (DRSP) برات روشن می‌شه.',
  'intentOption.symptoms.subNoDrsp': 'بخش «علائم و درد» توی ثبت هر روز جلوتر میاد.',
  'intentOption.avoid.label': 'می‌خوام روزهای پرخطر بارداری رو بشناسم',
  'intentOption.avoid.sub': 'بعدش یه سؤال مهم دربارهٔ ایمنی ازت می‌پرسیم.',
  'intentOption.conceive.label': 'می‌خوام باردار بشم',
  'intentOption.conceive.sub': 'روی پیدا کردن روز تخمک‌گذاری تمرکز می‌کنیم.',
  'intentOption.bleeding.label': 'خونریزیم زیاد یا نگران‌کننده‌ست',
  'intentOption.bleeding.sub': 'شمارش پد و لخته توی روزهای پریود اضافه می‌شه.',
  'intentOption.patterns.label': 'می‌خوام بدونم علائمم الگو دارن یا نه',
  'intentOption.patterns.sub': 'یه فرم روزانه (DRSP) برات روشن می‌شه تا بعد از دو سیکل معلوم بشه علائمت الگو دارن یا نه.',
  'intentOption.clinical.label': 'پیگیری پزشکی یا آزمایش دارم',
  'intentOption.clinical.sub': 'توی ثبت هر روز، بخش‌های «دما و تخمک‌گذاری» و «خونریزی» جلوتر میان.',
  'intentOption.undecided.label': 'هنوز مطمئن نیستم',
  'intentOption.undecided.sub': 'بعد از چند سیکل دوباره ازت می‌پرسیم.',

  'trackingGoal.label.track': 'شناخت بدن',
  'trackingGoal.label.prevent': 'پیشگیری',
  'trackingGoal.label.conceive': 'بارداری',

  // feed.js — migrated 2026-08-24, §4B seventh row. Resolved via t() at call time, not a
  // labelKey catalog — see that file's own header comment. Moved verbatim; the alert items are
  // clinically reviewed (2026-07-04/05), the blood-color education is clinically reviewed
  // (2026-07-04) — both unchanged by this move, per AGENTS.md's standing policy.
  'feed.phaseTitle.menstrual': 'روزهای پریود',
  'feed.phaseTitle.follicular': 'فاز فولیکولی',
  'feed.phaseTitle.luteal': 'فاز لوتئال',
  'feed.phaseTitle.pms': 'روزهای پیش از پریود',

  'feed.phaseTip.menstrual.0': 'توی روزهای پریود، غذاهای آهن‌دار رو کنار غلات کامل بخور؛ هم آهن از دست‌رفته رو جبران می‌کنه، هم انرژیت یکنواخت‌تر می‌مونه.',
  'feed.phaseTip.menstrual.1': 'ورزش سبک مثل پیاده‌روی ممکنه به کم شدن گرفتگی کمک کنه.',
  'feed.phaseTip.menstrual.2': 'اگه این روزها خسته‌ای، بیشتر استراحت کن.',
  'feed.phaseTip.follicular.0': 'اگه این روزها انرژیت بالاست، وقت خوبیه برای یه تمرین سخت‌تر. البته پژوهش‌ها می‌گن فاز سیکل اثر زیادی روی عملکرد نداره؛ ملاک حال خودته.',
  'feed.phaseTip.follicular.1': 'بعضی‌ها بعد از پریود کمتر هوس خوراکی می‌کنن و بهتر تمرکز می‌کنن؛ اگه تو هم این‌طوری، کارهای فکری سنگین رو بذار برای همین روزها.',
  'feed.phaseTip.follicular.2': 'اگه توی وعده‌های اصلی به اندازهٔ کافی فیبر و پروتئین بخوری، انرژیت توی روز یکنواخت‌تر می‌مونه.',
  'feed.phaseTip.luteal.0': 'بعضی‌ها بعد از تخمک‌گذاری، بعدازظهرها بیشتر خسته می‌شن؛ یه پیاده‌روی کوتاه یا یه میان‌وعدهٔ پرپروتئین می‌تونه کمک کنه.',
  'feed.phaseTip.luteal.1': 'نون و برنج و شیرینی رو با پروتئین یا چربی سالم بخور تا قند آروم‌تر جذب بشه و انرژیت پایدار بمونه.',
  'feed.phaseTip.luteal.2': 'بعد از تخمک‌گذاری خیلی‌ها گرسنه‌ترن و این طبیعیه. غلات کامل مثل جو دوسر، بیشتر از قندهای ساده سیر نگهت می‌دارن.',
  'feed.phaseTip.pms.0': 'هوس شیرینی قبل از پریود شایعه؛ خودت رو سرزنش نکن. اگه خواستی، شکلات تلخ یا خوراکی‌های منیزیم‌دار رو امتحان کن.',
  'feed.phaseTip.pms.1': 'بعضی‌ها وقتی این روزها کافئین و شکر رو کم می‌کنن، نوسان خلق کمتری حس می‌کنن؛ البته شواهدش محدوده.',
  'feed.phaseTip.pms.2': 'ورزش ملایم یا حرکات کششی می‌تونه خستگی قبل از پریود رو کم کنه و حالت رو بهتر کنه.',

  'feed.nudge.insomnia.title': 'خواب بهتر برای امشب',
  'feed.nudge.insomnia.text': 'دیروز بی‌خوابی ثبت کردی. اگه بعد از ساعت ۱۴ کمتر کافئین بخوری و قبل از خواب یه کار آروم انجام بدی، شاید امشب بهتر بخوابی.',
  'feed.nudge.cognitiveLoad.title': 'امروز رو سبک‌تر بگیر',
  'feed.nudge.cognitiveLoad.text': 'اگه امروز مضطربی، یه پیاده‌روی سبک کمک می‌کنه؛ اگه می‌تونی، تصمیم‌های سنگین رو بذار برای یه روز دیگه.',
  'feed.nudge.physicalFriction.title': 'برای گرفتگی',
  'feed.nudge.physicalFriction.text': 'گرفتگی ثبت کردی. ورزش سبک یا گرما ممکنه درد پریود رو کمتر کنه.',
  'feed.nudge.bbtAction.title': 'ثبت دمای پایه',
  'feed.nudge.bbtAction.text': 'برای دقت بیشتر، دمای پایه‌ت (BBT) رو امروز قبل از بلند شدن از تخت ثبت کن.',
  'feed.bloodColor.period.title': 'رنگ خون توی روزهای پریود',
  'feed.bloodColor.period.text': 'رنگ خون توی روزهای پریود عوض می‌شه و این کاملاً طبیعیه. خون قرمز روشن یعنی خونریزی تازه و جریان سریع‌تر، و بیشتر روزهای اول دیده می‌شه.',
  'feed.bloodColor.spotting.title': 'رنگ خون توی لکه‌بینی',
  'feed.bloodColor.spotting.text': 'خون قهوه‌ای یا تیره معمولاً خونیه که کندتر از رحم خارج شده و کمی اکسید شده؛ برای همین توی لکه‌بینی وسط سیکل یا اول و آخر پریود، بیشتر از قرمز روشن دیده می‌شه.',

  'feed.dailyQuote.title': 'پیام روزانه',

  'feed.alert.missingData.title': 'دما یا ترشحات ثبت نشده',
  'feed.alert.missingData.text': 'چون دمای پایه (BBT) یا ترشحات رو ثبت نکردی، دشتان تا وقتی تخمک‌گذاری تأیید نشه، روزهای باروری رو «پرخطر» حساب می‌کنه. هر وقت تونستی، ثبت رو ادامه بده.',
  'feed.alert.periodAlert.title.today': 'پریودت احتمالاً امروز شروع می‌شه',
  'feed.alert.periodAlert.title.tomorrow': 'پریودت احتمالاً فردا شروع می‌شه',
  'feed.alert.periodAlert.title.inDays': 'پریودت احتمالاً {days} روز دیگه شروع می‌شه',
  'feed.alert.periodAlert.text': 'این پیش‌بینی از تخمک‌گذاری تأییدشده‌ت (جهش دمای BBT) حساب شده، نه از میانگین تقویمی.',
  // In-app mirror of notifications.js's personalized period_alert push (added 2026-09-02) — same
  // personalizedPhaseSymptom() gate (>=3 cycles of a 'premenstrual'-pattern symptom), same
  // symptom.tip.* content, appended as a trailing complete sentence (own leading space, same idiom
  // as feed.alert.preventWarning.text.irregularSuffix just below) rather than glued mid-sentence.
  'feed.alert.periodAlert.text.personalizedSuffix': ' توی سیکل‌های قبلیت، این روزها معمولاً {symptom} داشتی. {tip}',
  'feed.alert.pmsAlert.title': 'احتمالاً توی روزهای PMS هستی',
  'feed.alert.pmsAlert.text': '{days} روز تا پریود. خیلی‌ها این روزها نوسان خلق یا علائم جسمی دارن؛ اگه تو هم داری، از همین روزهاست.',
  'feed.alert.pmsAlert.text.personalizedSuffix': ' توی سیکل‌های قبلیت، این روزها معمولاً {symptom} داشتی. {tip}',
  'feed.alert.preventWarning.title': 'یادت باشه: این روش پیشگیری قطعی نیست',
  'feed.alert.preventWarning.text': 'روش آگاهی از باروری احتمال شکست داره و جای روش‌های پزشکی پیشگیری رو نمی‌گیره',
  'feed.alert.preventWarning.text.suffix': '.',
  'feed.alert.preventWarning.text.irregularSuffix': '. چون سیکلت نامنظمه، روزهای باروری رو نمی‌شه درست پیش‌بینی کرد و خطرش بیشتره.',
  'feed.alert.possiblePregnancy.title': 'دمای پایه‌ت بالا مونده',
  'feed.alert.possiblePregnancy.text': '{days} روزه که دمای بدنت بعد از تخمک‌گذاری بالا مونده و هنوز پریود نشدی. این می‌تونه نشونهٔ بارداری باشه؛ بهتره یه تست بارداری بدی.',
  'feed.alert.possiblePregnancy.actionLabel': 'ثبت وضعیت بارداری',
  'feed.alert.possiblePregnancy.warningSuffix': 'اگه درد شدید یا یک‌طرفهٔ شکم، خونریزی یا سرگیجه هم داری، همین امروز به پزشک مراجعه کن.',
  'feed.alert.unusuallyLongCycle.title': 'این سیکل خیلی طولانی شده',
  // UNREVIEWED (2026-12-22): the clinical-copy review list. Never names menopause or cancer.
  'feed.alert.bleedAfterLongGap.title': 'خونریزی بعد از یه فاصلهٔ طولانی',
  'feed.alert.bleedAfterLongGap.text': 'بیشتر از یک سال بود که خونریزی ثبت نکرده بودی. خونریزی بعد از این‌قدر فاصله رو باید پزشک ببینه، حتی اگه کم باشه. بیشتر علت‌هاش جدی نیستن. فعلاً تاریخ پریود بعدی رو حدس نمی‌زنیم.',
  'feed.alert.bleedAfterLongGap.textAsk': 'بین این خونریزی و قبلی که ثبت کردی بیشتر از یک سال فاصله‌ست. توی این مدت پریود شدی و ثبت نکردی؟ اگه آره، کاری لازم نیست. اگه واقعاً خونریزی نداشتی، این یکی رو باید پزشک ببینه، حتی اگه کم باشه. بیشتر علت‌هاش جدی نیستن.',
  'feed.alert.noPeriodLong.text': '‏{days} روز از آخرین پریودت گذشته. وقتی پریود سه ماه قطع بشه (یا شش ماه، اگه از قبل نامنظم بوده)، ارزش داره پیش پزشک بری، حتی اگه تست بارداری منفیه. علت‌هاش معمولاً قابل‌درمانن. اگه احتمال بارداری هست، اول تست بده.',
  'feed.alert.noPeriodAsk.title': 'مدتیه پریودی ثبت نکردی',
  'feed.alert.noPeriodAsk.text': 'آخرین پریودی که ثبت کردی مال بیشتر از سه ماه پیشه. اگه توی این مدت پریود شدی، روز اولش رو توی تقویم ثبت کن. اگه واقعاً پریود نشدی، ارزش داره پیش پزشک بری، حتی اگه تست بارداری منفی باشه؛ علت‌هاش معمولاً قابل‌درمانن. اگه احتمال بارداری هست، اول تست بده.',
  'feed.alert.emergencyPillLate.title': 'بعد از قرص اورژانسی، پریودت دیر کرده',
  'feed.alert.emergencyPillLate.text': 'قرص اورژانسی می‌تونه پریود رو چند روز عقب بندازه. ولی الان بیشتر از یک هفته دیر شده، پس یه تست بارداری خونگی بده. اگه مثبت بود، توی تنظیمات ثبتش کن.',
  'feed.alert.missedDoseNoBleed.title': 'یه نوبت پیشگیری یادت رفته و هنوز خونریزی ثبت نکردی',
  'feed.alert.missedDoseNoBleed.text': 'با روش هورمونی، کم شدن یا نیومدن خونریزی می‌تونه طبیعی باشه. ولی چون یه نوبتش رو فراموش کردی، اگه رابطهٔ جنسی داشتی یه تست بارداری بده؛ جواب تست از ۳ هفته بعد از رابطه قابل‌اعتماده. اگه خونریزی داشتی و ثبت نکردی، توی تقویم اضافه‌ش کن.',
  'feed.alert.noPeriodLong.title': 'مدت زیادیه پریود نشدی',
  'feed.alert.unusuallyLongCycle.text': 'این سیکل از همهٔ سیکل‌هایی که ثبت کردی طولانی‌تر شده و هنوز پریود نشدی. می‌تونه دلیل‌های مختلفی داشته باشه. اگه احتمال بارداری هست، یه تست بارداری خونگی بده؛ اگه مثبت بود، توی تنظیمات ثبتش کن تا پیش‌بینی‌ها درست بشن.',
  'feed.alert.unusuallyLongCycle.actionLabel': 'ثبت وضعیت بارداری',
  // Perimenopause, under three periods logged, period late (engine.js perimenopausePregnancyNoteFor,
  // 2026-11-15, a deliberate product decision). UNREVIEWED clinical copy — the clinical-copy review list.
  'feed.alert.periPregnancyTest.title': 'پریودت دیر کرده',
  'feed.alert.periPregnancyTest.text': 'توی سال‌های نزدیک یائسگی، نامنظم شدن و دیر اومدن پریود خیلی شایعه و معمولاً نگران‌کننده نیست. ولی بارداری هنوز ممکنه: اگه ۵۰ سال یا بیشتر داری، تا وقتی ۱۲ ماه پشت سر هم پریود نشده باشی؛ و اگه زیر ۵۰ سالی، تا وقتی ۲ سال پشت سر هم پریود نشده باشی. برای همین اگه رابطهٔ جنسی داشتی، بهتره یه تست بارداری خونگی بدی. اگه مثبت بود، توی تنظیمات ثبتش کن.',
  // IUD + pregnancy-signal escalation (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED,
  // and the single most direction-sensitive string in this file.
  //
  // ⚠️ IT MUST NOT SAY OR IMPLY THAT AN IUD RAISES THE RISK OF ECTOPIC PREGNANCY. It does not:
  // IUD use shows no increased absolute risk vs non-pregnant controls (pooled OR 1.06,
  // 95% CI 0.91-1.24) and is protective overall. What is elevated is CONDITIONAL — among the few
  // pregnancies that happen with a device in place, a higher proportion are extrauterine. The
  // sentence therefore conditions on "if you are pregnant" and asks for prompt CHECKING; it makes
  // no risk claim about the device itself. A rewrite that drops the «اگر» framing turns a correct
  // statement into a harmful and very common misconception. See engine.js's pregnancySignalWithIud
  // comment and docs/MENSTRUAL_SCIENCE_REFERENCES.md's IUD/ectopic addendum.
  //
  // It also must not induce panic: the great majority of these will be a false alarm, and the
  // clause saying so is not padding — it is what keeps the message proportionate.
  'feed.alert.iudPregnancy.suffix': 'چون آی‌یودی داری، بهتره این بار زودتر بررسی کنی: اگه باردار باشی، بارداری با آی‌یودی رو باید پزشک زودتر ببینه. خود آی‌یودی خطر بارداری خارج‌رحمی رو بالا نمی‌بره؛ فقط اگه بارداری اتفاق بیفته، زود دیده شدنش مهمه. به احتمال زیاد چیزی نیست، ولی این یکی رو عقب ننداز.',
  'feed.alert.lowAdherence.title': 'برای پیش‌بینی دقیق‌تر، منظم‌تر دما بگیر',
  'feed.alert.lowAdherence.text': 'توی این سیکل فقط {days} روز دمای پایه ثبت شده. تخمک‌گذاری وقتی تأیید می‌شه که چند روز پشت سر هم دما داشته باشیم؛ بهتره هر روز صبح، سر یه ساعت ثابت و قبل از بلند شدن از تخت، دما رو ثبت کنی.',
  'feed.alert.contraception.title': 'فعلاً تخمک‌گذاری رو تشخیص نمی‌دیم',
  'feed.alert.contraception.text': 'چون توی این سیکل پیشگیری هورمونی ثبت کردی، نمی‌شه به جهش دما تکیه کرد. پیش‌بینی فقط از روی تقویمه و دقتش محدوده.',
  'feed.alert.predictionPending.title': 'تخمک‌گذاری هنوز تأیید نشده',
  'feed.alert.predictionPending.text': 'تا وقتی جهش دما (BBT) تخمک‌گذاری رو تأیید نکنه، نمی‌شه تاریخ دقیق پریود رو گفت؛ مثبت شدن تست LH یا ترشحات شبیه سفیدهٔ تخم‌مرغ به‌تنهایی کافی نیست. زودترین تاریخ ممکن حدود {date} به بعده. تا اون موقع، هر روز صبح دما و ترشحات رو ثبت کن.',
  'feed.alert.highlyIrregular.developmental.title': 'نامنظم بودن فعلاً طبیعیه',
  'feed.alert.highlyIrregular.developmental.text': 'سیکلت هنوز نامنظمه و چون پریودت تازه شروع شده، این کاملاً عادیه؛ بدنت داره ریتمش رو پیدا می‌کنه و این چند سال طول می‌کشه. لازم نیست نگران باشی. دشتان فعلاً با احتیاط پیش‌بینی می‌کنه تا سیکل‌های بیشتری ازت یاد بگیره. اگه چیزی اذیتت کرد یا سؤالی داشتی، همیشه می‌تونی با یه بزرگ‌تر مطمئن یا پزشک حرف بزنی.',
  'feed.alert.highlyIrregular.title': 'سیکل‌هات خیلی نامنظمه',
  'feed.alert.highlyIrregular.text': 'طول سیکل‌هات خیلی با هم فرق داره. اگه همین‌طور ادامه پیدا کرد، بهتره با پزشک مشورت کنی.',
  'feed.alert.doctorVisit.title': 'شاید وقت معاینهٔ سالانه‌ست',
  'feed.alert.doctorVisit.actionLabel': 'دیدن گزارش',
  'feed.alert.doctorVisit.text': 'بیشتر از یک سال از آخرین ویزیتی که ثبت کردی گذشته. سالی یه بار رفتن پیش پزشک برای مرور سلامتت، غربالگری‌هایی که وقتشون رسیده و سؤال‌هات توصیهٔ رایجیه؛ معاینهٔ داخلی لگن همیشه لازم نیست و به شرایطت بستگی داره. اگه خواستی، یه وقت بگیر. (ویزیت جدید رو توی «داده‌ها» ثبت کن.)',
  'feed.alert.fertileAlert.title': 'توی روزهای باروری هستی',
  'feed.alert.fertileAlert.text': 'روزهای باروریت شروع شده؛ احتمال بارداری توی چند روز آینده از بقیهٔ سیکل بیشتره.',
  'feed.alert.fertileAlert.textOnPeriod': 'روزهای باروریت از امروز شروع شده، با اینکه پریودی. وقتی سیکل‌هات کوتاهه، رابطه توی روزهای پریود هم ممکنه به بارداری برسه.',
  'feed.alert.fertileAlert.textIrregular': 'طول سیکل‌هات خیلی با هم فرق داره، برای همین تقویم به‌تنهایی نمی‌تونه این بازه رو کوتاه‌تر کنه و همهٔ این روزها باروری حساب می‌شن. اگه دمای صبحت رو ثبت کنی، دشتان بعد از تأیید تخمک‌گذاری بازه رو زودتر می‌بنده.',
  'feed.alert.fertileAlert.textIrregularLogging': 'طول سیکل‌هات خیلی با هم فرق داره، برای همین تقویم به‌تنهایی نمی‌تونه این بازه رو کوتاه‌تر کنه و همهٔ این روزها باروری حساب می‌شن. ثبت دمای صبحت رو ادامه بده؛ دشتان بعد از تأیید تخمک‌گذاری بازه رو می‌بنده.',
  'feed.alert.fertileUnconfirmed.title': 'باروری هنوز تأیید نشده',
  'feed.alert.fertileUnconfirmed.text': 'نشونه‌های باروری ثبت کردی ولی دمای پایه هنوز تخمک‌گذاری رو تأیید نکرده، برای همین دشتان امروز رو هنوز «پرخطر» حساب می‌کنه. اگه دمای صبح رو ثبت کنی، زودتر معلوم می‌شه.',
  // The same card for a calendar window held open until a temperature shift (2026-11-15): no signs were
  // logged, so the first clause goes. UNREVIEWED; the 2026-10-08 constraint applies.
  'feed.alert.fertileUnconfirmed.textNoSigns': 'دمای پایه هنوز تخمک‌گذاری رو تأیید نکرده، برای همین دشتان امروز رو هنوز «پرخطر» حساب می‌کنه. اگه دمای صبح رو ثبت کنی، زودتر معلوم می‌شه.',
  'feed.alert.dailyLogAlert.title': 'امروز چطور بود؟',
  'feed.alert.dailyLogAlert.text': 'هنوز برای امروز چیزی ثبت نکردی. اگه خواستی، ثبتش کن تا پیش‌بینی‌ها دقیق بمونن.',
  'feed.alert.backupNudgeAlert.title': 'یه پشتیبان بگیر',
  'feed.alert.backupNudgeAlert.text.never': 'هنوز هیچ فایل پشتیبانی نگرفتی. یه فایل بگیر تا اگه گوشیت عوض شد یا داده‌ها پاک شد، چیزی از دست نره.',
  'feed.alert.backupNudgeAlert.text.stale': '{days} روز از آخرین پشتیبانت گذشته. یه فایل تازه بگیر تا اگه گوشیت عوض شد یا داده‌ها پاک شد، چیزی از دست نره.',
  'feed.alert.backupNudgeAlert.actionLabel': 'گرفتن پشتیبان',

  // profileControls.js's profileProposals() — migrated 2026-08-24, together with feed.js (both
  // build the same NotifCenter-shaped {title,text,actionLabel} items, per the deferral note in
  // that file's own §4B sixth-row entry). Each body must stay phrased as a QUESTION — see
  // AGENTS.md's standing note on this: a statement here would be the silent adaptation §10
  // explicitly rejects.
  'profileProposal.profileMissing.title': 'دشتان هنوز چیزی دربارهٔ تو نمی‌دونه',
  'profileProposal.profileMissing.text': 'قبل از اینکه سؤال‌های پروفایل اضافه بشه از برنامه استفاده می‌کردی؛ برای همین دشتان فعلاً از تنظیمات قبلیت حدس می‌زنه چی نشونت بده. می‌خوای به چند تا سؤال کوتاه جواب بدی تا «ثبت سریع» و ترتیب بخش‌ها همونی بشه که خودت می‌خوای؟',
  'profileProposal.profileMissing.actionLabel': 'کامل کردن پروفایل',
  'profileProposal.driftPregnant.title': 'هنوز بارداری؟',
  'profileProposal.driftPregnant.text': 'حدود ده ماهه که وضعیتت بارداریه و توی این مدت پیش‌بینی سیکل متوقف بوده. اگه زایمان کردی، تاریخش رو ثبت کن تا دشتان سیکل‌های جدیدت رو از اول دنبال کنه.',
  'profileProposal.driftPregnant.actionLabel': 'به‌روز کردن وضعیت',
  'profileProposal.driftPostpartum.title': 'یک سال از زایمانت گذشته',
  'profileProposal.driftPostpartum.text': 'می‌خوای پروفایلت به حالت عادی برگرده؟ با داده‌هات کاری نداره؛ فقط معلوم می‌کنه دشتان چی رو جلوی چشمت بذاره.',
  'profileProposal.driftPostpartum.actionLabel': 'به‌روز کردن پروفایل',
  'profileProposal.driftStageEnded.title': 'وضعیتت عوض شده؟',
  'profileProposal.driftStageEnded.text': 'پروفایلت هنوز «{stage}» رو نشون می‌ده، ولی این وضعیت دیگه توی دشتان ثبت نیست. می‌خوای به‌روزش کنی؟ با داده‌هات کاری نداره؛ فقط معلوم می‌کنه دشتان چی رو جلوی چشمت بذاره.',
  'profileProposal.driftStageEnded.actionLabel': 'به‌روز کردن پروفایل',
  'profileProposal.driftMenarche.title': 'این مرحله هنوز برات درسته؟',
  'profileProposal.driftMenarche.text': 'پروفایلت هنوز «{stage}» رو نشون می‌ده، ولی از اون موقع بیشتر از سه سال گذشته. اگه دیگه درست نیست، می‌تونی عوضش کنی. با داده‌هات کاری نداره؛ فقط معلوم می‌کنه دشتان چی رو جلوی چشمت بذاره.',
  'profileProposal.driftMenarche.actionLabel': 'به‌روز کردن پروفایل',
  'profileProposal.driftUndecided.title': 'حالا که چند سیکل گذشته، بگو چی برات مهمه',
  'profileProposal.driftUndecided.text': 'وقتی شروع کردی، هنوز مطمئن نبودی از دشتان چی می‌خوای. حالا چیزی هست که برات مهم شده باشه؟ بگو تا برنامه رو دور همون بچینیم.',
  'profileProposal.driftUndecided.actionLabel': 'انتخاب اولویت‌ها',
  'profileProposal.driftSymptoms.title': 'انگار علائمت الگو دارن',
  'profileProposal.driftSymptoms.text': 'توی سیکل‌های اخیر، چند تا علامت قبل از پریودت تکرار شده، ولی نگفته بودی این برات مهمه. می‌خوای توی «ثبت سریع» بیاریمشون؟',
  'profileProposal.driftSymptoms.actionLabel': 'بله، نشونم بده',

  // tabs/DoctorPage.jsx — migrated 2026-08-24, §4B eighth row. Non-clinical archive copy. Moved
  // verbatim.
  'doctorPage.page.title': 'پزشک',
  'visitPrep.card.tips.second': 'اگه حرفت رو جدی نگرفتن، پرسیدن نظر یه پزشک دیگه کاملاً عادیه.',
  'visitPrep.card.tips.next': 'بپرس: «اگه این درمان جواب نداد، قدم بعدی چیه و کِی باید برگردم؟»',
  'visitPrep.card.tips.examine': 'اگه فقط نسخه گرفتی و معاینه نشدی، می‌تونی بپرسی معاینه یا سونوگرافی لازم هست یا نه. می‌تونی بخوای یه همراه یا پرستار زن توی اتاق باشه.',
  'visitPrep.card.tips.goal': 'از اول بگو از این ویزیت چی می‌خوای: کم شدن درد، پیدا کردن علت، بارداری، پیشگیری یا فقط خیال راحت.',
  'visitPrep.card.tips.impact': 'به‌جای اینکه فقط بگی «از ۱۰، به دردم ۷ می‌دم»، بگو درد چی رو ازت گرفته: «ماهی دو روز نمی‌تونم سر کار یا مدرسه برم».',
  'visitPrep.card.tips.report': 'گزارش دشتان رو همراهت ببر: ثبت چند ماه، از یه عدد حدسی قانع‌کننده‌تره.',
  'visitPrep.card.title': 'آماده شدن برای ویزیت',
  'visitPrep.card.header': 'چطور از ویزیت پزشک نتیجهٔ بهتری بگیری',
  'doctorPage.subtab.doctors': 'پزشک‌ها',
  'doctorPage.subtab.visits': 'ویزیت‌ها',
  'doctorPage.fab.addDoctor': 'اضافه کردن پزشک',
  'doctorPage.fab.addVisit': 'اضافه کردن ویزیت',

  'doctorPage.doctors.validation.nameRequired': 'اسم پزشک رو بنویس.',
  'doctorPage.doctors.added': 'پزشک اضافه شد.',
  'doctorPage.doctors.form.title': 'مشخصات پزشک',
  'doctorPage.doctors.form.namePlaceholder': 'نام',
  'doctorPage.doctors.form.phonePlaceholder': 'شمارهٔ تماس',
  'doctorPage.doctors.form.addressPlaceholder': 'آدرس مطب',
  'doctorPage.doctors.listHead': 'پزشک‌ها',
  'doctorPage.doctors.listCount': '({count})',
  'doctorPage.doctors.empty': 'هنوز پزشکی ثبت نکردی.',
  'doctorPage.doctors.searchPlaceholder': 'جست‌وجوی پزشک، تخصص یا شهر…',
  'doctorPage.doctors.searchEmpty': 'پزشکی با این مشخصات پیدا نشد.',
  'doctorPage.doctors.searchClearAriaLabel': 'پاک کردن جست‌وجو',
  'doctorPage.doctors.phoneSeparator': ' / ',
  'doctorPage.doctors.suggestedBadge': 'پیشنهادی',
  'doctorPage.doctors.removeAriaLabel': 'حذف {name}',

  'doctorPage.visits.validation.invalidDate': 'تاریخ معتبر نیست.',
  'doctorPage.visits.added': 'ویزیت ثبت شد.',
  'doctorPage.visits.attachmentTooLarge': 'حجم فایل زیاده؛ یه فایل کوچیک‌تر رو امتحان کن.',
  'doctorPage.visits.form.title': 'ویزیت جدید',
  'doctorPage.visits.form.doctorAriaLabel': 'پزشک',
  'doctorPage.visits.form.noDoctorOption': 'بدون انتخاب پزشک',
  'doctorPage.visits.form.notesLabel': 'یادداشت‌های ویزیت',
  'doctorPage.visits.form.notesPlaceholder': 'چی گفت، چی نوشت، دفعهٔ بعد چی بپرسم…',
  'doctorPage.visits.form.attachButton': 'پیوست فایل (اختیاری)',
  'doctorPage.visits.form.saving': 'در حال ذخیره…',
  'doctorPage.visits.listHead': 'ویزیت‌های قبلی',
  'doctorPage.visits.empty': 'هنوز ویزیتی ثبت نکردی.',
  'doctorPage.visits.record.downloadAriaLabel': 'دانلود {name}',
  'doctorPage.visits.record.attachmentFallbackName': 'فایل پیوست',
  'doctorPage.visits.record.removeAriaLabel': 'حذف این ویزیت',
  'doctorPage.visits.record.less': 'کمتر',
  'doctorPage.visits.record.more': 'بیشتر…',

  // tabs/Settings.jsx — migrated 2026-08-24, §4B ninth row. LANGUAGE_LABELS deliberately stays
  // un-keyed — see that file's own comment: each language must be named in ITSELF regardless of
  // the current interface locale. Moved verbatim; the home-screen widget row stays DRAFT/
  // UNREVIEWED (per AGENTS.md's clinical-copy list), unchanged by this move.
  'settings.page.title': 'تنظیمات',
  'settings.language.label': 'زبان',
  'settings.language.name.fa': 'فارسی',
  'settings.language.name.ar': 'عربی',
  'settings.language.name.ur': 'اردو',
  'settings.language.name.ps': 'پشتو',
  'settings.language.name.en': 'انگلیسی',
  'settings.language.name.es': 'اسپانیایی',
  'settings.language.name.fr': 'فرانسوی',
  'settings.language.name.hy': 'ارمنی',
  'settings.calendar.label': 'تقویم',
  'settings.calendar.jalali': 'شمسی',
  // Hijri (قمری) appears only when the engine has ICU's umm al-Qura calendar — see src/hijri.js.
  'settings.calendar.hijri': 'قمری',
  'settings.calendar.gregorian': 'میلادی',
  'settings.theme.label': 'ظاهر برنامه',
  'settings.theme.lightAriaLabel': 'ظاهر روشن',
  'settings.theme.darkAriaLabel': 'ظاهر تیره',
  // Optional bottom-nav tabs (added 2026-08-30). NOT-YET-NATIVE-SPEAKER-REVIEWED.
  // The description must state the LIMIT, not just the feature: the cap is the reason unticked
  // options grey out, and an unexplained disabled button reads as a bug.
  'settings.tabs.label': 'بخش‌های اختیاری نوار پایین',
  'settings.tabs.desc': 'تقویم، تحلیل و داده‌ها همیشه هستن. تا {max} بخش دیگه هم می‌تونی اضافه کنی.',
  // The count is stated BEFORE the ceiling is reached, and explains itself once it is. The previous
  // version only dimmed the unavailable options, which reads as a broken button rather than a rule.
  'settings.tabs.count': '{n} از {max} بخش انتخاب شده',
  'settings.tabs.countFull': '{max} از {max} انتخاب شده؛ برای اضافه کردن یکی دیگه، اول یکی رو خاموش کن.',
  // One line per tab saying what is actually inside it. «پرسش‌نامه‌ها» («غربالگری» until 2026-12-24) is a tab she has never seen, so a
  // bare label asks her to opt into a word. (The «دانستنی‌ها» tab and its two keys went 2026-11-03.)
  'settings.tabs.gamesDesc': 'بازی‌های کوتاه و تمرین‌های تنفس و آرامش.',
  'settings.tabs.screeningDesc': 'چند سؤال کوتاه تا ببینی چی رو باید با پزشک در میون بذاری. جواب‌هات هیچ‌جا ذخیره نمی‌شن.',
  // Wiki (a tab from 2026-08-30, the WikiPage sub-page since 2026-11-03). The CONTENT is not here — 35 articles live in src/wiki/, generated
  // from website/{fa,ar}/wiki-*.html by scripts/extract-wiki.cjs. These keys are only its own
  // chrome. Article text, titles and group headings all come from the website so it stays the one
  // source of truth; translating them here would fork the encyclopedia.
  'app.tabs.screening': 'پرسش‌نامه‌ها',
  // Screening tab (added 2026-08-30). A HUB, not a relocation — every instrument still lives where
  // it is logged. The copy must not imply the app interprets these: it reports what was recorded
  // and against which published threshold, and names no condition. Same boundary as everywhere else.
  // Screening tab (rebuilt 2026-08-30 from the website's own instruments).
  // The TOOL copy — titles, leads, questions, option scales, band labels — is NOT here: it comes
  // from website/assets/screening-tools{,-ar}.js via scripts/extract-screening.cjs, so the website
  // stays the single source of truth for clinical wording. These keys are the tab's own chrome.
  // Title/intro sharpened 2026-09-02 (SCREENING_UI_AND_COPY_SPEC.md §2) — merged rather than
  // replaced: the spec's fuller title and "before your doctor visit" framing are adopted, but the
  // offline/website-parity point from the original intro is kept rather than dropped — it's real,
  // specific reassurance ("the same tools, no internet needed") that the spec's version loses.
  'screening.page.title': 'پرسش‌نامه‌های سلامت',
  'screening.page.intro': 'پرسش‌نامه‌ها و چک‌لیست‌های پزشکی، برای اینکه علائمت رو بسنجی و آماده‌تر پیش پزشک بری. همون‌هایی که توی وب‌سایت دشتان هست، بدون نیاز به اینترنت.',
  'screening.page.withheldNote': 'پرسش‌نامه‌ها فعلاً به این زبان در دسترس نیستن: اول باید کسی که این زبان رو خوب بلده ترجمه‌شون رو بررسی کنه. اگه علامتی نگرانت کرده، با پزشک یا ماما صحبت کن. نتیجه‌هایی که قبلاً ذخیره کردی سر جاشونن.',
  // Load-bearing: it is the reason this tab can exist at all under the app's threat model.
  'screening.page.statelessNote': 'هیچ‌کدوم از جواب‌ها و نتیجه‌ها ذخیره نمی‌شه؛ نه روی گوشی، نه جای دیگه. صفحه رو که ببندی پاک می‌شن.',
  // 2026-12-16 — saving a result is OPT-IN (the maintainers). savedOnTapNote replaces statelessNote on the
  // PWA's banner; statelessNote stays because the native apps still show it (they save nothing) and
  // the PWA shows it under decoy, where there is no save button. SHIPPING WITH REVIEW OUTSTANDING:
  // the clinical copy review list, 2026-12-16 entry. Constraint: every one of these must keep saying
  // that her ANSWERS are never stored and that nothing is saved without her tap.
  'screening.page.savedOnTapNote': 'جواب‌هات هیچ‌وقت ذخیره نمی‌شن. نتیجه هم ذخیره نمی‌شه، مگه خودت زیرش «ذخیره» رو بزنی؛ اون هم فقط تاریخ و نمره، روی همین گوشی و توی فایل پشتیبانت.',
  'screening.save.button': 'ذخیره برای مقایسهٔ دفعهٔ بعد',
  'screening.save.explain': 'فقط تاریخ و نمره روی همین گوشی می‌مونه، نه جواب‌هات. اگه پشتیبان بگیری، توی اون فایل هم هست. اگه «ذخیره» رو نزنی، چیزی ذخیره نمی‌شه.',
  'screening.save.done': 'ذخیره شد، روی همین گوشی.',
  'screening.save.undo': 'برگردوندن',
  'screening.saved.last.scoreBand': 'آخرین نتیجهٔ ذخیره‌شده: {date}، نمرهٔ {score} از {max}، {band}',
  'screening.saved.last.score': 'آخرین نتیجهٔ ذخیره‌شده: {date}، نمرهٔ {score} از {max}',
  'screening.saved.last.band': 'آخرین نتیجهٔ ذخیره‌شده: {date}، {band}',
  'screening.saved.last.dateOnly': 'آخرین نتیجهٔ ذخیره‌شده: {date}',
  'screening.saved.item.scoreBand': 'نمرهٔ {score} از {max}، {band}',
  'screening.saved.item.score': 'نمرهٔ {score} از {max}',
  'screening.history.open': 'نتیجه‌های ذخیره‌شده ({n})',
  'screening.history.title': 'نتیجه‌های ذخیره‌شده',
  'screening.history.note': 'فقط چیزهایی که خودت ذخیره کردی، روی همین گوشی و توی پشتیبان‌هات. جواب‌هات هیچ‌وقت ذخیره نشدن. «حذف همهٔ داده‌هام» این‌ها رو از گوشی پاک می‌کنه، نه از فایل‌های پشتیبانی که جای دیگه گذاشتی.',
  'screening.history.empty': 'برای این پرسش‌نامه نتیجهٔ ذخیره‌شده‌ای نمونده.',
  'screening.history.deleteAria': 'حذف نتیجهٔ {date}',
  'screening.history.deleted': 'حذف شد.',
  'screening.page.footer': 'این پرسش‌نامه‌ها بیماری رو تشخیص نمی‌دن. نتیجه رو با پزشک در میون بذار.',
  'screening.page.loading': 'داره باز می‌شه…',
  'screening.page.loadError': 'این بخش باز نشد. برنامه رو ببند و دوباره باز کن.',
  // Picker category headings (2026-09-01 redesign) — a sort for findability, not a diagnosis
  // taxonomy. See SCREEN_GROUPS' own comment in Screening.jsx for why each tool sits where it does.
  'screening.group.mind': 'روان و خواب',
  'screening.group.reproductive': 'باروری، لگن و سینه',
  'screening.group.general': 'سلامت عمومی و متابولیسم',
  // Filter-strip chrome (2026-09-02). Only "all" is new wording — the three category chips reuse
  // screening.group.* verbatim (see Screening.jsx's own comment) so the chip strip and the section
  // headings below it never say the same category two different ways.
  'screening.filter.all': 'همه ({count})',
  // Meta-strip badges under each tool card (2026-09-02). `{n}` for both is a raw number, not a
  // pre-formatted string, so t() localizes the digits itself — including __minutes' occasional
  // .5, which toLocaleDigits converts digit-by-digit and leaves the decimal point untouched.
  'screening.tool.meta.questions': '{n} سؤال',
  'screening.tool.meta.minutes': '{n} دقیقه',
  'screening.quiz.back': '→ برگشت به فهرست',
  // Sticky timeframe box label (2026-09-02) — the sentence itself is per-tool data (TIMEFRAME in
  // screeningMeta.js, not a bundle key, since it's tied one-to-one to a specific instrument rather
  // than being reusable UI chrome); this is only the "📌 بازهٔ زمانی:" prefix in front of it.
  'screening.quiz.timeframeLabel': '📌 بازهٔ زمانی:',
  'screening.quiz.tapHint': 'جوابت رو لمس کن تا بری سؤال بعدی.',
  'screening.quiz.progress': 'سؤال {n} از {total}',
  'screening.quiz.previous': '→ قبلی',
  'screening.quiz.continue': 'ادامه',
  // Count LABELS only — the sentences themselves are the website's and live with the data.
  'screening.result.yesCount': '{n} جواب «بله»',
  'screening.result.riskFactorCount': '{n} عامل خطر از {total}',
  'screening.result.score': 'نمرهٔ کل: {total} از {max}، {band}',
  // findrisc's band labels are risk LEVELS («کم», «خیلی‌بالا»), so the website's own score
  // line names what is being levelled. Its bare counterpart above would read «۲۶ از ۲۶ —
  // خیلی‌بالا» with nothing saying high WHAT.
  'screening.result.scoreRisk': 'نمرهٔ کل: {total} از {max}، خطر {band}',
  'screening.result.restart': 'از اول',
  'screening.result.backToList': 'برگشت به فهرست',
  'screening.result.selfHarmNotAsked': 'این سؤال‌ها دربارهٔ فکر آسیب زدن به خودت نمی‌پرسن. اگه چنین فکری داری، حتی گاهی، همین امروز به یه نفر بگو. اگه ممکنه بهش عمل کنی، همین حالا با شمارهٔ اورژانس تماس بگیر.',
  'screening.result.afterBirthConfusion': 'بعد از زایمان، گیج شدن ناگهانی یا دیدن و شنیدن چیزهایی که دیگران نمی‌بینن و نمی‌شنون اورژانسیه: همین حالا به اورژانس برو.',
  'wiki.page.title': 'دانستنی‌ها',
  'wiki.page.intro': 'دانشنامهٔ دشتان، همون‌طور که توی وب‌سایت هست، بدون نیاز به اینترنت.',
  'wiki.page.footer': 'این متن‌ها آموزشی‌ان و جای معاینه و مشورت با پزشک رو نمی‌گیرن.',
  'wiki.page.loading': 'دانستنی‌ها داره باز می‌شه…',
  'wiki.page.loadError': 'دانستنی‌ها باز نشد. برنامه رو ببند و دوباره باز کن.',
  'wiki.article.sourcesLabel': 'منبع:',
  // Search (added with the 2026-08-30 redesign). It matches question text as well as titles, so
  // the placeholder says so — a reader usually remembers what she wanted to ASK, not the article's
  // name, and a placeholder promising only titles would stop her trying.
  // Article-level references are labelled differently from a single answer's «منبع:» on purpose:
  // they support the article as a whole, not the sentence above them, and calling both "source"
  // would imply a precision the mapping does not have.
  'wiki.article.furtherReadingLabel': 'برای خوندن بیشتر:',
  'wiki.search.placeholder': 'جست‌وجو توی عنوان‌ها و سؤال‌ها…',
  'wiki.search.resultCount': '{count} مقاله پیدا شد',
  'wiki.search.empty': 'چیزی پیدا نشد. با یه کلمهٔ دیگه امتحان کن.',
  // Filter/meta chrome (2026-09-02, WIKI_UI_AND_COPY_SPEC.md). Category chip labels are NOT here —
  // they reuse WIKI_GROUPS' own website-sourced title[lang] verbatim (Wiki.jsx), same as the group
  // section headings already do, so a chip can never say something different from the heading
  // below it.
  'wiki.filter.all': 'همه ({count})',
  'wiki.article.itemCount': '{count} پرسش و پاسخ',
  // {minutes} is a stated ESTIMATE from word count (wikiMeta.js), not a measured reading time.
  'wiki.article.readTime': '{minutes} دقیقه',
  'settings.widget.label': 'نمایش سیکل توی ویجت صفحهٔ اصلی',
  'settings.widget.desc': 'اگه روشن باشه، روز سیکل و فاصله تا پریود بعدی روی صفحهٔ اصلی گوشی دیده می‌شه؛ یعنی هرکی گوشی رو ببینه می‌تونه بخوندش. اگه خاموش باشه، ویجت فقط دکمهٔ ثبت رو نشون می‌ده.',
  'settings.widget.on': 'روشن',
  'settings.widget.off': 'خاموش',
  'settings.profileRow.label': 'پروفایل من',
  'settings.profileRowDesc.noProfile': 'مرحلهٔ زندگی، پیشگیری و چیزهایی که برات مهمه',
  'settings.profileRowDesc.stage.menarche': 'سال‌های اول پریود',
  'settings.profileRowDesc.stage.reproductive': 'سنین باروری',
  'settings.profileRowDesc.stage.perimenopause': 'نزدیک یائسگی',
  'settings.profileRowDesc.stage.pregnant': 'باردار',
  'settings.profileRowDesc.stage.postpartum': 'بعد از زایمان',
  'settings.profileRowDesc.stage.undisclosed': 'نگفتی',
  'settings.profileRowDesc.withCount': '{stage} · {count} مورد انتخاب‌شده',
  'settings.notifRow.label': 'تنظیم اعلان‌ها',
  'settings.lockRow.label': 'قفل برنامه',
  'settings.lockRow.active': 'روشنه',
  'settings.lockRow.inactive': 'خاموشه',
  'lockSettings.header.closeAriaLabel': 'بستن قفل برنامه',
  'settings.privacyRow.label': 'حریم خصوصی',
  'settings.restartRow.label': 'جواب دادن دوباره به سؤال‌های شروع',
  'settings.restartRow.button': 'از نو جواب بده',
  'settings.restartRow.confirm': 'سؤال‌های شروع دوباره پرسیده می‌شن. روزهایی که ثبت کردی می‌مونن، ولی پروفایل، هدف و روش پیشگیریت با جواب‌های جدید عوض می‌شن. ادامه بدیم؟',

  // tabs/Calendar.jsx — migrated 2026-08-24, §4B tenth row. Pregnancy/postpartum copy stays
  // NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED per AGENTS.md's clinical-copy list, unchanged by
  // this move. Moved verbatim throughout.
  'calendar.empty.text': 'هنوز چیزی ثبت نشده.{br}روز اول پریودت رو ثبت کن؛ پیش‌بینی از همین‌جا شروع می‌شه.',
  'calendar.empty.loggedPing': 'امروز ثبت شد.',
  'calendar.empty.logTodayButton': 'امروز پریودم؛ ثبت کن',

  'calendar.phaseRemaining.menstrual.done': 'پریودت معمولاً امروز یا فردا تموم می‌شه.',
  'calendar.phaseRemaining.menstrual.daysLeft': 'معمولاً {days} روز دیگه از پریودت مونده.',
  'calendar.phaseRemaining.follicular.startsIn': 'حدود {days} روز دیگه روزهای باروری شروع می‌شه.',
  'calendar.phaseRemaining.luteal.endsIn': 'حدود {days} روز تا روزهای PMS مونده.',

  'calendar.pregnantActive.eyebrow': 'بارداری',
  'calendar.pregnantActive.text': 'چون توی تنظیمات گفتی بارداری، پیش‌بینی سیکل فعلاً متوقفه و دشتان روی اطلاعات قبل از بارداریت حساب نمی‌کنه. بعد از زایمان، تاریخش رو همون‌جا توی تنظیمات ثبت کن تا سیکل‌های جدیدت از اول دنبال بشه.',
  'calendar.postpartumActive.eyebrow': 'بعد از زایمان',
  'calendar.postpartumActive.text': 'پیش‌بینی سیکل فعلاً متوقفه؛ تا الگوی سیکل‌های جدیدت معلوم بشه، دشتان روی اطلاعات قبل از بارداریت حساب نمی‌کنه. خونریزی این چند هفته، خونریزی پس از زایمان حساب می‌شه، نه شروع پریود.',
  'calendar.postpartumActive.lamActive': 'شرایط پیشگیری با شیردهی (LAM) الان برقراره.',
  'calendar.postpartumActive.lamInactive': 'شرایط پیشگیری با شیردهی (LAM) الان برقرار نیست.',

  'calendar.headline.cycleDay': 'روز {day} سیکل',
  'calendar.headline.overdueSuffix': 'از موعد پریود',
  'calendar.headline.dueSuffix': 'تا پریود بعدی',

  'widget.cycle.nextIn': 'پریود بعدی: {count} روز دیگه',
  'widget.cycle.nextInApprox': 'پریود بعدی: حدود {count} روز دیگه',
  'widget.cycle.late': 'پریود {count} روز دیر کرده',
  'widget.log.button': 'ثبت امروز',
  'widget.log.period': 'امروز پریودم',
  'widget.log.queued': 'وقتی برنامه رو باز کنی ثبت می‌شه',
  'importers.myCalendar.notImportedNote': 'وارد نشد از My Calendar: {item}',
  'importers.myCalendar.medicineNote': 'داروی ثبت‌شده در My Calendar: {meds}',
  // Punctuation, not copy: what joins two imported notes, and the items of a list, in this language.
  'importers.myCalendar.noteSeparator': '؛ ',
  'importers.myCalendar.listSeparator': '، ',
  'importers.temperature.outOfRangeToken': 'Temperature:{value}{unit} (خارج از محدوده معتبر)',

  'calendar.nav.prevMonth': 'ماه قبل',
  'calendar.nav.nextMonth': 'ماه بعد',
  'calendar.daySheet.closeAriaLabel': 'بستن',
  'calendar.daySheet.expandAriaLabel': 'باز کردن کامل',
  'calendar.daySheet.collapseAriaLabel': 'کوچک کردن',
  'calendar.legend.period': 'پریود',
  'calendar.legend.predicted': 'پیش‌بینی',
  'calendar.legend.pms': 'PMS',
  'calendar.legend.fertile': 'باروری', // one word: the four-item key must stay on one line on a phone
  'calendar.legend.fertileOpen': 'باروری تأییدنشده',
  'calendar.legend.spotting': 'لکه‌بینی',
  'calendar.fertileOpen.note': 'روزهای خط‌چین هنوز «پرخطر» حساب می‌شن، چون دمای پایه هنوز تأیید نکرده که تخمک‌گذاری انجام شده. اگه دمای صبح رو ثبت کنی، زودتر معلوم می‌شه.',
  'calendar.fertileOpen.noteCalendar': 'روزهای خط‌چین هم پرخطر حساب می‌شن: بدون نشونه‌های بدنت، دشتان نمی‌دونه تخمک‌گذاری اتفاق افتاده یا نه، و از روی طول سیکل فقط می‌شه تخمین زد. ثبت دمای صبح و ترشحات کمک می‌کنه بدنت این رو تأیید کنه.',
  'calendar.fertileOpen.action': 'ثبت دمای امروز',

  // FastLog.jsx — migrated 2026-08-24, §4B eleventh and FINAL row of the originally assigned nine
  // files. NOT-YET-NATIVE-SPEAKER-REVIEWED per that file's own header comment, unchanged by this
  // move. CONTROL_LABEL_KEYS follows the TITLE_KEYS/DAY_TAB_META precedent — values are keys, not
  // labels, resolved via t() at each Block call site.
  'fastLog.controlLabel.missedDose': 'قرص امروز',
  'fastLog.controlLabel.flow': 'خونریزی',
  'fastLog.controlLabel.pbac': 'شمارش پد و لخته',
  'fastLog.controlLabel.bbt': 'دمای پایهٔ بدن',
  'fastLog.controlLabel.mucus': 'ترشحات',
  'fastLog.controlLabel.lh': 'کیت تخمک‌گذاری',
  'fastLog.controlLabel.sex': 'رابطهٔ جنسی',
  'fastLog.controlLabel.symptoms': 'علائم امروز',
  'fastLog.controlLabel.drsp': 'فرم روزانهٔ DRSP',
  'fastLog.controlLabel.pain': 'درد',

  'fastLog.missedDose.cancelButton': 'نه، فراموش نکرده بودم',
  'fastLog.missedDose.forgotButton': 'یه نوبتش رو یادم رفت',
  'fastLog.bbt.unitHint': 'سانتی‌گراد، قبل از بلند شدن از تخت',
  'fastLog.drsp.goToFormButton': 'رفتن به فرم DRSP',
  'fastLog.drsp.autoStartNote': 'چون گفتی علائم قبل از پریود اذیتت می‌کنه، این فرم رو برای دو سیکل روشن کردیم تا الگوی علائمت معلوم بشه. هر وقت خواستی از «تنظیمات» ← «پروفایل من» خاموشش کن.',

  'fastLog.pill.title': 'ثبت سریع امروز',
  'fastLog.sheet.saveOnTapNote': 'خودش ذخیره می‌شه.',

  'fastLog.setup.title': 'این‌ها رو از تنظیمات قبلیت حدس زدیم',
  'fastLog.setup.text': 'قبل از اضافه شدن سؤال‌های پروفایل از برنامه استفاده می‌کردی، پس دشتان هنوز نمی‌دونه چی برات مهمه.',
  'fastLog.setup.goalSuffix': ' دمای پایه و ترشحات هم اینجان، چون هدف ردیابیت روی «{goal}»ه.',
  'fastLog.setup.button': 'کامل کردن پروفایل من',

  // --- Batch 1: Settings, Tests, NotifCenter, ErrorBoundary ---
  'testsPage.header.title': 'آزمایش‌ها',
  'testsPage.header.intro': 'نتیجهٔ تست بارداری، آزمایش هورمونی یا هر آزمایش دیگه‌ای رو اینجا نگه دار؛ فقط روی همین دستگاه ذخیره می‌شه.',
  'testsPage.fab.addAriaLabel': 'اضافه کردن آزمایش',
  'testsPage.form.title': 'آزمایش جدید',
  'testsPage.form.labelPlaceholder': 'اسم آزمایش (اختیاری، مثلاً HPV)',
  'testsPage.form.attachButton': 'پیوست نتیجه (اختیاری)',
  'testsPage.form.saving': 'در حال ذخیره…',
  'testsPage.history.title': 'آزمایش‌های قبلی',
  'testsPage.history.empty': 'هنوز آزمایشی ثبت نکردی.',
  'testsPage.record.downloadAriaLabel': 'دانلود {name}',
  'testsPage.record.defaultFileName': 'فایل پیوست',
  'testsPage.record.deleteAriaLabel': 'حذف این آزمایش',
  'testsPage.category.pregnancy': 'تست بارداری',
  'testsPage.category.hormone': 'آزمایش هورمونی',
  'testsPage.category.sti': 'عفونت‌های مقاربتی',
  'testsPage.category.misc': 'بقیه',
  'testsPage.alert.invalidDate': 'تاریخ معتبر نیست.',
  'testsPage.alert.saved': 'آزمایش ثبت شد.',
  'testsPage.alert.fileTooLarge': 'حجم فایل زیاده؛ یه فایل کوچیک‌تر رو امتحان کن.',
  'profileSettings.header.title': 'پروفایل من',
  'profileSettings.header.closeAriaLabel': 'بستن پروفایل من',
  'profileSettings.header.intro': 'با این جواب‌ها معلوم می‌شه دشتان چی رو جلوی چشمت بذاره و چی رو کنار. هر وقت خواستی عوضشون کن؛ با این کار هیچ بخشی از برنامه بسته نمی‌شه.',
  'profileSettings.lifeStage.label': 'مرحلهٔ زندگی',
  'profileSettings.lifeStage.desc': 'مهم‌ترین جواب همینه؛ بقیهٔ چیزها رو تعیین می‌کنه.',
  'profileSettings.menarche.label': 'اولین پریود',
  'profileSettings.menarche.recorded': '{year}. این‌طوری دشتان می‌دونه چقدر از اولین پریودت گذشته.',
  'profileSettings.menarche.unrecorded': 'ثبت نشده. بدونش، دشتان از تاریخ نصب برنامه حساب می‌کنه که معمولاً خیلی دیرتره.',
  'profileSettings.postpartum.label': 'بارداری و بعد از زایمان',
  'profileSettings.postpartum.deliveryDate': 'تاریخ زایمان: {date}',
  'profileSettings.postpartum.pregnantStatus': 'بارداری ثبت شده',
  'profileSettings.postpartum.unrecorded': 'اگه بارداری یا تازه زایمان کردی، اینجا ثبتش کن',
  'profileSettings.mrs.label': 'پرسش‌نامهٔ علائم یائسگی (MRS)',
  'profileSettings.mrs.desc': 'هر چند وقت یه بار پرش کن تا تغییر شدت علائمت رو ببینی',
  'profileSettings.contraception.crossRefNote': 'روشت رو فقط از همین‌جا می‌شه عوض کرد. اگه یه نوبتش رو فراموش کردی، از بخش «رابطهٔ جنسی و پیشگیری» همون روز هم می‌تونی ثبتش کنی.',
  'profileSettings.intents.label': 'چی برات مهمه؟',
  'profileSettings.intents.desc': 'هر چند تا که خواستی. با این‌ها معلوم می‌شه چی توی «ثبت سریع» بیاد و ترتیب بخش‌ها چی باشه.',
  'profileSettings.intents.avoidFamHint': 'برای اینکه دشتان واقعاً روزهای پرخطر رو نشونت بده، «هدف ردیابی» رو پایین‌تر روی «پیشگیری» بذار؛ اونجا توضیح می‌دیم این روش چقدر قابل‌اعتماده و چقدر نیست.',
  'profileSettings.goal.label': 'هدف ردیابی',
  'profileSettings.goal.desc': 'روی پیش‌بینی اثر می‌ذاره. اگه «پیشگیری» یا «بارداری» باشه، دما و ترشحات هم توی «ثبت سریع» میان.',
  'profileSettings.goal.track': 'شناخت بدن',
  'profileSettings.goal.prevent': 'پیشگیری',
  'profileSettings.goal.conceive': 'بارداری',
  'profileSettings.symptomSettings.label': 'انتخاب علائم',
  'profileSettings.symptomSettings.desc': 'علامت‌هایی که موقع ثبت روزانه می‌بینی',
  'profileSettings.drsp.label': 'ثبت روزانهٔ DRSP',
  'profileSettings.drsp.active': '✓ روشنه؛ برای شناختن الگوی خلق و علائم جسمیت توی سیکل',
  'profileSettings.drsp.inactive': 'نشون می‌ده تغییر خلق و علائم جسمیت چه ربطی به سیکلت داره. باید حداقل ۲ سیکل، هر روز ثبت کنی.',
  'profileSettings.drsp.enableAction': 'روشن کن',
  'profileSettings.drsp.disableAction': 'خاموش کن',
  'profileSettings.drsp.enabledPing': 'ثبت روزانهٔ DRSP روشن شد.',
  'profileSettings.drsp.disabledPing': 'ثبت روزانهٔ DRSP خاموش شد.',
  'notifSettings.header.title': 'تنظیم اعلان‌ها',
  'notifSettings.header.closeAriaLabel': 'بستن تنظیم اعلان‌ها',
  'notifSettings.header.intro': 'انتخاب کن چه چیزهایی رو یادت بندازیم.',
  'notifSettings.hideContent.label': 'پنهان کردن متن اعلان‌ها روی صفحهٔ قفل',
  'notifSettings.hideContent.desc': 'وقتی روشنه، روی صفحهٔ قفل فقط «دشتان» دیده می‌شه، نه متن اعلان. پیشنهاد می‌کنیم روشن بمونه.',
  'notifSettings.toggles.period.label': 'پریود',
  'notifSettings.toggles.period.desc': 'یه روز قبل از شروع احتمالی پریود؛ و روز اول خونریزی، یه نکتهٔ کوتاه.',
  'notifSettings.toggles.pms.label': 'روزهای پیش از پریود (PMS)',
  'notifSettings.toggles.pms.desc': 'روز اول PMS',
  'notifSettings.toggles.ovulation.label': 'باروری و فازهای سیکل',
  'notifSettings.toggles.ovulation.desc': '۵ روز قبل از تخمک‌گذاری احتمالی؛ و نکته‌های کوتاه فازهای سیکل و یادآوری ثبت دمای پایه.',
  'notifSettings.toggles.dailyLog.label': 'یادآوری ثبت روزانه',
  'notifSettings.toggles.dailyLog.desc': 'اگه تا ساعت {time} چیزی ثبت نکرده باشی',
  'notifSettings.toggles.doctorVisit.label': 'معاینهٔ سالانهٔ پزشک',
  'notifSettings.toggles.doctorVisit.desc': 'یک سال بعد از آخرین ویزیتی که ثبت کردی',
  'notifSettings.toggles.backupNudge.label': 'یادآوری پشتیبان‌گیری',
  'notifSettings.toggles.backupNudge.desc': 'اگه بیشتر از ۶۰ روز از آخرین پشتیبانت گذشته باشه',
  'notifSettings.toggles.staleAppWarning.label': 'وقتی مدتی سر نزدی',
  'notifSettings.toggles.staleAppWarning.desc': 'اگه {days} روز دشتان رو باز نکنی خبرت می‌کنه، چون گوشی ممکنه اطلاعاتت رو پاک کنه',
  'notifSettings.toggles.dailyQuote.label': 'پیام روزانه',
  'notifSettings.toggles.dailyQuote.desc': 'روزی یه جملهٔ دلگرم‌کننده، در ساعتی اتفاقی',
  'notifSettings.hours.title': 'ساعت اعلان‌ها',
  'notifSettings.hours.from.label': 'شروع اعلان‌ها از ساعت',
  'notifSettings.hours.from.desc': 'یادآوری پریود، PMS، روزهای باروری، ویزیت پزشک و پشتیبان‌گیری از این ساعت به بعد می‌رسه.',
  'notifSettings.hours.until.label': 'پایان اعلان‌ها',
  'notifSettings.hours.until.desc': 'از این ساعت تا ساعت شروع روز بعد، هیچ اعلانی نمیاد.',
  'notifSettings.hours.until.none': 'بدون محدودیت',
  'notifSettings.hours.dailyLog.label': 'ساعت یادآوری ثبت روزانه',
  // Co-occurrence alert (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // The description states the repeat schedule on purpose: "will this nag me every day?" is the
  // question someone actually weighs before leaving a health notification on, and the honest
  // answer (three times, then it stops) is also the reassuring one.
  'notifSettings.toggles.coOccurrence.label': 'الگوها و علائم',
  'notifSettings.toggles.coOccurrence.desc': 'وقتی چند الگو با هم، چند سیکل پشت سر هم تکرار بشن (حداکثر سه بار خبرت می‌کنیم)؛ و روز بعد از ثبت گرفتگی، بی‌خوابی، اضطراب یا نوسان خلق، یه نکتهٔ کوتاه.',
  'notifSettings.toggles.habitNudge.label': 'پیشنهادهای روزانه',
  'notifSettings.toggles.habitNudge.desc': 'وقتی چند روز از یکی از پیشنهادهای روزانه گذشته باشه، دوباره دعوتت می‌کنه. حداکثر سه بار، بعد خودش قطع می‌شه.',
  // The notification body itself. It must stay a POINTER to the card, not a summary of it — a
  // lock-screen line cannot carry the "none of these alone means anything" framing that makes the
  // finding safe, so it does not try; it says how many and sends her to the app. Naming a
  // condition here would be worse than in the card, since there is no room to qualify it.
  // Android notification channels (native only; Android shows these in its own notification settings,
  // so they need her language). Moved verbatim from NativeAndroidCapabilities.kt 2026-11-05. Unreviewed.
  'notif.channel.daily.name': 'یادآوری‌های روزانه',
  'notif.channel.daily.description': 'یادآوری‌های بدون متن حساس روی صفحهٔ قفل',
  'notif.channel.cycle.name': 'یادآوری‌های سیکل و خودآزمایی',
  'notif.channel.cycle.description': 'یادآوری نزدیک پریود، روزهای باروری و خودآزمایی ماهانه',
  'notif.channel.health.name': 'یادآوری‌های سلامت و پشتیبان‌گیری',
  'notif.channel.health.description': 'یادآوری ویزیت پزشک، الگوهای سلامت و پشتیبان‌گیری',
  // Android's disguised launcher icon (native only, LauncherIcon.kt, 2026-11-12). {name} is the
  // disguised launcher name, read from the same resource the launcher shows. The description must keep
  // naming what the disguise does NOT hide (phone settings, notifications, widgets). Unreviewed.
  'settings.launcherIcon.label': 'آیکون برنامه',
  'settings.launcherIcon.desc': 'با «{name}»، برنامه روی صفحهٔ اصلی و توی فهرست برنامه‌ها با اسم «{name}» و یه آیکون ساده دیده می‌شه. اسم دشتان هنوز توی تنظیمات گوشی، اعلان‌ها و ویجت‌ها پیداست. اگه میان‌بر صفحهٔ اصلی حذف شد، از فهرست برنامه‌ها دوباره اضافه‌ش کن.',
  // iOS only (LauncherIconModel.swift): iOS changes the picture but never the name under it. UNREVIEWED copy.
  'settings.launcherIcon.descIos': 'با آیکون ساده فقط تصویر برنامه روی صفحهٔ اصلی عوض می‌شه: iOS اسم «دشتان» رو زیرش نگه می‌داره و موقع تغییر، یه بار پیامی با اسم برنامه نشون می‌ده. اسم دشتان توی تنظیمات گوشی و اعلان‌ها هم پیداست.',
  // The icon choice (the maintainers, 2026-12-18): the mascot's face (the default) or the «د»; spoken names for
  // the picture options, on the PWA (src/appIcon.js) and both native apps. descWeb is the PWA's row
  // only: a web app cannot change an icon already on the home screen, and it must not promise to. Unreviewed.
  'settings.launcherIcon.descWeb': 'وقتی دشتان رو به صفحهٔ اصلی گوشی اضافه کنی، با این آیکون میاد. آیکونی که الان اونجاست شاید عوض نشه.',
  'settings.launcherIcon.mascotAria': 'آیکون با چهرهٔ شخصیت دشتان',
  'settings.launcherIcon.letterAria': 'آیکون با حرف «د»',
  'settings.launcherIcon.disguisedAria': 'آیکون سادهٔ یادداشت',
  'notif.coOccurrence.title': 'چند الگو هم‌زمان تکرار شده',
  'notif.coOccurrence.body': 'دشتان {count} الگوی جدا دیده که توی همین چند سیکل با هم تکرار شدن. برای دیدن جزئیات و سؤال‌های پیشنهادی برای پزشک، برنامه رو باز کن.',
  // Digital Twin plan Section 6 (2026-09-21). NO-GUILT BASELINE FOR EVERY USER — an open
  // invitation, never a callout of what she skipped. Do not reword toward "you haven't done X" /
  // "you're behind on X"; see notifications.js's own comment on this notification for why.
  'notif.habitNudge.title': 'یه پیشنهاد کوچیک',
  'notif.habitNudge.body': '{habit} هر وقت دلت خواست، آماده‌ست.',

  'notif.staleAppWarning.title': '{days} روزه دشتان رو باز نکردی',
  'notif.staleAppWarning.body': 'گوشی گاهی برای خالی کردن حافظه، اطلاعات برنامه‌هایی رو که مدتی باز نشدن پاک می‌کنه. همین پیام رو بزن تا دشتان باز بشه و اطلاعاتت سر جاش بمونه.',
  'notif.hideContent.title': 'دشتان',
  'notif.hideContent.body': 'یه یادآوری تازه داری؛ برای دیدنش برنامه رو باز کن.',
  'notif.fertilityAlert.title': 'شروع روزهای باروری',
  'notif.dailyQuote.title': 'پیام روزانه',
  'notif.doctorVisit.title': 'یادآوری معاینهٔ سالانه',
  'notif.doctorVisit.body.soon': 'تا وقت معاینهٔ سالانه‌ت {days} روز مونده. اگه خواستی از الان یه وقت بگیر.',
  'notif.doctorVisit.body.today': 'امروز یک سال از آخرین ویزیتی که ثبت کردی می‌گذره. شاید وقت معاینهٔ سالانهٔ زنان باشه.',
  // Personalized phase-entry alerts (added 2026-09-02, a product idea). period_alert/pms_alert used
  // to be one hardcoded generic string each ('.generic' below is that exact wording, moved verbatim
  // into a key — not reworded). Once notifications.js's personalizedPhaseSymptom() finds a
  // 'premenstrual'-pattern symptom recurring across >=PHASE_SYMPTOM_MIN_CYCLES cycles (3, a
  // deliberately higher bar than symptomPatterns' own 2-cycle floor — this is a push notification
  // making a claim about HER, not an Insights card she can shrug off), the '.personalized' variant
  // is used instead, naming the top symptom plus one short self-care tip (symptom.tip.* below).
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — same bar as every other self-care string on
  // AGENTS.md's clinical-copy list. Register kept formal (شما/می‌کنید), matching the pre-existing
  // generic wording it sits next to rather than the informal تو used elsewhere in newer copy.
  'notif.periodAlert.title': 'پریودت نزدیکه',
  'notif.periodAlert.body.today': 'طبق پیش‌بینی، پریودت احتمالاً امروز شروع می‌شه.',
  'notif.periodAlert.body.generic': 'پریودت احتمالاً فردا شروع می‌شه. اگه لازمه، پد یا تامپون دم دستت بذار.',
  'notif.periodAlert.body.personalized': 'پریودت احتمالاً فردا شروع می‌شه. توی سیکل‌های قبلیت، این روزها معمولاً {symptom} داشتی. {tip}',
  'notif.pmsAlert.title': 'ورود به فاز پیش از قاعدگی (PMS)',
  'notif.pmsAlert.body.generic': 'احتمالاً روزهای پیش از پریودت شروع شده. یه ورزش ملایم یا چند حرکت کششی ممکنه این روزها حالت رو بهتر کنه.',
  'notif.pmsAlert.body.personalized': 'احتمالاً روزهای پیش از پریودت شروع شده. طبق سیکل‌های قبلیت، معمولاً این روزها {symptom} رو تجربه می‌کنی. {tip}',
  // One short, non-prescriptive self-care line per symptom id that can appear in symptomPatterns'
  // 'premenstrual' bucket (SYMPTOMS_PERIOD ∪ SYMPTOMS_PMS from symptoms.jsx, minus the ids the
  // pattern classifier itself excludes). No drug names/dosages, no alarming language, matching
  // AGENTS.md's tone bar for self-care copy.
  'symptom.tip.cramps': 'گرم کردن شکم (مثلاً با کیسهٔ آب گرم)، خوردن آب کافی و کشش سبک لگن می‌تونه کمک کنه.',
  'symptom.tip.bloating': 'کمتر نمک خوردن و نوشیدن آب کافی توی روز می‌تونه نفخ رو کم کنه.',
  'symptom.tip.fatigue': 'یه چرت کوتاه قبل از عصر و یه پیاده‌روی سبک، معمولاً بهتر از بی‌حرکت موندن جواب می‌ده.',
  'symptom.tip.headache': 'آب کافی و کمی استراحت توی جای کم‌نور می‌تونه کمک کنه.',
  'symptom.tip.backache': 'گرم کردن کمر و کشش ملایم می‌تونه درد رو کم کنه.',
  'symptom.tip.nausea': 'غذای سبک و کم‌کم، معمولاً راحت‌تر از غذای سنگین تحمل می‌شه.',
  'symptom.tip.breast_tender': 'یه سوتین حمایتی‌تر، حتی موقع خواب، می‌تونه کمک کنه.',
  'symptom.tip.dyschezia': 'گرم کردن شکم و خوردن آب کافی می‌تونه کمک کنه؛ اگه هر ماه با پریود تکرار می‌شه، به پزشک بگو.',
  'symptom.tip.dysuria': 'خوردن آب کافی و مرتب عوض کردن نوار بهداشتی می‌تونه کمک کنه؛ اگه هر ماه با پریود تکرار می‌شه، به پزشک بگو.',
  'symptom.tip.mood_swings': 'اگه می‌تونی، کارهای غیرضروری این روزها رو کم کن و به خودت فرصت استراحت بده.',
  'symptom.tip.irritability': 'چند دقیقه نفس آروم و کم کردن سروصدا و شلوغی دورت می‌تونه کمک کنه.',
  'symptom.tip.anxiety': 'چند دقیقه نفس آروم شکمی توی روز می‌تونه تنش رو کم کنه.',
  'symptom.tip.depression': 'به خودت فرصت بده؛ اگه این حس هر ماه سنگین برمی‌گرده، گفتنش به پزشک یا کسی که بهش اعتماد داری می‌تونه کمک کنه.',
  'symptom.tip.food_craving': 'میان‌وعدهٔ متعادل، بهتر از گرسنه موندن جلوی هوس خوراکی رو می‌گیره.',
  'symptom.tip.insomnia': 'کم کردن کافئین از بعدازظهر و کنار گذاشتن گوشی قبل از خواب می‌تونه کمک کنه.',
  'symptom.tip.acne': 'پوستت رو ملایم بشور و به جوش‌ها دست نزن.',
  'notifSettings.pushRelay.label': 'اعلان پس‌زمینه از طریق سرور',
  'notifSettings.pushRelay.desc': 'تا یادآوری‌ها حتی وقتی برنامه کاملاً بسته‌ست هم برسن. فقط یه توکن ناشناس (بدون هیچ دادهٔ سیکل یا سلامتی) روی یه سرور رله ثبت می‌شه؛ جزئیاتش توی «حریم خصوصی» هست.',
  'notifSettings.pushRelay.unsupported': 'مرورگرت از این قابلیت پشتیبانی نمی‌کنه.',
  'notifSettings.pushRelay.notConfigured': 'این قابلیت هنوز راه‌اندازی نشده.',
  'notifSettings.pushRelay.permissionDenied': 'مرورگر جلوی اعلان‌های دشتان رو گرفته. از تنظیمات مرورگر اجازه بده.',
  'notifSettings.pushRelay.subscribeFailed': 'اعلان پس‌زمینه فعال نشد. دوباره امتحان کن.',
  'notifSettings.pushRelay.relayUnreachable': 'به سرور وصل نشدیم. اینترنتت رو چک کن و دوباره امتحان کن.',
  'notifSettings.pushRelay.genericFail': 'فعال نشد. دوباره امتحان کن.',
  'notifSettings.body.pwaNote': 'اعلان‌ها وقتی برنامه روی صفحهٔ اصلی نصب شده باشه منظم‌تر می‌رسن. «یادآوری ثبت روزانه» از همه دقیق‌تره؛ بقیه ممکنه روی بعضی گوشی‌ها، وقتی برنامه کاملاً بسته‌ست، دیرتر برسن.',
  'postpartumSettings.header.title': 'بارداری و بعد از زایمان',
  'postpartumSettings.header.closeAriaLabel': 'بستن',
  'postpartumSettings.currentlyPregnant.label': 'الان باردارم',
  'postpartumSettings.currentlyPregnant.desc': 'اگه این رو روشن کنی، دشتان پیش‌بینی سیکل رو متوقف می‌کنه، چون از روی اطلاعات قبل از بارداریه. تاریخ لازم نیست؛ همین که روشنش کنی کافیه. بعد از زایمان، تاریخش رو همین‌جا پایین‌تر ثبت کن.',
  'postpartumSettings.fromDate.label': 'از چه تاریخی',
  'postpartumSettings.delivery.intro': 'اگه تازه زایمان کردی، تاریخش رو اینجا ثبت کن. دشتان مدتی پیش‌بینی سیکل رو متوقف می‌کنه، چون اطلاعات قبل از بارداری دیگه دقیق نیست، و خونریزی‌های اول این دوره رو خونریزی پس از زایمان حساب می‌کنه، نه پریود.',
  'postpartumSettings.delivery.saveDate': 'ثبت تاریخ زایمان',
  'postpartumSettings.delivery.recordedDate': 'تاریخ زایمان ثبت‌شده',
  'postpartumSettings.breastfeeding.label': 'فقط شیر خودم رو می‌دم',
  'postpartumSettings.breastfeeding.desc': 'یعنی بدون شیر خشک یا غذای کمکی. برای نشون دادن وضعیت پیشگیری با شیردهی (LAM) لازمه.',
  'postpartumSettings.lam.label': 'پیشگیری با شیردهی (LAM)',
  'postpartumSettings.lam.active': 'فقط شیر خودت رو می‌دی، کمتر از ۶ ماه از زایمانت گذشته و پریودت برنگشته؛ پس شرایط LAM الان برقراره. با کوچک‌ترین تغییر (شروع پریود، کم شدن شیردهی، گذشتن از ۶ ماه) این شرایط از بین می‌ره. دشتان برگشتن پریود و رسیدن به ۶ ماه رو خودش می‌فهمه؛ اگه شیر خشک یا غذای دیگه‌ای شروع کردی، «فقط شیر خودم رو می‌دم» رو خاموش کن.',
  'postpartumSettings.lam.inactive': 'شرایط LAM الان برقرار نیست (یا فقط شیر خودت رو نمی‌دی، یا بیشتر از ۶ ماه از زایمان گذشته، یا پریودت برگشته). برای پیشگیری مطمئن از بارداری، دربارهٔ روش‌های پزشکی با پزشک یا ماما مشورت کن.',
  'postpartumSettings.delivery.clearDate': 'حذف این تاریخ',
  'postpartumSettings.pregnancyEnd.cancel': 'نه، برگرد',
  'postpartumSettings.pregnancyEnd.confirm': 'بله، تموم شده',
  'postpartumSettings.pregnancyEnd.button': 'بارداریم تموم شد',
  'postpartumSettings.pregnancyEnd.desc': 'اگه بارداریت بدون زایمان تموم شده، اینجا ثبتش کن. دشتان نمی‌پرسه چطور یا چرا؛ فقط تاریخ رو نگه می‌داره تا پیش‌بینی‌های بعدی درست بمونن.',
  'mrsSettings.header.title': 'پرسش‌نامهٔ علائم یائسگی (MRS)',
  'mrsSettings.header.closeAriaLabel': 'بستن',
  'mrsSettings.header.intro': 'این پرسش‌نامهٔ استاندارد شدت ۱۱ علامت رایج سال‌های نزدیک یائسگی و خود یائسگی رو توی سه دسته می‌سنجه. پیشنهاد می‌کنیم هر چند هفته تا چند ماه یه بار دوباره پرش کنی تا بتونی تغییرها رو مقایسه کنی. ابزار تشخیص نیست، ولی می‌تونی نتیجه‌ش رو به پزشک یا مامات نشون بدی.',
  'mrsSettings.form.newAssessment': 'ثبت ارزیابی جدید',
  'mrsSettings.domain.somatic': 'جسمی',
  'mrsSettings.domain.psychological': 'روانی',
  'mrsSettings.domain.urogenital': 'ادراری‌تناسلی',
  'mrsSettings.form.answeredCount': 'به {answered} از {total} مورد جواب دادی',
  'mrsSettings.form.submit': 'ثبت ارزیابی',
  'mrsSettings.history.title': 'ارزیابی‌های قبلی',
  'mrsSettings.history.totalScore': '{date}: نمرهٔ کل {score} از ۴۴',
  'mrsSettings.history.scoreBreakdown': 'جسمی {somatic} · روانی {psychological} · ادراری‌تناسلی {urogenital}',
  'mrsSettings.delta.noChange': ' · مثل دفعهٔ قبل',
  'mrsSettings.delta.increase': ' · {delta}+ نسبت به دفعهٔ قبل',
  'mrsSettings.delta.decrease': ' · {delta} نسبت به دفعهٔ قبل',
  'mrsSettings.history.deleteAriaLabel': 'حذف این ارزیابی',
  'symptomSettings.header.title': 'انتخاب علائم',
  'symptomSettings.header.closeAriaLabel': 'بستن انتخاب علائم',
  'symptomSettings.header.intro': 'علامت‌هایی رو روشن کن که می‌خوای موقع ثبت روزانه ببینی.',
  'symptomSettings.action.defaultBtn': 'علائم پیش‌فرض',
  'symptomSettings.action.allBtn': 'نمایش همهٔ علائم',
  'notifCenter.header.title': 'اعلان‌ها',
  'notifCenter.action.markReadAriaLabel': 'خوندمش',
  'notifCenter.action.view': 'ببین',
  'notifCenter.section.new': 'تازه‌ها',
  'notifCenter.section.empty': 'فعلاً اعلان تازه‌ای نداری.',
  'notifCenter.section.old': 'دیده‌شده‌ها',
  'errorBoundary.screen.title': 'یه مشکلی پیش اومد',
  'errorBoundary.screen.body': 'نگران نباش؛ داده‌هات روی همین گوشی ذخیره شده و این خطا پاکشون نکرده. صفحه رو دوباره باز کن.',
  'errorBoundary.action.reload': 'باز کردن دوباره',

  // --- Batch 2: Expert Assistant & DataTab ---
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — must be reviewed before shipping to real users.

  // --- Batch 3: Insights & App ---
  // Discharge character (added 2026-08-30, audit item C3). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  //
  // ⚠️ NO OPTION MAY NAME A CONDITION. Every one of these is a strong pointer to a specific
  // diagnosis — a fishy odour to bacterial vaginosis, thick curd-like discharge to candidiasis —
  // and naming them is precisely what CDC 2021 says users cannot reliably act on: prior
  // clinician-diagnosed VVC does not improve self-diagnosis accuracy, and treating on a guess
  // delays treatment of other causes. The labels therefore describe APPEARANCE AND SMELL only.
  // Same rule as the vulvovaginal symptom-context copy; see engine.js's vaginalSymptomNote.
  //
  // The subtitle must keep saying this is SEPARATE from the mucus picker above it. The two sit
  // adjacent and answer superficially similar questions, and a user who thinks she has already
  // answered will skip one of them.
  'discharge.card.subtitle': 'این رو فقط وقتی پر کن که چیزی غیرعادی به نظر میاد؛ با ترشحات بالای صفحه فرق داره.',
  'discharge.card.footnote': 'دشتان تشخیص نمی‌ده؛ فقط ثبت می‌کنه تا بتونی به پزشک دقیق بگی چی دیدی.',
  'discharge.label.consistency': 'ظاهر',
  'discharge.label.odor': 'بو',
  'discharge.aria.consistency': 'ظاهر ترشحات',
  'discharge.aria.odor': 'بوی ترشحات',
  'discharge.consistency.thick_curd_white': 'سفید و پنیری',
  'discharge.consistency.thin_gray': 'رقیق و خاکستری',
  'discharge.consistency.frothy_yellow_green': 'کف‌آلود، زرد یا سبز',
  'discharge.consistency.normal': 'مثل همیشه',
  'discharge.odor.fishy': 'بوی ماهی',
  'discharge.odor.yeasty_sweet': 'شیرین یا خمیری',
  'discharge.odor.none': 'بی‌بو',
  // clinicalCoOccurrence (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, and the
  // most constrained copy on this list after the safety-boundary strings. Three rules:
  //   1. NAME NO CONDITION AND NO PROBABILITY. The card's only claim is that several patterns
  //      recurred together. Anything more requires a clinical prior this app does not have.
  //   2. The axis labels describe WHAT SHE LOGGED, in her words, not clinical terms. «درد مکرر»,
  //      never «دیسمنوره». A user reading a diagnosis-shaped word here will hear a diagnosis.
  //   3. It must not end on a bare "see a doctor". Many of this app's users cannot act on that
  //      immediately, and an urgent-sounding instruction with no content produces anxiety with
  //      nowhere to put it. The body points at the question list, and the button goes there.
  'insights.coOccurrence.title': 'چند الگو هم‌زمان تکرار شده',
  'insights.coOccurrence.body': 'دشتان {count} الگوی جدا دیده که هر کدوم چند سیکل پشت سر هم تکرار شدن و هم‌زمان با هم بودن:',
  'insights.coOccurrence.axis.pain': 'دردی که چند سیکل پشت سر هم ثبت کردی و شدتش کم نبوده',
  'insights.coOccurrence.axis.bleedVolume': 'خونریزی سنگین، بر اساس شمارشی که خودت ثبت کردی',
  'insights.coOccurrence.axis.bleedPattern': 'لکه‌بینی توی روزهای قبل از پریود که تکرار می‌شه',
  'insights.coOccurrence.axis.vulvovaginal': 'علائم واژن که مرتب برمی‌گردن',
  'insights.coOccurrence.axis.ovulation': 'الگوی تخمک‌گذاری که توی چند سیکل غیرمعمول بوده',
  // The footer is the load-bearing sentence: it says why the card exists (concurrency, not
  // severity) without implying what the concurrence MEANS. Removing it turns a "these are worth
  // raising together" card into an unexplained alarm.
  'insights.coOccurrence.footer': 'هیچ‌کدوم از این‌ها به‌تنهایی لزوماً نشونهٔ مشکلی نیست و دشتان هم چیزی رو تشخیص نمی‌ده. نکتهٔ مهم، هم‌زمان بودنشونه. اگه این فهرست رو دفعهٔ بعد پیش پزشک ببری، بررسی براش راحت‌تر می‌شه.',
  'insights.coOccurrence.action': 'دیدن سؤال‌های پیشنهادی برای پزشک',
  'insights.coOccurrence.dismiss': 'باشه، فهمیدم',
  // painPatternNote (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // Two constraints on any rewrite, both semantic rather than tonal:
  //   - `cyclic` must NOT read as a finding. Period pain is near-universal; the sentence has to
  //     say plainly that it is common and not by itself a sign of a problem, BEFORE it says the
  //     recurrence is worth raising. Dropping that clause turns an ordinary observation into an
  //     alarm for most of the user base.
  //   - Neither branch may name a condition (endometriosis above all), whatever the shape
  //     suggests — same rule as the vulvovaginal copy, same reason.
  'insights.painPattern.title': 'درد بیشتر چه روزهایی میاد؟',
  'insights.painPattern.cyclic': 'توی {cycles} سیکل اخیر، دردی که ثبت کردی بیشتر توی روزهای پریودت بوده. درد پریود خیلی شایعه و به‌خودی‌خود نشونهٔ مشکلی نیست. اما وقتی هر ماه برمی‌گرده و شدتش رو «متوسط» یا بیشتر ثبت کردی، ارزش داره دفعهٔ بعد به پزشک یا مامات بگی؛ هم برای بررسی، هم چون راه‌های مؤثری برای کنترلش هست. این تشخیص نیست؛ فقط یه الگوی زمانیه.',
  'insights.painPattern.cyclicSevere': 'توی {cycles} سیکل اخیر، دردی که ثبت کردی بیشتر توی روزهای پریودت بوده و شدتش «متوسط» یا بیشتر. دردی که با مسکن آروم نمی‌شه یا جلوی کارهای روزمره‌ت رو می‌گیره، نباید طبیعی حساب بشه. ارزش داره زودتر به پزشک یا مامات بگی؛ هم برای پیدا کردن علتش، هم چون راه‌های مؤثری برای کنترلش هست. این تشخیص نیست؛ فقط یه الگوی زمانیه.',
  'insights.painPattern.cyclicLowIntensity': 'توی {cycles} سیکل اخیر، دردی که ثبت کردی بیشتر توی روزهای پریودت بوده. حتی اگه معمولاً «خفیف» ثبتش کردی، الگوی زیر توی ثبت‌هات دیده می‌شه و ارزش داره دفعهٔ بعد به پزشک یا مامات بگی. خیلی‌ها یاد گرفتن درد پریود رو هر چقدر هم باشه «طبیعی» بدونن و کمتر از واقع ثبتش کنن، در حالی که همین الگوها نشون می‌ده ارزش بررسی داره. این تشخیص نیست؛ فقط یه الگوی زمانیه.',
  'insights.painPattern.nonCyclic': 'توی {cycles} سیکل اخیر، دردی که ثبت کردی فقط توی روزهای پریودت نبوده و بقیهٔ روزهای سیکل هم تکرار شده. وقتی درد لگن به سیکل ربط نداشته باشه، پزشک معمولاً هم رحم و تخمدان‌ها رو بررسی می‌کنه و هم دلیل‌های دیگه رو؛ از گوارش و مثانه تا عضلات شکم و کف لگن. این تشخیص نیست، ولی همین که درد به پریود محدود نیست، به پزشکت کمک می‌کنه.',
  'insights.painPattern.nonCyclicLowIntensity': 'توی {cycles} سیکل اخیر، دردی که ثبت کردی فقط توی روزهای پریودت نبوده و بقیهٔ روزهای سیکل هم تکرار شده، حتی اگه معمولاً «خفیف» ثبتش کردی. وقتی درد لگن به سیکل ربط نداشته باشه، پزشک معمولاً هم رحم و تخمدان‌ها رو بررسی می‌کنه و هم دلیل‌های دیگه رو. این تشخیص نیست، ولی همین الگو به پزشکت کمک می‌کنه.',
  'insights.painPattern.unilateral': 'بیشتر این روزها درد رو سمت {side} ثبت کردی؛ این رو هم به پزشک بگو.',
  'insights.painPattern.midline': 'بیشتر این روزها درد رو وسط ثبت کردی؛ این رو هم به پزشک بگو.',
  'insights.painPattern.side.left': 'چپ',
  'insights.painPattern.side.right': 'راست',
  'insights.painPattern.worsening': 'این درد توی سیکل‌های اخیرت شدیدتر از قبل شده؛ این رو هم بگو.',
  'insights.painPattern.lingering': 'این درد گاهی تا چند روز بعد از پریودت هم ادامه داشته؛ این رو هم بگو.',
  'insights.painPattern.reliefFailed': 'توی چند سیکل، مسکن دردت رو آروم نکرده؛ این رو حتماً به پزشک بگو.',
  'insights.painPattern.dailyLifeImpact': 'توی چند سیکل، این درد نذاشته کارهای معمولت رو انجام بدی؛ این رو هم به پزشک بگو.',
  'insights.painPattern.dismiss': 'باشه، فهمیدم',
  'insights.summary3Cycles.title': 'خلاصهٔ ۳ سیکل اخیر',
  'insights.summary3Cycles.unitCycle': 'روز · سیکل',
  'insights.summary3Cycles.unitPeriod': 'روز · پریود',
  'insights.summary3Cycles.unitRegularity': 'نظم سیکل',
  'insights.cycleLength.title': 'طول سیکل‌ها',
  'insights.symptomPattern.title': 'علائمت کِی میان؟',
  'insights.symptomPattern.note': 'دشتان این الگو رو از روی تاریخ واقعی پریودهات و حداقل ۲ سیکل کامل پیدا می‌کنه، نه از روی یه ماه.',
  'insights.symptomPattern.premTitle': 'قبل از پریود',
  'insights.symptomPattern.inCycles': 'توی {count} سیکل',
  'insights.symptomPattern.toggleOpen': 'بستن توضیح',
  'insights.symptomPattern.toggleClose': 'چرا؟',
  'insights.symptomPattern.recurringTitle': 'تکراری، ولی بی‌ربط به فاز سیکل',
  'insights.symptomPattern.recurringNote': 'این علائم بارها ثبت شدن، ولی به فاز خاصی از سیکل ربط ندارن.',
  // 2026-11-23 — the 'midcycle' verdict. UNREVIEWED clinical copy (the clinical-copy review list).
  // Says "middle of the cycle", never "ovulation": the window is counted back from her next real
  // period, not from a confirmed ovulation.
  'insights.symptomPattern.midTitle': 'وسط سیکل',
  // 2026-11-24 — shown when every logged symptom is 'insufficient'. Unreviewed; names nothing clinical.
  'insights.symptomPattern.notYetNote': 'هنوز داده کافی نیست تا معلوم بشه این علائم به سیکل ربط دارن یا نه. اگه چند سیکل دیگه ثبت کنی، حتی روزهایی که علامتی نداری، کمک می‌کنه.',
  'insights.symptomPattern.midNote': 'این علائم رو وسط سیکل، یعنی حدود دو هفته قبل از پریود بعدی، بیشتر از روزهای دیگه ثبت کردی.',
  'insights.drsp.moreDetailsTitle': 'بخش‌های بعدی فرم رو هم پر کن',
  'insights.drsp.moreDetailsBody': 'توی این سیکل بیشتر احساسات اصلیت رو ثبت کردی. اگه روزهای آینده بخش‌های بعدی فرم رو هم پر کنی، الگوی خواب، انرژی و تغییرات جسمیت هم پیدا می‌شه.',
  'insights.drsp.title': 'الگوی علائم، بر پایهٔ پرسش‌نامهٔ DRSP',
  'insights.drsp.note': 'این بخش از روی فرم روزانهٔ DRSP حساب می‌شه، جدا از «علائم و درد» بالا. دشتان از روی این داده‌ها چیزی رو تشخیص نمی‌ده.',
  'insights.drsp.safetyNote': 'اگه این روزها به آسیب زدن به خودت فکر می‌کنی یا خیلی ناامیدی، منتظر ویزیت بعدی نمون و همین حالا از یه متخصص یا اورژانس کمک بگیر.',
  'insights.drsp.patternCount': 'توی {passed} سیکل از {evaluated} سیکل',
  'insights.drsp.persistentCount': 'توی {persistent} از {evaluated} سیکل، بعد از تموم شدن خونریزی کامل فروکش نکرده',
  'insights.drsp.persistentAdvice': 'حتماً به پزشکت بگو. اینکه علائم توی کل سیکل ادامه دارن، نه فقط قبل از پریود، می‌تونه روی انتخاب درمان اثر بذاره.',
  'insights.drsp.noPatternSummary': 'توی چیزهایی که این چند سیکل ثبت کردی، برای این موارد الگوی مشخصی دیده نشد: {domains}.',
  'insights.drsp.noPatternItem': '{name}: معمولاً قبل از پریود در حد «{premLevel}» و بعد از پایان خونریزی در حد «{postLevel}» بوده.',
  'insights.drsp.noPatternBasis': 'به‌طور میانگین بر پایهٔ {premDays} روز ثبت قبل از پریود و {postDays} روز بعد از پایان خونریزی',
  'insights.drsp.insufficient': 'برای این سیکل هنوز نمی‌شه چیزی گفت؛ چند روز دیگه، هم قبل از پریود و هم بعد از پایان خونریزی، ثبت کن.',
  // Task 22 (2026-09-06): render engine.js's already-computed drspSpans day-count progress
  // (premRatedDays/premRequired/postRatedDays/postRequired). New copy, moved alongside — not a
  // reword of insights.drsp.insufficient above, which stays byte-identical. NOT-YET-NATIVE-
  // SPEAKER/CLINICIAN-REVIEWED, same bar as the rest of this file's DRSP copy.
  'insights.drsp.progressPrem': 'روزهای ثبت‌شده قبل از پریود: {rated} از {required} روز لازم.',
  'insights.drsp.progressPost': 'روزهای ثبت‌شده بعد از پریود: {rated} از {required} روز لازم.',
  'insights.history.title': 'پریودهای قبلی',
  // 2026-09-20: the list used to render six cycles flat. Three plus an expander, per test-user
  // report — six pushed the annual-report section below it off the first screenful entirely.
  'insights.history.showMore': 'نمایش بیشتر',
  'insights.history.showLess': 'نمایش کمتر',
  'insights.history.days': '{count} روز',
  'insights.history.symptomsLabel': 'علائم',
  'insights.history.noSymptoms': 'علامتی ثبت نشده',
  'insights.history.notesLabel': 'یادداشت',
  'insights.history.noNotes': 'یادداشتی ثبت نشده',
  'insights.annualReports.title': 'گزارش‌های سالانه',
  'insights.annualReports.doctorReport': 'گزارش پزشک',
  'insights.annualReports.viewReport': 'دیدن گزارش',
  'insights.annualReports.noData': 'برای این سال چیزی ثبت نشده.',
  'insights.annualReports.dataTabLabel': 'بخش «داده‌ها»',
  // Per-year delete (decision D4, 2026-09-07). FOUR semantic constraints on the confirm string,
  // none of them stylistic — this is the last thing between her and an irreversible loss:
  //   (a) it must state the COUNT of days, not just the year. "Delete 1405?" is a question she can
  //       answer wrongly because she is guessing what is in it; «۲۱۴ روز» is not.
  //   (b) it must say the deletion cannot be undone, plainly, with no softening.
  //   (c) it must NOT tell her to make a backup first. The forced-export design was considered and
  //       rejected: a woman deleting a year is often deleting it BECAUSE she does not want it to
  //       exist, and under this app's threat model an unexpected file on the device is its own
  //       exposure. Naming the count is the protection; nudging her to write it down is not.
  //   (d) it must not reassure. No «نگران نباش» — this one really is destructive.
  'insights.annualReports.deleteYearAria': 'حذف همهٔ داده‌های سال {year}',
  'insights.annualReports.deleteYearConfirm': 'همهٔ داده‌های سال {year} حذف بشه؟ {count} روز ثبت‌شده پاک می‌شه و دیگه برنمی‌گرده.',
  'insights.annualReports.deleteYearDone': '{count} روز از سال {year} حذف شد.',
  // Shown when the delete matched nothing. Deliberately not phrased as success — see the callback's
  // own comment: 0 is a real answer, and rendering it as «حذف شد» would be a false report.
  'insights.annualReports.deleteYearNothing': 'چیزی برای حذف پیدا نشد.',
  'insights.disclaimer.title': 'دشتان روش پیشگیری از بارداری نیست.',
  'insights.disclaimer.body': 'پیش‌بینی‌های دشتان از روی تقویم و نشونه‌های بدنت حساب می‌شه. برای پیشگیری از بارداری بهشون تکیه نکن، چون زمان تخمک‌گذاری ممکنه به دلیل‌های مختلف جابه‌جا بشه.',
  'app.shell.loading': 'داره باز می‌شه…',
  'app.alert.pushRelayFailed': 'اعلان پس‌زمینه فعال نشد؛ از تنظیمات می‌تونی خودت روشنش کنی.',
  'app.banner.storageUnavailable': 'این گوشی الان نمی‌ذاره چیزی ذخیره بشه؛ اطلاعاتت فقط تا وقتی این صفحه بازه می‌مونه.',
  'app.alert.saveFailed': 'آخرین تغییرت روی گوشی ذخیره نشد. کمی فضای گوشی رو خالی کن و دوباره امتحان کن.',
  'app.banner.storageCleared': 'مرورگر اطلاعات ذخیره‌شدهٔ دشتان رو از روی این گوشی پاک کرده. تقصیر تو نیست. اگه فایل پشتیبان داری، از بخش «داده‌ها» برش گردون.',
  'app.ping.profileUpdated': 'پروفایلت به‌روز شد.',
  'app.ping.profileWelcome': 'خوش اومدی! اولین پیش‌بینی سیکلت آماده‌ست.',
  'app.ping.profileWelcomeNoPeriod': 'خوش اومدی! هر وقت پریودت شروع شد، روز اولش رو ثبت کن.',
  'app.ping.profileWelcomePlain': 'خوش اومدی!',
  'app.banner.storageWarningDetailed': 'این گوشی الان نمی‌ذاره چیزی ذخیره بشه؛ اطلاعاتت فقط تا وقتی این صفحه بازه می‌مونه و با بستن یا رفرش از بین می‌ره. از حالت ناشناس مرورگر بیا بیرون یا کمی فضای گوشی رو خالی کن.',
  'app.banner.storageRestored': 'مرورگر حافظهٔ اصلی برنامه رو پاک کرده بود؛ اطلاعاتت از نسخهٔ پشتیبان روی همین گوشی برگشت. برای اطمینان، از بخش «داده‌ها» یه فایل پشتیبان بگیر.',
  // Added 2026-09-05 (mirror-health banner). Two constraints on any rewrite, both semantic:
  // (1) it must NOT say her entries aren't being saved — they are; that sentence belongs to
  //     'app.banner.storageWarningDetailed' and must keep meaning only that.
  // (2) it must name the action (export a backup / free space), because unlike the two alerts
  //     above there is something she can actually do that helps.
  'app.banner.storageBackupAtRisk': 'اطلاعاتت ذخیره می‌شه، ولی چون حافظهٔ مرورگر پر شده، نسخهٔ پشتیبان روی خود گوشی دیگه به‌روز نمی‌شه. از بخش «داده‌ها» یه فایل پشتیبان بگیر و کمی فضای گوشی رو خالی کن.',
  'app.banner.persistWarning': 'از بخش «داده‌ها» یه فایل پشتیبان بگیر. اطلاعاتت فقط توی همین مرورگره و اگه پاک بشه، بدون پشتیبان برنمی‌گرده.',
  'app.banner.close': 'بستن این پیام',
  // Shown before the browser's own permission dialog (NotifPermissionCard.jsx).
  'notifAsk.card.title': 'یادآورها رو روشن کنیم؟',
  'notifAsk.card.body': 'با اجازهٔ تو، دشتان نزدیک پریودت و برای کارهایی مثل ویزیت پزشک و پشتیبان‌گیری بهت خبر می‌ده. متن یادآورها پنهان می‌مونه، مگه خودت از تنظیمات عوضش کنی.',
  'notifAsk.card.allow': 'روشن کن',
  'notifAsk.card.later': 'فعلاً نه',
  'app.nav.notifsAria': 'اعلان‌ها',
  'app.nav.notifsUnreadAria': 'اعلان‌ها ({count} خوانده‌نشده)',
  'app.nav.settingsAria': 'تنظیمات',
  'app.nav.quickLockAria': 'قفل فوری',
  'app.nav.quickLockTitle': 'قفل فوری',
  'app.nav.mainAria': 'منوی اصلی',
  'app.tabs.calendar': 'تقویم',
  'app.tabs.insights': 'تحلیل',
  'app.tabs.games': 'استراحت',
  'app.tabs.data': 'داده‌ها',
  'app.tabs.settings': 'تنظیمات',
  'app.tabs.notifications': 'اعلان‌ها',
  'app.tabs.doctor': 'پزشک',
  'app.tabs.tests': 'آزمایش',

  // --- Digital Twin / Vitality tab ---
  'twin.actions.title': 'پیشنهادهای امروز',

  // --- Twin action titles, descriptions, and explanations ---
  'twin.action.walk20.title': 'پیاده‌روی ۲۰ دقیقه‌ای',
  'twin.action.walk20.desc': 'یه پیاده‌روی با سرعت دلخواه خودت، توی محله یا پارک.',
  'twin.action.walk20.why': 'حرکت ملایم خون رو به جریان می‌ندازه و حال آدم رو عوض می‌کنه.',
  'twin.action.iron.title': 'غذای آهن‌دار',
  'twin.action.iron.desc': 'عدس، اسفناج، گوشت قرمز یا تخم‌مرغ.',
  'twin.action.iron.why': 'کمک می‌کنه آهنی که با خونریزی پریود از دست می‌ره جبران بشه.',
  'twin.action.magnesium.title': 'خوراکی منیزیم‌دار',
  'twin.action.magnesium.desc': 'شکلات تلخ، بادام، آووکادو یا موز.',
  'twin.action.magnesium.why': 'منیزیم برای کار عضلات و اعصاب لازمه و ممکنه به شل شدن عضلات و خواب بهتر کمک کنه.',
  'twin.action.hydrationGoal.title': 'آب کافی',
  'twin.action.hydrationGoal.desc': 'سعی کن امروز ۸ لیوان آب بخوری.',
  'twin.action.hydrationGoal.why': 'بدنت برای خوب کار کردن آب کافی لازم داره.',
  'twin.action.omega3.title': 'امگا-۳',
  'twin.action.omega3.desc': 'به غذات ماهی، گردو یا تخم کتان اضافه کن.',
  'twin.action.omega3.why': 'امگا-۳ به سلامت قلب و مغز کمک می‌کنه.',
  'twin.action.fiber.title': 'فیبر بیشتر',
  'twin.action.fiber.desc': 'به وعده‌ت میوه، سبزیجات یا حبوبات اضافه کن.',
  'twin.action.fiber.why': 'فیبر گوارش رو بهتر می‌کنه و انرژیت رو یکنواخت‌تر نگه می‌داره.',
  'twin.action.anti_inflammatory.title': 'غذای ضدالتهاب',
  'twin.action.anti_inflammatory.desc': 'زردچوبه، زنجبیل یا چای سبز.',
  'twin.action.anti_inflammatory.why': 'این خوراکی‌ها توی روزهای پرفشار به بدن کمک می‌کنن.',
  'twin.action.vitaminC.title': 'ویتامین C',
  'twin.action.vitaminC.desc': 'پرتقال، کیوی، فلفل دلمه‌ای یا توت‌فرنگی.',
  'twin.action.vitaminC.why': 'ویتامین C به سیستم ایمنی و جذب آهن کمک می‌کنه.',
  'twin.action.calcium.title': 'کلسیم',
  'twin.action.calcium.desc': 'شیر، ماست، پنیر یا سبزی‌های برگ‌سبز.',
  'twin.action.calcium.why': 'استخوان‌ها و دندان‌ها برای سالم موندن کلسیم لازم دارن.',
  'twin.action.windDown.title': 'آماده شدن برای خواب',
  'twin.action.windDown.desc': '۳۰ دقیقه قبل از خواب، گوشی و صفحه‌های نورانی رو کنار بذار.',
  'twin.action.windDown.why': 'نور آبی که کمتر بشه، بدنت راحت‌تر آمادهٔ خواب می‌شه.',
  'twin.action.screenReduce.title': 'گوشی کمتر',
  'twin.action.screenReduce.desc': 'امشب یه ساعت زودتر گوشی رو کنار بذار.',
  'twin.action.screenReduce.why': 'مغزت برای استراحت واقعی باید کمی از صفحه دور باشه.',
  'twin.action.sleepTiming.title': 'ساعت خواب ثابت',
  'twin.action.sleepTiming.desc': 'سعی کن هر شب سر یه ساعت بخوابی.',
  'twin.action.sleepTiming.why': 'وقتی ساعت خوابت ثابت باشه، خیلی بهتر می‌خوابی.',
  'twin.action.powerNap.title': 'چرت کوتاه',
  'twin.action.powerNap.desc': '۱۵ تا ۲۰ دقیقه چشم‌هات رو ببند.',
  'twin.action.powerNap.why': 'یه چرت کوتاه انرژی بعدازظهرت رو برمی‌گردونه.',
  'twin.action.sleepEnvironment.title': 'اتاق خواب آروم',
  'twin.action.sleepEnvironment.desc': 'اتاق رو تاریک، خنک و ساکت کن.',
  'twin.action.sleepEnvironment.why': 'اتاق مناسب کمک می‌کنه خوابت عمیق‌تر بشه.',
  // New micro-habit candidates (Digital Twin plan Section 4, 2026-09-21). Drafted in Persian
  // directly (not translated from English), same register as the existing cultural_* set.
  // UNREVIEWED — see the clinical-copy review list.
  'twin.action.crampHeatBreath.title': 'گرما + نفس آروم',
  'twin.action.crampHeatBreath.desc': 'کیسهٔ آب گرم رو بذار روی شکمت و هم‌زمان ۱۰ بار ۴ ثانیه نفس بکش تو و ۶ ثانیه بده بیرون.',
  'twin.action.crampHeatBreath.why': 'گرما عضلات رو شل می‌کنه و خون رو بهتر به جریان می‌ندازه؛ نفس آروم هم می‌تونه تحمل گرفتگی رو راحت‌تر کنه.',
  'twin.action.shoulderRoll.title': 'چرخوندن شونه‌ها',
  'twin.action.shoulderRoll.desc': 'همین‌جا که نشستی، ۱۰ بار شونه‌هات رو آروم به عقب بچرخون.',
  'twin.action.shoulderRoll.why': 'زیاد نشستن شونه و گردن رو سفت می‌کنه؛ همین حرکت کوتاه خون رو به جریان می‌ندازه.',
  'twin.action.bedtimeShift.title': 'امشب ۳۰ دقیقه زودتر بخواب',
  'twin.action.bedtimeShift.desc': 'امشب چراغ‌ها رو ۳۰ دقیقه زودتر از همیشه خاموش کن و برو توی تخت.',
  'twin.action.bedtimeShift.why': 'بعضی‌ها روزهای قبل از پریود سبک‌تر و ناآروم‌تر می‌خوابن؛ زودتر خوابیدن می‌تونه کمی جبرانش کنه.',
  'twin.action.pelvicQuickTap.title': 'یه تمرین کوتاه کف لگن',
  'twin.action.pelvicQuickTap.desc': 'عضلات کف لگنت رو یه بار ۵ ثانیه منقبض کن و رها کن. همین‌جا هم می‌شه، کسی نمی‌فهمه.',
  'twin.action.pelvicQuickTap.why': 'تمرین‌های کوتاه و مکرر، عضلات کف لگن رو در طول روز فعال نگه می‌داره.',
  'twin.action.breathing.title': 'نفس آروم',
  'twin.action.breathing.desc': '۵ دقیقه نفس عمیق: ۴ ثانیه دم، ۴ ثانیه بازدم.',
  'twin.action.breathing.why': 'نفس آروم، سیستم عصبیت رو آروم می‌کنه.',
  'twin.action.journaling.title': 'نوشتن آزاد',
  'twin.action.journaling.desc': '۵ دقیقه هرچی توی ذهنته بنویس، بدون قضاوت.',
  'twin.action.journaling.why': 'نوشتن کمک می‌کنه احساساتت رو بهتر بفهمی و استرست کمتر بشه.',
  'twin.action.nature.title': 'کمی طبیعت',
  'twin.action.nature.desc': 'حتی ۱۰ دقیقه توی پارک یا حیاط.',
  'twin.action.nature.why': 'بودن توی طبیعت استرس رو کمتر و تمرکز رو بیشتر می‌کنه.',
  'twin.action.socialConnect.title': 'یه احوال‌پرسی',
  'twin.action.socialConnect.desc': 'با یه دوست یا عزیزت حرف بزن، حتی با یه پیام کوتاه.',
  'twin.action.socialConnect.why': 'ارتباط با آدم‌ها یکی از مهم‌ترین چیزها برای سلامت بلندمدته.',
  'twin.action.digitalDetox.title': 'یه ساعت بدون گوشی',
  'twin.action.digitalDetox.desc': 'یه ساعت گوشی و شبکه‌های اجتماعی رو کنار بذار.',
  'twin.action.digitalDetox.why': 'ذهنت هم گاهی لازم داره از گوشی دور باشه.',
  'twin.action.herbalTea.title': 'دمنوش',
  'twin.action.herbalTea.desc': 'یه فنجون بابونه، نعناع یا زنجبیل.',
  'twin.action.herbalTea.why': 'دمنوش گرم هم آب به بدنت می‌رسونه، هم آرامش‌بخشه.',
  'twin.action.electrolytes.title': 'الکترولیت',
  'twin.action.electrolytes.desc': 'آب با کمی نمک و لیمو، یا آب نارگیل.',
  'twin.action.electrolytes.why': 'الکترولیت‌ها به تعادل مایعات بدنت کمک می‌کنن.',
  'twin.action.waterTrack.title': 'یادداشت آب خوردن',
  'twin.action.waterTrack.desc': 'هر بار آب خوردی، یادداشت کن.',
  'twin.action.waterTrack.why': 'وقتی بدونی چقدر آب می‌خوری، راحت‌تر می‌تونی بیشترش کنی.',

  // --- Insights ---
  'insights.perimenopause.title': 'نشونه‌های احتمالی نزدیک شدن به یائسگی',
  'insights.perimenopause.early': 'توی سیکل‌های اخیرت، طول سیکل‌ها چند بار خیلی با هم فرق داشته و گرگرفتگی‌هایی هم ثبت کردی که به فاز خاصی از سیکل محدود نیستن. این دو کنار هم می‌تونه از نشونه‌های اولیهٔ پیرایائسگی (گذار به یائسگی) باشه، ولی دلیل‌های دیگه‌ای هم می‌تونه داشته باشه.',
  'insights.perimenopause.late': 'دو بار پشت سر هم، بیشتر از ۶۰ روز بدون پریود گذشته. این می‌تونه از نشونه‌های دیرتر گذار به یائسگی باشه، ولی دلیل‌های دیگه‌ای هم می‌تونه داشته باشه.',
  'insights.perimenopause.disclaimer': 'این تشخیص نیست. اگه خواستی، با پزشک یا مامات در میون بذار، یا توی «پروفایل من» مرحلهٔ زندگیت رو روی «فکر می‌کنم نزدیک یائسگی‌ام» بذار تا توضیح‌های مرتبط‌تری ببینی.',
  'insights.action.dismiss': 'باشه، فهمیدم',
  'insights.pbac.title': 'شدت خونریزی (PBAC)',
  'insights.pbac.latestScore': 'امتیاز آخرین پریود: {score}',
  'insights.pbac.noChange': 'بدون تغییر نسبت به قبلی',
  'insights.pbac.increase': '{delta}+ نسبت به قبلی',
  'insights.pbac.decrease': '{delta} نسبت به قبلی',
  'insights.pbac.menorrhagiaSignal': 'این چک‌لیست استاندارد پزشکی (Higham/PBAC) امتیاز ۱۰۰ یا بیشتر رو معمولاً نشونهٔ خونریزی سنگین (HMB) می‌دونه که ارزش بررسی داره. این لزوماً نشونهٔ مشکل نیست، ولی بد نیست دفعهٔ بعد به پزشکت بگی.',
  'insights.pbac.normalSignal': 'این عدد از حدی که این چک‌لیست برای خونریزی سنگین (HMB) در نظر می‌گیره پایین‌تره.',
  // insights.pbac.qualityOfLife (added 2026-09-07, decision D2) — NICE NG88's own definition, said
  // to her directly. THREE semantic constraints, none of them stylistic; a rewrite has to keep all
  // three or it re-creates the problem this key was added to fix:
  //   (a) it must say plainly that a number BELOW the threshold does not settle the question. That
  //       clause is the whole point — insights.pbac.normalSignal is factually correct and, standing
  //       alone, told a woman whose periods stop her working that she is fine.
  //   (b) it must name the impact criterion concretely (work / study / normal daily life) rather
  //       than an abstraction like «کیفیت زندگی», because the abstraction is what she will read as
  //       not applying to her.
  //   (c) it must NOT tip into the opposite error and imply something is wrong. It states what the
  //       criterion IS and that it is worth raising — never a diagnosis, same bar as every other
  //       clinical string in this app.
  'insights.pbac.qualityOfLife': 'یه نکتهٔ مهم: امروز «خونریزی سنگین» رو فقط با مقدارش نمی‌سنجن. اگه خونریزی جلوی کار، درس یا زندگی روزمره‌ت رو می‌گیره، مجبورت می‌کنه خونه بمونی، یا با خستگی و سرگیجهٔ زیاد همراهه، همین به‌تنهایی کافیه که به پزشک بگی؛ حتی اگه این عدد پایین‌تر از اون حد باشه.',
  'insights.pbac.screenerLink': 'پرسش‌نامهٔ خونریزی سنگین',
  'insights.mrs.title': 'پرسش‌نامهٔ علائم یائسگی (MRS)',
  'insights.mrs.latestAssessment': 'آخرین ارزیابی ({date}): نمرهٔ کل {total} از ۴۴',
  'insights.mrs.noChange': ' (مثل دفعهٔ قبل)',
  'insights.mrs.increase': ' ({delta}+ نسبت به دفعهٔ قبل)',
  'insights.mrs.decrease': ' ({delta} نسبت به دفعهٔ قبل)',
  'insights.mrs.viewInSettings': 'دیدن توی تنظیمات ←',
  'insights.ovulation.title': 'الگوی سیکل‌های اخیر',
  'insights.ovulation.anovulatory': 'توی چند سیکل اخیر، با اینکه دما رو منظم ثبت کردی، جهش واضحی دیده نشده. دمای پایه فقط یه نشونهٔ غیرمستقیمه و به‌تنهایی معلوم نمی‌کنه تخمک‌گذاری بوده یا نه. این گاهی برای هر کسی پیش میاد و بیشتر وقت‌ها نگران‌کننده نیست. اگه تکرار شد و برات مهم بود، به پزشک یا مامات بگو؛ یه آزمایش خون پروژسترون وسط فاز لوتئال (حدود یه هفته قبل از زمان پریود بعدی) می‌تونه تخمک‌گذاری رو دقیق‌تر بررسی کنه.',
  'insights.ovulation.shortLuteal': 'توی چند سیکل اخیری که جهش دما تأیید شده، فاصلهٔ تخمک‌گذاری تا شروع پریود کوتاه‌تر از معمول بوده (میانگین {avg} روز). دمای پایه فقط تخمین غیرمستقیمه و طول دقیق فاز لوتئال رو معلوم نمی‌کنه. این توی بعضی سیکل‌ها طبیعیه، ولی اگه تکرار شد و برات مهم بود، به پزشک یا مامات بگو؛ اندازه‌گیری پروژسترون وسط فاز لوتئال می‌تونه دقیق‌تر نشونش بده.',
  'insights.ovulation.veryShortHighphase': 'توی چند سیکل اخیر، جهش دما تأیید شده ولی دما بعد از تخمک‌گذاری خیلی کمتر از معمول بالا مونده. دمای پایه فقط یه نشونهٔ غیرمستقیمه و این رو قطعی نمی‌کنه؛ گاهی فقط خطای اندازه‌گیریه، نه اینکه فاز لوتئال واقعاً کوتاه باشه. اگه تکرار شد و برات مهم بود، یه آزمایش خون پروژسترون وسط فاز لوتئال می‌تونه نشون بده این کوتاهی واقعیه یا نه.',
  'insights.fullAnalysis.title': 'تحلیل کامل سیکل',
  'insights.analysis.backAria': 'برگشت',
  'insights.analysis.shortestUnit': 'روز · کوتاه‌ترین',
  'insights.analysis.averageUnit': 'روز · میانگین',
  'insights.analysis.longestUnit': 'روز · طولانی‌ترین',
  'insights.analysis.intensityAria': 'میانگین شدت خونریزی توی هر روز پریود',
  'insights.analysis.energyTitle': 'انرژی',
  'insights.analysis.energyAria': 'میانگین انرژی ثبت‌شده توی هر روز سیکل',
  'insights.analysis.topSymptomsTitle': 'علائمی که بیشتر ثبت کردی',
  'insights.bbtChart.title': 'نمودار دمای پایه (BBT)',
  'insights.bbtChart.cycleStart': 'سیکلی که {date} شروع شد',
  'insights.bbtChart.shiftConfirmedClear': 'نشونهٔ واضح',
  'insights.bbtChart.shiftConfirmedWeak': 'نشونهٔ ضعیف',
  'insights.bbtChart.shiftConfirmedNote': 'جهش دما تأیید شد ({strength}). خط‌چین افقی «خط پوشش» و خط عمودی زمان تخمینی تخمک‌گذاریه. دایره‌های توخالی (×) روزهایی‌ان که چیزی دما رو به هم زده و توی محاسبه نیومدن.',
  'insights.bbtChart.shiftPendingNote': 'توی این سیکل هنوز جهش پایداری توی دما دیده نشده. ثبت رو ادامه بده؛ سه دمای پشت سر هم بالاتر از خط پوشش، نشونهٔ احتمالی تخمک‌گذاریه.',
  'insights.cycleTrends.priorOvulatorySummary': 'توی {prior} سیکل اخیر، {ovulatory} بار تخمک‌گذاری با جهش دما تأیید شده.',

  // Insights — hero, cycle header & summary (unextracted pass)
  'insights.hero.title': 'سیکل تو',
  'insights.hero.periodLengthLabel': 'طول پریود',
  'insights.hero.cycleLengthLabel': 'طول سیکل',
  'insights.hero.daysUnit': '{count} روز',
  'insights.legend.fertile': 'باروری',
  'insights.legend.fertileOpen': 'باروری تأییدنشده',
  'insights.legend.today': 'امروز',
  'insights.legend.period': 'پریود',
  'insights.summary.title': 'خلاصهٔ سیکل',
  'insights.summary.periodIntensityLabel': 'شدت خونریزی',
  'insights.summary.pmsWindowLabel': 'روزهای PMS',
  'insights.summary.ovDayLabel': 'روز تخمک‌گذاری',
  'insights.summary.ovDayVal': 'روز {day}',
  'insights.summary.ovDayUnknown': 'نامشخص',
  'insights.summary.ovDayApprox': 'حدود روز {day}',
  'insights.summary.lutealPhaseLabel': 'فاز لوتئال',

  // Insights — flow level labels
  'insights.flow.spotting': 'لکه‌بینی',
  'insights.flow.light': 'کم',
  'insights.flow.medium': 'متوسط',
  'insights.flow.heavy': 'زیاد',

  // Insights — confidence badge, explainer & reasons
  'insights.confidence.badge': '{confidence}٪ اطمینان',
  'insights.confidence.whatIsTitle': '«اطمینان» یعنی چی؟',
  'insights.confidence.whatIsBody': 'این درصد می‌گه چقدر می‌تونی روی پیش‌بینی فاز و روزهای پیش رو حساب کنی. یه برآورد آماریه از روی ثبت‌های خودت، نه تشخیص پزشکی.',
  'insights.confidence.strictNote': 'عمداً سخت می‌گیریم: ترجیح می‌دیم عددی محتاطانه نشون بدیم تا عددی امیدوارکننده‌تر از واقعیت. برای همین، حتی وقتی ثبت‌هات خوبه، این عدد به این راحتی‌ها خیلی بالا نمی‌ره.',
  'insights.confidence.bbtTip': 'مطمئن‌ترین راه برای بالا بردنش اینه که هر روز صبح دمای پایه (BBT) رو منظم ثبت کنی. تا وقتی تخمک‌گذاری با جهش دما تأیید نشه، این عدد پایین‌تر می‌مونه.',
  'insights.confidence.hormonal': 'چون از پیشگیری هورمونی استفاده می‌کنی، نمی‌شه تخمک‌گذاری رو دنبال کرد و پیش‌بینی فقط از روی تقویمه؛ برای همین این عدد خیلی بالا نمی‌ره.',
  'insights.confidence.contraStopped': 'چون تازه پیشگیری هورمونی رو کنار گذاشتی، بدنت هنوز داره به ریتم خودش برمی‌گرده و تخمک‌گذاری این سیکل تأیید نشده؛ برای همین فعلاً این عدد رو پایین نگه داشتیم. اگه جهش دما تأیید بشه، می‌تونه بالاتر بره.',
  'insights.confidence.emergency': 'چون تازه قرص اورژانسی خوردی، ممکنه تخمک‌گذاری این سیکل چند روز عقب بیفته و هنوز تأیید نشده؛ برای همین فعلاً این عدد رو پایین نگه داشتیم. اگه جهش دما تأیید بشه، می‌تونه بالاتر بره.',
  'insights.confidence.missedDose': 'چون تازه یه نوبت از روش پیشگیریت رو فراموش کردی، ممکنه فعلاً کمتر از همیشه ازت محافظت کنه و تخمک‌گذاری این سیکل هم هنوز تأیید نشده؛ برای همین فعلاً این عدد رو پایین نگه داشتیم. اگه جهش دما تأیید بشه، می‌تونه بالاتر بره.',
  'insights.confidence.depoOverdue': 'چون بیشتر از ۱۵ هفته از آخرین آمپولت گذشته، ممکنه فعلاً کمتر از همیشه ازت محافظت کنه و تخمک‌گذاری این سیکل هم هنوز تأیید نشده؛ برای همین فعلاً این عدد رو پایین نگه داشتیم. اگه جهش دما تأیید بشه، می‌تونه بالاتر بره.',
  'insights.confidence.bbtShift': 'دمای پایه‌ت (BBT) توی این سیکل جهش واضحی داشته که تخمک‌گذاری رو تأیید می‌کنه؛ برای همین این پیش‌بینی توی بالاترین سطح اطمینانه.',
  'insights.confidence.irregular': 'چون طول سیکل‌های اخیرت خیلی با هم فرق داشته و هنوز نشونهٔ تأییدشده‌ای از تخمک‌گذاری (مثل جهش دما) ثبت نشده، این عدد پایینه. یعنی داده برای پیش‌بینی دقیق کافی نیست، نه اینکه لزوماً مشکلی هست.',
  'insights.confidence.default': 'این عدد از روی تعداد سیکل‌های ثبت‌شده و یکنواخت بودن طولشون حساب می‌شه؛ هرچی بیشتر و منظم‌تر ثبت کنی، دقیق‌تر می‌شه.',
  'insights.confidence.pastPeriods.hint': 'اگه یادته پریودهای قبلیت کِی شروع شدن، توی تقویم روز اولشون رو بزن و خونریزی رو ثبت کن.',
  'insights.confidence.pastPeriods.action': 'ثبت پریودهای قبلی',

  // Insights — stat reasoning rows
  'insights.accuracy.title': 'پیش‌بینی‌هام به‌طور میانگین {days} روز خطا داشته',
  'insights.accuracy.sub': 'از {count} سیکل اخیر، {tight} بار با حداکثر ۲ روز اختلاف درست گفتم.',
  'insights.accuracy.learningTitle': 'هنوز دارم سیکلت رو یاد می‌گیرم',
  'insights.accuracy.learningSub': 'بعد از چند سیکل می‌تونم بگم پیش‌بینی‌هام چقدر دقیق بودن.',
  'insights.accuracy.unreliableTitle': 'فعلاً تاریخ دقیقی نشون نمی‌دم',
  'insights.accuracy.unreliableSub': 'پیش‌بینی‌های دشتان برای تو به‌طور میانگین {days} روز خطا داشته؛ تا وقتی دقیق‌تر بشن، بازهٔ واقعی سیکل‌هات رو می‌بینی.',
  // The anchored pair: shown when ovulation is confirmed, where the interval figure is NOT this
  // prediction's error. Names the estimator, states what the number measures, claims no accuracy.
  'insights.accuracy.anchoredTitle': 'این سیکل از روی تخمک‌گذاری تأییدشده پیش‌بینی می‌شه',
  'insights.accuracy.anchoredSub': 'وقتی تخمک‌گذاری تأیید شده باشه، پیش‌بینی از همون تاریخ حساب می‌شه، نه از میانگین طول سیکل‌هات. طول سیکل‌هات به‌طور میانگین {days} روز بالا و پایین شده.',

  // Insights — empty state & toggles
  'insights.empty.eyebrow': 'تحلیل',
  'insights.empty.body': 'حداقل ۲ پریود ثبت کن تا تحلیل سیکلت اینجا بیاد.',
  'insights.empty.goToCalendar': 'رفتن به تقویم ←',
  'insights.action.less': 'کمتر',
  'insights.action.more': 'بیشتر',
  'insights.annualReports.viewYearAria': 'دیدن گزارش سال {year}',

  // Insights — pattern nudge cards
  'insights.hotFlash.title': 'گرگرفتگی‌هات',
  'insights.hotFlash.perimenopause': 'گرگرفتگی‌ای که به فاز خاصی از سیکل محدود نباشه، توی سال‌های نزدیک یائسگی شایع و طبیعیه و لزوماً نگران‌کننده نیست. اگه اذیتت می‌کنه یا زیاد تکرار می‌شه، به پزشک بگو؛ راه‌هایی برای کم کردنش هست.',
  'insights.hotFlash.general': 'گرگرفتگی ناگهانی قبل از پریود شایعه؛ ولی اگه به فاز خاصی از سیکل محدود نیست، ارزش داره دفعهٔ بعد به پزشک بگی. این لزوماً نشونهٔ مشکل نیست، ولی به پزشک کمک می‌کنه.',
  'insights.spotting.title': 'لکه‌بینی قبل از پریود',
  'insights.spotting.body': 'توی چند سیکل اخیر، چند روز قبل از شروع پریود لکه‌بینی سبک ثبت کردی که دشتان جدا از خود پریود حسابش کرده. این شایعه و لزوماً نشونهٔ مشکل نیست. توی یه مطالعه روی زنانی که برای ناباروری بررسی می‌شدن (Heitmann و همکاران، ۲۰۱۴)، تکرار این الگو با اندومتریوز مرتبط بوده؛ ولی این یافته برای زنان به‌طور کلی تأیید نشده. اگه ادامه داشت و برات مهم بود، دفعهٔ بعد به پزشک یا مامات بگو.',
  'insights.postcoital.body': '{count} بار، روز رابطه یا روز بعدش خونریزی یا لکه‌بینی ثبت کردی که پریود نبوده. یه بار ممکنه مهم نباشه، ولی وقتی تکرار می‌شه ارزش داره به پزشک بگی تا دهانهٔ رحم رو معاینه کنه و اگه لازم بود آزمایش عفونت بگیره. اگه می‌خوای این مورد توی خلاصهٔ پزشک هم بیاد، «فعالیت جنسی» رو توی گزارش روشن کن.',
  'insights.betweenPeriods.title': 'خونریزی بین پریودها',
  'insights.betweenPeriods.body': 'توی یه سال گذشته، چند بار بیرون از پریودت خونریزی یا لکه‌بینی ثبت کردی. بیشتر وقت‌ها علت ساده‌ای داره، ولی وقتی تکرار می‌شه ارزش داره به پزشک بگی تا اگه لازم بود دهانهٔ رحم رو معاینه کنه و آزمایش عفونت بگیره. اگه بعد از رابطهٔ جنسی خونریزی داری، این رو هم بهش بگو، حتی اگه فقط یه بار بوده.',
  'insights.offPeriodPain.body': 'توی {months} ماه از شش ماه گذشته، روزهایی که نه پریود بودی و نه نزدیکش، درد لگن ثبت کردی. درد لگنی که ماه‌ها طول می‌کشه و به پریود ربطی نداره یه مشکل واقعی و قابل‌درمانه، نه چیزی که باید تحملش کنی. ارزش داره با پزشک در میون بذاری.',
  'insights.offPeriodPain.bodyAll': 'توی هر شش ماه گذشته، روزهایی که نه پریود بودی و نه نزدیکش، درد لگن ثبت کردی. درد لگنی که ماه‌ها طول می‌کشه و به پریود ربطی نداره یه مشکل واقعی و قابل‌درمانه، نه چیزی که باید تحملش کنی. ارزش داره با پزشک در میون بذاری.',
  'insights.offPeriodPain.title': 'درد لگن بیرون از روزهای پریود',
  'insights.fertilityHelp.partners': 'هر دو نفر باید بررسی بشن، از جمله آزمایش مایع منی: تقریباً توی نصف زوج‌ها عامل مردانه هم نقش داره. این زمان از روزی حساب شده که هدف «بارداری» رو توی دشتان روشن کردی، نه لزوماً از روزی که اقدام رو شروع کردی.',
  'insights.fertilityHelp.irregular': 'پریودهات نامنظمه یا مدتی قطع شده. وقتی تخمک‌گذاری نامنظمه، راهنماهای پزشکی می‌گن برای باردار شدن یک سال صبر نکن و زودتر پیش پزشک برو؛ علت‌هاش بیشتر وقت‌ها درمان داره.',
  'insights.fertilityHelp.irregularOverdue': 'پریودهات نامنظمه و حدود {months} ماهه که هدف «بارداری» رو روشن کردی، یعنی بیشتر از یک سال. وقتی تخمک‌گذاری نامنظمه، راهنماهای پزشکی می‌گن حتی زودتر از یک سال پیش پزشک بری؛ پس بیشتر صبر نکن و همین حالا برای بررسی برو. علت‌هاش بیشتر وقت‌ها درمان داره.',
  'insights.fertilityHelp.time': 'حدود {months} ماهه که هدف «بارداری» رو روشن کردی. راهنماهای پزشکی می‌گن اگه زیر ۳۵ سالی، بعد از یک سال رابطهٔ منظم بدون پیشگیری، و اگه ۳۵ سال یا بیشتر داری، بعد از شش ماه پیش پزشک برو؛ و اگه بالای ۴۰ سالی یا مشکلی مثل اندومتریوز یا عفونت لگنی داری یا قبلاً داشتی، زودتر.',
  'insights.fertilityHelp.title': 'کِی برای باردار شدن کمک بگیری',
  'insights.postcoital.title': 'خونریزی بعد از رابطه',
  'insights.vaginal.title': 'علائم واژن',
  'insights.vaginal.postMenstrual': 'توی {count} سیکل اخیر، این علامت بیشتر توی روزهای بعد از پریودت ثبت شده تا بقیهٔ سیکل. خون پریود از محیط طبیعی این ناحیه قلیایی‌تره و تعادلش رو موقتاً به هم می‌زنه؛ برگشتن تعادل ممکنه چند روز بعد از پریود هم طول بکشه، برای همین این روزها برای بعضی‌ها حساس‌تره. این تشخیص نیست، فقط یه الگوی زمانیه؛ ولی چون زمان تکرار به بررسی کمک می‌کنه، ارزش داره دفعهٔ بعد به پزشک یا ماما بگی.',
  'insights.vaginal.premenstrual': 'توی {count} سیکل اخیر، این علامت بیشتر توی روزهای قبل از پریودت ثبت شده. این یه الگوی زمانیه، نه تشخیص؛ ولی همین که هر ماه سر یه زمان مشخص برمی‌گرده ارزش داره به پزشکت بگی، چون برای پیدا کردن علتش باید توی همون روزهای علامت‌دار معاینه بشی و نمونه بدی، نه اینکه از روی علائم حدس بزنی.',
  'insights.vaginal.noCycleAnchor': 'توی {count} ماه اخیر این علامت رو ثبت کردی. چون الان پیش‌بینی سیکلت متوقفه، دشتان نمی‌تونه بگه به فاز خاصی از سیکل ربط داره یا نه. بعد از زایمان و توی شیردهی، افت استروژن می‌تونه این ناحیه رو خشک و حساس‌تر کنه و توی بارداری هم ترشحات و حساسیت این ناحیه معمولاً عوض می‌شه؛ توی هر دو حالت راه‌های مؤثری برای کنترلش هست، پس ارزش داره با پزشک یا ماما در میون بذاری.',
  'insights.vaginal.persistent': 'توی {count} سیکل اخیر، این علامت به زمان خاصی از سیکلت محدود نبوده و توی همهٔ فازها ثبت شده. وقتی علامتی به سیکل ربط نداره، معمولاً دنبال دلیل‌هایی می‌گردن که خودشون دوره‌ای نیستن: از حساسیت به پد، تامپون، شویندهٔ معطر یا لباس زیر تا وضعیت‌هایی که استروژن رو پایین نگه می‌دارن (مثل بعضی روش‌های هورمونی، شیردهی یا گذار به یائسگی). اگه ادامه داشت، به‌جای خوددرمانی پیش پزشک برو.',
  'insights.vaginal.dryMucusContext': 'بعضی از این روزها ترشحاتت رو هم «خشک» ثبت کردی؛ این رو هم به پزشک بگو.',
  'insights.vaginal.visitPrepTip': 'اگه برای این موضوع وقت دکتر گرفتی، از حدود ۴۸ ساعت قبلش کرم یا شیاف واژینال استفاده نکن و داخل واژن رو نشور (دوش واژینال)، مگه اینکه پزشکت چیز دیگه‌ای گفته باشه؛ این‌ها می‌تونن نتیجهٔ معاینه و نمونه رو عوض کنن.',

  // Help Guide & Screen Walkthroughs (Blu-style contextual help & interactive spotlight)
  'helpGuide.header.helpBtnAria': 'راهنمای این صفحه',
  'helpGuide.header.helpBtnTitle': 'راهنمای این صفحه',
  'helpGuide.modal.ariaLabel': 'راهنمای بخش‌های دشتان',
  'helpGuide.modal.closeAriaLabel': 'بستن راهنما',
  'helpGuide.modal.screenSwitcherAriaLabel': 'راهنمای کدوم صفحه رو ببینم؟',
  'helpGuide.modal.stepBadge': '{step} از {total}',
  'helpGuide.modal.replayAriaLabel': 'دیدن دوبارهٔ راهنمای این بخش از اول',
  'helpGuide.modal.replayWalkthrough': 'دیدن راهنما روی صفحه',
  'helpGuide.modal.tipLabel': 'خوبه بدونی',
  // Glyphs the help drawer and the tour card draw inline, as keys so the native apps draw the same characters.
  'helpGuide.modal.closeGlyph': '×',
  'helpGuide.tip.bulbGlyph': '💡',
  'helpGuide.modal.stepIndicatorAriaLabel': 'مراحل راهنما',
  'helpGuide.modal.stepDotAriaLabel': 'رفتن به مرحلهٔ {step} از {total}',
  'helpGuide.modal.prevButton': 'قبلی',
  'helpGuide.modal.nextButton': 'بعدی',
  'helpGuide.modal.finishButton': 'فهمیدم',
  'helpGuide.tour.ariaLabel': 'راهنمای قدم‌به‌قدم این صفحه',
  'helpGuide.tour.skipButton': 'رد شدن',
  'helpGuide.tour.openCatalog': 'همهٔ راهنماها',
  'helpGuide.tour.targetAria': 'بخش مشخص‌شده: {title}',

  // Screens Walkthroughs
  'helpGuide.screens.calendar.title': 'تقویم',
  'helpGuide.screens.calendar.subtitle': 'ثبت هر روز، فاز سیکل و پیش‌بینی‌ها',
  'helpGuide.screens.calendar.step1.title': 'الان کجای سیکلی؟',
  'helpGuide.screens.calendar.step1.desc': 'بالای صفحه می‌بینی توی کدوم فاز سیکلی (پریود، فولیکولی، تخمک‌گذاری یا لوتئال) و چند روز تا پریود بعدی مونده.',
  'helpGuide.screens.calendar.step1.tip': 'اگه سیکلت نامنظمه، دشتان بعد از چند پریود پشت سر هم نوسانش رو می‌بینه و به‌جای یه تاریخ، یه بازهٔ محتاطانه‌تر نشون می‌ده.',
  'helpGuide.screens.calendar.step3.title': 'ثبت هر روز',
  'helpGuide.screens.calendar.step3.desc': 'هر روزی رو توی تقویم بزنی، صفحهٔ همون روز باز می‌شه تا خونریزی، علائم، رابطهٔ جنسی و یادداشتت رو ثبت یا ویرایش کنی.',
  'helpGuide.screens.calendar.step3.tip': 'می‌تونی تقویم رو ورق بزنی و روزهای ماه‌های قبل رو هم ببینی یا ویرایش کنی.',
  'helpGuide.screens.calendar.step4.title': 'روزهای باروری و معنی رنگ‌ها',
  'helpGuide.screens.calendar.step4.desc': 'هر رنگ یه معنی داره: نارنجی پریود، بنفش روزهای باروری و تخمک‌گذاری، و آبی روزهای PMS.',
  'helpGuide.screens.calendar.step4.tip': 'اینکه کدوم رنگ‌ها پررنگ‌تر دیده بشن، به هدفی که توی پروفایل انتخاب کردی بستگی داره (بارداری، شناخت بدن یا پیشگیری).',

  'helpGuide.screens.insights.title': 'تحلیل',
  'helpGuide.screens.insights.subtitle': 'آمار سیکل‌ها، نمودار دما و الگوی علائم',
  'helpGuide.screens.insights.step1.title': 'سیکلت معمولاً چقدره؟',
  'helpGuide.screens.insights.step1.desc': 'میانگین طول سیکل و خونریزیت رو می‌بینی، و اینکه چقدر منظمه؛ همه از روی چیزهایی که خودت ثبت کردی.',
  'helpGuide.screens.insights.step1.tip': 'وقتی حداقل ۳ پریود پشت سر هم ثبت کنی، میانگین‌ها و پیش‌بینی‌ها دقیق‌تر می‌شن.',
  'helpGuide.screens.insights.step2.title': 'الگوی علائم و PMS',
  'helpGuide.screens.insights.step2.desc': 'دشتان علامت‌هایی رو که روزهای قبل از پریود تکرار می‌شن پیدا می‌کنه و نشونت می‌ده.',
  'helpGuide.screens.insights.step2.tip': 'وقتی بدونی این روزها کِی میان، راحت‌تر می‌تونی کارهای پرفشار رو جابه‌جا کنی.',
  'helpGuide.screens.insights.step3.title': 'نمودار دمای پایه (BBT)',
  'helpGuide.screens.insights.step3.desc': 'دمای هر روزت رو روی نمودار می‌بینی. دشتان با قاعده‌های روش سنسیپلن (Sensiplan) دنبال جهش دما می‌گرده تا تخمک‌گذاری رو تأیید کنه.',
  'helpGuide.screens.insights.step3.tip': 'بعد از ۶ دمای معتبر پشت سر هم، خط پوشش خودش کشیده می‌شه.',
  'helpGuide.screens.insights.step4.title': 'گزارش سالانه و پریودهای قبلی',
  'helpGuide.screens.insights.step4.desc': 'یه نگاه کلی به اینکه سیکلت توی طول سال چه تغییری کرده.',
  'helpGuide.screens.insights.step4.tip': 'موقع ویزیت پزشک، این سابقه خیلی به کارت میاد.',

  'helpGuide.screens.games.title': 'استراحت',
  'helpGuide.screens.games.subtitle': 'تنفس، صداهای آروم و بازی‌های سبک',
  'helpGuide.screens.games.step1.title': 'تمرین تنفس',
  'helpGuide.screens.games.step1.desc': 'چند الگوی تنفس آروم (مثل ۴-۷-۸ و تنفس جعبه‌ای) برای وقتی که درد داری، مضطربی یا می‌خوای ضربان قلبت آروم بشه.',
  'helpGuide.screens.games.step1.tip': 'موقع گرفتگی یا قبل از خواب، ۳ دقیقه تنفس رو امتحان کن.',
  'helpGuide.screens.games.step2.title': 'صداهای پس‌زمینه',
  'helpGuide.screens.games.step2.desc': 'صدای بارون، موج دریا، نویز سفید و پیانو توی صفحهٔ «گوش بده». هر کدوم رو دوست داشتی، قلبش رو بزن.',
  'helpGuide.screens.games.step2.tip': 'اگه بری سراغ بخش‌های دیگهٔ همین صفحه، صدا قطع نمی‌شه. هر صدا بار اول دانلود می‌شه و بعدش اینترنت نمی‌خواد.',
  'helpGuide.screens.games.step3.title': 'حس کن',
  'helpGuide.screens.games.step3.desc': 'تمرین ۵-۴-۳-۲-۱ کمک می‌کنه وقتی خیلی مضطربی یا حالت یه‌دفعه عوض شده، حواست رو به همین لحظه برگردونی.',
  'helpGuide.screens.games.step3.tip': 'توی هر مرحله به چیزهایی توجه کن که دور و برت می‌بینی، لمس می‌کنی، می‌شنوی، بو می‌کنی و می‌چشی.',
  'helpGuide.screens.games.step4.title': 'بازی‌های سبک',
  'helpGuide.screens.games.step4.desc': 'نقطه‌ها و دوز با دشتان، بازی کارت‌ها و «به خاطر بسپار» برای وقتی که می‌خوای حواست از درد پرت بشه. توی «مراقبت» هم مؤسسه‌هایی رو می‌بینی که از زنان، کودکان، حیوانات و طبیعت حمایت می‌کنن و می‌تونی بهشون کمک مالی کنی.',
  'helpGuide.screens.games.step4.tip': 'هیچ‌کدوم زمان‌دار نیست؛ هر وقت خواستی ولش کن.',

  'helpGuide.screens.data.title': 'داده‌ها و پشتیبان',
  'helpGuide.screens.data.subtitle': 'گزارش PDF، فایل پشتیبان، قفل، پزشک و آزمایش',
  'helpGuide.screens.data.step1.title': 'گزارش PDF برای پزشک',
  'helpGuide.screens.data.step1.desc': 'یه گزارش مرتب از سابقهٔ پریودها، میانگین‌ها، نمودارها و علائمت که می‌تونی به پزشک زنان نشون بدی.',
  'helpGuide.screens.data.step1.tip': 'قبل از ساختن گزارش، انتخاب کن کدوم بخش‌ها توش باشه.',
  'helpGuide.screens.data.step2.title': 'فایل پشتیبان',
  'helpGuide.screens.data.step2.desc': 'همهٔ اطلاعاتت رو توی یه فایل بگیر (بهتره رمزدار باشه) و بدون اینترنت به گوشی دیگه ببر.',
  'helpGuide.screens.data.step2.tip': 'داده‌هات فقط روی گوشی خودته؛ اگه گوشی گم یا خراب بشه، فقط همین فایل برشون می‌گردونه.',
  'helpGuide.screens.data.step3.title': 'قفل برنامه',
  'helpGuide.screens.data.step3.desc': 'یه رمز ۴ تا ۱۲ رقمی و یه رمز فریب بذار تا اگه کسی گوشیت رو برداشت، اطلاعات خصوصیت جلوی چشمش نباشه.',
  'helpGuide.screens.data.step3.tip': 'با رمز فریب، تقویم و پریودها دیده می‌شه، ولی یادداشت‌ها، اطلاعات رابطهٔ جنسی، فرم DRSP و توضیح درد پنهان می‌مونه.',
  'helpGuide.screens.data.step4.title': 'پزشک‌ها و آزمایش‌ها',
  'helpGuide.screens.data.step4.desc': 'مشخصات پزشک‌ها، یادداشت ویزیت‌ها و عکس نتیجهٔ آزمایش و سونوگرافیت یه‌جا.',
  'helpGuide.screens.data.step4.tip': 'همهٔ فایل‌های پیوست فقط روی همین دستگاه ذخیره می‌شن.',

  'helpGuide.screens.doctor.title': 'پزشک‌ها و ویزیت‌ها',
  'helpGuide.screens.doctor.subtitle': 'شمارهٔ پزشک‌ها، یادداشت ویزیت‌ها و عکس نسخه‌ها',
  'helpGuide.screens.doctor.step1.title': 'دفترچهٔ پزشک‌ها',
  'helpGuide.screens.doctor.step1.desc': 'اسم، تخصص، شماره و آدرس مطب پزشک یا مامات رو نگه دار تا هر وقت لازم شد دم دستت باشه.',
  'helpGuide.screens.doctor.step1.tip': 'دکمهٔ تماس رو که بزنی، شمارهٔ مطب گرفته می‌شه.',
  'helpGuide.screens.doctor.step2.title': 'یادداشت ویزیت‌ها',
  'helpGuide.screens.doctor.step2.desc': 'تاریخ ویزیت و حرف‌های پزشک رو بنویس و اگه خواستی عکس نسخه رو هم پیوست کن.',
  'helpGuide.screens.doctor.step2.tip': 'برای هر ویزیت می‌تونی پزشکش رو هم انتخاب کنی.',
  'helpGuide.screens.doctor.step3.title': 'ثبت با دکمهٔ +',
  'helpGuide.screens.doctor.step3.desc': 'فرم پزشک یا ویزیت رو پر کن و دکمهٔ + بالای صفحه رو بزن.',
  'helpGuide.screens.doctor.step3.tip': 'همه‌چیز بدون اینترنت و فقط روی همین دستگاه می‌مونه.',

  'helpGuide.screens.tests.title': 'آزمایش‌ها',
  'helpGuide.screens.tests.subtitle': 'آزمایش هورمونی، سونوگرافی، پاپ‌اسمیر و بقیه',
  'helpGuide.screens.tests.step1.title': 'ثبت آزمایش',
  'helpGuide.screens.tests.step1.desc': 'تاریخ و اسم آزمایش (مثل تیروئید، AMH، پرولاکتین یا سونوگرافی لگن) رو ثبت کن.',
  'helpGuide.screens.tests.step1.tip': 'وقتی آزمایش‌هات مرتب باشه، دنبال کردن درمان برای خودت و پزشکت راحت‌تره.',
  'helpGuide.screens.tests.step2.title': 'عکس برگهٔ آزمایش',
  'helpGuide.screens.tests.step2.desc': 'از برگهٔ آزمایش عکس بگیر یا از گالری انتخابش کن تا همیشه همراهت باشه.',
  'helpGuide.screens.tests.step2.tip': 'عکس‌ها بدون اینترنت و فقط روی همین دستگاه ذخیره می‌شن.',
  'helpGuide.screens.tests.step3.title': 'دسته‌بندی آزمایش‌ها',
  'helpGuide.screens.tests.step3.desc': 'مشخص کن این نتیجه تست بارداریه، آزمایش هورمونی، عفونت یا چیز دیگه.',
  'helpGuide.screens.tests.step3.tip': 'وقتی خواستی نتیجه‌ها رو نشون پزشک بدی، پیدا کردنشون راحت‌تر می‌شه.',

  'helpGuide.screens.notifications.title': 'اعلان‌ها',
  'helpGuide.screens.notifications.subtitle': 'یادآوری‌ها، نکته‌ها و پیشنهادها',
  'helpGuide.screens.notifications.step1.title': 'یادآوری‌های سیکل',
  'helpGuide.screens.notifications.step1.desc': 'وقتی پریودت نزدیکه یا روزهای باروری و PMS شروع می‌شه، اینجا خبرت می‌کنیم.',
  'helpGuide.screens.notifications.step1.tip': 'هر اعلان رو بزنی، می‌ری سر همون بخش.',
  'helpGuide.screens.notifications.step2.title': 'پیشنهاد به‌روز کردن پروفایل',
  'helpGuide.screens.notifications.step2.desc': 'اگه به نظر بیاد وضعیتت عوض شده، دشتان می‌پرسه می‌خوای پروفایلت رو به‌روز کنی یا نه.',
  'helpGuide.screens.notifications.step2.tip': 'دشتان هیچ‌وقت بدون تأیید خودت چیزی رو عوض نمی‌کنه.',
  'helpGuide.screens.notifications.step3.title': 'نکته‌های روزانه',
  'helpGuide.screens.notifications.step3.desc': 'نکته‌های کوتاه دربارهٔ غذا، استراحت و ورزش، متناسب با روز سیکلت.',
  'helpGuide.screens.notifications.step3.tip': 'پیام‌هایی که دیدی می‌رن توی «دیده‌شده‌ها».',

  'helpGuide.screens.settings.title': 'تنظیمات',
  'helpGuide.screens.settings.subtitle': 'زبان، تقویم، ظاهر، اعلان‌ها و پروفایل',
  'helpGuide.screens.settings.step1.title': 'زبان و تقویم',
  'helpGuide.screens.settings.step1.desc': 'زبان برنامه و نوع تقویم (شمسی، قمری یا میلادی) رو از اینجا عوض کن.',
  'helpGuide.screens.settings.step1.tip': 'با عوض کردن تقویم، روزهایی که ثبت کردی تغییری نمی‌کنه؛ فقط تاریخ‌ها جور دیگه‌ای نشون داده می‌شه.',
  'helpGuide.screens.settings.step2.title': 'ظاهر برنامه',
  'helpGuide.screens.settings.step2.desc': 'ظاهر روشن یا تیره؛ هر کدوم برای چشمت راحت‌تره.',
  'helpGuide.screens.settings.step2.tip': 'ظاهر تیره توی گوشی‌هایی که صفحهٔ OLED دارن، باتری کمتری مصرف می‌کنه.',
  'helpGuide.screens.settings.step3.title': 'پروفایل، علائم و یادآوری‌ها',
  'helpGuide.screens.settings.step3.desc': 'از اینجا می‌ری به «پروفایل من»، انتخاب علائم و تنظیم اعلان‌ها.',
  'helpGuide.screens.settings.step3.tip': 'اگه خیلی چیزها عوض شده، می‌تونی سؤال‌های شروع رو دوباره جواب بدی.',

  'helpGuide.screens.profileSettings.title': 'پروفایل من',
  'helpGuide.screens.profileSettings.subtitle': 'مرحلهٔ زندگی، اولویت‌ها، پیشگیری و DRSP',
  'helpGuide.screens.profileSettings.step1.title': 'مرحلهٔ زندگی',
  'helpGuide.screens.profileSettings.step1.desc': 'بگو الان توی کدوم مرحله‌ای: سال‌های اول پریود، بارداری، بعد از زایمان، نزدیک یائسگی یا هیچ‌کدوم.',
  'helpGuide.screens.profileSettings.step1.tip': 'هرچی این جواب به وضع الانت نزدیک‌تر باشه، پیش‌بینی‌ها بیشتر به بدنت می‌خوره.',
  'helpGuide.screens.profileSettings.step2.title': 'چی برات مهمه؟',
  'helpGuide.screens.profileSettings.step2.desc': 'انتخاب کن دنبال چی هستی: شناختن بدنت، بارداری، علائم قبل از پریود یا شناختن روزهای پرخطر.',
  'helpGuide.screens.profileSettings.step2.tip': 'ترتیب صفحهٔ ثبت روزانه و «ثبت سریع» با همین انتخاب‌ها عوض می‌شه.',
  'helpGuide.screens.profileSettings.step3.title': 'روش پیشگیری',
  'helpGuide.screens.profileSettings.step3.desc': 'اگه قرص، آی‌یودی یا آمپول استفاده می‌کنی، اینجا ثبتش کن تا خونریزی‌هاش با پریود معمولی اشتباه نشه.',
  'helpGuide.screens.profileSettings.step3.tip': 'وقتی تاریخ شروع و پایانش رو بگی، پیش‌بینی تخمک‌گذاری هم درست‌تر می‌شه.',
  'helpGuide.screens.profileSettings.step4.title': 'ثبت روزانهٔ DRSP',
  'helpGuide.screens.profileSettings.step4.desc': 'یه فرم روزانهٔ استاندارد که شدت علائم قبل از پریود رو نشون می‌ده؛ پزشک‌ها برای بررسی PMDD ازش استفاده می‌کنن.',
  'helpGuide.screens.profileSettings.step4.tip': 'اگه ۲ ماه پشت سر هم پرش کنی، اطلاعات خوبی برای روان‌پزشک یا پزشک زنان داری.',

  'helpGuide.screens.notificationSettings.title': 'تنظیم اعلان‌ها',
  'helpGuide.screens.notificationSettings.subtitle': 'پریود، PMS، روزهای باروری و ثبت روزانه',
  'helpGuide.screens.notificationSettings.step1.title': 'یادآوری‌های سیکل',
  'helpGuide.screens.notificationSettings.step1.desc': 'یک روز قبل از شروع احتمالی پریود و روز خودش، روز اول PMS و روز شروع باروری خبرت می‌کنیم؛ از ساعتی که توی «شروع اعلان‌ها از ساعت» انتخاب کردی.',
  'helpGuide.screens.notificationSettings.step1.tip': 'هر یادآوری رو می‌تونی جدا روشن یا خاموش کنی.',
  'helpGuide.screens.notificationSettings.step2.title': 'یادآوری ثبت روزانه',
  'helpGuide.screens.notificationSettings.step2.desc': 'اگه تا ساعتی که انتخاب کردی (پیش‌فرض ۲۰:۰۰) چیزی برای امروز ثبت نکرده باشی، یه یادآوری ساده می‌گیری.',
  'helpGuide.screens.notificationSettings.step2.tip': 'این یادآوری به‌طور پیش‌فرض خاموشه؛ هر وقت خواستی از همین صفحه روشنش کن.',
  'helpGuide.screens.notificationSettings.step3.title': 'پنهان کردن متن اعلان‌ها',
  'helpGuide.screens.notificationSettings.step3.desc': 'وقتی «پنهان کردن متن اعلان‌ها روی صفحهٔ قفل» روشنه (حالت پیش‌فرض)، روی صفحهٔ قفل فقط یه پیام کلی از «دشتان» دیده می‌شه.',
  'helpGuide.screens.notificationSettings.step3.tip': 'شب‌ها «پایان اعلان‌ها» گوشی رو ساکت نگه می‌داره؛ برای سکوت کامل، هر یادآوری رو جدا خاموش کن.',

  'helpGuide.screens.symptomSettings.title': 'انتخاب علائم',
  'helpGuide.screens.symptomSettings.subtitle': 'علامت‌هایی که موقع ثبت روزانه می‌بینی',
  'helpGuide.screens.symptomSettings.step1.title': 'علامت‌های خودت رو روشن کن',
  'helpGuide.screens.symptomSettings.step1.desc': 'هرچی زیاد سراغت میاد انتخاب کن؛ مثل گرفتگی زیر شکم، سردرد، جوش، نوسان خلق یا خستگی.',
  'helpGuide.screens.symptomSettings.step1.tip': 'علامت‌هایی که روشنن، بالای صفحهٔ ثبت روزانه دم دستتن.',
  'helpGuide.screens.symptomSettings.step2.title': 'بقیه رو خاموش کن',
  'helpGuide.screens.symptomSettings.step2.desc': 'علامت‌هایی که هیچ‌وقت نداری رو خاموش کن تا ثبت کردن سریع‌تر بشه.',
  'helpGuide.screens.symptomSettings.step2.tip': 'با خاموش کردن یه علامت، چیزهایی که قبلاً ثبت کردی پاک نمی‌شه.',

  'helpGuide.screens.postpartumSettings.title': 'بارداری و بعد از زایمان',
  'helpGuide.screens.postpartumSettings.subtitle': 'توقف پیش‌بینی، زایمان و شیردهی',
  'helpGuide.screens.postpartumSettings.step1.title': 'اگه بارداری',
  'helpGuide.screens.postpartumSettings.step1.desc': 'این گزینه رو که روشن کنی، پیش‌بینی پریود متوقف می‌شه تا بعد از زایمان.',
  'helpGuide.screens.postpartumSettings.step1.tip': 'دمای بالاتر بدن توی بارداری طبیعیه و نباید با جهش تخمک‌گذاری اشتباه گرفته بشه.',
  'helpGuide.screens.postpartumSettings.step2.title': 'بعد از زایمان و شیردهی',
  'helpGuide.screens.postpartumSettings.step2.desc': 'تاریخ زایمان رو ثبت کن تا خونریزی‌های بعدش جدا از پریود حساب بشه و ببینی شرایط پیشگیری با شیردهی (LAM) برقراره یا نه.',
  'helpGuide.screens.postpartumSettings.step2.tip': 'خونریزی تا ۴۲ روز بعد از زایمان، خونریزی پس از زایمان حساب می‌شه، نه پریود.',

  'helpGuide.screens.mrsSettings.title': 'پرسش‌نامهٔ علائم یائسگی (MRS)',
  'helpGuide.screens.mrsSettings.subtitle': '۱۱ علامت؛ از گرگرفتگی تا خواب و خلق',
  'helpGuide.screens.mrsSettings.step1.title': 'به ۱۱ علامت نمره بده',
  'helpGuide.screens.mrsSettings.step1.desc': 'بگو گرگرفتگی، بی‌خوابی، خستگی، درد مفصل‌ها، خشکی واژن و بقیهٔ علائم چقدر شدیدن.',
  'helpGuide.screens.mrsSettings.step1.tip': 'MRS پرسش‌نامهٔ استانداردیه که توی دنیا برای سنجیدن علائم یائسگی استفاده می‌شه.',
  'helpGuide.screens.mrsSettings.step2.title': 'ببین چه تغییری کرده',
  'helpGuide.screens.mrsSettings.step2.desc': 'نمره‌ت توی سه دستهٔ جسمی، روانی و ادراری‌تناسلی حساب می‌شه و می‌تونی با دفعه‌های قبل مقایسه‌ش کنی.',
  'helpGuide.screens.mrsSettings.step2.tip': 'نتیجه‌ها توی گزارش PDF پزشک هم میاد.',

  'helpGuide.screens.privacy.title': 'حریم خصوصی',
  'helpGuide.screens.privacy.subtitle': 'نه حساب کاربری، نه ردیابی',
  'helpGuide.screens.privacy.step1.title': 'همه‌چیز فقط روی گوشی خودت',
  'helpGuide.screens.privacy.step1.desc': 'داده‌ها و عکس‌هات روی هیچ سروری ذخیره نمی‌شن؛ فقط توی حافظهٔ همین دستگاه می‌مونن.',
  'helpGuide.screens.privacy.step1.tip': 'دشتان توی حالت هواپیما هم کار می‌کنه.',
  'helpGuide.screens.privacy.step2.title': 'نه ثبت‌نام، نه تبلیغ',
  'helpGuide.screens.privacy.step2.desc': 'ایمیل و شماره تلفن نمی‌خوایم و به Google Analytics یا شبکه‌های تبلیغاتی وصل نیستیم.',
  'helpGuide.screens.privacy.step2.tip': 'اختیار داده‌هات فقط دست خودته.',

  // MRS (Menopause Rating Scale) — moved VERBATIM out of engine.js's MRS_ITEMS /
  // MRS_SEVERITY_SCALE on 2026-09-13. engine.js is locale-free by contract and these 27 strings
  // were the last allowlisted exception; MrsSettings.jsx now renders them through t(). Wording is
  // unchanged from the clinician-reviewed Persian, so the review status carries over intact.
  // ⚠️ MRS is a VALIDATED instrument with OFFICIAL translations — a non-Persian value here must
  // come from the official version for that language, not from re-translating the Persian.
  'mrsItem.n1.label': 'گرگرفتگی، تعریق',
  'mrsItem.n1.desc': 'دوره‌های ناگهانی گرگرفتگی همراه با تعریق',
  'mrsItem.n2.label': 'ناراحتی قلبی',
  'mrsItem.n2.desc': 'احساس غیرعادی ضربان قلب، تپش قلب، طپش نامنظم، یا احساس فشردگی در قفسهٔ سینه',
  'mrsItem.n3.label': 'مشکلات خواب',
  'mrsItem.n3.desc': 'مشکل به‌خواب‌رفتن، ادامه‌ندادن خواب در طول شب، یا بیدارشدن زودهنگام',
  'mrsItem.n4.label': 'خلق افسرده',
  'mrsItem.n4.desc': 'احساس دلتنگی، غم، نزدیک‌بودن به گریه، بی‌انگیزگی، یا نوسانات خلقی',
  'mrsItem.n5.label': 'تحریک‌پذیری',
  'mrsItem.n5.desc': 'احساس عصبانیت، تنش درونی، یا پرخاشگری',
  'mrsItem.n6.label': 'اضطراب',
  'mrsItem.n6.desc': 'بی‌قراری درونی یا احساس نزدیک‌شدن به حملهٔ پانیک',
  'mrsItem.n7.label': 'خستگی جسمی و ذهنی',
  'mrsItem.n7.desc': 'افت کلی عملکرد، مشکل حافظه، کاهش تمرکز، یا فراموش‌کاری',
  'mrsItem.n8.label': 'مشکلات جنسی',
  'mrsItem.n8.desc': 'تغییر در میل جنسی، فعالیت جنسی، یا رضایت از رابطهٔ جنسی',
  'mrsItem.n9.label': 'مشکلات مثانه',
  'mrsItem.n9.desc': 'مشکل در دفع ادرار، افزایش نیاز به دفع، یا بی‌اختیاری ادرار',
  'mrsItem.n10.label': 'خشکی واژن',
  'mrsItem.n10.desc': 'احساس خشکی یا سوزش در واژن، یا مشکل در رابطهٔ جنسی به همین دلیل',
  'mrsItem.n11.label': 'دردهای مفصلی و عضلانی',
  'mrsItem.n11.desc': 'درد در مفاصل یا علائم شبیه روماتیسم',
  'mrsScale.v0.label': 'هیچ',
  'mrsScale.v1.label': 'خفیف',
  'mrsScale.v2.label': 'متوسط',
  'mrsScale.v3.label': 'شدید',
  'mrsScale.v4.label': 'بسیار شدید',

  // Moved out of a hardcoded Persian confirm() in ProfileSettings.jsx (2026-09-13). The
  // paragraph before it is onboarding.preventGate.famWarning, which every locale already has;
  // this is only the closing question, kept as its OWN key rather than concatenated — a
  // question that moves position between languages is its own key (playbook §5).
  'profileSettings.goal.preventConfirmQuestion': 'می‌خوای هدف ردیابی رو عوض کنی؟',

  'profileSettings.intents.drspAutoStartPing': 'ثبت روزانهٔ DRSP برات روشن شد؛ هر وقت خواستی پایین‌تر خاموشش کن.',

  // --- TWIN LONGEVITY ACTIONS & LABS ---
  'twin.action.stretch.title': 'کشش ملایم',
  'twin.action.stretch.desc': '۱۰ دقیقه کشش سبک برای باز شدن گرفتگی عضلات.',
  'twin.action.stretch.why': 'کشش ملایم خون رو به جریان می‌ندازه و کمک می‌کنه خستگیت زودتر در بره.',
  'twin.action.zone2.title': 'ورزش هوازی ملایم (Zone 2)',
  'twin.action.zone2.desc': '۳۰ دقیقه ورزش هوازی ملایم با ضربان قلب یکنواخت.',
  'twin.action.zone2.why': 'ورزش هوازی ملایم و یکنواخت برای قلبت خوبه و توی روزهای کم‌انرژی هم می‌شه انجامش داد.',
  'twin.action.hiit.title': 'تمرین تناوبی شدید (HIIT)',
  'twin.action.hiit.desc': '۲۰ دقیقه تمرین کوتاه و شدید، با استراحت بینش.',
  'twin.action.hiit.why': 'تمرین‌های کوتاه و شدید آمادگی بدنت رو سریع بالا می‌برن؛ هر روزی که انرژیش رو داری انجامش بده، توی هر فازی که باشی.',
  'twin.action.heavy_resistance.title': 'تمرین قدرتی سنگین',
  'twin.action.heavy_resistance.desc': 'تمرین قدرتی با وزنهٔ سنگین.',
  'twin.action.heavy_resistance.why': 'تمرین قدرتی هر روزی از سیکل برای عضله و استخوان خوبه؛ ملاک امروز، حال بدن خودته.',
  'twin.action.grip_strength.title': 'تقویت پنجه و ساعد',
  'twin.action.grip_strength.desc': 'تمرینی مثل آویزون شدن از بارفیکس.',
  'twin.action.grip_strength.why': 'قدرت پنجه یکی از مهم‌ترین شاخص‌های طول عمره.',
  'twin.action.protein.title': 'اول پروتئین',
  'twin.action.protein.desc': 'توی وعدهٔ بعدیت حداقل ۳۰ گرم پروتئین بخور.',
  'twin.action.protein.why': 'بعد از تخمک‌گذاری ممکنه پروتئین بدن کمی بیشتر تجزیه بشه؛ یه وعدهٔ پرپروتئین به حفظ عضله کمک می‌کنه.',
  'twin.action.carbs.title': 'غلات کامل',
  'twin.action.carbs.desc': 'برای انرژی، کربوهیدرات سبوس‌دار مثل جو دوسر بخور.',
  'twin.action.carbs.why': 'غلات سبوس‌دار فیبر دارن و انرژی یکنواخت‌تری می‌دن.',
  
  'twin.labs.title': 'آزمایش‌های ثبت‌شده',
  'twin.labs.disclaimer': 'این عددها رو از برگهٔ آزمایش خودت وارد کن. دشتان تفسیرشون نمی‌کنه و فقط توی کارت «روند سیکلت» در نظرشون می‌گیره.',
  'twin.labs.amh': 'ذخیرهٔ تخمدان (AMH)',
  'twin.labs.unit.ngml': 'ng/mL',
  'twin.labs.log_button': 'ثبت نتیجهٔ آزمایش',
  'twin.action.creatine.title': 'کراتین',
  'twin.action.creatine.desc': '۳ تا ۵ گرم کراتین مونوهیدرات.',
  'twin.action.creatine.why': 'اثر کراتین روی قدرت عضله خوب بررسی شده؛ شواهد دربارهٔ انرژی مغز و خستگی هنوز اولیه‌ست و نشون نداده فاز سیکل فرقی ایجاد کنه.',
  
  'twin.action.urolithin.title': 'یورولیتین آ',
  'twin.action.urolithin.desc': 'مکمل یورولیتین آ بخور یا انار و گردو به غذات اضافه کن.',
  'twin.action.urolithin.why': 'مطالعه‌های اولیه نشون دادن این ماده به پاک‌سازی میتوکندری‌های آسیب‌دیدهٔ سلول (میتوفاژی) کمک می‌کنه؛ شواهد توی انسان هنوز محدوده.',
  
  
  'twin.horizon.title': 'روند سیکلت',
  'twin.horizon.status.optimal': 'الگوی سیکلت پایداره',
  'twin.horizon.desc.optimal': 'توی سیکل‌هایی که ثبت کردی فعلاً نشونه‌ای از تغییر نیست. ورزش منظم و غذای خوب همیشه به کارت میاد.',
  
  'twin.horizon.status.early_shift': 'بعضی چیزها داره تغییر می‌کنه',
  'twin.horizon.desc.early_shift': 'بعضی الگوها (مثل نوسان سیکل یا نتیجهٔ آزمایش‌ها) شاید ارزش بررسی داشته باشن. این هشدار نیست؛ فقط یادت باشه توی ویزیت بعدی مطرحش کنی.',
  
  'twin.horizon.status.late_transition': 'چند نشونهٔ هم‌زمان',
  'twin.horizon.desc.late_transition': 'چند نشونهٔ مختلف (مثل نوسان سیکل و نتیجهٔ آزمایش‌ها) کنار هم الگویی می‌سازن که ارزش بررسی داره. برای تأیید یا ردش با یه متخصص مشورت کن؛ دشتان نمی‌تونه چیزی رو تشخیص بده.',


  'twin.labs.fsh': 'FSH (هورمون محرک فولیکول)',
  'twin.labs.estradiol': 'استرادیول',
  'twin.labs.unit.iul': 'IU/L',
  'twin.labs.unit.pgml': 'pg/mL',

  'twin.gracemode.title': 'حالت استراحت',
  'twin.gracemode.desc': 'روشن کردن حالت استراحت',
  'twin.action.pelvic_endurance.title': 'تقویت کف لگن (کگل)',
  'twin.action.pelvic_endurance.desc': 'تمرین کگل برای قوی موندن عضلات کف لگن.',
  'twin.action.pelvic_endurance.why': 'تمرین منظم کف لگن کمک می‌کنه بعدها کمتر دچار نشت ادرار و افتادگی بشی؛ هر روزی از سیکل می‌شه انجامش داد.',
  'twin.action.pelvic_relax.title': 'تنفس شکمی',
  'twin.action.pelvic_relax.desc': 'نفس عمیق شکمی برای رها شدن عضلات کف لگن.',
  'twin.action.pelvic_relax.why': 'سفت بودن زیاد کف لگن درد پریود رو بدتر می‌کنه؛ رها کردنش به کم شدن گرفتگی کمک می‌کنه.',


  'twin.action.cultural_cramp.title': 'چای زعفران و نبات',
  'twin.action.cultural_cramp.desc': 'یه فنجون چای گرم با نبات و کمی زعفران بخور.',
  'twin.action.cultural_cramp.why': 'گرمای یه نوشیدنی داغ می‌تونه گرفتگی رو آروم‌تر کنه؛ چای نبات و زعفران هم که از قدیم همدم روزهای پریود بوده.',
  
  'twin.action.cultural_iron.title': 'یه کاسه عدسی گرم',
  'twin.action.cultural_iron.desc': 'امروز یه وعده عدسی (یا اسفناج) بخور.',
  'twin.action.cultural_iron.why': 'عدس آهن و پروتئین گیاهی خوبی داره و کمک می‌کنه آهنی که با خونریزی از دست می‌ره جبران بشه.',
  
  'twin.action.cultural_snack.title': 'خرما و گردو',
  'twin.action.cultural_snack.desc': 'دو تا خرما با یه گردو بخور.',
  'twin.action.cultural_snack.why': 'شیرینی خرما کنار چربی خوب گردو، انرژی یکنواخت‌تری از یه شیرینی خالی می‌ده.',
  
  'twin.action.cultural_relax.title': 'دمنوش گل‌گاوزبان',
  'twin.action.cultural_relax.desc': 'یه فنجون دمنوش گل‌گاوزبان (با لیمو یا سنبل‌الطیب) دم کن.',
  'twin.action.cultural_relax.why': 'این دمنوش برای خیلی‌ها آرامش‌بخشه و ممکنه استرس رو کمتر و خوابیدن رو راحت‌تر کنه.',


  
  
  


  // Metabolic
  'twin.action.metabolic_pff.title': 'اول پروتئین و فیبر',
  'twin.action.metabolic_pff.desc': 'سر غذا اول پروتئین و سبزی رو بخور، بعد نون و برنج رو.',
  'twin.action.metabolic_pff.why': 'بعضی مطالعه‌ها نشون دادن حساسیت به انسولین توی فاز لوتئال کمی کمتر می‌شه. در هر حال، خوردن پروتئین و فیبر قبل از کربوهیدرات، بالا و پایین رفتن تند قند خون رو کم می‌کنه.',

  // Biomechanics
  'twin.action.biomechanic_laxity.title': 'گرم کردن مفصل‌ها',
  'twin.action.biomechanic_laxity.desc': 'قبل از هر تمرین، ۱۰ دقیقه عضلات دور زانو و لگنت رو گرم و فعال کن.',
  'twin.action.biomechanic_laxity.why': 'بعضی مطالعه‌ها نشون دادن رباط‌های زانو حوالی تخمک‌گذاری کمی شل‌ترن. شواهد محدوده، ولی خوب گرم کردن هر روزی ازت محافظت می‌کنه.',
  'twin.action.biomechanic_strength.title': 'یه جلسه تمرین قدرتی',
  'twin.action.biomechanic_strength.desc': 'اگه امروز انرژی داری، با وزنه‌ای تمرین کن که کمی به چالشت بکشه.',
  'twin.action.biomechanic_strength.why': 'پژوهش‌ها نشون ندادن که قدرت یا عضله‌سازی به فاز سیکل بستگی داشته باشه؛ انرژی خودت راهنمای بهتریه.',

  // Thermogenic Sleep
  'twin.action.sleep_cooling.title': 'اتاق خواب خنک (۱۸ درجه)',
  'twin.action.sleep_cooling.desc': 'دمای اتاق خوابت رو حدود ۱۸ تا ۱۹ درجه نگه دار.',
  'twin.action.sleep_cooling.why': 'پروژسترون دمای بدنت رو حدود ۰٫۵ درجه بالا می‌بره؛ اتاق خنک کمک می‌کنه عمیق‌تر بخوابی.',
  'twin.action.sleep_shower.title': 'دوش ولرم ۹۰ دقیقه قبل از خواب',
  'twin.action.sleep_shower.desc': 'یه دوش ولرم رو به گرم بگیر تا بعدش بدنت خنک بشه.',
  'twin.action.sleep_shower.why': 'بعد از دوش، بدنت خودش خنک می‌شه و همین ممکنه خوابیدن رو راحت‌تر کنه.',

  // 30-Year Bone Defense
  'twin.action.bone_axial.title': 'تمرین برای استخوان‌ها',
  'twin.action.bone_axial.desc': 'یه ست اسکوات، ددلیفت یا چند تا پرش آروم.',
  'twin.action.bone_axial.why': 'فشار وزن، سلول‌های استخوان‌ساز رو فعال می‌کنه تا تراکم استخوانت برای دهه‌های بعد حفظ بشه.',





  // Breast self-check (added 2026-09-26) — tabs/BreastCheckPage.jsx, feed.js, notifications.js,
  // NotificationSettings.jsx, DataTab.jsx. NOT YET REVIEWED (clinician or native speaker); see
  // the clinical-copy review list. notif.breastCheck.* must never name the body part — see that entry.
  'app.tabs.breastCheck': 'خودآزمایی سینه',
  'breastCheck.page.title': 'خودآزمایی سینه',
  'screening.breast.openGuide': 'راهنمای قدم‌به‌قدم خودآزمایی سینه و یادآوری ماهانه',
  'breastCheck.page.loading': 'راهنما داره باز می‌شه…',
  'breastCheck.page.loadError': 'راهنما باز نشد. یه بار دیگه امتحان کن، یا وقتی به اینترنت وصلی این صفحه رو یه بار باز کن.',
  'breastCheck.status.bleeding': 'الان پریودی. بهترین زمان، ۳ تا ۵ روز بعد از تموم شدنشه.',
  'breastCheck.status.upcomingCycle': 'بهترین زمان این دوره: از {date}',
  'breastCheck.status.upcomingMonthly': 'زمان بعدی: {date}',
  'breastCheck.status.due': 'الان زمان خوبیه.',
  'breastCheck.status.dueSub': 'حدود پنج دقیقه وقت می‌بره. راهنمای قدم‌به‌قدم پایین همین صفحه‌ست.',
  'breastCheck.status.doneCycle': 'آخرین ثبت: {date}. دفعهٔ بعد: چند روز بعد از پریود بعدی.',
  'breastCheck.status.doneMonthly': 'آخرین ثبت: {date}. دفعهٔ بعد: {next}',
  'breastCheck.status.missedCycle': 'زمان پیشنهادی این دوره گذشته، ولی هر وقت خواستی می‌تونی انجامش بدی. دفعهٔ بعد: چند روز بعد از پریود بعدی.',
  'breastCheck.status.missedMonthly': 'زمان پیشنهادی این ماه گذشته، ولی هر وقت خواستی می‌تونی انجامش بدی. دفعهٔ بعد: {next}',
  'breastCheck.status.anytime': 'هر روزی از ماه که برات راحت‌تره. ماهی یه بار کافیه.',
  'breastCheck.status.adolescent': 'هر وقت خواستی می‌تونی ثبت کنی. لازم نیست هر ماه باشه.',
  'breastCheck.record.usual': 'انجام دادم؛ همه‌چی مثل همیشه بود',
  'breastCheck.record.changed': 'متوجه یه تغییر شدم',
  'breastCheck.record.saved': 'ثبت شد.',
  'breastCheck.form.title': 'متوجه چه تغییری شدی؟',
  'breastCheck.form.signsLabel': 'هر کدوم رو داری انتخاب کن.',
  'breastCheck.form.sideLabel': 'کدوم طرف؟',
  'breastCheck.side.right': 'راست',
  'breastCheck.side.left': 'چپ',
  'breastCheck.side.both': 'هر دو',
  'breastCheck.sign.lump': 'توده یا سفتی تازه',
  'breastCheck.sign.armpit': 'ورم یا توده زیر بغل یا ترقوه',
  'breastCheck.sign.shape': 'تغییر شکل یا اندازه',
  'breastCheck.sign.skin': 'فرورفتگی، چروک یا پوست پرتقالی',
  'breastCheck.sign.redness': 'قرمزی، تیرگی یا پوسته‌پوسته شدن',
  'breastCheck.sign.nipple': 'نوک سینه‌ای که تازه به داخل برگشته',
  'breastCheck.sign.discharge': 'ترشح خودبه‌خود از نوک سینه',
  'breastCheck.sign.pain': 'درد ثابت در یه نقطه',
  'breastCheck.sign.somethingElse': 'چیز دیگه',
  'breastCheck.form.noteLabel': 'یادداشت برای خودت (اختیاری)',
  'breastCheck.form.notePlaceholder': 'مثلاً: بالا، سمت زیر بغل، اندازهٔ یه نخود',
  'breastCheck.form.save': 'ثبت',
  'breastCheck.form.cancel': 'انصراف',
  'breastCheck.form.needSign': 'حداقل یکی از موارد رو انتخاب کن.',
  'breastCheck.next.title': 'قدم بعدی',
  'breastCheck.next.text': 'بیشتر تغییرهای سینه خوش‌خیم‌ان، ولی فقط معاینه می‌تونه مطمئنت کنه. توی چند روز آینده پیش پزشک یا مرکز جامع سلامت برو و یادداشتت رو همراهت ببر.',
  'breastCheck.next.doctorButton': 'ثبت ویزیت پزشک',
  'breastCheck.reminder.label': 'یادآوری ماهانه',
  'breastCheck.reminder.desc': 'چند روز بعد از هر پریود (یا اگه پریود نمی‌شی، هر ۳۰ روز) یه یادآوری می‌گیری. متن اعلان هیچ اسمی از سینه نمیاره.',
  'breastCheck.reminder.permissionNeeded': 'یادآوری روشنه، ولی این گوشی هنوز اجازهٔ نشون دادن اعلان به دشتان رو نداده؛ تا اجازه ندی، فقط توی خود برنامه (زنگوله) می‌بینیش.',
  'breastCheck.reminder.allow': 'اجازه بده',
  'breastCheck.reminder.profileNeeded': 'برای روشن کردن یادآوری، اول «پروفایل من» رو کامل کن.',
  'breastCheck.reminder.openProfile': 'رفتن به پروفایل من',
  'breastCheck.history.title': 'ثبت‌های قبلی',
  'breastCheck.history.usual': 'مثل همیشه',
  'breastCheck.history.changed': 'متوجه تغییر شدی',
  'breastCheck.history.deleteAria': 'حذف ثبت {date}',
  'breastCheck.history.deleted': 'حذف شد.',
  'dataTab.breastCheck.subtitleLast': 'آخرین ثبت: {date}',
  'dataTab.breastCheck.subtitleEmpty': 'راهنمای قدم‌به‌قدم و یادآوری ماهانه',
  'dataTab.footer.builtWithLove': 'با عشق ساخته شده، برای پرستو و همهٔ کسانی که مثل او هستند',
  'dataTab.footer.website': 'وب‌سایت',
  'notif.breastCheck.title': 'یه یادآوری کوچیک برای خودت',
  'notif.breastCheck.body': 'وقت یادآوری ماهانه‌ایه که خودت تنظیم کردی.',
  'feed.alert.breastCheck.title': 'وقت خودآزمایی سینه‌ست',
  'feed.alert.breastCheck.textCycle': 'چند روز بعد از پریود، سینه‌ها کمتر ورم دارن و تغییرها راحت‌تر حس می‌شن. حدود پنج دقیقه وقت می‌بره.',
  'feed.alert.breastCheck.textMonthly': 'ماهی یه بار کافیه. حدود پنج دقیقه وقت می‌بره.',
  'feed.alert.breastCheck.actionLabel': 'راهنما و ثبت',
  'notifSettings.toggles.breastCheck.label': 'یادآوری خودآزمایی سینه',
  'notifSettings.toggles.breastCheck.desc': 'ماهی یه بار، چند روز بعد از پریود. متن اعلان هیچ اسمی از سینه نمیاره.',
  'breastCheck.next.followedUp': 'با پزشک در میون گذاشتم',
  'breastCheck.next.followedUpDone': 'ثبت شد. اگه متوجه چیز تازه‌ای شدی، دوباره ثبتش کن.',
  'notifSettings.toggles.breastCheck.offDesc': 'خاموشه. از صفحهٔ خودآزمایی سینه روشنش کن؛ اونجا گفته کِی و چطور یادآوری می‌کنه.',
  'helpGuide.screens.breastCheck.title': 'خودآزمایی سینه',
  'helpGuide.screens.breastCheck.subtitle': 'راهنما، زمان مناسب و ثبت ماهانه',
  'helpGuide.screens.breastCheck.step1.title': 'الان وقتشه یا نه؟',
  'helpGuide.screens.breastCheck.step1.desc': 'این کارت از روی پریودهایی که ثبت کردی می‌گه بهترین زمان این دوره کِیه: ۳ تا ۵ روز بعد از تموم شدن پریود. اگه پریود نمی‌شی، ماهی یه بار.',
  'helpGuide.screens.breastCheck.step1.tip': 'هیچ‌وقت نمی‌گه «همه‌چی خوبه»؛ فقط یادت می‌ندازه آخرین بار کِی نگاه کردی.',
  'helpGuide.screens.breastCheck.step2.title': 'ثبت با یه لمس',
  'helpGuide.screens.breastCheck.step2.desc': 'اگه چیزی عوض نشده بود، «انجام دادم» رو بزن. اگه متوجه تغییری شدی، بگو چی و کدوم طرف، تا دفعهٔ بعد یا پیش پزشک یادت بمونه.',
  'helpGuide.screens.breastCheck.step2.tip': 'ثبت‌هات فقط روی همین گوشی ذخیره می‌شن.',
  'helpGuide.screens.breastCheck.step3.title': 'راهنمای قدم‌به‌قدم',
  'helpGuide.screens.breastCheck.step3.desc': 'نگاه کردن جلوی آینه، لمس کردن با سه فشار، اینکه چی طبیعیه و کِی باید پیش پزشک بری.',
  'helpGuide.screens.breastCheck.step3.tip': 'یادآوری ماهانه رو از همین صفحه روشن کن؛ متن اعلانش اسمی از سینه نمیاره.',

  // 2026-11-01 — wiki entry points, the danger-sign check and answers from her own data
  // (plan steps 3, 6, 7). ALL UNREVIEWED; the check and the personal answers render under an
  // «آزمایشی» badge. the clinical-copy review list, entry of the same date.
  'experimental.badge.label': 'آزمایشی',
  'experimental.badge.note': 'این بخش آزمایشیه و هنوز پزشک تأییدش نکرده؛ جای معاینه و نظر پزشک رو نمی‌گیره.',
  'wikiMoment.missedPill.link': 'قرص، پچ یا حلقه رو جا انداختی؟ ببین حالا چی‌کار کنی',
  'wikiMoment.late.pregnancyLink': 'تست بارداری: کِی بدم و جوابش رو چطور بخونم؟',
  'wikiMoment.late.pubertyLink': 'چرا پریودهای سال‌های اول نامنظمه؟',
  'personal.late.title': 'این سیکل، در مقایسه با خودت',
  'personal.late.daysPast': '{count} روز از زمان همیشگی پریودت گذشته.',
  'personal.late.withinUsual': 'توی سیکل‌های اخیرت تا {count} روز دیرتر هم پیش اومده، پس این برای بدن تو هنوز عادیه.',
  'personal.late.beyondUsual': 'از طولانی‌ترین سیکل اخیرت هم بیشتر طول کشیده.',
  'personal.late.tooFewCycles': 'هنوز اون‌قدر سیکل ثبت نشده که بشه گفت این برای تو چقدر عادیه.',
  'personal.late.pregnancyStep': 'اگه ممکنه باردار باشی، تست بارداری اولین قدمه.',
  'personal.late.teenNote': 'توی سال‌های اول بعد از اولین پریود، دیر و زود شدن خیلی شایع و معمولاً طبیعیه.',
  'personal.opk.title': 'از کِی کیت تخمک‌گذاری بزنی؟',
  'personal.opk.start': 'از روز {day} سیکلت شروع کن؛ توی این سیکل یعنی {date}.',
  'personal.opk.startDay': 'از روز {day} سیکلت شروع کن (روز اول پریود = روز ۱).',
  'personal.opk.basisShortest': 'چون طول سیکل‌هات عوض می‌شه، از روی کوتاه‌ترین سیکل اخیرت حساب کردیم تا جهش رو از دست ندی.',
  'personal.opk.basisUsual': 'از روی طول معمول سیکل‌های اخیرت حساب کردیم: طول سیکل منهای {offset}.',
  'personal.drsp.titleOn': 'ثبت روزانهٔ حال‌وهوات روشنه',
  'personal.drsp.on': 'وقتی دو سیکل کامل رو هر روز ثبت کنی، نمودارش توی «تحلیل» نشون می‌ده علائمت واقعاً قبل از پریود اوج می‌گیرن و بعدش آروم می‌شن یا نه؛ همون سؤالی که این مقاله ازش حرف می‌زنه.',
  'personal.drsp.titleOff': 'جواب این سؤال برای خود تو',
  'personal.drsp.off': 'تنها راه مطمئن اینه که علائمت رو دو سیکل، هر روز ثبت کنی (DRSP). می‌تونی از «پروفایل من» روشنش کنی؛ دشتان بعد از دو سیکل الگوت رو نشون می‌ده.',
  'dangerCheck.page.title': 'بررسی نشونه‌های خطر',
  'dangerCheck.launch.button': 'الان یکی از این‌ها رو داری؟ بررسی کن',
  'dangerCheck.chooser.intro': 'اگه همین الان نگرانی، این بررسی کوتاه می‌گه باید همین حالا کمک بگیری، امروز پیش پزشک بری، یا می‌تونی صبر کنی.',
  'dangerCheck.path.pregnancy': 'باردارم یا ممکنه باردار باشم',
  'dangerCheck.path.heavyBleeding': 'خونریزی شدید دارم',
  'dangerCheck.path.afterBirth': 'توی چند هفتهٔ گذشته زایمان کردم',
  'dangerCheck.path.pregnancyEnded': 'بارداریم تازه تموم شده',
  'dangerCheck.signs.question': 'همین الان کدوم‌ها رو داری؟ هرچی هست تیک بزن.',
  'dangerCheck.pregnancy.signs.spotting': 'لکه‌بینی یا خونریزی کم، بدون درد',
  'dangerCheck.heavy.signs.pregnant': 'ممکنه باردار باشی، یا توی {weeks} هفتهٔ اخیر زایمان کردی یا بارداریت تموم شده',
  'dangerCheck.heavy.signs.long': 'خونریزی {days} روز یا بیشتر طول کشیده',
  'dangerCheck.result.emergency.title': 'همین الان کمک بگیر',
  'dangerCheck.result.emergency.text': 'همین الان به اورژانس برو یا با {number} تماس بگیر. اگه می‌تونی، تنها نرو.',
  'dangerCheck.result.emergency.textNoNumber': 'همین الان به اورژانس برو یا با شمارهٔ اورژانس کشورت تماس بگیر. اگه می‌تونی، تنها نرو.',
  'dangerCheck.result.callButton': 'تماس با {number}',
  'dangerCheck.result.today.title': 'همین امروز پیش پزشک برو',
  'dangerCheck.result.today.text': 'همین امروز به پزشک، ماما یا درمانگاه مراجعه کن. اگه حالت بدتر شد یا نشونهٔ تازه‌ای پیدا کردی، با اورژانس ({number}) تماس بگیر.',
  'dangerCheck.result.today.textNoNumber': 'همین امروز به پزشک، ماما یا درمانگاه مراجعه کن. اگه حالت بدتر شد یا نشونهٔ تازه‌ای پیدا کردی، برو اورژانس.',
  'dangerCheck.result.watchSign.title': 'فوری نیست، ولی بهتره پزشک ببینه',
  'dangerCheck.result.watchSign.text': 'ثبتش کن و توی چند روز آینده با پزشکت در میون بذار. اگه یکی از نشونه‌های فهرست پیدا شد، دوباره بررسی کن.',
  'dangerCheck.result.none.title': 'الان هیچ‌کدوم از این نشونه‌ها رو نداری',
  'dangerCheck.result.none.text': 'ثبت کردن رو ادامه بده. اگه چیزی عوض شد یا نگران بودی، دوباره بررسی کن یا با پزشکت حرف بزن؛ نگرانی خودت هم برای مراجعه کافیه.',
  'dangerCheck.button.result': 'نتیجه',
  'dangerCheck.button.again': 'از اول',
  'dangerCheck.button.choose': 'یه انتخاب دیگه',
  'wikiEntry.insights.title': 'سؤال داری؟',
  'wikiEntry.insights.placeholder': 'جست‌وجو کن؛ مثلاً «لکه‌بینی»',
  'wikiPage.header.closeAriaLabel': 'بستن دانستنی‌ها',

  // Her name. Each `.named` key is the whole sentence of the plain key it
  // sits beside, with {name} added; src/nameCopy.js's tName() falls back to the plain key when
  // there is no name. The greeting has no plain key: no name, no greeting.
  // UNREVIEWED new copy. The two period lines keep the formal register of the plain wording.
  'calendar.greeting.morning': 'صبح بخیر، {name}',
  'calendar.greeting.afternoon': 'سلام {name}',
  'calendar.greeting.evening': 'عصر بخیر، {name}',
  'calendar.greeting.night': 'شبت آروم، {name}',
  'feed.alert.dailyLogAlert.text.named': '{name}، هنوز برای امروز چیزی ثبت نکردی. اگه خواستی، ثبتش کن تا پیش‌بینی‌ها دقیق بمونن.',
  'notif.periodAlert.body.today.named': '{name} عزیز، طبق پیش‌بینی، پریودت احتمالاً امروز شروع می‌شه.',
  'notif.periodAlert.body.generic.named': '{name} عزیز، پریودت احتمالاً فردا شروع می‌شه. اگه لازمه، پد یا تامپون دم دستت بذار.',
  'notif.habitNudge.body.named': '{name}، {habit} هر وقت دلت خواست، آماده‌ست.',
  'gamesHub.header.title.named': '{name}، وقت آرامشه',
  'breathingGuide.done.message.named': 'پنج دور کامل شد. آفرین {name}.',
  'grounding.done.message.named': 'آفرین {name}! حالا بیشتر توی همین لحظه‌ای.',
  'memoryMatch.win.message.named': 'تموم شد {name}! با {value} حرکت',
  'simonGame.status.overResult.named': 'تموم شد {name}! تا مرحلهٔ {value} رسیدی',
  'ticTacToe.status.win.named': 'بردی {name}! 🎉',
  'ticTacToe.status.yourTurn.named': 'نوبت توئه {name}',
  'dotsGame.status.win.named': 'بردی {name}! 🎉',
  'dotsGame.status.yourTurn.named': 'نوبت توئه {name}؛ یه خط بکش',
};

