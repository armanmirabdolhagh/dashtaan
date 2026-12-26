// Static content for the Games/Relax hub: no state, no side effects (same role as content.jsx
// for the rest of the app). Copy here is lower-stakes than clinical content elsewhere in the
// app, but yoga cues still touch the body during menstruation, so keep the "no inversions /
// no deep twists on heavy-flow days" caution intact if this list is ever edited — see
// GAMES_HUB_SPEC.md §4 for the review bar each section needs.
//
// LOCALIZATION (2026-08-28): text strings now live in per-locale modules (gamesContent.fa.js /
// gamesContent.ar.js), dispatched by getLocale() at access time. Image imports stay here since
// they are locale-independent. The getter functions (breathPatterns(), yogaPoses(), etc.)
// replace the old static constants.

import { getLocale, baseLanguage } from '../locale-core.js';
import { GAMES_CONTENT_FA } from './gamesContent.fa.js';
import { GAMES_CONTENT_AR } from './gamesContent.ar.js';
import { GAMES_CONTENT_UR } from './gamesContent.ur.js';
import { GAMES_CONTENT_PS } from './gamesContent.ps.js';
import { GAMES_CONTENT_EN } from './gamesContent.en.js';
import { GAMES_CONTENT_ES } from './gamesContent.es.js';
import { GAMES_CONTENT_FR } from './gamesContent.fr.js';
import { GAMES_CONTENT_HY } from './gamesContent.hy.js';

function localGames() {
  const lang = baseLanguage(getLocale());
  if (lang === 'ar') return GAMES_CONTENT_AR;
  if (lang === 'ur') return GAMES_CONTENT_UR;
  if (lang === 'ps') return GAMES_CONTENT_PS;
  if (lang === 'en') return GAMES_CONTENT_EN;
  if (lang === 'es') return GAMES_CONTENT_ES;
  if (lang === 'fr') return GAMES_CONTENT_FR;
  if (lang === 'hy') return GAMES_CONTENT_HY;
  return GAMES_CONTENT_FA;
}

// Low-risk, no-equipment poses only. No inversions, no deep twists — safe as a general default
// during menstruation. Hold durations are gentle (30-45s), framed as "as long as feels good."
//
// `img` for each pose is a 640px-wide WebP (2026-10-06), downscaled from illustrations the maintainers
// supplied that day — one per pose, ids match the filenames. They replaced the 2026-08-29 PNG crops
// (one shared reference sheet, 311 KiB for the five). All five are square; `reclinebound` and
// `supinetwist` were redrawn the same day to match their cues (the first drawings showed feet flat
// and an ankle over the knee). The arch-and-plant background is part of every drawing, not padding.
// `.yoga-pose-img` now fills its card edge to edge (≤ ~350 CSS px inside `.yoga-wrap`), so 640px
// covers a 2× screen; the old 320px cap left dark bands beside a square cream image.
// Re-encode: PIL, LANCZOS, `quality=82, method=6`.
import imgChild from './assets/pose-child.webp';
import imgCatCow from './assets/pose-catcow.webp';
import imgSupineTwist from './assets/pose-supinetwist.webp';
import imgReclineBound from './assets/pose-reclinebound.webp';
import imgLegsUpWall from './assets/pose-legsupwall.webp';

// Image data keyed by pose id — merged with the locale text at access time.
const POSE_IMAGES = {
  child:        { img: imgChild,        imgW: 640, imgH: 640 },
  catcow:       { img: imgCatCow,       imgW: 640, imgH: 640 },
  supinetwist:  { img: imgSupineTwist,  imgW: 640, imgH: 640 },
  reclinebound: { img: imgReclineBound, imgW: 640, imgH: 640 },
  legsupwall:   { img: imgLegsUpWall,   imgW: 640, imgH: 640 },
};

// Getter functions — called at render time so locale switch takes effect immediately.
const breathPatterns = () => localGames().BREATH_PATTERNS;

// yogaPoses() merges locale text with the locale-independent image data.
const yogaPoses = () => localGames().YOGA_POSES.map(p => ({ ...p, ...POSE_IMAGES[p.id] }));

const groundingSteps = () => localGames().GROUNDING_STEPS;

// Ambient tracks — rain/waves/piano are recordings, noise is synthesized (see AmbientPlayer.jsx).
// 'piano' replaced 'drone' on 2026-10-09. Ids must stay in sync with AmbientPlayer's FILE_TRACKS /
// buildGraph AND the sanitizeGames lastTrack whitelist in engine.js (test/ambient-tracks.test.js).
const ambientTracks = () => localGames().AMBIENT_TRACKS;

