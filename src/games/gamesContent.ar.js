// Provenance: Translated from gamesContent.jsx (Arabic is unreviewed machine translation)

export const GAMES_CONTENT_AR = {
  BREATH_PATTERNS: {
    box: { label: 'التنفس الصندوقي (Box)', phases: [
      { key: 'in', label: 'شهيق', ms: 4000 },
      { key: 'hold1', label: 'حبس', ms: 4000 },
      { key: 'out', label: 'زفير', ms: 4000 },
      { key: 'hold2', label: 'حبس', ms: 4000 },
    ]},
    '478': { label: 'تنفس ٤-٧-٨', phases: [
      { key: 'in', label: 'شهيق', ms: 4000 },
      { key: 'hold1', label: 'حبس', ms: 7000 },
      { key: 'out', label: 'زفير', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'وضعية الطفل (Child\'s Pose)', cue: 'افتحي ركبتيكِ، قرّبي وركيكِ من كعبيكِ، وضعي جبهتكِ على الأرض. تنفسي بعمق وهدوء.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'القطة-البقرة (Cat-Cow)', cue: 'قفي على يديكِ وركبتيكِ؛ مع الشهيق قوسّي ظهركِ للأسفل، ومع الزفير قوّسيه للأعلى. كرري بهدوء وإيقاع.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'الالتواء المستلقي (Supine Twist)', cue: 'استلقي على ظهركِ، اجمعي ركبتيكِ ولفيهما ببطء إلى جانب واحد. دعي كتفيكِ على الأرض.', holdSec: 40, note: 'التواء لطيف؛ لا تضغطي إذا شعرتِ بألم.' },
    { id: 'reclinebound', label: 'الفراشة المستلقية (Reclining Bound Angle)', cue: 'استلقي على ظهركِ، اجمعي باطن قدميكِ معًا وافتحي ركبتيكِ للجانبين. ذراعاكِ بجانبكِ، مسترخية.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'الساقان على الحائط (Legs-Up-the-Wall)', cue: 'قرّبي حوضكِ من الحائط، وارفعي ساقيكِ عمودياً للاتكاء عليه. مفيد للاسترخاء العام.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'حدّدي ٥ أشياء ترينها حولكِ', sense: 'البصر' },
    { n: 4, prompt: 'حدّدي ٤ أشياء يمكنكِ لمسها أو الشعور بها', sense: 'اللمس' },
    { n: 3, prompt: 'حدّدي ٣ أصوات تسمعينها الآن', sense: 'السمع' },
    { n: 2, prompt: 'حدّدي شيئين تشمّين رائحتهما', sense: 'الشمّ' },
    { n: 1, prompt: 'حدّدي شيئاً واحداً يمكنكِ تذوّقه', sense: 'التذوّق' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'مطر', tagline: 'أنفاسٌ تحت المطر' },
    { id: 'waves', label: 'أمواج البحر', tagline: 'مع إيقاع الموج' },
    { id: 'noise', label: 'ضوضاء بيضاء', tagline: 'لغرفةٍ أهدأ' },
    { id: 'piano', label: 'بيانو', tagline: 'نغماتٌ هادئة' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'الأمم المتحدة · سلامة المرأة وعملها والمساواة' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'عالمية · نساء ناجيات من الحروب يُعِدن بناء حياتهن' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'عالمية · تعليم الفتيات' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'عالمية · حيوانات المزارع والبرّية والأليفة' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'عالمية · إنقاذ الحيوانات ورعايتها' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'عالمية · سابقاً Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'تايلاند · كلاب وقطط الشوارع' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'الأمم المتحدة · صحة الأطفال وغذاؤهم وتعليمهم' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'عالمية · بيوت وأسر للأطفال المحرومين من رعاية الوالدين' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'عالمية · حماية الأرض والمياه' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'عالمية · شراء الغابات المطيرة وحمايتها' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'عالمية · محيطات نظيفة وسليمة' },
  ],
};
