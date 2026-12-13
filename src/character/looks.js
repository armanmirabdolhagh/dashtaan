// The Calendar mascot's looks: which drawing she wears in each Narengi state, and what she turns
// into when tapped. THE one list. narengi.js derives its variant counts from it, the art build
// (scripts/build-character-art.mjs) builds exactly the drawings it names, and scripts/native-narengi.mjs
// writes the counts into the native ports, so the three can no longer drift apart (they had: the
// native counts disagreed with the PWA's and some days drew nothing).
//
// Ids are file names in design/character/ (character-<id>.svg) or its variants/ folder. Whole files
// only: a face is never split into layers.
//
// Order is content: narengiVariant() picks by index, and NARENGI_DECOY_HIDDEN hides the LAST look(s)
// of a state under decoy. The hot-water bottle reads as "she has her period" to an onlooker, so it is
// last in `rest` (the only state it appears in), and test/narengi.test.js fails if it moves.

export const DAILY_LOOKS = Object.freeze({
  nudge: Object.freeze(['stand-open', 'wink', 'wave-open', 'wave-wink', 'thinking']),
  morning: Object.freeze(['stretch-yawn', 'stretch-open', 'stretch-resting']), // a yawn: she's waking up
  evening: Object.freeze(['stand-open', 'hold-open-lantern']),
  logged: Object.freeze(['happy', 'hold-happy-notebook', 'hold-happy-sprout']),
  // Livelier, not a party: no balloon and no both-arms-up "hooray" on any logged day, because a logged
  // day can be the day her period is late.
  bright: Object.freeze(['wave', 'wave-happy-flower']),
  comfort: Object.freeze(['soft-v2', 'hold-soft-mug', 'hold-soft-cushion', 'blanket']),
  // shy (blush, a small mouth) is a "nice to meet you" face: it never appears on a hard day or a
  // period day, where its slanted brows could read as worried.
  firstDay: Object.freeze(['wink', 'wave-happy-flower', 'stand-shy']),
  rest: Object.freeze(['blanket', 'stand-resting', 'hold-resting-book', 'hold-resting-hot-water-bottle']),
  night: Object.freeze(['asleep-v1', 'asleep-v2', 'hold-asleep-cushion']),
  welcomeBack: Object.freeze(['wave', 'wave-wink', 'wave-open']),
});

// The tap sequence (rules in narengi.js's narengiTapStep): on the 3rd tap she sits down with the same
// face, setting any prop on the ground in front of her (she has no visible hands when sitting); on
// the 4th she goes deadpan, still seated and still with her prop. `deadpan` is null for the looks of
// comfort, rest and night: a deadpan face on a hard day, a period day or while she sleeps reads as
// dismissive, so those drawings were never made. A look that is null is ALREADY seated (wrapped in
// her blanket): there is nothing to sit down into, so every tap is a small wiggle, and only looks of
// comfort or rest may be null (test/narengi.test.js).
const tap = (sit, deadpan = null) => Object.freeze({ sit, deadpan });
export const TAP_LOOKS = Object.freeze({
  'stand-open': tap('sit-open', 'sit-deadpan'),
  wink: tap('sit-wink', 'sit-deadpan'),
  'wave-open': tap('sit-open', 'sit-deadpan'),
  'wave-wink': tap('sit-wink', 'sit-deadpan'),
  thinking: tap('sit-open', 'sit-deadpan'), // she stops thinking and sits; the mitten leaves her chin
  'stretch-yawn': tap('sit-resting', 'sit-deadpan'),
  'stretch-open': tap('sit-open', 'sit-deadpan'),
  'stretch-resting': tap('sit-resting', 'sit-deadpan'),
  'hold-open-lantern': tap('sit-open-lantern', 'sit-deadpan-lantern'),
  happy: tap('sit-happy', 'sit-deadpan'),
  'hold-happy-notebook': tap('sit-happy-notebook', 'sit-deadpan-notebook'),
  'hold-happy-sprout': tap('sit-happy-sprout', 'sit-deadpan-sprout'),
  wave: tap('sit-happy', 'sit-deadpan'),
  'wave-happy-flower': tap('sit-happy-flower', 'sit-deadpan-flower'),
  'stand-shy': tap('sit-shy', 'sit-deadpan'),
  'hold-happy-pomegranate': tap('sit-happy-pomegranate', 'sit-deadpan-pomegranate'),
  'hold-open-hafez': tap('sit-open-hafez', 'sit-deadpan-hafez'),
  blanket: null,
  'soft-v2': tap('sit'),
  'hold-soft-mug': tap('sit-soft-mug'),
  'hold-soft-cushion': tap('sit-soft-cushion'),
  'stand-resting': tap('sit-resting'),
  'hold-resting-book': tap('sit-resting-book'),
  'hold-resting-hot-water-bottle': tap('sit-resting-hot-water-bottle'),
  'asleep-v1': tap('sit-asleep'),
  'asleep-v2': tap('sit-asleep'),
  'hold-asleep-cushion': tap('sit-asleep-cushion'),
});

// Occasions: looks chosen by the DATE alone (narengi.js narengiOccasionLook), never by her data,
// so they are as safe under decoy as the clock. Cultural, not celebratory: no party hats.
// `jalali` is [month, day]. Yalda is the evening of 30 Azar, the longest night: a pomegranate by
// day, and in the evening and through the night she stays up reading Hafez, as people do.
export const OCCASIONS = Object.freeze({
  yalda: Object.freeze({ jalali: Object.freeze([9, 30]), day: 'hold-happy-pomegranate', evening: 'hold-open-hafez' }),
});
const occasionLooks = () => Object.values(OCCASIONS).flatMap(o => [o.day, o.evening]);

// Blink frames: the same drawing with her eyes closed (face-content's eyes), shown for a moment by
// NarengiMascot.jsx. Only looks with her own open eyes have one; happy, wink and the sleeping
// faces have none to close, and the blanket and thinking drawings are the maintainers' whole drawings.
export const BLINK_LOOKS = Object.freeze({
  'stand-open': 'stand-open-blink',
  'wave-open': 'wave-open-blink',
  'stretch-open': 'stretch-open-blink',
  'hold-open-lantern': 'hold-open-lantern-blink',
  'stand-shy': 'stand-shy-blink',
});

/** The looks a day can open on (daily and occasion looks): precached, so she shows up offline. */
export function precachedLookIds() {
  return [...new Set([...Object.values(DAILY_LOOKS).flat(), ...occasionLooks()])];
}

/** Every drawing the app ships, precached looks first, each once. */
export function allLookIds() {
  const ids = new Set(precachedLookIds());
  for (const blink of Object.values(BLINK_LOOKS)) ids.add(blink);
  for (const next of Object.values(TAP_LOOKS)) {
    if (!next) continue;
    ids.add(next.sit);
    if (next.deadpan) ids.add(next.deadpan);
  }
  return [...ids];
}
