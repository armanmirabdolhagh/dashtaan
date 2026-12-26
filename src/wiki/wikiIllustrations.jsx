import React from 'react';
import { toLocaleDigits } from '../format.js';

/* -------------------------------------------------------------------------
   1. CYCLE PHASES ILLUSTRATION (cycle-fundamentals, item 1)
   ------------------------------------------------------------------------- */
const CYCLE_PHASES_LABELS = {
  fa: {
    menses: 'خونریزی',
    follicular: 'فولیکولی',
    ovulation: 'تخمک‌گذاری',
    luteal: 'لوتئال',
    estrogen: 'استروژن',
    progesterone: 'پروژسترون',
    endometrium: 'دیوارهٔ رحم (اندومتر)',
    day: 'روز',
    caption: 'چهار فاز چرخهٔ قاعدگی، کنار بالا و پایین شدن هورمون‌ها و ضخامت دیوارهٔ رحم',
  },
  en: {
    menses: 'Menses',
    follicular: 'Follicular',
    ovulation: 'Ovulation',
    luteal: 'Luteal',
    estrogen: 'Estrogen',
    progesterone: 'Progesterone',
    endometrium: 'Endometrial lining',
    day: 'Day',
    caption: 'Correlation of the 4 menstrual cycle phases with hormonal shifts and uterine lining',
  },
  fr: {
    menses: 'Règles',
    follicular: 'Folliculaire',
    ovulation: 'Ovulation',
    luteal: 'Lutéale',
    estrogen: 'Œstrogène',
    progesterone: 'Progestérone',
    endometrium: 'Muqueuse de l’utérus (endomètre)',
    day: 'Jour',
    caption: 'Les 4 phases du cycle, les hormones et la muqueuse de l’utérus',
  },
  es: {
    menses: 'Regla',
    follicular: 'Folicular',
    ovulation: 'Ovulación',
    luteal: 'Lútea',
    estrogen: 'Estrógeno',
    progesterone: 'Progesterona',
    endometrium: 'Revestimiento del útero',
    day: 'Día',
    caption: 'Las 4 fases del ciclo, las hormonas y el revestimiento del útero',
  },
  ar: {
    menses: 'الحيض',
    follicular: 'الجرابية',
    ovulation: 'الإباضة',
    luteal: 'الأصفرية',
    estrogen: 'إستروجين',
    progesterone: 'بروجستيرون',
    endometrium: 'بطانة الرحم',
    day: 'يوم',
    caption: 'ترابط الأطوار الأربعة للدورة مع التغيرات الهرمونية وبطانة الرحم',
  },
  ur: {
    menses: 'حیض',
    follicular: 'فولیکولر',
    ovulation: 'بیضہ ریزی',
    luteal: 'لوٹیل',
    estrogen: 'ایسٹروجن',
    progesterone: 'پروجیسٹرون',
    endometrium: 'رحم کی پرت',
    day: 'دن',
    caption: 'ماہواری کے چار مراحل، ہارمونز اور بچہ دانی کی پرت میں تبدیلیاں',
  },
  ps: {
    menses: 'حیض',
    follicular: 'فولیکولر',
    ovulation: 'تخمه اېستنه',
    luteal: 'لوټیل',
    estrogen: 'ایستروجن',
    progesterone: 'پروجسترون',
    endometrium: 'د رحم استر',
    day: 'ورځ',
    caption: 'د میاشتني دورې د څلورو پړاوونو تړاو له هورموني بدلونونو او د رحم له استر سره',
  },
  hy: {
    menses: 'Դաշտան',
    follicular: 'Ֆոլիկուլային',
    ovulation: 'Ձվազատ.',
    luteal: 'Լյուտեինային',
    estrogen: 'Էստրոգեն',
    progesterone: 'Պրոգեստերոն',
    endometrium: 'Արգանդի լորձաթաղանթ',
    day: 'Օր',
    caption: 'Ցիկլի 4 փուլը, հորմոններն ու արգանդի լորձաթաղանթը',
  },
};

export function CyclePhasesIllustration({ lang = 'fa' }) {
  const l = CYCLE_PHASES_LABELS[lang] || CYCLE_PHASES_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-line estrogen" />
          <span>{l.estrogen}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-line progesterone" />
          <span>{l.progesterone}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch endometrium" />
          <span>{l.endometrium}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 210" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <g className="wiki-svg-phases">
          <rect x="50" y="8" width="62" height="26" rx="6" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" />
          <text x="81" y="25" textAnchor="middle" fill="var(--signal-text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
            {l.menses}
          </text>
          <rect x="116" y="8" width="116" height="26" rx="6" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1" />
          <text x="174" y="25" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
            {l.follicular}
          </text>
          <rect x="236" y="8" width="52" height="26" rx="6" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1.5" />
          <text x="262" y="25" textAnchor="middle" fill="var(--violet)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
            {l.ovulation}
          </text>
          <rect x="292" y="8" width="198" height="26" rx="6" fill="var(--pms-soft)" stroke="var(--pms-line)" strokeWidth="1" />
          <text x="391" y="25" textAnchor="middle" fill="var(--pms-color)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
            {l.luteal}
          </text>
        </g>

        <line x1="50" y1="135" x2="490" y2="135" stroke="var(--line)" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="262" y1="34" x2="262" y2="175" stroke="var(--violet-line)" strokeWidth="1" strokeDasharray="2 2" opacity="0.65" />

        <path
          d="M 50 122 C 90 120, 130 112, 175 92 C 210 74, 240 45, 256 45 C 263 45, 264 78, 270 94 C 285 115, 330 82, 375 75 C 415 68, 450 82, 470 108 C 480 120, 485 122, 490 122"
          fill="none"
          stroke="var(--violet)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M 50 130 C 115 130, 240 130, 262 128 C 285 118, 315 62, 365 50 C 395 42, 430 50, 455 80 C 472 108, 482 128, 490 130"
          fill="none"
          stroke="var(--pms-color)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        <path
          d="M 50 152 C 70 156, 95 168, 115 170 C 150 168, 200 158, 262 152 C 320 144, 380 140, 420 142 C 455 144, 475 148, 490 152 L 490 175 L 50 175 Z"
          fill="var(--signal-soft)"
          opacity="0.75"
        />
        <path
          d="M 50 152 C 70 156, 95 168, 115 170 C 150 168, 200 158, 262 152 C 320 144, 380 140, 420 142 C 455 144, 475 148, 490 152"
          fill="none"
          stroke="var(--signal-line)"
          strokeWidth="1.5"
        />

        <line x1="50" y1="175" x2="490" y2="175" stroke="var(--line-strong)" strokeWidth="1" />
        <line x1="50" y1="175" x2="50" y2="181" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="50" y="196" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {l.day} {toLocaleDigits('1', lang)}
        </text>
        <line x1="115" y1="175" x2="115" y2="181" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="115" y="196" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('5', lang)}
        </text>
        <line x1="262" y1="175" x2="262" y2="183" stroke="var(--violet)" strokeWidth="2" />
        <text x="262" y="196" textAnchor="middle" fill="var(--violet)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {toLocaleDigits('14', lang)}
        </text>
        <line x1="375" y1="175" x2="375" y2="181" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="375" y="196" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('21', lang)}
        </text>
        <line x1="490" y1="175" x2="490" y2="181" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="490" y="196" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('28', lang)}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   2. BLEEDING VOLUME ILLUSTRATION (bleeding-volume, item 0)
   ------------------------------------------------------------------------- */
const BLEEDING_VOLUME_LABELS = {
  fa: {
    light: 'خونریزی کم (< ۵)',
    normal: 'طبیعی (۵ تا ۸۰)',
    average: 'میانگین معمول (۳۰ تا ۶۰)',
    heavy: 'خونریزی شدید (> ۸۰)',
    anemiaRisk: 'هشدار کم‌خونی',
    unit: 'میلی‌لیتر',
    caption: 'بازه‌های حجم خونریزی قاعدگی در پژوهش‌ها و مرز ۸۰ میلی‌لیتر برای خونریزی سنگین',
  },
  en: {
    light: 'Light (< 5)',
    normal: 'Normal (5–80)',
    average: 'Typical average (30–60)',
    heavy: 'Heavy (> 80)',
    anemiaRisk: 'Anemia risk',
    unit: 'mL',
    caption: 'Menstrual blood-loss ranges used in research, with the 80 ml heavy-bleeding threshold',
  },
  fr: {
    light: 'Léger (< 5)',
    normal: 'Normal (5–80)',
    average: 'Moyenne (30–60)',
    heavy: 'Abondant (> 80)',
    anemiaRisk: 'Risque d’anémie',
    unit: 'mL',
    caption: 'Volume des règles : les repères de la recherche, avec le seuil de 80 ml pour les règles abondantes',
  },
  es: {
    light: 'Ligero (< 5)',
    normal: 'Normal (5–80)',
    average: 'Lo más común (30–60)',
    heavy: 'Abundante (> 80)',
    anemiaRisk: 'Riesgo de anemia',
    unit: 'mL',
    caption: 'Cantidad de sangrado: rangos usados en investigación y límite de 80 ml de sangrado abundante',
  },
  ar: {
    light: 'خفيف (< ٥)',
    normal: 'طبيعي (٥ إلى ٨٠)',
    average: 'المتوسط المعتاد (٣٠ إلى ٦٠)',
    heavy: 'غزير (> ٨٠)',
    anemiaRisk: 'خطر فقر الدم',
    unit: 'مل',
    caption: 'نطاقات حجم دم الحيض المستخدمة في الأبحاث وعتبة 80 مل للنزيف الغزير',
  },
  ur: {
    light: 'کم (< ۵)',
    normal: 'معمول (۵ تا ۸۰)',
    average: 'عام اوسط (۳۰ تا ۶۰)',
    heavy: 'زیادہ / شدید (> ۸۰)',
    anemiaRisk: 'خون کی کمی کا خطرہ',
    unit: 'ملی لیٹر',
    caption: 'تحقیق میں استعمال ہونے والے حیض کے خون کے حجم اور زیادہ بہاؤ کی ۸۰ ملی لیٹر کی حد',
  },
  ps: {
    light: 'لږ (< ۵)',
    normal: 'نورمال (۵ تر ۸۰)',
    average: 'معمول اوسط (۳۰ تر ۶۰)',
    heavy: 'ډېر (> ۸۰)',
    anemiaRisk: 'د انیمیا د خطر حد',
    unit: 'ملي لیتر',
    caption: 'په څېړنو کې د میاشتني وینې د حجم واټنونه او د درنې وینې ۸۰ ملي لیټره حد',
  },
  hy: {
    light: 'Քիչ (< 5)',
    normal: 'Նորմալ (5–80)',
    average: 'Միջին (30–60)',
    heavy: 'Առատ (> 80)',
    anemiaRisk: 'Սակավարյունության ռիսկ',
    unit: 'մլ',
    caption: 'Դաշտանի արյան ծավալը հետազոտություններում և առատ արյունահոսության 80 մլ սահմանը',
  },
};

export function BleedingVolumeIllustration({ lang = 'fa' }) {
  const l = BLEEDING_VOLUME_LABELS[lang] || BLEEDING_VOLUME_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch normal" />
          <span>{l.normal}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch average" />
          <span>{l.average}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch heavy" />
          <span>{l.heavy}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 140" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <rect x="180" y="10" width="136" height="22" rx="5" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1" />
        <text x="248" y="25" textAnchor="middle" fill="var(--violet)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.average}
        </text>

        <rect x="396" y="10" width="94" height="22" rx="5" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" />
        <text x="443" y="25" textAnchor="middle" fill="var(--signal-text)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.anemiaRisk}
        </text>

        <rect x="50" y="42" width="440" height="28" rx="6" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <rect x="50" y="42" width="22" height="28" rx="6" fill="var(--surface)" />
        <rect x="72" y="42" width="330" height="28" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1" />
        <rect x="182" y="42" width="132" height="28" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1" />
        <rect x="402" y="42" width="88" height="28" rx="6" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" />

        <line x1="50" y1="70" x2="490" y2="70" stroke="var(--line-strong)" strokeWidth="1" />
        <line x1="50" y1="70" x2="50" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="50" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('0', lang)}
        </text>
        <line x1="72" y1="70" x2="72" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="72" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('5', lang)}
        </text>
        <line x1="182" y1="70" x2="182" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="182" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('30', lang)}
        </text>
        <line x1="314" y1="70" x2="314" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="314" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('60', lang)}
        </text>
        <line x1="402" y1="70" x2="402" y2="80" stroke="var(--signal)" strokeWidth="2" />
        <text x="402" y="91" textAnchor="middle" fill="var(--signal-text)" fontSize="11" fontWeight="700" fontFamily="var(--fa)">
          {toLocaleDigits('80', lang)}
        </text>
        <line x1="490" y1="70" x2="490" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="490" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          +{toLocaleDigits('100', lang)}
        </text>
        <text x="270" y="114" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          ({l.unit})
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   3. FERTILE WINDOW ILLUSTRATION (conception, item 0)
   ------------------------------------------------------------------------- */
