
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
  'calendar.headline.cycleLongerThanUsual': 'این سیکل از حالت معمولِ خودت طولانی‌تر شده',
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
  'insights.trend.shortening': 'سیکل‌های تو کوتاه‌تر شده‌اند — از میانگین {from} به {to} روز. اگر چرخه‌های قبلی بسیار طولانی بوده‌اند، این می‌تواند نشانهٔ منظم‌تر شدن باشد.',
  'insights.trend.lengthening': 'سیکل‌های تو بلندتر شده‌اند — از میانگین {from} به {to} روز.',
  'insights.trend.stable': 'طول سیکل‌های تو نسبتاً ثابت مانده است؛ در حدود {avg} روز.',
  'insights.trend.stableIrregular': 'میانگین طول سیکل‌های تو در این مدت تغییری نکرده — حدود {avg} روز — اما این به معنای منظم بودن سیکل‌ها نیست؛ طول هر سیکل نسبت به سیکل قبل همچنان می‌تواند نوسان زیادی داشته باشد.',

  // mucusCorroboratesShift confidence-explainer branches (task 13, added 2026-09-06 —
  // the Sensiplan double-check). Non-diagnostic;
  // never names anovulation, a hormonal condition, or a mistimed-observation verdict as fact —
  // review outstanding, same bar as everything on AGENTS.md's clinical-copy list.
  'insights.confidence.mucusCorroborates': 'ترشحات دهانهٔ رحمی که ثبت کرده‌ای هم با این جهش دمایی هم‌خوانی دارد؛ یعنی دو نشونهٔ مستقل بدنت (دما و ترشحات) هر دو یک تخمک‌گذاری رو تأیید می‌کنن — به همین دلیل این عدد کمی بالاتر رفته.',
  'insights.confidence.mucusDisagrees': 'دمای پایهٔ بدن تو یک جهش حرارتی نشون داده، اما اوج ترشحاتی که ثبت کرده‌ای با این تاریخ هم‌خوانی نداره. این لزوماً به معنی مشکلی نیست — گاهی فقط زمان‌بندی ثبت ترشحات دقیق نبوده — اما به همین دلیل این عدد کمی محتاطانه‌تره. اگر این ناهماهنگی تکرار شد، در مراجعهٔ بعدی با پزشک مطرحش کن.',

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
  'symptom.label.cramps': 'گرفتگی عضلانی',
  'symptom.label.bloating': 'نفخ',
  'symptom.label.fatigue': 'خستگی',
  'symptom.label.headache': 'سردرد',
  'symptom.label.backache': 'کمردرد',
  'symptom.label.nausea': 'تهوع',
  'symptom.label.breast_tender': 'حساسیت سینه',
  'mucus.type.dry': 'خشک',
  'mucus.desc.dry': 'هیچ رطوبتی حس نمی‌کنی و لباس زیرت خشکه.',
  'mucus.type.moist': 'حسِ نم',
  'mucus.desc.moist': 'یه نمِ ملایم حس می‌کنی، ولی روی دستمال یا لباس زیر چیزی دیده نمی‌شه.',
  'mucus.type.sticky': 'چسبناک',
  'mucus.desc.sticky': 'ترشحِ کم، خمیری یا چسبناک می‌بینی که کش نمیاد.',
  'mucus.type.creamy': 'لوسیونی',
  'mucus.desc.creamy': 'سفید یا کدر، نرم مثل کرمِ دست، ولی کش نمیاد.',
  'mucus.type.eggwhite': 'سفیده تخم‌مرغ',
  'mucus.desc.eggwhite': 'شفاف و کش‌دار مثل سفیدهٔ تخم‌مرغ، یا خیس و لیز حتی اگه کش نیاد — بارورترین حالت.',
  'symptom.label.mood_swings': 'نوسان خلق',
  'symptom.label.irritability': 'تحریک‌پذیری',
  'symptom.label.anxiety': 'اضطراب',
  'symptom.label.depression': 'افسردگی',
  'symptom.label.food_craving': 'ولع غذایی',
  'symptom.label.insomnia': 'بی‌خوابی',
  'symptom.label.acne': 'آکنه',
  'symptom.label.pp_cramps': 'گرفتگی باقی‌مانده',
  'symptom.label.pp_stomach': 'دل‌درد / دل‌پیچه',
  'symptom.label.pp_pelvic_heavy': 'سنگینی لگن',
  'symptom.label.pp_bloating': 'نفخ',
  'symptom.label.pp_digestive': 'مشکلات گوارشی',
  'symptom.label.pp_fatigue': 'خستگی',
  'symptom.label.pp_headache': 'سردرد',
  'symptom.label.pp_backache': 'کمردرد',
  'symptom.label.pp_breast_tender': 'حساسیت سینه',
  'symptom.label.pp_dizziness': 'سرگیجه',
  'symptom.label.pp_brainfog': 'مه‌مغزی / تمرکز',
  'symptom.label.pp_mood': 'نوسان خلق',
  'symptom.label.stomach': 'دل‌درد',
  'symptom.label.pelvic_heavy': 'سنگینی لگن',
  'symptom.label.digestive': 'اسهال/یبوست',
  'symptom.label.dizziness': 'سرگیجه',
  'symptom.label.leg_weakness': 'سستی پا',
  'symptom.label.brainfog': 'مه مغزی',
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
  'symptom.label.exertion_leakage': 'نشت ادرار با فعالیت',
  'symptom.label.urge_leakage': 'نشت ادرار با فوریت',
  'symptom.label.pelvic_bulge': 'احساس برآمدگی یا سنگینی در واژن',
  'symptom.label.dyschezia': 'درد هنگام اجابت مزاج',
  'symptom.label.dysuria': 'درد هنگام ادرار',
  'symptom.label.dyspareunia': 'درد هنگام رابطه',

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
  'disturbance.label.illness': 'بیماری/تب',
  'disturbance.label.late_wake': 'دیرخیزی',
  'disturbance.label.poor_sleep': 'خواب بد',
  'disturbance.label.stress': 'استرس',
  'disturbance.label.travel': 'سفر',
  'phase.label.follicular': 'فولیکولار',
  'phase.label.luteal': 'لوتئال',
  'phase.label.menstrual': 'پریود',
  'phase.label.ovulation': 'تخمک‌گذاری',
  'phase.label.pms': 'PMS',
  'regularity.label.fairlyRegular': 'نسبتاً منظم',
  'regularity.label.irregular': 'نامنظم',
  'regularity.label.regular': 'منظم',
  'regularity.label.unknown': 'نامشخص',
  'phase.explain.follicular.text': 'هم‌زمان با شروع قاعدگی آغاز می‌شه؛ با رشد فولیکول‌ها توی تخمدان و افزایش تدریجی استروژن، سطح انرژی و شادابی بدنت هم بالاتر می‌ره.',
  'phase.explain.follicular.title': 'فاز فولیکولار',
  'phase.explain.luteal.text': 'بازه زمانیِ بعد از تخمک‌گذاری تا شروع قاعدگی بعدی؛ توی این فاز پروژسترون هورمون غالبه و بدن رو برای یه بارداری احتمالی یا شروع یه چرخه جدید آماده می‌کنه.',
  'phase.explain.luteal.title': 'فاز لوتئال',
  'phase.explain.menstrual.text': 'ریزش و دفع لایه داخلی رحم (اندومتر)؛ این روزها از نظر فیزیکی و هورمونی، شروع‌کنندهٔ فاز فولیکولارِ سیکلت هستن.',
  'phase.explain.menstrual.title': 'قاعدگی (فاز خونریزی)',
  'phase.explain.ovulation.text': 'بازه اصلی باروری در اواسط سیکل که با آزاد شدن تخمک از تخمدان همراهه؛ توی این فاز احتمال بارداری در بالاترین حد خودش قرار داره.',
  'phase.explain.ovulation.title': 'تخمک‌گذاری',
  'phase.explain.pms.text': 'روزهای پایانی سیکل که به خاطر افت ناگهانی هورمون‌ها، تجربهٔ علائم خلقی یا فیزیکی ملایم توش کاملاً طبیعیه.',
  'phase.explain.pms.title': 'نشانگان پیش از قاعدگی (PMS)',
  'insight.micro.follicular.line1': 'با بالغ‌شدنِ فولیکول‌های تازه در تخمدان، استروژن رو به افزایشه.',
  'insight.micro.follicular.line2': 'خیلی‌ها توی این روزها انرژی، تمرکز و حوصلهٔ معاشرتِ بیشتری حس می‌کنن.',
  'insight.micro.follicular.line3': 'این فاز معمولاً از نظر طول زمانی، متغیرترین بخش توی سیکل قاعدگیه.',
  'insight.micro.follicular.title': 'فاز فولیکولار',
  'insight.micro.luteal.line1': 'هورمون پروژسترون افزایش پیدا کرده؛ بالا رفتن خفیف دمای پایه بدن و احساس گرمای بیشتر از نشانه‌های بیولوژیک این فازه.',
  'insight.micro.luteal.line2': 'متابولیسم پایه بدنت کمی بالاتر می‌ره و افزایش طبیعی اشتها هم به خاطر نیاز بدنت به تأمین انرژی تکمیلیه.',
  'insight.micro.luteal.line3': 'تورم ملایم یا حساسیت پستان‌ها توی این فاز شایعه و معمولاً با شروع پریود بعدی برطرف می‌شه.',
  'insight.micro.luteal.title': 'فاز لوتئال',
  'insight.micro.menstrual.line1': 'بدنت در حال بازسازی لایه داخلی رحمه؛ واسه همین احساس خستگی و نیاز به استراحت بیشتر توی این روزها کاملاً طبیعی و فیزیولوژیکه.',
  'insight.micro.menstrual.line2': 'سطح هورمون‌ها توی پایین‌ترین حد خودشونه؛ افت موقت انرژی طبیعیه و به‌مرور برطرف می‌شه.',
  'insight.micro.menstrual.line3': 'گرفتگی‌های عضلانی توی ۴۸ ساعت اول خیلی شایع هستن؛ استفاده از کمپرس گرم معمولاً مؤثرترین راه تسکین طبیعیه.',
  'insight.micro.menstrual.title': 'فاز قاعدگی',
  'insight.micro.ovulation.line1': 'تخمک آزاد شده و بازه بیولوژیک باروریت فعاله؛ توی این روزها احتمال بارداری در بالاترین سطح قرار داره.',
  'insight.micro.ovulation.line2': 'دیدن ترشحات شفاف، لغزنده و کشسان، یه نشونهٔ طبیعی از اوج باروری بدنته.',
  'insight.micro.ovulation.line3': 'تجربهٔ درد خفیف و یک‌طرفه توی ناحیه لگن (میتل‌اشمرز) توی این روزها شایعه و نشون‌دهندهٔ عملکرد طبیعی تخمدانه.',
  'insight.micro.ovulation.title': 'فاز تخمک‌گذاری',
  'insight.micro.pms.line1': 'نوسانات خلقی یا ولع غذایی توی این روزها منشأ کاملاً هورمونی داره و ناشی از تغییرات سریع پروژسترون روی سیستم عصبیته.',
  'insight.micro.pms.line2': 'این علائم موقتی هستن و معمولاً ظرف ۲۴ تا ۴۸ ساعت بعد از شروع خونریزی قاعدگی کاملاً برطرف می‌شن.',
  'insight.micro.pms.line3': 'این تغییرات رفتاری ریشه در بیولوژی بدنت دارن؛ با استراحت کافی و کاهش بار فکری می‌تونی به بدنت کمک کنی.',
  'insight.micro.pms.title': 'بازه PMS',
  'symptom.context.acne.normal': 'جوش یا آکنه قبل از پریود شایعه؛ این وضعیت به خاطر افزایش چربی پوست (سبوم) ناشی از تغییرات هورمونیه.',
  'symptom.context.acne.seeDoctor': 'اگه آکنه‌ها خیلی شدید و دردناک هستن یا به درمان‌های معمول پوستی جواب نمی‌دن، ارزش داره با پزشک مشورت کنی.',
  'symptom.context.anxiety.normal': 'اضطراب ملایم قبل از پریود شایعه؛ چون پروژسترون می‌تونه روی گیرنده‌های GABA توی مغز تأثیر بذاره.',
  'symptom.context.anxiety.seeDoctor': 'اما اگه اضطرابت شدید و مداومه، یا با علائم جسمی مثل تنگی نفس و تپش قلب همراه شده، حتماً باید بررسی بشه.',
  'symptom.context.backache.normal': 'کمردرد توی ناحیه پایینی کمر در دوران قاعدگی شایعه؛ انقباض‌های رحم می‌تونه به اعصاب این ناحیه فشار وارد کنه.',
  'symptom.context.backache.seeDoctor': 'اگه درد به صورت تیرکشنده به پاهات سرایت می‌کنه یا با بی‌حسی همراهه، نیاز به ارزیابی پزشکی داره.',
  'symptom.context.bloating.normal': 'نفخ قبل و در طول پریود خیلی شایعه؛ ترشح پروژسترون باعث کندتر شدن حرکت روده‌ها می‌شه.',
  'symptom.context.bloating.seeDoctor': 'اگه نفخت تا چند روز بعد از تموم شدن پریودت هم ادامه پیدا کرد یا همراه با درد شدید بود، بهتره با پزشک در میون بذاری.',
  'symptom.context.brainfog.normal': 'مه‌مغزی یا همون اختلال تمرکز و حواس‌پرت شدن توی دوران پریود و فاز لوتئال شایعه و کاملاً موقتیه.',
  'symptom.context.brainfog.seeDoctor': 'اما اگه این حالت با سردرد شدید، تغییر در بینایی یا علائم عصبیِ دیگه‌ای همراه شده، باید سریع بررسی بشه.',
  'symptom.context.breast_tender.normal': 'حساسیت پستان‌ها توی فاز لوتئال و قبل از پریود کاملاً طبیعیه و معمولاً خودبه‌خود برطرف می‌شه.',
  'symptom.context.breast_tender.seeDoctor': 'لمس توده جدید، ترشح از نوک پستان، یا دردی که فقط محدود به یه نقطه خاص و مشخص باشه، نیاز به بررسی پزشک داره.',
  'symptom.context.cramps.normal': 'گرفتگی و درد شکمی توی ۴۸ ساعت اول قاعدگی کاملاً طبیعیه. استفاده از کمپرس گرم و استراحت کافی به تسکینش کمک می‌کنه.',
  'symptom.context.cramps.seeDoctor': 'اگه دردت انقدر شدیده که فعالیت‌های روزمره‌ت رو مختل کرده، با مسکن‌های معمولی آروم نمی‌شه، یا خارج از دوران پریود هم ادامه داره، بهتره با پزشک مشورت کنی.',
  'symptom.context.depression.normal': 'احساس غمگینی خفیف یا بی‌حوصلگی قبل از قاعدگی شایعه و با تغییر سطح سروتونین در بدنت ارتباط داره.',
  'symptom.context.depression.seeDoctor': 'اگه این احساس خیلی عمیق و مداومه، بیشتر از دو هفته طول کشیده یا با افکار آسیب به خودت همراه شده، حتماً و بدون تأخیر از یه متخصص کمک بگیر.',
  'symptom.context.digestive.normal': 'ابتلا به یبوست یا اسهال توی دورهٔ پریود شایعه، چون تغییرات هورمونی روی عملکرد روده‌ها تأثیر می‌ذارن.',
  'symptom.context.digestive.seeDoctor': 'اگه این مشکلات گوارشی خیلی شدید و مداوم باشن، یا با خون همراه بشن، حتماً باید توسط پزشک بررسی بشن.',
  'symptom.context.dizziness.normal': 'سرگیجه ملایم توی دوران پریود می‌تونه از افت فشار یا خونریزی باشه؛ تو این روزها آب بیشتری بنوش.',
  'symptom.context.dizziness.seeDoctor': 'سرگیجه‌های مکرر و شدید، یا مواردی که با غش کردن (از حال رفتن) همراه باشن، حتماً باید بررسی بشن.',
  'symptom.context.fatigue.normal': 'احساس خستگی توی دوران پریود و فاز لوتئال طبیعیه، چون بدنت داره یه کار بیولوژیک سنگین رو پیش می‌بره.',
  'symptom.context.fatigue.seeDoctor': 'اگه خستگی مفرط و مداومی داری که با استراحت هم بهتر نمی‌شه یا فعالیت‌های روزمره‌ت رو مختل کرده، بهتره توسط پزشک بررسی بشه.',
  'symptom.context.food_craving.normal': 'ولع غذایی (به‌خصوص به شیرینی) قبل از پریود خیلی شایعه و به تغییرات هورمونی این روزها مربوطه؛ نشونهٔ ضعف اراده نیست.',
  'symptom.context.food_craving.seeDoctor': 'اگه این ولع غذایی با احساس گناه شدید یا رفتارهای سخت‌گیرانه و محدودکنندهٔ غذایی همراه شده، بهتره با یه متخصص گفتگو کنی.',
  'symptom.context.headache.normal': 'سردرد نزدیک زمان پریود شایعه؛ افت استروژن می‌تونه محرک این سردردها باشه.',
  'symptom.context.headache.seeDoctor': 'سردرد شدید و ناگهانی، یا سردردی که با علائم عصبی (مثل تاری دید و بی‌حسی) همراه باشه، باید فوراً بررسی بشه.',
  'symptom.context.hot_flash.normal': 'گرگرفتگی خفیف قبل از پریود می‌تونه شایع باشه و به خاطر تغییرات دمای بدن تحت تأثیر هورمون‌هاست.',
  'symptom.context.hot_flash.seeDoctor': 'اگه گرگرفتگی‌هات مکرر یا شدیدن، به‌خصوص اگه خارج از دوران پریود هم اتفاق می‌افتن، ارزشش رو داره که با پزشک صحبت کنی.',
  'symptom.context.insomnia.normal': 'بی‌خوابی قبل از پریود شایعه؛ تغییرات دمای بدن و هورمون‌ها می‌تونن روی کیفیت خوابت تأثیر بذارن.',
  'symptom.context.insomnia.seeDoctor': 'اگه دچار بی‌خوابی مزمن شدی (بیشتر از ۳ هفته) و این وضعیت عملکرد روزانه‌ت رو مختل کرده، بهتره با پزشک مشورت کنی.',
  'symptom.context.irritability.normal': 'حس تحریک‌پذیری (زودرنجی یا عصبی شدن) توی فاز لوتئال و دورهٔ PMS شایعه؛ این وضعیت موقتیه و با شروع پریود برطرف می‌شه.',
  'symptom.context.irritability.seeDoctor': 'اگه این حس خیلی شدیده و تعاملات یا کارهای روزمره‌ت رو مختل می‌کنه، بهتره ارزیابی بشه.',
  'symptom.context.leg_weakness.normal': 'سستی یا حس خالی کردن پاها توی روزهای اول پریود شایعه؛ پروستاگلاندین‌ها — همون موادی که باعث گرفتگی می‌شن — می‌تونن رگ‌ها رو گشاد و فشار خون رو موقتاً کمی پایین بیارن.',
  'symptom.context.leg_weakness.seeDoctor': 'اما ضعف مداوم و شدیدی که با استراحت یا مصرف مایعات برطرف نمی‌شه، از حال رفتن (غش کردن)، یا همراه شدن این حس با تنگی نفس و تپش قلب شدید، حتماً نیاز به ارزیابی پزشکی داره.',
  'symptom.context.mood_swings.normal': 'نوسانات خلقی قبل از پریود طبیعیه و به خاطر تأثیر تغییرات سریع هورمون‌ها روی سیستم عصبیته.',
  'symptom.context.mood_swings.seeDoctor': 'اگه این تغییرات خلقی شدیده و روابط بین‌فردی یا کار و بارت رو مختل کرده، گفتگو با یه متخصص می‌تونه به بررسی احتمال PMDD (اختلال ملال پیش از قاعدگی) کمک کنه.',
  'symptom.context.nausea.normal': 'تهوع ملایم توی روزهای اول پریود، به‌خصوص وقتی با گرفتگی‌های شکمی همراه می‌شه، طبیعیه.',
  'symptom.context.nausea.seeDoctor': 'اگه تهوعت شدید یا مداومه و مانع غذا خوردن یا مایعات نوشیدنت می‌شه، حتماً باید بررسی بشه.',
  'symptom.context.ovulation_pain.normal': 'درد خفیف و یک‌طرفهٔ لگن موقع تخمک‌گذاری (میتل‌اشمرز) طبیعیه و معمولاً از چند ساعت تا دو روز طول می‌کشه.',
  'symptom.context.ovulation_pain.seeDoctor': 'اگه دردت شدیده، با تب همراهه، بیشتر از ۳ روز طول کشیده، یا احتمال بارداری داری، نیاز به بررسی پزشکی داره.',
  'symptom.context.pelvic_heavy.normal': 'سنگینی ملایم لگن قبل یا در طول پریود طبیعیه، چون بافت رحم داره تغییراتی رو طی می‌کنه.',
  'symptom.context.pelvic_heavy.seeDoctor': 'اما اگه این سنگینی شدیده، مدام تکرار می‌شه یا اصلاً ارتباطی به زمان پریودت ندارد، نیاز به بررسی پزشکی داره.',
  'symptom.context.stomach.normal': 'دل‌درد ملایم توی دورهٔ پریود شایعه؛ چون هورمون‌ها روی دستگاه گوارش هم تأثیر می‌ذارن.',
  'symptom.context.stomach.seeDoctor': 'اگه دل‌دردت شدید یا مداومه، یا همراه با تب و استفراغه، حتماً لازمه توسط پزشک بررسی بشه.',
  'symptom.context.vaginal_burning.normal': 'سوزش خفیف و گذرا توی ناحیهٔ واژن می‌تونه دلایل سادهٔ زیادی داشته باشه؛ از تغییر طبیعی رطوبت و اسیدیتهٔ این ناحیه در طول سیکل گرفته تا حساسیت پوستی به پد، تامپون، شویندهٔ معطر یا لباس زیر تنگ. اگه فقط یکی دو روز طول بکشه و علامت دیگه‌ای نداشته باشی، معمولاً جای نگرانی نیست.',
  'symptom.context.vaginal_burning.seeDoctor': 'اگه سوزش بیشتر از چند روز ادامه داشت، هر ماه سر یه زمان مشخص از سیکلت برگشت، یا همراه شد با تغییر بو یا رنگ ترشحات، خارش، تب، درد لگن یا سوزش موقع ادرار کردن، بهتره با پزشک زنان مطرحش کنی. خوددرمانی با داروهای بدون نسخه، به‌خصوص وقتی تکرار می‌شه، می‌تونه علت اصلی رو پنهون کنه.',
  'symptom.context.vaginal_dryness.normal': 'میزان رطوبت طبیعی این ناحیه در طول سیکل بالا و پایین می‌شه و روزهای خشک‌تر — به‌خصوص بعد از پریود — طبیعیه. افت استروژن بعد از زایمان، توی دوران شیردهی، هنگام مصرف بعضی روش‌های هورمونی و در دوران گذار به یائسگی هم می‌تونه خشکی ایجاد کنه.',
  'symptom.context.vaginal_dryness.seeDoctor': 'اگه خشکی مداومه، باعث درد یا سوزش حین رابطه شده، یا با خونریزی خفیف بعد از رابطه همراهه، حتماً با پزشک مطرحش کن؛ این وضعیت راه‌های مدیریت مؤثری داره و لازم نیست باهاش کنار بیای.',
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
  'symptom.context.exertion_leakage.normal': 'نشت ادرار هنگام سرفه، عطسه، خنده یا ورزش خیلی شایع است — به‌خصوص بعد از زایمان و در سال‌های نزدیک یائسگی. شایع بودن یعنی تنها نیستی؛ یعنی این‌که چیز عجیبی برایت پیش نیامده.',
  'symptom.context.exertion_leakage.seeDoctor': 'اما شایع بودن به این معنی نیست که باید با آن کنار بیایی. تمرین‌های عضلات کف لگن و فیزیوتراپی تخصصی این ناحیه در بیشتر موارد مؤثرند و هرچه زودتر شروع شوند نتیجهٔ بهتری می‌دهند. اگر روی زندگی روزمره‌ات اثر گذاشته یا خودت اذیت شده‌ای، همین کافی است که مطرحش کنی.',
  'symptom.context.urge_leakage.normal': 'گاهی حس فوریت ناگهانی برای دستشویی و نرسیدن به موقع پیش می‌آید — گاهی با مصرف زیاد کافئین یا مایعات هم بدتر می‌شود.',
  'symptom.context.urge_leakage.seeDoctor': 'اگر تکرار می‌شود، خوابت را به هم می‌زند یا برنامه‌های روزانه‌ات را محدود کرده، ارزش دارد با پزشک مطرحش کنی. نکته‌ای که برای پزشک مهم است: نشت بعد از حس فوریت با نشتی که موقع سرفه و فعالیت اتفاق می‌افتد فرق دارد و درمانشان هم یکی نیست — پس اگر هر دو را داری، هر دو را بگو.',
  'symptom.context.pelvic_bulge.normal': 'احساس سنگینی در ناحیهٔ لگن، به‌خصوص آخر روز یا بعد از ایستادن طولانی، می‌تواند دلایل سادهٔ عضلانی داشته باشد.',
  'symptom.context.pelvic_bulge.seeDoctor': 'اگر حس می‌کنی چیزی در واژن برآمده یا پایین آمده، یا این حس با گذشت زمان بیشتر شده، بررسی توسط پزشک لازم است. این وضعیت راه‌های درمانی مؤثری دارد و بررسی زودتر گزینه‌های بیشتری پیش رویت می‌گذارد.',
  'symptom.context.dyschezia.normal': 'درد یا فشار موقع اجابت مزاج در روزهای پریود می‌تونه دلایل سادهٔ گوارشی داشته باشه — یبوست، نفخ، یا همون انقباض‌هایی که باعث درد پریود می‌شن و روی روده هم اثر می‌ذارن. یک‌بار اتفاق افتادنش معمولاً چیز نگران‌کننده‌ای نیست.',
  'symptom.context.dyschezia.seeDoctor': 'اگه این درد هر ماه سر پریودت برمی‌گرده، شدیده، یا با خون در مدفوع همراهه، ارزش داره با پزشک مطرحش کنی. نکتهٔ مهم برای پزشک اینه که آیا فقط توی روزهای پریود اتفاق می‌افته یا همیشه — پس اگه ثبتش می‌کنی، همین تمایز رو هم بهش بگو.',
  'symptom.context.dysuria.normal': 'سوزش یا دردِ خفیف موقعِ ادرار در روزهای پریود ممکن است از تماسِ ادرار با پوستِ حساس‌شده یا نوار بهداشتی باشد و یک‌بار اتفاق افتادنش معمولاً نگران‌کننده نیست.',
  'symptom.context.dysuria.seeDoctor': 'اگر این درد هر ماه سرِ پریودت برمی‌گردد، یا خون در ادرار، تب، یا دردِ پهلو و کمر هم داری، با پزشک مطرحش کن. برای پزشک مهم است بداند فقط در روزهای پریود پیش می‌آید یا همیشه.',
  'symptom.context.dyspareunia.normal': 'درد هنگام رابطه دلایل شایع و اغلب قابل‌حلی داره — خشکی، تحریک‌نشدن کافی، انقباض عضلات کف لگن از تنش یا اضطراب، یا التهاب موقتی. هیچ‌کدوم از این‌ها به این معنی نیست که مشکلی جدی وجود داره.',
  'symptom.context.dyspareunia.seeDoctor': 'اگه درد عمقیه (نه در ورودی)، تکرار می‌شه، یا نزدیک روزهای پریودت بدتر می‌شه، بررسی توسط پزشک منطقیه. این موضوع مطرح‌کردنش سخته ولی درمان‌های مؤثری داره؛ لازم نیست باهاش کنار بیای.',
  'symptom.context.vaginal_itching.normal': 'خارش خفیف گاه‌به‌گاه شایعه و اغلب پوستیه — واکنش به مواد معطر پد و دستمال مرطوب، شویندهٔ لباس، یا خشکی موقتی پوست این ناحیه. شست‌وشوی بیش از حد و استفاده از محصولات بهداشتیِ داخل واژن هم خودش می‌تونه خارش بسازه، نه اینکه درمانش کنه.',
  'symptom.context.vaginal_itching.seeDoctor': 'اگه خارش مداومه، خواب یا کارهای روزمره‌ت رو مختل کرده، با ترشحات غیرعادی یا زخم و ترک پوستی همراهه، یا با وجود کنار گذاشتن محصول مشکوک باز هم برمی‌گرده، بررسی توسط پزشک لازمه.',
  'symptom.metabolic.fatigue': 'خستگی در روزهای پیش از قاعدگی شایع است. برخی مطالعات کاهشِ اندکِ حساسیت به انسولین را در فاز لوتئال نشان داده‌اند؛ وعده‌هایی که کربوهیدرات را با پروتئین و فیبر ترکیب می‌کنند به پایداریِ انرژی کمک می‌کنند.',
  'symptom.metabolic.food_craving': 'ولعِ غذایی پیش از قاعدگی شایع است و نشانهٔ ضعفِ اراده نیست. برخی مطالعات کاهشِ اندکِ حساسیت به انسولین را در فاز لوتئال نشان داده‌اند؛ ترکیبِ کربوهیدرات‌های پیچیده با پروتئین یا چربی‌های سالم (مانند مغزها) به پایداریِ قند خون کمک می‌کند.',
  'cluster.note.endometriosis_leaning.label': 'دردِ شدید + مشکلات گوارشی + خونریزی نامنظم',
  'cluster.note.endometriosis_leaning.text': 'اگه هم‌زمان چند تا از این‌ها رو مدام تجربه می‌کنی — دردِ شدید قاعدگی که با مسکن معمولی خوب نمی‌شه، درد موقع رابطهٔ جنسی، درد دفع ادرار یا مدفوع، نفخ و مشکلات گوارشیِ هماهنگ با چرخه‌ت، یا خونریزی/لکه‌بینی بین پریودها — این ترکیب باهم، بیشتر از هر کدوم به‌تنهایی، ارزش داره جلوی پزشک مطرح بشه؛ این‌ها می‌تونن به اندومتریوز اشاره داشته باشن.',
  'cluster.note.pcos_leaning.label': 'بی‌نظمیِ چرخه + تغییرات پوست/مو/وزن',
  'cluster.note.pcos_leaning.text': 'اگه چرخه‌های نامنظم یا خیلی دور از هم (یا قطع‌شونده) رو با تغییراتی مثل رشد موی زائد روی صورت یا بدن، آکنهٔ مقاوم، ریزش مو، یا افزایش وزن نسبتاً ناگهانی تجربه می‌کنی، این ترکیب باهم می‌تونه به سندروم تخمدان پلی‌کیستیک (PCOS؛ اسم جدیدش از ۱۴۰۵: PMOS) اشاره داشته باشه — ارزش داره با پزشک در میون گذاشته بشه، به‌خصوص اگه بارداری هم برات دغدغه‌ست.',
  'share.follicular.friend': 'این روزا حسابی پرانرژیم و دلم یه برنامه خوب می‌خواد. 🌱 برنامه‌تون برای این هفته چیه؟',
  'share.follicular.partner': 'این روزا انرژیم بالا و ذهنم بازه. 🌱 وقت خوبیه اگه برنامه یا کار مهمی داریم پیشش بریم.',
  'share.luteal.friend': 'این روزا بیشتر تو فاز خونه‌موندن و آرامشم. ☕ اگه برنامه شلوغ نباشه بیشتر بهم می‌چسبه.',
  'share.luteal.partner': 'این چند روز بیشتر دلم آرامش و خلوت می‌خواد. ☕ اگه شد یه شب آروم و خونگی داشته باشیم عالیه.',
  'share.menstrual.friend': 'بچه‌ها من پریودم و امروز حالم زیاد خوب نیست. 🩸 اگه دیر جواب دادم نگران نشید، دارم استراحت می‌کنم.',
  'share.menstrual.partner': 'پریود شدم و امروز درد و انرژیم پایینه. 🩸 ممنون میشم امروز بیشتر هوامو داشته باشی و کارها رو بیشتر خودت جلو ببری.',
  'share.ovulation.friend': 'امروز تو بهترین حالتِ اجتماعی‌ام! ✨ بریم یه دورهمی بذاریم؟',
  'share.ovulation.partner': 'امروز حالم عالیه و خیلی دلم می‌خواد باهم وقت بگذرونیم. ✨',
  'share.pms.friend': 'این روزا تو فاز PMS-ام و ممکنه یکم گوشه‌گیر یا زودرنج باشم. 🍂 دلیلش شما نیستید، فقط هورمونامه.',
  'share.pms.partner': 'این چند روز کمی حساس و بی‌حوصله‌ام، به خاطر PMS. 🍂 اگه گاهی رو چیزای کوچیک واکنش نشون دادم، بدون دلیلش همینه — فقط یکم درک و صبر لازم دارم.',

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
  'dayTab.label.clinical': 'بالینی',
  'dayTab.label.discharge': 'ترشحات',
  'dayTab.label.energy': 'انرژی',
  'dayTab.label.sex': 'رابطه جنسی و پیشگیری',
  'dayTab.label.symptoms': 'علائم و درد',
  'flow.label.heavy': 'شدید (زیاد)',
  'flow.label.light': 'خفیف (کم)',
  'flow.label.medium': 'متوسط',
  'flow.label.spotting': 'لکه‌بینی',
  'symptom.severity.1': 'سبک',
  'symptom.severity.2': 'متوسط',
  'symptom.severity.3': 'شدید',
  'pain.side.center': 'وسط',
  'pain.side.left': 'سمت چپ',
  'pain.side.right': 'سمت راست',
  'pain.side.unsure': 'نامشخص',
  'pain.location.lower_abdomen': 'پایین شکم',
  'pain.location.lower_back': 'فیله / کمر',
  'pain.location.pelvic': 'ناحیه لگن',
  'pain.location.upper_abdomen': 'بالای شکم',
  'pain.severity.1': 'خفیف',
  'pain.severity.2': 'متوسط',
  'pain.severity.3': 'شدید',
  'pain.duration.all_day': 'مداوم (کل روز)',
  'pain.relief.not_taken': 'نخوردم',
  'pain.relief.helped': 'اثر کرد',
  'pain.relief.not_helped': 'اثر نکرد',
  'pain.impact.none': 'نه',
  'pain.impact.limited': 'مجبور شدم کمترشان کنم',
  'pain.impact.stopped': 'نتوانستم انجامشان بدهم',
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
  'bleed.classification.reason.manual': 'این دوره به درخواست خودت از محاسبات قاعدگی کنار گذاشته شده.',
  'bleed.classification.reason.spotting_only': 'چون فقط لکه‌بینی ثبت شده و خونریزی واقعی گزارش نشده.',
  'bleed.classification.reason.ovulation_anchored': 'یه خونریزی سبک نزدیک به زمان تخمک‌گذاریِ تأییدشده‌ت؛ این حالت با لکه‌بینیِ طبیعیِ دوران تخمک‌گذاری همخوانی داره.',
  'bleed.classification.reason.fertile_signal': 'یه خونریزی سبک هم‌زمان با نشانه‌های باروری (مثل ترشحات یا مثبت شدن تست LH)؛ این وضعیت با لکه‌بینیِ میان‌سیکل سازگاره.',
  'bleed.classification.reason.personal_baseline': 'این خونریزی از الگوی همیشگیِ پریودهای خودت سبک‌تر و کوتاه‌تره.',
  'bleed.classification.reason.personal_baseline_coldstart': 'یه خونریزی سبک و کوتاه. چون هنوز دیتای کافی از الگوی پریودت نداریم، برای احتیاط فعلاً این رو به عنوان لکه‌بینی در نظر می‌گیریم تا به‌مرور الگوی بدنت رو بهتر بشناسیم.',
  'bleed.classification.reason.luteal_anchored': 'با توجه به فاصله‌ای که از تخمک‌گذاریِ تأییدشده‌ت گذشته و میانگین طول فاز لوتئالت، این خونریزی نشانهٔ شروع پریود جدیدته.',
  'bleed.classification.reason.premenstrual_precursor': 'این خونریزیِ سبک چند روز قبل از یک خونریزیِ پررنگ‌تر ثبت شده؛ به همین دلیل به‌عنوان لکه‌بینیِ پیش از پریود در نظر گرفته شده، نه شروع خودِ پریود.',
  'bleed.classification.reason.postpartum_lochia': 'این خونریزی در بازهٔ چند هفتهٔ اول پس از زایمانی که ثبت کرده‌ای رخ داده؛ به همین دلیل به‌عنوان خونریزی پس از زایمان (لوشیا) در نظر گرفته شده، نه شروع یک پریود جدید. اگه یک نوار بهداشتی رو در یک ساعت یا کمتر خیس می‌کنه، لخته‌های بزرگ داره، یا بعد از کم شدن دوباره زیاد شده، همین امروز به پزشک مراجعه کن.',
  'bleed.classification.reason.default': 'این خونریزی از نظر مقدار و فاصله از پریود قبلی با شروع یک پریود جور درمیاد.',
  'bleed.classification.header.period_start': 'شروع پریود حساب شد',
  'bleed.classification.header.period_continuation': 'جزو همین پریود حساب شد',
  'bleed.classification.header.lochia': 'خونریزی پس از زایمان حساب شد',
  'bleed.classification.header.manual': 'به خواست تو از محاسبه کنار رفت',
  'bleed.classification.header.premenstrual_precursor': 'لکه‌بینی پیش از پریود حساب شد',
  'bleed.classification.header.mid_cycle': 'لکه‌بینی وسط سیکل حساب شد',
  'bleed.classification.header.shorter_than_pattern': 'لکه‌بینی حساب شد (کوتاه‌تر از پریودهایت)',
  'bleed.classification.header.default': 'لکه‌بینی حساب شد',
  'bleed.classification.reason_suffix': 'دشتان خودش این رو از روی داده تشخیص می‌ده — لازم نیست تو تصمیم بگیری.',
  'bleed.classification.colorNote.period': 'رنگ خون پریود معمولاً در طول روزها تغییر می‌کنه؛ قرمز روشن یعنی خون تازه‌تر.',
  'bleed.classification.colorNote.spotting': 'خون قهوه‌ای یا تیره در لکه‌بینی شایعه، چون کندتر خارج شده و کمی اکسید شده — یکی از دلایلی که دشتان این رو لکه‌بینی تشخیص داده، نه پریود.',
  'bleed.classification.excludeButton': 'اگر مطمئنی این قاعدگی واقعی نبوده، از محاسبات کنار بگذارش',
  'bleed.classification.excludeNote': 'اگه مطمئن نیستی، لازم نیست کاری کنی؛ دشتان خودش حسابش رو نگه می‌داره.',
  'bleed.classification.restoreButton': 'بازگرداندن به محاسبات قاعدگی',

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
  'drsp.card.placementTitle': 'ردیابی روزانهٔ حال‌وهوا',
  'drsp.card.placementBody': 'بدن و ذهن ما در طول ماه تغییرات زیادی رو تجربه می‌کنن. با ثبت روزانهٔ احساساتت تو این بخش، به مرور متوجه الگوهای چرخه‌ات می‌شی و می‌تونی یک گزارش مستند برای پزشکت داشته باشی. (راستی، مواردی که اینجا وارد می‌کنی، همزمان تو بخش «علائم و درد» هم {emphasis} تا نیازی به دوباره‌کاری نداشته باشی.)',
  'drsp.card.placementEmphasis': 'نمایش داده می‌شن',
  'drsp.card.screenTitle.core': 'احساسات اصلی امروز',
  'drsp.card.moreDetailsButton': '+ ثبت جزئیات بیشتر (علائم تکمیلی)',
  'drsp.card.screenTitle.screen2': 'هیجانات تکمیلی و شناخت',
  'drsp.card.screenTitle.screen3': 'انرژی، خواب و تغذیه',
  'drsp.card.screenTitle.screen4': 'علائم جسمانی',
  'drsp.card.screenTitle.screen5': 'تداخل در عملکرد روزانه',
  'drsp.card.continueButton': 'ادامه (ثبت جزئیات بیشتر) ←',
  'drsp.card.prevButton': '→ قبلی',
  'drsp.card.nextButton': 'بعدی ←',
  'drsp.coreChart.insufficientData': '{item} — برای رسم این نمودار حداقل ۲ ثبت لازم است.',
  'drsp.coreChart.ariaSummary': 'نمودار روند {item}: {count} ثبت، مقیاس ۱ تا ۶، در طول این چرخه.',
  'drsp.coreChart.cpassThreshold': 'آستانه C-PASS',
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
  'pbac.card.intro': 'پدها، تامپون‌ها و لخته‌های امروز رو بشمار؛ مقدار خونریزی رو دقیق‌تر تخمین می‌زنه و جای «شدت» بالا رو نمی‌گیره.',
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
  'pbac.card.redFlagTitle': 'کی باید فوراً اقدام کنی',
  'pbac.card.redFlagRate': 'هر ساعت یک پد یا تامپون کاملاً خیس، بیش از دو ساعت پشت سر هم',
  'pbac.card.redFlagClots': 'لخته‌های بزرگ‌تر از یک سکه (حدودِ ۲٫۵ سانت)، پشت سر هم',
  'pbac.card.redFlagSymptoms': 'سرگیجه، ضعف، تپش قلب یا حس غش همراه خونریزی',
  'pbac.card.redFlagAction': 'منتظر پایان پریود نمان — همان موقع به پزشک یا اورژانس مراجعه کن.',
  'pbac.card.redFlagCannotDetect': 'دشتان نمی‌تواند این وضعیت را خودش تشخیص دهد، چون ساعت ثبت نمی‌شود؛ به قضاوت خودت تکیه کن، نه به این عدد.',
  'pbac.card.todayScoreLabel': 'امتیاز امروز: {score}',
  'pbac.card.periodTotalLabel': 'مجموع این پریود: {total}',
  'pbac.card.groupTitle.pads': 'پد',
  'pbac.card.groupTitle.tampons': 'تامپون',
  'pbac.card.groupTitle.clots': 'لخته',
  'pbac.card.groupTitle.flooding': 'نشتِ ناگهانی و شدید',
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
  'pbac.hint.soaked': 'کاملاً اشباع؛ تقریباً تمامش خیس',
  'pbac.label.clotSmall': 'کوچک',
  'pbac.label.clotLarge': 'بزرگ (بیش از ۲٫۵ سانت)',
  'pbac.label.floodingToday': 'تعداد امروز',
  'pbac.card.menorrhagiaNote': 'مجموع این پریود به حدی رسیده که این چک‌لیست برای بررسیِ خونریزی سنگین در نظر می‌گیرد. جای نگرانی نیست؛ در ویزیت بعدی به پزشکت بگو.',

  // --- MucusPicker / LhPicker / ContraceptionControl (components.jsx) --------------------
  // Fifth pass over components.jsx, 2026-08-23.
  // Moved verbatim, no rewording. NOT-YET-NATIVE-SPEAKER-REVIEWED throughout — same bar as
  // before the move; see AGENTS.md's clinical-copy-review list (the contraception section in
  // particular is flagged there under the 2026-08-16 copperIud/sex-tab-move entries).
  // Both LhPicker and ContraceptionControl destructured their option arrays as `[v, t]` before
  // this pass, shadowing the imported message helper — renamed to `[v, labelKey]` at the call
  // site as part of the migration.
  'mucusPicker.card.collapsedLabel': 'ثبت ترشحات (اختیاری)',
  'mucusPicker.card.title': 'ترشحات دهانه رحم',
  'mucusPicker.card.subtitle': 'از چیزهایی که امروز دیدی یا حس کردی، بارورترینش رو انتخاب کن.',
  'mucusPicker.card.confounders': 'خیسیِ موقعِ برانگیختگیِ جنسی، و تا یه روز بعد از رابطه، منی یا ژلِ روان‌کننده ممکنه شبیهِ ترشحِ بارور باشن. برای ثبتِ امروز، به چیزی تکیه کن که بقیهٔ روز دیدی یا حس کردی؛ مثلاً موقعِ دستشویی رفتن.',
  'mucusPicker.card.confoundersToggle': 'چه چیزهایی ممکنه شبیهِ ترشحِ بارور باشن؟',
  'lhPicker.card.title': 'کیت تخمک‌گذاری (LH)',
  'lhPicker.card.subtitle': 'تست ادرار',
  'lhPicker.card.groupAriaLabel': 'کیت تخمک‌گذاری',
  'lhPicker.result.negative': 'منفی',
  'lhPicker.result.positive': 'مثبت',
  'lhPicker.result.peak': 'اوج',
  'lhPicker.status.empty': 'نتیجهٔ کیت رو انتخاب کن',
  'lhPicker.status.negative': 'یک خط، یا خط دوم کم‌رنگ‌تر',
  'lhPicker.status.positive': 'خط دوم هم‌رنگ خط کنترل',
  'lhPicker.status.peak': 'خط دوم پررنگ‌تر از کنترل',
  'contraception.card.sectionTitle': 'پیشگیری از بارداری',
  'contraception.card.groupAriaLabel': 'روش پیشگیری از بارداری فعال',
  'contraception.method.shortActing': 'قرص/پچ/حلقه',
  'contraception.method.larc': 'آی‌یو‌دی هورمونی/ایمپلنت',
  'contraception.method.injectable': 'تزریقی (دپو)',
  'contraception.method.copperIud': 'آی‌یو‌دی مسی (بدون هورمون)',
  'contraception.status.injectableActive': 'تزریق جدید داشتی؟ دوباره بزن تا تاریخش به‌روز شه',
  'contraception.status.copperIudActive': 'فعاله — هورمونی نیست، پس تخمک‌گذاری سر جاشه و دشتان دما و ترشحات رو می‌خونه',
  'contraception.status.otherActive': 'فعاله — تا وقتی خودت «متوقفش کردم» رو بزنی همینطور می‌مونه، لازم نیست هر روز دوباره ثبت کنی',
  'contraception.status.inactive': 'اگه روشی استفاده می‌کنی، انتخابش کن',
  'contraception.card.stopButton': 'متوقفش کردم',
  'contraception.since.label': 'از {date}',
  'contraception.since.editButton': 'تاریخش رو عوض کن',
  'contraception.since.editHint': 'اگه قبل از امروز شروعش کردی، روزی که شروع کردی رو انتخاب کن.',
  'contraception.since.errorFuture': 'تاریخ شروع نمی‌تونه بعد از امروز باشه.',
  'contraception.since.errorBeforePrevious': 'این تاریخ قبل از شروع روش قبلیته؛ یه روز بعدتر رو انتخاب کن.',
  'contraception.since.saveButton': 'ذخیره',
  'contraception.since.cancelButton': 'انصراف',
  'contraception.card.justStoppedNote': 'بدنت داره به سیکل طبیعی برمی‌گرده — پیش‌بینی‌ها فعلاً محتاط‌ترن تا الگوی واقعیت روشن شه.',
  'contraception.missedDose.cancelButton': 'ثبت فراموشی دوز رو لغو کن',
  'contraception.missedDose.toggleButton': 'دوز رو یادم رفت',
  'contraception.missedDose.activeNote': 'ممکنه تا چند روز این روش کمتر از همیشه ازت محافظت کنه. برای اینکه بدونی الان باید چه کار کنی — مثلاً آیا کاندوم یا قرص اورژانسی لازمه — بروشور داخل بستهٔ دارو رو بخون یا از داروساز بپرس. پیش‌بینی‌ها فعلاً محتاط‌ترن و ثبت دمای پایهٔ بدن کمک می‌کنه زودتر بفهمیم تخمک‌گذاری برگشته یا نه.',
  'contraception.missedDose.autoOnlyNote': 'این بر اساس تاریخ آخرین تزریقت خودش فعال شد، نه یه گزارش دستی — چون بیش از ۱۵ هفته از اون تاریخ گذشته.',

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
  'dayEditor.rows.loggedAriaLabel': 'ثبت شده',
  'dayEditor.clinical.bbtLabel': 'دمای پایهٔ بدن (BBT)',
  'dayEditor.clinical.bbtHint': 'قبل از بلند شدن از تخت',
  'dayEditor.clinical.disturbancesTitle': 'عوامل مخدوش‌کننده دما',
  'dayEditor.clinical.disturbancesHint': 'اگه یکی از این‌ها بود بزن؛ دمای اون روز توی محاسبه حساب نمی‌شه.',
  'dayEditor.discharge.mirrorTitle': 'علائم این ناحیه',
  'dayEditor.symptoms.subtitle': 'هر علامتی داشتی بزن؛ دشتان خودش علائم پریود و PMS رو جدا می‌کنه.',
  'dayEditor.ec.sectionTitle': 'قرص اورژانسی',
  'dayEditor.sex.feelTitle': 'چطور بود؟',
  'dayEditor.sex.feel.pain': 'درد',
  'dayEditor.sex.feel.dry': 'خشکی',
  'dayEditor.sex.feel.good': 'خوب',
  'dayEditor.ec.groupAriaLabel': 'نوع قرص اورژانسی مصرف‌شده',
  'dayEditor.ec.type.lng': 'لوونورژسترل',
  'dayEditor.ec.dose.lng': '(۲ قرص)',
  'dayEditor.ec.type.upa': 'اولیپریستال',
  'dayEditor.ec.dose.upa': '(تک قرص)',
  'dayEditor.ec.activeNote': 'پیش‌بینی‌ها چند روز محتاط‌ترن؛ تخمک‌گذاری ممکنه دیر بشه و خونریزی نامنظم طبیعیه',
  'dayEditor.ec.inactiveNote': 'قرص اورژانسی خوردی؟ نوعش رو انتخاب کن',
  'dayEditor.notes.title': 'یادداشت روزانه',
  'dayEditor.notes.saveAriaLabel': 'ذخیرهٔ یادداشت',
  'dayEditor.notes.placeholder': 'یادداشت امروز...',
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
  'medicalReport.header.title': 'گزارش بالینی سیکل قاعدگی بر پایه متد Symptothermal',
  'medicalReport.header.meta': 'استخراج شده از هستهٔ پردازش دشتان (نسخه آفلاین) • تاریخ گزارش: {date}',
  'medicalReport.header.disclaimer': 'تفسیر بالینی و تشخیص نهایی بر عهده متخصص است.',
  'medicalReport.stat.avgCycleLength': 'میانگین طول سیکل (روز)',
  'medicalReport.stat.avgPeriodLength': 'میانگین مدت خونریزی (روز)',
  'medicalReport.stat.regularityStatus': 'وضعیت فواصل قاعدگی',
  'medicalReport.stat.recordedCycles': 'تعداد چرخه‌های ثبت‌شده',
  'medicalReport.stat.confirmedOvulations': 'جهش حرارتی تأییدشده / سیکل‌های با ثبت کافی دما',
  'medicalReport.stat.lutealPhaseLength': 'طول فاز لوتئال محاسباتی (روز)',
  'medicalReport.stat.samplesSuffix': ' (از {n} سیکل)',
  'medicalReport.stat.cycleLengthRange': 'دامنهٔ تغییرات طول سیکل (روز)',
  'medicalReport.stat.irregular': 'نوسان شدید (Irregular)',
  'medicalReport.stat.normalRange': 'در محدوده طبیعی',
  'medicalReport.stat.regularityPattern': 'الگوی بیولوژیک نظم',
  'medicalReport.alert.developmentalLabel': 'ملاحظه بالینی:',
  'medicalReport.alert.developmentalText': 'طبق اظهار کاربر، قاعدگی به‌تازگی شروع شده است (مرحله پس از منارک). وجود نوسانات شدید در طول سیکل و چرخه‌های بدون تخمک‌گذاری در سال‌های نخستین پس از منارک از نظر فیزیولوژیک شایع بوده و لزوماً به معنای اختلال ساختاری یا هورمونی نیست.',
  'medicalReport.alert.developmentalOutOfRange': 'دست‌کم یک سیکل خارج از محدودهٔ معمول نوجوانی ({min} تا {max} روز، ACOG) ثبت شده است.',
  'medicalReport.alert.developmentalHeavyBleeding': 'خونریزی سنگین (امتیاز PBAC ۱۰۰ یا بیشتر) ثبت شده است؛ این در نوجوانی طبیعی تلقی نمی‌شود و بررسی کم‌خونی و اختلالات انعقادی را مطرح می‌کند.',
  'medicalReport.alert.irregularLabel': 'توجه بالینی:',
  'medicalReport.alert.irregularText': 'طول چرخه‌ها دارای واریانس بالایی بوده و در چندین سیکل، تخمک‌گذاری با تأخیر جدی مواجه شده یا جهش حرارتی ثبت نشده است. این الگو با معیارهای بالینی اولیگو/آن‌اوولیشن (Oligo/Anovulation) همخوانی دارد؛ ارزیابی‌های هورمونی تکمیلی پیشنهاد می‌شود.',
  'medicalReport.alert.irregularTextNoBbt': 'طول چرخه‌ها دارای واریانس بالایی بوده است. دمای پایهٔ بدن به اندازهٔ کافی ثبت نشده، بنابراین وضعیت تخمک‌گذاری از این داده‌ها قابل ارزیابی نیست.',
  'medicalReport.alert.perimenopauseEarlyText': 'اختلاف ۷ روز یا بیشتر بین طول سیکل‌های پی‌درپی، به‌طور مکرر، همراه با گرگرفتگی غیرچرخه‌ای ثبت شده است؛ این الگو با مرحلهٔ گذار اولیهٔ یائسگی (STRAW+10، مرحلهٔ ‎-2) هم‌خوانی دارد. دلایل دیگر، از جمله بارداری و اختلال تیروئید، کنار گذاشته نشده‌اند.',
  'medicalReport.alert.perimenopauseLateText': 'دو بازهٔ پی‌درپی بدون خونریزی، هرکدام ۶۰ روز یا بیشتر، ثبت شده است؛ این الگو با مرحلهٔ گذار دیررس یائسگی (STRAW+10، مرحلهٔ ‎-1) هم‌خوانی دارد. دلایل دیگر، از جمله بارداری و اختلال تیروئید، کنار گذاشته نشده‌اند.',
  'medicalReport.chart.heading': 'منحنی نوسانات دمای پایه بدن (BBT) — آخرین سیکل دارای داده',
  'medicalReport.history.heading': 'تاریخچه چرخه‌ها (حداکثر ۶ سیکل اخیر)',
  'medicalReport.history.startDate': 'تاریخ شروع سیکل',
  'medicalReport.history.cycleLength': 'طول کامل سیکل (روز)',
  'medicalReport.history.periodLength': 'مدت زمان خونریزی (روز)',
  'medicalReport.history.inProgress': 'در جریان',
  'medicalReport.history.postpartumBleed': 'خونریزی پس از زایمان',
  'feed.alert.pregnancyDanger.text': 'در روزهای اخیر نشانه‌ای ثبت کردی که در بارداری یعنی همین امروز باید به پزشک، ماما یا اورژانس مراجعه کنی: خونریزی همراه با درد، خونریزی زیاد، درد شدید یا یک‌طرفهٔ شکم، یا سرگیجه همراه با خونریزی یا درد.',
  'feed.alert.injectableLate.title': 'آمپولت دیر شده',
  'feed.alert.injectableLate.text': 'بیش از ۱۵ هفته از آخرین تزریقت گذشته، پس آمپول دیگه به‌طور قابل‌اطمینان جلوی بارداری رو نمی‌گیره. تا تزریق بعدی از کاندوم استفاده کن. اگه رابطهٔ بدون محافظت داشتی، دربارهٔ قرص اورژانسی و تست بارداری با پزشک یا داروساز صحبت کن، و برای تزریق بعدی به مرکز درمانی برو.',
  'feed.alert.frequentCycles.title': 'پریودهای پرتکرار',
  'feed.alert.frequentCycles.text': 'پریودهات معمولاً کمتر از ۲۴ روز یک‌بار شروع می‌شن. اگه این روند ادامه پیدا کرد، بهتره با پزشک مشورت کنی.',
  'doctorQuestions.frequentCycles.question': 'پریودهای من معمولاً کمتر از ۲۴ روز یک‌بار شروع می‌شوند؛ آیا این نیاز به بررسی دارد؟',
  'medicalReport.alert.frequentText': 'فاصلهٔ شروع پریودها به‌طور پیوسته کوتاه‌تر از ۲۴ روز (حد پایین محدودهٔ طبیعی FIGO) بوده است.',
  'medicalReport.stat.frequent': 'پرتکرار (Frequent)',
  'feed.alert.infrequentCycles.title': 'فاصلهٔ زیاد بین پریودها',
  'feed.alert.infrequentCycles.text': 'فاصلهٔ شروع پریودهات معمولاً بیشتر از ۳۸ روزه. اگه این روند ادامه پیدا کرد، بهتره با پزشک مشورت کنی.',
  'doctorQuestions.infrequentCycles.question': 'فاصلهٔ شروع پریودهای من معمولاً بیشتر از ۳۸ روز است؛ آیا این نیاز به بررسی دارد؟',
  'medicalReport.alert.infrequentText': 'فاصلهٔ شروع پریودها بیشتر از ۳۸ روز (حد بالای محدودهٔ طبیعی FIGO) بوده است.',
  'medicalReport.stat.infrequent': 'با فاصلهٔ زیاد (Infrequent)',
  'medicalReport.history.pregnancyEndBleed': 'خونریزی پایان بارداری',
  'medicalReport.history.pregnancy': 'بارداری',
  'medicalReport.dailyLog.heading': 'گزارش لاگ روزانه (نشانگرهای حرارتی، ترشحی و علائم بالینی)',
  'medicalReport.dailyLog.date': 'تاریخ',
  'medicalReport.dailyLog.cycleDay': 'روز سیکل',
  'medicalReport.dailyLog.bleedStatus': 'وضعیت خونریزی',
  'medicalReport.dailyLog.bbt': 'دمای پایه (BBT)',
  'medicalReport.dailyLog.lh': 'کیت تخمک‌گذاری (LH)',
  'medicalReport.dailyLog.symptoms': 'علائم فیزیکی و خلقی گزارش‌شده',
  'medicalReport.dailyLog.sexActivity': 'فعالیت جنسی',
  'medicalReport.lhLabel.peak': 'اوج (Peak)',
  'medicalReport.sex.logged': 'ثبت شده',
  'medicalReport.sex.protected': ' (با محافظت)',
  'medicalReport.sex.unprotected': ' (بدون محافظت)',
  'medicalReport.pain.heading': 'پروتکل ثبت لگنی و درد شکمی شدید',
  'medicalReport.pain.location': 'موقعیت آناتومیک',
  'medicalReport.pain.severity': 'شدت درد',
  'medicalReport.pain.duration': 'تداوم زمانی',
  'medicalReport.pain.relief': 'اثر مسکن',
  'medicalReport.pain.impact': 'اثر بر کارهای روزمره',
  'medicalReport.pain.note': 'یادداشت بالینی کاربر',
  'medicalReport.painLocation.lowerBack': 'کمر/پهلو',
  'medicalReport.alert.noPeriodText': 'از آخرین پریود ثبت‌شده {days} روز گذشته و در این مدت ثبت روزانه ادامه داشته است، پس نبودِ پریود در داده‌ها ناشی از ثبت‌نکردن نیست. این با تعریف قطع قاعدگی ثانویه (۳ ماه یا بیشتر، یا ۶ ماه اگر پیش‌تر نامنظم بوده) هم‌خوانی دارد. بارداری، اختلال تیروئید و افزایش پرولاکتین از این داده‌ها کنار گذاشته نشده‌اند.',
  'medicalReport.pbac.heading': 'امتیاز چک‌لیست شدت خونریزی (PBAC) — پریودهای اخیر',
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
  'medicalReport.drspSummary.note': 'هر ردیف یک آیتم DRSP است و نتیجه با همان محاسبهٔ C-PASS خودِ اپ به دست آمده (بازهٔ پیش از قاعدگی: ۷ روز آخر سیکل؛ پس از قاعدگی: روز ۴ تا ۱۰). جدول روزانهٔ کامل فقط وقتی چاپ می‌شود که بیمار آن را انتخاب کند.',
  'medicalReport.dailyLog.bbtOnlyNote': 'روزهایی که فقط دمای پایه در آن‌ها ثبت شده در این جدول نیامده‌اند؛ دمای آخرین سیکلِ دارای داده در نمودار بالا هست.',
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
  'doctorQuestions.severePain.question': 'در چند روز درد شدید شکمی/لگنی ثبت کرده‌ام؛ آیا ارزیابی بالینی برای علت این دردها لازم است؟',
  'doctorQuestions.severePain.evBase': '‏{days} روز درد شدید',
  'doctorQuestions.severePain.evLocation': '، بیشتر در {location}',
  'doctorQuestions.severePain.evOverlap': '، {days} روز هم‌زمان با خونریزی',
  'doctorQuestions.prolongedBleeding.question': 'خونریزی من در برخی سیکل‌ها ۸ روز یا بیشتر طول کشیده؛ آیا این نیاز به بررسی دارد؟',
  'doctorQuestions.prolongedBleeding.ev': '‏{count} سیکل با خونریزی ≥۸ روز (مرجع: ACOG خونریزی بیش از ۷ روز را نیازمند بررسی می‌داند؛ حد بالای طبیعی در FIGO ۸ روز است)',
  'insights.heavyFlow.title': 'چند پریودِ سنگین پشت سرِ هم',
  'insights.heavyFlow.body': 'در {periods} پریود از {evaluated} پریودِ آخرت، دست‌کم ۳ روز خونریزیِ «زیاد» ثبت کرده‌ای. پریودِ سنگینی که زندگیِ روزمره‌ات را مختل می‌کند چیزی نیست که مجبور باشی تحملش کنی و قابلِ درمان است — ارزش دارد با پزشک مطرحش کنی، به‌خصوص اگر خستگی، سرگیجه یا تنگیِ نفس هم داری، چون خونریزیِ زیاد می‌تواند ذخیرهٔ آهنِ بدن را کم کند. اگر خواستی، «چک‌لیست دقیق شدت خونریزی (PBAC)» در ثبتِ روزانه تصویرِ دقیق‌تری به پزشک می‌دهد.',
  'doctorQuestions.heavyFlow.question': 'در چند پریودِ اخیر چند روز خونریزیِ زیاد داشته‌ام؛ آیا بررسیِ علتِ آن و آزمایشِ خون برای کم‌خونی و ذخیرهٔ آهن (فریتین) لازم است؟',
  'doctorQuestions.heavyFlow.ev': '‏{periods} پریود از {evaluated} پریودِ اخیر با دست‌کم ۳ روز خونریزیِ «زیاد» — بر اساسِ سطحِ جریانی که خودِ او ثبت کرده، نه اندازه‌گیریِ حجمِ خون',
  'doctorQuestions.offPeriodPain.ev': '‏درد لگن خارج از روزهای پریود در {months} ماه از شش ماه گذشته',
  'doctorQuestions.offPeriodPain.evAll': '‏درد لگن خارج از روزهای پریود در هر شش ماه گذشته',
  'doctorQuestions.offPeriodPain.question': 'در ماه‌های اخیر در روزهایی که پریود نیستم هم درد لگن دارم. آیا این نیاز به بررسی دارد؟',
  'doctorQuestions.postcoital.ev': '‏{count} بار خونریزیِ غیر از پریود در روزِ رابطه یا روز بعد از آن ثبت شده',
  'doctorQuestions.postcoital.question': 'بعد از رابطهٔ جنسی چند بار خونریزی یا لکه‌بینی داشته‌ام. آیا معاینه یا آزمایش لازم است؟',
  'doctorQuestions.noPeriod.ev': '‏{days} روز از آخرین پریود ثبت‌شده، با ثبت منظم در این مدت',
  'doctorQuestions.noPeriod.question': 'پریودم مدت زیادی قطع شده. چه آزمایش‌هایی لازم است — مثل تست بارداری، تیروئید، پرولاکتین و هورمون‌های دیگر؟',
  'doctorQuestions.pbacMenorrhagia.question': 'طبق چک‌لیست PBAC که برای خونریزی‌ام ثبت کرده‌ام، امتیاز یک یا چند پریود به آستانه‌ای رسیده که معمولاً با خونریزی سنگین قاعدگی (HMB) مرتبط دانسته می‌شود؛ آیا نیاز به بررسی دارد؟ آیا برای بررسیِ کمبودِ آهن، علاوه بر شمارشِ کاملِ خون (CBC)، فریتین هم باید اندازه گرفته شود؟',
  'doctorQuestions.pbacMenorrhagia.evBase': 'بالاترین امتیاز ثبت‌شده: {score} (آستانهٔ مرجع چک‌لیست Higham/PBAC برای خونریزی سنگین قاعدگی: ≥۱۰۰، که با از دست رفتن بیش از حدود ۸۰ میلی‌لیتر خون مرتبط دانسته شده)',
  'doctorQuestions.pbacMenorrhagia.evCount': '؛ در {count} پریود امتیاز به این آستانه رسیده',
  // evNoChart (added 2026-09-07, decision D2) — the doctor-facing honesty clause. Naming
  // Higham/PBAC implies the PICTORIAL chart was used; it was not, so this says so. Semantic
  // constraint: it must state the LIMITATION (no reference images, product absorbency unmodelled)
  // without inviting the clinician to discard the number — the score is still her own prospective
  // record across cycles, which is the part a clinician cannot reconstruct in an appointment.
  'doctorQuestions.pbacMenorrhagia.evNoChart': '. توجه: این امتیاز بدون تصاویر مرجعِ اصلِ چک‌لیست و بدون در نظر گرفتن نوع و جذب محصول بهداشتی ثبت شده، پس بهتره به‌عنوان یک تخمین ساختاریافته و روند ثبت‌شده در طول چند سیکل خونده بشه، نه اندازه‌گیری دقیق حجم',
  'doctorQuestions.pbacMenorrhagiaNearMenarche.question': 'پریودهام از همون اولین باری که شروع شدن سنگین بوده‌اند؛ آیا لازم است برای احتمال وجود یک اختلال انعقادی زمینه‌ای آزمایش خون بدهم؟',
  'doctorQuestions.pbacMenorrhagiaNearMenarche.evSuffix': '. خونریزی سنگین که از نزدیکیِ همان زمان اولین پریود شروع شده، در نوجوانان با احتمال بیشتری با یک اختلال انعقادی زمینه‌ای مرتبط است؛ با وجود توصیهٔ بالینی دیرینه برای غربالگری این موارد، این آزمایش معمولاً کمتر از حد لازم انجام می‌شود',
  'doctorQuestions.highIrregularity.question': 'سیکل‌های من نوسان زیادی دارند؛ آیا بررسی هورمونی (مثلاً تیروئید، پرولاکتین، FSH/LH) لازم است؟',
  'doctorQuestions.highIrregularity.ev': 'طول سیکل بین {min} تا {max} روز در {count} سیکل (محدوده مرجع FIGO: ۲۴ تا ۳۸ روز)',
  'doctorQuestions.anovulatory.question': 'با وجود ثبت منظم دمای بدن، در چند سیکل اخیر جهش حرارتی دیده نشده؛ آیا این موضوع نیاز به پیگیری دارد؟',
  'doctorQuestions.anovulatory.ev': 'در چند سیکل اخیر با پوشش خوب دمای پایه، الگوی دو‌فازی ثبت نشده است. دمای پایه نشانهٔ غیرمستقیمی است؛ یک آزمایش خون پروژسترون در اواسط فاز لوتئال می‌تواند تخمک‌گذاری را قطعی‌تر بررسی کند',
  'doctorQuestions.shortLuteal.question': 'فاصلهٔ بین تخمک‌گذاری تا شروع پریودم (فاز لوتئال) در چند سیکل اخیر کوتاه بوده؛ آیا این نیاز به بررسی دارد؟',
  'doctorQuestions.shortLuteal.ev': 'میانگین محاسبه‌شدهٔ فاز لوتئال: {avgLuteal} روز، بر پایهٔ چند سیکل با جهش حرارتی تأییدشده. این عدد از اولین روزِ دمای بالا تا پریود بعدی شمرده شده و معمولاً حدود ۲ روز کوتاه‌تر از شمارش از روز جهش LH است؛ آستانهٔ رایج برای «فاز لوتئال کوتاه» (ASRM)، با شمارش از جهش LH، ۱۰ روز یا کمتر است. این تخمین از روی دمای پایه است؛ آزمایش پروژسترون در اواسط فاز لوتئال می‌تواند تخمک‌گذاری را تأیید کند، ولی هیچ آزمایش واحدی فاز لوتئال کوتاه را به‌طور قطعی تشخیص نمی‌دهد',
  'doctorQuestions.veryShortHighPhase.question': 'در چند سیکل اخیر، با وجود تأیید جهش حرارتی، فاز حرارتیِ بالا خیلی کوتاه محاسبه شده؛ آیا این نیاز به بررسی دارد؟',
  'doctorQuestions.veryShortHighPhase.ev': 'در ۳ سیکل یا بیشتر از ۴ سیکل اخیر با پوشش خوبِ دمای پایه، فاصلهٔ جهش حرارتی تا پریود کمتر از ۷ روز بوده — که می‌تواند خطای اندازه‌گیری دما باشد و نه لزوماً فاز لوتئالِ واقعاً کوتاه؛ یک آزمایش خون پروژسترون در اواسط فاز لوتئال می‌تواند آن را قطعی‌تر بررسی کند',
  'doctorQuestions.unexplainedSpotting.question': 'چند نوبت لکه‌بینی خارج از زمان پریود داشته‌ام که با تخمک‌گذاری هم‌زمان نبوده؛ آیا نیاز به بررسی دارد؟',
  'doctorQuestions.unexplainedSpotting.ev': '‏{count} نوبت لکه‌بینی بدون توضیح الگویی',
  'doctorQuestions.hotFlashes.question': 'گرگرفتگی‌هایی خارج از روزهای پریود تجربه می‌کنم؛ آیا لازم است علت آن بررسی شود؟',
  'doctorQuestions.hotFlashes.ev': 'گرگرفتگی در روزهای خارج از خونریزی ثبت شده است',
  'doctorQuestions.premenstrualSpotting.question': 'تو چند سیکل اخیر، قبل از شروع پریودم چند روز لکه‌بینی داشته‌ام؛ آیا این الگو نیاز به بررسی داره؟',
  'doctorQuestions.premenstrualSpotting.ev': 'لکه‌بینیِ پیش از پریود (۲ روز یا بیشتر) در چند سیکل اخیر تکرار شده — در یک مطالعه روی زنانی که برای ناباروری بررسی می‌شدند (Heitmann و همکاران، ۲۰۱۴)، این الگو با اندومتریوز مرتبط بوده است؛ این یافته در زنان به‌طور کلی تأیید نشده است',
  'doctorQuestions.vaginal.postMenstrual.question': 'سوزش/خارش/خشکی واژن رو بیشتر توی روزهای بعد از پریودم ثبت کرده‌ام؛ این زمان‌بندی چیزی رو مشخص می‌کنه؟',
  'doctorQuestions.vaginal.postMenstrual.ev': 'در {n} سیکل اخیر، این علامت بیشتر در بازهٔ بعد از پایان خونریزی تا حدود روز ۱۳ سیکل ثبت شده تا سایر روزها',
  'doctorQuestions.vaginal.premenstrual.question': 'سوزش/خارش/خشکی واژن رو بیشتر توی روزهای پیش از پریودم ثبت کرده‌ام؛ این زمان‌بندی چیزی رو مشخص می‌کنه؟',
  'doctorQuestions.vaginal.premenstrual.ev': 'در {n} سیکل اخیر، این علامت بیشتر در بازهٔ پیش از شروع خونریزی ثبت شده تا سایر روزهای سیکل',
  'doctorQuestions.vaginal.persistent.question': 'سوزش/خارش/خشکی واژن دارم که به بازهٔ خاصی از سیکلم محدود نیست؛ از کجا باید بررسی رو شروع کنیم؟',
  'doctorQuestions.vaginal.persistent.ev': 'در {n} سیکل اخیر، این علامت در هر سه بازهٔ پس از قاعدگی، میان‌سیکل و پیش از قاعدگی ثبت شده — یعنی الگوی وابسته به فاز سیکل ندارد',
  'doctorQuestions.vaginal.noCycleAnchor.question': 'سوزش/خارش/خشکی واژن دارم که تکرار می‌شه؛ با توجه به وضعیت فعلی‌ام از کجا شروع کنیم؟',
  'doctorQuestions.vaginal.noCycleAnchor.ev': 'در {n} ماه اخیر ثبت شده. در این دوره پیش‌بینی سیکل متوقف است، بنابراین زمان‌بندی نسبت به فاز سیکل قابل ارزیابی نیست و فقط تکرار گزارش می‌شود',
  'doctorQuestions.drspPattern.question': 'با توجه به شدت {domain} تو روزهای قبل از پریودم و تکرار اون تو چرخه‌های مختلف، چه راهکارهای درمانی یا روش‌هایی رو برای مدیریت این وضعیت پیشنهاد می‌دین؟',
  'doctorQuestions.drspPattern.ev': '‏در {passed} از {evaluated} چرخهٔ اخیر — بر پایهٔ ثبت روزانهٔ پرسش‌نامهٔ استاندارد DRSP',
  'doctorQuestions.drspPersistent.question': 'با توجه به این‌که {domain} من نه فقط پیش از پریود، بلکه در بیشتر روزهای سیکل هم هست و بعد از پایان خونریزی هم کامل از بین نمی‌ره، چه گزینه‌های درمانی — به‌خصوص روش‌هایی که فقط به روزهای پیش از پریود محدود نباشن — پیشنهاد می‌کنید؟',
  'doctorQuestions.drspPersistent.ev': '‏در {persistent} از {evaluated} سیکل اخیر (چرخه) — بر پایهٔ ثبت روزانهٔ پرسش‌نامهٔ استاندارد DRSP',
  // painPatternNote questions (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // The `cyclic` question is phrased as a management question, not a "what's wrong with me"
  // question, on purpose: period pain is near-universal, and a question that implies pathology
  // would be wrong for most of the users it fires for. Neither string may name a condition.
  'doctorQuestions.painCyclic.question': 'دردی که هنگام پریود دارم چند سیکل پشت سر هم تکرار شده؛ آیا برای بررسی علتش یا کنترل بهترش کاری هست که بتوانیم انجام دهیم؟',
  'doctorQuestions.painCyclic.ev': 'درد با شدت متوسط یا بیشتر، ثبت‌شده عمدتاً در روزهای قاعدگی، در {cycles} سیکل اخیر',
  'doctorQuestions.painCyclic.evLowIntensity': 'دردی که ثبت شده همیشه با شدت «متوسط» یا بیشتر نبوده، اما در {cycles} سیکل اخیر عمدتاً در روزهای قاعدگی تکرار شده',
  'doctorQuestions.painNonCyclic.question': 'دردی که ثبت کرده‌ام فقط مربوط به روزهای پریودم نیست و در بقیهٔ روزهای سیکل هم تکرار می‌شود؛ برای پیدا کردن علتش از کجا باید شروع کنیم؟',
  'doctorQuestions.painNonCyclic.ev': 'درد با شدت متوسط یا بیشتر، ثبت‌شده عمدتاً خارج از روزهای قاعدگی، در {cycles} سیکل اخیر',
  'doctorQuestions.painNonCyclic.evLowIntensity': 'دردی که ثبت شده همیشه با شدت «متوسط» یا بیشتر نبوده، اما در {cycles} سیکل اخیر عمدتاً خارج از روزهای قاعدگی تکرار شده',
  'doctorQuestions.painPattern.worseningSuffix': '؛ این درد در سیکل‌های اخیر نسبت به قبل شدیدتر هم شده',
  'doctorQuestions.painPattern.lingeringSuffix': '؛ گاهی چند روز بعد از تمام‌شدن پریود هم ادامه پیدا کرده',
  'doctorQuestions.painPattern.reliefFailedSuffix': '؛ در چند سیکل، مسکن معمولی اثر نکرده',
  'doctorQuestions.painPattern.dailyLifeImpactSuffix': '؛ در چند سیکل، مانعِ کارهای روزمره شده',
  'doctorQuestions.perimenopauseEarly.question': 'تو چند سیکل اخیر، هم طول سیکل‌هایم نوسان محسوسی داشته و هم گرگرفتگی‌ای ثبت کرده‌ام که به فاز خاصی از چرخه محدود نیست؛ آیا این می‌تواند به دوران پیرایائسگی (گذار به یائسگی) مربوط باشد؟',
  'doctorQuestions.perimenopauseEarly.ev': 'اختلاف مکرر و پایدار (۷ روز یا بیشتر) بین طول سیکل‌های پی‌درپی، همراه با گرگرفتگی غیرچرخه‌ای ثبت‌شده در چند سیکل اخیر',
  'doctorQuestions.perimenopauseLate.question': 'در دو بازهٔ پی‌درپی، بیش از ۶۰ روز بدون پریود داشته‌ام؛ آیا این نیاز به بررسی دارد؟',
  'doctorQuestions.perimenopauseLate.ev': 'دو بازهٔ متوالیِ بدون خونریزی، هرکدام ۶۰ روز یا بیشتر',
  'doctorQuestions.fallback.question': 'بر اساس این سابقه‌ی ثبت‌شده، آیا آزمایش یا معاینه‌ی دوره‌ای خاصی را پیشنهاد می‌کنید؟',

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
  'privacyPolicy.dialog.intro': 'دشتان هیچ داده‌ی سیکل یا سلامتی‌ای از شما جمع‌آوری، ذخیره یا ارسال نمی‌کند — نه به‌طور پیش‌فرض، و نه حتی اگر قابلیت اختیاریِ «اعلان پس‌زمینه از طریق سرور» را پایین‌تر روشن کنید.',
  // Android's privacy page: the intro above without its clause about a push relay the app does not have
  // (2026-11-05; a verbatim prefix of the reviewed sentence).
  'privacyPolicy.dialog.introNative': 'دشتان هیچ داده‌ی سیکل یا سلامتی‌ای از شما جمع‌آوری، ذخیره یا ارسال نمی‌کند.',
  'privacyPolicy.item.noAccount.label': 'بدون حساب کاربری',
  'privacyPolicy.item.noAccount.text': 'نیازی به ثبت‌نام یا هر شناسه‌ای نیست.',
  'privacyPolicy.item.offline.label': 'بدون اتصال اینترنتی برای کارکرد اصلی برنامه',
  'privacyPolicy.item.offline.text': 'دشتان آفلاین کار می‌کند و هیچ درخواست شبکه‌ای برای داده‌های سیکل/سلامتی شما ارسال نمی‌شود.',
  'privacyPolicy.item.deviceOnly.label': 'همه‌چیز فقط روی همین گوشی',
  'privacyPolicy.item.deviceOnly.text': 'تاریخ‌ها، علائم، یادداشت‌ها و هر داده‌ی دیگر فقط در حافظه‌ی محلی همین دستگاه می‌ماند.',
  'privacyPolicy.item.noTracking.label': 'بدون ردیابی یا تحلیل رفتار',
  'privacyPolicy.item.noTracking.text': 'هیچ ابزار آنالیتیکس یا تبلیغاتی در دشتان وجود ندارد.',
  'privacyPolicy.item.localErrors.label': 'گزارش خطا فقط روی خود دستگاه',
  'privacyPolicy.item.localErrors.text': 'پیام خطاها به هیچ کجا فرستاده نمی‌شوند.',
  'privacyPolicy.item.lockScreenHiding.label': 'محتوای اعلان‌ها از روی صفحه‌قفل قابل پنهان‌سازی‌ست',
  'privacyPolicy.item.lockScreenHiding.text': 'به‌طور پیش‌فرض روشن؛ از تنظیمات ← «تنظیم اعلان‌ها» قابل بررسی و تغییر است.',
  'privacyPolicy.dialog.backupParagraph': 'تنها راهی که داده‌ی سیکل/سلامتی شما از این دستگاه خارج می‌شود، پشتیبان‌گیری (Backup) دستیِ خودتان است — یک فایل رمزنگاری‌شده با رمزی که خودتان انتخاب می‌کنید، که فقط با اقدام مستقیم شما ساخته و فقط توسط خودتان به اشتراک گذاشته می‌شود.',
  'privacyPolicy.dialog.pinParagraph': 'قفل برنامه (PIN) فقط روی همین دستگاه نگهداری می‌شود و قابل بازیابی نیست. حالت «مستتر» برای شرایط پرخطر طراحی شده، اما یک تضمین امنیتی مطلق نیست.',
  // 2026-12-16: the one thing the Screening tab can store, and only on her tap. Review outstanding.
  'privacyPolicy.dialog.screeningParagraph': 'پاسخ‌های بخش غربالگری هیچ‌وقت ذخیره نمی‌شوند. نتیجهٔ یک غربالگری (فقط تاریخ، امتیاز و سطح آن) فقط وقتی خودتان «ذخیره» را بزنید روی همین دستگاه می‌ماند؛ در فایل پشتیبان هم می‌آید و با «حذف همه داده‌هام» پاک می‌شود.',
  // CORRECTED 2026-09-06 (D1). Said «اختیاری، خاموش‌به‌طور‌پیش‌فرض» while the code shipped
  // pushRelay:true — the in-app policy is where a user actually reads this, so it mattered more
  // than PRIVACY.md. The body below must keep saying the server never sees cycle data (true) AND
  // that the switch is already on (now also true); do not restore «اگر روشنش کنید».
  'privacyPolicy.pushRelay.title': 'اعلان پس‌زمینه از طریق سرور (روشن به‌طور پیش‌فرض)',
  'privacyPolicy.pushRelay.body': 'تنها قابلیت دشتان که با یک سرور حرف می‌زند — و همان هم داده‌ی سیکل یا سلامتی شما را نمی‌بیند. این کلید به‌طور پیش‌فرض روشن است و از «تنظیمات ← اعلان‌ها» می‌توانید خاموشش کنید. تا وقتی روشن است، گوشی شما یک توکن ناشناس (که خود مرورگرتان صادر می‌کند) روی یک سرور رلهٔ کوچک (Cloudflare) ثبت می‌کند تا یادآوری‌ها حتی وقتی برنامه کاملاً بسته است هم برسند. این سرور فقط یک پیام «بیدارشو» یکسان و خالی می‌فرستد؛ خودِ گوشیِ شما، از روی داده‌های محلیِ همین دستگاه، تصمیم می‌گیرد چه اعلانی نشان بدهد — سرور این تصمیم را نمی‌بیند. با خاموش‌کردن این کلید یا زدن «حذف همه داده‌هام»، توکن دستگاه‌تان هم از روی مرورگر و هم از روی سرور پاک می‌شود.',
  'privacyPolicy.pushRelay.diagnostic': 'یک مسیر عیب‌یابی هم وجود دارد که فقط با کلید مدیریتیِ سرور رله کار می‌کند؛ نه پیام‌های روزانه می‌توانند آن را فعال کنند و نه کاربران دیگر. با آن می‌شود یک اعلان آزمایشی فرستاد تا معلوم شود اصلاً اعلان‌ها به گوشی می‌رسند یا نه. متن این اعلان آزمایشی از سمت سرور می‌آید و — برخلاف همه‌ی اعلان‌های دیگر برنامه — تنظیم «پنهان‌کردن محتوا روی صفحه‌ی قفل» را دور می‌زند. هیچ داده‌ی سیکل یا سلامتی در این مسیر هم رد و بدل نمی‌شود.',
  'privacyPolicy.dialog.footer': 'نسخهٔ کامل‌تر این سند (شامل خلاصهٔ انگلیسی برای بازبینی فروشگاه‌های اپلیکیشن) در فایل PRIVACY.md کنار کدهای برنامه موجود است.',
  'privacyPolicy.dialog.closeButton': 'بستن',

  // --- ShareMessage (components.jsx) ------------------------------------------------------
  // First pass of the components.jsx §4A REMAINDER (the ~95 lines left in ~20 smaller
  // components after the original 8-row table closed — see the i18n migration plan). This component's own
  // share-sheet chrome only — the actual per-phase message text it shows (SHARE_MESSAGES) was
  // already migrated to keyed `partnerKey`/`friendKey` lookups in an earlier pass. Moved
  // verbatim, no rewording. NOT-YET-NATIVE-SPEAKER-REVIEWED — non-clinical UI chrome, but still
  // unreviewed the way everything else on AGENTS.md's list is until checked.
  'shareMessage.card.lead': 'حرف زدن از شرایطت باعث درک بهتر اطرافیان میشه؛ اما اگه انرژی توضیح دادن نداری، ما کمکت می‌کنیم. پیام آماده امروزت رو بفرست تا بقیه بدونن چطور باید هواتو داشته باشن.',
  'shareMessage.card.title': 'به اشتراک گذاشتن',
  'shareMessage.toggle.ariaLabel': 'گیرنده پیام',
  'shareMessage.audience.partner': 'پارتنر',
  'shareMessage.audience.friend': 'دوستان',
  'shareMessage.preview.label': 'پیش‌نمایش پیام',
  'shareMessage.actions.send': 'ارسال',
  'shareMessage.actions.copy': 'کپی متن',

  // --- InstallBanner (components.jsx) -----------------------------------------------------
  // Second pass of the components.jsx §4A REMAINDER. The PWA install prompt. Non-clinical. Moved
  // verbatim, no rewording. The ios/iosSafari strings embed <b> elements mid-sentence, so their
  // call sites use <T> with named values rather than t() — same pattern as insights.trend.*.
  'installBanner.region.ariaLabel': 'نصب اپلیکیشن',
  'installBanner.android.text': 'دشتان رو روی گوشیت نصب کن تا سریع‌تر و کامل آفلاین باز بشه.',
  'installBanner.android.installButton': 'نصب',
  'installBanner.ios.intro': 'نصب روی صفحه اصلی:',
  'installBanner.ios.step1': '۱. دکمهٔ {icon} (اشتراک‌گذاری) در نوار پایین سافاری',
  'installBanner.ios.step2': '۲. گزینهٔ {addHome} رو انتخاب کن',
  'installBanner.iosSafari.text': 'برای نصب، این صفحه رو در مرورگر {safari} باز کن، بعد دکمهٔ {icon} (اشتراک‌گذاری) ← {addHome}. روی iOS نصب فقط از طریق سافاری ممکنه.',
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
  'granularSymptomGrid.drawer.title': 'تنظیم شدت: {name}',
  'granularSymptomGrid.drawer.subtitle': 'میزان شدت این مورد را برای ثبت امروز مشخص کنید یا آن را به طور کامل حذف کنید.',
  'granularSymptomGrid.level.mild': 'سبک (Mild)',
  'granularSymptomGrid.level.moderate': 'متوسط (Moderate)',
  'granularSymptomGrid.level.severe': 'شدید (Severe)',
  'granularSymptomGrid.drawer.deleteButton': 'حذف این علامت',
  'granularSymptomGrid.drawer.closeButton': 'بستن',
  'granularSymptomGrid.chip.drspAria': '{name} (از ردیابی روزانهٔ حال‌وهوا)',
  'granularSymptomGrid.drawer.drspTitle': '{name}: از ردیابی حال‌وهوا',
  'granularSymptomGrid.drawer.drspBody': 'این مورد رو تو «ردیابی روزانهٔ حال‌وهوا» (بخش انرژی) امتیاز دادی، برای همین اینجا هم روشنه. برای خاموش کردنش، امتیازش رو همون‌جا پاک کن یا «اصلاً» رو بزن.',
  'granularSymptomGrid.drawer.drspBodyOff': 'این مورد رو قبلاً تو «ردیابی روزانهٔ حال‌وهوا» امتیاز دادی، برای همین اینجا روشنه. برای تغییر امتیازش، «ثبت روزانهٔ DRSP» رو از «پروفایل من» دوباره روشن کن.',
  'granularSymptomGrid.drawer.drspAlsoNote': 'این مورد از «ردیابی روزانهٔ حال‌وهوا» هم روشنه؛ حذفش از اینجا اون امتیاز رو پاک نمی‌کنه، پس اینجا روشن می‌مونه.',
  'granularSymptomGrid.drawer.openDrspButton': 'رفتن به ردیابی حال‌وهوا',

  // --- PainCard (components.jsx) -----------------------------------------------------------
  // Fourth pass of the components.jsx §4A REMAINDER. Pass 1
  // of the original table migrated only this component's four option arrays (sideOpts/locOpts/
  // sevOpts/durOpts, built from pain.side.*/pain.location.*/pain.severity.*/pain.duration.*); this
  // pass covers the surrounding section labels, the clear button, and the free-text note field.
  // Moved verbatim, no rewording.
  'painCard.card.title': 'جزئیات درد شکم و لگن',
  'painCard.actions.clear': 'پاک کردن داده‌ها',
  'painCard.side.label': 'سمت درد',
  'painCard.location.label': 'محل درد',
  'painCard.radiatesToLeg.label': 'به پا تیر می‌کشه',
  'painCard.radiatesToLeg.note': 'اگه این درد هر بار با پریود به پا تیر می‌کشه، یا با بی‌حسی، سوزن‌سوزن شدن یا ضعف پا همراهه، به پزشک بگو. اگه یه‌دفعه هر دو پات ضعیف شد، دورِ مقعد یا ناحیهٔ تناسلی بی‌حس شد، یا نتونستی ادرار کنی یا ادرار و مدفوعت رو نگه داری، همین الان به اورژانس برو.',
  'painCard.severity.label': 'شدت درد',
  'painCard.duration.label': 'تداوم زمانی',
  'painCard.note.label': 'توضیح (اختیاری)',
  'painCard.relief.label': 'مسکن خوردی؟ اثر کرد؟',
  'painCard.impact.label': 'جلوی کارهای روزمره‌ات را گرفت؟',
  'painCard.note.placeholder': 'مثلاً مبهم، تیرکشنده به پا، با تهوع...',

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
  'bbtChart.empty.text': 'برای رسم نمودار دما حداقل ۳ ثبت دمای پایه در این سیکل لازمه.',
  'bbtChart.chart.coverLabel': 'خط پوشش',
  // The mark on a reading taken under a disturbance (illness, alcohol, poor sleep…): a symbol, not a word.
  'bbtChart.chart.disturbedMark': '×',
  'bbtChart.aria.summary': 'نمودار دمای پایه بدن: {count} ثبت دما. ',
  'bbtChart.aria.shiftConfirmed': 'جهش حرارتی در روز {day} سیکل تایید شد، خط پوشش حدود {cover} درجه.',
  'bbtChart.aria.shiftPending': 'هنوز جهش حرارتی تایید نشده.',
  'insights.bbtChart.ruleLowThird': 'تأیید با قاعدهٔ استثنای اول: سومین دمای بالاتر از خط پوشش، کمتر از ۰٫۲ درجه از آن فاصله داشت، بنابراین یک ثبت چهارم بالای خط پوشش لازم شد.',
  'insights.bbtChart.ruleTransientDrop': 'تأیید با قاعدهٔ استثنای دوم: یکی از دماهای پس از جهش دوباره تا خط پوشش پایین آمد؛ طبق قاعده آن یک ثبت کنار گذاشته شد و یک ثبت چهارم، دست‌کم ۰٫۲ درجه بالاتر از خط پوشش، تأیید را کامل کرد.',
  'insights.bbtChart.ruleThinBaseline': 'خط پوشش از {count} ثبت سالم محاسبه شده، نه از ۶ ثبت کامل؛ به همین دلیل این تأیید ضعیف‌تر شمرده می‌شود. ثبت منظم‌تر دما در روزهای ابتدای سیکل این را بهتر می‌کند.',
  'insights.bbtChart.mucusHint': 'ردیف پایین نمودار، مشاهدهٔ ترشحات توست؛ هرچه نقطه بالاتر باشد، ترشحات به حالت اوج باروری (سفیده تخم‌مرغ، با حلقه دور نقطه) نزدیک‌تر است. روش سمپتوترمال دما و ترشحات را کنار هم می‌خواند، نه هرکدام را جدا.',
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
  'lockScreen.dialog.title': 'دشتان قفل است',
  'lockScreen.dialog.subtitle': 'برای ورود، رمز عبور را وارد کنید',
  'lockScreen.dialog.errorText': 'رمز عبور نادرست است',
  'lockScreen.dialog.unlockButton': 'باز کردن برنامه',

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
  'dischargeSelfCheck.trigger.label': 'خودبررسی ترشحات — نگران باشم؟',
  'dischargeSelfCheck.panel.title': 'راهنمای خودبررسی ترشحات',
  'dischargeSelfCheck.panel.intro': 'تشخیص نمی‌ده؛ کمک می‌کنه بدونی کی با پزشک مشورت کنی. رنگ به‌تنهایی معیار نیست؛ ترکیب رنگ، بو، غلظت و علائم دیگه مهمه.',
  'painSelfCheck.trigger.label': 'شدت درد — نگران باشم؟',
  'painSelfCheck.panel.title': 'راهنمای شدت درد پریود',
  'painSelfCheck.panel.intro': 'این بخش اصلاً ابزار تشخیص بیماری نیست؛ فقط کمک می‌کنه بفهمی دردت کجای طیفِ طبیعی تا نیازمند بررسیه.',
  'bleedSelfCheck.trigger.label': 'رنگ و مقدار خونریزی — نگران باشم؟',
  'bleedSelfCheck.panel.title': 'راهنمای رنگ و مقدار خونریزی',
  'bleedSelfCheck.panel.intro': 'تشخیص نمی‌ده؛ فقط کمک می‌کنه بفهمی طبیعیه یا بهتره با پزشک مطرحش کنی.',

  // --- SexControl (components.jsx) ---------------------------------------------------------
  // Eighth pass of the components.jsx §4A REMAINDER. The
  // main sex-logging toggle, the protected/unprotected segment, and the emergency-contraception
  // nudge that appears after logging unprotected sex. Moved verbatim, no rewording.
  'sexControl.toggle.happened': 'رابطه‌ی جنسی داشتم',
  'sexControl.protection.protected': 'با محافظت',
  'sexControl.protection.unprotected': 'بدون محافظت',
  'sexControl.ecNudge.label': 'قرص اورژانسی مصرف کردی؟ ثبتش کن',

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
  'flowPicker.group.ariaLabel': 'شدت خونریزی',
  'flowPicker.hint.text': 'قطرهٔ امروز رو بزن؛ دوباره بزنی پاک می‌شه.',
  'symptomContextCard.header.question': 'این علامت طبیعیه؟',
  'symptomContextCard.header.namedQuestion': '{name} طبیعیه؟',
  'symptomContextCard.toggle.less': 'کمتر',
  'symptomContextCard.toggle.more': 'بیشتر',
  'symptomContextCard.seeDoctor.label': 'کی با پزشک صحبت کنی؟',
  'bbtField.warning.fahrenheit': 'به نظر فارنهایته؛ دما رو به سانتی‌گراد وارد کن.',
  'bbtField.warning.tooLow': 'خیلی پایین‌تر از محدوده‌ی انسانی است؛ شاید عدد ناقص وارد شده؟',
  // Native only (iOS's BBT field, 2026-12-03): what she typed is not a complete temperature yet, so it is not saved.
  'bbtField.warning.incomplete': 'عدد ناقصه؛ وقتی کامل بشه ثبت می‌شه.',
  'bbtField.warning.outOfRange': 'خارج از محدوده‌ی معمول بدن (۳۵ تا ۳۸)؛ مطمئنی؟',
  'bbtGuideCard.trigger.suffix': '— چطور اندازه بگیرم؟',
  'bbtGuideCard.panel.howToLabel': 'چطور اندازه بگیرم؟',
  'feverTssGuide.panel.redFlagsLabel': 'این ترکیب رو جدی بگیر:',
  'pregnancyWarning.card.note': 'هر لکه‌بینی یا خونریزیِ خفیف در بارداری رو همین امروز به پزشک یا ماما بگو، حتی اگه دردی نداری. اگه درد یا خونریزیِ زیاد نداری، لازم نیست به اورژانس بری.',
  'pregnancyWarning.card.signs.fever': 'تب یا لرز',
  'pregnancyWarning.card.signs.headache': 'سردرد شدید، تاری دید، یا ورم ناگهانی صورت، دست‌ها یا پاها',
  'pregnancyWarning.card.signs.fluid': 'آبریزش یا نشت مایع از واژن',
  'pregnancyWarning.card.signs.movements': 'کم شدن یا تغییر حرکات جنین (در نیمهٔ دوم بارداری)',
  'pregnancyWarning.card.signs.vomiting': 'استفراغ شدید، طوری که هیچ غذا یا مایعی توی معده‌ت نمی‌مونه',
  'pregnancyWarning.card.signs.faint': 'سرگیجهٔ شدید یا غش',
  'pregnancyWarning.card.signs.shoulder': 'درد نوک شانه',
  'pregnancyWarning.card.signs.pain': 'درد شدید شکم یا لگن، به‌خصوص اگه یک‌طرفه باشه',
  'pregnancyWarning.card.signs.bleeding': 'خونریزی زیاد، یا خونریزی همراه با درد',
  'pregnancyWarning.card.intro': 'این نشانه‌ها — در هر زمانی از بارداری — یعنی همین امروز به پزشک، ماما یا اورژانس مراجعه کن:',
  'pregnancyWarning.card.title': 'نشانه‌های خطر در بارداری',
  'postpartumWarning.card.header': 'نشانه‌های خطر بعد از زایمان',
  'postpartumWarning.card.intro': 'این نشانه‌ها — در هفته‌های بعد از زایمان — یعنی همین امروز به پزشک، ماما یا اورژانس مراجعه کن:',
  'postpartumWarning.card.signs.bleeding': 'خیس شدن یک نوار بهداشتی در یک ساعت یا کمتر، دفع لخته‌های بزرگ، یا خونریزی‌ای که به‌جای کم شدن، دوباره زیاد می‌شه',
  'postpartumWarning.card.signs.fever': 'تب یا لرز',
  'postpartumWarning.card.signs.discharge': 'ترشح بدبو از واژن',
  'postpartumWarning.card.signs.pain': 'درد شکم یا لگن که به‌جای بهتر شدن، بدتر می‌شه',
  'postpartumWarning.card.signs.headache': 'سردرد شدید، تاری دید، یا ورم ناگهانی صورت، دست‌ها یا پاها',
  'postpartumWarning.card.signs.breath': 'درد قفسهٔ سینه یا تنگی نفس ناگهانی',
  'postpartumWarning.card.signs.leg': 'درد، ورم یا قرمزی در ساق یکی از پاها',
  'postpartumWarning.card.signs.faint': 'سرگیجهٔ شدید یا غش',
  'postpartumWarning.card.signs.mood': 'فکرِ آسیب زدن به خودت یا نوزادت',
  'postpartumWarning.card.note': 'خونریزی بعد از زایمان معمولاً کم‌کم کمتر و کم‌رنگ‌تر می‌شه. اگه بعد از کم شدن دوباره قرمز و زیاد شد — حتی چند هفته بعد — به پزشک بگو.',
  'pregnancyWarning.card.header': 'نشانه‌های خطر در بارداری',
  'pregnancyEnd.card.feelings': 'احساس‌های بعد از این اتفاق می‌تونه قوی و متفاوت باشه — غم، آرامش، یا هر دو با هم. همه‌شون طبیعیه. حرف زدن با کسی که بهش اعتماد داری یا با یک مشاور کمک می‌کنه.',
  'pregnancyEnd.card.test': 'اگه سه هفته بعد تست بارداری هنوز مثبته، به پزشک بگو.',
  'pregnancyEnd.card.redFlags.faint': 'سرگیجهٔ شدید یا غش',
  'pregnancyEnd.card.redFlags.shoulder': 'درد نوک شانه، یا درد یک‌طرفهٔ شکم',
  'pregnancyEnd.card.redFlags.pain': 'درد شدید شکم، یا دردی که به‌جای کمتر شدن بدتر می‌شه',
  'pregnancyEnd.card.redFlags.discharge': 'ترشح بدبو از واژن',
  'pregnancyEnd.card.redFlags.fever': 'تب یا لرز',
  'pregnancyEnd.card.redFlags.bleeding': 'خیس شدن دو نوار بهداشتی یا بیشتر در یک ساعت، دو ساعت پشت سر هم',
  'pregnancyEnd.card.redFlagsLabel': 'این نشانه‌ها یعنی همین امروز به اورژانس یا پزشک مراجعه کن:',
  'pregnancyEnd.card.expect': 'خونریزی و دردی شبیه پریود معمولاً چند روز تا دو هفته ادامه داره و کم‌کم کمتر می‌شه. پریود بعدی معمولاً ۴ تا ۶ هفته بعد برمی‌گرده. تخمک‌گذاری ممکنه قبل از اولین پریود اتفاق بیفته — اگه نمی‌خوای دوباره باردار بشی، از همین حالا روش پیشگیری لازمه.',
  'pregnancyEnd.card.title': 'بعد از تمام شدن بارداری',
  'pregnancyEnd.card.header': 'بعد از تمام شدن بارداری: چه انتظاری داشته باشی و کِی کمک بگیری',
  'painReliefGuide.trigger.suffix': '— دوز و زمان‌بندی',
  'painReliefGuide.adolescent.doseLine': 'دوز برای زیرِ ۱۶ سال به سن و وزن بستگی داره؛ از داروساز بپرس',
  'emergencyContraceptionGuide.trigger.suffix': '— مصرف و نکته‌ها',
  'emergencyContraceptionGuide.panel.dosLabel': 'باید‌ها:',
  'emergencyContraceptionGuide.panel.dontsLabel': 'نباید‌ها:',
  'birthControlComparisonGuide.trigger.suffix': '— کدوم روش مؤثرتره؟',
  'birthControlComparisonGuide.method.typicalLabel': 'معمول',
  'birthControlComparisonGuide.method.perfectLabel': 'ایده‌آل',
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
  'ambientPlayer.toggle.stop': 'توقف صدای پس‌زمینه',
  'ambientPlayer.toggle.play': 'پخش صدای پس‌زمینه',
  'ambientPlayer.volume.ariaLabel': 'میزان صدا',
  'breathingGuide.circle.ready': 'آماده؟',
  'breathingGuide.actions.stop': 'توقف',
  'gamesHub.titles.breathing': 'تنفس',
  'gamesHub.titles.yoga': 'کشش',
  'gamesHub.titles.grounding': 'حس کن',
  'gamesHub.titles.memory': 'کارت‌ها',
  'gamesHub.titles.simon': 'به خاطر بسپار',
  'gamesHub.header.title': 'وقت آرامش',
  'gamesHub.resetScores.confirm': 'امتیاز بازی‌ها (نقطه‌ها، دوز، کارت‌ها، به خاطر بسپار) ریست بشه؟ داده‌های سیکل و بقیه تنظیمات دست‌نخورده می‌مونن.',
  'gamesHub.resetScores.button': 'ریست امتیازها',
  // Rest-tab redesign (2026-10-12): Listen / Won / Care pages, dots-and-boxes, the new controls.
  'gamesHub.titles.listen': 'گوش بده',
  'gamesHub.titles.versus': 'رقابت',
  'gamesHub.titles.care': 'مراقبت',
  'gamesHub.actions.close': 'بستن',
  'ambientPlayer.favorite.add': 'افزودن به محبوب‌ها',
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
  'dotsGame.status.yourTurn': 'نوبت توست — یک خط بکش',
  'dotsGame.status.dashtanTurn': 'نوبت دشتان…',
  'dotsGame.status.win': 'بردی! 🎉',
  'dotsGame.status.loss': 'این‌بار دشتان برد.',
  'dotsGame.status.draw': 'مساوی شد.',
  'dotsGame.board.ariaLabel': 'بازی نقطه‌ها',
  'dotsGame.line.ariaLabel': 'کشیدن خط',
  'dotsGame.actions.playAgain': 'بازی دوباره',
  'dotsGame.stats.summary': 'برد {wins} · باخت {losses} · مساوی {draws}',
  'careOrgs.intro.text': 'مؤسسه‌هایی که از زنان، کودکان، حیوانات و طبیعت مراقبت می‌کنند. هر لینک بیرون از برنامه باز می‌شود؛ کمک مالی در سایت خود مؤسسه انجام می‌شود و دشتان هیچ اطلاعی از آن ندارد.',
  'careOrgs.actions.donate': 'کمک مالی',
  'grounding.done.message': 'آفرین — الان بیشتر در لحظه حاضری.',
  'memoryMatch.status.moves': 'حرکت‌ها: {value}',
  'memoryMatch.status.record': ' · رکورد: {value}',
  'memoryMatch.grid.ariaLabel': 'بازی کارت حافظه',
  'memoryMatch.card.faceUp': 'کارت باز',
  'memoryMatch.card.faceDown': 'کارت بسته',
  'memoryMatch.win.message': 'تمام شد! با {value} حرکت',
  'simonGame.status.idle': 'الگوی رنگ و صدا را به خاطر بسپار و تکرارش کن',
  'simonGame.status.show': 'نگاه کن…',
  'simonGame.status.pause': 'درست بود!',
  'simonGame.status.inputTurn': 'نوبت تو — مرحله {value}',
  'simonGame.status.overResult': 'تمام شد! تا مرحله {value} رسیدی',
  'simonGame.pads.ariaLabel': 'بازی دنباله‌ها',
  'simonGame.pad.ariaLabel': 'دکمه {value}',
  'ticTacToe.difficulty.normal': 'معمولی',
  'ticTacToe.difficulty.hard': 'سخت',
  'ticTacToe.board.ariaLabel': 'بازی دوز',
  'ticTacToe.cell.mine': 'من',
  'ticTacToe.cell.opponent': 'حریف',
  'ticTacToe.cell.empty': 'خالی',
  'ticTacToe.status.win': 'بردی! 🎉',
  'ticTacToe.status.loss': 'این‌بار حریف برد.',
  'ticTacToe.status.draw': 'مساوی شد.',
  'ticTacToe.status.yourTurn': 'نوبت توست',
  'ticTacToe.status.opponentTurn': 'نوبت حریف…',
  'ticTacToe.stats.summary': 'برد {wins} · باخت {losses} · مساوی {draws}',
  'ticTacToe.actions.playAgain': 'بازی دوباره',
  'yogaFlow.progress.label': 'حرکت {current} از {total}',
  'yogaFlow.timer.stop': 'توقف تایمر',
  'yogaFlow.timer.start': 'شروع تایمر',
  'yogaFlow.hold.remaining': '{value} ثانیه نگه‌دار',
  'yogaFlow.hold.done': 'تمام شد ✓',
  'yogaFlow.nav.previous': 'قبلی',
  'yogaFlow.nav.next': 'بعدی',
  'yogaFlow.nav.restart': 'از اول',

  'dataTab.healthConnect.error.notInstalled': 'اپ Health Connect روی این گوشی نصب نیست.',
  'dataTab.healthConnect.error.notSupported': 'این گوشی از Health Connect پشتیبانی نمی‌کنه.',
  'dataTab.healthConnect.error.permissionDenied': 'اجازه‌ی خواندن دمای پایه داده نشد.',
  'dataTab.healthConnect.error.readError': 'خطا در خواندن داده از Health Connect.',
  'dataTab.profileName.placeholder': 'اسمت رو بنویس',
  'dataTab.profileName.save': 'ذخیره',
  'dataTab.profileName.placeholderButton': 'اسمت رو وارد کن',
  'dataTab.doctor.title': 'آرشیو پزشک',
  'dataTab.doctor.subtitleWithData': '{doctors} پزشک، {visits} ویزیت ثبت‌شده',
  'dataTab.doctor.subtitleEmpty': 'پروفایل پزشک و یادداشت ویزیت‌ها',
  'dataTab.test.title': 'آرشیو آزمایش',
  'dataTab.test.subtitleWithData': '{count} آزمایش ثبت‌شده',
  'dataTab.test.subtitleEmpty': 'نتیجه‌ی تست بارداری یا هورمونی',
  'dataTab.visitPrep.title': 'آماده‌سازی برای ویزیت',
  'dataTab.visitPrep.subtitle': 'سوالات پیشنهادی و گزارش PDF برای دکترت',
  'dataTab.visitPrep.ticksNote': 'تیک‌ها فقط تا بسته یا قفل شدن برنامه می‌مونن و هیچ‌جا ذخیره نمی‌شن.',
  'dataTab.brief.pingNoData': 'بعد از ثبت اولین دوره، این قابلیت فعال می‌شه.',
  'dataTab.visitReminder.title': 'یادآور معاینه سالانه',
  'dataTab.visitReminder.subtitleLast': 'آخرین: {date}',
  'dataTab.visitReminder.subtitleEmpty': 'ثبت نشده',
  'dataTab.visitReminder.desc': 'تاریخ آخرین معاینه‌ات رو ثبت کن. یک سال بعد، دشتان یادت می‌ندازه که شاید وقت معاینه‌ی سالانه باشه.',
  'dataTab.visitReminder.addButton': 'افزودن این تاریخ',
  'dataTab.visitReminder.removeAriaLabel': 'حذف این ویزیت',
  'dataTab.visitReminder.pingAdded': 'ویزیت ثبت شد.',
  'dataTab.overview.title': 'فقط روی این دستگاه',
  'dataTab.overview.subtitle': '{count} روز ثبت‌شده',
  'dataTab.overview.loggedDaysLabel': 'روزهای ثبت‌شده',
  'dataTab.overview.loggedDaysValue': '{count} روز',
  'dataTab.overview.periodsLabel': 'دوره‌های ثبت‌شده',
  'dataTab.overview.cycleLengthLabel': 'طول سیکل',
  'dataTab.overview.cycleLengthValue': '{count} روز',
  'dataTab.overview.regularityLabel': 'نظم سیکل',
  'dataTab.overview.footer': 'داده‌هات فقط روی همین دستگاه ذخیره‌ست. هیچ‌چیزی به هیچ سروری نمی‌ره.',
  'dataTab.pdf.sensitiveTitle': 'محتوای حساس در گزارش',
  'dataTab.pdf.sexLabel': 'فعالیت جنسی (رابطه و محافظت)',
  'dataTab.pdf.drspLabel': 'گزارش DRSP (شدت روزانه علائم — پرسش‌نامه استاندارد)',
  'dataTab.pdf.drspDetailLabel': 'جدول روزانهٔ کامل DRSP (چند صفحه)',
  'dataTab.pdf.defaultNote': 'این موارد به‌طور پیش‌فرض در گزارش نمی‌آیند. فقط اگر تیک بزنی به گزارش پزشکی اضافه می‌شن.',
  'dataTab.pdf.previewButton': 'دیدن و گرفتن گزارش',
  // Preview page (2026-09-21). NOT clinical copy — these describe the export flow, not health
  // content, so they are outside the clinician-review gate. The report's own strings are
  // unchanged and keep whatever review state they already had.
  'reportPreview.header.title': 'گزارش پزشکی',
  'reportPreview.header.closeAriaLabel': 'بستن گزارش',
  'reportPreview.header.closeGlyph': '×',
  'reportPreview.header.intro': 'این همون چیزیه که به پزشکت نشون می‌دی یا براش می‌فرستی. اول ببینش، بعد ذخیره یا اشتراک‌گذاری کن.',
  'reportPreview.action.export': 'ذخیره یا اشتراک‌گذاری PDF',
  'reportPreview.action.hint': 'گوشی‌ت پنجرهٔ چاپ رو باز می‌کنه — از همون‌جا می‌تونی PDF رو ذخیره کنی یا مستقیم بفرستی.',
  'dataTab.foreign.title': 'وارد کردن از اپ دیگر',
  'dataTab.foreign.subtitle': 'سابقه‌ی اپ‌های دیگه رو وارد کن',
  'dataTab.foreign.desc': 'فایل فقط روی همین دستگاه پردازش می‌شه و به هیچ سروری فرستاده نمی‌شه.',
  'dataTab.foreign.sourceAriaLabel': 'اپ مبدا',
  'dataTab.foreign.chooseFile': 'انتخاب فایل خروجی',
  'dataTab.foreign.noneAvailable': 'فعلاً هیچ اپی برای وارد کردن پشتیبانی نمی‌شه.',
  'dataTab.foreign.pingUnrecognized': 'هیچ داده‌ای در این فایل شناسایی نشد.',
  'dataTab.foreign.pingUnreadable': 'فایل خوانده نشد یا فرمتش شناخته‌شده نیست.',
  'dataTab.healthConnect.title': 'همگام‌سازی از Health Connect',
  'dataTab.healthConnect.subtitle': 'دمای پایه بدن از ساعت هوشمند (Wear OS)',
  'dataTab.healthConnect.desc': 'اگه ساعت هوشمندت (مثلاً Wear OS) دمای پایه بدن رو ثبت می‌کنه، می‌تونی از Health Connect بخونیش — کاملاً روی همین گوشی، بدون اتصال به هیچ سروری. فقط «دمای پایه» (Basal Body Temperature) خونده می‌شه، نه دمای بدن هنگام تب یا بیماری.',
  'dataTab.healthConnect.syncing': 'در حال خواندن…',
  'dataTab.healthConnect.syncButton': 'همگام‌سازی ({days} روز اخیر)',
  'dataTab.healthConnect.noNewData': 'در این بازه، دمای پایه‌ی جدیدی توی Health Connect پیدا نشد.',
  'dataTab.healthConnect.outOfRangeToken': 'خارج از محدوده‌ی معتبر دما ({count} مورد)',
  // ios-native only (Data tab, «Apple Health» row, row E2 of the iOS parity audit, 2026-12-04). Read-only:
  // Dashtan never writes to Health. iOS does not say whether a READ permission was refused (a refused read looks
  // like an empty store), so noNewData names both causes. syncing/syncButton/outOfRangeToken are Health Connect's.
  // Not clinical copy; native-speaker review outstanding.
  'dataTab.healthKit.title': 'همگام‌سازی از Apple Health',
  'dataTab.healthKit.subtitle': 'دمای پایه بدن از اپ Health آیفون',
  'dataTab.healthKit.desc': 'اگه ساعت یا دماسنجت دمای پایه بدن رو توی اپ Health ثبت می‌کنه، می‌تونی از اونجا بخونیش — کاملاً روی همین گوشی، بدون اتصال به هیچ سروری. فقط «دمای پایه» (Basal Body Temperature) خونده می‌شه، نه دمای بدن هنگام تب یا بیماری. دشتان هیچ‌وقت چیزی توی Health نمی‌نویسه.',
  'dataTab.healthKit.noNewData': 'در این بازه، دمای پایه‌ی جدیدی از Apple Health خونده نشد. اگه اجازه‌ی خواندن رو ندادی، از اپ Health › پروفایل › برنامه‌ها › دشتان روشنش کن.',
  'dataTab.healthKit.error.notSupported': 'این دستگاه از Apple Health پشتیبانی نمی‌کنه.',
  'dataTab.healthKit.error.readError': 'خطا در خواندن داده از Apple Health.',
  'dataTab.backup.title': 'پشتیبان آفلاین',
  'dataTab.backup.subtitleLast': 'آخرین: {date}',
  'dataTab.backup.subtitleNever': 'هنوز گرفته نشده',
  'dataTab.backup.desc': 'یه فایل پشتیبان بگیر. اگه گوشی عوض شد یا اپ پاک شد، از همین فایل برمی‌گردونیش — بدون نیاز به حساب.',
  'dataTab.backup.neverWarning': '⚠ هنوز پشتیبان نگرفتی. مرورگرها ممکنه داده‌ی ذخیره‌شده رو پاک کنن؛ یه فایل پشتیبان نگه‌دار.',
  'dataTab.backup.today': 'آخرین پشتیبان: امروز.',
  'dataTab.backup.daysAgo': 'آخرین پشتیبان: {days} روز پیش.',
  'dataTab.backup.staleSuffix': ' بهتره دوباره یه نسخه بگیری.',
  'dataTab.backup.exportButton': 'دریافت فایل پشتیبان',
  'dataTab.backup.restoreButton': 'بازیابی از فایل',
  'dataTab.backup.confirmPlaintext': 'این فایل رمزنگاری نشده و همه داده‌هات رو به‌صورت خام ذخیره می‌کنه. هرکسی که به فایل دسترسی پیدا کنه می‌تونه اون رو بخونه. برای ذخیره امن، «دریافت فایل رمزنگاری‌شده» رو استفاده کن. ادامه بدم؟',
  'dataTab.backup.pingReady': 'فایل پشتیبان آماده‌ست.',
  'dataTab.backup.pingNotDashtan': 'این فایل پشتیبانِ دشتان نیست.',
  'dataTab.backup.pingUnreadable': 'فایل خوانده نشد.',
  // Native only (android-native, ios-native; C1, 2026-12-18): the plain backup file could not be written where she
  // chose. The PWA's download cannot fail this way. Not clinical; native-speaker review outstanding.
  'dataTab.backup.pingSaveError': 'فایل ذخیره نشد.',
  // Native only (android-native, ios-native): «پشتیبان خودکار ماهانه», 2026-12-18.
  // fa and en approved by the maintainers; the other five await native-speaker review.
  'settings.autoBackup.title': 'پشتیبان خودکار ماهانه',
  'settings.autoBackup.desc': 'هر ماه، وقتی برنامه رو باز می‌کنی، یه نسخه‌ی پشتیبان توی پوشه‌ای که خودت انتخاب می‌کنی ذخیره می‌شه. اگه اون پوشه توی Google Drive یا iCloud Drive باشه، خود گوشی آپلودش می‌کنه؛ دشتان به هیچ سروری چیزی نمی‌فرسته.',
  'settings.autoBackup.formatEncrypted': 'رمزنگاری‌شده (پیشنهادی)',
  'settings.autoBackup.formatPlain': 'بدون رمز',
  'settings.autoBackup.plainWarning': 'فایل بدون رمز توی اون پوشه ذخیره می‌شه و هرکی به اون حساب دسترسی داشته باشه می‌تونه بخوندش. ادامه می‌دی؟',
  'settings.autoBackup.passphraseNote': 'این رمز رو جای امنی نگه دار؛ بدونش فایل باز نمی‌شه.',
  'settings.autoBackup.chooseFolder': 'انتخاب پوشه',
  'settings.autoBackup.changeFolder': 'تغییر پوشه',
  'settings.autoBackup.runNow': 'الان پشتیبان بگیر',
  'settings.autoBackup.turnOff': 'خاموش کردن',
  'settings.autoBackup.statusOff': 'خاموش',
  'settings.autoBackup.statusLast': 'آخرین: {date}',
  'settings.autoBackup.statusFailed': 'آخرین تلاش انجام نشد. پوشه رو دوباره انتخاب کن.',
  'settings.autoBackup.folderRefused': 'این پوشه قابل استفاده نیست. یه پوشه‌ی دیگه انتخاب کن.',
  'dataTab.wipe.confirmAutoBackupNote': 'یه نسخه از پشتیبان خودکار ممکنه توی پوشه‌ای که انتخاب کردی بمونه؛ اونو باید خودت پاک کنی.',
  'privacyPolicy.dialog.autoBackupParagraph': 'دشتان خودش داده‌هات رو هیچ‌جا نمی‌فرسته. اگه پشتیبان خودکار ماهانه رو روشن کنی، یه فایل توی پوشه‌ای که خودت انتخاب می‌کنی ذخیره می‌کنه؛ اگه اون پوشه توی Google Drive یا iCloud Drive باشه، خود گوشی آپلودش می‌کنه.',
  'dataTab.encrypted.title': 'پشتیبان رمزنگاری‌شده',
  'dataTab.encrypted.subtitle': 'با رمز عبور خودت',
  'dataTab.encrypted.desc': 'از داده‌هات یه فایل رمزنگاری‌شده بگیر که فقط با رمز عبور خودت باز می‌شه. این فایل رو می‌تونی توی تلگرام، ایمیل یا فضای ابری ذخیره کنی.',
  'dataTab.encrypted.exportButton': 'دریافت فایل رمزنگاری‌شده',
  'dataTab.encrypted.restoreButton': 'بازیابی از فایل رمزنگاری‌شده',
  // Raised 6 -> 10 on 2026-09-06 (index task 23). The message must say WHY, because 10 characters
  // is real friction and an unexplained rule reads as arbitrary — and because a passphrase she
  // forgets is a backup she cannot restore. See BACKUP_PASSPHRASE_MIN in tabs/DataTab.jsx.
  'dataTab.encrypted.pingShort': 'رمز باید حداقل ۱۰ کاراکتر باشه — این فایل از گوشیت خارج می‌شه، پس رمز کوتاه امن نیست.',
  // The keyspace rule, and the one that actually does the work: 6 digits and 6 alphanumeric are the
  // same length and four orders of magnitude apart. Must not shame her — she typed digits because
  // this app taught her a 4-digit PIN.
  'dataTab.encrypted.pingAllDigits': 'فقط عدد نباشه — حداقل چند حرف هم اضافه کن. رمزِ فقط‌عددی خیلی سریع‌تر شکسته می‌شه.',
  'dataTab.encrypted.pingReady': 'فایل رمزنگاری‌شده آماده‌ست.',
  'dataTab.encrypted.pingEncryptError': 'خطا در رمزنگاری.',
  'dataTab.encrypted.pingNotDashtan': 'این فایل دشتان نیست.',
  'dataTab.encrypted.confirmReplace': 'این داده‌ها جایگزین داده‌های فعلی بشن؟ (ادغام در دسترس نیست برای فایل‌های رمزنگاری‌شده)',
  'dataTab.encrypted.pingRestored': 'داده‌ها از فایل رمزنگاری‌شده بازیابی شد.',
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
  'dataTab.passphrase.exportTitle': 'رمز عبور فایل پشتیبان',
  'dataTab.passphrase.exportDesc': 'این رمز، تنها کلید این فایله. اگه فراموشش کنی هیچ راهی برای باز کردن فایل نیست — حتی برای ما. برای همین دو بار ازت می‌پرسیم.',
  'dataTab.passphrase.restoreTitle': 'رمز عبور فایل',
  'dataTab.passphrase.restoreDesc': 'رمزی که موقع ساختن این فایل انتخاب کردی رو وارد کن.',
  'dataTab.passphrase.placeholder': 'رمز عبور',
  'dataTab.passphrase.repeatPlaceholder': 'تکرار رمز عبور',
  'dataTab.passphrase.fieldAria': 'رمز عبور فایل پشتیبان',
  'dataTab.passphrase.repeatAria': 'تکرار رمز عبور فایل پشتیبان',
  'dataTab.passphrase.rule': 'حداقل ۱۰ کاراکتر، و فقط عدد نباشه.',
  'dataTab.passphrase.restoreHint': 'اگه این فایل رو قبلاً با رمز کوتاه‌تری ساخته بودی، همون رمز کار می‌کنه.',
  'dataTab.passphrase.errMismatch': 'دو تا رمز یکی نیستن.',
  'dataTab.passphrase.exportAction': 'ساختن فایل رمزنگاری‌شده',
  'dataTab.passphrase.cancel': 'بی‌خیال',
  // ConfirmDialog.jsx, the app's own yes/no question that replaced native confirm() (2026-11-15).
  'confirmDialog.button.confirm': 'بله',
  'confirmDialog.button.cancel': 'انصراف',
  // Iranian help lines (src/crisisLines.js, 2026-11-15). UNREVIEWED crisis copy — see
  // the clinical-copy review list. The numbers are not in the strings; each is a tel: link beside them.
  'crisisLines.header.title': 'اگه توی ایرانی و همین الان به کمک نیاز داری',
  'crisisLines.desc.social': 'اورژانس اجتماعی بهزیستی — شبانه‌روزی، رایگان و محرمانه؛ برای خشونت در خانه یا یه بحران فوری',
  'crisisLines.desc.counsel': 'صدای مشاور بهزیستی — مشاورهٔ تلفنی رایگان؛ لازم نیست بگی کی هستی',
  'crisisLines.desc.medical': 'اورژانس پزشکی',
  'crisisLines.desc.police': 'پلیس',
  'crisisLines.generic.line': 'اگه همین الان در خطری، با شمارهٔ اورژانسِ کشورت تماس بگیر.',
  'dataTab.wipe.title': 'پاک کردن داده‌ها',
  'dataTab.wipe.subtitle': 'حذف همه‌چیز از این دستگاه',
  'dataTab.wipe.button': 'حذف همه داده‌هام',
  'dataTab.wipe.desc': 'یه کلیک، یه تأیید — بعدش همه چیز از این دستگاه پاک می‌شه. برگشتی نیست.',
  'dataTab.wipe.confirm': 'همه‌ی داده‌هات روی این دستگاه پاک می‌شه، از جمله رمز قفل. برگشتی نیست. مطمئنی؟',
  'dataTab.importDrawer.title': 'وارد کردن داده‌ها',
  'dataTab.importDrawer.fromForeign': 'این فایل از {label} تبدیل شد. ',
  'dataTab.importDrawer.fileContains': 'این فایل شامل {count} روز داده است.',
  'dataTab.importDrawer.currentlyHave': ' الان {count} روز روی این دستگاه داری.',
  'dataTab.importDrawer.periodsDetected': '{count} دوره‌ی قاعدگی شناسایی شد. اون اپ شدت خونریزی رو ثبت نمی‌کرد، پس همه‌ی روزها «متوسط» وارد شدن — بعداً می‌تونی هر روز رو ویرایش کنی.',
  'dataTab.importDrawer.weightSkipped': '{count} رکورد وزن نادیده گرفته شد (دشتان فیلد وزن نداره).',
  'dataTab.importDrawer.malformedLines': '{count} خط از فایل خوانده نشد.',
  'dataTab.importDrawer.unmapped': '{count} مورد علامت/علائم ناشناخته (مثل «{tokens}») نگاشت خودکار نشدن — توی یادداشت همون روز نگه داشته شدن تا چیزی گم نشه.',
  // Punctuation, not copy: what joins the unmapped tokens above, in this language.
  'dataTab.importDrawer.tokenSeparator': '، ',
  'dataTab.importDrawer.mergeButton': 'ادغام — افزودن {count} روز جدید، حفظ داده‌های فعلی',
  'dataTab.importDrawer.overlapNote': 'در ادغام، {count} روز مشترک دست‌نخورده می‌مونه (نسخه‌ی فعلی‌ات حفظ می‌شه).',
  'dataTab.importDrawer.replaceButton': 'جایگزینی کامل — پاک‌کردن داده‌های فعلی',
  'dataTab.importDrawer.replaceConfirm': 'همه‌ی داده‌های فعلی این دستگاه پاک و با فایل جایگزین می‌شه. مطمئنی؟',
  'dataTab.importDrawer.cancelButton': 'انصراف',
  'dataTab.importDrawer.pingMerged': 'داده‌ها با موفقیت ادغام شد.',
  'dataTab.importDrawer.pingReplaced': 'داده‌ها با موفقیت جایگزین شد.',
  'dataTab.importDrawer.pingClinicalHint': 'بازیابی شد. این فایل دما یا ترشحات ثبت‌شده داره؛ برای اینکه توی «ثبت سریع» هم بیان، «هدف ردیابی» رو توی «پروفایل من» عوض کن.',

  // deferredPanels.jsx — migrated 2026-08-24, §4B third row.
  'lockSettings.panel.eyebrow': 'قفل برنامه',
  'lockSettings.panel.desc': 'یک رمز عددی روی این دستگاه می‌ذاره تا اگه گوشیت دست کسی افتاد، داده‌هات دیده نشن.',
  'lockSettings.panel.enableButton': 'فعال‌سازی قفل',
  'lockSettings.panel.warningBox': '⚠ این رمز فقط روی همین دستگاه ذخیره می‌شه و {bold} نیست. اگه فراموشش کنی، تنها راه باز کردن برنامه پاک‌کردن کامل داده‌هاست. حتماً یادداشتش کن.',
  'lockSettings.panel.warningBox.bold': 'قابل بازیابی',
  'lockSettings.panel.newPinPlaceholder': 'رمز جدید (۴ تا ۱۲ رقم)',
  'lockSettings.panel.repeatPinPlaceholder': 'تکرار رمز',
  // Native only (Android, 2026-11-12): there the PIN is the key that opens her data (PinVault), so a longer
  // one is much harder to try exhaustively. Unreviewed.
  'lockSettings.panel.pinLengthHint': 'روی این گوشی، رمز کلید باز کردن داده‌هاته. رمز ۶ رقمی یا بلندتر، حدس زدنش رو خیلی سخت‌تر می‌کنه.',
  'lockSettings.panel.saveButton': 'ذخیره',
  'lockSettings.panel.cancelButton': 'انصراف',
  'lockSettings.panel.activeStatus': '✓ قفل فعاله',
  'lockSettings.panel.turnOffButton': 'خاموش کردن',
  'lockSettings.panel.currentPinPlaceholder': 'رمز فعلی',
  'lockSettings.panel.confirmTurnOffButton': 'خاموش کن',
  'lockSettings.decoy.heading': 'حالت فریب (Decoy Mode)',
  'lockSettings.decoy.desc': 'اگر با «رمز فریب» وارد شوی، دشتان داده‌های عمومی تقویم را نشان می‌دهد اما تمام {bold} را مخفی می‌کند. همچنین خودِ گزینهٔ «رمز فریب» در تنظیمات پنهان می‌شود تا کسی متوجه فعال بودن این حالت نشود. با ورود مجدد از طریق رمز اصلی، همه‌چیز به حالت عادی برمی‌گردد.',
  'lockSettings.decoy.desc.bold': 'یادداشت‌های شخصی و اطلاعات فعالیت‌های جنسی',
  'lockSettings.decoy.newPinPlaceholder': 'رمز فریب (۴ تا ۱۲ رقم)',
  'lockSettings.decoy.repeatPinPlaceholder': 'تکرار رمز فریب',
  'lockSettings.decoy.pingSet': 'رمز فریب تنظیم شد.',
  'lockSettings.decoy.pingSameAsMain': 'رمز فریب باید با رمز اصلی فرق داشته باشد.',
  'lockSettings.decoy.setButton': 'تنظیم رمز فریب',
  'lockSettings.decoy.activeLabel': 'رمز فریب فعاله',
  'lockSettings.decoy.confirmRemove': 'رمز فریب حذف بشه؟',
  'lockSettings.decoy.pingRemoved': 'رمز فریب حذف شد.',
  'lockSettings.decoy.removeButton': 'حذف رمز فریب',
  'lockSettings.ping.pinTooShort': 'رمز عبور باید حداقل ۴ رقم باشد.',
  'lockSettings.ping.pinMismatch': 'رمزهای وارد شده با یکدیگر مطابقت ندارند.',
  'lockSettings.confirm.enable': 'مهم: اگه این رمز رو فراموش کنی، هیچ راهی برای باز کردن یا بازیابی داده‌هات نیست — تنها راه پاک‌کردن کامل برنامه‌ست. رمز رو جای امنی یادداشت کن. ادامه می‌دی؟',
  'lockSettings.ping.enabled': 'قفل برنامه فعال شد.',
  'lockSettings.ping.wrongCurrentPin': 'رمز عبور فعلی نادرست است.',
  'lockSettings.ping.disabled': 'قفل برنامه غیرفعال شد.',
  'installRow.row.label': 'نصب برنامه',
  'installRow.row.installableDesc': 'سریع‌تر باز می‌شه و کامل آفلاین کار می‌کنه',
  'installRow.row.installButton': 'نصب',
  'installRow.row.iosSafariDesc': 'افزودن دشتان به صفحه اصلی گوشی',
  'installRow.row.iosSafariSteps': '۱. دکمهٔ {shareIcon} (اشتراک‌گذاری) در نوار پایین سافاری  ۲. گزینهٔ {addToHome} رو انتخاب کن.',
  'installRow.row.iosSafariSteps.shareIcon': '□↑',
  'installRow.row.iosSafariSteps.addToHome': '«Add to Home Screen»',
  'installRow.row.iosOtherDesc': 'روی iOS نصب فقط از طریق مرورگر Safari ممکنه',
  'installRow.row.standardDesc': 'اگه مرورگرت پشتیبانی کنه، از منوی مرورگر (⋮ یا ⋯) گزینهٔ «Install App» یا «Add to Home Screen» رو بزن',
  'medicalBrief.fact.lastPeriod': 'آخرین پریود',
  'medicalBrief.fact.currentCycleDayLabel': 'روز سیکل فعلی',
  'medicalBrief.fact.currentCycleDayValue': '{days} روز',
  'medicalBrief.fact.cycleLength': 'طول سیکل',
  'medicalBrief.fact.cycleLengthValue': 'میانگین {avg} روز',
  'medicalBrief.fact.cycleLengthRangeSuffix': ' (دامنه {min}–{max})',
  'medicalBrief.fact.periodLength': 'مدت خونریزی',
  'medicalBrief.fact.periodLengthValue': 'میانگین {avg} روز',
  'medicalBrief.fact.loggedCycles': 'سیکل‌های ثبت‌شده',
  'medicalBrief.year.factLoggedCycles': 'دوره‌های ثبت‌شده در {year}',
  'medicalBrief.year.factAvgPeriodLength': 'میانگین طول قاعدگی',
  'medicalBrief.year.factAvgCycleLength': 'میانگین طول سیکل',
  'medicalBrief.year.factFirstPeriod': 'اولین پریود سال',
  'medicalBrief.year.factLastPeriod': 'آخرین پریود سال',
  'medicalBrief.year.valueDaysOrDash': '{avg} روز',
  'medicalBrief.year.summary': 'در سال {year}، {count} دوره ثبت شده؛ میانگین طول قاعدگی {avgLen} روز و میانگین طول سیکل {avgCl} روز. اولین پریود در {firstDate} و آخرین در {lastDate} ثبت شده است.',
  'phaseChip.label.menstrual': 'پریود',
  'phaseChip.label.follicular': 'فولیکولار',
  'phaseChip.label.ovulation': 'تخمک‌گذاری',
  'phaseChip.label.pms': 'PMS',
  'phaseChip.label.luteal': 'لوتئال',
  'phaseChip.info.ariaLabel': 'توضیح فاز',
  // 2026-11-24 — her own usual premenstrual symptoms under the PMS explanation (Insights' «؟»).
  // Says what she LOGGED in past cycles, never what she will feel. Unreviewed: the clinical-copy review list.
  'phaseChip.usualSymptoms.line': 'توی چرخه‌های قبلت، توی این فاز بیشتر این‌ها رو ثبت کرده بودی: {symptoms}',
  'phaseChip.usualSymptoms.separator': '، ',
  'irregularCycleGuide.trigger.suffix': '— چرخه‌م نامنظمه؟',
  'irregularCycleGuide.flagPoints.heading': 'ارزش داره پیگیری کنی اگه:',
  'cycleHistoryChart.svg.ariaLabel': 'تاریخچه طول سیکل — میانگین {avg} روز',
  'cycleHistoryChart.bar.ariaLabel': 'سیکل {index} — {days} روز',
  'cycleHistoryChart.detail.dateRange': '{from} تا {to}',
  'cycleHistoryChart.detail.closeAriaLabel': 'بستن جزئیات سیکل',
  'cycleHistoryChart.detail.cycleLength': '{n} روز طول این سیکل',
  'cycleHistoryChart.detail.periodLength': '{n} روز خونریزی',
  'insights.skippedCycle.title': 'یک پریود ثبت‌نشده؟',
  'insights.skippedCycle.text': 'سیکلی که {from} شروع شد {days} روز طول کشید؛ حدوداً {multiple} برابر سیکل‌های معمولت. تا وقتی جواب ندی، این سیکل توی میانگین و نظم سیکل‌هات حساب نمی‌شه.',
  'insights.skippedCycle.yes': 'آره، یه پریود رو ثبت نکردم',
  'insights.skippedCycle.yesHint': 'روز شروع اون پریود رو از تقویم ثبت کن تا این سیکل به دو سیکل تقسیم بشه.',
  'insights.skippedCycle.no': 'نه، واقعاً همین‌قدر طول کشید',
  'cycleHistoryChart.detail.lengthConfirmed': 'گفتی این سیکل واقعاً همین‌قدر طول کشیده.',
  'cycleHistoryChart.detail.undoLengthConfirmed': 'پس بگیر',
  'visitBrief.dialog.title': 'همراه ویزیت',
  'visitBrief.copy.header': 'همراه ویزیت — {date}',
  'visitBrief.copy.questionsHeader': 'سوالات پیشنهادی:',
  'visitBrief.copy.evidence': '   شواهد: {ev}',
  'visitBrief.panel.questionsHeading': 'سوالات پیشنهادی',
  'visitBrief.panel.evidence': 'شواهد: {ev}',
  'visitBrief.panel.defaultReportTabLabel': 'همین صفحه',
  'visitBrief.panel.pointerNote': 'جزئیات کامل — جدول سیکل‌ها، نمودار دما و ثبت روزانه — در «گزارش پزشکی (PDF)» {reportTab} هست. این خلاصه فایلی روی گوشی ذخیره نمی‌کنه.',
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
  'drspDomain.label.physical': 'علائم جسمانی',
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
  'onboarding.stepper.increaseAriaLabel': 'اضافه کردن',
  'onboarding.contraceptionOption.shortActing': 'قرص، پچ یا حلقه',
  'onboarding.contraceptionOption.shortActingMenarche': 'قرص هورمونی، پچ یا حلقه',
  'onboarding.contraceptionOption.larc': 'آی‌یو‌دی هورمونی یا ایمپلنت',
  'onboarding.contraceptionOption.injectable': 'آمپول سه‌ماهه (دپو)',
  'onboarding.contraceptionOption.copperIud': 'آی‌یو‌دی مسی (بدون هورمون)',
  'onboarding.contraceptionOption.none': 'هیچ‌کدوم از اینها / ترجیح می‌دم نگم',
  'onboarding.lifeStage.title': 'به دشتان خوش آمدی.{br}الان در چه مرحله‌ای هستی؟',
  'onboarding.lifeStage.sub': 'این جواب تعیین می‌کنه بقیهٔ سؤال‌ها چی باشن — بعضی‌هاشون اصلاً ازت پرسیده نمی‌شن.',
  'onboarding.menarcheMonth.title': 'اولین پریودت تقریباً کِی بود؟',
  'onboarding.menarcheMonth.sub': 'لازم نیست دقیق باشه — فقط ماه و سال تقریبی. با این، دشتان می‌دونه چقدر از اولین پریودت گذشته و «طبیعی» برای تو الان یعنی چی.',
  'onboarding.menarcheMonth.skip': 'یادم نیست — رد شدن',
  'onboarding.postpartumDetails.title': 'زایمانت کِی بود؟',
  'onboarding.postpartumDetails.sub': 'خونریزی‌های چند هفتهٔ اول به‌عنوان خونریزی پس از زایمان در نظر گرفته می‌شن، نه شروع پریود.',
  'onboarding.contraception.title': 'الان از روش پیشگیری از بارداری استفاده می‌کنی؟',
  'onboarding.contraception.sub': 'بعضی روش‌ها روی پریود و پیش‌بینی‌ها اثر می‌ذارن، برای همین می‌پرسیم.',
  'onboarding.contraception.titleMenarche': 'الان قرص یا داروی هورمونی مصرف می‌کنی؟',
  'onboarding.contraception.subMenarche': 'بعضی‌ها برای درد پریود، خونریزی زیاد یا جوش صورت داروی هورمونی مصرف می‌کنن. این روی پیش‌بینی‌ها اثر می‌ذاره، برای همین می‌پرسیم.',
  'onboarding.lastPeriod.title': 'آخرین پریودت کِی شروع شد؟',
  'onboarding.lastPeriod.sub': 'روز اولِ خونریزی رو وارد کن تا اولین پیش‌بینی رو انجام بدیم.',
  'onboarding.lastPeriod.jalaliToggle': 'شمسی',
  'onboarding.lastPeriod.gregorianToggle': 'میلادی',
  'onboarding.lastPeriod.skipButton': 'یادم نیست — بعداً ثبت می‌کنم',
  'onboarding.periodLength.title': 'پریودت معمولاً چند روز طول می‌کشه؟',
  'onboarding.periodLength.sub': 'این کمک می‌کنه روزهای پریودت رو دقیق‌تر نشون بدیم. اگه مطمئن نیستی، می‌تونی رد بشی.',
  'onboarding.periodLength.skip': 'نمی‌دونم — رد شدن از این مرحله',
  'onboarding.cycleLength.title': 'فاصلهٔ دو پریودت معمولاً چند روزه؟',
  'onboarding.cycleLength.sub': 'از روز اول یه پریود تا روز اول پریود بعدی. اگه نمی‌دونی اشکالی نداره؛ دشتان بعد از چند ماه خودش حسابش می‌کنه.',
  'onboarding.cycleLength.knowTitle': 'حدوداً می‌دونم',
  'onboarding.cycleLength.knowSub': 'عدد رو پایین تنظیم کن.',
  'onboarding.cycleLength.irregularTitle': 'خیلی متغیره',
  'onboarding.cycleLength.irregularSub': 'پیش‌بینی‌ها محتاطانه‌تر و بازه‌ای می‌شن.',
  'onboarding.cycleLength.unknownTitle': 'نمی‌دونم',
  'onboarding.cycleLength.unknownSub': 'دشتان تا وقتی مطمئن نشده، عدد قطعی نشون نمی‌ده.',
  'onboarding.intent.title': 'کدوم‌ها برات مهمه؟',
  'onboarding.intent.sub': 'هر چندتا که خواستی انتخاب کن. این تعیین می‌کنه دشتان چی رو جلوی چشمت بذاره و چی رو کنار.',
  'onboarding.preventGate.title': 'قبل از اینکه ادامه بدیم',
  'onboarding.preventGate.famWarning': 'حالت «پیشگیری» بر پایهٔ روش‌های آگاهی از باروری (FAM) عمل می‌کند و یک روش ضدبارداری قطعی و صددرصدی نیست. این متد بیولوژیک دارای نرخ خطای طبیعی بوده و به‌ویژه در صورت نامنظم بودن سیکل‌ها، به تنهایی قابل‌اعتماد نخواهد بود. برای پیشگیری مطمئن، مشورت با پزشک و استفاده از روش‌های بالینی به موازات آن الزامی است.',
  'onboarding.preventGate.question': 'می‌خوای دشتان روزهای پرخطر رو بهت نشون بده؟',
  'onboarding.preventGate.confirmTitle': 'آره، می‌خوام دشتان روزهای پرخطر رو نشونم بده',
  'onboarding.preventGate.declineTitle': 'نه، فعلاً نه',
  'onboarding.preventGate.declineSub': 'بقیهٔ امکانات (خونریزی، علائم) بدون تغییر فعال می‌مونن.',
  'onboarding.effort.sub': 'برای اینکه دشتان بتونه روز تخمک‌گذاری رو واقعاً تشخیص بده — نه فقط از روی تقویم حدس بزنه — لازمه هر روز صبح قبل از بلند شدن از تخت دمای بدنت رو ثبت کنی.',
  'onboarding.effort.precautionBox': '{bold} در صورت عدم ثبت داده در روزهای حساس، دشتان برای حفظ ایمنی، آن روزها را به عنوان «باروری تأییدنشده» علامت‌گذاری می‌کند.',
  'onboarding.effort.precautionBox.bold': 'پروتکل احتیاطی:',
  'onboarding.effort.infoTitle': 'ثبت روزانهٔ دما و ترشحات',
  'onboarding.effort.infoNote': 'دشتان هر روز توی «ثبت سریع» تقویم دما و ترشحات رو ازت می‌پرسه. روزی که ثبت نکنی اشکالی نداره؛ اگه داده‌ها برای تشخیص کم باشن، خودش بهت می‌گه.',
  'onboarding.effort.hormonalTitle': 'لازم نیست هر روز دما ثبت کنی',
  'onboarding.effort.hormonalNote': 'با روش پیشگیری‌ای که انتخاب کردی، دشتان دما و ترشحات رو برای پیدا کردن تخمک‌گذاری به کار نمی‌بره، برای همین هر روز ازت نمی‌خواد ثبتشون کنی. هر وقت مصرفش رو قطع کردی، توی تنظیمات ← «پروفایل من» ثبتش کن تا دوباره پیشنهاد بشن.',
  'onboarding.mrsOffer.title': 'یه چیز دیگه که ممکنه به کارت بیاد',
  'onboarding.mrsOffer.sub': 'یه پرسش‌نامهٔ کوتاه و استاندارد (MRS) توی دشتان هست که می‌تونی هر چند وقت یک‌بار پرش کنی تا شدت علائمت رو در طول زمان کنار هم ببینی. روزانه نیست و هیچ‌وقت ازت خواسته نمی‌شه.',
  'onboarding.mrsOffer.note': 'هر وقت خواستی: تنظیمات ← «پروفایل من» ← «پرسشنامهٔ علائم یائسگی (MRS)».',
  'onboarding.footer.startButton': 'شروع کنیم ←',
  'onboarding.footer.nextButton': 'بعدی ←',
  'onboarding.footer.note': 'بعداً می‌تونی از تنظیمات عوضش کنی.',
  'onboarding.footer.backButton': '→ برگرد',

  // profileControls.js — migrated 2026-08-24, §4B sixth row. LIFE_STAGE_OPTIONS/INTENT_OPTIONS
  // converted to the labelKey/subKey catalog pattern (symptoms.jsx/drsp.jsx precedent). Consumed
  // by Onboarding.jsx (o.labelKey/o.subKey) and ProfileSettings.jsx (title only, sub never
  // rendered there). Moved verbatim.
  'lifeStageOption.menarche.label': 'کمتر از سه سال از اولین پریودم می‌گذره',
  'lifeStageOption.menarche.sub': 'در سال‌های اول، نامنظم بودن سیکل‌ها کاملاً طبیعیه.',
  'lifeStageOption.pregnant.label': 'باردارم',
  'lifeStageOption.pregnant.sub': 'پیش‌بینی سیکل تا بعد از زایمان متوقف می‌شه.',
  'lifeStageOption.postpartum.label': 'به‌تازگی زایمان کردم',
  'lifeStageOption.postpartum.sub': 'پیش‌بینی‌ها تا چند پریود بعد از برگشتن پریودت متوقف می‌مونن.',
  'lifeStageOption.perimenopause.label': 'فکر می‌کنم به یائسگی نزدیک شدم',
  'lifeStageOption.perimenopause.sub': 'نامنظمی در این دوره انتظار می‌ره.',
  'lifeStageOption.reproductive.label': 'هیچ‌کدوم از موارد بالا',
  'lifeStageOption.undisclosed.label': 'ترجیح می‌دم نگم',
  'lifeStageOption.undisclosed.sub': 'هیچ بخشی از برنامه محدود نمی‌شه.',

  'intentOption.literacy.label': 'فقط می‌خوام بدنم رو بشناسم',
  'intentOption.literacy.sub': 'همین که بدونم کِی چی اتفاق می‌افته برام کافیه.',
  'intentOption.symptoms.label': 'علائم قبل از پریود اذیتم می‌کنه',
  'intentOption.symptoms.sub': 'بخش «علائم و درد» توی ثبت هر روز جلوتر میاد و یه فرم روزانه برای علائم قبل از پریود (DRSP) برات روشن می‌شه.',
  'intentOption.symptoms.subNoDrsp': 'بخش «علائم و درد» توی ثبت هر روز جلوتر میاد.',
  'intentOption.avoid.label': 'شناختن روزهای پرخطر بارداری برام مهمه',
  'intentOption.avoid.sub': 'بعدش یه سؤال مهم دربارهٔ ایمنی ازت می‌پرسیم.',
  'intentOption.conceive.label': 'می‌خوام باردار بشم',
  'intentOption.conceive.sub': 'روی تشخیص روز تخمک‌گذاری تمرکز می‌کنیم.',
  'intentOption.bleeding.label': 'خونریزیم زیاد یا نگران‌کننده‌ست',
  'intentOption.bleeding.sub': 'شمارش پد و لخته توی روزهای پریود می‌آد.',
  'intentOption.patterns.label': 'می‌خوام بدونم علائمم الگو دارن یا نه',
  'intentOption.patterns.sub': 'یه فرم روزانه (DRSP) برات روشن می‌شه تا بعد از دو سیکل معلوم بشه علائمت الگو دارن یا نه.',
  'intentOption.clinical.label': 'پیگیری پزشکی یا آزمایش دارم',
  'intentOption.clinical.sub': 'توی ثبت هر روز، بخش‌های «بالینی» و «خونریزی» جلوتر میان.',
  'intentOption.undecided.label': 'هنوز مطمئن نیستم',
  'intentOption.undecided.sub': 'بعد از چند چرخه دوباره ازت می‌پرسیم.',

  'trackingGoal.label.track': 'شناخت بدن',
  'trackingGoal.label.prevent': 'پیشگیری',
  'trackingGoal.label.conceive': 'بارداری',

  // feed.js — migrated 2026-08-24, §4B seventh row. Resolved via t() at call time, not a
  // labelKey catalog — see that file's own header comment. Moved verbatim; the alert items are
  // clinically reviewed (2026-07-04/05), the blood-color education is clinically reviewed
  // (2026-07-04) — both unchanged by this move, per AGENTS.md's standing policy.
  'feed.phaseTitle.menstrual': 'فاز قاعدگی',
  'feed.phaseTitle.follicular': 'بازه فولیکولار',
  'feed.phaseTitle.ovulation': 'اوج تخمک‌گذاری',
  'feed.phaseTitle.luteal': 'فاز لوتئال',
  'feed.phaseTitle.pms': 'سندرم پیش از قاعدگی',

  'feed.phaseTip.menstrual.0': 'توی روزهای پریود، ترکیبِ منابعِ آهن با کربوهیدراتِ پیچیده به جبرانِ آهن و پایداریِ انرژیت کمک می‌کنه.',
  'feed.phaseTip.menstrual.1': 'ورزش سبک مثل پیاده‌روی ممکنه به کم شدن گرفتگی کمک کنه.',
  'feed.phaseTip.menstrual.2': 'این روزها اگه خسته‌ای، استراحت کافی رو جدی بگیر.',
  'feed.phaseTip.follicular.0': 'اگه این روزها انرژیت بالاست، وقتِ خوبیه برای یه تمرینِ سخت‌تر — ولی پژوهش‌ها نشون می‌دن فازِ چرخه اثرِ زیادی روی عملکرد نداره؛ پس ملاک حالِ خودته.',
  'feed.phaseTip.follicular.1': 'بعضی‌ها بعد از پریود ولع غذایی کمتر و تمرکز بهتری حس می‌کنن؛ اگه تو هم این‌طوری، برای کارهای فکری سنگین ازش استفاده کن.',
  'feed.phaseTip.follicular.2': 'فیبر و پروتئینِ کافی در وعده‌های اصلی کمک می‌کنه انرژیت در طول روز پایدار بمونه.',
  'feed.phaseTip.ovulation.0': 'بعضی‌ها این روزها انرژی بیشتری حس می‌کنن. میان‌وعده‌هایی مثل مغزها کمک می‌کنن انرژیت یکنواخت بمونه.',
  'feed.phaseTip.ovulation.1': 'وعده‌هایی با پروتئین و چربی سالم سیرت نگه می‌دارن و انرژیت رو یکنواخت‌تر می‌کنن.',
  'feed.phaseTip.luteal.0': 'بعضی‌ها روزهای بعد از تخمک‌گذاری، بعدازظهرها افتِ انرژی یا خستگیِ بیشتری حس می‌کنن؛ یه پیاده‌رویِ کوتاه یا یه میان‌وعدهٔ پرپروتئین می‌تونه کمک کنه.',
  'feed.phaseTip.luteal.1': 'کربوهیدرات‌ها رو همراه با پروتئین یا چربی‌های سالم بخور تا قند آروم‌تر جذب بشه و انرژیت پایدار بمونه.',
  'feed.phaseTip.luteal.2': 'بعد از تخمک‌گذاری خیلی‌ها گرسنه‌ترن و این طبیعیه. به جای قندهای ساده، غلات کامل مثل جو دوسر سیرترت نگه می‌دارن.',
  'feed.phaseTip.pms.0': 'ولع به شیرینی پیش از پریود رایجه؛ خودت رو سرزنش نکن. اگه خواستی، شکلات تلخ یا خوراکی‌های منیزیم‌دار رو امتحان کن.',
  'feed.phaseTip.pms.1': 'بعضی‌ها با کم کردن کافئین و شکر در این روزها نوسان خلقی کمتری حس می‌کنن؛ شواهدش محدوده.',
  'feed.phaseTip.pms.2': 'ورزش‌های ملایم یا حرکات کششی می‌تونن خستگیِ پیش از قاعدگی رو کم کنن و حالت رو بهتر کنن.',

  'feed.nudge.insomnia.title': 'بهبود الگوی خواب',
  'feed.nudge.insomnia.text': 'دیروز بی‌خوابی ثبت کردی. کم کردن کافئین بعد از ساعت ۱۴ و یه روتین آروم قبل از خواب ممکنه خواب امشب رو بهتر کنه.',
  'feed.nudge.cognitiveLoad.title': 'کاهش بار فکری و اضطراب',
  'feed.nudge.cognitiveLoad.text': 'اگه امروز مضطربی، یه پیاده‌روی سبک کمک می‌کنه؛ اگه می‌تونی، تصمیم‌های سنگین رو بذار برای یه روز دیگه.',
  'feed.nudge.physicalFriction.title': 'مدیریت التهاب فیزیکی',
  'feed.nudge.physicalFriction.text': 'گرفتگی عضلانی ثبت شده است. تمرینات کششی سبک و مصرف امگا-۳ اصطکاک فیزیکی را کاهش می‌دهد.',
  'feed.nudge.bbtAction.title': 'ثبت دمای پایه',
  'feed.nudge.bbtAction.text': 'برای دقت بیشتر، دمای پایه‌ات (BBT) رو امروز قبل از بلند شدن از تخت ثبت کن.',
  'feed.bloodColor.period.title': 'رنگ خون در روزهای قاعدگی',
  'feed.bloodColor.period.text': 'رنگ خون پریود در طول این روزها معمولاً تغییر می‌کنه و این کاملاً طبیعیه. خون قرمزِ روشن نشونهٔ خونریزی تازه با جریان سریع‌تره و اغلب توی روزهای اول پریود دیده می‌شه.',
  'feed.bloodColor.spotting.title': 'رنگ خون در لکه‌بینی',
  'feed.bloodColor.spotting.text': 'خون قهوه‌ای یا تیره‌رنگ معمولاً خونیه که کندتر از رحم خارج شده و کمی اکسید شده؛ به همین خاطر توی لکه‌بینی‌های میان‌سیکل یا در ابتدا و انتهای پریود، بیشتر از خون قرمزِ روشن دیده می‌شه.',

  'feed.dailyQuote.title': 'پیام روزانه',

  'feed.alert.missingData.title': 'داده‌های بالینی ناقص است',
  'feed.alert.missingData.text': 'چون دمای پایهٔ بدن (BBT) یا ترشحات ثبت نشده، دشتان بازهٔ باروری رو تا وقتی تغییرات بدنت تأیید نشه «پرخطر» در نظر می‌گیره. هر وقت تونستی، ثبت رو ادامه بده.',
  'feed.alert.periodAlert.title.today': 'پریود امروز پیش‌بینی شده — آماده باش',
  'feed.alert.periodAlert.title.tomorrow': 'پریود احتمالاً فرداست',
  'feed.alert.periodAlert.title.inDays': 'پریود {days} روز دیگه پیش‌بینی شده',
  'feed.alert.periodAlert.text': 'بر اساس تخمک‌گذاری تاییدشده (جهش دمایی BBT) — شمارش معکوس فاز لوتئال، نه میانگین تقویمی',
  // In-app mirror of notifications.js's personalized period_alert push (added 2026-09-02) — same
  // personalizedPhaseSymptom() gate (>=3 cycles of a 'premenstrual'-pattern symptom), same
  // symptom.tip.* content, appended as a trailing complete sentence (own leading space, same idiom
  // as feed.alert.preventWarning.text.irregularSuffix just below) rather than glued mid-sentence.
  'feed.alert.periodAlert.text.personalizedSuffix': ' طبق سیکل‌های قبلیت، این روزها معمولاً با {symptom} همراهه. {tip}',
  'feed.alert.pmsAlert.title': 'احتمالاً توی فاز PMS هستی',
  'feed.alert.pmsAlert.text': '{days} روز تا پریود · خیلی‌ها این روزها نوسان خلق یا علائم جسمی دارن؛ اگه تو هم داری، بخشی از همین فازه.',
  'feed.alert.pmsAlert.text.personalizedSuffix': ' طبق سیکل‌های قبلیت، معمولاً این روزها {symptom} رو تجربه می‌کنی. {tip}',
  'feed.alert.preventWarning.title': 'یادآوری: این روش پیشگیری قطعی نیست',
  'feed.alert.preventWarning.text': 'آگاهی از باروری نرخ شکست داره و جایگزین روش‌های پزشکی ضدبارداری نیست',
  'feed.alert.preventWarning.text.suffix': '.',
  'feed.alert.preventWarning.text.irregularSuffix': ' — و چون سیکل تو نامنظمه، بازه‌ی باروری غیرقابل‌پیش‌بینیه و خطر بیشتره.',
  'feed.alert.possiblePregnancy.title': 'دمای پایه‌ات بالا مونده',
  'feed.alert.possiblePregnancy.text': '{days} روزه که دمای بدنت بعد از تخمک‌گذاری بالا مونده و هنوز پریود نشدی. این می‌تونه نشونه‌ی بارداری باشه — شاید بهتره یه تست بارداری بدی.',
  'feed.alert.possiblePregnancy.actionLabel': 'ثبت وضعیت بارداری',
  'feed.alert.possiblePregnancy.warningSuffix': 'اگه همراه با این، درد شدید یا یک‌طرفهٔ شکم، خونریزی یا سرگیجه داری، همین امروز به پزشک مراجعه کن.',
  'feed.alert.unusuallyLongCycle.title': 'این سیکل غیرمعمول طولانی شده',
  'feed.alert.noPeriodLong.text': '‏{days} روز از آخرین پریودت گذشته. وقتی پریود سه ماه قطع بشه — یا شش ماه، اگه از قبل نامنظم بوده — ارزش داره پزشک ببینی، حتی اگه تست بارداری منفیه. دلیل‌هاش معمولاً قابل‌درمانه. اگه احتمال بارداری هست، اول تست بده.',
  'feed.alert.noPeriodLong.title': 'مدتی طولانی بدون پریود',
  'feed.alert.unusuallyLongCycle.text': 'این سیکل از هر سیکل قبلی‌ای که ثبت کردی طولانی‌تر شده و هنوز پریود نشدی. این می‌تونه دلایل مختلفی داشته باشه. اگه احتمال بارداری هست، یه تست بارداری خانگی بگیر؛ اگه مثبت بود، وضعیتش رو در تنظیمات ثبت کن تا پیش‌بینی‌ها بر اساس اطلاعات درست به‌روز بشن.',
  'feed.alert.unusuallyLongCycle.actionLabel': 'ثبت وضعیت بارداری',
  // Perimenopause, under three periods logged, period late (engine.js perimenopausePregnancyNoteFor,
  // 2026-11-15, a deliberate product decision). UNREVIEWED clinical copy — the clinical-copy review list.
  'feed.alert.periPregnancyTest.title': 'پریودت دیر کرده',
  'feed.alert.periPregnancyTest.text': 'توی دورهٔ پیش از یائسگی، نامنظم شدن و دیر اومدن پریود خیلی رایجه و معمولاً نگران‌کننده نیست. ولی بارداری هنوز ممکنه: اگه ۵۰ سال یا بیشتر داری تا ۱۲ ماهِ پشت‌سرِهم بدون پریود، و اگه زیرِ ۵۰ سالی تا ۲ سال؛ برای همین اگه رابطهٔ جنسی داشتی، یه تست بارداری خونگی پیشنهاد می‌شه. اگه مثبت بود، وضعیتش رو در تنظیمات ثبت کن.',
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
  'feed.alert.iudPregnancy.suffix': 'چون آی‌یو‌دی داری، بهتره این‌بار زودتر بررسی کنی: اگر باردار باشی، بارداری با آی‌یو‌دی نیاز به بررسی سریع‌تر پزشک داره. این به این معنی نیست که آی‌یو‌دی خطر بارداری خارج‌رحمی رو بالا می‌بره — نمی‌بره — فقط اگر بارداری اتفاق بیفته، زودتر دیده شدنش مهمه. به احتمال زیاد چیزی نیست، ولی این یکی ارزش داره که منتظر نمونی.',
  'feed.alert.lowAdherence.title': 'برای پیش‌بینی دقیق‌تر، دما رو منظم‌تر ثبت کن',
  'feed.alert.lowAdherence.text': 'این سیکل فقط {days} روز دمای پایه ثبت شده. تخمک‌گذاری فقط وقتی تایید می‌شه که چند روز پشت‌سرهم دما داشته باشیم — بهتره هر روز صبح، سر یک ساعت ثابت و قبل از بلندشدن از تخت، دما رو ثبت کنی.',
  'feed.alert.contraception.title': 'تشخیص تخمک‌گذاری متوقف شده',
  'feed.alert.contraception.text': 'چون برای این سیکل پیشگیری هورمونی ثبت شده، جهش دمایی قابل اتکا نیست؛ پیش‌بینی فقط بر پایه‌ی تقویم انجام می‌شه و دقتش محدوده.',
  'feed.alert.predictionPending.title': 'تخمک‌گذاری هنوز تایید نشده',
  'feed.alert.predictionPending.text': 'تا وقتی جهش دمایی (BBT) تخمک‌گذاری رو تأیید نکنه، تاریخ دقیق پریود قابل پیش‌بینی نیست — مثبت شدن تست ال‌اچ یا ترشحات شبیه سفیدهٔ تخم‌مرغ به‌تنهایی کافی نیستن. زودترین زمان ممکن از حدود {date} به بعده. تا پیش‌بینی قطعی بشه، هر روز صبح دما و ترشحات رو ثبت کن.',
  'feed.alert.highlyIrregular.developmental.title': 'نامنظمی، فعلاً طبیعیه',
  'feed.alert.highlyIrregular.developmental.text': 'سیکلت هنوز نامنظمه، و چون پریودت تازه شروع شده این کاملاً معموله — بدنت داره ریتمش رو پیدا می‌کنه و این چند سال طول می‌کشه. لازم نیست نگران باشی. دشتان فعلاً پیش‌بینی‌ها رو محتاط نگه می‌داره تا سیکل‌های بیشتری ازت یاد بگیره. اگه چیزی اذیتت کرد یا سؤالی داشتی، حرف‌زدن با یه بزرگ‌ترِ مطمئن یا پزشک همیشه باشه.',
  'feed.alert.highlyIrregular.title': 'نوسان بالای سیکل',
  'feed.alert.highlyIrregular.text': 'الگوی سیکل‌هات خیلی نامنظمه. اگه این روند ادامه پیدا کرد، بهتره با پزشک مشورت کنی.',
  'feed.alert.doctorVisit.title': 'شاید وقت معاینه‌ی سالانه‌ست',
  'feed.alert.doctorVisit.actionLabel': 'گزارش رو ببین',
  'feed.alert.doctorVisit.text': 'از آخرین ویزیت پزشکی که ثبت کردی بیشتر از یک سال گذشته. یه ویزیت سالانه برای مرور سلامتت، غربالگری‌هایی که موعدشون رسیده و سؤال‌هات توصیهٔ رایجیه؛ معاینهٔ داخلیِ لگن همیشه لازم نیست و به شرایطت بستگی داره. اگه خواستی، یه وقت بگیر. (ثبت ویزیت جدید توی بخش «داده‌ها»)',
  'feed.alert.fertileAlert.title': 'در بازهٔ باروری هستی',
  'feed.alert.fertileAlert.text': 'بازهٔ باروریت شروع شده؛ احتمال بارداری در چند روز آینده از بقیهٔ روزهای سیکل بیشتره.',
  'feed.alert.fertileAlert.textOnPeriod': 'بازهٔ باروریت از امروز شروع شده، با اینکه پریودی. وقتی سیکل‌هات کوتاهه، رابطه تو روزهای پریود هم ممکنه به بارداری برسه.',
  'feed.alert.fertileAlert.textIrregular': 'سیکل‌هات طولِ خیلی متفاوتی دارن، برای همین تقویم به‌تنهایی نمی‌تونه این بازه رو کوتاه‌تر کنه و همهٔ این روزها باروری حساب می‌شن. اگه دمای صبحت رو ثبت کنی، دشتان بعد از تأییدِ تخمک‌گذاری بازه رو زودتر می‌بنده.',
  'feed.alert.fertileAlert.textIrregularLogging': 'سیکل‌هات طولِ خیلی متفاوتی دارن، برای همین تقویم به‌تنهایی نمی‌تونه این بازه رو کوتاه‌تر کنه و همهٔ این روزها باروری حساب می‌شن. دمای صبحت رو ادامه بده؛ دشتان بعد از تأییدِ تخمک‌گذاری بازه رو می‌بنده.',
  'feed.alert.fertileUnconfirmed.title': 'باروری هنوز تأیید نشده',
  'feed.alert.fertileUnconfirmed.text': 'نشونه‌های باروری ثبت کردی ولی دمای پایهٔ بدن هنوز تخمک‌گذاری رو تأیید نکرده، برای همین دشتان امروز رو هنوز «پرخطر» در نظر می‌گیره. ثبت دمای صبح کمک می‌کنه زودتر تأیید بشه.',
  // The same card for a calendar window held open until a temperature shift (2026-11-15): no signs were
  // logged, so the first clause goes. UNREVIEWED; the 2026-10-08 constraint applies.
  'feed.alert.fertileUnconfirmed.textNoSigns': 'دمای پایهٔ بدن هنوز تخمک‌گذاری رو تأیید نکرده، برای همین دشتان امروز رو هنوز «پرخطر» در نظر می‌گیره. ثبت دمای صبح کمک می‌کنه زودتر تأیید بشه.',
  'feed.alert.dailyLogAlert.title': 'ثبت داده‌های امروز',
  'feed.alert.dailyLogAlert.text': 'اطلاعات امروز هنوز ثبت نشده. اگه خواستی، وضعیت امروزت رو ثبت کن تا پیش‌بینی‌ها دقیق بمونن.',
  'feed.alert.backupNudgeAlert.title': 'یادآور پشتیبان‌گیری',
  'feed.alert.backupNudgeAlert.text.never': 'هنوز هیچ فایل پشتیبانی نگرفته‌ای. برای جلوگیری از از دست رفتن داده‌ها، یک فایل پشتیبان ذخیره کن.',
  'feed.alert.backupNudgeAlert.text.stale': 'از آخرین پشتیبان‌گیری {days} روز گذشته. برای جلوگیری از از دست رفتن داده‌ها، یک فایل پشتیبان ذخیره کن.',
  'feed.alert.backupNudgeAlert.actionLabel': 'پشتیبان‌گیری',

  // profileControls.js's profileProposals() — migrated 2026-08-24, together with feed.js (both
  // build the same NotifCenter-shaped {title,text,actionLabel} items, per the deferral note in
  // that file's own §4B sixth-row entry). Each body must stay phrased as a QUESTION — see
  // AGENTS.md's standing note on this: a statement here would be the silent adaptation §10
  // explicitly rejects.
  'profileProposal.profileMissing.title': 'دشتان هنوز چیزی دربارهٔ تو نمی‌دونه',
  'profileProposal.profileMissing.text': 'تو قبل از اینکه سؤال‌های پروفایل اضافه بشه شروع کرده بودی، برای همین دشتان فعلاً از تنظیمات قدیمیت حدس می‌زنه چی نشونت بده. چند تا سؤال کوتاه جواب بدی، «ثبت سریع» و ترتیب تب‌ها دقیقاً مطابق چیزی می‌شه که خودت می‌خوای.',
  'profileProposal.profileMissing.actionLabel': 'تکمیل پروفایل',
  'profileProposal.driftPregnant.title': 'هنوز باردار هستی؟',
  'profileProposal.driftPregnant.text': 'حدود ده ماهه که وضعیت بارداری ثبت شده و پیش‌بینی سیکل تمام این مدت متوقف بوده. اگه زایمان کردی، تاریخش رو ثبت کن تا دشتان چرخهٔ جدیدت رو از اول دنبال کنه.',
  'profileProposal.driftPregnant.actionLabel': 'به‌روزرسانی وضعیت',
  'profileProposal.driftPostpartum.title': 'یک سال از زایمانت گذشته',
  'profileProposal.driftPostpartum.text': 'می‌خوای پروفایلت رو به حالت عادی برگردونیم؟ این کاری با داده‌هات نداره — فقط تعیین می‌کنه دشتان چی رو جلوی چشمت بذاره.',
  'profileProposal.driftPostpartum.actionLabel': 'به‌روزرسانی پروفایل',
  'profileProposal.driftStageEnded.title': 'وضعیتت عوض شده؟',
  'profileProposal.driftStageEnded.text': 'پروفایلت هنوز «{stage}» رو نشون می‌ده، ولی این وضعیت دیگه توی دشتان ثبت نشده. می‌خوای پروفایلت رو به‌روز کنی؟ این کاری با داده‌هات نداره — فقط تعیین می‌کنه دشتان چی رو جلوی چشمت بذاره.',
  'profileProposal.driftStageEnded.actionLabel': 'به‌روزرسانی پروفایل',
  'profileProposal.driftMenarche.title': 'این مرحله هنوز برات درسته؟',
  'profileProposal.driftMenarche.text': 'پروفایلت هنوز «{stage}» رو نشون می‌ده، ولی از اون موقع بیشتر از سه سال گذشته. اگه دیگه برات درست نیست، می‌تونی عوضش کنی. این کاری با داده‌هات نداره — فقط تعیین می‌کنه دشتان چی رو جلوی چشمت بذاره.',
  'profileProposal.driftMenarche.actionLabel': 'به‌روزرسانی پروفایل',
  'profileProposal.driftUndecided.title': 'حالا که چند سیکل گذشته، بگو چی برات مهمه',
  'profileProposal.driftUndecided.text': 'وقتی شروع کردی مطمئن نبودی چی از دشتان می‌خوای — که کاملاً منطقی بود. حالا اگه چیزی هست که برات مهم شده، بگو تا برنامه رو دورش بچینیم.',
  'profileProposal.driftUndecided.actionLabel': 'انتخاب اولویت‌ها',
  'profileProposal.driftSymptoms.title': 'انگار علائمت الگو دارن',
  'profileProposal.driftSymptoms.text': 'دشتان توی سیکل‌های اخیر چند علامت تکرارشونده قبل از پریودت دیده، ولی تو نگفته بودی که این برات مهمه. می‌خوای توی «ثبت سریع» بیارمشون؟',
  'profileProposal.driftSymptoms.actionLabel': 'بله، نشونم بده',

  // tabs/DoctorPage.jsx — migrated 2026-08-24, §4B eighth row. Non-clinical archive copy. Moved
  // verbatim.
  'doctorPage.page.title': 'پزشک',
  'visitPrep.card.tips.second': 'اگر حرفت جدی گرفته نشد، گرفتنِ نظرِ یک پزشکِ دیگر کاملاً عادی است.',
  'visitPrep.card.tips.next': 'بپرس: «اگر این درمان جواب نداد، قدمِ بعدی چیست و کی باید برگردم؟»',
  'visitPrep.card.tips.examine': 'اگر فقط نسخه گرفتی و معاینه نشدی، می‌توانی بپرسی آیا معاینه یا سونوگرافی لازم است. می‌توانی بخواهی یک همراه یا پرستارِ زن در اتاق باشد.',
  'visitPrep.card.tips.goal': 'از اول بگو از این ویزیت چه می‌خواهی: کم شدنِ درد، پیدا کردنِ علت، بارداری، پیشگیری یا فقط اطمینان.',
  'visitPrep.card.tips.impact': 'به‌جای فقط «دردم ۷ از ۱۰ است» بگو درد چه چیزی را از تو گرفته: «ماهی دو روز نمی‌توانم سرِ کار یا مدرسه بروم».',
  'visitPrep.card.tips.report': 'گزارشِ دشتان را همراه داشته باش: ثبت‌های چند ماه، از یک عددِ حدسی قانع‌کننده‌تر است.',
  'visitPrep.card.title': 'آمادگی برای ویزیت',
  'visitPrep.card.header': 'چطور ویزیتِ پزشک نتیجه‌بخش‌تر شود',
  'doctorPage.subtab.doctors': 'پزشکان',
  'doctorPage.subtab.visits': 'ویزیت‌ها',
  'doctorPage.fab.addDoctor': 'افزودن پزشک',
  'doctorPage.fab.addVisit': 'افزودن ویزیت',

  'doctorPage.doctors.validation.nameRequired': 'نام پزشک رو وارد کن.',
  'doctorPage.doctors.added': 'پزشک اضافه شد.',
  'doctorPage.doctors.form.title': 'پروفایل پزشک',
  'doctorPage.doctors.form.namePlaceholder': 'نام',
  'doctorPage.doctors.form.phonePlaceholder': 'شماره تماس',
  'doctorPage.doctors.form.addressPlaceholder': 'آدرس مطب',
  'doctorPage.doctors.listHead': 'پزشکان',
  'doctorPage.doctors.listCount': '({count})',
  'doctorPage.doctors.empty': 'هنوز پزشکی ثبت نکردی.',
  'doctorPage.doctors.searchPlaceholder': 'جستجوی پزشک، تخصص یا شهر…',
  'doctorPage.doctors.searchEmpty': 'پزشکی با این مشخصات پیدا نشد.',
  'doctorPage.doctors.searchClearAriaLabel': 'پاک کردن جستجو',
  'doctorPage.doctors.phoneSeparator': ' / ',
  'doctorPage.doctors.suggestedBadge': 'پیشنهادی',
  'doctorPage.doctors.removeAriaLabel': 'حذف {name}',

  'doctorPage.visits.validation.invalidDate': 'تاریخ معتبر نیست.',
  'doctorPage.visits.added': 'ویزیت ثبت شد.',
  'doctorPage.visits.attachmentTooLarge': 'حجم فایل ضمیمه زیاده — امتحان کن با یه فایل کوچیک‌تر.',
  'doctorPage.visits.form.title': 'ویزیت جدید',
  'doctorPage.visits.form.doctorAriaLabel': 'پزشک',
  'doctorPage.visits.form.noDoctorOption': 'بدون پزشک مشخص',
  'doctorPage.visits.form.notesLabel': 'یادداشت‌های ویزیت',
  'doctorPage.visits.form.notesPlaceholder': 'یادداشت ویزیت — چی گفت، چی تجویز کرد، سوال بعدی چیه…',
  'doctorPage.visits.form.attachButton': 'ضمیمه کردن فایل (اختیاری)',
  'doctorPage.visits.form.saving': 'در حال ذخیره…',
  'doctorPage.visits.listHead': 'تاریخچه ویزیت‌ها',
  'doctorPage.visits.empty': 'هنوز ویزیتی ثبت نکردی.',
  'doctorPage.visits.record.downloadAriaLabel': 'دانلود {name}',
  'doctorPage.visits.record.attachmentFallbackName': 'فایل ضمیمه',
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
  'settings.calendar.label': 'تقویم',
  'settings.calendar.jalali': 'شمسی',
  // Hijri (قمری) appears only when the engine has ICU's umm al-Qura calendar — see src/hijri.js.
  'settings.calendar.hijri': 'قمری',
  'settings.calendar.gregorian': 'میلادی',
  'settings.theme.label': 'پوسته بصری',
  'settings.theme.lightAriaLabel': 'پوسته روشن',
  'settings.theme.darkAriaLabel': 'پوسته تاریک',
  // Optional bottom-nav tabs (added 2026-08-30). NOT-YET-NATIVE-SPEAKER-REVIEWED.
  // The description must state the LIMIT, not just the feature: the cap is the reason unticked
  // options grey out, and an unexplained disabled button reads as a bug.
  'settings.tabs.label': 'تب‌های اختیاری نوار پایین',
  'settings.tabs.desc': 'سه تب همیشه هست: تقویم، تحلیل و داده. تا {max} تب دیگر می‌توانی به آن‌ها اضافه کنی.',
  // The count is stated BEFORE the ceiling is reached, and explains itself once it is. The previous
  // version only dimmed the unavailable options, which reads as a broken button rather than a rule.
  'settings.tabs.count': '{n} از {max} تب انتخاب شده',
  'settings.tabs.countFull': '{max} از {max} انتخاب شده — برای اضافه‌کردن یکی دیگر، اول یکی را خاموش کن.',
  // One line per tab saying what is actually inside it. «غربالگری» is a tab she has never seen, so a
  // bare label asks her to opt into a word. (The «دانستنی‌ها» tab and its two keys went 2026-11-03.)
  'settings.tabs.gamesDesc': 'بازی‌های کوتاه و تمرین‌های آرام‌سازی و تنفس.',
  'settings.tabs.screeningDesc': 'پرسش‌نامه‌های خودارزیابی معتبر. جواب‌ها هیچ‌جا ذخیره نمی‌شن.',
  // Wiki (a tab from 2026-08-30, the WikiPage sub-page since 2026-11-03). The CONTENT is not here — 35 articles live in src/wiki/, generated
  // from website/{fa,ar}/wiki-*.html by scripts/extract-wiki.cjs. These keys are only its own
  // chrome. Article text, titles and group headings all come from the website so it stays the one
  // source of truth; translating them here would fork the encyclopedia.
  'app.tabs.screening': 'غربالگری',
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
  'screening.page.title': 'غربالگری و خودارزیابی سلامت',
  'screening.page.intro': 'ابزارهای استاندارد بالینی برای سنجش نشانه‌ها و آمادگی پیش از مراجعه به پزشک — همان‌هایی که در وب‌سایت دشتان هست، بدون نیاز به اینترنت.',
  // Load-bearing: it is the reason this tab can exist at all under the app's threat model.
  'screening.page.statelessNote': 'هیچ‌کدام از پاسخ‌ها و نتیجه‌ها ذخیره نمی‌شود — نه روی گوشی، نه جایی دیگر. با بستن صفحه پاک می‌شوند.',
  // 2026-12-16 — saving a result is OPT-IN. savedOnTapNote replaces statelessNote on the
  // PWA's banner; statelessNote stays because the native apps still show it (they save nothing) and
  // the PWA shows it under decoy, where there is no save button. SHIPPING WITH REVIEW OUTSTANDING:
  // the clinical copy review list, 2026-12-16 entry. Constraint: every one of these must keep saying
  // that her ANSWERS are never stored and that nothing is saved without her tap.
  'screening.page.savedOnTapNote': 'پاسخ‌هایت هیچ‌وقت ذخیره نمی‌شود. نتیجه هم ذخیره نمی‌شود، مگر خودت زیرش «ذخیره» را بزنی — آن هم فقط تاریخ و امتیاز، روی همین گوشی و در فایلِ پشتیبانت.',
  'screening.save.button': 'ذخیره برای مقایسهٔ دفعهٔ بعد',
  'screening.save.explain': 'فقط تاریخ و امتیاز روی همین گوشی می‌ماند — نه پاسخ‌هایت — و اگر پشتیبان بگیری، توی فایلِ پشتیبان هم هست. اگر نزنی، چیزی ذخیره نمی‌شود.',
  'screening.save.done': 'ذخیره شد، روی همین گوشی.',
  'screening.save.undo': 'برگرداندن',
  'screening.saved.last.scoreBand': 'آخرین نتیجهٔ ذخیره‌شده: {date} — امتیاز {score} از {max}، {band}',
  'screening.saved.last.score': 'آخرین نتیجهٔ ذخیره‌شده: {date} — امتیاز {score} از {max}',
  'screening.saved.last.band': 'آخرین نتیجهٔ ذخیره‌شده: {date} — {band}',
  'screening.saved.last.dateOnly': 'آخرین بار ذخیره‌شده: {date}',
  'screening.saved.item.scoreBand': 'امتیاز {score} از {max}، {band}',
  'screening.saved.item.score': 'امتیاز {score} از {max}',
  'screening.history.open': 'نتیجه‌های ذخیره‌شده ({n})',
  'screening.history.title': 'نتیجه‌های ذخیره‌شده',
  'screening.history.note': 'فقط چیزهایی که خودت ذخیره کردی، روی همین گوشی و در پشتیبان‌هایت. پاسخ‌هایت هیچ‌وقت ذخیره نشده‌اند. «حذف همه داده‌هام» این‌ها را از گوشی پاک می‌کند، نه از فایل‌های پشتیبانی که جای دیگری گذاشته‌ای.',
  'screening.history.empty': 'برای این ابزار نتیجهٔ ذخیره‌شده‌ای نمانده.',
  'screening.history.deleteAria': 'حذف نتیجهٔ {date}',
  'screening.history.deleted': 'حذف شد.',
  'screening.page.footer': 'این‌ها ابزار غربالگری‌اند، نه تشخیص. نتیجه را با پزشک مطرح کن.',
  'screening.page.loading': 'در حال باز کردن…',
  'screening.page.loadError': 'باز کردن این بخش ممکن نشد. یک‌بار دیگر برنامه را باز کن.',
  // Picker category headings (2026-09-01 redesign) — a sort for findability, not a diagnosis
  // taxonomy. See SCREEN_GROUPS' own comment in Screening.jsx for why each tool sits where it does.
  'screening.group.mind': 'روان و خواب',
  'screening.group.reproductive': 'باروری، لگن و پستان',
  'screening.group.general': 'سلامت عمومی و متابولیک',
  // Filter-strip chrome (2026-09-02). Only "all" is new wording — the three category chips reuse
  // screening.group.* verbatim (see Screening.jsx's own comment) so the chip strip and the section
  // headings below it never say the same category two different ways.
  'screening.filter.all': 'همه ({count})',
  // Meta-strip badges under each tool card (2026-09-02). `{n}` for both is a raw number, not a
  // pre-formatted string, so t() localizes the digits itself — including __minutes' occasional
  // .5, which toLocaleDigits converts digit-by-digit and leaves the decimal point untouched.
  'screening.tool.meta.questions': '{n} سؤال',
  'screening.tool.meta.minutes': '⏱ {n} دقیقه',
  'screening.quiz.back': '→ برگشت به فهرست',
  // Sticky timeframe box label (2026-09-02) — the sentence itself is per-tool data (TIMEFRAME in
  // screeningMeta.js, not a bundle key, since it's tied one-to-one to a specific instrument rather
  // than being reusable UI chrome); this is only the "📌 بازهٔ زمانی:" prefix in front of it.
  'screening.quiz.timeframeLabel': '📌 بازهٔ زمانی:',
  'screening.quiz.tapHint': 'پاسخ خود را لمس کن تا به سؤال بعدی بروی.',
  'screening.quiz.progress': 'سؤال {n} از {total}',
  'screening.quiz.previous': '→ قبلی',
  'screening.quiz.continue': 'ادامه',
  // Count LABELS only — the sentences themselves are the website's and live with the data.
  'screening.result.yesCount': '{n} جوابِ «بله»',
  'screening.result.riskFactorCount': '{n} عاملِ خطر از {total}',
  'screening.result.score': 'نمرهٔ کل: {total} از {max} — {band}',
  // findrisc's band labels are risk LEVELS («کم», «خیلی‌بالا»), so the website's own score
  // line names what is being levelled. Its bare counterpart above would read «۲۶ از ۲۶ —
  // خیلی‌بالا» with nothing saying high WHAT.
  'screening.result.scoreRisk': 'نمرهٔ کل: {total} از {max} — ریسکِ {band}',
  'screening.result.restart': 'شروع دوباره',
  'screening.result.backToList': 'برگشت به فهرست',
  'wiki.page.title': 'دانستنی‌ها',
  'wiki.page.intro': 'دانشنامهٔ دشتان، همان‌طور که در وب‌سایت هست — بدون نیاز به اینترنت.',
  'wiki.page.footer': 'این متن‌ها آموزشی‌اند و جای معاینه و مشورت با پزشک را نمی‌گیرند.',
  'wiki.page.loading': 'در حال باز کردن دانستنی‌ها…',
  'wiki.page.loadError': 'باز کردن دانستنی‌ها ممکن نشد. یک‌بار دیگر برنامه را باز کن.',
  'wiki.article.sourcesLabel': 'منبع:',
  // Search (added with the 2026-08-30 redesign). It matches question text as well as titles, so
  // the placeholder says so — a reader usually remembers what she wanted to ASK, not the article's
  // name, and a placeholder promising only titles would stop her trying.
  // Article-level references are labelled differently from a single answer's «منبع:» on purpose:
  // they support the article as a whole, not the sentence above them, and calling both "source"
  // would imply a precision the mapping does not have.
  'wiki.article.furtherReadingLabel': 'خواندن بیشتر:',
  'wiki.search.placeholder': 'جست‌وجو در عنوان‌ها و پرسش‌ها…',
  'wiki.search.resultCount': '{count} مقاله پیدا شد',
  'wiki.search.empty': 'چیزی پیدا نشد. شاید با کلمهٔ دیگری امتحان کنی.',
  // Filter/meta chrome (2026-09-02, WIKI_UI_AND_COPY_SPEC.md). Category chip labels are NOT here —
  // they reuse WIKI_GROUPS' own website-sourced title[lang] verbatim (Wiki.jsx), same as the group
  // section headings already do, so a chip can never say something different from the heading
  // below it.
  'wiki.filter.all': 'همه ({count})',
  'wiki.article.itemCount': '{count} پرسش و پاسخ',
  // {minutes} is a stated ESTIMATE from word count (wikiMeta.js), not a measured reading time.
  'wiki.article.readTime': '⏱ {minutes} دقیقه',
  'settings.widget.label': 'نمایش سیکل در ویجت صفحهٔ اصلی',
  'settings.widget.desc': 'اگر روشن باشد، روز سیکل و فاصله تا پریود بعدی روی صفحهٔ اصلی گوشی دیده می‌شود — یعنی هر کسی که گوشی را ببیند می‌تواند آن را بخواند. اگر خاموش باشد، ویجت فقط دکمهٔ ثبت را نشان می‌دهد.',
  'settings.widget.on': 'روشن',
  'settings.widget.off': 'خاموش',
  'settings.profileRow.label': 'پروفایل من',
  'settings.profileRowDesc.noProfile': 'مرحلهٔ زندگی، پیشگیری، و اینکه چی برات مهمه',
  'settings.profileRowDesc.stage.menarche': 'سال‌های اول قاعدگی',
  'settings.profileRowDesc.stage.reproductive': 'سنین باروری',
  'settings.profileRowDesc.stage.perimenopause': 'نزدیک یائسگی',
  'settings.profileRowDesc.stage.pregnant': 'باردار',
  'settings.profileRowDesc.stage.postpartum': 'پس از زایمان',
  'settings.profileRowDesc.stage.undisclosed': 'اعلام‌نشده',
  'settings.profileRowDesc.withCount': '{stage} · {count} مورد انتخاب‌شده',
  'settings.notifRow.label': 'تنظیم اعلان‌ها',
  'settings.lockRow.label': 'قفل برنامه',
  'settings.lockRow.active': 'فعاله',
  'settings.lockRow.inactive': 'غیرفعاله',
  'lockSettings.header.closeAriaLabel': 'بستن قفل برنامه',
  'settings.privacyRow.label': 'حریم خصوصی',
  'settings.restartRow.label': 'تکرار سؤال‌های شروع',
  'settings.restartRow.button': 'شروع مجدد',

  // tabs/Calendar.jsx — migrated 2026-08-24, §4B tenth row. Pregnancy/postpartum copy stays
  // NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED per AGENTS.md's clinical-copy list, unchanged by
  // this move. Moved verbatim throughout.
  'calendar.empty.text': 'هنوز داده‌ای ثبت نشده.{br}اولین روز پریودت رو ثبت کن — پیش‌بینی از همین‌جا شروع می‌شه.',
  'calendar.empty.loggedPing': 'امروز ثبت شد.',
  'calendar.empty.logTodayButton': 'امروز پریودمه — ثبت کن',

  'calendar.phaseRemaining.menstrual.done': 'پریودت معمولاً امروز یا فردا تموم می‌شه.',
  'calendar.phaseRemaining.menstrual.daysLeft': 'معمولاً {days} روز دیگه از خونریزی مونده.',
  'calendar.phaseRemaining.follicular.startsIn': 'بازهٔ باروری تقریباً {days} روز دیگه شروع می‌شه.',
  'calendar.phaseRemaining.ovulation.endsIn': 'بازهٔ باروری معمولاً {days} روز دیگه ادامه داره.',
  'calendar.phaseRemaining.ovulation.almostDone': 'بازهٔ باروری تقریباً تمومه.',
  'calendar.phaseRemaining.luteal.endsIn': 'فاز لوتئال معمولاً {days} روز دیگه ادامه داره.',

  'calendar.decoyHeadline.sub': 'به دلیل کمبود اطلاعات پیش‌بینی نمایش داده نمی‌شود.',
  'calendar.pregnantActive.eyebrow': 'بارداری',
  'calendar.pregnantActive.text': 'پیش‌بینی سیکل موقتاً غیرفعاله — چون در تنظیمات ثبت کردی که در حال حاضر باردار هستی، دشتان اطلاعات قبل از بارداری رو ملاک پیش‌بینی قرار نمی‌ده. بعد از زایمان، تاریخش رو در همون بخش تنظیمات ثبت کن تا دشتان الگوی چرخهٔ جدیدت رو از اول دنبال کنه.',
  'calendar.postpartumActive.eyebrow': 'دوران پس از زایمان',
  'calendar.postpartumActive.text': 'پیش‌بینی سیکل موقتاً غیرفعاله — دشتان اطلاعات قبل از بارداریت رو ملاک قرار نمی‌ده تا الگوی واقعی چرخهٔ جدیدت مشخص شه. خونریزی‌های این چند هفته به‌عنوان خونریزی پس از زایمان در نظر گرفته می‌شن، نه شروع پریود.',
  'calendar.postpartumActive.lamActive': 'شرایط روش آمنوره شیردهی (LAM) در حال حاضر برقراره.',
  'calendar.postpartumActive.lamInactive': 'شرایط روش آمنوره شیردهی (LAM) در حال حاضر برقرار نیست.',

  'calendar.headline.cycleDay': 'روزِ {day} سیکل',
  'calendar.headline.overdueSuffix': 'از موعد پریود',
  'calendar.headline.dueSuffix': 'تا پریود بعدی',

  'widget.cycle.nextIn': 'پریود بعدی: {count} روز دیگه',
  'widget.cycle.nextInApprox': 'پریود بعدی: حدود {count} روز دیگه',
  'widget.cycle.late': 'پریود {count} روز دیر کرده',
  'widget.log.button': 'ثبت امروز',
  'widget.log.period': 'امروز پریودمه',
  'widget.log.queued': 'در صف — با باز کردن برنامه ثبت می‌شود',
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
  'calendar.legend.fertile': 'بازه باروری',
  'calendar.legend.fertileOpen': 'باروری تأییدنشده',
  'calendar.legend.spotting': 'لکه‌بینی',
  'calendar.fertileOpen.note': 'روزهای خط‌چین هنوز «پرخطر» حساب می‌شن، چون دمای پایهٔ بدن هنوز تأیید نکرده که تخمک‌گذاری انجام شده. با ثبت دمای صبح، زودتر معلوم می‌شه.',
  'calendar.fertileOpen.noteCalendar': 'روزهای خط‌چین فقط از طول سیکل‌هات تخمین زده شده، نه از نشونه‌های بدنت؛ برای همین بازهٔ واقعی ممکنه زودتر یا دیرتر باشه. ثبت دمای صبح و ترشحات کمک می‌کنه بدنت خودش تأییدش کنه.',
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
  'fastLog.controlLabel.sex': 'رابطه جنسی',
  'fastLog.controlLabel.symptoms': 'علائم امروز',
  'fastLog.controlLabel.drsp': 'فرم روزانهٔ DRSP',
  'fastLog.controlLabel.pain': 'درد',

  'fastLog.missedDose.cancelButton': 'ثبت فراموشی دوز رو لغو کن',
  'fastLog.missedDose.forgotButton': 'دوز رو یادم رفت',
  'fastLog.bbt.unitHint': 'سانتی‌گراد، قبل از بلند شدن',
  'fastLog.drsp.goToFormButton': 'رفتن به فرم DRSP',
  'fastLog.drsp.autoStartNote': 'چون گفتی علائم قبل از پریود اذیتت می‌کنه، این فرم برای دو چرخه روشن شد تا الگوی علائمت روشن شه. هر وقت خواستی از «تنظیمات» ← «پروفایل من» خاموشش کن.',

  'fastLog.pill.title': 'ثبت سریع امروز',
  'fastLog.sheet.saveOnTapNote': 'خودکار ذخیره می‌شه.',

  'fastLog.setup.title': 'این‌ها رو از تنظیمات قبلیت حدس زدیم',
  'fastLog.setup.text': 'تو قبل از اضافه شدن سؤال‌های پروفایل شروع کرده بودی، پس دشتان هنوز نمی‌دونه چی برات مهمه.',
  'fastLog.setup.goalSuffix': ' دمای پایهٔ بدن و ترشحات هم چون هدف ردیابیت روی «{goal}» تنظیم شده اینجان.',
  'fastLog.setup.button': 'تکمیل پروفایل من',

  // --- Batch 1: Settings, Tests, NotifCenter, ErrorBoundary ---
  'testsPage.header.title': 'آزمایش',
  'testsPage.header.intro': 'نتیجه‌ی تست بارداری، آزمایش هورمونی یا هر آزمایش مرتبط دیگه رو اینجا نگه‌دار — فقط روی همین دستگاه ذخیره می‌شه.',
  'testsPage.fab.addAriaLabel': 'افزودن آزمایش',
  'testsPage.form.title': 'آزمایش جدید',
  'testsPage.form.labelPlaceholder': 'نام آزمایش (اختیاری، مثلاً HPV)',
  'testsPage.form.attachButton': 'ضمیمه کردن نتیجه (اختیاری)',
  'testsPage.form.saving': 'در حال ذخیره…',
  'testsPage.history.title': 'تاریخچه‌ی آزمایش‌ها',
  'testsPage.history.empty': 'هنوز آزمایشی ثبت نکردی.',
  'testsPage.record.downloadAriaLabel': 'دانلود {name}',
  'testsPage.record.defaultFileName': 'فایل ضمیمه',
  'testsPage.record.deleteAriaLabel': 'حذف این آزمایش',
  'testsPage.category.pregnancy': 'تست بارداری',
  'testsPage.category.hormone': 'آزمایش هورمونی',
  'testsPage.category.sti': 'عفونت‌های مقاربتی',
  'testsPage.category.misc': 'سایر',
  'testsPage.alert.invalidDate': 'تاریخ معتبر نیست.',
  'testsPage.alert.saved': 'آزمایش ثبت شد.',
  'testsPage.alert.fileTooLarge': 'حجم فایل ضمیمه زیاده — امتحان کن با یه فایل کوچیک‌تر.',
  'profileSettings.header.title': 'پروفایل من',
  'profileSettings.header.closeAriaLabel': 'بستن پروفایل من',
  'profileSettings.header.intro': 'این جواب‌ها تعیین می‌کنن دشتان چی رو جلوی چشمت بذاره و چی رو کنار. هر وقت خواستی عوضشون کن — هیچ بخشی از برنامه با تغییرشون از دسترس خارج نمی‌شه.',
  'profileSettings.lifeStage.label': 'مرحلهٔ زندگی',
  'profileSettings.lifeStage.desc': 'مهم‌ترین جواب — بقیه چیزها رو تعیین می‌کنه.',
  'profileSettings.menarche.label': 'اولین پریود',
  'profileSettings.menarche.recorded': '{year} — با این، دشتان می‌دونه چقدر از شروع بلوغت گذشته.',
  'profileSettings.menarche.unrecorded': 'ثبت نشده. بدون این، دشتان از تاریخ نصب برنامه حساب می‌کنه، که معمولاً خیلی دیرتره.',
  'profileSettings.postpartum.label': 'بارداری و دوران پس از زایمان',
  'profileSettings.postpartum.deliveryDate': 'تاریخ زایمان: {date}',
  'profileSettings.postpartum.pregnantStatus': 'وضعیت بارداری ثبت شده',
  'profileSettings.postpartum.unrecorded': 'در صورت بارداری یا زایمان اخیر، اینجا ثبت کن',
  'profileSettings.mrs.label': 'پرسشنامهٔ علائم یائسگی (MRS)',
  'profileSettings.mrs.desc': 'ارزیابی دوره‌ای شدت علائم، برای پیگیری روند در طول زمان',
  'profileSettings.contraception.crossRefNote': 'روشت فقط همین‌جا تنظیم می‌شه. فراموشیِ دوز رو هر روز از بخش «رابطه جنسی و پیشگیری» هم می‌تونی ثبت کنی.',
  'profileSettings.intents.label': 'چی برات مهمه؟',
  'profileSettings.intents.desc': 'هر چندتا که خواستی. این تعیین می‌کنه چی توی «ثبت سریع» و ترتیب تب‌ها بیاد.',
  'profileSettings.intents.avoidFamHint': 'برای اینکه دشتان واقعاً روزهای پرخطر رو نشونت بده، «هدف ردیابی» رو پایین‌تر روی «پیشگیری» بذار — اونجا توضیح می‌دیم این روش چقدر قابل‌اعتماده و چقدر نیست.',
  'profileSettings.goal.label': 'هدف ردیابی',
  'profileSettings.goal.desc': 'روی الگوریتم پیش‌بینی اثر می‌ذاره. اگه «پیشگیری» یا «بارداری» باشه، دما و ترشحات هم توی «ثبت سریع» می‌آن.',
  'profileSettings.goal.track': 'شناخت بدن',
  'profileSettings.goal.prevent': 'پیشگیری',
  'profileSettings.goal.conceive': 'بارداری',
  'profileSettings.symptomSettings.label': 'انتخاب علائم قابل ثبت',
  'profileSettings.symptomSettings.desc': 'انتخاب گزینه‌های فعال در تقویم و ثبت روزانه',
  'profileSettings.drsp.label': 'ثبت روزانهٔ DRSP',
  'profileSettings.drsp.active': '✓ فعال — شناخت الگوهای خلقی و جسمی طی چرخه',
  'profileSettings.drsp.inactive': 'برای فهمیدن اینکه تغییرات خلقی و جسمیت چه ارتباطی با چرخه‌ات دارن. نیاز به ثبت روزانه در حداقل ۲ چرخه داره.',
  'profileSettings.drsp.enableAction': 'فعال کردن',
  'profileSettings.drsp.disableAction': 'غیرفعال کردن',
  'profileSettings.drsp.enabledPing': 'ثبت DRSP فعال شد.',
  'profileSettings.drsp.disabledPing': 'ثبت DRSP غیرفعال شد.',
  'notifSettings.header.title': 'تنظیم اعلان‌ها',
  'notifSettings.header.closeAriaLabel': 'بستن تنظیم اعلان‌ها',
  'notifSettings.header.intro': 'یادآوری‌هایی که مایل به دریافتشان هستی را انتخاب کن.',
  'notifSettings.hideContent.label': 'پنهان‌سازی محتوای اعلان روی صفحه قفل',
  'notifSettings.hideContent.desc': 'وقتی روشنه، متن اعلان‌ها روی صفحه قفل گوشی نمایش داده نمی‌شه (فقط «دشتان» دیده می‌شه) — برای حریم خصوصی بیشتر توصیه می‌شه روشن بمونه.',
  'notifSettings.toggles.period.label': 'پیش‌بینی قاعدگی',
  'notifSettings.toggles.period.desc': 'یک روز قبل از شروع احتمالی دوره',
  'notifSettings.toggles.pms.label': 'شروع فاز پیش از قاعدگی (PMS)',
  'notifSettings.toggles.pms.desc': 'به محض ورود به بازه محاسباتی PMS',
  'notifSettings.toggles.ovulation.label': 'بازهٔ باروری',
  'notifSettings.toggles.ovulation.desc': '۵ روز پیش از تخمک‌گذاری احتمالی',
  'notifSettings.toggles.dailyLog.label': 'یادآور ثبت روزانه داده‌ها',
  'notifSettings.toggles.dailyLog.desc': 'در صورت عدم ثبت وضعیت تا ساعت {time}',
  'notifSettings.toggles.doctorVisit.label': 'معاینه‌ دوره‌ای پزشک',
  'notifSettings.toggles.doctorVisit.desc': 'یک سال پس از ثبت آخرین ویزیت بالینی',
  'notifSettings.toggles.backupNudge.label': 'یادآور پشتیبان‌گیری',
  'notifSettings.toggles.backupNudge.desc': 'اگر بیش از ۶۰ روز از آخرین خروجی گذشته باشد، یادآوری می‌کند',
  'notifSettings.toggles.staleAppWarning.label': 'هشدار عدم استفاده',
  'notifSettings.toggles.staleAppWarning.desc': 'اگر {days} روز دشتان را باز نکنی، پیش از آنکه گوشی اطلاعات را پاک کند، یادآوری می‌کند',
  'notifSettings.toggles.dailyQuote.label': 'پیام روزانه (تصادفی)',
  'notifSettings.toggles.dailyQuote.desc': 'یک جمله‌ی الهام‌بخش تصادفی، یک‌بار در روز، در ساعتی تصادفی',
  'notifSettings.hours.title': 'ساعت اعلان‌ها',
  'notifSettings.hours.from.label': 'شروع اعلان‌ها از ساعت',
  'notifSettings.hours.from.desc': 'یادآور پریود، PMS، روزهای باروری، ویزیت پزشک و پشتیبان‌گیری از این ساعت به بعد می‌رسه.',
  'notifSettings.hours.until.label': 'پایان اعلان‌ها',
  'notifSettings.hours.until.desc': 'از این ساعت تا ساعت شروعِ روز بعد هیچ اعلانی نمی‌آد.',
  'notifSettings.hours.until.none': 'بدون محدودیت',
  'notifSettings.hours.dailyLog.label': 'ساعت یادآور ثبت روزانه',
  // Co-occurrence alert (added 2026-08-30). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  // The description states the repeat schedule on purpose: "will this nag me every day?" is the
  // question someone actually weighs before leaving a health notification on, and the honest
  // answer (three times, then it stops) is also the reassuring one.
  'notifSettings.toggles.coOccurrence.label': 'هم‌زمان شدن چند الگو',
  'notifSettings.toggles.coOccurrence.desc': 'وقتی چند الگوی جداگانه هم‌زمان چند سیکل پشت سر هم تکرار شوند. حداکثر سه بار یادآوری می‌شود و بعد خودش قطع می‌شود.',
  'notifSettings.toggles.habitNudge.label': 'دعوت به عادت‌های ازدست‌رفته',
  'notifSettings.toggles.habitNudge.desc': 'وقتی چند روز پشت سر هم یکی از پیشنهادهای روزانه رو انجام ندادی. حداکثر سه بار یادآوری می‌شه و بعد خودش قطع می‌شه.',
  // The notification body itself. It must stay a POINTER to the card, not a summary of it — a
  // lock-screen line cannot carry the "none of these alone means anything" framing that makes the
  // finding safe, so it does not try; it says how many and sends her to the app. Naming a
  // condition here would be worse than in the card, since there is no room to qualify it.
  // Android notification channels (native only; Android shows these in its own notification settings,
  // so they need her language). Moved verbatim from NativeAndroidCapabilities.kt 2026-11-05. Unreviewed.
  'notif.channel.daily.name': 'یادآوری‌های روزانه',
  'notif.channel.daily.description': 'یادآوری‌های بدون متن حساس روی قفل صفحه',
  'notif.channel.cycle.name': 'یادآوری‌های چرخه و خودآزمایی',
  'notif.channel.cycle.description': 'یادآوری‌های نزدیک به پریود، باروری و خودآزمایی ماهانه',
  'notif.channel.health.name': 'یادآوری‌های سلامت و پشتیبان‌گیری',
  'notif.channel.health.description': 'یادآوری مراجعه به پزشک، الگوهای بالینی و پشتیبان‌گیری',
  // Android's disguised launcher icon (native only, LauncherIcon.kt, 2026-11-12). {name} is the
  // disguised launcher name, read from the same resource the launcher shows. The description must keep
  // naming what the disguise does NOT hide (phone settings, notifications, widgets). Unreviewed.
  'settings.launcherIcon.label': 'آیکون برنامه',
  'settings.launcherIcon.desc': 'با «{name}»، برنامه روی صفحهٔ اصلی و در فهرست برنامه‌ها با نام «{name}» و یک آیکون ساده دیده می‌شود. نام دشتان همچنان در تنظیمات گوشی، اعلان‌ها و ابزارک‌ها پیداست. اگر میان‌بر صفحهٔ اصلی حذف شد، از فهرست برنامه‌ها دوباره اضافه‌اش کن.',
  // iOS only (LauncherIconModel.swift): iOS changes the picture but never the name under it. UNREVIEWED copy.
  'settings.launcherIcon.descIos': 'با آیکون ساده فقط تصویر برنامه روی صفحهٔ اصلی عوض می‌شود: iOS نام «دشتان» را زیر آن نگه می‌دارد و هنگام تغییر، یک بار پیامی با نام برنامه نشان می‌دهد. نام دشتان در تنظیمات گوشی و اعلان‌ها هم پیداست.',
  // The icon choice (2026-12-18): the mascot's face (the default) or the «د»; spoken names for
  // the picture options, on the PWA (src/appIcon.js) and both native apps. descWeb is the PWA's row
  // only: a web app cannot change an icon already on the home screen, and it must not promise to. Unreviewed.
  'settings.launcherIcon.descWeb': 'آیکونی که دشتان هنگام افزودن به صفحهٔ اصلی می‌گیرد. آیکونی که الان روی صفحهٔ اصلی است ممکن است تا دفعهٔ بعدی که دشتان را اضافه کنی عوض نشود.',
  'settings.launcherIcon.mascotAria': 'آیکون با چهرهٔ شخصیت دشتان',
  'settings.launcherIcon.letterAria': 'آیکون با حرف «د»',
  'settings.launcherIcon.disguisedAria': 'آیکون سادهٔ یادداشت',
  'notif.coOccurrence.title': 'چند الگو هم‌زمان تکرار شده‌اند',
  'notif.coOccurrence.body': 'دشتان {count} الگوی جداگانه دیده که در همین چند سیکل با هم تکرار شده‌اند. برای دیدن جزئیات و سؤال‌های پیشنهادی برای پزشک، برنامه را باز کن.',
  // Digital Twin plan Section 6 (2026-09-21). NO-GUILT BASELINE FOR EVERY USER — an open
  // invitation, never a callout of what she skipped. Do not reword toward "you haven't done X" /
  // "you're behind on X"; see notifications.js's own comment on this notification for why.
  'notif.habitNudge.title': 'یک پیشنهاد کوچک',
  'notif.habitNudge.body': '{habit} هر وقت دلت خواست، آماده‌ست.',

  'notif.staleAppWarning.title': '{days} روزه دشتان رو باز نکردی',
  'notif.staleAppWarning.body': 'گوشی برای خالی کردن حافظه، گاهی اطلاعات برنامه‌هایی رو که مدتی باز نشدن پاک می‌کنه. همین پیام رو بزن تا دشتان باز بشه و اطلاعاتت سر جاش بمونه.',
  'notif.hideContent.title': 'دشتان',
  'notif.hideContent.body': 'یک یادآوری تازه برات داریم؛ برای دیدنش برنامه رو باز کن.',
  'notif.fertilityAlert.title': 'شروع بازهٔ باروری',
  'notif.dailyQuote.title': 'پیام روزانه',
  'notif.doctorVisit.title': 'یادآوری معاینه‌ی سالانه',
  'notif.doctorVisit.body.soon': 'تا معاینه‌ی سالانه‌ی زنانت {days} روز مونده. اگه خواستی از الان یه وقت بگیر.',
  'notif.doctorVisit.body.today': 'امروز یک سال از آخرین ویزیت پزشکی که ثبت کردی می‌گذره. شاید وقت معاینه‌ی سالانه‌ی زنان باشه.',
  // Personalized phase-entry alerts (added 2026-09-02, the maintainers' idea). period_alert/pms_alert used
  // to be one hardcoded generic string each ('.generic' below is that exact wording, moved verbatim
  // into a key — not reworded). Once notifications.js's personalizedPhaseSymptom() finds a
  // 'premenstrual'-pattern symptom recurring across >=PHASE_SYMPTOM_MIN_CYCLES cycles (3, a
  // deliberately higher bar than symptomPatterns' own 2-cycle floor — this is a push notification
  // making a claim about HER, not an Insights card she can shrug off), the '.personalized' variant
  // is used instead, naming the top symptom plus one short self-care tip (symptom.tip.* below).
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — same bar as every other self-care string on
  // AGENTS.md's clinical-copy list. Register kept formal (شما/می‌کنید), matching the pre-existing
  // generic wording it sits next to rather than the informal تو used elsewhere in newer copy.
  'notif.periodAlert.title': 'پیش‌بینی قاعدگی',
  'notif.periodAlert.body.today': 'طبق پیش‌بینی، قاعدگی شما احتمالاً امروز آغاز می‌شود.',
  'notif.periodAlert.body.generic': 'سیکل قاعدگی شما احتمالاً فردا آغاز می‌شود. در صورت نیاز، ملزومات بهداشتی را آماده کنید.',
  'notif.periodAlert.body.personalized': 'سیکل قاعدگی شما احتمالاً فردا آغاز می‌شود. طبق سیکل‌های قبلی، معمولاً این روزها با {symptom} همراه هستید. {tip}',
  'notif.pmsAlert.title': 'ورود به فاز پیش از قاعدگی (PMS)',
  'notif.pmsAlert.body.generic': 'شما وارد بازهٔ پیش از قاعدگی شده‌اید. نوسانات فیزیکی و خلقی در این بازه طبیعی است.',
  'notif.pmsAlert.body.personalized': 'شما وارد بازهٔ پیش از قاعدگی شده‌اید. طبق سیکل‌های قبلی، معمولاً در این روزها {symptom} را تجربه می‌کنید. {tip}',
  // One short, non-prescriptive self-care line per symptom id that can appear in symptomPatterns'
  // 'premenstrual' bucket (SYMPTOMS_PERIOD ∪ SYMPTOMS_PMS from symptoms.jsx, minus the ids the
  // pattern classifier itself excludes). No drug names/dosages, no alarming language, matching
  // AGENTS.md's tone bar for self-care copy.
  'symptom.tip.cramps': 'گرمای موضعی (کیسه آب گرم روی شکم)، نوشیدن آب کافی و کشش‌های سبک لگنی می‌تواند کمک کند.',
  'symptom.tip.bloating': 'کاهش نمک و نوشیدن آب کافی در طول روز می‌تواند نفخ را کم کند.',
  'symptom.tip.fatigue': 'یک چرت کوتاه پیش از عصر و پیاده‌روی سبک معمولاً بهتر از بی‌حرکتی کامل جواب می‌دهد.',
  'symptom.tip.headache': 'آب‌رسانی منظم و استراحت کوتاه در محیطی کم‌نور می‌تواند کمک کند.',
  'symptom.tip.backache': 'گرمای موضعی روی کمر و کشش‌های ملایم می‌تواند درد را کم کند.',
  'symptom.tip.nausea': 'وعده‌های سبک و مکرر به‌جای غذای سنگین معمولاً بهتر تحمل می‌شود.',
  'symptom.tip.breast_tender': 'استفاده از یک سوتین حمایتی‌تر، حتی هنگام خواب، می‌تواند به کم‌کردن این حساسیت کمک کند.',
  'symptom.tip.dyschezia': 'گرمای موضعی روی شکم و نوشیدن آب کافی می‌تواند این ناراحتی را کم کند؛ اگر این ناراحتی هر ماه همراه پریود تکرار می‌شود، در میان گذاشتنش با پزشک می‌تواند کمک‌کننده باشد.',
  'symptom.tip.dysuria': 'نوشیدنِ آبِ کافی و عوض‌کردنِ مرتبِ نوار بهداشتی می‌تواند این ناراحتی را کم کند؛ اگر هر ماه همراهِ پریود تکرار می‌شود، با پزشک در میان بگذار.',
  'symptom.tip.mood_swings': 'کم‌کردن کارهای غیرضروری این روزها و فرصت‌دادن به خود برای استراحت می‌تواند کمک کند.',
  'symptom.tip.irritability': 'چند دقیقه تنفس آرام و کاهش محرک‌های غیرضروری می‌تواند کمک کند.',
  'symptom.tip.anxiety': 'تنفس دیافراگمی آرام (چند دقیقه در روز) می‌تواند تنش را کاهش دهد.',
  'symptom.tip.depression': 'به خودت فرصت بده؛ اگر این حس هر ماه سنگین برمی‌گردد، در میان گذاشتنش با پزشک یا فردی مورد اعتماد می‌تواند کمک‌کننده باشد.',
  'symptom.tip.food_craving': 'میان‌وعده‌های متعادل به‌جای گرسنگی کشیدن می‌تواند ولع غذایی را کنترل کند.',
  'symptom.tip.insomnia': 'محدودکردن کافئین از بعدازظهر و فاصله‌گرفتن از صفحه‌نمایش پیش از خواب می‌تواند کمک کند.',
  'symptom.tip.acne': 'شست‌وشوی ملایم پوست و پرهیز از دستکاری جوش‌ها می‌تواند کمک کند.',
  'notifSettings.pushRelay.label': 'اعلان پس‌زمینه از طریق سرور',
  'notifSettings.pushRelay.desc': 'برای رسیدن یادآوری‌ها حتی وقتی برنامه کاملاً بسته‌ست. فقط یک توکن ناشناس (بدون هیچ داده‌ی سیکل یا سلامتی) روی یک سرور رله ثبت می‌شود — جزئیات در «حریم خصوصی».',
  'notifSettings.pushRelay.unsupported': 'مرورگر تو از این قابلیت پشتیبانی نمی‌کند.',
  'notifSettings.pushRelay.notConfigured': 'این قابلیت هنوز راه‌اندازی نشده است.',
  'notifSettings.pushRelay.permissionDenied': 'دسترسی اعلان‌ها در مرورگر مسدود شده است.',
  'notifSettings.pushRelay.subscribeFailed': 'ثبت‌نام برای اعلان پس‌زمینه ناموفق بود.',
  'notifSettings.pushRelay.relayUnreachable': 'اتصال به سرور برقرار نشد. اتصال اینترنت را بررسی و دوباره تلاش کن.',
  'notifSettings.pushRelay.genericFail': 'فعال‌سازی ناموفق بود.',
  'notifSettings.body.pwaNote': 'اعلان‌ها وقتی برنامه روی صفحهٔ اصلی نصب شده باشد (PWA) منظم‌تر می‌رسند. «یادآور ثبت روزانه» از همه دقیق‌تر است؛ بقیه ممکن است روی بعضی گوشی‌ها، وقتی برنامه کاملاً بسته است، دیرتر برسند.',
  'postpartumSettings.header.title': 'بارداری و دوران پس از زایمان',
  'postpartumSettings.header.closeAriaLabel': 'بستن',
  'postpartumSettings.currentlyPregnant.label': 'در حال حاضر باردارم',
  'postpartumSettings.currentlyPregnant.desc': 'با روشن‌کردن این گزینه، دشتان پیش‌بینی سیکل رو متوقف می‌کنه، چون بر پایهٔ اطلاعات قبل از بارداریه. تاریخ لازم نیست؛ روشن کردنش کافیه. بعد از زایمان، همینجا تاریخش رو پایین‌تر ثبت کن.',
  'postpartumSettings.fromDate.label': 'از تاریخ',
  'postpartumSettings.delivery.intro': 'اگر به‌تازگی زایمان کرده‌ای، تاریخش رو اینجا ثبت کن. دشتان مدتی پیش‌بینی‌های سیکل رو متوقف می‌کنه، چون بر پایهٔ اطلاعات قبل از بارداری‌ان و دیگه دقیق نیستن، و خونریزی‌های اول این دوره رو خونریزی پس از زایمان حساب می‌کنه، نه پریود.',
  'postpartumSettings.delivery.saveDate': 'ثبت تاریخ زایمان',
  'postpartumSettings.delivery.recordedDate': 'تاریخ زایمان ثبت‌شده',
  'postpartumSettings.breastfeeding.label': 'شیردهی انحصاری',
  'postpartumSettings.breastfeeding.desc': 'فقط شیر مادر، بدون شیر خشک یا غذای کمکی — برای نمایش وضعیت روش آمنوره شیردهی (LAM) لازمه.',
  'postpartumSettings.lam.label': 'وضعیت روش آمنوره شیردهی (LAM)',
  'postpartumSettings.lam.active': 'با توجه به شیردهی انحصاری، کمتر از ۶ ماه از زایمان، و عدم بازگشت پریود، شرایط LAM در حال حاضر برقراره. این وضعیت با کوچک‌ترین تغییری (شروع پریود، کاهش شیردهی، گذشتن از ۶ ماه) از بین می‌ره. دشتان برگشتنِ پریود و رسیدن به ۶ ماه رو خودش متوجه می‌شه؛ اگه شیرخشک یا غذای دیگه شروع کردی، «شیردهی انحصاری» رو خاموش کن.',
  'postpartumSettings.lam.inactive': 'شرایط LAM در حال حاضر برقرار نیست (یا شیردهی انحصاری نیست، یا بیش از ۶ ماه از زایمان گذشته، یا پریودت برگشته). برای پیشگیری مطمئن از بارداری با روش‌های بالینی مشورت کن.',
  'postpartumSettings.delivery.clearDate': 'حذف این تاریخ',
  'postpartumSettings.pregnancyEnd.cancel': 'نه، برگرد',
  'postpartumSettings.pregnancyEnd.confirm': 'بله، تمام شده',
  'postpartumSettings.pregnancyEnd.button': 'بارداری‌ام تمام شد',
  'postpartumSettings.pregnancyEnd.desc': 'اگه بارداری‌ات بدون زایمان تمام شده، این‌جا ثبتش کن. دشتان نمی‌پرسه چطور یا چرا — فقط تاریخ‌ها رو نگه می‌داره تا پیش‌بینی‌های بعدی درست بمونن.',
  'mrsSettings.header.title': 'پرسشنامهٔ علائم یائسگی (MRS)',
  'mrsSettings.header.closeAriaLabel': 'بستن',
  'mrsSettings.header.intro': 'این پرسشنامهٔ استاندارد (Menopause Rating Scale) شدت ۱۱ علامت رایج دوران پیرایائسگی و یائسگی را در سه دسته می‌سنجد. پیشنهاد می‌شود هر چند هفته تا چند ماه یک‌بار دوباره پر شود تا روند تغییرات در طول زمان قابل مقایسه باشد. این ابزار تشخیصی نیست؛ نتیجه‌اش می‌تواند مبنای گفتگو با پزشک یا مامای تو باشد.',
  'mrsSettings.form.newAssessment': 'ثبت ارزیابی جدید',
  'mrsSettings.domain.somatic': 'جسمانی',
  'mrsSettings.domain.psychological': 'روانی',
  'mrsSettings.domain.urogenital': 'ادراری‌تناسلی',
  'mrsSettings.form.answeredCount': '{answered} از {total} مورد پاسخ داده شده',
  'mrsSettings.form.submit': 'ثبت ارزیابی',
  'mrsSettings.history.title': 'سابقهٔ ارزیابی‌ها',
  'mrsSettings.history.totalScore': '{date} — نمرهٔ کل {score} از ۴۴',
  'mrsSettings.history.scoreBreakdown': 'جسمانی {somatic} · روانی {psychological} · ادراری‌تناسلی {urogenital}',
  'mrsSettings.delta.noChange': ' · بدون تغییر نسبت به قبل',
  'mrsSettings.delta.increase': ' · {delta}+ نسبت به قبل',
  'mrsSettings.delta.decrease': ' · {delta} نسبت به قبل',
  'mrsSettings.history.deleteAriaLabel': 'حذف این ارزیابی',
  'symptomSettings.header.title': 'مدیریت علائم نمایشی',
  'symptomSettings.header.closeAriaLabel': 'بستن مدیریت علائم نمایشی',
  'symptomSettings.header.intro': 'انتخاب گزینه‌های فعال در تقویم و ثبت روزانه',
  'symptomSettings.action.defaultBtn': 'علائم پیش‌فرض',
  'symptomSettings.action.allBtn': 'نمایش همه علائم',
  'notifCenter.header.title': 'اعلان‌ها',
  'notifCenter.action.markReadAriaLabel': 'علامت‌گذاری به عنوان خوانده‌شده',
  'notifCenter.action.view': 'مشاهده',
  'notifCenter.section.new': 'تازه‌ها',
  'notifCenter.section.empty': 'فعلاً اعلان تازه‌ای نداری — همه‌چیز مرتبه.',
  'notifCenter.section.old': 'دیده‌شده‌ها',
  'errorBoundary.screen.title': 'دشتان با یک خطا مواجه شد',
  'errorBoundary.screen.body': 'نگران نباش — داده‌های تو روی همین گوشی ذخیره شده و این خطا آن‌ها را پاک نکرده. لطفاً صفحه را دوباره بارگذاری کن.',
  'errorBoundary.action.reload': 'بارگذاری مجدد',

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
  'discharge.card.subtitle': 'برای وقتی چیزی غیرعادی به نظر می‌رسد؛ جدا از بخش باروری بالا.',
  'discharge.card.footnote': 'دشتان تشخیص نمی‌دهد؛ فقط ثبت می‌کند تا برای پزشک دقیق بگویی چه دیده‌ای.',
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
  'insights.coOccurrence.title': 'چند الگو هم‌زمان تکرار شده‌اند',
  'insights.coOccurrence.body': 'دشتان {count} الگوی جداگانه را دیده که هر کدام در چند سیکل پشت سر هم تکرار شده‌اند و در همین بازه با هم هم‌زمان بوده‌اند:',
  'insights.coOccurrence.axis.pain': 'دردی که چند سیکل پشت سر هم ثبت کرده‌ای و شدتش کم نبوده',
  'insights.coOccurrence.axis.bleedVolume': 'خونریزی سنگین بر اساس شمارشی که خودت ثبت کرده‌ای',
  'insights.coOccurrence.axis.bleedPattern': 'لکه‌بینی تکرارشونده در روزهای پیش از پریود',
  'insights.coOccurrence.axis.vulvovaginal': 'علائم واژینالی که به‌طور مرتب برمی‌گردند',
  'insights.coOccurrence.axis.ovulation': 'الگوی تخمک‌گذاری که در چند سیکل غیرمعمول بوده',
  // The footer is the load-bearing sentence: it says why the card exists (concurrency, not
  // severity) without implying what the concurrence MEANS. Removing it turns a "these are worth
  // raising together" card into an unexplained alarm.
  'insights.coOccurrence.footer': 'هیچ‌کدام از این‌ها به‌تنهایی لزوماً نشانهٔ مشکلی نیست و دشتان هم تشخیصی نمی‌دهد. چیزی که ارزش دارد مطرحش کنی، هم‌زمان بودنشان است — بردن این فهرست به مراجعهٔ بعدی، کار پزشک را برای بررسی راحت‌تر می‌کند.',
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
  'insights.painPattern.title': 'الگوی زمانیِ درد',
  'insights.painPattern.cyclic': 'تو {cycles} سیکل اخیر، دردی که ثبت کرده‌ای بیشتر روی روزهای پریودت متمرکز بوده. درد پریود بسیار شایع است و به‌خودی‌خود نشانهٔ مشکلی نیست. اما دردی که هر ماه برمی‌گردد و شدتش را «متوسط» یا بیشتر ثبت کرده‌ای، چیزی است که ارزش دارد در مراجعهٔ بعدی با پزشک یا مامای خود مطرح کنی — هم برای بررسی، هم چون راه‌های مؤثری برای کنترلش وجود دارد. این یافته تشخیص نیست؛ فقط یک الگوی زمانی است.',
  'insights.painPattern.cyclicSevere': 'تو {cycles} سیکل اخیر، دردی که ثبت کرده‌ای بیشتر روی روزهای پریودت متمرکز بوده و شدتش را «متوسط» یا بیشتر ثبت کرده‌ای. دردی که با مسکن آرام نمی‌شود یا جلوی کارهای روزمره را می‌گیرد، نباید طبیعی فرض شود و ارزش دارد زودتر با پزشک یا مامای خود مطرح کنی — هم برای بررسی علتش، هم چون راه‌های مؤثری برای کنترلش وجود دارد. این یافته تشخیص نیست؛ فقط یک الگوی زمانی است.',
  'insights.painPattern.cyclicLowIntensity': 'تو {cycles} سیکل اخیر، دردی که ثبت کرده‌ای بیشتر روی روزهای پریودت متمرکز بوده. حتی اگر معمولاً شدتش را «خفیف» ثبت کرده باشی، الگوی زیر توی دیتای تو دیده شده و ارزش دارد در مراجعهٔ بعدی با پزشک یا مامای خودت مطرحش کنی — خیلی‌ها یاد گرفته‌اند درد پریود را هر چقدر هم باشد «طبیعی» بدانند و شدتش را کمتر از واقع ثبت کنند، در حالی که همین الگوها هستند که نشان می‌دهند ارزش بررسی دارد. این یافته تشخیص نیست؛ فقط یک الگوی زمانی است.',
  'insights.painPattern.nonCyclic': 'تو {cycles} سیکل اخیر، دردی که ثبت کرده‌ای به روزهای پریودت محدود نبوده و در بقیهٔ روزهای سیکل هم تکرار شده. وقتی درد لگنی به سیکل گره نخورده باشد، پزشک معمولاً هم دلایل مربوط به رحم و تخمدان‌ها و هم دلایل دیگر را بررسی می‌کند — از دستگاه گوارش و مثانه گرفته تا عضلات جدار شکم و کف لگن. این یافته تشخیص نیست، اما همین که درد به پریود محدود نیست، اطلاعات مفیدی به پزشکت می‌دهد.',
  'insights.painPattern.nonCyclicLowIntensity': 'تو {cycles} سیکل اخیر، دردی که ثبت کرده‌ای به روزهای پریودت محدود نبوده و در بقیهٔ روزهای سیکل هم تکرار شده — حتی اگر معمولاً شدتش را «خفیف» ثبت کرده باشی. وقتی درد لگنی به سیکل گره نخورده باشد، پزشک معمولاً هم دلایل مربوط به رحم و تخمدان‌ها و هم دلایل دیگر را بررسی می‌کند. این یافته تشخیص نیست، اما همین الگو اطلاعات مفیدی به پزشکت می‌دهد.',
  'insights.painPattern.unilateral': 'در بیشتر این روزها درد را در سمت {side} ثبت کرده‌ای؛ این جزئیات را موقع صحبت با پزشک همراه خودت ببر.',
  'insights.painPattern.midline': 'در بیشتر این روزها درد را در وسط ثبت کرده‌ای؛ این جزئیات را موقع صحبت با پزشک همراه خودت ببر.',
  'insights.painPattern.side.left': 'چپ',
  'insights.painPattern.side.right': 'راست',
  'insights.painPattern.worsening': 'همچنین، این درد در سیکل‌های اخیرت نسبت به قبل شدیدتر شده؛ این روند را هم بگو.',
  'insights.painPattern.lingering': 'این درد گاهی چند روز بعد از تمام‌شدن پریودت هم ادامه پیدا کرده؛ این نکته را هم بگو.',
  'insights.painPattern.reliefFailed': 'در چند سیکل، مسکن دردت را آرام نکرده؛ این را حتماً به پزشک بگو.',
  'insights.painPattern.dailyLifeImpact': 'در چند سیکل، این درد نگذاشته کارهای معمولت را انجام بدهی؛ این را هم بگو.',
  'insights.painPattern.dismiss': 'تأیید و بستن',
  'insights.summary3Cycles.title': 'خلاصه ۳ سیکل اخیر',
  'insights.summary3Cycles.unitCycle': 'روز · سیکل',
  'insights.summary3Cycles.unitPeriod': 'روز · قاعدگی',
  'insights.summary3Cycles.unitRegularity': 'وضعیت نظم',
  'insights.cycleLength.title': 'طول سیکل‌ها',
  'insights.symptomPattern.title': 'الگوی علائم در سیکل',
  'insights.symptomPattern.note': 'دشتان الگوی علائم را بر اساس تاریخ خونریزی واقعی و تحلیل حداقل ۲ سیکل کامل شناسایی می‌کند — نه بر پایهٔ حدس و تخمین یک‌ماهه.',
  'insights.symptomPattern.premTitle': 'الگوی پیش از قاعدگی',
  'insights.symptomPattern.inCycles': 'در {count} سیکل',
  'insights.symptomPattern.toggleOpen': 'بستن توضیح',
  'insights.symptomPattern.toggleClose': 'چرا؟',
  'insights.symptomPattern.recurringTitle': 'علائم تکرارشونده (بدون ارتباط با فازهای سیکل)',
  'insights.symptomPattern.recurringNote': 'این علائم به تناوب ثبت شده‌اند اما با فاز خاصی از سیکل قاعدگی همگام یا مرتبط نیستند.',
  // 2026-11-23 — the 'midcycle' verdict. UNREVIEWED clinical copy (the clinical-copy review list).
  // Says "middle of the cycle", never "ovulation": the window is counted back from her next real
  // period, not from a confirmed ovulation.
  'insights.symptomPattern.midTitle': 'الگوی میانهٔ سیکل',
  // 2026-11-24 — shown when every logged symptom is 'insufficient'. Unreviewed; names nothing clinical.
  'insights.symptomPattern.notYetNote': 'هنوز دادهٔ کافی نیست تا معلوم شود این علائم با سیکل همراه هستند یا نه. ثبتِ چند سیکل دیگر — حتی روزهای بدون علامت — کمک می‌کند.',
  'insights.symptomPattern.midNote': 'این علائم بیشتر در میانهٔ سیکل ثبت شده‌اند — حدود دو هفته پیش از قاعدگیِ بعدی — تا در روزهای دیگرِ سیکل.',
  'insights.drsp.moreDetailsTitle': 'نیاز به جزئیات بیشتر',
  'insights.drsp.moreDetailsBody': 'تو این چرخه بیشتر روی احساسات اصلیت تمرکز کردی. برای اینکه بتونیم الگوهای خواب، انرژی و تغییرات جسمیت رو هم پیدا کنیم، پیشنهاد می‌کنیم در روزهای آینده بخش‌های بعدی فرم رو هم پر کنی.',
  'insights.drsp.title': 'الگوی علائم — بر پایهٔ پرسش‌نامهٔ DRSP',
  'insights.drsp.note': 'این بخش بر پایهٔ ثبت روزانهٔ فرم DRSP است، جدا از ثبت‌های سریع «علائم و درد» بالا. دشتان روی این داده‌ها هیچ تشخیصی نمی‌ذاره.',
  'insights.drsp.safetyNote': 'اگر در این روزها فکر آسیب زدن به خودت به ذهنت می‌رسد یا ناامیدیِ خیلی شدیدی داری، منتظر ویزیت بعدی نمان و همین حالا از یک متخصص یا اورژانس کمک بگیر.',
  'insights.drsp.patternCount': 'در {passed} سیکل از {evaluated} سیکل',
  'insights.drsp.persistentCount': 'در {persistent} از {evaluated} سیکل (چرخه)، بعد از پریود (پایان خونریزی) کامل فروکش نکرده',
  'insights.drsp.persistentAdvice': 'این مورد (یا موارد) رو حتماً با پزشکت مطرح کن — چون اینکه علائم در کل سیکل ادامه دارن، نه فقط پیش از پریود، می‌تونه روی انتخاب درمان مناسب اثر بذاره.',
  'insights.drsp.noPatternSummary': 'بر اساس مواردی که تو سیکل‌های اخیر (چرخه) ثبت کردی، الگوی نوسانی مشخصی تو این موارد دیده نشد: {domains}.',
  'insights.drsp.noPatternItem': '{name} — معمولاً پیش از پریود (خونریزی) در حد «{premLevel}» و بعد از پریود (پایان خونریزی) در حد «{postLevel}» بوده.',
  'insights.drsp.noPatternBasis': 'بر پایهٔ به طور میانگین {premDays} روز ثبت پیش از پریود (خونریزی) و {postDays} روز بعد از پریود (پایان خونریزی) در این سیکل‌ها (چرخه)',
  'insights.drsp.insufficient': 'این چرخه به فرم کامل‌تری نیاز داره تا بشه چیزی درباره‌ش گفت — چند روز دیگه ثبتِ پیش و پس از پریود (پایان خونریزی) کافیه.',
  // Task 22 (2026-09-06): render engine.js's already-computed drspSpans day-count progress
  // (premRatedDays/premRequired/postRatedDays/postRequired). New copy, moved alongside — not a
  // reword of insights.drsp.insufficient above, which stays byte-identical. NOT-YET-NATIVE-
  // SPEAKER/CLINICIAN-REVIEWED, same bar as the rest of this file's DRSP copy.
  'insights.drsp.progressPrem': 'روزهای ثبت‌شدهٔ پیش از پریود: {rated} از {required} روز لازم.',
  'insights.drsp.progressPost': 'روزهای ثبت‌شدهٔ بعد از پریود: {rated} از {required} روز لازم.',
  'insights.history.title': 'تاریخچه دوره‌ها',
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
  'insights.annualReports.viewReport': 'مشاهده گزارش',
  'insights.annualReports.noData': 'داده‌ای برای این سال ثبت نشده.',
  'insights.annualReports.dataTabLabel': 'تب «داده‌ها»',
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
  'insights.annualReports.deleteYearConfirm': 'همهٔ داده‌های سال {year} حذف بشه؟ {count} روز ثبت‌شده پاک می‌شه و این کار برگشت‌پذیر نیست.',
  'insights.annualReports.deleteYearDone': '{count} روز از سال {year} حذف شد.',
  // Shown when the delete matched nothing. Deliberately not phrased as success — see the callback's
  // own comment: 0 is a real answer, and rendering it as «حذف شد» would be a false report.
  'insights.annualReports.deleteYearNothing': 'چیزی برای حذف پیدا نشد.',
  'insights.disclaimer.title': 'سلب مسئولیت بالینی:',
  'insights.disclaimer.body': 'پیش‌بینی‌های دشتان بر پایهٔ محاسبات بیولوژیک و تقویمی است. از این ابزار نباید به عنوان روشی قطعی برای پیشگیری از بارداری استفاده شود؛ چرا که زمان دقیق تخمک‌گذاری تحت تأثیر عوامل محیطی و داخلی متغیر است.',
  'app.shell.loading': 'در حال بارگذاری…',
  'app.alert.pushRelayFailed': 'اعلان پس‌زمینه سرور فعال نشد؛ می‌تونی دستی از تنظیمات روشنش کنی.',
  'app.banner.storageUnavailable': 'ذخیره‌سازی روی این گوشی در دسترس نیست — اطلاعات فقط تا زمانی که این صفحه باز است می‌مانند.',
  'app.banner.storageCleared': 'مرورگر اطلاعات ذخیره‌شدهٔ برنامه را روی این گوشی پاک کرده است. این اشکال از تو نیست. اگر فایل پشتیبان داری، از بخش «داده‌ها» بازیابی کن.',
  'app.ping.profileUpdated': 'پروفایلت به‌روزرسانی شد.',
  'app.ping.profileWelcome': 'خوش آمدی! اولین پیش‌بینی سیکل تو آماده است.',
  'app.ping.profileWelcomeNoPeriod': 'خوش آمدی! هر وقت پریودت شروع شد، روز اولش رو ثبت کن.',
  'app.ping.profileWelcomePlain': 'خوش آمدی!',
  'app.banner.storageWarningDetailed': 'ذخیره‌سازی روی این گوشی در دسترس نیست — اطلاعات فقط تا زمانی که این صفحه باز است می‌مانند و با بستن یا رفرش از بین می‌روند. سعی کن از حالت مرور خصوصی خارج شوی یا فضای ذخیره‌سازی گوشی را خالی کنی.',
  'app.banner.storageRestored': 'اطلاعات تو از نسخهٔ پشتیبان روی همین گوشی بازیابی شد — مرورگر حافظهٔ اصلی برنامه را پاک کرده بود. برای اطمینان، یک نسخهٔ پشتیبان از بخش «داده‌ها» بگیر.',
  // Added 2026-09-05 (mirror-health banner). Two constraints on any rewrite, both semantic:
  // (1) it must NOT say her entries aren't being saved — they are; that sentence belongs to
  //     'app.banner.storageWarningDetailed' and must keep meaning only that.
  // (2) it must name the action (export a backup / free space), because unlike the two alerts
  //     above there is something she can actually do that helps.
  'app.banner.storageBackupAtRisk': 'اطلاعاتت ذخیره می‌شود، اما نسخهٔ پشتیبانِ روی خودِ گوشی دیگر به‌روز نمی‌شود چون حافظهٔ مرورگر پر شده است. یک نسخهٔ پشتیبان از بخش «داده‌ها» بگیر و کمی فضای گوشی را خالی کن.',
  'app.banner.persistWarning': 'مرورگر قول نداده که اطلاعات دشتان را نگه دارد. برای اینکه چیزی از دست نرود، از بخش «داده‌ها» یک نسخهٔ پشتیبان بگیر.',
  'app.banner.close': 'بستن این پیام',
  'app.nav.notifsAria': 'اعلان‌ها',
  'app.nav.notifsUnreadAria': 'اعلان‌ها ({count} خوانده‌نشده)',
  'app.nav.settingsAria': 'تنظیمات',
  'app.nav.quickLockAria': 'قفل فوری',
  'app.nav.quickLockTitle': 'قفل فوری',
  'app.nav.mainAria': 'ناوبری اصلی',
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
  'twin.action.walk20.desc': 'یه پیاده‌روی با سرعت دلخواه — توی محله یا پارک.',
  'twin.action.walk20.why': 'حرکت ملایم گردش خون رو بهتر می‌کنه و حالت رو عوض می‌کنه.',
  'twin.action.iron.title': 'غذاهای غنی از آهن',
  'twin.action.iron.desc': 'عدس، اسفناج، گوشت قرمز، یا تخم‌مرغ.',
  'twin.action.iron.why': 'آهن غذا به جبران آهنی که با خونریزی پریود از دست می‌ره کمک می‌کنه.',
  'twin.action.magnesium.title': 'منیزیم طبیعی',
  'twin.action.magnesium.desc': 'شکلات تلخ، بادام، آووکادو، یا موز.',
  'twin.action.magnesium.why': 'منیزیم برای کار عضلات و اعصاب لازمه و ممکنه به شل شدن عضلات و خواب بهتر کمک کنه.',
  'twin.action.hydrationGoal.title': 'هدف آب امروز',
  'twin.action.hydrationGoal.desc': 'سعی کن امروز ۸ لیوان آب بنوشی.',
  'twin.action.hydrationGoal.why': 'آب‌رسانی کافی پایهٔ عملکرد خوب بدنه.',
  'twin.action.omega3.title': 'امگا-۳',
  'twin.action.omega3.desc': 'ماهی، گردو، یا تخم‌کتان به غذات اضافه کن.',
  'twin.action.omega3.why': 'امگا-۳ به سلامت قلب و مغز کمک می‌کنه.',
  'twin.action.fiber.title': 'فیبر بیشتر',
  'twin.action.fiber.desc': 'میوه، سبزیجات، یا حبوبات به وعده‌ات اضافه کن.',
  'twin.action.fiber.why': 'فیبر گوارش رو بهتر می‌کنه و انرژیت رو پایدارتر نگه می‌داره.',
  'twin.action.anti_inflammatory.title': 'غذای ضدالتهاب',
  'twin.action.anti_inflammatory.desc': 'زردچوبه، زنجبیل، یا چای سبز.',
  'twin.action.anti_inflammatory.why': 'غذاهای ضدالتهاب به بدن در دوره‌های پرفشار کمک می‌کنن.',
  'twin.action.vitaminC.title': 'ویتامین C',
  'twin.action.vitaminC.desc': 'پرتقال، کیوی، فلفل دلمه‌ای، یا توت‌فرنگی.',
  'twin.action.vitaminC.why': 'ویتامین C به سیستم ایمنی و جذب آهن کمک می‌کنه.',
  'twin.action.calcium.title': 'کلسیم',
  'twin.action.calcium.desc': 'شیر، ماست، پنیر، یا سبزیجات برگ‌سبز.',
  'twin.action.calcium.why': 'کلسیم پایهٔ سلامت استخوان‌ها و دندان‌هاست.',
  'twin.action.windDown.title': 'آماده‌سازی برای خواب',
  'twin.action.windDown.desc': '۳۰ دقیقه قبل از خواب، صفحه نمایش رو کنار بذار.',
  'twin.action.windDown.why': 'کاهش نور آبی به بدنت کمک می‌کنه آماده خواب بشه.',
  'twin.action.screenReduce.title': 'کاهش صفحه نمایش',
  'twin.action.screenReduce.desc': 'امشب یه ساعت زودتر گوشی رو کنار بذار.',
  'twin.action.screenReduce.why': 'مغزت برای استراحت واقعی به فاصله از صفحه نمایش نیاز داره.',
  'twin.action.sleepTiming.title': 'ثبات ساعت خواب',
  'twin.action.sleepTiming.desc': 'سعی کن هر شب همون ساعت بخوابی.',
  'twin.action.sleepTiming.why': 'ثبات ساعت خواب کیفیت خوابت رو خیلی بهتر می‌کنه.',
  'twin.action.powerNap.title': 'چرت کوتاه',
  'twin.action.powerNap.desc': '۱۵ تا ۲۰ دقیقه چشم‌هات رو ببند.',
  'twin.action.powerNap.why': 'یه چرت کوتاه انرژی بعدازظهرت رو برمی‌گردونه.',
  'twin.action.sleepEnvironment.title': 'محیط خواب',
  'twin.action.sleepEnvironment.desc': 'اتاق رو تاریک، خنک و ساکت کن.',
  'twin.action.sleepEnvironment.why': 'محیط مناسب کلید خواب عمیقه.',
  // New micro-habit candidates (Digital Twin plan Section 4, 2026-09-21). Drafted in Persian
  // directly (not translated from English), same register as the existing cultural_* set.
  // UNREVIEWED — see the clinical-copy review list.
  'twin.action.crampHeatBreath.title': 'گرمای موضعی + تنفس شمارشی',
  'twin.action.crampHeatBreath.desc': 'کیسه آب گرم رو روی شکمت بذار و همزمان ۴ ثانیه دم، ۶ ثانیه بازدم رو ۱۰ بار تکرار کن.',
  'twin.action.crampHeatBreath.why': 'گرما به شل شدن عضلات و جریان خون این ناحیه کمک می‌کنه و تنفس آهسته می‌تونه درد گرفتگی رو قابل‌تحمل‌تر کنه.',
  'twin.action.shoulderRoll.title': 'چرخش شونه، نشسته',
  'twin.action.shoulderRoll.desc': 'همین‌جا که نشستی، ۱۰ بار شونه‌هاتو به آرومی به عقب بچرخون.',
  'twin.action.shoulderRoll.why': 'نشستن طولانی عضلات شونه و گردن رو منقبض می‌کنه؛ این حرکت کوتاه گردش خون رو برمی‌گردونه.',
  'twin.action.bedtimeShift.title': 'امشب ۳۰ دقیقه زودتر بخواب',
  'twin.action.bedtimeShift.desc': 'امشب چراغ‌ها رو ۳۰ دقیقه زودتر از معمول خاموش کن و برو رختخواب.',
  'twin.action.bedtimeShift.why': 'برای بعضی‌ها خواب در روزهای قبل از پریود سبک‌تر و ناآروم‌تر می‌شه؛ زودتر به رختخواب رفتن می‌تونه کمی از این کمبود رو جبران کنه.',
  'twin.action.pelvicQuickTap.title': 'یک لمس کوتاه کف لگن',
  'twin.action.pelvicQuickTap.desc': 'یه بار عضلات کف لگنتو ۵ ثانیه منقبض کن و رها کن — همین‌جا، بدون نیاز به خلوت.',
  'twin.action.pelvicQuickTap.why': 'تمرین کوتاه و مکرر کف لگن رو در طول روز فعال نگه می‌داره، بدون نیاز به زمان یا خلوت جداگانه.',
  'twin.action.breathing.title': 'تنفس آرام',
  'twin.action.breathing.desc': '۵ دقیقه نفس عمیق — ۴ ثانیه دم، ۴ ثانیه بازدم.',
  'twin.action.breathing.why': 'تنفس آگاهانه سیستم عصبیت رو آروم می‌کنه.',
  'twin.action.journaling.title': 'نوشتن آزاد',
  'twin.action.journaling.desc': '۵ دقیقه هرچی توی ذهنته بنویس — بدون قضاوت.',
  'twin.action.journaling.why': 'نوشتن به پردازش احساسات و کاهش استرس کمک می‌کنه.',
  'twin.action.nature.title': 'وقت در طبیعت',
  'twin.action.nature.desc': 'حتی ۱۰ دقیقه توی پارک یا حیاط.',
  'twin.action.nature.why': 'طبیعت سطح استرس رو کاهش و تمرکز رو افزایش می‌ده.',
  'twin.action.socialConnect.title': 'ارتباط اجتماعی',
  'twin.action.socialConnect.desc': 'با یه دوست یا عزیز صحبت کن — حتی یه پیام کوتاه.',
  'twin.action.socialConnect.why': 'ارتباط انسانی یکی از مهم‌ترین عوامل سلامت بلندمدته.',
  'twin.action.digitalDetox.title': 'دیجیتال دتاکس',
  'twin.action.digitalDetox.desc': 'یه ساعت بدون گوشی و شبکه‌های اجتماعی.',
  'twin.action.digitalDetox.why': 'فاصله از دنیای دیجیتال به ذهنت فضای تنفس می‌ده.',
  'twin.action.herbalTea.title': 'دمنوش گیاهی',
  'twin.action.herbalTea.desc': 'بابونه، نعناع، یا زنجبیل.',
  'twin.action.herbalTea.why': 'دمنوش گرم هم آب‌رسانی می‌کنه و هم آرامشبخشه.',
  'twin.action.electrolytes.title': 'الکترولیت',
  'twin.action.electrolytes.desc': 'آب + کمی نمک و لیمو، یا آب نارگیل.',
  'twin.action.electrolytes.why': 'الکترولیت‌ها به تعادل مایعات بدنت کمک می‌کنن.',
  'twin.action.waterTrack.title': 'ردیابی آب',
  'twin.action.waterTrack.desc': 'هر بار آب خوردی، یادداشت کن.',
  'twin.action.waterTrack.why': 'آگاهی از مصرف آب اولین قدم بهبوده.',

  // --- Insights ---
  'insights.perimenopause.title': 'الگوی احتمالی گذار به یائسگی',
  'insights.perimenopause.early': 'در چرخه‌های اخیرت، هم طول سیکل‌هایت نوسان محسوس و مکرری بین سیکل‌های پی‌درپی داشته و هم گرگرفتگی‌ای ثبت کرده‌ای که به فاز خاصی از چرخه محدود نیست. این ترکیب می‌تواند یکی از نشانه‌های اولیهٔ دورهٔ پیرایائسگی (گذار به یائسگی) باشد، اما دلایل دیگری هم می‌توانند همین الگو را ایجاد کنند.',
  'insights.perimenopause.late': 'در دو بازهٔ پی‌درپی، بیش از ۶۰ روز بدون پریود سپری شده. این می‌تواند یکی از نشانه‌های دیرتر همین گذار باشد، اما دلایل دیگری هم می‌توانند این وضعیت را ایجاد کنند.',
  'insights.perimenopause.disclaimer': 'این یک تشخیص نیست؛ اگر می‌خواهی، می‌توانی این موضوع را با پزشک یا مامای خودت مطرح کنی، یا از بخش تنظیمات، گزینهٔ «پیرایائسگی» را فعال کنی تا توضیحات مرتبط‌تری در برنامه ببینی.',
  'insights.action.dismiss': 'تأیید و بستن',
  'insights.pbac.title': 'شدت خونریزی (PBAC)',
  'insights.pbac.latestScore': 'امتیاز آخرین پریود: {score}',
  'insights.pbac.noChange': 'بدون تغییر نسبت به قبلی',
  'insights.pbac.increase': '{delta}+ نسبت به قبلی',
  'insights.pbac.decrease': '{delta} نسبت به قبلی',
  'insights.pbac.menorrhagiaSignal': 'این چک‌لیست استاندارد پزشکی (Higham/PBAC)، امتیاز ۱۰۰ یا بیشتر رو معمولاً به‌عنوان نشانه‌ای قابل‌بررسی برای خونریزی سنگین قاعدگی (HMB) در نظر می‌گیره. این لزوماً به معنای وجود مشکل نیست، اما بد نیست در مراجعهٔ بعدی به پزشکت مطرحش کنی.',
  'insights.pbac.normalSignal': 'این عدد پایین‌تر از آستانهٔ مرجع این چک‌لیست برای خونریزی سنگین قاعدگی (HMB) است.',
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
  'insights.pbac.qualityOfLife': 'یک نکتهٔ مهم: تعریف امروزیِ «خونریزی سنگین» فقط بر اساس حجم نیست. اگه خونریزی جلوی کار، درس یا زندگی روزمره‌ات رو می‌گیره، مجبورت می‌کنه خونه بمونی، یا با خستگی و سرگیجهٔ زیاد همراهه، همین به‌تنهایی ارزش مطرح کردن با پزشک رو داره — حتی اگه این عدد پایین‌تر از آستانه باشه.',
  'insights.pbac.screenerLink': 'پرسش‌نامهٔ خونریزی سنگین',
  'insights.mrs.title': 'پرسشنامهٔ علائم یائسگی (MRS)',
  'insights.mrs.latestAssessment': 'آخرین ارزیابی ({date}): نمرهٔ کل {total} از ۴۴',
  'insights.mrs.noChange': ' — بدون تغییر نسبت به ارزیابی قبلی',
  'insights.mrs.increase': ' — {delta}+ نسبت به ارزیابی قبلی',
  'insights.mrs.decrease': ' — {delta} نسبت به ارزیابی قبلی',
  'insights.mrs.viewInSettings': 'مشاهده در تنظیمات ←',
  'insights.ovulation.title': 'تحلیل الگوی چرخه‌های اخیر',
  'insights.ovulation.anovulatory': 'دمای پایهٔ بدن تنها یک نشانهٔ غیرمستقیم از تخمک‌گذاری است و به‌تنهایی نمی‌تواند وقوع یا نبودِ آن را قطعی کند. در چند چرخهٔ اخیر، با وجود ثبت منظمِ دما، جهش حرارتیِ واضحی دیده نشده است. این اتفاق ممکن است گاهی برای هر کسی پیش بیاید و اغلب نگران‌کننده نیست. اگر این الگو تکرار شد و برایت مهم بود، می‌توانی آن را با پزشک یا مامای خود در میان بگذاری؛ یک آزمایش خونِ پروژسترون در اواسط فاز لوتئال (حدود یک هفته پیش از پریودِ مورد انتظار) می‌تواند تخمک‌گذاری را دقیق‌تر بررسی کند.',
  'insights.ovulation.shortLuteal': 'در چند چرخهٔ اخیر با جهش حرارتیِ تأییدشده، فاصلهٔ بین تخمک‌گذاری تا شروع پریود کوتاه‌تر از حد معمول محاسبه شده (میانگین {avg} روز). دمای پایه یک تخمینِ غیرمستقیم است و طولِ دقیقِ فاز لوتئال را قطعی نمی‌کند. این در برخی چرخه‌ها طبیعی است، اما اگر تکرار شد و برایت مهم بود، می‌توانی آن را با پزشک یا مامای خود در میان بگذاری؛ اندازه‌گیریِ پروژسترون در اواسط فاز لوتئال می‌تواند این موضوع را دقیق‌تر بررسی کند.',
  'insights.ovulation.veryShortHighphase': 'در چند چرخهٔ اخیر، با وجود ثبت منظمِ دما و تأیید جهش حرارتی، فاز حرارتیِ بالا (پس از تخمک‌گذاری) به‌طور غیرمعمول کوتاه محاسبه شده است. دمای پایه یک نشانهٔ غیرمستقیم است و به‌تنهایی این را قطعی نمی‌کند؛ چنین الگویی گاهی ناشی از خطای اندازه‌گیریِ دماست، نه لزوماً یک فاز لوتئالِ واقعاً کوتاه. اگر این وضعیت تکرار شد و برایت مهم بود، یک آزمایش خونِ پروژسترون در اواسط فاز لوتئال می‌تواند نشان دهد که آیا این کوتاهی واقعی است.',
  'insights.fullAnalysis.title': 'تحلیل کامل سیکل',
  'insights.analysis.backAria': 'بازگشت',
  'insights.analysis.shortestUnit': 'روز · کوتاه‌ترین',
  'insights.analysis.averageUnit': 'روز · میانگین',
  'insights.analysis.longestUnit': 'روز · بلندترین',
  'insights.analysis.intensityAria': 'میانگین شدت خونریزی در هر روز قاعدگی',
  'insights.analysis.energyTitle': 'انرژی',
  'insights.analysis.energyAria': 'میانگین انرژی ثبت‌شده در هر روز سیکل',
  'insights.analysis.topSymptomsTitle': 'بیشترین علائم ثبت‌شده',
  'insights.bbtChart.title': 'نمودار دمای پایه (BBT)',
  'insights.bbtChart.cycleStart': 'سیکل با شروع {date}',
  'insights.bbtChart.shiftConfirmedClear': 'سیگنال واضح',
  'insights.bbtChart.shiftConfirmedWeak': 'سیگنال ضعیف',
  'insights.bbtChart.shiftConfirmedNote': 'جهش حرارتی تأیید شد ({strength}). خط‌چین افقی «خط پوشش» و خط عمودی نشان‌دهندهٔ تخمک‌گذاری تخمینی است. دایره‌های توخالی (×) معرف روزهای مخدوش‌کننده‌ای هستند که از محاسبات حذف شده‌اند.',
  'insights.bbtChart.shiftPendingNote': 'هنوز جهش حرارتی پایداری در این سیکل مشاهده نشده است. منحنی تغییرات دما را دنبال کن؛ ثبت سه دمای متوالی بالاتر از خط پوشش، نشان‌دهندهٔ احتمال تخمک‌گذاری است.',
  'insights.cycleTrends.priorOvulatorySummary': 'در {prior} سیکل اخیر، {ovulatory} بار تخمک‌گذاری با جهش حرارتی تایید شده.',

  // Insights — hero, cycle header & summary (unextracted pass)
  'insights.hero.title': 'چرخهٔ تو',
  'insights.hero.periodLengthLabel': 'طول قاعدگی',
  'insights.hero.cycleLengthLabel': 'طول سیکل',
  'insights.hero.daysUnit': '{count} روز',
  'insights.legend.fertile': 'باروری',
  'insights.legend.fertileOpen': 'باروری تأییدنشده',
  'insights.legend.today': 'امروز',
  'insights.legend.period': 'پریود',
  'insights.summary.title': 'خلاصهٔ چرخه',
  'insights.summary.periodIntensityLabel': 'شدت قاعدگی',
  'insights.summary.pmsWindowLabel': 'بازهٔ PMS',
  'insights.summary.ovDayLabel': 'روز تخمک‌گذاری',
  'insights.summary.ovDayVal': 'روز {day}',
  'insights.summary.ovDayUnknown': 'نامشخص',
  'insights.summary.ovDayApprox': 'حدود روز {day}',
  'insights.summary.lutealPhaseLabel': 'فاز لوتئال',

  // Insights — flow level labels
  'insights.flow.spotting': 'لکه‌بینی',
  'insights.flow.light': 'خفیف',
  'insights.flow.medium': 'متوسط',
  'insights.flow.heavy': 'شدید',

  // Insights — confidence badge, explainer & reasons
  'insights.confidence.badge': '{confidence}٪ اطمینان',
  'insights.confidence.whatIsTitle': '«اطمینان» یعنی چی؟',
  'insights.confidence.whatIsBody': 'این درصد نشون می‌ده پیش‌بینی فاز و روزهای پیش‌رو چقدر قابل‌اعتماده — یک برآورد آماریه بر پایهٔ داده‌های ثبت‌شدهٔ خودت، نه تشخیص پزشکی.',
  'insights.confidence.strictNote': 'این معیار رو عمداً بسیار سختگیرانه تعیین کردیم: ترجیح می‌دیم به‌جای نشون دادن عددی امیدوارکننده‌تر از واقعیت، محافظه‌کارانه گزارشش کنیم — یعنی حتی وقتی داده‌هات خوبن، این عدد راحت به سطح خیلی بالا نمی‌رسه.',
  'insights.confidence.bbtTip': 'مطمئن‌ترین راه برای بالا بردنش، ثبت منظم دمای پایهٔ بدن (BBT) هر روز صبحه — تا وقتی جهش دمایی تخمک‌گذاری تأیید نشه، این عدد در سطح پایین‌تری می‌مونه.',
  'insights.confidence.hormonal': 'چون در حال استفاده از روش پیشگیری هورمونی هستی، تخمک‌گذاری واقعی رصد نمی‌شه و پیش‌بینی صرفاً بر پایهٔ تقویمه — به همین دلیل این عدد در همین سطح می‌مونه و بیشتر نمی‌شه.',
  'insights.confidence.contraStopped': 'چون به‌تازگی پیشگیری هورمونی رو متوقف کردی، بدنت هنوز در مسیر بازگشت به ریتم طبیعیه و تخمک‌گذاری واقعی این چرخه هنوز تأیید نشده — به همین دلیل این عدد فعلاً محتاطانه‌س. به محض ثبت یک جهش دمایی واقعی، این عدد دیگه محدود نمی‌مونه.',
  'insights.confidence.emergency': 'چون به‌تازگی قرص اورژانسی مصرف کردی، ممکنه تخمک‌گذاری این چرخه چند روز دیرتر از معمول اتفاق بیفته و هنوز تأیید نشده — به همین دلیل این عدد فعلاً محتاطانه‌س. به محض ثبت یک جهش دمایی واقعی، این عدد دیگه محدود نمی‌مونه.',
  'insights.confidence.missedDose': 'چون به‌تازگی یه دوز از روش پیشگیریت رو فراموش کردی، ممکنه این روش فعلاً کمتر از همیشه ازت محافظت کنه و تخمک‌گذاری این چرخه هم هنوز تأیید نشده — به همین دلیل این عدد فعلاً محتاطانه‌ست. به محض ثبت یک جهش دمایی واقعی، این عدد دیگه محدود نمی‌مونه.',
  'insights.confidence.depoOverdue': 'چون بیش از ۱۵ هفته از تاریخ آخرین تزریقت گذشته، ممکنه این روش فعلاً کمتر از همیشه ازت محافظت کنه و تخمک‌گذاری این چرخه هم هنوز تأیید نشده — به همین دلیل این عدد فعلاً محتاطانه‌ست. به محض ثبت یک جهش دمایی واقعی، این عدد دیگه محدود نمی‌مونه.',
  'insights.confidence.bbtShift': 'دمای پایهٔ بدن (BBT) تو یک جهش حرارتی واضح رو در این چرخه نشون داده که تخمک‌گذاری رو تأیید می‌کنه؛ به همین خاطر این پیش‌بینی در بالاترین سطح اطمینانه.',
  'insights.confidence.irregular': 'چون طول چرخه‌های اخیرت نوسان زیادی داشته و هنوز نشونهٔ زیستی تأییدشده‌ای از تخمک‌گذاری (مثل جهش دمایی) ثبت نشده، این عدد پایینه — این یعنی داده کافی برای پیش‌بینی دقیق فاصله وجود نداره، نه اینکه لزوماً مشکلی هست.',
  'insights.confidence.default': 'این عدد بر اساس تعداد چرخه‌های ثبت‌شده و میزان یکنواختی طولشون محاسبه شده؛ هرچه سابقهٔ بیشتر و منظم‌تری ثبت کنی، دقیق‌تر می‌شه.',
  'insights.confidence.pastPeriods.hint': 'اگه یادت هست پریودهای قبلیت کِی شروع شدن، توی تقویم روی روز اولشون بزن و خونریزی رو ثبت کن.',
  'insights.confidence.pastPeriods.action': 'ثبت پریودهای قبلی',

  // Insights — stat reasoning rows
  'insights.accuracy.title': 'پیش‌بینی‌هایم به‌طور میانگین {days} روز خطا داشته',
  'insights.accuracy.sub': 'از {count} سیکل اخیر، {tight} بار تا ۲ روز دقیق بوده‌ام.',
  'insights.accuracy.learningTitle': 'هنوز دارم سیکلت را یاد می‌گیرم',
  'insights.accuracy.learningSub': 'بعد از چند سیکل می‌توانم بگویم پیش‌بینی‌هایم چقدر دقیق بوده‌اند.',
  'insights.accuracy.unreliableTitle': 'فعلاً تاریخ دقیقی نشان نمی‌دهم',
  'insights.accuracy.unreliableSub': 'پیش‌بینی‌های من برای تو به‌طور میانگین {days} روز خطا داشته‌اند؛ تا وقتی دقیق‌تر نشده‌ام، بازهٔ واقعی سیکل‌هایت را نشان می‌دهم.',
  // The anchored pair: shown when ovulation is confirmed, where the interval figure is NOT this
  // prediction's error. Names the estimator, states what the number measures, claims no accuracy.
  'insights.accuracy.anchoredTitle': 'این سیکل از تخمک‌گذاری تأییدشده پیش‌بینی می‌شود',
  'insights.accuracy.anchoredSub': 'وقتی تخمک‌گذاری تأیید شده باشد، پیش‌بینی از همان تاریخ محاسبه می‌شود، نه از میانگین طول سیکل‌هایت. طول سیکل‌هایت به‌طور میانگین {days} روز نوسان داشته است.',

  // Insights — empty state & toggles
  'insights.empty.eyebrow': 'تحلیل',
  'insights.empty.body': 'تحلیل سیکل تو پس از ثبت حداقل ۲ دوره، در این بخش نمایش داده می‌شود.',
  'insights.empty.goToCalendar': 'رفتن به تقویم ←',
  'insights.action.less': 'کمتر',
  'insights.action.more': 'بیشتر',
  'insights.annualReports.viewYearAria': 'نمایش گزارش سال {year}',

  // Insights — pattern nudge cards
  'insights.hotFlash.title': 'الگوی گرگرفتگی',
  'insights.hotFlash.perimenopause': 'تجربهٔ گرگرفتگی که به فاز خاصی از چرخه محدود نباشد، در دوران پیرایائسگی (گذار به یائسگی) شایع و طبیعی است و لزوماً نشانهٔ نگران‌کننده‌ای نیست. با این حال، اگر برایت آزاردهنده است یا مکرر تکرار می‌شود، مطرح‌کردنش با پزشک می‌تواند به بررسی راهکارهای مدیریت علائم کمک کند.',
  'insights.hotFlash.general': 'گرگرفتگیِ ناگهانی پیش از قاعدگی شایع است؛ اما اگر به فاز خاصی از چرخه محدود نیست، ارزش دارد در مراجعهٔ بعدی به پزشک مطرحش کنی. این لزوماً به معنای مشکل نیست، ولی اطلاعات مفیدی به پزشک می‌دهد.',
  'insights.spotting.title': 'الگوی لکه‌بینیِ پیش از پریود',
  'insights.spotting.body': 'تو چند سیکل اخیر، قبل از شروع پریودت چند روز لکه‌بینیِ سبک ثبت کرده‌ای که دشتان آن را جدا از خودِ پریود در نظر گرفته. این وضعیت شایع است و همیشه نشانهٔ مشکلی نیست. در یک مطالعه روی زنانی که برای ناباروری بررسی می‌شدند (Heitmann و همکاران، ۲۰۱۴)، تکرار این الگو با اندومتریوز مرتبط بوده؛ این یافته در زنان به‌طور کلی تأیید نشده است. اگر این الگو ادامه داشت و برایت مهم بود، می‌توانی آن را در مراجعهٔ بعدی با پزشک یا مامای خود مطرح کنی.',
  'insights.postcoital.body': 'تو {count} نوبت جدا، روزِ رابطه یا روز بعدش خونریزی یا لکه‌بینی ثبت کرده‌ای که پریود نبوده. یک بار ممکن است بی‌اهمیت باشد، اما وقتی تکرار می‌شود ارزش دارد به پزشک بگویی تا دهانهٔ رحم را معاینه کند و در صورت لزوم آزمایش عفونت بدهد. اگر خواستی این مورد در خلاصهٔ پزشک هم بیاید، گزینهٔ «فعالیت جنسی» را در گزارش روشن کن.',
  'insights.offPeriodPain.body': 'در {months} ماه از شش ماه گذشته، در روزهایی که پریود نبودی و نزدیکش هم نبود، درد لگن ثبت کرده‌ای. دردِ لگنی که ماه‌ها ادامه دارد و به پریود ربطی ندارد خودش یک مشکل واقعی و قابل‌درمان است، نه چیزی که باید تحملش کنی — ارزش دارد با پزشک در میان بگذاری.',
  'insights.offPeriodPain.bodyAll': 'در هر شش ماه گذشته، در روزهایی که پریود نبودی و نزدیکش هم نبود، درد لگن ثبت کرده‌ای. دردِ لگنی که ماه‌ها ادامه دارد و به پریود ربطی ندارد خودش یک مشکل واقعی و قابل‌درمان است، نه چیزی که باید تحملش کنی — ارزش دارد با پزشک در میان بگذاری.',
  'insights.offPeriodPain.title': 'درد لگن در روزهای غیر از پریود',
  'insights.fertilityHelp.partners': 'بررسی باید برای هر دو نفر باشد، از جمله آزمایش مایع منی: تقریباً در نیمی از زوج‌ها عامل مردانه هم نقش دارد. این زمان از روزی حساب شده که حالت «بارداری» را در دشتان روشن کردی، نه لزوماً از روزی که اقدام را شروع کردی.',
  'insights.fertilityHelp.irregular': 'پریودهایت نامنظم است یا مدتی قطع شده. وقتی تخمک‌گذاری نامنظم است، راهنماهای پزشکی توصیه می‌کنند برای باردار شدن منتظر یک سال نمانی و زودتر به پزشک مراجعه کنی — دلیل‌هایش اغلب قابل‌درمان است.',
  'insights.fertilityHelp.irregularOverdue': 'پریودهایت نامنظم است و حدود {months} ماه است که حالت «بارداری» را روشن کرده‌ای — بیشتر از یک سال. وقتی تخمک‌گذاری نامنظم است، راهنماهای پزشکی مراجعه را حتی زودتر از یک سال توصیه می‌کنند؛ پس بیشتر منتظر نمان و همین حالا برای بررسی به پزشک مراجعه کن — دلیل‌هایش اغلب قابل‌درمان است.',
  'insights.fertilityHelp.time': 'حدود {months} ماه است که حالت «بارداری» را روشن کرده‌ای. راهنماهای پزشکی می‌گویند اگر زیر ۳۵ سال هستی بعد از یک سال رابطهٔ منظم بدون پیشگیری، و اگر ۳۵ سال یا بیشتر داری بعد از شش ماه، به پزشک مراجعه کن — و زودتر اگر بالای ۴۰ سال هستی یا مشکلی مثل اندومتریوز یا عفونت لگنی داشته‌ای.',
  'insights.fertilityHelp.title': 'کِی برای باردار شدن کمک بگیری',
  'insights.postcoital.title': 'خونریزی بعد از رابطه',
  'insights.vaginal.title': 'الگوی علائم واژینال',
  'insights.vaginal.postMenstrual': 'تو {count} سیکل اخیر، این علامت بیشتر توی روزهای بعد از تموم شدن پریودت ثبت شده تا بقیهٔ روزهای سیکل. خونِ قاعدگی از محیط طبیعیِ این ناحیه قلیایی‌تره و در روزهای پریود تعادلش رو موقتاً به هم می‌زنه؛ برگشتن این تعادل ممکنه تا چند روز بعد از پریود هم طول بکشه، برای همین این بازه برای بعضی افراد حساس‌تره. این یافته تشخیص نیست — فقط یه الگوی زمانیه، ولی چون زمانِ تکرار برای بررسی بالینی اطلاعات مفیدی می‌ده، ارزش داره توی مراجعهٔ بعدی به پزشک یا ماما مطرحش کنی.',
  'insights.vaginal.premenstrual': 'تو {count} سیکل اخیر، این علامت بیشتر توی روزهای پیش از شروع پریودت ثبت شده. این یه الگوی زمانیه، نه تشخیص؛ اما اینکه هر ماه سر یه بازهٔ مشخص برمی‌گرده، دقیقاً همون چیزیه که ارزش داره به پزشکت بگی — چون تشخیصش به معاینه و نمونه‌گیری در همون روزهای علامت‌دار بستگی داره، نه به حدس زدن از روی علائم.',
  'insights.vaginal.noCycleAnchor': 'تو {count} ماه اخیر این علامت رو ثبت کرده‌ای. چون توی این دوره پیش‌بینی سیکلت متوقفه، دشتان نمی‌تونه بگه این علامت به فاز خاصی از سیکل گره خورده یا نه. بعد از زایمان و در دوران شیردهی، افت استروژن می‌تونه باعث خشکی و حساس‌تر شدن این ناحیه بشه، و توی بارداری هم ترشحات و حساسیت این ناحیه معمولاً تغییر می‌کنه؛ در هر دو حالت راه‌های مدیریت مؤثری هست، پس ارزش داره با پزشک یا ماما مطرحش کنی.',
  'insights.vaginal.persistent': 'تو {count} سیکل اخیر، این علامت به بازهٔ خاصی از سیکلت محدود نبوده و توی همهٔ فازها ثبت شده. وقتی یه علامت به سیکل گره نخورده باشه، معمولاً دنبال دلایلی می‌گردن که خودشون دوره‌ای نیستن — از حساسیت تماسی به پد، تامپون، شویندهٔ معطر یا لباس زیر گرفته تا وضعیت‌هایی که سطح استروژن رو پایین نگه می‌دارن (مثل بعضی روش‌های هورمونی، شیردهی یا گذار به یائسگی). اگه ادامه داشت، بررسی توسط پزشک منطقی‌تر از خوددرمانیه.',
  'insights.vaginal.dryMucusContext': 'توی بعضی از این روزها ترشحاتت رو هم «خشک» ثبت کرده‌ای؛ این جزئیات رو موقع صحبت با پزشک همراه خودت ببر.',
  'insights.vaginal.visitPrepTip': 'اگه برای این موضوع وقت دکتر گرفتی، از حدود ۴۸ ساعت قبل از ویزیت کرم یا شیاف واژینال استفاده نکن و داخل واژن رو نشور (دوش واژینال)، مگه اینکه پزشکت چیز دیگه‌ای گفته باشه — این‌ها می‌تونن نتیجهٔ معاینه و نمونه رو تغییر بدن.',

  // Help Guide & Screen Walkthroughs (Blu-style contextual help & interactive spotlight)
  'helpGuide.header.helpBtnAria': 'راهنمای کار با این بخش',
  'helpGuide.header.helpBtnTitle': 'راهنمای این صفحه',
  'helpGuide.modal.ariaLabel': 'راهنمای بخش‌های برنامه دشتان',
  'helpGuide.modal.closeAriaLabel': 'بستن راهنما',
  'helpGuide.modal.screenSwitcherAriaLabel': 'انتخاب صفحه برای مشاهده راهنما',
  'helpGuide.modal.stepBadge': 'قابلیت {step} از {total}',
  'helpGuide.modal.replayAriaLabel': 'پخش مجدد راهنمای این بخش از ابتدا',
  'helpGuide.modal.replayWalkthrough': 'مشاهدهٔ تور از ابتدا',
  'helpGuide.modal.tipLabel': 'نکتهٔ کاربردی',
  // Glyphs the help drawer and the tour card draw inline, as keys so the native apps draw the same characters.
  'helpGuide.modal.closeGlyph': '×',
  'helpGuide.tip.bulbGlyph': '💡',
  'helpGuide.modal.stepIndicatorAriaLabel': 'مراحل راهنما',
  'helpGuide.modal.stepDotAriaLabel': 'رفتن به گام {step} از {total}',
  'helpGuide.modal.prevButton': 'قبلی',
  'helpGuide.modal.nextButton': 'بعدی',
  'helpGuide.modal.finishButton': 'متوجه شدم',
  'helpGuide.tour.ariaLabel': 'تور تعاملی و نشانه‌گذاری صفحه',
  'helpGuide.tour.skipButton': 'رد شدن',
  'helpGuide.tour.openCatalog': 'فهرست همهٔ راهنماها',
  'helpGuide.tour.targetAria': 'بخش هایلایت‌شده: {title}',

  // Screens Walkthroughs
  'helpGuide.screens.calendar.title': 'تقویم و وضعیت چرخه',
  'helpGuide.screens.calendar.subtitle': 'ثبت روزانه، پیگیری فازها و پیش‌بینی‌ها',
  'helpGuide.screens.calendar.step1.title': 'وضعیت و پیش‌بینی فاز چرخه',
  'helpGuide.screens.calendar.step1.desc': 'نوار وضعیت بالای صفحه، فاز کنونی چرخه (پریود، فولیکولار، تخمک‌گذاری یا لوتئال) و تعداد روزهای باقی‌مانده تا پریود بعدی را نمایش می‌دهد.',
  'helpGuide.screens.calendar.step1.tip': 'اگر سیکل نامنظم داری، دشتان بعد از ثبت چند دورهٔ پشت سر هم نوسان‌ها را می‌بیند و به‌جای یک تاریخ، بازهٔ پیش‌بینی محتاطانه‌تری نشان می‌دهد.',
  'helpGuide.screens.calendar.step3.title': 'ویرایشگر کامل روز',
  'helpGuide.screens.calendar.step3.desc': 'با لمس هر روز در تقویم، فرم جامع باز می‌شود تا شدت خونریزی، علائم جسمی، رابطهٔ جنسی و یادداشت‌های شخصی آن روز را ثبت یا ویرایش کنی.',
  'helpGuide.screens.calendar.step3.tip': 'می‌توانی اطلاعات ماه‌های گذشته را نیز با ورق زدن تقویم به عقب، مرور یا ویرایش کنی.',
  'helpGuide.screens.calendar.step4.title': 'پنجرهٔ باروری و راهنمای رنگ‌ها',
  'helpGuide.screens.calendar.step4.desc': 'روزهای تقویم با رنگ‌های تفکیک‌شده مشخص می‌شوند: نارنجی برای پریود، بنفش و زیتونی برای پنجرهٔ باروری و تخمک‌گذاری، و آبی برای فاز PMS.',
  'helpGuide.screens.calendar.step4.tip': 'رنگ‌بندی تقویم متناسب با هدف انتخابی تو در پروفایل (بارداری، شناخت بدن یا پیشگیری) اولویت‌بندی می‌شود.',

  'helpGuide.screens.insights.title': 'تحلیل و بینش‌های چرخه',
  'helpGuide.screens.insights.subtitle': 'آمار دوره‌ها، نمودار BBT و الگوهای علائم',
  'helpGuide.screens.insights.step1.title': 'میانگین و پایداری دوره‌ها',
  'helpGuide.screens.insights.step1.desc': 'مشاهدهٔ طول متوسط چرخه‌ها، طول متوسط خونریزی و میزان پایداری یا نوسان دوره‌ها بر اساس سوابق واقعی ثبت‌شدهٔ خودت.',
  'helpGuide.screens.insights.step1.tip': 'ثبت حداقل ۳ دوره متوالی باعث می‌شود دقت میانگین‌ها و پیش‌بینی‌ها به اوج برسد.',
  'helpGuide.screens.insights.step2.title': 'الگوی علائم و فاز PMS',
  'helpGuide.screens.insights.step2.desc': 'دشتان علائم تکرارشوندهٔ تو را در فاز لوتئال (روزهای قبل از پریود) تحلیل کرده و الگوهای جسمی و خلقی را شفاف می‌سازد.',
  'helpGuide.screens.insights.step2.tip': 'آگاهی از الگوی خلقی به تو کمک می‌کند برنامه‌های پرفشار کاری را در روزهای حساس بهتر مدیریت کنی.',
  'helpGuide.screens.insights.step3.title': 'نمودار دمای پایهٔ بدن (BBT)',
  'helpGuide.screens.insights.step3.desc': 'رسم نمودار حرارتی روزانه و تشخیص جهش حرارتی طبق پروتکل علمی Sensiplan جهت تایید قطعی وقوع تخمک‌گذاری.',
  'helpGuide.screens.insights.step3.tip': 'خط پوشش (Coverline) پس از ثبت ۶ دمای متوالی معتبر، به شکل خودکار رسم می‌شود.',
  'helpGuide.screens.insights.step4.title': 'گزارش سالانه و تاریخچهٔ دوره‌ها',
  'helpGuide.screens.insights.step4.desc': 'نمای کلی از تغییرات دوره‌ها در طول سال، مناسب برای بررسی روندهای بلندمدت سلامتی هورمونی.',
  'helpGuide.screens.insights.step4.tip': 'این بخش در زمان ویزیت پزشک به عنوان تاریخچهٔ مستند و ساختاریافته کمک شایانی می‌کند.',

  'helpGuide.screens.games.title': 'استراحت و آرامش',
  'helpGuide.screens.games.subtitle': 'تمرین‌های تنفسی، صداهای آرام‌بخش و تمرکز',
  'helpGuide.screens.games.step1.title': 'راهنمای تنفس آرام‌بخش',
  'helpGuide.screens.games.step1.desc': 'الگوهای علمی تنفس عمیق (مانند ۴-۷-۸ و تنفس جعبه‌ای) برای کاهش انقباضات رحمی، تسکین دردهای قاعدگی و آرام‌سازی ضربان قلب.',
  'helpGuide.screens.games.step1.tip': 'انجام ۳ دقیقه تمرین تنفس در زمان گرفتگی عضلات یا پیش از خواب، اثر چشمگیری در آرامش جسمی دارد.',
  'helpGuide.screens.games.step2.title': 'محیط صوتی آرامش (Ambient)',
  'helpGuide.screens.games.step2.desc': 'صدای باران، موج دریا، نویز نرم و پیانو، در صفحهٔ «گوش بده»؛ صداهای محبوبت را با قلب نشان کن.',
  'helpGuide.screens.games.step2.tip': 'با رفتن به بخش‌های دیگرِ همین زبانه صدا قطع نمی‌شود. هر صدا بار اول یک‌بار دانلود و بعد بدون اینترنت پخش می‌شود.',
  'helpGuide.screens.games.step3.title': 'تمرین آرام‌سازی حسی (Grounding)',
  'helpGuide.screens.games.step3.desc': 'تکنیک حسی ۵-۴-۳-۲-۱ برای بازگرداندن توجه و مهار احساسات در زمان حملات اضطراب شدید یا نوسانات خلقی PMS.',
  'helpGuide.screens.games.step3.tip': 'در هر مرحله روی دیدن، لمس کردن، شنیدن، بو کردن و چشیدن نشانه‌های محیط اطرافت تمرکز کن.',
  'helpGuide.screens.games.step4.title': 'بازی‌های سبک ضد استرس',
  'helpGuide.screens.games.step4.desc': 'نقطه‌ها و دوز در برابر دشتان، بازی حافظهٔ کارت‌ها و «به خاطر بسپار» برای پرت کردن حواس از درد؛ و «مراقبت» برای آشنایی با مؤسسه‌های حامی زنان، کودکان، حیوانات و طبیعت و کمک مالی به آن‌ها.',
  'helpGuide.screens.games.step4.tip': 'هیچ‌کدام زمان‌دار نیست؛ هر وقت خواستی رهایش کن.',

  'helpGuide.screens.data.title': 'اطلاعات و پشتیبان‌گیری',
  'helpGuide.screens.data.subtitle': 'گزارش PDF، پشتیبان رمزشده، قفل امن و پرونده',
  'helpGuide.screens.data.step1.title': 'گزارش پزشکی قابل چاپ (PDF)',
  'helpGuide.screens.data.step1.desc': 'تولید گزارش ساختاریافته و استاندارد شامل سوابق دوره‌ها، میانگین‌ها، نمودارها و علائم برای ارائه به پزشک متخصص زنان.',
  'helpGuide.screens.data.step1.tip': 'می‌توانی قبل از ساخت خروجی، بخش‌های مدنظرت را در تنظیمات گزارش انتخاب کنی.',
  'helpGuide.screens.data.step2.title': 'پشتیبان‌گیری آفلاین و رمزنگاری‌شده',
  'helpGuide.screens.data.step2.desc': 'خروجی گرفتن از تمام اطلاعات برنامه در یک فایل رمزشده جهت انتقال امن به دستگاه دیگر بدون نیاز به اینترنت.',
  'helpGuide.screens.data.step2.tip': 'چون داده‌ها فقط روی گوشی خودت هستند، ذخیرهٔ منظم فایل پشتیبان از پاک شدن تصادفی اطلاعات جلوگیری می‌کند.',
  'helpGuide.screens.data.step3.title': 'قفل برنامه و رمز عبور',
  'helpGuide.screens.data.step3.desc': 'تنظیم رمز ۴ تا ۱۲ رقمی و رمز فریب (Decoy PIN)، تا اگر کسی گوشی‌ات را برداشت، اطلاعات خصوصی‌ات جلوی چشمش نباشد.',
  'helpGuide.screens.data.step3.tip': 'ورود با رمز فریب، تقویم و ثبت‌های پریود را نشان می‌دهد، اما یادداشت‌ها، اطلاعات رابطهٔ جنسی، فرم DRSP و توضیح درد را پنهان می‌کند.',
  'helpGuide.screens.data.step4.title': 'دفترچه پزشکان و آزمایش‌ها',
  'helpGuide.screens.data.step4.desc': 'دسترسی سریع به دفترچه مشخصات پزشکان، ژورنال ویزیت‌ها و تصاویر نتایج آزمایش‌های هورمونی و سونوگرافی.',
  'helpGuide.screens.data.step4.tip': 'تمام فایل‌های پیوست به صورت محلی در پایگاه دادهٔ داخلی دستگاه ذخیره می‌شوند.',

  'helpGuide.screens.doctor.title': 'پزشکان و ویزیت‌ها',
  'helpGuide.screens.doctor.subtitle': 'دفترچه تماس، ژورنال ویزیت‌ها و پیوست نسخه‌ها',
  'helpGuide.screens.doctor.step1.title': 'دفترچه پزشکان و ماماها',
  'helpGuide.screens.doctor.step1.desc': 'ثبت مشخصات پزشک معالج، شماره تماس، تخصص و آدرس مطب برای دسترسی سریع در مواقع لزوم.',
  'helpGuide.screens.doctor.step1.tip': 'با لمس دکمهٔ تماس، مستقیماً شمارهٔ مطب شماره‌گیری می‌شود.',
  'helpGuide.screens.doctor.step2.title': 'ژورنال ویزیت‌ها و مشاوره‌ها',
  'helpGuide.screens.doctor.step2.desc': 'ثبت تاریخ ویزیت، خلاصه دستورات و توصیه‌های پزشک به همراه امکان الصاق عکس نسخه یا دستور دارویی.',
  'helpGuide.screens.doctor.step2.tip': 'می‌توانی هر ویزیت را به پزشک مربوطه در دفترچه تماس خودت متصل کنی.',
  'helpGuide.screens.doctor.step3.title': 'ثبت مستقیم و سریع (+)',
  'helpGuide.screens.doctor.step3.desc': 'فرم‌های ثبت پزشک و ویزیت همیشه آماده هستند؛ کافیست فیلدها را پر کرده و دکمهٔ + بالای صفحه را بزنی.',
  'helpGuide.screens.doctor.step3.tip': 'تمام اطلاعات بدون اینترنت و روی حافظهٔ خود دستگاه نگهداری می‌شوند.',

  'helpGuide.screens.tests.title': 'آزمایش‌ها و سوابق پزشکی',
  'helpGuide.screens.tests.subtitle': 'آرشیو آزمایش‌های هورمونی، سونوگرافی و پاپ‌اسمیر',
  'helpGuide.screens.tests.step1.title': 'ثبت مشخصات و آزمایشگاه',
  'helpGuide.screens.tests.step1.desc': 'ثبت تاریخ، عنوان آزمایش (مانند تیروئید، AMH، پرولاکتین، سونوگرافی لگن) و نام آزمایشگاه.',
  'helpGuide.screens.tests.step1.tip': 'دسته‌بندی منظم آزمایش‌ها، پیگیری روند درمان را برای تو و پزشکت آسان‌تر می‌کند.',
  'helpGuide.screens.tests.step2.title': 'پیوست عکس برگهٔ آزمایش',
  'helpGuide.screens.tests.step2.desc': 'امکان عکاسی مستقیم از برگهٔ آزمایش یا انتخاب تصویر از گالری برای داشتن همیشگی سوابق همراه خودت.',
  'helpGuide.screens.tests.step2.tip': 'عکس‌ها بدون افت کیفیت و به شکل امن و آفلاین روی دستگاه ذخیره می‌شوند.',
  'helpGuide.screens.tests.step3.title': 'ثبت مقادیر و یادداشت پزشک',
  'helpGuide.screens.tests.step3.desc': 'ثبت مقادیر کلیدی آزمایش و نظر تفسیری پزشک در بخش یادداشت‌ها برای مقایسهٔ آسان دوره‌ای.',
  'helpGuide.screens.tests.step3.tip': 'می‌توانی مقادیر چند آزمایش متوالی را برای مشاهدهٔ روند تغییرات هورمونی مقایسه کنی.',

  'helpGuide.screens.notifications.title': 'مرکز پیام‌ها و اعلان‌ها',
  'helpGuide.screens.notifications.subtitle': 'هشدارهای چرخه، پیام‌های سلامت و پیشنهادها',
  'helpGuide.screens.notifications.step1.title': 'هشدارهای هوشمند چرخه',
  'helpGuide.screens.notifications.step1.desc': 'یادآوری‌های خودکار نزدیک شدن به موعد پریود، روزهای تخمک‌گذاری یا ورود به فاز PMS.',
  'helpGuide.screens.notifications.step1.tip': 'لمس هر اعلان تو را مستقیماً به بخش مربوط به آن هدایت می‌کند.',
  'helpGuide.screens.notifications.step2.title': 'پیشنهادهای به‌روزرسانی پروفایل',
  'helpGuide.screens.notifications.step2.desc': 'اگر وضعیت بدنت تغییر کرده باشد، دشتان پیشنهاد می‌دهد اهداف ردیابی‌ات را بازبینی کنی.',
  'helpGuide.screens.notifications.step2.tip': 'دشتان هرگز بدون تایید و نظر خودت تغییری در تنظیمات اعمال نمی‌کند.',
  'helpGuide.screens.notifications.step3.title': 'نکات خودمراقبتی و پیام‌های روزانه',
  'helpGuide.screens.notifications.step3.desc': 'پیام‌ها و جملات علمی متناسب با روز چرخهٔ تو برای تغذیه، استراحت و تعادل هورمونی.',
  'helpGuide.screens.notifications.step3.tip': 'پیام‌های قدیمی‌تر پس از مشاهده به بخش آرشیو پیام‌ها منتقل می‌شوند.',

  'helpGuide.screens.settings.title': 'تنظیمات برنامه',
  'helpGuide.screens.settings.subtitle': 'شخصی‌سازی تقویم، تم، اعلان‌ها و دسترسی به پروفایل',
  'helpGuide.screens.settings.step1.title': 'سیستم تقویم و زبان',
  'helpGuide.screens.settings.step1.desc': 'امکان جابجایی آسان بین تقویم شمسی و میلادی و تغییر زبان برنامه مطابق با نیاز تو.',
  'helpGuide.screens.settings.step1.tip': 'تغییر تقویم تغییری در روزهای ثبت‌شدهٔ قبلی ایجاد نمی‌کند و صرفاً نحوهٔ نمایش را تغییر می‌دهد.',
  'helpGuide.screens.settings.step2.title': 'پوسته و تم بصری',
  'helpGuide.screens.settings.step2.desc': 'انتخاب بین تم تیره (Dark Mode) برای راحتی چشم در شب و تم روشن (Light Mode) با تمایز بالا.',
  'helpGuide.screens.settings.step2.tip': 'پوستهٔ تاریک مصرف باتری را در نمایشگرهای AMOLED به میزان قابل توجهی کاهش می‌دهد.',
  'helpGuide.screens.settings.step3.title': 'دسترسی سریع به تنظیمات تخصصی',
  'helpGuide.screens.settings.step3.desc': 'کارت‌های دسترسی مستقیم به «پروفایل من»، مدیریت علائم، تنظیمات یادآورها و راه‌اندازی مجدد آشنایی اولیه.',
  'helpGuide.screens.settings.step3.tip': 'در صورت نیاز به تغییر اساسی اهداف، می‌توانی مسیر آشنایی اولیه را از سر بگیری.',

  'helpGuide.screens.profileSettings.title': 'پروفایل من و اهداف ردیابی',
  'helpGuide.screens.profileSettings.subtitle': 'مرحلهٔ زندگی، اولویت‌ها، پیشگیری و ارزیابی DRSP',
  'helpGuide.screens.profileSettings.step1.title': 'مرحلهٔ زندگی (Life Stage)',
  'helpGuide.screens.profileSettings.step1.desc': 'تعیین وضعیت بیولوژیک فعلی مانند سن باروری، بارداری، پس از زایمان، پیرایائسگی یا شروع اولین پریودها.',
  'helpGuide.screens.profileSettings.step1.tip': 'انتخاب دقیق مرحلهٔ زندگی باعث می‌شود الگوریتم محاسباتی برنامه متناسب با شرایط واقعی بدنت عمل کند.',
  'helpGuide.screens.profileSettings.step2.title': 'اهداف و اولویت‌های شما',
  'helpGuide.screens.profileSettings.step2.desc': 'مشخص کردن آنچه برایت مهم است: شناخت بدن، اقدام به بارداری، تسکین علائم، یا پیشگیری طبیعی FAM.',
  'helpGuide.screens.profileSettings.step2.tip': 'اولویت‌های انتخابی، ترتیب برگهٔ ثبت روزانه و ابزارهای ثبت سریع را خودکار بهینه‌سازی می‌کنند.',
  'helpGuide.screens.profileSettings.step3.title': 'روش‌های پیشگیری از بارداری',
  'helpGuide.screens.profileSettings.step3.desc': 'ثبت استفاده از قرص‌های ضدبارداری، آی‌یودی هورمونی/مسی یا آمپول‌ها جهت تفکیک خونریزی‌های ناشی از قطع دارو.',
  'helpGuide.screens.profileSettings.step3.tip': 'ثبت تاریخ شروع و پایان روش به تنظیم مجدد الگوریتم پیش‌بینی تخمک‌گذاری کمک می‌کند.',
  'helpGuide.screens.profileSettings.step4.title': 'ارزیابی تخصصی علائم (DRSP)',
  'helpGuide.screens.profileSettings.step4.desc': 'فعال‌سازی فرم استاندارد روزانه برای بررسی شدت اختلال دیسفوریک پیش از قاعدگی (PMDD).',
  'helpGuide.screens.profileSettings.step4.tip': 'تکمیل فرم به مدت ۲ ماه متوالی اطلاعات ارزشمندی برای ارائه به روان‌پزشک یا متخصص زنان فراهم می‌آورد.',

  'helpGuide.screens.notificationSettings.title': 'تنظیمات یادآورها',
  'helpGuide.screens.notificationSettings.subtitle': 'یادآوری پریود، PMS، روزهای باروری و ثبت روزانه',
  'helpGuide.screens.notificationSettings.step1.title': 'هشدارهای پیش‌بینی چرخه',
  'helpGuide.screens.notificationSettings.step1.desc': 'یک روز قبل از شروع احتمالی پریود و روز خودش، روز اول بازهٔ PMS و روز شروع پنجرهٔ باروری اعلان می‌گیری، از ساعتی که در «شروع اعلان‌ها از ساعت» انتخاب کردی.',
  'helpGuide.screens.notificationSettings.step1.tip': 'می‌توانی هر یک از یادآورها را به شکل مستقل فعال یا غیرفعال کنی.',
  'helpGuide.screens.notificationSettings.step2.title': 'یادآور ثبت روزانه',
  'helpGuide.screens.notificationSettings.step2.desc': 'اگه تا ساعتی که انتخاب کردی (پیش‌فرض ۲۰:۰۰) چیزی برای امروز ثبت نکرده باشی، یک یادآوری ساده می‌گیری.',
  'helpGuide.screens.notificationSettings.step2.tip': 'این یادآور به‌صورت پیش‌فرض خاموشه؛ هر وقت خواستی از همین صفحه روشنش کن.',
  'helpGuide.screens.notificationSettings.step3.title': 'حریم خصوصی در متن اعلان‌ها',
  'helpGuide.screens.notificationSettings.step3.desc': 'وقتی «پنهان‌سازی محتوای اعلان روی صفحه قفل» روشنه (حالت پیش‌فرض)، روی صفحهٔ قفل فقط یک پیام کلی از «دشتان» دیده می‌شه.',
  'helpGuide.screens.notificationSettings.step3.tip': 'شب‌ها «پایان اعلان‌ها» گوشی رو ساکت نگه می‌داره؛ برای سکوت کامل، هر یادآور رو جداگانه خاموش کن.',

  'helpGuide.screens.symptomSettings.title': 'مدیریت علائم',
  'helpGuide.screens.symptomSettings.subtitle': 'شخصی‌سازی علائم فعال در ثبت روزانه',
  'helpGuide.screens.symptomSettings.step1.title': 'انتخاب علائم پرکاربرد',
  'helpGuide.screens.symptomSettings.step1.desc': 'فعال کردن علائمی که مکرراً تجربه می‌کنی مانند دل‌پیچه، سردرد، جوش صورت، نوسان خلق یا خستگی.',
  'helpGuide.screens.symptomSettings.step1.tip': 'علائم فعال در بالای صفحهٔ ثبت روزانه با دسترسی سریع نمایش داده می‌شوند.',
  'helpGuide.screens.symptomSettings.step2.title': 'خلوت‌سازی فرم ثبت روزانه',
  'helpGuide.screens.symptomSettings.step2.desc': 'غیرفعال کردن مواردی که با آنها مواجه نمی‌شوی برای افزایش سرعت و سادگی فرم ثبت.',
  'helpGuide.screens.symptomSettings.step2.tip': 'تغییر علائم فعال، سابقهٔ ثبت‌شده در روزهای گذشته را حذف نمی‌کند.',

  'helpGuide.screens.postpartumSettings.title': 'بارداری و پس از زایمان',
  'helpGuide.screens.postpartumSettings.subtitle': 'تعلیق پیش‌بینی، سن بارداری و شیردهی',
  'helpGuide.screens.postpartumSettings.step1.title': 'حالت بارداری فعال',
  'helpGuide.screens.postpartumSettings.step1.desc': 'با فعال کردن بارداری، پیش‌بینی‌های پریود متوقف شده و سن تخمینی بارداری و تاریخ تقریبی زایمان محاسبه می‌شود.',
  'helpGuide.screens.postpartumSettings.step1.tip': 'دمای بالای بدن در دوران بارداری طبیعی است و نباید با جهش تخمک‌گذاری اشتباه گرفته شود.',
  'helpGuide.screens.postpartumSettings.step2.title': 'دوران پس از زایمان و شیردهی',
  'helpGuide.screens.postpartumSettings.step2.desc': 'ثبت تاریخ زایمان، پایش خونریزی‌های نفاس (لوشیا) و بررسی اثربخشی روش آمنورهٔ شیردهی (LAM).',
  'helpGuide.screens.postpartumSettings.step2.tip': 'خونریزی‌های تا ۴۲ روز پس از زایمان به عنوان نفاس دسته‌بندی می‌شوند، نه پریود واقعی.',

  'helpGuide.screens.mrsSettings.title': 'پرسشنامه علائم یائسگی (MRS)',
  'helpGuide.screens.mrsSettings.subtitle': 'سنجش استاندارد ۱۱ گانه گرگرفتگی، خواب و خلق',
  'helpGuide.screens.mrsSettings.step1.title': 'ارزیابی ۱۱ نشانهٔ استاندارد',
  'helpGuide.screens.mrsSettings.step1.desc': 'نمره‌دهی به شدت علائم گرگرفتگی، تعریق شبانه، بی‌خوابی، خستگی، دردهای مفصلی و خشکی واژن.',
  'helpGuide.screens.mrsSettings.step1.tip': 'پرسشنامه MRS استاندارد جهانی برای ارزیابی کیفیت زندگی در دوران گذار به یائسگی است.',
  'helpGuide.screens.mrsSettings.step2.title': 'محاسبه امتیاز و روند تغییرات',
  'helpGuide.screens.mrsSettings.step2.desc': 'محاسبهٔ خودکار نمره در سه بعد روان‌شناختی، جسمی-روانی و تناسلی-ادراری و مقایسه با ارزیابی‌های پیشین.',
  'helpGuide.screens.mrsSettings.step2.tip': 'نتایج این پرسشنامه مستقیماً در گزارش چاپی PDF پزشک درج می‌شود.',

  'helpGuide.screens.privacy.title': 'حریم خصوصی و امنیت داده‌ها',
  'helpGuide.screens.privacy.subtitle': 'ذخیره‌سازی ۱۰۰٪ آفلاین، بدون حساب و بدون ردیاب',
  'helpGuide.screens.privacy.step1.title': 'ذخیره‌سازی کاملاً محلی (On-Device)',
  'helpGuide.screens.privacy.step1.desc': 'هیچ سرور آنلاینی داده‌های تو را ذخیره نمی‌کند؛ کلیه اطلاعات و تصاویر فقط در حافظهٔ امن دستگاه خودت نگهداری می‌شوند.',
  'helpGuide.screens.privacy.step1.tip': 'برنامه در حالت هواپیما (کاملاً آفلاین) بدون کوچک‌ترین نقصی کار می‌کند.',
  'helpGuide.screens.privacy.step2.title': 'بدون نیاز به ثبت‌نام و ردیاب تبلیغاتی',
  'helpGuide.screens.privacy.step2.desc': 'بدون دریافت ایمیل یا شماره تلفن و بدون اتصال به گوگل آنالیتیکس یا شبکه‌های تبلیغاتی.',
  'helpGuide.screens.privacy.step2.tip': 'امنیت و کنترل کامل داده‌های حساس بدنت تماماً در دست خودت است.',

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

  'profileSettings.intents.drspAutoStartPing': 'ثبت روزانهٔ DRSP برات روشن شد — هر وقت خواستی پایین‌تر خاموشش کن.',

  // --- TWIN LONGEVITY ACTIONS & LABS ---
  'twin.action.stretch.title': 'کشش ملایم',
  'twin.action.stretch.desc': '۱۰ دقیقه حرکات کششی سبک برای رفع گرفتگی عضلات.',
  'twin.action.stretch.why': 'کشش ملایم به جریان خون و ریکاوری کمک می‌کند.',
  'twin.action.zone2.title': 'تمرینات قلبی Zone 2',
  'twin.action.zone2.desc': '۳۰ دقیقه ورزش هوازی ملایم با ضربان قلب ثابت انجام بده.',
  'twin.action.zone2.why': 'ورزشِ هوازیِ ملایم و یکنواخت به سلامتِ قلب کمک می‌کند و برای روزهای کم‌انرژی هم مناسب است.',
  'twin.action.hiit.title': 'تمرینات تناوبی تنش‌بالا (HIIT)',
  'twin.action.hiit.desc': '۲۰ دقیقه تمرین با شدت بالا انجام بده.',
  'twin.action.hiit.why': 'تمرین‌های تناوبیِ کوتاه و شدید آمادگیِ بدنی را سریع بالا می‌برند؛ هر روزی که انرژی‌اش را داری انجامش بده، در هر فازی که باشی.',
  'twin.action.heavy_resistance.title': 'تمرین مقاومتی سنگین',
  'twin.action.heavy_resistance.desc': 'تمرینات قدرتی با وزنه سنگین انجام بده.',
  'twin.action.heavy_resistance.why': 'تمرینِ قدرتی در هر روزی از چرخه برای عضله و استخوان مفید است؛ ملاکِ امروز، حالِ بدنِ خودت است.',
  'twin.action.grip_strength.title': 'تقویت پنجه و ساعد',
  'twin.action.grip_strength.desc': 'تمریناتی مثل آویزان شدن از بارفیکس انجام بده.',
  'twin.action.grip_strength.why': 'قدرت گرفتن (Grip Strength) یکی از مهم‌ترین شاخص‌های طول عمر است.',
  'twin.action.protein.title': 'اولویت با پروتئین',
  'twin.action.protein.desc': 'در وعده بعدی خود حداقل ۳۰ گرم پروتئین مصرف کن.',
  'twin.action.protein.why': 'ممکن است پس از تخمک‌گذاری تجزیهٔ پروتئین در بدن کمی بیشتر شود؛ یک وعدهٔ پرپروتئین به حفظِ عضله کمک می‌کند.',
  'twin.action.carbs.title': 'کربوهیدرات‌های پیچیده',
  'twin.action.carbs.desc': 'برای سوخت‌رسانی، کربوهیدرات باکیفیت مانند جو دوسر مصرف کن.',
  'twin.action.carbs.why': 'کربوهیدرات‌های سبوس‌دار انرژیِ پایدار و فیبر می‌دهند.',
  
  'twin.labs.title': 'آزمایش‌های ثبت‌شده',
  'twin.labs.disclaimer': 'این مقادیر را از آزمایش خودت وارد کن. این اپ آن‌ها را تفسیر نمی‌کند — فقط در الگوهای شخصی‌سازی‌شده در نظر می‌گیرد.',
  'twin.labs.amh': 'ذخیره تخمدان (AMH)',
  'twin.labs.unit.ngml': 'ng/mL',
  'twin.labs.log_button': 'ثبت نتایج آزمایش',
  'twin.action.creatine.title': 'کراتین',
  'twin.action.creatine.desc': '۳ تا ۵ گرم کراتین مونوهیدرات مصرف کن.',
  'twin.action.creatine.why': 'کراتین برای قدرتِ عضلانی به‌خوبی بررسی شده است؛ شواهد دربارهٔ انرژیِ مغز و خستگی هنوز اولیه است و اثری از فازِ چرخه نشان داده نشده.',
  
  'twin.action.urolithin.title': 'یورولیتین آ',
  'twin.action.urolithin.desc': 'مکمل یورولیتین آ مصرف کن یا انار/گردو در برنامه غذایی‌ات قرار بده.',
  'twin.action.urolithin.why': 'مطالعات اولیه نشان داده‌اند این ماده میتوفاژی — پاکسازی میتوکندری‌های آسیب‌دیدهٔ داخل سلول — را فعال می‌کند؛ شواهد در انسان هنوز محدود است.',
  
  
  'twin.horizon.title': 'چشم‌انداز هورمونی',
  'twin.horizon.status.optimal': 'الگوی چرخه پایدار',
  'twin.horizon.desc.optimal': 'الگوی سیکل‌های ثبت‌شده نشانه‌ای از تغییر در این مرحله ندارد. ادامه فعالیت بدنی منظم و تغذیه مناسب همیشه مفید است.',
  
  'twin.horizon.status.early_shift': 'برخی تغییرات قابل توجه',
  'twin.horizon.desc.early_shift': 'بعضی از الگوهای ثبت‌شده (مانند نوسان سیکل یا آزمایش‌ها) ممکن است ارزش بررسی داشته باشند. این یک اخطار نیست — فقط یک یادآوری برای گفتگو با متخصص در ویزیت بعدی.',
  
  'twin.horizon.status.late_transition': 'چند نشانه همزمان',
  'twin.horizon.desc.late_transition': 'چند نشانه مختلف با هم (مانند نوسان سیکل، آزمایش‌ها) یک الگو را شکل می‌دهند که ارزش بررسی دارد. برای تأیید یا رد آن، با متخصص مشورت کنید — این اپ نمی‌تواند تشخیص بدهد.',


  'twin.labs.fsh': 'FSH (هورمون محرک فولیکول)',
  'twin.labs.estradiol': 'استرادیول',
  'twin.labs.unit.iul': 'IU/L',
  'twin.labs.unit.pgml': 'pg/mL',

  'twin.gracemode.title': 'حالت استراحت (Grace Mode)',
  'twin.gracemode.desc': 'فعال‌سازی حالت استراحت',
  'twin.action.pelvic_endurance.title': 'تقویت عضلات کف لگن (Kegel)',
  'twin.action.pelvic_endurance.desc': 'تمرین کگل استقامتی برای حفظ قدرت ساختاری کف لگن.',
  'twin.action.pelvic_endurance.why': 'تمرینِ منظمِ کفِ لگن به پیشگیری از نشتِ ادرار و افتادگی در آینده کمک می‌کند؛ هر روزی از چرخه مناسب است.',
  'twin.action.pelvic_relax.title': 'تنفس شکمی (Pelvic Relaxation)',
  'twin.action.pelvic_relax.desc': 'تنفس عمیق دیافراگمی برای رهاسازی عضلات کف لگن.',
  'twin.action.pelvic_relax.why': 'کف لگنِ بیش از حد منقبض، باعث تشدید دردهای قاعدگی می‌شود. رهاسازی به کاهش گرفتگی کمک می‌کند.',


  'twin.action.cultural_cramp.title': 'چای نبات و زعفران',
  'twin.action.cultural_cramp.desc': 'یه فنجان چای گرم با نبات و کمی زعفران بنوش.',
  'twin.action.cultural_cramp.why': 'گرمای یه نوشیدنی داغ می‌تونه به آروم‌تر شدن گرفتگی‌ها کمک کنه؛ چای نبات و زعفران هم در فرهنگ ما برای روزهای پریود جای خودش رو داره.',
  
  'twin.action.cultural_iron.title': 'یک کاسه عدسی گرم',
  'twin.action.cultural_iron.desc': 'امروز یه وعده عدسی (یا اسفناج) بخور.',
  'twin.action.cultural_iron.why': 'عدس منبع خوبی از آهن و پروتئین گیاهیه و به جبران آهنی که با خونریزی از دست می‌ره کمک می‌کنه.',
  
  'twin.action.cultural_snack.title': 'خرما و گردو',
  'twin.action.cultural_snack.desc': 'دو تا خرما با یه گردو بخور.',
  'twin.action.cultural_snack.why': 'ترکیب قند طبیعی خرما با چربی سالم گردو، انرژی آروم‌تر و پایدارتری از یه خوراکی شیرینِ تنها می‌ده.',
  
  'twin.action.cultural_relax.title': 'دمنوش گل‌گاوزبان',
  'twin.action.cultural_relax.desc': 'یه فنجان دمنوش گل‌گاوزبان (با لیمو یا سنبل‌الطیب) دم کن.',
  'twin.action.cultural_relax.why': 'این دمنوش سنتی برای خیلی‌ها آرامش‌بخشه و ممکنه به کم شدن استرس و راحت‌تر خوابیدن کمک کنه.',


  
  
  


  // Metabolic
  'twin.action.metabolic_pff.title': 'پروتکل پروتئین و فیبر اول',
  'twin.action.metabolic_pff.desc': 'در وعده‌های غذایی ابتدا پروتئین و فیبر، سپس کربوهیدرات مصرف کنید.',
  'twin.action.metabolic_pff.why': 'برخی مطالعات کاهشِ اندکِ حساسیت به انسولین را در فازِ لوتئال نشان داده‌اند. در هر حال، خوردنِ پروتئین و فیبر پیش از کربوهیدرات، بالا و پایین رفتنِ تندِ قندِ خون را کم می‌کند.',

  // Biomechanics
  'twin.action.biomechanic_laxity.title': 'گرم کردن و ثبات مفاصل',
  'twin.action.biomechanic_laxity.desc': 'قبل از هر تمرین، ۱۰ دقیقه تمرینات فعال‌سازی عضلات ثبات‌دهنده زانو و لگن را انجام دهید.',
  'twin.action.biomechanic_laxity.why': 'برخی مطالعات نشان داده‌اند رباط‌های زانو حوالیِ تخمک‌گذاری کمی شل‌ترند. شواهد محدود است، اما گرم‌کردنِ خوب در هر روزی از تو محافظت می‌کند.',
  'twin.action.biomechanic_strength.title': 'جلسهٔ تمرینِ قدرتی',
  'twin.action.biomechanic_strength.desc': 'اگر امروز انرژی داری، یک جلسه تمرینِ مقاومتی با وزنه‌ای انجام بده که کمی به چالشت بکشد.',
  'twin.action.biomechanic_strength.why': 'پژوهش‌ها نشان نداده‌اند که قدرت یا عضله‌سازی به فازِ چرخه بستگی داشته باشد؛ انرژیِ خودت راهنمای بهتری است.',

  // Thermogenic Sleep
  'twin.action.sleep_cooling.title': 'خنک‌سازی اتاق خواب (۱۸ درجه)',
  'twin.action.sleep_cooling.desc': 'دمای اتاق خواب را حدود ۱۸ تا ۱۹ درجه سانتی‌گراد نگه دارید.',
  'twin.action.sleep_cooling.why': 'پروژسترون دمای مرکزی بدن را ۰.۵ درجه بالا می‌برد؛ خنک نگه داشتن محیط برای ورود به خواب عمیق ضروری است.',
  'twin.action.sleep_shower.title': 'دوش ولرم ۹۰ دقیقه قبل از خواب',
  'twin.action.sleep_shower.desc': 'یک دوش آب گرم مایل به ولرم برای خروج گرمای مرکزی از طریق عروق پوست.',
  'twin.action.sleep_shower.why': 'دوش ولرم کمک می‌کنه بدنت بعدش به‌طور طبیعی خنک بشه، و همین ممکنه راحت‌تر خوابت ببره.',

  // 30-Year Bone Defense
  'twin.action.bone_axial.title': 'تمرین بارگذاری محوری استخوان',
  'twin.action.bone_axial.desc': 'یک ست تمرینات فشاری مانند اسکوات، ددلیفت یا چند پرش آرام انجام دهید.',
  'twin.action.bone_axial.why': 'فشار مکانیکی محوری سلول‌های استخوان‌ساز را برای حفظ تراکم استخوانی دهه‌ها بعد تحریک می‌کند.',





  // Breast self-check (added 2026-09-26) — tabs/BreastCheckPage.jsx, feed.js, notifications.js,
  // NotificationSettings.jsx, DataTab.jsx. NOT YET REVIEWED (clinician or native speaker); see
  // the clinical-copy review list. notif.breastCheck.* must never name the body part — see that entry.
  'app.tabs.breastCheck': 'خودآزمایی سینه',
  'breastCheck.page.title': 'خودآزمایی سینه',
  'screening.breast.openGuide': 'راهنمای قدم‌به‌قدم خودآزمایی سینه و یادآوری ماهانه',
  'breastCheck.page.loading': 'در حال باز کردن راهنما…',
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
  'breastCheck.record.usual': 'انجام دادم — همه‌چی مثل همیشه بود',
  'breastCheck.record.changed': 'متوجه یه تغییر شدم',
  'breastCheck.record.saved': 'ثبت شد.',
  'breastCheck.form.title': 'متوجه چه تغییری شدی؟',
  'breastCheck.form.signsLabel': 'هر چندتا که هست رو انتخاب کن.',
  'breastCheck.form.sideLabel': 'کدوم طرف؟',
  'breastCheck.side.right': 'راست',
  'breastCheck.side.left': 'چپ',
  'breastCheck.side.both': 'هر دو',
  'breastCheck.sign.lump': 'توده یا سفتی تازه',
  'breastCheck.sign.armpit': 'ورم یا توده زیر بغل یا ترقوه',
  'breastCheck.sign.shape': 'تغییر شکل یا اندازه',
  'breastCheck.sign.skin': 'فرورفتگی، چروک یا پوست پرتقالی',
  'breastCheck.sign.redness': 'قرمزی، تیرگی یا پوسته‌پوسته شدن',
  'breastCheck.sign.nipple': 'نوک سینهٔ تازه به داخل برگشته',
  'breastCheck.sign.discharge': 'ترشح خودبه‌خود از نوک سینه',
  'breastCheck.sign.pain': 'درد ثابت در یه نقطه',
  'breastCheck.sign.somethingElse': 'چیز دیگه',
  'breastCheck.form.noteLabel': 'یادداشت برای خودت (اختیاری)',
  'breastCheck.form.notePlaceholder': 'مثلاً: بالا، سمت زیر بغل، اندازهٔ یه نخود',
  'breastCheck.form.save': 'ثبت',
  'breastCheck.form.cancel': 'انصراف',
  'breastCheck.form.needSign': 'حداقل یکی از موارد رو انتخاب کن.',
  'breastCheck.next.title': 'قدم بعدی',
  'breastCheck.next.text': 'بیشتر تغییرهای سینه خوش‌خیم‌ان، ولی فقط معاینه می‌تونه مطمئن بگه. ظرف چند روز آینده پیش پزشک یا مرکز جامع سلامت برو و یادداشتت رو همراهت ببر.',
  'breastCheck.next.doctorButton': 'ثبت ویزیت در آرشیو پزشک',
  'breastCheck.reminder.label': 'یادآوری ماهانه',
  'breastCheck.reminder.desc': 'چند روز بعد از هر پریود — یا اگه پریود نمی‌شی، هر ۳۰ روز — یه یادآوری می‌گیری. متن اعلان هیچ اسمی از سینه نمیاره.',
  'breastCheck.reminder.permissionNeeded': 'یادآوری روشنه، ولی این گوشی هنوز اجازهٔ نشون دادن اعلان به دشتان رو نداده؛ تا اجازه ندی، فقط توی خود برنامه (زنگوله) می‌بینیش.',
  'breastCheck.reminder.allow': 'اجازه دادن',
  'breastCheck.reminder.profileNeeded': 'برای روشن کردن یادآوری، اول «پروفایل من» رو کامل کن.',
  'breastCheck.reminder.openProfile': 'رفتن به پروفایل من',
  'breastCheck.history.title': 'ثبت‌های قبلی',
  'breastCheck.history.usual': 'مثل همیشه',
  'breastCheck.history.changed': 'متوجه تغییر شدی',
  'breastCheck.history.deleteAria': 'حذف ثبت {date}',
  'breastCheck.history.deleted': 'حذف شد.',
  'dataTab.breastCheck.subtitleLast': 'آخرین ثبت: {date}',
  'dataTab.breastCheck.subtitleEmpty': 'راهنمای قدم‌به‌قدم و یادآوری ماهانه',
  'dataTab.footer.builtWithLove': 'ساخته‌شده با عشق برای پرستو و همه‌کسانی که مثل او هستند',
  'dataTab.footer.website': 'وب‌سایت',
  'notif.breastCheck.title': 'یه یادآوری کوچیک برای خودت',
  'notif.breastCheck.body': 'امروز روز خوبیه برای بررسی ماهانه‌ای که تنظیم کردی.',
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
  'helpGuide.screens.breastCheck.step1.desc': 'این کارت از روی پریودهای ثبت‌شده‌ت می‌گه بهترین زمان این دوره کِیه — ۳ تا ۵ روز بعد از تموم شدن پریود. اگه پریود نمی‌شی، ماهی یه بار.',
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
  'experimental.badge.note': 'این بخش آزمایشیه و هنوز به تأیید پزشک نرسیده؛ جای معاینه و نظر پزشک رو نمی‌گیره.',
  'wikiMoment.missedPill.link': 'قرص، پچ یا حلقه جا افتاد؟ ببین حالا چه کنی',
  'wikiMoment.late.pregnancyLink': 'تستِ بارداری: کِی بدم و جوابش رو چطور بخونم؟',
  'wikiMoment.late.pubertyLink': 'چرا پریودهای سال‌های اول نامنظمه؟',
  'personal.late.title': 'این چرخه، در مقایسه با خودت',
  'personal.late.daysPast': '{count} روز از تاریخِ همیشگیِ پریودت گذشته.',
  'personal.late.withinUsual': 'تو چرخه‌های اخیرت تا {count} روز دیرتر هم پیش اومده، پس این هنوز توی محدودهٔ خودته.',
  'personal.late.beyondUsual': 'این از دیرترین چرخهٔ اخیرت هم دیرتره.',
  'personal.late.tooFewCycles': 'هنوز چرخه‌های کافی ثبت نشده که بشه گفت این برای تو چقدر عادیه.',
  'personal.late.pregnancyStep': 'اگه ممکنه باردار باشی، تستِ بارداری اولین قدمه.',
  'personal.late.teenNote': 'تو سال‌های اولِ بعد از اولین پریود، دیر و زود شدن خیلی شایع و معمولاً طبیعیه.',
  'personal.opk.title': 'روزِ شروعِ کیتِ تخمک‌گذاری، برای تو',
  'personal.opk.start': 'از روزِ {day} چرخه‌ت شروع کن؛ تو این چرخه یعنی {date}.',
  'personal.opk.startDay': 'از روزِ {day} چرخه‌ت شروع کن (روزِ اولِ پریود = روزِ ۱).',
  'personal.opk.basisShortest': 'چون چرخه‌هات جابه‌جا می‌شن، با کوتاه‌ترین چرخهٔ اخیرت حساب شده تا جهش رو از دست ندی.',
  'personal.opk.basisUsual': 'با طولِ معمولِ چرخه‌های اخیرت حساب شده: طولِ چرخه منهای {offset}.',
  'personal.drsp.titleOn': 'دفترچهٔ روزانهٔ خلق‌وخوی تو روشنه',
  'personal.drsp.on': 'وقتی دو چرخهٔ کامل رو هر روز ثبت کنی، نمودارش توی «تحلیل» نشون می‌ده علائمت واقعاً قبل از پریود اوج می‌گیرن و بعدش آروم می‌شن یا نه — همون سؤالی که این مقاله جوابش رو می‌ده.',
  'personal.drsp.titleOff': 'جوابِ این سؤال برای خودِ تو',
  'personal.drsp.off': 'تنها راهِ مطمئن، ثبتِ روزانهٔ علائم تو دو چرخه‌ست (DRSP). می‌تونی از «پروفایل من» روشنش کنی؛ دشتان بعد از دو چرخه الگوت رو نشون می‌ده.',
  'dangerCheck.page.title': 'بررسیِ نشانه‌های خطر',
  'dangerCheck.launch.button': 'الان یکی از این‌ها رو داری؟ بررسی کن',
  'dangerCheck.chooser.intro': 'اگه همین الان نگرانی، این بررسیِ کوتاه می‌گه همین الان کمک بگیری، امروز دیده بشی، یا می‌تونه صبر کنه.',
  'dangerCheck.path.pregnancy': 'باردارم یا ممکنه باردار باشم',
  'dangerCheck.path.heavyBleeding': 'خونریزیِ شدید دارم',
  'dangerCheck.path.afterBirth': 'تو هفته‌های بعد از زایمانم',
  'dangerCheck.path.pregnancyEnded': 'بارداری‌م به‌تازگی تموم شده',
  'dangerCheck.signs.question': 'کدوم‌یک رو همین الان داری؟ هرچی هست تیک بزن.',
  'dangerCheck.pregnancy.signs.spotting': 'لکه‌بینی یا خونریزیِ کم، بدونِ درد',
  'dangerCheck.heavy.signs.pregnant': 'ممکنه باردار باشی، یا تو {weeks} هفتهٔ اخیر زایمان کردی یا بارداری‌ت تموم شده',
  'dangerCheck.heavy.signs.long': 'خونریزی {days} روز یا بیشتر طول کشیده',
  'dangerCheck.result.emergency.title': 'همین الان کمک بگیر',
  'dangerCheck.result.emergency.text': 'همین الان به اورژانس برو یا با {number} تماس بگیر. اگه می‌تونی، تنها نرو.',
  'dangerCheck.result.emergency.textNoNumber': 'همین الان به اورژانس برو یا با شمارهٔ اورژانسِ کشورت تماس بگیر. اگه می‌تونی، تنها نرو.',
  'dangerCheck.result.callButton': 'تماس با {number}',
  'dangerCheck.result.today.title': 'همین امروز دیده شو',
  'dangerCheck.result.today.text': 'همین امروز به پزشک، ماما یا درمانگاه مراجعه کن. اگه حالت بدتر شد یا نشانهٔ تازه‌ای اومد، اورژانس ({number}).',
  'dangerCheck.result.today.textNoNumber': 'همین امروز به پزشک، ماما یا درمانگاه مراجعه کن. اگه حالت بدتر شد یا نشانهٔ تازه‌ای اومد، برو اورژانس.',
  'dangerCheck.result.watchSign.title': 'فوری نیست، ولی ارزشِ بررسی داره',
  'dangerCheck.result.watchSign.text': 'ثبتش کن و تو چند روزِ آینده با پزشکت درمیون بذار. اگه یکی از نشانه‌های فهرست پیدا شد، دوباره بررسی کن.',
  'dangerCheck.result.none.title': 'الان هیچ‌کدوم از این نشانه‌ها رو نداری',
  'dangerCheck.result.none.text': 'ثبت کردن رو ادامه بده. اگه چیزی عوض شد یا نگرانی، دوباره بررسی کن یا با پزشکت حرف بزن — نگرانیِ خودت هم دلیلِ کافی برای مراجعه‌ست.',
  'dangerCheck.button.result': 'نتیجه',
  'dangerCheck.button.again': 'از اول',
  'dangerCheck.button.choose': 'انتخابِ دیگه',
  'wikiEntry.insights.title': 'سؤال داری؟',
  'wikiEntry.insights.placeholder': 'جست‌وجو کن؛ مثلاً «لکه‌بینی»',
  'wikiPage.header.closeAriaLabel': 'بستنِ دانستنی‌ها',

  // Her name. Each `.named` key is the whole sentence of the plain key it
  // sits beside, with {name} added; src/nameCopy.js's tName() falls back to the plain key when
  // there is no name. The greeting has no plain key: no name, no greeting.
  // UNREVIEWED new copy. The two period lines keep the formal register of the plain wording.
  'calendar.greeting.morning': 'صبح بخیر، {name}',
  'calendar.greeting.afternoon': 'سلام {name}',
  'calendar.greeting.evening': 'عصر بخیر، {name}',
  'calendar.greeting.night': 'شبت آروم، {name}',
  'feed.alert.dailyLogAlert.text.named': '{name}، اطلاعات امروز هنوز ثبت نشده. اگه خواستی، وضعیت امروزت رو ثبت کن تا پیش‌بینی‌ها دقیق بمونن.',
  'notif.periodAlert.body.today.named': '{name} عزیز، طبق پیش‌بینی، قاعدگی شما احتمالاً امروز آغاز می‌شود.',
  'notif.periodAlert.body.generic.named': '{name} عزیز، سیکل قاعدگی شما احتمالاً فردا آغاز می‌شود. در صورت نیاز، ملزومات بهداشتی را آماده کنید.',
  'notif.habitNudge.body.named': '{name}، {habit} هر وقت دلت خواست، آماده‌ست.',
  'gamesHub.header.title.named': '{name}، وقت آرامشه',
  'breathingGuide.done.message.named': 'پنج دور کامل شد. آفرین {name}.',
  'grounding.done.message.named': 'آفرین {name} — الان بیشتر در لحظه حاضری.',
  'memoryMatch.win.message.named': 'تمام شد {name}! با {value} حرکت',
  'simonGame.status.overResult.named': 'تمام شد! {name}، تا مرحله {value} رسیدی',
  'ticTacToe.status.win.named': 'بردی {name}! 🎉',
  'ticTacToe.status.yourTurn.named': 'نوبت توست {name}',
  'dotsGame.status.win.named': 'بردی {name}! 🎉',
  'dotsGame.status.yourTurn.named': 'نوبت توست {name} — یک خط بکش',
};

