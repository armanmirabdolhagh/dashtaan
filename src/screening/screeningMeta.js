// Pure tool-card metadata helpers for Screening.jsx (2026-09-02) — no React, no JSX, same "leaf
// module" reasoning as date-core.js/locale-core.js: kept importable by both the component and a
// plain node:test file without dragging in esbuild/jsdom to check what is really a data question.
//
// This is an APP-side overlay, not a change to screening.fa.js/ar.js: those two files are
// GENERATED from the website (see their own "DO NOT EDIT" header) and re-running
// scripts/extract-screening.cjs would silently wipe anything added there by hand.

// The clinical-code badge is DERIVED from each tool's own already-shipped title, never invented.
// Several of the 15 ready tools are app-authored checklists with no validated instrument name
// behind them — thyroid's own lead says so outright ("این یه نمرهٔ رسمیِ پزشکی نیست") — so badging
// cvd/breast/uterine/cervical/thyroid with a fabricated acronym would misrepresent them as named
// clinical instruments they aren't. A tool that genuinely has one already carries it in a trailing
// parenthetical on its SCREENING_TOOLS title (PHQ-9, GAD-7, ISI, PSST, HMB, 3IQ, IOF, and
// perinatal's own "Whooley + GAD-2"); one that doesn't gets no badge at all, which is itself
// informative — the "visibly incomplete beats confidently wrong" call this codebase keeps making
// elsewhere. A first draft also tried a bare-token fallback for titles with no parens (to catch
// findrisc's "FINDRISC"), but that surfaced a false positive on cervical, whose title mentions
// "HPV" in passing without cervical itself being a named HPV instrument — replaced with two
// manually-verified overrides instead of a heuristic that can mislabel by accident.
export function deriveClinicalCode(title) {
  const m = title && title.match(/\(([^()]+)\)\s*$/);
  const inside = m && m[1].trim();
  return inside && /[A-Za-z]/.test(inside) ? inside : null;
}

// endo's code ("4Ds") lives in its LEAD sentence, not its title; findrisc's is bare in its title
// with no parens ("پرسشنامهٔ FINDRISC"). Both sourced from the tool's own copy, not invented.
export const CODE_OVERRIDES = { endo: '4Ds', findrisc: 'FINDRISC' };

// Rough estimate, not measured: ~6 questions/minute (~10s to read + tap each), rounded to the
// nearest half-minute with a 1-minute floor so a 3-question tool doesn't claim "0 minutes".
export function estimateMinutes(questionCount) {
  return Math.max(1, Math.round((questionCount / 6) * 2) / 2);
}