const FERTILE_WINDOW_LABELS = {
  fa: {
    window: 'پنجرهٔ ۶ روزهٔ باروری',
    sperm: 'بقای اسپرم (تا ۵ روز)',
    ovum: 'بقای تخمک (۱۲ تا ۲۴ ساعت)',
    spermSpan: 'بقای اسپرم: تا ۵ روز منتظر می‌ماند',
    ovumSpan: 'بقای تخمک: ۱ روز',
    ovulation: 'تخمک‌گذاری',
    peak: 'بیشترین شانس لقاح (۲ روز قبل)',
    day: 'روز',
    low: 'کم',
    moderate: 'متوسط',
    peakBadge: 'اوج',
    closed: 'بسته',
    caption: 'پنجرهٔ باروری: شانس بارداری از ۵ روز قبل از تخمک‌گذاری (بقای اسپرم) تا ۱ روز پس از آن',
  },
  en: {
    window: '6-day fertile window',
    sperm: 'Sperm lifespan (up to 5 days)',
    ovum: 'Egg lifespan (12–24 hours)',
    spermSpan: 'Sperm survival: waits up to 5 days',
    ovumSpan: 'Egg viability: 1 day',
    ovulation: 'Ovulation',
    peak: 'Peak fertility (2 days before)',
    day: 'Day',
    low: 'Low',
    moderate: 'Medium',
    peakBadge: 'Peak',
    closed: 'Closed',
    caption: 'Fertile window: conception probability from 5 days prior (sperm survival) to 1 day post-ovulation',
  },
  fr: {
    window: 'Fenêtre fertile (6 jours)',
    sperm: 'Survie des spermatozoïdes (jusqu’à 5 j)',
    ovum: 'Survie de l’ovule (12–24 h)',
    spermSpan: 'Survie des spermatozoïdes : jusqu’à 5 j',
    ovumSpan: 'Survie de l’ovule : 1 j',
    ovulation: 'Ovulation',
    peak: 'Pic de fertilité (2 jours avant)',
    day: 'Jour',
    low: 'Faible',
    moderate: 'Moyen',
    peakBadge: 'Pic',
    closed: 'Fermé',
    caption: 'Fenêtre fertile : la probabilité de grossesse, de 5 jours avant l’ovulation à 1 jour après',
  },
  es: {
    window: 'Ventana fértil (6 días)',
    sperm: 'Esperma: hasta 5 días',
    ovum: 'Óvulo: 12–24 h',
    spermSpan: 'Espermatozoides: hasta 5 días',
    ovumSpan: 'Óvulo: 1 día',
    ovulation: 'Ovulación',
    peak: 'Máxima fertilidad (2 días antes)',
    day: 'Día',
    low: 'Bajo',
    moderate: 'Medio',
    peakBadge: 'Pico',
    closed: 'Cerrado',
    caption: 'Ventana fértil: probabilidad de embarazo desde 5 días antes hasta 1 día después de la ovulación',
  },
  ar: {
    window: 'نافذة الخصوبة (٦ أيام)',
    sperm: 'بقاء الحيوانات المنوية (حتى ٥ أيام)',
    ovum: 'بقاء البويضة (١٢ إلى ٢٤ ساعة)',
    spermSpan: 'بقاء النطاف: ينتظر حتى ٥ أيام',
    ovumSpan: 'بقاء البويضة: يوم واحد',
    ovulation: 'التبويض',
    peak: 'أعلى فرصة للإخصاب (يومان قبل التبويض)',
    day: 'يوم',
    low: 'منخفض',
    moderate: 'متوسط',
    peakBadge: 'ذروة',
    closed: 'مغلق',
    caption: 'النافذة الخصبة: فرصة الحمل من ٥ أيام قبل الإباضة (بقاء الحيوانات المنوية) حتى يوم واحد بعدها',
  },
  ur: {
    window: 'زرخیزی کی ۶ روزہ مدت',
    sperm: 'اسپرم کی زندگی (۵ دن تک)',
    ovum: 'بیضے کی زندگی (۱۲ تا ۲۴ گھنٹے)',
    spermSpan: 'سپرم کی بقا: ۵ دن تک انتظار',
    ovumSpan: 'بیضے کی بقا: ۱ دن',
    ovulation: 'بیضہ ریزی',
    peak: 'باروری کا عروج (۲ دن پہلے)',
    day: 'دن',
    low: 'کم',
    moderate: 'درمیانہ',
    peakBadge: 'عروج',
    closed: 'بند',
    caption: 'زرخیزی کا دورانیہ: بیضہ ریزی سے ۵ دن پہلے سے لے کر ۱ دن بعد تک حمل کا امکان',
  },
  ps: {
    window: 'د بارورۍ ۶ ورځنۍ کړکۍ',
    sperm: 'د سپرم پاتې کېدل (تر ۵ ورځو)',
    ovum: 'د هګۍ بقا (۱۲ تر ۲۴ ساعته)',
    spermSpan: 'د سپرم پایښت: تر ۵ ورځو انتظار',
    ovumSpan: 'د هګۍ پایښت: ۱ ورځ',
    ovulation: 'تخمه اېستنه',
    peak: 'د بارورۍ لوړ چانس (۲ ورځې مخکې)',
    day: 'ورځ',
    low: 'ټیټ',
    moderate: 'منځنی',
    peakBadge: 'لوړ',
    closed: 'پای',
    caption: 'د بارورۍ کړکۍ: د تخمک‌ګذارۍ له ۵ ورځې مخکې تر ۱ ورځې وروسته د امیندوارۍ چانس',
  },
  hy: {
    window: '6 բեղմնավոր օր',
    sperm: 'Սերմնաբջիջն ապրում է մինչև 5 օր',
    ovum: 'Ձվաբջիջն ապրում է 12–24 ժամ',
    spermSpan: 'Սերմնաբջիջ. սպասում է մինչև 5 օր',
    ovumSpan: 'Ձվաբջիջ՝ 1 օր',
    ovulation: 'Ձվազատ.',
    peak: 'Գագաթնակետ (2 օր առաջ)',
    day: 'Օր',
    low: 'Ցածր',
    moderate: 'Միջին',
    peakBadge: 'Բարձր',
    closed: 'Փակ',
    caption: 'Բեղմնավոր օրերը. հղիանալու հավանականությունը ձվազատումից 5 օր առաջից մինչև 1 օր հետո',
  },
};

