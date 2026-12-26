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
  phq9: { title: 'خلق و افسردگی', desc: 'غم، خستگی مداوم، بی‌حوصلگی و به هم خوردن خواب و اشتها توی ۲ هفتهٔ اخیر.' },
  gad7: { title: 'اضطراب و دلشوره', desc: 'نگرانی مداوم، بی‌قراری و سخت بودن کنترل فکرهای اضطرابی.' },
  psst: { title: 'علائم خلقی و جسمی قبل از پریود', desc: 'تغییر شدید خلق، عصبانیت، اضطراب و افت کار یا درس توی روزهای قبل از پریود.' },
  isi: { title: 'خواب و بی‌خوابی', desc: 'سخت خوابیدن، بیدار شدن وسط شب یا زود بیدار شدن، و خستگی روز بعد.' },
  perinatal: { title: 'سلامت روان توی بارداری و بعد از زایمان', desc: 'چند سؤال سریع دربارهٔ غم، لذت نبردن از کارها، نگرانی و اضطراب.' },
  hmb: { title: 'خونریزی سنگین پریود', desc: 'عوض کردن زود به زود پد (هر ۱ تا ۲ ساعت)، لخته‌های بزرگ، پس دادن و علائم کم‌خونی.' },
  endo: { title: 'دردهای لگن و احتمال اندومتریوز', desc: 'درد شدید پریود، درد موقع رابطه یا اجابت مزاج، و درد لگنی که موندگار شده.' },
  threeiq: { title: 'نشت ادرار از کدوم نوعه؟', desc: 'نشت موقع سرفه، عطسه و ورزش (فشاری) یا نشت بعد از یه نیاز شدید و ناگهانی (فوریتی).' },
  cervical: { title: 'وقت پاپ‌اسمیر یا تست HPV رسیده؟', desc: 'بر اساس سن، سابقهٔ رابطهٔ جنسی و آخرین تستی که دادی.' },
  breast: { title: 'نشونه‌های هشدار سینه', desc: 'توده، تغییر شکل، تغییر پوست یا نوک سینه و ترشح خودبه‌خود.' },
  uterine: { title: 'خونریزی غیرعادی و سلامت رحم', desc: 'خونریزی بعد از یائسگی، لکه‌بینی بین پریودها و عوامل خطر.' },
  findrisc: { title: 'خطر دیابت نوع ۲ (۱۰ سال آینده)', desc: 'بر اساس سن، دور کمر، فعالیت بدنی، غذا و سابقهٔ خانوادگی.' },
  thyroid: { title: 'کم‌کاری و پرکاری تیروئید', desc: 'خستگی، تحمل نکردن سرما یا گرما، ریزش مو، تغییر وزن و نامنظم شدن پریود.' },
  iof: { title: 'خطر پوکی استخوان', desc: 'شکستگی با ضربهٔ سبک، کوتاه شدن قد، سابقهٔ خانوادگی و مصرف کورتون.' },
  cvd: { title: 'خطر بیماری قلب و عروق', desc: 'فشار خون بالا، سیگار، دیابت، کم‌تحرکی و سکتهٔ زودرس توی خانواده.' },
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
  phq9: 'توی ۲ هفتهٔ اخیر، چقدر با هر کدوم از این مشکل‌ها روبه‌رو شدی؟',
  gad7: 'توی ۲ هفتهٔ اخیر، چقدر نگرانی، دلشوره یا تنش داشتی؟',
  isi: 'توی ۲ هفتهٔ گذشته، خوابت چطور بوده؟',
  psst: 'توی روزهای قبل از پریود، این علائم چقدر شدید بودن؟',
  perinatal: 'توی ۱ ماه گذشته، توی بارداری یا بعد از زایمان...',
  hmb: 'توی پریودهای اخیرت...',
  endo: 'توی سیکل‌های اخیرت...',
  threeiq: 'توی ۳ ماه گذشته...',
};