// Picker-card title/description overrides (2026-09-02, from the maintainers' SCREENING_UI_AND_COPY_SPEC.md
// — the sharper "احساس غم، خستگی مداوم..." style wording, adopted for the LIST card only). This is
// a real, deliberate exception to Screening.jsx's own header comment ("CONTENT FROM THE WEBSITE...
// the website stays the single source of truth for clinical wording") — everywhere else that
// comment still holds: the actual questions, option scales, scoring and result copy are untouched
// and still extracted verbatim. Only the one-line list description shown before a tool is opened
// is app-authored here, same as SCREEN_GROUPS' category sort is app-side navigation rather than
// website content. When absent, Screening.jsx falls back to SCREENING_CARDS (website) as before.
export const CARD_OVERRIDES = {
  phq9: { title: 'ارزیابی خلق و افسردگی', desc: 'بررسی احساس غم، خستگی مداوم، بی‌علاقگی به فعالیت‌ها و تغییرات خواب و اشتها در ۲ هفته اخیر.' },
  gad7: { title: 'ارزیابی اضطراب و دلشوره', desc: 'سنجش میزان نگرانی مداوم، بی‌قراری، تنش عضلانی و دشواری در کنترل افکار اضطرابی.' },
  psst: { title: 'شدت علائم خلقی و جسمی قبل از پریود', desc: 'بررسی تغییرات شدید خلق، پرخاشگری، اضطراب و افت عملکرد شغلی یا تحصیلی در روزهای قبل از قاعدگی.' },
  isi: { title: 'ارزیابی کیفیت خواب و بی‌خوابی', desc: 'بررسی دشواری در به خواب رفتن، بیدار شدن مکرر در شب، بیدار شدن زودهنگام و خستگی در طول روز.' },
  perinatal: { title: 'سلامت روان بارداری و پس از زایمان', desc: 'غربالگری سریع احساس غم، ناتوانی در لذت بردن از لحظات، و نگرانی و اضطراب در دوران بارداری یا سال اول زایمان.' },
  hmb: { title: 'بررسی سنگینی و حجم خونریزی قاعدگی', desc: 'بررسی نیاز به تعویض مکرر پد (زیر ۲ ساعت)، لخته‌های خونی بزرگ، نشت خون و علائم کم‌خونی فقر آهن.' },
  endo: { title: 'ارزیابی دردهای مشکوک به اندومتریوز', desc: 'بررسی دردهای شدید قاعدگی (دیسمنوره)، درد هنگام رابطه (دیسپارونی)، درد دفع (دیسکزی) و دردهای مزمن لگنی.' },
  threeiq: { title: 'بررسی نوع و الگوی نشت یا کنترل ادرار', desc: 'تفکیک نشت ادرار هنگام سرفه/عطسه/ورزش (استرسی) از احساس فوریت شدید و نرسیدن به دستشویی (فوریتی).' },
  cervical: { title: 'بررسی زمان مناسب تست پاپ‌اسمیر و HPV', desc: 'تعیین موعد تست دوره‌ای دهانه رحم بر اساس سن، سابقه واکسیناسیون و تاریخچه تست‌های قبلی.' },
  breast: { title: 'بررسی علائم و تغییرات بافت سینه', desc: 'بررسی توده لمس‌شده، تغییرات پوست یا نوک سینه، ترشحات خودبه‌خودی و زمان‌بندی ماموگرافی.' },
  uterine: { title: 'بررسی خونریزی غیرعادی و لکه‌بینی رحم', desc: 'بررسی هرگونه خونریزی پس از یائسگی، لکه‌بینی بین دو پریود و عوامل زمینه‌ای آندومتر.' },
  findrisc: { title: 'سنجش ریسک دیابت نوع ۲ (۱۰ سال آینده)', desc: 'محاسبه درصد احتمال ابتلا به دیابت بر اساس سن، دور کمر، فعالیت بدنی، تغذیه و سابقه خانوادگی.' },
  thyroid: { title: 'بررسی نشانه‌های کم‌کاری و پرکاری تیروئید', desc: 'بررسی نشانه‌های خستگی، عدم تحمل سرما/گرما، ریزش مو، تغییرات وزن و نامنظمی قاعدگی.' },
  iof: { title: 'سنجش خطر پوکی استخوان (استئوپروز)', desc: 'بررسی سابقه شکستگی با ضربه خفیف، کاهش قد، سابقه خانوادگی و مصرف کورتون.' },
  cvd: { title: 'ارزیابی ریسک فاکتورهای سلامت قلب و عروق', desc: 'بررسی فشار خون بالا، چربی خون، مصرف دخانیات، سابقه خانوادگی بیماری قلبی زودرس و تحرک.' },
};

// Sticky quiz-flow timeframe anchor (2026-09-02, from the same spec, §4). Only 8 of the 15 ready
// tools get one — the ones that are genuinely a frequency-over-a-recall-window instrument, where a
// user losing track of "compared to WHEN" would answer inconsistently question to question. The
// other 7 (cervical/breast/uterine/findrisc/thyroid/iof/cvd) are risk-factor/current-status
// checklists with no recall window to lose track of — same generic-bucket reasoning as the
// original 7-section brief, and giving them a fabricated timeframe would be no different from
// deriveClinicalCode's fabricated-acronym problem above, just for a sentence instead of a badge.
//
// isi's is DELIBERATELY 2 weeks, not the spec's "۱ ماه گذشته" (1 month) — the Insomnia Severity
// Index's own validated recall period is the last 2 weeks, and this app's own already-shipped isi
// lead text already says so ("الگوی خواب خود را در طول ۲ هفتهٔ گذشته ارزیابی کنید" —
// screening.fa.js). The spec's 1-month figure contradicts both; not propagated here. perinatal's
// 1-month IS correct as written — the Whooley questions' own validated recall period is literally
// "during the past month" — so it is NOT "corrected" to 2 weeks despite sitting next to isi.
export const TIMEFRAME = {
  phq9: 'طی ۲ هفتهٔ اخیر، چقدر با هر یک از مشکلات زیر مواجه شده‌ای؟',
  gad7: 'طی ۲ هفتهٔ اخیر، چقدر احساس نگرانی، دلشوره یا تنش داشتی؟',
  isi: 'طی ۲ هفتهٔ گذشته، الگوی خواب خود را چگونه ارزیابی می‌کنی؟',
  psst: 'در روزهای منتهی به شروع پریود، شدت این علائم چقدر بوده است؟',
  perinatal: 'طی ۱ ماه گذشته، در دوران بارداری یا پس از زایمان...',
  hmb: 'در دوره‌های پریود اخیر...',
  endo: 'در سیکل‌های قاعدگی اخیر...',
  threeiq: 'در ۳ ماه گذشته...',
};