export function FertileWindowIllustration({ lang = 'fa' }) {
  const l = FERTILE_WINDOW_LABELS[lang] || FERTILE_WINDOW_LABELS.fa;

  const cols = [
    { day: '-5', pct: '10%', height: 16, status: l.low, peak: false, ov: false },
    { day: '-4', pct: '15%', height: 22, status: l.moderate, peak: false, ov: false },
    { day: '-3', pct: '20%', height: 30, status: l.moderate, peak: false, ov: false },
    { day: '-2', pct: '28%', height: 44, status: l.peakBadge, peak: true, ov: false },
    { day: '-1', pct: '30%', height: 48, status: l.peakBadge, peak: true, ov: false },
    { day: '0', pct: '20%', height: 32, status: l.ovulation, peak: false, ov: true },
    { day: '+1', pct: '0%', height: 6, status: l.closed, peak: false, ov: false, closed: true },
  ];

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch fertile-window" />
          <span>{l.window}</span>
        </span>
        <span className="wiki-legend-line sperm" />
        <span className="wiki-legend-item">
          <span>{l.sperm}</span>
        </span>
        <span className="wiki-legend-line ovum" />
        <span className="wiki-legend-item">
          <span>{l.ovum}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 180" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        {/* Top Lifespan Indicators */}
        {/* Sperm Survival: Days -5 to 0 */}
        <rect x="24" y="6" width="418" height="22" rx="6" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1" />
        <ellipse cx="38" cy="17" rx="4" ry="2.5" fill="var(--violet)" />
        <path d="M 34 17 C 30 14, 28 20, 24 17" stroke="var(--violet)" strokeWidth="1" strokeLinecap="round" />
        <text x="233" y="21" textAnchor="middle" fill="var(--violet)" fontSize="9.5" fontWeight="600" fontFamily="var(--fa)">
          {l.spermSpan}
        </text>

        {/* Egg Viability: Days 0 to +1 */}
        <rect x="374" y="6" width="138" height="22" rx="6" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" />
        <circle cx="386" cy="17" r="4" fill="none" stroke="var(--signal)" strokeWidth="1.5" />
        <circle cx="386" cy="17" r="1.5" fill="var(--signal)" />
        <text x="448" y="21" textAnchor="middle" fill="var(--signal-text)" fontSize="9.5" fontWeight="600" fontFamily="var(--fa)">
          {l.ovumSpan}
        </text>

        {/* 7 Daily Columns */}
        {cols.map((c, i) => {
          const colX = 24 + i * 70;
          const colW = 68;
          const cardFill = c.peak
            ? 'var(--fertile)'
            : c.ov
            ? 'var(--violet-soft)'
            : 'var(--surface-2)';
          const cardStroke = c.peak
            ? 'var(--follicular)'
            : c.ov
            ? 'var(--violet)'
            : 'var(--line)';
          const strokeW = c.peak || c.ov ? '1.5' : '1';
          const dash = c.closed ? '3 3' : 'none';

          const barY = 120 - c.height;
          const barFill = c.peak
            ? 'var(--follicular)'
            : c.ov
            ? 'var(--violet)'
            : c.closed
            ? 'var(--line-strong)'
            : 'var(--violet)';
          const barOpacity = c.closed ? '0.2' : c.peak ? '1' : '0.7';

          const dayText = c.day === '0'
            ? '0 • ' + l.ovulation.slice(0, 6)
            : c.day.startsWith('-')
            ? '-' + toLocaleDigits(c.day.slice(1), lang)
            : '+' + toLocaleDigits(c.day.slice(1), lang);

          return (
            <g key={c.day}>
              <rect
                x={colX}
                y="36"
                width={colW}
                height="128"
                rx="8"
                fill={cardFill}
                stroke={cardStroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
              />
              <rect
                x={colX + 8}
                y="42"
                width={colW - 16}
                height="18"
                rx="4"
                fill="var(--surface)"
              />
              <text
                x={colX + colW / 2}
                y="55"
                textAnchor="middle"
                fill={c.ov ? 'var(--violet)' : 'var(--text)'}
                fontSize={c.ov ? '9' : '10'}
                fontWeight={c.ov || c.peak ? '700' : '500'}
                fontFamily="var(--fa)"
              >
                {dayText}
              </text>
              <rect
                x={colX + 23}
                y="68"
                width="22"
                height="52"
                rx="11"
                fill="var(--surface)"
                stroke="var(--line)"
                strokeWidth="1"
              />
              <rect
                x={colX + 23}
                y={barY}
                width="22"
                height={c.height}
                rx={Math.min(c.height / 2, 11)}
                fill={barFill}
                opacity={barOpacity}
              />
              <text
                x={colX + colW / 2}
                y={barY - 3}
                textAnchor="middle"
                fill={c.peak ? 'var(--follicular)' : 'var(--text-dim)'}
                fontSize="9"
                fontWeight={c.peak ? '700' : '500'}
                fontFamily="var(--fa)"
              >
                {toLocaleDigits(c.pct, lang)}
              </text>
              <rect
                x={colX + 6}
                y="132"
                width={colW - 12}
                height="18"
                rx="4"
                fill={c.peak ? 'var(--follicular)' : c.ov ? 'var(--violet)' : 'var(--surface)'}
              />
              <text
                x={colX + colW / 2}
                y="144"
                textAnchor="middle"
                fill={c.peak || c.ov ? '#fff' : 'var(--text-dim)'}
                fontSize={c.ov ? '8' : '8.5'}
                fontWeight={c.peak || c.ov ? '600' : '400'}
                fontFamily="var(--fa)"
              >
                {c.status}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   3b. OVULATION VARIABILITY ILLUSTRATION (conception, item 1)
   ------------------------------------------------------------------------- */
const OVULATION_VARIABILITY_LABELS = {
  fa: {
    cycleA: 'چرخهٔ ۲۶ روزه (تخمک‌گذاری روز ۱۲)',
    cycleB: 'چرخهٔ ۳۴ روزه (تخمک‌گذاری روز ۲۰)',
    follicular: 'فاز فولیکولی (متغیر: ۱۰ تا ۲۲ روز)',
    luteal: 'فاز لوتئال (ثابت‌تر: حدود ۱۴ روز)',
    ovulation: 'تخمک‌گذاری',
    nextPeriod: 'پریود بعدی',
    caption: 'چرا روز تخمک‌گذاری جابه‌جا می‌شود: طول چرخه بیشتر به‌خاطر فاز فولیکولی تغییر می‌کند و فاز لوتئال معمولاً ثابت‌تر است',
  },
  en: {
    cycleA: '26-day cycle (Ovulation Day 12)',
    cycleB: '34-day cycle (Ovulation Day 20)',
    follicular: 'Follicular phase (variable: 10–22 days)',
    luteal: 'Luteal phase (fixed: ~14 days)',
    ovulation: 'Ovulation',
    nextPeriod: 'Next period',
    caption: 'Ovulation timing: cycle length shifts in the follicular phase; the luteal phase remains consistently ~14 days',
  },
  fr: {
    cycleA: 'Cycle de 26 jours (ovulation J12)',
    cycleB: 'Cycle de 34 jours (ovulation J20)',
    follicular: 'Phase folliculaire (variable : 10–22 j)',
    luteal: 'Phase lutéale (fixe : ~14 j)',
    ovulation: 'Ovulation',
    nextPeriod: 'Règles suivantes',
    caption: 'Pourquoi la date d’ovulation varie : la phase folliculaire change d’un cycle à l’autre, la phase lutéale reste stable (~14 j)',
  },
  es: {
    cycleA: 'Ciclo de 26 días (ovulación: día 12)',
    cycleB: 'Ciclo de 34 días (ovulación: día 20)',
    follicular: 'Fase folicular (variable: 10–22 d)',
    luteal: 'Fase lútea (fija: ~14 días)',
    ovulation: 'Ovulación',
    nextPeriod: 'Siguiente regla',
    caption: 'Por qué cambia el día de la ovulación: la fase folicular varía; la lútea se mantiene fija (~14 días)',
  },
  ar: {
    cycleA: 'دورة ٢٦ يوماً (التبويض اليوم ١٢)',
    cycleB: 'دورة ٣٤ يوماً (التبويض اليوم ٢٠)',
    follicular: 'الطور الجريبي (متغير: ١٠-٢٢ يوماً)',
    luteal: 'الطور الأصفري (ثابت: ~١٤ يوماً)',
    ovulation: 'التبويض',
    nextPeriod: 'الدورة القادمة',
    caption: 'تغير موعد التبويض: يعتمد طول الدورة على الطور الجريبي، بينما يظل الطور الأصفري ثابتاً لنحو ١٤ يوماً',
  },
  ur: {
    cycleA: '۲۶ روزہ دورانیہ (بیضہ ریزی دن ۱۲)',
    cycleB: '۳۴ روزہ دورانیہ (بیضہ ریزی دن ۲۰)',
    follicular: 'فولیکولر مرحلہ (متغیر: ۱۰ تا ۲۲ دن)',
    luteal: 'لوٹیئل مرحلہ (مستقل: تقریباً ۱۴ دن)',
    ovulation: 'بیضہ ریزی',
    nextPeriod: 'اگلی ماہواری',
    caption: 'بیضہ ریزی میں تغیر: چکر کی لمبائی فولیکولر مرحلے سے بدلتی ہے جبکہ لوٹیئل مرحلہ عموماً ۱۴ دن مستقل رہتا ہے',
  },
  ps: {
    cycleA: 'د ۲۶ ورځو دوره (د تخمک‌ګذارۍ ۱۲مه ورځ)',
    cycleB: 'د ۳۴ ورځو دوره (د تخمک‌ګذارۍ ۲۰مه ورځ)',
    follicular: 'فولیکولر پړاو (بدلېدونکی: ۱۰ تر ۲۲ ورځې)',
    luteal: 'لوټیال پړاو (ثابت: شاوخوا ۱۴ ورځې)',
    ovulation: 'تخمک‌ګذاري',
    nextPeriod: 'راتلونکی پړاو',
    caption: 'د تخمک‌ګذارۍ بدلون: د دورې اوږدوالی په فولیکولر پړاو پورې اړه لري، په داسې حال کې چې لوټیال پړاو شاوخوا ۱۴ ورځې ثابت وي',
  },
  hy: {
    cycleA: '26 օրյա ցիկլ (ձվազատում՝ 12-րդ օր)',
    cycleB: '34 օրյա ցիկլ (ձվազատում՝ 20-րդ օր)',
    follicular: 'Ֆոլիկուլային (փոփոխվող՝ 10–22 օր)',
    luteal: 'Լյուտեինային (կայուն՝ ~14 օր)',
    ovulation: 'Ձվազատում',
    nextPeriod: 'Հաջորդ դաշտան',
    caption: 'Ե՞րբ է ձվազատումը. ֆոլիկուլային փուլի տևողությունը փոխվում է, լյուտեինայինը մնում է մոտ 14 օր',
  },
};

export function OvulationVariabilityIllustration({ lang = 'fa' }) {
  const l = OVULATION_VARIABILITY_LABELS[lang] || OVULATION_VARIABILITY_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch follicular" />
          <span>{l.follicular}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch luteal" />
          <span>{l.luteal}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 155" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        {/* Cycle A: 26 days */}
        <text x="32" y="20" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.cycleA}
        </text>
        <rect x="32" y="28" width="180" height="26" rx="6" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <text x="122" y="44" textAnchor="middle" fill="var(--violet)" fontSize="9.5" fontWeight="500" fontFamily="var(--fa)">
          {toLocaleDigits('12', lang)} {l.day}
        </text>

        <circle cx="212" cy="41" r="9" fill="var(--violet)" />
        <text x="212" y="45" textAnchor="middle" fill="#fff" fontSize="8" fontWeight="700" fontFamily="var(--fa)">
          {l.ovulation.slice(0, 1)}
        </text>

        <rect x="221" y="28" width="210" height="26" rx="6" fill="var(--pms-soft)" stroke="var(--pms-color)" strokeWidth="1.5" />
        <text x="326" y="44" textAnchor="middle" fill="var(--pms-color)" fontSize="9.5" fontWeight="600" fontFamily="var(--fa)">
          {toLocaleDigits('14', lang)} {l.day} ({l.luteal.split(' ')[0]})
        </text>

        {/* Cycle B: 34 days */}
        <text x="32" y="80" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.cycleB}
        </text>
        <rect x="32" y="88" width="260" height="26" rx="6" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <text x="162" y="104" textAnchor="middle" fill="var(--violet)" fontSize="9.5" fontWeight="500" fontFamily="var(--fa)">
          {toLocaleDigits('20', lang)} {l.day}
        </text>

        <circle cx="292" cy="101" r="9" fill="var(--violet)" />
        <text x="292" y="105" textAnchor="middle" fill="#fff" fontSize="8" fontWeight="700" fontFamily="var(--fa)">
          {l.ovulation.slice(0, 1)}
        </text>

        <rect x="301" y="88" width="210" height="26" rx="6" fill="var(--pms-soft)" stroke="var(--pms-color)" strokeWidth="1.5" />
        <text x="406" y="104" textAnchor="middle" fill="var(--pms-color)" fontSize="9.5" fontWeight="600" fontFamily="var(--fa)">
          {toLocaleDigits('14', lang)} {l.day} ({l.luteal.split(' ')[0]})
        </text>

        {/* Shift guideline */}
        <path d="M 212 52 L 212 72 M 292 68 L 292 88 M 212 60 L 292 78" stroke="var(--violet)" strokeWidth="1" strokeDasharray="2 2" />
        <text x="252" y="66" textAnchor="middle" fill="var(--violet)" fontSize="8.5" fontFamily="var(--fa)">
          +{toLocaleDigits('8', lang)} {l.day}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   4. VAGINAL pH SPECTRUM ILLUSTRATION (vaginal-microbiome, item 1)
   ------------------------------------------------------------------------- */
const VAGINAL_PH_LABELS = {
  fa: {
    optimal: 'اسیدی محافظ (۳.۸ تا ۴.۵)',
    risk: 'مستعد اختلال و عفونت (> ۴.۵)',
    lacto: 'سپر اسید لاکتیک (لاکتوباسیل‌ها)',
    neutral: 'خنثی (آب / خون)',
    caption: 'اسیدیتهٔ واژن (pH): باکتری‌های مفید محیط را اسیدی و محافظ نگه می‌دارند',
  },
  en: {
    optimal: 'Protective acidic (3.8–4.5)',
    risk: 'Dysbiosis & infection risk (> 4.5)',
    lacto: 'Lactic acid barrier (Lactobacilli)',
    neutral: 'Neutral (Water / Blood)',
    caption: 'Vaginal pH spectrum: protective acidic barrier maintained by beneficial flora',
  },
  fr: {
    optimal: 'Acidité protectrice (3,8–4,5)',
    risk: 'Risque de déséquilibre (> 4,5)',
    lacto: 'Acide lactique (lactobacilles)',
    neutral: 'Neutre (eau, sang)',
    caption: 'Le pH du vagin : les lactobacilles entretiennent une acidité protectrice',
  },
  es: {
    optimal: 'Acidez protectora (3.8–4.5)',
    risk: 'Riesgo de desequilibrio (> 4.5)',
    lacto: 'Ácido láctico (lactobacilos)',
    neutral: 'Neutro (Agua / Sangre)',
    caption: 'El pH de la vagina: una barrera ácida que mantienen las bacterias buenas',
  },
  ar: {
    optimal: 'حموضة واقية (٣.٨ إلى ٤.٥)',
    risk: 'عرضة للخلل والعدوى (> ٤.٥)',
    lacto: 'درع حمض اللاكتيك (العصيات اللبنية)',
    neutral: 'متعادل (ماء / دم)',
    caption: 'مقياس درجة الحموضة المهبلية (pH): الحاجز الحمضي الواقي للبكتيريا النافعة',
  },
  ur: {
    optimal: 'حفاظتی تیزابیت (۳.۸ تا ۴.۵)',
    risk: 'انفیکشن کا خطرہ (> ۴.۵)',
    lacto: 'لیکٹک ایسڈ کی حفاظتی تہہ',
    neutral: 'معتدل (پانی / خون)',
    caption: 'ویجائنا کا pH پیمانہ: مفید بیکٹیریا کی طرف سے قائم کردہ حفاظتی تیزابی نظام',
  },
  ps: {
    optimal: 'محافظتي تېزابیت (۳.۸ تر ۴.۵)',
    risk: 'د انتان او ناروغۍ خطر (> ۴.۵)',
    lacto: 'د لاکټیک اسید ډال',
    neutral: 'بې‌پرې / خنثی (اوبه / وینه)',
    caption: 'د اندام نهاني د pH پیمانه: د ګټورو باکتریاوو لخوا ساتل شوی تېزابي دفاعي سیستم',
  },
  hy: {
    optimal: 'Պաշտպանող թթվային (3.8–4.5)',
    risk: 'Վարակի ռիսկ (> 4.5)',
    lacto: 'Կաթնաթթվի պաշտպանություն',
    neutral: 'Չեզոք (ջուր / արյուն)',
    caption: 'Հեշտոցի pH-ը. օգտակար մանրէները պահպանում են թթվային միջավայրը, որը պաշտպանում է վարակներից',
  },
};

export function VaginalPhIllustration({ lang = 'fa' }) {
  const l = VAGINAL_PH_LABELS[lang] || VAGINAL_PH_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch ph-optimal" />
          <span>{l.optimal}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch ph-risk" />
          <span>{l.risk}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 145" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <rect x="75" y="10" width="175" height="22" rx="5" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1" />
        <text x="162" y="25" textAnchor="middle" fill="var(--text)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.lacto}
        </text>
        <rect x="260" y="10" width="170" height="22" rx="5" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" />
        <text x="345" y="25" textAnchor="middle" fill="var(--signal-text)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.risk}
        </text>

        <rect x="50" y="42" width="440" height="28" rx="6" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <rect x="50" y="42" width="78" height="28" rx="6" fill="var(--surface)" />
        <rect x="128" y="42" width="69" height="28" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <rect x="197" y="42" width="293" height="28" rx="6" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" />

        <line x1="50" y1="70" x2="490" y2="70" stroke="var(--line-strong)" strokeWidth="1" />
        <line x1="50" y1="70" x2="50" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="50" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('3.0', lang)}
        </text>
        <line x1="128" y1="70" x2="128" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="128" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('3.8', lang)}
        </text>
        <line x1="197" y1="70" x2="197" y2="80" stroke="var(--signal)" strokeWidth="2" />
        <text x="197" y="91" textAnchor="middle" fill="var(--signal-text)" fontSize="11" fontWeight="700" fontFamily="var(--fa)">
          {toLocaleDigits('4.5', lang)}
        </text>
        <line x1="294" y1="70" x2="294" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="294" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('5.5', lang)}
        </text>
        <line x1="441" y1="70" x2="441" y2="76" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="441" y="90" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('7.0', lang)}
        </text>
        <text x="441" y="106" textAnchor="middle" fill="var(--text-dim)" fontSize="9" fontFamily="var(--fa)">
          {l.neutral}
        </text>
        <text x="270" y="122" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          pH
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   5. CONTRACEPTION EFFICACY ILLUSTRATION (contraception, item 0)
   ------------------------------------------------------------------------- */
const CONTRACEPTION_EFFICACY_LABELS = {
  fa: {
    perfect: 'استفادهٔ بی‌نقص (تئوری)',
    typical: 'استفادهٔ معمول (خطای انسانی)',
    larc: 'آی‌یودی / ایمپلنت (سطح ۱)',
    pill: 'قرص هورمونی (سطح ۲)',
    condom: 'کاندوم مردانه (سطح ۳)',
    failureRate: 'درصد بارداری ناخواسته در سال اول',
    caption: 'فرق استفادهٔ بی‌نقص و استفادهٔ معمول در روش‌های مختلف پیشگیری (داده‌های WHO)',
  },
  en: {
    perfect: 'Perfect use (clinical)',
    typical: 'Typical use (human error)',
    larc: 'IUD / Implant (Tier 1)',
    pill: 'Birth control pill (Tier 2)',
    condom: 'Male condom (Tier 3)',
    failureRate: 'Unintended pregnancy rate (Year 1)',
    caption: 'The gap between perfect use and typical use failure rates across methods (WHO data)',
  },
  fr: {
    perfect: 'Utilisation parfaite',
    typical: 'Utilisation courante',
    larc: 'DIU / implant (niveau 1)',
    pill: 'Pilule (niveau 2)',
    condom: 'Préservatif (niveau 3)',
    failureRate: 'Taux d’échec la 1re année',
    caption: 'Entre la théorie et la vraie vie : l’efficacité de chaque méthode (données OMS)',
  },
  es: {
    perfect: 'Uso perfecto',
    typical: 'Uso habitual',
    larc: 'DIU / Implante (Nivel 1)',
    pill: 'Píldora (Nivel 2)',
    condom: 'Preservativo (Nivel 3)',
    failureRate: 'Embarazos en el primer año',
    caption: 'Diferencia entre el uso perfecto y el uso habitual de los anticonceptivos (datos de la OMS)',
  },
  ar: {
    perfect: 'الاستخدام المثالي',
    typical: 'الاستخدام المعتاد',
    larc: 'اللولب / الغرسة (المستوى ١)',
    pill: 'حبوب منع الحمل (المستوى ٢)',
    condom: 'الواقي الذكري (المستوى ٣)',
    failureRate: 'نسبة الحمل غير المخطط',
    caption: 'الفجوة بين الاستخدام المثالي والواقعي لوسائل تنظيم الأسرة (بيانات منظمة الصحة العالمية)',
  },
  ur: {
    perfect: 'کامل اور بے نقص استعمال',
    typical: 'روزمرہ عام استعمال',
    larc: 'آئی یو ڈی / امپلانٹ (لیول ۱)',
    pill: 'مانع حمل گولیاں (لیول ۲)',
    condom: 'کنڈوم (لیول ۳)',
    failureRate: 'پہلے سال غیر ارادی حمل کا تناسب',
    caption: 'کامل بمقابلہ حقیقی استعمال: مختلف طریقوں کی ناکامی کی شرح (WHO اعداد و شمار)',
  },
  ps: {
    perfect: 'بشپړ / بې‌نقص کارول',
    typical: 'معمول کارول (د انسان تېروتنه)',
    larc: 'IUD / امپلانټ (لومړۍ کچه)',
    pill: 'د حمل ضد ګولۍ (دویمه کچه)',
    condom: 'کاندوم (درېیمه کچه)',
    failureRate: 'په لومړي کال کې د حمل کچه',
    caption: 'د بشپړ او عادي کارونې ترمنځ توپیر او د ناکامۍ کچه (د روغتیا نړیوال سازمان ډاټا)',
  },
  hy: {
    perfect: 'Անթերի օգտագործում',
    typical: 'Սովորական օգտագործում',
    larc: 'Պարույր / իմպլանտ',
    pill: 'Հաբ',
    condom: 'Պահպանակ',
    failureRate: 'Չպլանավորված հղիություն (1-ին տարի)',
    caption: 'Որքան հաճախ է լինում չպլանավորված հղիություն՝ անթերի և սովորական օգտագործման դեպքում (ԱՀԿ տվյալներ)',
  },
};

export function ContraceptionEfficacyIllustration({ lang = 'fa' }) {
  const l = CONTRACEPTION_EFFICACY_LABELS[lang] || CONTRACEPTION_EFFICACY_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch perfect" />
          <span>{l.perfect}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch typical" />
          <span>{l.typical}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 165" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <text x="145" y="32" textAnchor="end" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.larc}
        </text>
        <rect x="155" y="20" width="330" height="16" rx="4" fill="var(--surface-2)" />
        <rect x="155" y="20" width="16" height="16" rx="4" fill="var(--violet)" />
        <rect x="155" y="20" width="18" height="16" rx="4" fill="var(--signal)" opacity="0.6" />
        <text x="185" y="32" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          &lt; {toLocaleDigits('1%', lang)}
        </text>

        <text x="145" y="68" textAnchor="end" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.pill}
        </text>
        <rect x="155" y="56" width="330" height="16" rx="4" fill="var(--surface-2)" />
        <rect x="155" y="56" width="10" height="16" rx="3" fill="var(--violet)" />
        <rect x="155" y="56" width="115" height="16" rx="4" fill="var(--signal)" opacity="0.75" />
        <text x="280" y="68" fill="var(--signal-text)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {toLocaleDigits('7%', lang)}
        </text>

        <text x="145" y="104" textAnchor="end" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.condom}
        </text>
        <rect x="155" y="92" width="330" height="16" rx="4" fill="var(--surface-2)" />
        <rect x="155" y="92" width="33" height="16" rx="4" fill="var(--violet)" />
        <rect x="155" y="92" width="214" height="16" rx="4" fill="var(--signal)" opacity="0.75" />
        <text x="380" y="104" fill="var(--signal-text)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {toLocaleDigits('13%', lang)}
        </text>

        <line x1="155" y1="124" x2="485" y2="124" stroke="var(--line)" strokeWidth="1" />
        <line x1="155" y1="124" x2="155" y2="129" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="155" y="141" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('0%', lang)}
        </text>
        <line x1="237" y1="124" x2="237" y2="129" stroke="var(--line)" strokeWidth="1" />
        <text x="237" y="141" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('5%', lang)}
        </text>
        <line x1="320" y1="124" x2="320" y2="129" stroke="var(--line)" strokeWidth="1" />
        <text x="320" y="141" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('10%', lang)}
        </text>
        <line x1="402" y1="124" x2="402" y2="129" stroke="var(--line)" strokeWidth="1" />
        <text x="402" y="141" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('15%', lang)}
        </text>
        <line x1="485" y1="124" x2="485" y2="129" stroke="var(--line)" strokeWidth="1" />
        <text x="485" y="141" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('20%', lang)}
        </text>
        <text x="320" y="157" textAnchor="middle" fill="var(--text-dim)" fontSize="9" fontFamily="var(--fa)">
          {l.failureRate}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   6. POLYVAGAL LADDER ILLUSTRATION (freeze-grounding, item 0)
   ------------------------------------------------------------------------- */
