// Eastern Armenian (reformed spelling) text for the Rest tab, added 2026-12-23. Translated by Claude from the English
// text; NOT reviewed by a native speaker (the clinical-copy review list, 2026-12-24 Armenian entry).

export const GAMES_CONTENT_HY = {
  BREATH_PATTERNS: {
    box: { label: 'Քառակուսի շնչառություն', phases: [
      { key: 'in', label: 'Ներշնչիր', ms: 4000 },
      { key: 'hold1', label: 'Պահիր', ms: 4000 },
      { key: 'out', label: 'Արտաշնչիր', ms: 4000 },
      { key: 'hold2', label: 'Պահիր', ms: 4000 },
    ]},
    '478': { label: '4-7-8 շնչառություն', phases: [
      { key: 'in', label: 'Ներշնչիր', ms: 4000 },
      { key: 'hold1', label: 'Պահիր', ms: 7000 },
      { key: 'out', label: 'Արտաշնչիր', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'Երեխայի դիրք', cue: 'Ծնկի իջիր՝ ծնկներդ լայն բացած, նստիր կրունկներիդ և ճակատդ հպիր հատակին։ Դանդաղ ու խոր շնչիր։', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'Կատու-կով', cue: 'Կանգնիր չորեքթաթ. ներշնչելիս մեջքդ իջեցրու, արտաշնչելիս կլորացրու վեր։ Կրկնիր սահուն, հավասար ռիթմով։', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'Պտույտ մեջքի վրա', cue: 'Պառկիր մեջքիդ, ծնկներդ ծալիր միասին և մեղմ իջեցրու մի կողմ։ Ուսերդ հատակից մի՛ կտրիր։', holdSec: 40, note: 'Պտույտը պետք է մեղմ լինի. եթե ցավում է, կանգ առ։' },
    { id: 'reclinebound', label: 'Պառկած թիթեռ', cue: 'Պառկիր մեջքիդ, ներբաններդ միացրու և թող ծնկներդ բացվեն կողքերի վրա։ Ձեռքերդ թուլացրու։', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'Ոտքերը պատին', cue: 'Մոտեցիր պատին, պառկիր և ոտքերդ ուղիղ հենիր պատին։ Հանգստացնում է և լավացնում արյան շրջանառությունը։', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'Գտիր 5 բան, որ տեսնում ես', sense: 'Տեսողություն' },
    { n: 4, prompt: 'Գտիր 4 բան, որին կարող ես ձեռք տալ', sense: 'Շոշափելիք' },
    { n: 3, prompt: 'Գտիր 3 ձայն, որ լսում ես', sense: 'Լսողություն' },
    { n: 2, prompt: 'Գտիր 2 հոտ, որ զգում ես', sense: 'Հոտառություն' },
    { n: 1, prompt: 'Գտիր 1 համ, որ զգում ես', sense: 'Համ' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'Անձրև', tagline: 'Շնչիր անձրևի հետ' },
    { id: 'waves', label: 'Ծովի ալիքներ', tagline: 'Շնչիր ալիքների հետ' },
    { id: 'noise', label: 'Սպիտակ աղմուկ', tagline: 'Որ շուրջդ ավելի լուռ լինի' },
    { id: 'piano', label: 'Դաշնամուր', tagline: 'Դանդաղ ու մեղմ մեղեդի' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'ՄԱԿ · կանանց անվտանգություն, աշխատանք և հավասար իրավունքներ' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'Ամբողջ աշխարհում · օգնում է պատերազմ տեսած կանանց նորից ոտքի կանգնել' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'Ամբողջ աշխարհում · աղջիկների կրթություն' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'Ամբողջ աշխարհում · գյուղատնտեսական, վայրի և ընտանի կենդանիներ' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'Ամբողջ աշխարհում · կենդանիների փրկություն և պաշտպանություն' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'Ամբողջ աշխարհում · նախկինում՝ Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'Թաիլանդ · փողոցային շներ և կատուներ' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'ՄԱԿ · երեխաների առողջություն, սնունդ և կրթություն' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'Ամբողջ աշխարհում · տուն և ընտանիք առանց ծնողական խնամքի մնացած երեխաների համար' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'Ամբողջ աշխարհում · հողի և ջրի պաշտպանություն' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'Ամբողջ աշխարհում · անձրևային անտառների գնում և պաշտպանություն' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'Ամբողջ աշխարհում · մաքուր, առողջ օվկիանոսներ' },
  ],
};