// The same anchor in the other six languages (2026-11-29, product decision). Until then the line was
// Persian-only, so an Arabic, Urdu, Pashto, English, Spanish or French reader lost the one line that
// keeps answers consistent from question to question. Each line follows that language's own lead in
// screening.<lang>.js (its address form, its recall wording) and says the same recall window as the
// Persian line. NOT REVIEWED (the clinical-copy review list). Urdu and Pashto have NO perinatal line on
// purpose: their perinatal tool is not the Whooley/GAD-2 version (its questions name no recall
// window), so a "past month" anchor would be the fabricated timeframe the comment above rules out.
export const TIMEFRAME_BY_LANG = {
  fa: TIMEFRAME,
  en: {
    phq9: 'Over the last 2 weeks, how often have you been bothered by any of the following problems?',
    gad7: 'Over the last 2 weeks, how often have you felt worried, nervous or on edge?',
    isi: 'Over the last 2 weeks, how would you rate your sleep pattern?',
    psst: 'In the days leading up to your period, how severe have these symptoms been?',
    perinatal: 'Over the past month, during pregnancy or after birth...',
    hmb: 'In your recent periods...',
    endo: 'In your recent menstrual cycles...',
    threeiq: 'In the past 3 months...',
  },
  ar: {
    phq9: 'خلال الأسبوعين الماضيين، كم مرة شعرتِ بالإزعاج من أي من المشاكل التالية؟',
    gad7: 'خلال الأسبوعين الماضيين، كم مرة شعرتِ بالقلق أو العصبية أو التوتر؟',
    isi: 'خلال الأسبوعين الماضيين، كيف تقيّمين نمط نومكِ؟',
    psst: 'في الأيام السابقة لبدء الدورة، ما مدى شدة هذه الأعراض؟',
    perinatal: 'خلال الشهر الماضي، أثناء الحمل أو بعد الولادة...',
    hmb: 'في دوراتكِ الشهرية الأخيرة...',
    endo: 'في دوراتكِ الأخيرة...',
    threeiq: 'خلال الأشهر الثلاثة الماضية...',
  },
  ur: {
    phq9: 'پچھلے دو ہفتوں کے دوران، آپ کو درج ذیل مسائل کا کتنی بار سامنا رہا ہے؟',
    gad7: 'پچھلے دو ہفتوں کے دوران، آپ نے کتنی بار فکر، گھبراہٹ یا تناؤ محسوس کیا؟',
    isi: 'پچھلے دو ہفتوں کے دوران، آپ اپنی نیند کے پیٹرن کو کیسا سمجھتی ہیں؟',
    psst: 'حیض شروع ہونے سے پہلے کے دنوں میں، یہ علامات کتنی شدید رہی ہیں؟',
    hmb: 'آپ کے حالیہ حیض کے دوران...',
    endo: 'آپ کے حالیہ ماہواری چکروں میں...',
    threeiq: 'پچھلے تین مہینوں میں...',
  },
  ps: {
    phq9: 'په تېرو دوو اونیو کې مو لاندې ستونزې څو ځله تجربه کړې دي؟',
    gad7: 'په تېرو دوو اونیو کې مو څو ځله اندېښنه، اضطراب یا فشار احساس کړی دی؟',
    isi: 'په تېرو دوو اونیو کې خپل د خوب حالت څنګه ارزوئ؟',
    psst: 'د میاشتني عادت له پیل مخکې ورځو کې دا نښې څومره سختې وې؟',
    hmb: 'ستاسو په وروستیو میاشتنیو عادتونو کې...',
    endo: 'ستاسو په وروستیو دورو کې...',
    threeiq: 'په تېرو دریو میاشتو کې...',
  },
  es: {
    phq9: 'Durante las últimas 2 semanas, ¿con qué frecuencia te han molestado los siguientes problemas?',
    gad7: 'Durante las últimas 2 semanas, ¿con qué frecuencia te has sentido preocupada, nerviosa o tensa?',
    isi: 'Durante las últimas 2 semanas, ¿cómo valorarías tu patrón de sueño?',
    psst: 'En los días previos al inicio de tu periodo, ¿qué intensidad han tenido estos síntomas?',
    perinatal: 'Durante el último mes, en el embarazo o después del parto...',
    hmb: 'En tus últimos periodos...',
    endo: 'En tus últimos ciclos menstruales...',
    threeiq: 'En los últimos 3 meses...',
  },
  fr: {
    phq9: 'Au cours des 2 dernières semaines, à quelle fréquence avez-vous été gênée par les problèmes suivants ?',
    gad7: 'Au cours des 2 dernières semaines, à quelle fréquence vous êtes-vous sentie inquiète, nerveuse ou tendue ?',
    isi: 'Au cours des 2 dernières semaines, comment évalueriez-vous votre sommeil ?',
    psst: "Dans les jours précédant vos règles, quelle a été l'intensité de ces symptômes ?",
    perinatal: "Au cours du dernier mois, pendant la grossesse ou après l'accouchement...",
    hmb: 'Lors de vos dernières règles...',
    endo: 'Au cours de vos derniers cycles...',
    threeiq: 'Au cours des 3 derniers mois...',
  },
};