const POLYVAGAL_LADDER_LABELS = {
  fa: {
    ventral: '۱. عصب واگ قدامی (امنیت و آرامش)',
    sympathetic: '۲. سمپاتیک (آماده‌باش و اضطراب)',
    dorsal: '۳. واگ خلفی (خشک‌زدن و بی‌حسی)',
    safe: 'امنیت (واگ قدامی)',
    alert: 'آماده‌باش (سمپاتیک)',
    freeze: 'فریز (واگ خلفی)',
    caption: 'واکنش‌های سیستم عصبی: از احساس امنیت تا خشک‌زدن (فریز)، و راه برگشتن به امنیت',
  },
  en: {
    ventral: '1. Ventral Vagal (Safety & calm)',
    sympathetic: '2. Sympathetic (Mobilization & anxiety)',
    dorsal: '3. Dorsal Vagal (Freeze & involuntary shutdown)',
    safe: 'Safety (Ventral Vagal)',
    alert: 'Alert (Sympathetic)',
    freeze: 'Freeze (Dorsal Vagal)',
    caption: 'The autonomic nervous system ladder: from safety to freeze response and regulation',
  },
  fr: {
    ventral: '1. Vagal ventral (sécurité et calme)',
    sympathetic: '2. Sympathique (alerte et anxiété)',
    dorsal: '3. Vagal dorsal (sidération et retrait)',
    safe: 'Sécurité (vagal ventral)',
    alert: 'Alerte (sympathique)',
    freeze: 'Sidération (vagal dorsal)',
    caption: 'Le système nerveux autonome : de la sécurité à la sidération, et retour',
  },
  es: {
    ventral: '1. Vagal ventral (Seguridad y calma)',
    sympathetic: '2. Simpático (Movilización y ansiedad)',
    dorsal: '3. Vagal dorsal (Bloqueo y desconexión)',
    safe: 'Seguridad (Vagal ventral)',
    alert: 'Alerta (Simpático)',
    freeze: 'Bloqueo (Vagal dorsal)',
    caption: 'Escala del sistema nervioso autónomo: de la seguridad al bloqueo y la recuperación',
  },
  ar: {
    ventral: '١. المبهم الأمامي (الأمان والهدوء)',
    sympathetic: '٢. السمبثاوي (التأهب والقلق)',
    dorsal: '٣. المبهم الخلفي (التجمد والانفصال)',
    safe: 'الأمان (المبهم الأمامي)',
    alert: 'تأهب (سمبثاوي)',
    freeze: 'تجمد (المبهم الخلفي)',
    caption: 'سلم استجابات الجهاز العصبي الذاتي: من الأمان إلى التجمد ومسار التعافي',
  },
  ur: {
    ventral: '۱. وینٹرل ویگل (تحفظ اور پرسکون)',
    sympathetic: '۲. ہمدردانہ / سمپتھیٹک (دفاعی تیاری، خوف)',
    dorsal: '۳. ڈورسل ویگل (فریز اور خاموشی)',
    safe: 'تحفظ (وینٹرل ویگل)',
    alert: 'تیاری (سمپتھیٹک)',
    freeze: 'فریز (ڈورسل ویگل)',
    caption: 'خودکار اعصابی نظام کے مراحل: تحفظ سے فریز ہونے اور بحالی کا عمل',
  },
  ps: {
    ventral: '۱. مخکینی واګل (امنیت او ارامي)',
    sympathetic: '۲. سمپاټیک (دفاعي چمتووالی او اضطراب)',
    dorsal: '۳. شاته واګل (کنګل کېدل او غلي کېدل)',
    safe: 'امنیت (مخکینی واګل)',
    alert: 'چمتووالی (سمپاټیک)',
    freeze: 'کنګل / فریز (شاته واګل)',
    caption: 'د خپلواک عصبي سیستم غبرګونونه: له امنیت څخه تر فریز او بېرته رغېدو پورې',
  },
  hy: {
    ventral: '1. Վենտրալ վագուս (ապահով և հանգիստ)',
    sympathetic: '2. Սիմպաթիկ (լարվածություն և տագնապ)',
    dorsal: '3. Դորսալ վագուս (քարացում և ակամա անջատում)',
    safe: 'Ապահով (վենտրալ վագուս)',
    alert: 'Տագնապ (սիմպաթիկ)',
    freeze: 'Քարացում (դորսալ վագուս)',
    caption: 'Նյարդային համակարգի «սանդուղքը»՝ ապահովության զգացումից մինչև քարացում և հետ',
  },
};