// Care page (2026-10-12; children, nature and women added 2026-10-13). Every Instagram handle and every
// donation page below was read off the organisation's OWN website — the href in its own header,
// footer or "donate" button — never from a directory or a search snippet: a wrong link sends her
// money to a stranger. Iranian sites were read from a connection inside Iran (they do not answer
// abroad); several international donation pages refuse connections from Iran, which is one more
// reason Persian lists Iranian organisations.
//   vafa        vafashelter.com — home footer; donate: its "helping us" page
//   rasa        rasaanimalshelter.com/en — footer; donate: its "fundraisers" page
//   mahak       mahak-charity.org — footer; donate: its online-payment page
//   komak       komakchild.org — registered NGO (no. 35546); donate: its «کمک آنلاین» page; no
//               Instagram link on its own site, so none is shown
//   cheetah     wildlife.ir (Iranian Cheetah Society, NGO since 2001); donate: its /donate page
//   atena       atena-ngo.com — footer; donate: its «کمک نقدی آنلاین» page. Its on-screen line is
//               deliberately plain («حمایت و توانمندسازی زنان»): the shelter it runs is not named
//               on a page that may be read over her shoulder.
//   wap · ifaw · humaneworld · soidog · unicef · sos · tnc · rainforest · ocean · unwomen · w4w ·
//               malala — each site's own
//               header/footer links
// Deliberately NOT listed: Pardis (Tabriz) — nothing verifiable; Persian Wildlife Heritage
// Foundation — defunct, members detained, a real risk to list in an app whose users may be under
// coercion; Save the Children and WWF — their sites refused every connection, so no link could be
// checked; derakhtkari.com — its news stopped in 2018. No follower, animal or donation counts are
// shown: they go stale on the day they are written.
const ORG_LINKS = {
  vafa: { instagram: 'official_vafa_animal_shelter', donate: 'https://vafashelter.com/helping-us/' },
  rasa: { instagram: 'rasaanimalshelter', donate: 'https://www.rasaanimalshelter.com/en/fundraisers' },
  mahak: { instagram: 'mahakcharity', donate: 'https://mahak-charity.org/online-payment/' },
  komak: { instagram: null, donate: 'https://komakchild.org/product/online-donations/' },
  cheetah: { instagram: 'iranian.cheetah', donate: 'https://www.wildlife.ir/donate/' },
  atena: { instagram: 'atena_ngo', donate: 'https://atena-ngo.com/donate' },
  wap: { instagram: 'world_animal_protection', donate: 'https://www.worldanimalprotection.org/support-us/' },
  ifaw: { instagram: 'ifawglobal', donate: 'https://www.ifaw.org/support' },
  humaneworld: { instagram: 'humaneworldforanimals', donate: 'https://secure.humaneworld.org/page/160634/donate/1' },
  soidog: { instagram: 'soidogfoundation', donate: 'https://www.soidog.org/content/make-donation' },
  unicef: { instagram: 'unicef', donate: 'https://help.unicef.org/global/donate' },
  sos: { instagram: 'sos_childrens_villages', donate: 'https://www.sos-childrensvillages.org/what-you-can-do/sponsor-or-donate/donation/donate-online' },
  tnc: { instagram: 'nature_org', donate: 'https://www.nature.org/en-us/membership-and-giving/donate-to-our-mission/' },
  rainforest: { instagram: 'rainforesttrust', donate: 'https://www.rainforesttrust.org/get-involved/ways-to-give/' },
  ocean: { instagram: 'oceanconservancy', donate: 'https://donate.oceanconservancy.org/page/177540/donate/1' },
  unwomen: { instagram: 'unwomen', donate: 'https://donate.unwomen.org/en' },
  w4w: { instagram: 'womenforwomen', donate: 'https://www.womenforwomen.org/ways-to-give' },
  malala: { instagram: 'malalafund', donate: 'https://malala.org/donate' },
};

// Display order, a deliberate product decision (2026-10-13). No headings on screen: the group only sets the order
// and the card's icon.
const CARE_GROUPS = ['animals', 'women', 'nature', 'children'];

// The locale's organisations in CARE_GROUPS order (stable within a group), each with its links
// attached. An id with no ORG_LINKS entry, or an unknown group, is dropped rather than shown wrong.
const careOrgs = () => localGames().CARE_ORGS
  .filter(org => ORG_LINKS[org.id] && CARE_GROUPS.includes(org.group))
  .map(org => {
    const { instagram, donate } = ORG_LINKS[org.id];
    return { ...org, donate, handle: instagram, instagram: instagram ? `https://www.instagram.com/${instagram}/` : null };
  })
  .sort((a, b) => CARE_GROUPS.indexOf(a.group) - CARE_GROUPS.indexOf(b.group));

export { breathPatterns, yogaPoses, groundingSteps, ambientTracks, careOrgs };