// Picker categories (2026-09-01, UI redesign — a deliberate product decision), moved here from Screening.jsx
// 2026-10-25 so the native apps read the same list (scripts/native-content.mjs) instead of a copy.
// The icons stay in Screening.jsx (GROUP_ICONS): they are components, and this module stays pure.
// ORDER MATTERS: ui-smoke's end-to-end vector clicks the FIRST rendered row and expects a
// zero-scoring likert result, which only phq9/gad7 give — so `mind` stays first and phq9 first in it
// (test/screening-groups.test.js pins both, and that every TOOLS_READY id is in exactly one group).
export const SCREEN_GROUP_TOOLS = [
  { id: 'mind', titleKey: 'screening.group.mind',
    tools: ['phq9', 'gad7', 'perinatal', 'psst', 'isi'] },
  { id: 'reproductive', titleKey: 'screening.group.reproductive',
    tools: ['uterine', 'cervical', 'endo', 'hmb', 'breast', 'threeiq'] },
  { id: 'general', titleKey: 'screening.group.general',
    tools: ['findrisc', 'cvd', 'iof', 'thyroid'] },
];

// What a tool's picker card shows: the title and line (CARD_OVERRIDES in Persian only, so an Arabic
// reader never gets Persian mixed into an Arabic card; else the website's card; else the tool's own
// name and lead, so a card is never empty), the clinical-code badge, the minutes estimate and the
// quiz's timeframe anchor in the reader's own language (TIMEFRAME_BY_LANG; none rather than another
// language's, same reason).
export function toolCard(id, lang, mod) {
  const tool = mod.SCREENING_TOOLS[id];
  const card = (mod.SCREENING_CARDS && mod.SCREENING_CARDS[id]) || {};
  const over = lang === 'fa' ? CARD_OVERRIDES[id] : null;
  return {
    title: (over && over.title) || card.title || tool.title,
    desc: (over && over.desc) || card.desc || tool.lead,
    code: CODE_OVERRIDES[id] || deriveClinicalCode(tool.title),
    minutes: estimateMinutes(tool.questions.length),
    timeframe: (TIMEFRAME_BY_LANG[lang] && TIMEFRAME_BY_LANG[lang][id]) || null,
  };
}
