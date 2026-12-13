// Provenance: Translated for Pashto locale support in Dashtan

export const GAMES_CONTENT_PS = {
  BREATH_PATTERNS: {
    box: { label: 'باکس ساه اخیستنه (Box)', phases: [
      { key: 'in', label: 'دننه ساه', ms: 4000 },
      { key: 'hold1', label: 'ودروئ', ms: 4000 },
      { key: 'out', label: 'بهر ساه', ms: 4000 },
      { key: 'hold2', label: 'ودروئ', ms: 4000 },
    ]},
    '478': { label: '۴-۷-۸ د ساه اخیستنې تمرین', phases: [
      { key: 'in', label: 'دننه ساه', ms: 4000 },
      { key: 'hold1', label: 'ودروئ', ms: 7000 },
      { key: 'out', label: 'بهر ساه', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'د ماشوم حالت (Child\'s Pose)', cue: 'زنګنونه پرانیزئ، ورنونه د پښو پوندو ته ورسوئ او تندی پر ځمکه کیږدئ. ژورې او آرامې ساه واخلئ.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'پیشو-غوا حالت (Cat-Cow)', cue: 'پر لاسونو او زنګنونو کښینئ؛ په دننه ساه اخیستلو سره شا ښکته خوا ته کږه کړئ، او په بهر ساه ایستلو سره شا پورته خوا ته ګرده کړئ. په ارامۍ تکرار کړئ.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'په شا څمستلی تاوېدل (Supine Twist)', cue: 'پر شا څملئ، زنګنونه قات کړئ او په نرمۍ یې یوه اړخ ته یوسئ. اوږې پر ځمکه هوارې وساتئ.', holdSec: 40, note: 'نرم تاوېدل؛ که د درد احساس کوئ نو فشار مه راوړئ.' },
    { id: 'reclinebound', label: 'څمستلې تیتلۍ (Reclining Bound Angle)', cue: 'پر شا څملئ، د پښو تلي سره یوځای کړئ او زنګنونه دواړو خواوو ته پرانیزئ. لاسونه په آرامۍ څنګ ته کیږدئ.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'د دیوال سره پښې (Legs-Up-the-Wall)', cue: 'ورنونه دیوال ته نږدې کړئ او پښې نېغې پر دیوال پورته کیږدئ. د عمومي ارامتیا او آرامۍ لپاره ګټور دی.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'خپل شاوخوا ۵ شیان وګورئ چې تاسو یې لیدلی شئ', sense: 'لیدل' },
    { n: 4, prompt: '۴ شیان چې تاسو یې لمس کولی یا احساس کولی شئ', sense: 'لمس' },
    { n: 3, prompt: '۳ غږونه چې تاسو یې اوریدلی شئ', sense: 'اورېدل' },
    { n: 2, prompt: '۲ شیان چې بوی یې احساسولی شئ', sense: 'بوی کول' },
    { n: 1, prompt: '۱ شی چې خوند یې څکلی شئ', sense: 'خوند څکل' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'باران', tagline: 'په باران کې ساه' },
    { id: 'waves', label: 'د سمندر څپې', tagline: 'له څپو سره ساه' },
    { id: 'noise', label: 'سپین غږ', tagline: 'د ارامې کوټې لپاره' },
    { id: 'piano', label: 'پیانو', tagline: 'ارام سرونه' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'ملګري ملتونه · د ښځو خوندیتوب، کار او برابري' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'نړیوال · له جګړې ژغورل شوې ښځې چې خپل ژوند بیا جوړوي' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'نړیوال · د نجونو زده کړه' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'نړیوال · د فارم، ځنګلي او کورني ژوي' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'نړیوال · د ژویو ژغورنه او پالنه' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'نړیوال · پخوا Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'تایلنډ · د کوڅو سپي او پیشوګانې' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'ملګري ملتونه · د ماشومانو روغتیا، خواړه او زده کړه' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'نړیوال · د هغو ماشومانو لپاره کور او کورنۍ چې د مور او پلار پالنه نه لري' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'نړیوال · د ځمکې او اوبو ساتنه' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'نړیوال · د باراني ځنګلونو پېرل او ساتل' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'نړیوال · پاک او روغ سمندرونه' },
  ],
};