export function PolyvagalLadderIllustration({ lang = 'fa' }) {
  const l = POLYVAGAL_LADDER_LABELS[lang] || POLYVAGAL_LADDER_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch safe" />
          <span>{l.safe}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch alert" />
          <span>{l.alert}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch freeze" />
          <span>{l.freeze}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 160" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <rect x="65" y="10" width="430" height="38" rx="8" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <text x="280" y="34" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.ventral}
        </text>

        <rect x="65" y="58" width="430" height="38" rx="8" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1.5" />
        <text x="280" y="82" textAnchor="middle" fill="var(--violet)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.sympathetic}
        </text>

        <rect x="65" y="106" width="430" height="38" rx="8" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" />
        <text x="280" y="130" textAnchor="middle" fill="var(--signal-text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.dorsal}
        </text>

        <line x1="45" y1="126" x2="45" y2="28" stroke="var(--text)" strokeWidth="2" strokeLinecap="round" />
        <path d="M 39 34 L 45 24 L 51 34" fill="none" stroke="var(--text)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 39 120 L 45 130 L 51 120" fill="none" stroke="var(--text-dim)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   7. HYMEN VARIANTS ILLUSTRATION (first-time, item 1)
   ------------------------------------------------------------------------- */
const HYMEN_VARIANTS_LABELS = {
  fa: {
    annular: 'حلقه‌ای (رایج)',
    septate: 'تیغه‌دار (سپتوم)',
    cribriform: 'غربالی (ریزسوراخ)',
    imperforate: 'مسدود (نیاز به پزشک)',
    caption: 'شکل‌های مختلف پردهٔ بکارت (لایهٔ کشسان دور ورودی واژن)',
  },
  en: {
    annular: 'Annular (Common)',
    septate: 'Septate',
    cribriform: 'Cribriform',
    imperforate: 'Imperforate (Care needed)',
    caption: 'Natural anatomical variations of the elastic hymenal ring',
  },
  fr: {
    annular: 'Annulaire (fréquent)',
    septate: 'Cloisonné',
    cribriform: 'Cribriforme',
    imperforate: 'Imperforé (consulter)',
    caption: 'Les formes naturelles de l’hymen',
  },
  es: {
    annular: 'Anular (Común)',
    septate: 'Tabicado',
    cribriform: 'Cribiforme',
    imperforate: 'Imperforado (Consulta)',
    caption: 'Formas naturales del himen',
  },
  ar: {
    annular: 'حلقي (شائع)',
    septate: 'ذو حاجز',
    cribriform: 'غربالي',
    imperforate: 'رتقاء (يحتاج رعاية)',
    caption: 'التنوع التشريحي الطبيعي في أشكال غشاء البكارة المرن',
  },
  ur: {
    annular: 'حلقہ نما (عام)',
    septate: 'پردہ دار',
    cribriform: 'چھلنی نما',
    imperforate: 'بند (ڈاکٹر کا مشورہ)',
    caption: 'بچہ دانی کے خارجی پردے کی قدرتی ساخت میں تنوع',
  },
  ps: {
    annular: 'حلقوي (عام)',
    septate: 'پرده لرونکی',
    cribriform: 'چڼاڼه ډوله',
    imperforate: 'بند (طبي مرستې ته اړتیا)',
    caption: 'د پردې په طبیعي بڼو کې اناتوميکي توپیرونه',
  },
  hy: {
    annular: 'Օղակաձև (տարածված)',
    septate: 'Միջնապատով',
    cribriform: 'Մաղանման',
    imperforate: 'Փակ (բժիշկ է պետք)',
    caption: 'Կուսաթաղանթի բնական տեսակները',
  },
};

export function HymenVariantsIllustration({ lang = 'fa' }) {
  const l = HYMEN_VARIANTS_LABELS[lang] || HYMEN_VARIANTS_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <svg viewBox="0 0 540 145" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <circle cx="90" cy="55" r="34" fill="var(--signal-soft)" stroke="var(--signal-line)" strokeWidth="1.5" />
        <circle cx="90" cy="55" r="16" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <text x="90" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.annular}
        </text>

        <circle cx="210" cy="55" r="34" fill="var(--signal-soft)" stroke="var(--signal-line)" strokeWidth="1.5" />
        <ellipse cx="201" cy="55" rx="7" ry="16" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <ellipse cx="219" cy="55" rx="7" ry="16" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <line x1="210" y1="39" x2="210" y2="71" stroke="var(--signal-line)" strokeWidth="2.5" />
        <text x="210" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.septate}
        </text>

        <circle cx="330" cy="55" r="34" fill="var(--signal-soft)" stroke="var(--signal-line)" strokeWidth="1.5" />
        <circle cx="330" cy="55" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="320" cy="50" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="340" cy="50" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="320" cy="62" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="340" cy="62" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="330" cy="42" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="330" cy="68" r="3.5" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="330" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.cribriform}
        </text>

        <circle cx="450" cy="55" r="34" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="2" />
        <line x1="440" y1="45" x2="460" y2="65" stroke="var(--signal)" strokeWidth="2" strokeLinecap="round" />
        <line x1="460" y1="45" x2="440" y2="65" stroke="var(--signal)" strokeWidth="2" strokeLinecap="round" />
        <text x="450" y="112" textAnchor="middle" fill="var(--signal-text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.imperforate}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   8. CYCLE ENERGY & ATHLETIC PERFORMANCE (cycle-exercise, item 0)
   ------------------------------------------------------------------------- */
const CYCLE_ENERGY_LABELS = {
  fa: {
    peakPower: 'اوج قدرت و توان عضلانی',
    caption: 'بالا و پایین شدن انرژی و توان ورزشی در فازهای چرخه',
  },
  en: {
    peakPower: 'Peak muscular power',
    caption: 'Energy and athletic performance curve across the menstrual cycle',
  },
  fr: {
    peakPower: 'Pic de puissance musculaire',
    caption: 'Énergie et forme physique au fil du cycle',
  },
  es: {
    peakPower: 'Pico de fuerza muscular',
    caption: 'Energía y rendimiento deportivo a lo largo del ciclo',
  },
  ar: {
    peakPower: 'ذروة القوة العضلية',
    caption: 'منحنى تقلبات الطاقة والأداء الرياضي عبر مراحل الدورة الشهرية',
  },
  ur: {
    peakPower: 'عضلاتی طاقت کا عروج',
    caption: 'ماہواری کے مراحل کے دوران توانائی اور جسمانی کارکردگی کا گراف',
  },
  ps: {
    peakPower: 'د عضلاتي ځواک لوړه کچه',
    caption: 'د دورې د پړاوونو په اوږدو کې د انرژۍ او فزیکي وړتیا بدلونونه',
  },
  hy: {
    peakPower: 'Ամենաուժեղ օրերը',
    caption: 'Ինչպես են փոխվում էներգիան և մարզական ուժը ցիկլի ընթացքում',
  },
};

export function CycleEnergyIllustration({ lang = 'fa' }) {
  const l = CYCLE_ENERGY_LABELS[lang] || CYCLE_ENERGY_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-line energy" />
          <span>{l.peakPower}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 160" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <rect x="50" y="20" width="65" height="100" rx="4" fill="var(--signal-soft)" opacity="0.4" />
        <rect x="115" y="20" width="175" height="100" rx="4" fill="var(--fertile)" opacity="0.5" />
        <rect x="290" y="20" width="200" height="100" rx="4" fill="var(--pms-soft)" opacity="0.4" />

        <path
          d="M 50 105 C 80 102, 115 95, 175 60 C 220 34, 250 20, 265 20 C 280 20, 310 45, 365 55 C 420 65, 460 95, 490 105 L 490 120 L 50 120 Z"
          fill="var(--violet-soft)"
          opacity="0.75"
        />
        <path
          d="M 50 105 C 80 102, 115 95, 175 60 C 220 34, 250 20, 265 20 C 280 20, 310 45, 365 55 C 420 65, 460 95, 490 105"
          fill="none"
          stroke="var(--violet)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        <rect x="200" y="6" width="130" height="22" rx="5" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1.5" />
        <text x="265" y="21" textAnchor="middle" fill="var(--violet)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.peakPower}
        </text>

        <line x1="50" y1="120" x2="490" y2="120" stroke="var(--line-strong)" strokeWidth="1" />
        <line x1="50" y1="120" x2="50" y2="126" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="50" y="140" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('1', lang)}
        </text>
        <line x1="115" y1="120" x2="115" y2="126" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="115" y="140" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('5', lang)}
        </text>
        <line x1="265" y1="120" x2="265" y2="128" stroke="var(--violet)" strokeWidth="2" />
        <text x="265" y="140" textAnchor="middle" fill="var(--violet)" fontSize="11" fontWeight="700" fontFamily="var(--fa)">
          {toLocaleDigits('14', lang)}
        </text>
        <line x1="375" y1="120" x2="375" y2="126" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="375" y="140" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('21', lang)}
        </text>
        <line x1="490" y1="120" x2="490" y2="126" stroke="var(--line-strong)" strokeWidth="1" />
        <text x="490" y="140" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {toLocaleDigits('28', lang)}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   9. DUAL CONTROL MODEL ILLUSTRATION (healthy-sexual-dynamics, item 1)
   ------------------------------------------------------------------------- */
const DUAL_CONTROL_LABELS = {
  fa: {
    accelerator: 'گاز: محرک‌های برانگیختگی (SES)',
    brake: 'ترمز: مهار و اضطراب (SIS)',
    caption: 'گاز و ترمز میل جنسی: تعادل بین تحریک (گاز) و اضطراب (ترمز)',
  },
  en: {
    accelerator: 'Accelerator: Excitation (SES)',
    brake: 'Brake: Inhibition & anxiety (SIS)',
    caption: 'The Dual Control Model: balance between excitation (accelerator) and inhibition (brake)',
  },
  fr: {
    accelerator: 'Accélérateur : excitation (SES)',
    brake: 'Frein : inhibition et stress (SIS)',
    caption: 'Le double contrôle : l’équilibre entre excitation et inhibition',
  },
  es: {
    accelerator: 'Acelerador: Excitación (SES)',
    brake: 'Freno: Inhibición y estrés (SIS)',
    caption: 'El acelerador y el freno del deseo (modelo de control dual)',
  },
  ar: {
    accelerator: 'الدواسة: الإثارة والتحفيز (SES)',
    brake: 'المكابح: التوتر والتثبيط (SIS)',
    caption: 'نموذج التحكم المزدوج: التوازن بين نظام الإثارة ونظام التثبيط العصبي',
  },
  ur: {
    accelerator: 'ایکسلریٹر: جنسی تحریک (SES)',
    brake: 'بریک: تناؤ اور رکاوٹ (SIS)',
    caption: 'دوہرا کنٹرول ماڈل: تحریک اور اعصابی رکاوٹ کا باہمی توازن',
  },
  ps: {
    accelerator: 'ګاز: پاروونکي لاملونه (SES)',
    brake: 'بریک: فشار او وېره (SIS)',
    caption: 'د دوه‌ګوني کنټرول ماډل: د پارېدنې او مخنیوي سیستمونو انډول',
  },
  hy: {
    accelerator: 'Գազ՝ գրգռում (SES)',
    brake: 'Արգելակ՝ զսպում և տագնապ (SIS)',
    caption: 'Գազի և արգելակի մոդելը. ցանկությունը գրգռող և զսպող ազդակների հավասարակշռությունն է',
  },
};

