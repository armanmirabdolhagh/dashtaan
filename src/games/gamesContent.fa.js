// Provenance: Extracted verbatim from gamesContent.jsx (Persian source)

export const GAMES_CONTENT_FA = {
  BREATH_PATTERNS: {
    box: { label: 'تنفس جعبه‌ای (Box)', phases: [
      { key: 'in', label: 'دم', ms: 4000 },
      { key: 'hold1', label: 'نگه‌داشتن', ms: 4000 },
      { key: 'out', label: 'بازدم', ms: 4000 },
      { key: 'hold2', label: 'نگه‌داشتن', ms: 4000 },
    ]},
    '478': { label: 'تنفس ۴-۷-۸', phases: [
      { key: 'in', label: 'دم', ms: 4000 },
      { key: 'hold1', label: 'نگه‌داشتن', ms: 7000 },
      { key: 'out', label: 'بازدم', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'حالت کودک (Child\'s Pose)', cue: 'زانوها را باز کن، باسن را به سمت پاشنه‌ها ببر و پیشانی را روی زمین بگذار. نفس عمیق و آرام.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'گربه-گاو (Cat-Cow)', cue: 'روی دست و زانو بایست؛ با دم کمر را گود کن، با بازدم کمر را گرد کن. آرام و ریتمیک تکرار کن.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'چرخش خوابیده (Supine Twist)', cue: 'به پشت بخواب، زانوها را جمع کن و به آرامی به یک طرف بچرخان. شانه‌ها روی زمین بمانند.', holdSec: 40, note: 'چرخش ملایم؛ اگر درد داری فشار نده.' },
    { id: 'reclinebound', label: 'پروانه خوابیده (Reclining Bound Angle)', cue: 'به پشت بخواب، کف پاها را به هم بچسبان و زانوها را به طرفین باز کن. دست‌ها کنار بدن، شل.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'پاها بالای دیوار (Legs-Up-the-Wall)', cue: 'باسن نزدیک دیوار، پاها را عمود بالا ببر و روی دیوار تکیه بده. برای آرامش عمومی مفید است.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: '۵ چیزی که می‌بینی را نام ببر', sense: 'دیدن' },
    { n: 4, prompt: '۴ چیزی که لمس می‌کنی یا حس می‌کنی را نام ببر', sense: 'لمس کردن' },
    { n: 3, prompt: '۳ صدایی که می‌شنوی را نام ببر', sense: 'شنیدن' },
    { n: 2, prompt: '۲ بویی که حس می‌کنی را نام ببر', sense: 'بوییدن' },
    { n: 1, prompt: '۱ طعمی که حس می‌کنی را نام ببر', sense: 'چشیدن' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'باران', tagline: 'نفس کشیدن زیر باران' },
    { id: 'waves', label: 'موج دریا', tagline: 'هم‌نفس با موج' },
    { id: 'noise', label: 'نویز سفید', tagline: 'برای اتاقی آرام‌تر' },
    { id: 'piano', label: 'پیانو', tagline: 'نت‌های آرام' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'atena', group: 'women', name: 'موسسه خیریه آتنا', about: 'تهران · حمایت و توانمندسازی زنان' },
    { id: 'vafa', group: 'animals', name: 'پناهگاه حیوانات وفا', about: 'هشتگرد و قزوین · سگ‌ها' },
    { id: 'rasa', group: 'animals', name: 'پناهگاه حیوانات رسا', about: 'گرمسار · سگ‌ها و حیوانات بی‌سرپناه' },
    { id: 'mahak', group: 'children', name: 'مؤسسه خیریه محک', about: 'حمایت از کودکان مبتلا به سرطان' },
    { id: 'komak', group: 'children', name: 'مؤسسه حمایت از کودکان بی‌پناه «کمک»', about: 'دارو، غذا و تحصیل کودکان نیازمند' },
    { id: 'cheetah', group: 'nature', name: 'انجمن یوزپلنگ ایرانی', about: 'حفاظت از یوزپلنگ آسیایی و زیستگاهش' },
  ],
};
