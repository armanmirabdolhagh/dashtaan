// Provenance: Translated for Urdu locale support in Dashtan

export const GAMES_CONTENT_UR = {
  BREATH_PATTERNS: {
    box: { label: 'باکس بریدھنگ (Box)', phases: [
      { key: 'in', label: 'سانس اندر', ms: 4000 },
      { key: 'hold1', label: 'روکیں', ms: 4000 },
      { key: 'out', label: 'سانس باہر', ms: 4000 },
      { key: 'hold2', label: 'روکیں', ms: 4000 },
    ]},
    '478': { label: '۴-۷-۸ سانس کی مشق', phases: [
      { key: 'in', label: 'سانس اندر', ms: 4000 },
      { key: 'hold1', label: 'روکیں', ms: 7000 },
      { key: 'out', label: 'سانس باہر', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'چائلڈ پوز (Child\'s Pose)', cue: 'گھٹنے کھولیں، کولہے ایڑیوں کی طرف لے جائیں اور ماتھا زمین پر رکھیں۔ گہرے اور پرسکون سانس لیں۔', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'کیٹ-کاؤ پوز (Cat-Cow)', cue: 'ہاتھوں اور گھتنوں کے بل آئیں؛ سانس اندر لیتے ہوئے کمر نیچے کی طرف جھکائیں، سانس باہر نکالتے ہوئے کمر اوپر گول کریں۔ پرسکون اور ہموار انداز میں دہرائیں۔', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'لیٹ کر موڑنا (Supine Twist)', cue: 'پیٹھ کے بل لیٹیں، گھٹنے موڑیں اور آہستہ سے ایک طرف لے جائیں۔ کندھوں کو زمین پر رکھیں۔', holdSec: 40, note: 'ہلکا موڑ؛ اگر درد محسوس ہو تو دباؤ نہ ڈالیں۔' },
    { id: 'reclinebound', label: 'لیٹی ہوئی تتلی (Reclining Bound Angle)', cue: 'پیٹھ کے بل لیٹیں، تلووں کو آپس میں ملا لیں اور گھٹنوں کو دونوں طرف کھول دیں۔ بازو پہلو میں پرسکون رکھیں۔', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'دیوار کے ساتھ ٹانگیں (Legs-Up-the-Wall)', cue: 'کولہے دیوار کے قریب لائیں، ٹانگیں سیدھی اوپر دیوار کے سہارے کھڑی کریں۔ عمومی سکون کے لیے مفید ہے۔', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'اپنے اردگرد ایسی ۵ چیزیں دیکھیں جنہیں آپ دیکھ سکتی ہیں', sense: 'دیکھنا' },
    { n: 4, prompt: 'ایسی ۴ چیزیں جنہیں آپ چھو یا محسوس کر سکتی ہیں', sense: 'چھونا' },
    { n: 3, prompt: 'ایسی ۳ آوازیں جو آپ سن سکتی ہیں', sense: 'سننا' },
    { n: 2, prompt: 'ایسی ۲ چیزیں جن کی خوشبو آپ سونگھ سکتی ہیں', sense: 'سونگھنا' },
    { n: 1, prompt: 'ایسی ۱ چیز جس کا ذائقہ آپ چکھ سکتی ہیں', sense: 'چکھنا' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'بارش', tagline: 'بارش میں سانس' },
    { id: 'waves', label: 'سمندر کی لہریں', tagline: 'لہروں کے ساتھ سانس' },
    { id: 'noise', label: 'سفید شور', tagline: 'پرسکون کمرے کے لیے' },
    { id: 'piano', label: 'پیانو', tagline: 'دھیمے سُر' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'اقوامِ متحدہ · خواتین کا تحفظ، روزگار اور برابری' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'عالمی · جنگ سے متاثرہ خواتین کی نئی زندگی' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'عالمی · لڑکیوں کی تعلیم' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'عالمی · فارم، جنگلی اور پالتو جانور' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'عالمی · جانوروں کا بچاؤ اور دیکھ بھال' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'عالمی · پہلے Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'تھائی لینڈ · گلیوں کے کتے اور بلیاں' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'اقوامِ متحدہ · بچوں کی صحت، خوراک اور تعلیم' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'عالمی · والدین کی سرپرستی سے محروم بچوں کے لیے گھر اور خاندان' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'عالمی · زمین اور پانی کا تحفظ' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'عالمی · بارانی جنگلات کی خریداری اور تحفظ' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'عالمی · صاف اور صحت مند سمندر' },
  ],
};