export function DualControlIllustration({ lang = 'fa' }) {
  const l = DUAL_CONTROL_LABELS[lang] || DUAL_CONTROL_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-line accelerator" />
          <span>{l.accelerator}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-line brake" />
          <span>{l.brake}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 135" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <text x="65" y="32" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.accelerator}
        </text>
        <rect x="65" y="42" width="410" height="18" rx="5" fill="var(--surface-2)" stroke="var(--line)" />
        <rect x="65" y="42" width="290" height="18" rx="5" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <circle cx="355" cy="51" r="12" fill="var(--violet)" stroke="var(--surface)" strokeWidth="2" />

        <text x="65" y="86" fill="var(--text)" fontSize="11" fontWeight="600" fontFamily="var(--fa)">
          {l.brake}
        </text>
        <rect x="65" y="96" width="410" height="18" rx="5" fill="var(--surface-2)" stroke="var(--line)" />
        <rect x="65" y="96" width="180" height="18" rx="5" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" />
        <circle cx="245" cy="105" r="12" fill="var(--signal)" stroke="var(--surface)" strokeWidth="2" />
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   10. TOY MATERIALS POROSITY ILLUSTRATION (toy-safety, item 0)
   ------------------------------------------------------------------------- */
const TOY_MATERIALS_LABELS = {
  fa: {
    safeTitle: 'مواد ایمن (غیرمتخلخل)',
    safeSub: 'سیلیکون پزشکی، شیشه، استیل',
    unsafeTitle: 'مواد پرخطر (متخلخل)',
    unsafeSub: 'PVC، ژله‌ای، TPE / TPR',
    safeDesc: 'سطح صاف؛ بهتر تمیز می‌شود',
    unsafeDesc: 'سوراخ‌های ریز؛ میکروب می‌ماند',
    caption: 'سطح جنس‌های ایمن کنار سطح جنس‌هایی که سوراخ‌های ریز دارند و باکتری را نگه می‌دارند',
  },
  en: {
    safeTitle: 'Body-Safe (Non-porous)',
    safeSub: 'Medical silicone, glass, steel',
    unsafeTitle: 'Risky (Porous)',
    unsafeSub: 'PVC, jelly rubber, TPE/TPR',
    safeDesc: 'Smooth surface; 100% cleanable',
    unsafeDesc: 'Micro-pores harbor bacteria',
    caption: 'Microscopic surface comparison: body-safe non-porous vs porous materials',
  },
  fr: {
    safeTitle: 'Matériaux sûrs (non poreux)',
    safeSub: 'Silicone médical, verre, acier',
    unsafeTitle: 'À risque (poreux)',
    unsafeSub: 'PVC, « jelly », TPE/TPR',
    safeDesc: 'Surface étanche et hygiénique',
    unsafeDesc: 'Des pores qui gardent les bactéries',
    caption: 'Au microscope : matériaux sûrs, non poreux, et matériaux poreux',
  },
  es: {
    safeTitle: 'Materiales seguros (No porosos)',
    safeSub: 'Silicona médica, vidrio, acero',
    unsafeTitle: 'Materiales de riesgo (Porosos)',
    unsafeSub: 'PVC, goma gelatinosa, TPE/TPR',
    safeDesc: 'Superficie lisa; 100% lavable',
    unsafeDesc: 'Poros que retienen bacterias',
    caption: 'Comparación microscópica: materiales seguros no porosos frente a porosos',
  },
  ar: {
    safeTitle: 'مواد آمنة (غير مسامية)',
    safeSub: 'سيليكون طبي، زجاج، فولاذ',
    unsafeTitle: 'مواد خطرة (مسامية)',
    unsafeSub: 'PVC، مطاط هلامي، TPE/TPR',
    safeDesc: 'سطح أملس غير منفذ',
    unsafeDesc: 'مسام تحتجز البكتيريا',
    caption: 'مقارنة مجهرية للأسطح: المواد الآمنة غير المسامية مقابل المواد المسامية',
  },
  ur: {
    safeTitle: 'محفوظ مواد (غیر مسام دار)',
    safeSub: 'طبی سلیکون، شیشہ، اسٹیل',
    unsafeTitle: 'غیر محفوظ (مسام دار)',
    unsafeSub: 'PVC، جیلی، TPE/TPR',
    safeDesc: 'مکمل ہموار سطح',
    unsafeDesc: 'باریک مسام جراثیم جذب کرتے ہیں',
    caption: 'سطح کی مائکروسکوپک ساخت: محفوظ غیر مسام دار بمقابلہ مسام دار مواد',
  },
  ps: {
    safeTitle: 'خوندي توکي (بې‌سوري)',
    safeSub: 'طبي سلیکون، ښیښه، سټیل',
    unsafeTitle: 'خطرناک توکي (مسام لرونکي)',
    unsafeSub: 'PVC، جیلي، TPE/TPR',
    safeDesc: 'بشپړه هواره سطحه',
    unsafeDesc: 'مایکروسکوپي سوري باکتریا ساتي',
    caption: 'د سطحې مایکروسکوپي پرتله: بې‌سوري خوندي توکي د مسام لرونکو پر وړاندې',
  },
  hy: {
    safeTitle: 'Անվտանգ (անծակոտկեն)',
    safeSub: 'Բժշկական սիլիկոն, ապակի, պողպատ',
    unsafeTitle: 'Ռիսկային (ծակոտկեն)',
    unsafeSub: 'PVC, «ժելե», TPE/TPR',
    safeDesc: 'Հարթ մակերես. լավ է մաքրվում',
    unsafeDesc: 'Ծակոտիներում մանրէներ են մնում',
    caption: 'Ինչպես են երևում մանրադիտակի տակ՝ անծակոտկեն և ծակոտկեն նյութեր',
  },
};

export function ToyMaterialsIllustration({ lang = 'fa' }) {
  const l = TOY_MATERIALS_LABELS[lang] || TOY_MATERIALS_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch nonporous" />
          <span>{l.safeTitle}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch porous" />
          <span>{l.unsafeTitle}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 145" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        <rect x="50" y="10" width="210" height="120" rx="8" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <text x="155" y="32" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="700" fontFamily="var(--fa)">
          {l.safeTitle}
        </text>
        <text x="155" y="48" textAnchor="middle" fill="var(--text-dim)" fontSize="9" fontFamily="var(--fa)">
          {l.safeSub}
        </text>
        <rect x="65" y="62" width="180" height="24" rx="4" fill="var(--surface)" stroke="var(--follicular)" strokeWidth="1.5" />
        <line x1="75" y1="74" x2="235" y2="74" stroke="var(--follicular)" strokeWidth="2" strokeLinecap="round" />
        <text x="155" y="110" textAnchor="middle" fill="var(--text)" fontSize="9" fontWeight="500" fontFamily="var(--fa)">
          {l.safeDesc}
        </text>

        <rect x="280" y="10" width="210" height="120" rx="8" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" />
        <text x="385" y="32" textAnchor="middle" fill="var(--signal-text)" fontSize="11" fontWeight="700" fontFamily="var(--fa)">
          {l.unsafeTitle}
        </text>
        <text x="385" y="48" textAnchor="middle" fill="var(--text-dim)" fontSize="9" fontFamily="var(--fa)">
          {l.unsafeSub}
        </text>
        <rect x="295" y="62" width="180" height="24" rx="4" fill="var(--surface)" stroke="var(--signal)" strokeWidth="1.5" strokeDasharray="5 3" />
        <circle cx="315" cy="74" r="3" fill="var(--signal)" />
        <circle cx="335" cy="71" r="2.5" fill="var(--signal)" />
        <circle cx="355" cy="76" r="3.5" fill="var(--signal)" />
        <circle cx="375" cy="72" r="2" fill="var(--signal)" />
        <circle cx="395" cy="75" r="3" fill="var(--signal)" />
        <circle cx="415" cy="71" r="2.5" fill="var(--signal)" />
        <circle cx="435" cy="74" r="3" fill="var(--signal)" />
        <circle cx="455" cy="73" r="2.5" fill="var(--signal)" />
        <text x="385" y="110" textAnchor="middle" fill="var(--signal-text)" fontSize="9" fontWeight="600" fontFamily="var(--fa)">
          {l.unsafeDesc}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   11. LABIA VARIANTS ILLUSTRATION (anatomy, item 2)
   ------------------------------------------------------------------------- */
const LABIA_VARIANTS_LABELS = {
  fa: {
    inner: 'لابیای داخلی نمایان',
    outer: 'پوشیده با بیرونی',
    asymmetric: 'نامتقارن (طبیعی)',
    curved: 'هلالی و باز',
    caption: 'تفاوت‌های کاملاً طبیعی در اندازه، تقارن و شکل لابیای بیرونی و داخلی',
  },
  en: {
    inner: 'Inner prominent',
    outer: 'Outer enclosed',
    asymmetric: 'Asymmetric (normal)',
    curved: 'Curved / open',
    caption: 'Completely natural diversity in size, symmetry, and form of the labia',
  },
  fr: {
    inner: 'Internes saillantes',
    outer: 'Externes couvrantes',
    asymmetric: 'Asymétrique (naturel)',
    curved: 'Évasées / ouvertes',
    caption: 'Forme, symétrie, taille : les lèvres sont naturellement toutes différentes',
  },
  es: {
    inner: 'Internos prominentes',
    outer: 'Externos que cubren',
    asymmetric: 'Asimétricos (normal)',
    curved: 'Curvados / abiertos',
    caption: 'Es natural que los labios tengan distinto tamaño, simetría y forma',
  },
  ar: {
    inner: 'الشفران الداخليان أبرز',
    outer: 'مغطاة بالشفرين الخارجيين',
    asymmetric: 'غير متماثل (طبيعي)',
    curved: 'منحنية ومفتوحة',
    caption: 'التنوع الطبيعي في شكل وحجم وتناظر الشفرين الخارجيين والداخليين',
  },
  ur: {
    inner: 'اندرونی لب نمایاں',
    outer: 'بیرونی لب ڈھانپے ہوئے',
    asymmetric: 'غیر متناسب (معمول)',
    curved: 'خمیدہ اور کھلے',
    caption: 'لابیا کے سائز، ساخت اور تناسب میں مکمل قدرتی تنوع',
  },
  ps: {
    inner: 'دننۍ شونډې غټې',
    outer: 'بهرنۍ شونډې پټوونکې',
    asymmetric: 'ناانډوله (طبیعي)',
    curved: 'خلاص او لیندۍ ډوله',
    caption: 'د اندام د شونډو په بڼه، اندازې او تقارن کې بشپړ طبیعي توپیرونه',
  },
  hy: {
    inner: 'Ներքինն ավելի մեծ',
    outer: 'Ծածկված',
    asymmetric: 'Անհամաչափ (նորմալ)',
    curved: 'Կորացած / բաց',
    caption: 'Սեռական շրթերը տարբեր չափի ու ձևի են լինում, և բոլորն էլ բնական են',
  },
};

export function LabiaVariantsIllustration({ lang = 'fa' }) {
  const l = LABIA_VARIANTS_LABELS[lang] || LABIA_VARIANTS_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <svg viewBox="0 0 540 145" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        {/* Variant 1: Inner Prominent */}
        <circle cx="90" cy="55" r="34" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1.5" />
        <path d="M 74 34 C 70 45, 70 65, 74 76" stroke="var(--signal-line)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 106 34 C 110 45, 110 65, 106 76" stroke="var(--signal-line)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 86 42 C 80 52, 78 62, 86 72" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M 94 42 C 100 52, 102 62, 94 72" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <text x="90" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.inner}
        </text>

        {/* Variant 2: Outer Covering */}
        <circle cx="210" cy="55" r="34" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1.5" />
        <path d="M 194 32 C 190 45, 190 65, 194 78" stroke="var(--signal-line)" strokeWidth="3" strokeLinecap="round" />
        <path d="M 226 32 C 230 45, 230 65, 226 78" stroke="var(--signal-line)" strokeWidth="3" strokeLinecap="round" />
        <line x1="210" y1="38" x2="210" y2="72" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <text x="210" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.outer}
        </text>

        {/* Variant 3: Asymmetrical */}
        <circle cx="330" cy="55" r="34" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1.5" />
        <path d="M 314 34 C 310 45, 310 65, 314 76" stroke="var(--signal-line)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 346 34 C 350 45, 350 65, 346 76" stroke="var(--signal-line)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 326 44 C 322 52, 322 60, 326 68" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M 334 40 C 344 52, 342 64, 332 75" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <text x="330" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.asymmetric}
        </text>

        {/* Variant 4: Curved / Open */}
        <circle cx="450" cy="55" r="34" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1.5" />
        <path d="M 432 32 C 426 45, 426 65, 432 78" stroke="var(--signal-line)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 468 32 C 474 45, 474 65, 468 78" stroke="var(--signal-line)" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="450" cy="55" rx="6" ry="14" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1.5" />
        <text x="450" y="112" textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="500" fontFamily="var(--fa)">
          {l.curved}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   12. CLITORAL ANATOMY ILLUSTRATION (anatomy, item 0)
   ------------------------------------------------------------------------- */
const CLITORAL_ANATOMY_LABELS = {
  fa: {
    external: 'نوک بیرونی (غده / کلاهک: ~۲۰٪)',
    internal: 'ساختار درونی (جناغی: ~۸۰٪)',
    glans: 'نوک بیرونی',
    crura: 'بازوهای داخلی (کرورا)',
    bulbs: 'پیازهای دهلیزی',
    vagina: 'ورودی واژن',
    caption: 'کلیتوریس کامل: نوک کوچک بیرونی و بخش بزرگ‌تری که داخل بدن است',
  },
  en: {
    external: 'External glans (~20%)',
    internal: 'Internal wishbone (~80%)',
    glans: 'External glans',
    crura: 'Internal legs (crura)',
    bulbs: 'Vestibular bulbs',
    vagina: 'Vaginal opening',
    caption: 'Full clitoral anatomy: the small external glans vs the extensive internal wishbone network',
  },
  fr: {
    external: 'Gland externe (~20 %)',
    internal: 'Structure interne (~80 %)',
    glans: 'Gland externe',
    crura: 'Piliers internes (crura)',
    bulbs: 'Bulbes vestibulaires',
    vagina: 'Entrée du vagin',
    caption: 'Le clitoris en entier : une petite partie visible, une grande structure interne',
  },
  es: {
    external: 'Glande externo (~20%)',
    internal: 'Estructura interna (~80%)',
    glans: 'Glande externo',
    crura: 'Brazos internos (crura)',
    bulbs: 'Bulbos vestibulares',
    vagina: 'Entrada vaginal',
    caption: 'El clítoris completo: el glande, que se ve, y su gran parte interna',
  },
  ar: {
    external: 'الحشفة الخارجية (~٢٠٪)',
    internal: 'البنية الداخلية (~٨٠٪)',
    glans: 'الحشفة الخارجية',
    crura: 'الساقان الداخليتان',
    bulbs: 'البصلات الدهليزية',
    vagina: 'فتحة المهبل',
    caption: 'التشريح الكامل للبظر: الحشفة الخارجية مقارنة بالبنية الداخلية العظمية الواسعة',
  },
  ur: {
    external: 'بیرونی سرہ (~۲۰٪)',
    internal: 'اندرونی ساخت (~۸۰٪)',
    glans: 'بیرونی سرہ',
    crura: 'اندرونی شاخیں',
    bulbs: 'ویسٹیبیولر بلب',
    vagina: 'اندام نہانی',
    caption: 'کلاٹورس کی مکمل ساخت: چھوٹا بیرونی حصہ بمقابلہ وسیع اندرونی نیٹ ورک',
  },
  ps: {
    external: 'بهرنۍ برخه (~۲۰٪)',
    internal: 'دننۍ جوړښت (~۸۰٪)',
    glans: 'بهرنی سر',
    crura: 'دننۍ پښې',
    bulbs: 'د کڅوړې راوتلې برخې',
    vagina: 'د واژین خوله',
    caption: 'د کلیټورس بشپړ جوړښت: کوچنۍ بهرنۍ برخه د پراخ دنني اناتوميک جوړښت په پرتله',
  },
  hy: {
    external: 'Արտաքին գլխիկ (~20%)',
    internal: 'Ներքին մաս (~80%)',
    glans: 'Արտաքին գլխիկ',
    crura: 'Ներքին ոտիկներ',
    bulbs: 'Նախադռան կոճղեզներ',
    vagina: 'Հեշտոցի մուտք',
    caption: 'Ծլիկի ամբողջ կառուցվածքը. փոքր արտաքին գլխիկը և մեծ ներքին մասը',
  },
};

export function ClitoralAnatomyIllustration({ lang = 'fa' }) {
  const l = CLITORAL_ANATOMY_LABELS[lang] || CLITORAL_ANATOMY_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <div className="wiki-illustration-legend">
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch clitoris-glans" />
          <span>{l.glans}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch clitoris-crura" />
          <span>{l.crura}</span>
        </span>
        <span className="wiki-legend-item">
          <span className="wiki-legend-swatch clitoris-bulbs" />
          <span>{l.bulbs}</span>
        </span>
      </div>

      <svg viewBox="0 0 540 170" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        {/* Clitoral Shaft / Body */}
        <rect x="264" y="32" width="12" height="26" rx="4" fill="var(--violet)" />

        {/* Two Crura (internal wishbone legs) */}
        <path
          d="M 264 50 C 235 65, 195 90, 175 140 C 185 144, 205 140, 220 100 C 235 80, 255 65, 266 56 Z"
          fill="var(--violet-soft)"
          stroke="var(--violet)"
          strokeWidth="1.5"
        />
        <path
          d="M 276 50 C 305 65, 345 90, 365 140 C 355 144, 335 140, 320 100 C 305 80, 285 65, 274 56 Z"
          fill="var(--violet-soft)"
          stroke="var(--violet)"
          strokeWidth="1.5"
        />

        {/* Two Vestibular Bulbs (spongy bodies hugging vaginal canal) */}
        <ellipse cx="236" cy="105" rx="14" ry="26" transform="rotate(-18 236 105)" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />
        <ellipse cx="304" cy="105" rx="14" ry="26" transform="rotate(18 304 105)" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="1.5" />

        {/* Vaginal Introitus in center */}
        <ellipse cx="270" cy="110" rx="12" ry="20" fill="var(--surface-2)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <text x="270" y="145" textAnchor="middle" fill="var(--text-dim)" fontSize="10" fontFamily="var(--fa)">
          {l.vagina}
        </text>

        {/* Clitoral Glans at apex */}
        <path d="M 256 22 C 256 10, 284 10, 284 22" fill="none" stroke="var(--signal-line)" strokeWidth="2" />
        <circle cx="270" cy="22" r="10" fill="var(--signal)" stroke="var(--surface)" strokeWidth="2" />

        {/* Lateral Indicators */}
        <text x="160" y="95" textAnchor="end" fill="var(--violet)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.crura}
        </text>
        <text x="380" y="95" textAnchor="start" fill="var(--follicular)" fontSize="10" fontWeight="600" fontFamily="var(--fa)">
          {l.bulbs}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   13. CERVICAL MUCUS CONSISTENCY (conception, item 2)
   ------------------------------------------------------------------------- */
const CERVICAL_MUCUS_LABELS = {
  fa: {
    dry: 'خشک / چسبناک',
    creamy: 'کرمی / مات',
    watery: 'آبکی / شفاف',
    eggWhite: 'سفیدهٔ تخم‌مرغ',
    infertile: 'کمترین باروری',
    low: 'باروری کم',
    fertile: 'بارور',
    peak: 'اوج باروری',
    caption: 'تغییر ترشحات دهانهٔ رحم در مرحله‌های مختلف چرخه',
  },
  en: {
    dry: 'Dry / Sticky',
    creamy: 'Creamy / Lotion',
    watery: 'Watery / Clear',
    eggWhite: 'Egg-white (stretchy)',
    infertile: 'Non-fertile',
    low: 'Low fertility',
    fertile: 'Fertile',
    peak: 'Peak fertility',
    caption: 'Cervical fluid textural changes and fertility indicators across cycle phases',
  },
  fr: {
    dry: 'Sèche / collante',
    creamy: 'Crémeuse',
    watery: 'Aqueuse / fluide',
    eggWhite: 'Blanc d’œuf',
    infertile: 'Non fertile',
    low: 'Faible fertilité',
    fertile: 'Fertile',
    peak: 'Pic de fertilité',
    caption: 'La glaire cervicale change de texture à l’approche de l’ovulation',
  },
  es: {
    dry: 'Seco / Pegajoso',
    creamy: 'Cremoso',
    watery: 'Acuoso / Fluido',
    eggWhite: 'Clara de huevo',
    infertile: 'No fértil',
    low: 'Baja fertilidad',
    fertile: 'Fértil',
    peak: 'Fertilidad máxima',
    caption: 'Cómo cambia el moco cervical y qué dice de tu fertilidad',
  },
  ar: {
    dry: 'جاف / دبق',
    creamy: 'كريمي',
    watery: 'مائي / سائل',
    eggWhite: 'زلال البيض',
    infertile: 'غير خصب',
    low: 'خصوبة منخفضة',
    fertile: 'خصب',
    peak: 'ذروة الخصوبة',
    caption: 'مراحل تغير قوام مخاط عنق الرحم ومؤشرات الخصوبة خلال الدورة',
  },
  ur: {
    dry: 'خشک / چپچپا',
    creamy: 'کریم جیسا',
    watery: 'پانی کی طرح',
    eggWhite: 'انڈے کی سفیدی',
    infertile: 'غیر زرخیز',
    low: 'کم زرخیز',
    fertile: 'زرخیز',
    peak: 'اوج زرخیزی',
    caption: 'رحم کی رطوبت کی بناوٹ میں تبدیلی اور زرخیزی کے اشارے',
  },
  ps: {
    dry: 'وچ / سریښناک',
    creamy: 'کریم ډوله',
    watery: 'اوبلن / روان',
    eggWhite: 'د هګۍ سپین',
    infertile: 'غیر بارور',
    low: 'ټیټ بارور',
    fertile: 'بارور',
    peak: 'د بارورۍ اوج',
    caption: 'د رحم د رطوبت د بدلونونو څلور پړاوونه او د بارورۍ نښې',
  },
  hy: {
    dry: 'Չոր / կպչուն',
    creamy: 'Կրեմանման',
    watery: 'Ջրանման / թափանցիկ',
    eggWhite: 'Ձվի սպիտակուց',
    infertile: 'Ոչ բեղմնավոր',
    low: 'Ցածր',
    fertile: 'Բեղմնավոր',
    peak: 'Գագաթնակետ',
    caption: 'Ինչպես է փոխվում արգանդի վզիկի լորձը և որ օրերն են ամենաբեղմնավորը',
  },
};

export function CervicalMucusIllustration({ lang = 'fa' }) {
  const l = CERVICAL_MUCUS_LABELS[lang] || CERVICAL_MUCUS_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <svg viewBox="0 0 540 145" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        {/* Card 1: Dry / Sticky */}
        <rect x="40" y="8" width="100" height="92" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <path d="M 90 32 C 82 42, 80 50, 90 56 C 100 50, 98 42, 90 32 Z" fill="var(--text-dim)" opacity="0.35" />
        <line x1="75" y1="62" x2="105" y2="62" stroke="var(--line-strong)" strokeWidth="2" strokeDasharray="2 2" />
        <rect x="52" y="74" width="76" height="18" rx="4" fill="var(--surface)" />
        <text x="90" y="87" textAnchor="middle" fill="var(--text-dim)" fontSize="9" fontFamily="var(--fa)">
          {l.infertile}
        </text>
        <text x="90" y="118" textAnchor="middle" fill="var(--text)" fontSize="10" fontWeight="500" fontFamily="var(--fa)">
          {l.dry}
        </text>

        {/* Card 2: Creamy */}
        <rect x="160" y="8" width="100" height="92" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <path d="M 210 30 C 198 42, 196 54, 210 60 C 224 54, 222 42, 210 30 Z" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
        <rect x="172" y="74" width="76" height="18" rx="4" fill="var(--surface)" />
        <text x="210" y="87" textAnchor="middle" fill="var(--text-dim)" fontSize="9" fontFamily="var(--fa)">
          {l.low}
        </text>
        <text x="210" y="118" textAnchor="middle" fill="var(--text)" fontSize="10" fontWeight="500" fontFamily="var(--fa)">
          {l.creamy}
        </text>

        {/* Card 3: Watery */}
        <rect x="280" y="8" width="100" height="92" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <path d="M 330 28 C 316 42, 314 56, 330 62 C 346 56, 344 42, 330 28 Z" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="1.5" />
        <rect x="292" y="74" width="76" height="18" rx="4" fill="var(--violet-soft)" />
        <text x="330" y="87" textAnchor="middle" fill="var(--violet)" fontSize="9" fontWeight="600" fontFamily="var(--fa)">
          {l.fertile}
        </text>
        <text x="330" y="118" textAnchor="middle" fill="var(--text)" fontSize="10" fontWeight="500" fontFamily="var(--fa)">
          {l.watery}
        </text>

        {/* Card 4: Stretchy Egg-White (Spinnbarkeit) */}
        <rect x="400" y="8" width="100" height="92" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        {/* Upper fingertip pad */}
        <rect x="438" y="24" width="24" height="10" rx="5" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.2" />
        {/* Lower fingertip pad */}
        <rect x="438" y="56" width="24" height="10" rx="5" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.2" />
        {/* Stretchy elastic mucin thread */}
        <path d="M 450 34 C 448 44, 448 46, 450 56 C 452 46, 452 44, 450 34 Z" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="2" />
        {/* Elasticity stretch arrows */}
        <path d="M 468 40 L 468 50 M 465 42 L 468 39 L 471 42 M 465 48 L 468 51 L 471 48" stroke="var(--signal)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="412" y="74" width="76" height="18" rx="4" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" />
        <text x="450" y="87" textAnchor="middle" fill="var(--signal-text)" fontSize="9" fontWeight="700" fontFamily="var(--fa)">
          {l.peak}
        </text>
        <text x="450" y="118" textAnchor="middle" fill="var(--text)" fontSize="10" fontWeight="500" fontFamily="var(--fa)">
          {l.eggWhite}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   14. CONCEPTION JOURNEY ILLUSTRATION (conception, item 5)
   ------------------------------------------------------------------------- */
const CONCEPTION_JOURNEY_LABELS = {
  fa: {
    ovulation: '۱. تخمک‌گذاری',
    ovulationDesc: 'آزاد شدن تخمک',
    capacitation: '۲. فعال‌سازی اسپرم',
    capacitationDesc: 'آمادگی برای نفوذ',
    fertilization: '۳. لقاح و سد محافظ',
    fertilizationDesc: 'یک اسپرم وارد می‌شود',
    implantation: '۴. لانه‌گزینی',
    implantationDesc: 'چسبیدن به دیوارهٔ رحم',
    caption: 'از آزاد شدن تخمک تا لقاح در لولهٔ رحم و لانه‌گزینی در دیوارهٔ رحم',
  },
  en: {
    ovulation: '1. Ovulation',
    ovulationDesc: 'Egg released into tube',
    capacitation: '2. Capacitation',
    capacitationDesc: 'Sperm primed for entry',
    fertilization: '3. Fertilization',
    fertilizationDesc: 'Single sperm fuses, shell locks',
    implantation: '4. Implantation',
    implantationDesc: 'Nests in uterine wall',
    caption: 'Stages of conception: from ovulation and sperm capacitation to fertilization in the fallopian tube and uterine implantation',
  },
  fr: {
    ovulation: '1. Ovulation',
    ovulationDesc: 'Ovule libéré dans la trompe',
    capacitation: '2. Capacitation',
    capacitationDesc: 'Spermatozoïdes préparés',
    fertilization: '3. Fécondation',
    fertilizationDesc: 'Fusion et verrouillage',
    implantation: '4. Nidation',
    implantationDesc: 'Installation dans l’utérus',
    caption: 'De l’ovulation à la nidation : les étapes de la conception',
  },
  es: {
    ovulation: '1. Ovulación',
    ovulationDesc: 'Óvulo liberado a la trompa',
    capacitation: '2. Capacitación',
    capacitationDesc: 'Espermatozoides listos',
    fertilization: '3. Fecundación',
    fertilizationDesc: 'Un solo espermatozoide',
    implantation: '4. Implantación',
    implantationDesc: 'Fijación al endometrio',
    caption: 'Cómo ocurre un embarazo: ovulación, capacitación, fecundación en la trompa e implantación en el útero',
  },
  ar: {
    ovulation: '١. التبويض',
    ovulationDesc: 'انطلاق البويضة في القناة',
    capacitation: '٢. تأهيل النطاف',
    capacitationDesc: 'الاستعداد للاختراق',
    fertilization: '٣. الإخصاب',
    fertilizationDesc: 'اندماج نطفة وقفل الغشاء',
    implantation: '٤. الانغراس',
    implantationDesc: 'الاستقرار في جدار الرحم',
    caption: 'مراحل الإخصاب والحمل: من انطلاق البويضة حتى التلقيح في قناة فالوب والانغراس في جدار الرحم',
  },
  ur: {
    ovulation: '۱. بیضہ ریزی',
    ovulationDesc: 'بیضہ فیلوپین ٹیوب میں',
    capacitation: '۲. فعال سازی',
    capacitationDesc: 'نفوذ کے لیے تیاری',
    fertilization: '۳. بارآوری (لقاح)',
    fertilizationDesc: 'ایک سپرم کا ملاپ اور سدِ راہ',
    implantation: '۴. امپلانٹیشن',
    implantationDesc: 'رحم کی دیوار میں جڑنا',
    caption: 'حمل کے مراحل: بیضہ ریزی اور سپرم کے سفر سے لے کر فیلوپین ٹیوب میں بارآوری اور رحم میں نفوذ تک',
  },
  ps: {
    ovulation: '۱. تخمک‌ګذاري',
    ovulationDesc: 'ټیوب ته د هګۍ تلل',
    capacitation: '۲. د سپرم فعالېدل',
    capacitationDesc: 'ننوتلو ته چمتووالی',
    fertilization: '۳. القاح او نښلول',
    fertilizationDesc: 'د یوه سپرم ننوتل او قلف',
    implantation: '۴. ځای پر ځای کېدل',
    implantationDesc: 'د رحم په دیوال کې نښتل',
    caption: 'د امیندوارۍ مرحلې: د هګۍ له وتلو او د سپرم له حرکت څخه تر القاح او په رحم کې د ځای پر ځای کېدو پورې',
  },
  hy: {
    ovulation: '1. Ձվազատում',
    ovulationDesc: 'Ձվաբջիջը դուրս է գալիս',
    capacitation: '2. Կապացիտացիա',
    capacitationDesc: 'Սերմնաբջիջը պատրաստվում է',
    fertilization: '3. Բեղմնավորում',
    fertilizationDesc: 'Միաձուլվում է մեկը',
    implantation: '4. Պատվաստում',
    implantationDesc: 'Ամրանում է արգանդում',
    caption: 'Ինչպես է սկսվում հղիությունը՝ ձվազատումից մինչև բեղմնավորում արգանդափողում և պատվաստում արգանդում',
  },
};

export function ConceptionJourneyIllustration({ lang = 'fa' }) {
  const l = CONCEPTION_JOURNEY_LABELS[lang] || CONCEPTION_JOURNEY_LABELS.fa;

  return (
    <div className="wiki-illustration-wrap" role="img" aria-label={l.caption}>
      <svg viewBox="0 0 540 148" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ direction: 'ltr', display: 'block', width: '100%', maxWidth: '520px' }}>
        {/* Card 1: Ovulation */}
        <rect x="24" y="8" width="114" height="98" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <path d="M 38 42 C 42 28, 58 26, 72 30 C 82 34, 82 50, 72 54 C 58 58, 42 56, 38 42 Z" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx="82" cy="42" r="9" fill="var(--violet-soft)" stroke="var(--violet)" strokeWidth="2" />
        <circle cx="70" cy="42" r="1.5" fill="var(--violet)" />
        <circle cx="94" cy="42" r="1.5" fill="var(--violet)" />
        <circle cx="82" cy="30" r="1.5" fill="var(--violet)" />
        <circle cx="82" cy="54" r="1.5" fill="var(--violet)" />
        <path d="M 94 48 C 102 52, 112 48, 118 42" stroke="var(--violet)" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="2 2" />
        <rect x="34" y="76" width="94" height="18" rx="4" fill="var(--surface)" />
        <text x="81" y="89" textAnchor="middle" fill="var(--violet)" fontSize="9" fontWeight="600" fontFamily="var(--fa)">
          {l.ovulation}
        </text>
        <text x="81" y="122" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="500" fontFamily="var(--fa)">
          {l.ovulationDesc}
        </text>

        {/* Connector 1 -> 2 */}
        <path d="M 141 54 L 147 54 M 144 50 L 148 54 L 144 58" stroke="var(--line-strong)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

        {/* Card 2: Capacitation & Journey */}
        <rect x="150" y="8" width="114" height="98" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <path d="M 160 30 C 185 33, 215 33, 248 30" stroke="var(--line)" strokeWidth="1" strokeDasharray="3 3" />
        <path d="M 160 56 C 185 53, 215 53, 248 56" stroke="var(--line)" strokeWidth="1" strokeDasharray="3 3" />
        <ellipse cx="222" cy="43" rx="6" ry="3.5" fill="var(--signal)" stroke="var(--signal)" strokeWidth="1" />
        <circle cx="225" cy="43" r="7.5" stroke="var(--signal)" strokeWidth="1" strokeDasharray="2 2" opacity="0.8" />
        <path d="M 216 43 C 208 38, 202 48, 194 43 C 188 39, 182 47, 174 43" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <ellipse cx="204" cy="50" rx="3.5" ry="2" fill="var(--signal)" opacity="0.5" />
        <path d="M 200 50 C 195 47, 192 53, 187 50" stroke="var(--signal)" opacity="0.5" strokeWidth="1" strokeLinecap="round" />
        <rect x="160" y="76" width="94" height="18" rx="4" fill="var(--surface)" />
        <text x="207" y="89" textAnchor="middle" fill="var(--signal-text)" fontSize="9" fontWeight="600" fontFamily="var(--fa)">
          {l.capacitation}
        </text>
        <text x="207" y="122" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="500" fontFamily="var(--fa)">
          {l.capacitationDesc}
        </text>

        {/* Connector 2 -> 3 */}
        <path d="M 267 54 L 273 54 M 270 50 L 274 54 L 270 58" stroke="var(--line-strong)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

        {/* Card 3: Fertilization & Lock */}
        <rect x="276" y="8" width="114" height="98" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <circle cx="333" cy="42" r="16" fill="var(--fertile)" stroke="var(--follicular)" strokeWidth="2" />
        <circle cx="333" cy="42" r="20" stroke="var(--violet)" strokeWidth="1.2" strokeDasharray="3 2" />
        <circle cx="333" cy="42" r="24" stroke="var(--follicular)" strokeWidth="1" opacity="0.4" />
        <ellipse cx="316" cy="42" rx="4" ry="2.5" fill="var(--signal)" />
        <path d="M 312 42 C 304 38, 298 46, 290 42" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <ellipse cx="350" cy="24" rx="3" ry="1.8" fill="var(--text-dim)" opacity="0.4" />
        <path d="M 353 23 L 358 18" stroke="var(--text-dim)" opacity="0.4" strokeWidth="1" strokeLinecap="round" />
        <path d="M 346 22 L 350 26 M 350 22 L 346 26" stroke="var(--signal)" strokeWidth="1" />
        <rect x="286" y="76" width="94" height="18" rx="4" fill="var(--surface)" />
        <text x="333" y="89" textAnchor="middle" fill="var(--violet)" fontSize="9" fontWeight="600" fontFamily="var(--fa)">
          {l.fertilization}
        </text>
        <text x="333" y="122" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="500" fontFamily="var(--fa)">
          {l.fertilizationDesc}
        </text>

        {/* Connector 3 -> 4 */}
        <path d="M 393 54 L 399 54 M 396 50 L 400 54 L 396 58" stroke="var(--line-strong)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

        {/* Card 4: Implantation */}
        <rect x="402" y="8" width="114" height="98" rx="8" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1" />
        <rect x="472" y="16" width="36" height="52" rx="5" fill="var(--signal-soft)" stroke="var(--signal)" strokeWidth="1" />
        <path d="M 488 22 C 486 30, 492 34, 490 42 C 488 50, 494 54, 492 60" stroke="var(--signal)" strokeWidth="1" opacity="0.35" />
        <circle cx="468" cy="42" r="12" fill="var(--surface)" stroke="var(--signal)" strokeWidth="1.5" />
        <circle cx="471" cy="39" r="3.5" fill="var(--signal)" />
        <circle cx="467" cy="43" r="3" fill="var(--signal)" opacity="0.8" />
        <circle cx="472" cy="45" r="2.5" fill="var(--signal)" opacity="0.7" />
        <path d="M 478 36 L 484 34 M 479 42 L 486 42 M 478 48 L 484 50" stroke="var(--signal)" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="412" y="76" width="94" height="18" rx="4" fill="var(--surface)" />
        <text x="459" y="89" textAnchor="middle" fill="var(--signal-text)" fontSize="9" fontWeight="600" fontFamily="var(--fa)">
          {l.implantation}
        </text>
        <text x="459" y="122" textAnchor="middle" fill="var(--text)" fontSize="9.5" fontWeight="500" fontFamily="var(--fa)">
          {l.implantationDesc}
        </text>
      </svg>
      <div className="wiki-illustration-caption">{l.caption}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   DISPATCHER
   ------------------------------------------------------------------------- */
export function getWikiIllustration(articleId, itemIndex, lang) {
  if (articleId === 'cycle-fundamentals' && itemIndex === 1) {
    return () => <CyclePhasesIllustration lang={lang} />;
  }
  if (articleId === 'bleeding-volume' && itemIndex === 0) {
    return () => <BleedingVolumeIllustration lang={lang} />;
  }
  if (articleId === 'conception' && itemIndex === 0) {
    return () => <FertileWindowIllustration lang={lang} />;
  }
  if (articleId === 'conception' && itemIndex === 1) {
    return () => <OvulationVariabilityIllustration lang={lang} />;
  }
  if (articleId === 'conception' && itemIndex === 5) {
    return () => <ConceptionJourneyIllustration lang={lang} />;
  }
  if (articleId === 'vaginal-microbiome' && itemIndex === 1) {
    return () => <VaginalPhIllustration lang={lang} />;
  }
  if (articleId === 'contraception' && itemIndex === 0) {
    return () => <ContraceptionEfficacyIllustration lang={lang} />;
  }
  if (articleId === 'freeze-grounding' && itemIndex === 0) {
    return () => <PolyvagalLadderIllustration lang={lang} />;
  }
  if (articleId === 'first-time' && itemIndex === 1) {
    return () => <HymenVariantsIllustration lang={lang} />;
  }
  if (articleId === 'cycle-exercise' && itemIndex === 0) {
    return () => <CycleEnergyIllustration lang={lang} />;
  }
  if (articleId === 'healthy-sexual-dynamics' && itemIndex === 1) {
    return () => <DualControlIllustration lang={lang} />;
  }
  if (articleId === 'toy-safety' && itemIndex === 0) {
    return () => <ToyMaterialsIllustration lang={lang} />;
  }
  if (articleId === 'anatomy' && itemIndex === 2) {
    return () => <LabiaVariantsIllustration lang={lang} />;
  }
  if (articleId === 'anatomy' && itemIndex === 0) {
    return () => <ClitoralAnatomyIllustration lang={lang} />;
  }
  if (articleId === 'conception' && itemIndex === 2) {
    return () => <CervicalMucusIllustration lang={lang} />;
  }
  return null;
}