// The same anchor in the other six languages (2026-11-29, product decision). Until then the line was
// Persian-only, so an Arabic, Urdu, Pashto, English, Spanish or French reader lost the one line that
// keeps answers consistent from question to question. Each line follows that language's own lead in
// screening.<lang>.js (its address form, its recall wording) and says the same recall window as the
// Persian line. NOT REVIEWED (the clinical-copy review list).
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
    phq9: 'پچھلے دو ہفتوں کے دوران آپ ان مسائل سے کتنی بار پریشان رہی ہیں؟',
    gad7: 'پچھلے دو ہفتوں کے دوران آپ نے کتنی بار فکر، گھبراہٹ یا تناؤ محسوس کیا؟',
    isi: 'پچھلے دو ہفتوں کے دوران آپ کی نیند کیسی رہی ہے؟',
    psst: 'ماہواری شروع ہونے سے پہلے کے دنوں میں یہ علامات کتنی شدید رہی ہیں؟',
    perinatal: 'پچھلے ایک مہینے میں، حمل کے دوران یا زچگی کے بعد...',
    hmb: 'آپ کی پچھلی چند ماہواریوں میں...',
    endo: 'آپ کی پچھلی چند ماہواریوں میں...',
    threeiq: 'پچھلے تین مہینوں میں...',
  },
  ps: {
    phq9: 'په تېرو دوو اونیو کې دې ستونزو څو ځله ځورولې یاست؟',
    gad7: 'په تېرو دوو اونیو کې مو څو ځله اندېښنه، ناارامي یا فشار احساس کړی دی؟',
    isi: 'په تېرو دوو اونیو کې مو خوب څنګه و؟',
    psst: 'د میاشتني عادت له پیل مخکې ورځو کې دا نښې څومره سختې وې؟',
    perinatal: 'په تېره یوه میاشت کې، د امیندوارۍ پر مهال یا له زېږون وروسته...',
    hmb: 'ستاسو په وروستیو میاشتنیو عادتونو کې...',
    endo: 'ستاسو په وروستیو میاشتنیو عادتونو کې...',
    threeiq: 'په تېرو دریو میاشتو کې...',
  },
  es: {
    phq9: 'Durante las últimas 2 semanas, ¿con qué frecuencia te han molestado los siguientes problemas?',
    gad7: 'Durante las últimas 2 semanas, ¿con qué frecuencia te has sentido preocupada, nerviosa o tensa?',
    isi: 'Durante las últimas 2 semanas, ¿cómo valorarías tu patrón de sueño?',
    psst: 'Los días antes de la regla, ¿con qué intensidad has tenido estos síntomas?',
    perinatal: 'Durante el último mes, en el embarazo o después del parto…',
    hmb: 'En tus últimas reglas…',
    endo: 'En tus últimos ciclos…',
    threeiq: 'En los últimos 3 meses…',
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
  hy: {
    phq9: 'Վերջին 2 շաբաթվա ընթացքում որքա՞ն հաճախ են քեզ անհանգստացրել այս խնդիրները։',
    gad7: 'Վերջին 2 շաբաթվա ընթացքում որքա՞ն հաճախ ես անհանգստացած, նյարդայնացած կամ լարված եղել։',
    isi: 'Ինչպե՞ս կգնահատես քունդ վերջին 2 շաբաթվա ընթացքում։',
    psst: 'Դաշտանից առաջ օրերին որքա՞ն ուժեղ են եղել այս ախտանշանները։',
    perinatal: 'Վերջին մեկ ամսում, հղիության ընթացքում կամ ծննդաբերությունից հետո...',
    hmb: 'Վերջին դաշտաններիդ ժամանակ...',
    endo: 'Վերջին ցիկլերիդ ընթացքում...',
    threeiq: 'Վերջին 3 ամսում...',
  },
};

// Languages whose questionnaires are WITHHELD as a whole: the page says why instead of listing tools, on all three
// platforms. Empty since 2026-12-23. Urdu and Pashto were here because their files asked different questions from the
// ones the code scores; both were rewritten from the Persian and test/health-text-parity.test.js now holds the shape.
// Add a language here to switch its questionnaires off; no data is deleted. Then re-run scripts/native-content.mjs.
export const WITHHELD_SCREENING_LANGS = [];
export const isScreeningWithheld = lang => WITHHELD_SCREENING_LANGS.includes(lang);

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
