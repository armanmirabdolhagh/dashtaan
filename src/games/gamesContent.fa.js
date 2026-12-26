// Provenance: Extracted verbatim from gamesContent.jsx (Persian source)

export const GAMES_CONTENT_FA = {
  BREATH_PATTERNS: {
    box: { label: 'تنفس جعبه‌ای', phases: [
      { key: 'in', label: 'دم', ms: 4000 },
      { key: 'hold1', label: 'مکث', ms: 4000 },
      { key: 'out', label: 'بازدم', ms: 4000 },
      { key: 'hold2', label: 'مکث', ms: 4000 },
    ]},
    '478': { label: 'تنفس ۴-۷-۸', phases: [
      { key: 'in', label: 'دم', ms: 4000 },
      { key: 'hold1', label: 'مکث', ms: 7000 },
      { key: 'out', label: 'بازدم', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'حالت کودک', cue: 'زانوهات رو باز کن، باسنت رو ببر سمت پاشنه‌ها و پیشونیت رو بذار روی زمین. عمیق و آروم نفس بکش.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'گربه و گاو', cue: 'چهار دست و پا شو؛ نفس که می‌کشی، کمرت رو به سمت زمین گود کن؛ نفست رو که بیرون می‌دی، پشتت رو به سمت سقف قوس بده. آروم و با ریتم نفست تکرار کن.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'چرخش خوابیده', cue: 'به پشت بخواب، زانوهات رو جمع کن و آروم به یه طرف بچرخون. شونه‌هات روی زمین بمونن.', holdSec: 40, note: 'چرخش ملایمه؛ اگه درد داری فشار نده.' },
    { id: 'reclinebound', label: 'پروانهٔ خوابیده', cue: 'به پشت بخواب، کف پاهات رو به هم بچسبون و بذار زانوهات از دو طرف باز بشن. دست‌هات رو شل کنار بدنت بذار.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'پاها روی دیوار', cue: 'باسنت رو نزدیک دیوار بذار، پاهات رو بالا ببر و به دیوار تکیه بده. برای آروم شدن خوبه.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: '۵ تا چیز بگو که می‌بینی', sense: 'دیدن' },
    { n: 4, prompt: '۴ تا چیز بگو که لمس می‌کنی', sense: 'لمس کردن' },
    { n: 3, prompt: '۳ تا صدا بگو که می‌شنوی', sense: 'شنیدن' },
    { n: 2, prompt: '۲ تا بو بگو که حس می‌کنی', sense: 'بو کردن' },
    { n: 1, prompt: '۱ مزه بگو که حس می‌کنی', sense: 'چشیدن' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'باران', tagline: 'یه نفس عمیق زیر بارون' },
    { id: 'waves', label: 'موج دریا', tagline: 'هم‌نفس با موج' },
    { id: 'noise', label: 'نویز سفید', tagline: 'برای یه اتاق آروم‌تر' },
    { id: 'piano', label: 'پیانو', tagline: 'نت‌های آروم' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'atena', group: 'women', name: 'مؤسسهٔ خیریهٔ آتنا', about: 'تهران · حمایت و توانمندسازی زنان' },
    { id: 'vafa', group: 'animals', name: 'پناهگاه حیوانات وفا', about: 'هشتگرد و قزوین · سگ‌ها' },
    { id: 'rasa', group: 'animals', name: 'پناهگاه حیوانات رسا', about: 'گرمسار · سگ‌ها و حیوانات بی‌سرپناه' },
    { id: 'mahak', group: 'children', name: 'مؤسسهٔ خیریهٔ محک', about: 'حمایت از کودکان مبتلا به سرطان' },
    { id: 'komak', group: 'children', name: 'مؤسسهٔ حمایت از کودکان بی‌پناه «کمک»', about: 'دارو، غذا و تحصیل کودکان نیازمند' },
    { id: 'cheetah', group: 'nature', name: 'انجمن یوزپلنگ ایرانی', about: 'حفاظت از یوزپلنگ آسیایی و زیستگاهش' },
  ],
};
