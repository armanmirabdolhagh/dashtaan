// Provenance: English translation for Games / Relaxation hub

export const GAMES_CONTENT_EN = {
  BREATH_PATTERNS: {
    box: { label: 'Box Breathing', phases: [
      { key: 'in', label: 'Inhale', ms: 4000 },
      { key: 'hold1', label: 'Hold', ms: 4000 },
      { key: 'out', label: 'Exhale', ms: 4000 },
      { key: 'hold2', label: 'Hold', ms: 4000 },
    ]},
    '478': { label: '4-7-8 Breathing', phases: [
      { key: 'in', label: 'Inhale', ms: 4000 },
      { key: 'hold1', label: 'Hold', ms: 7000 },
      { key: 'out', label: 'Exhale', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'Child\'s Pose', cue: 'Widen your knees, sink your hips toward your heels, and rest your forehead on the floor. Take slow, deep breaths.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'Cat-Cow', cue: 'Come onto hands and knees; inhale to arch your back, exhale to round your spine. Repeat smoothly and rhythmically.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'Supine Twist', cue: 'Lie on your back, draw knees in, and gently let them fall to one side. Keep both shoulders grounded.', holdSec: 40, note: 'Gentle twist; do not force if you feel pain.' },
    { id: 'reclinebound', label: 'Reclining Bound Angle', cue: 'Lie on your back, bring soles of feet together, and open knees to the sides. Rest hands comfortably beside you.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'Legs-Up-the-Wall', cue: 'Bring hips close to a wall, extend legs vertically up against it. Beneficial for general relaxation and circulation.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'Name 5 things you can see', sense: 'See' },
    { n: 4, prompt: 'Name 4 things you can touch or feel', sense: 'Touch' },
    { n: 3, prompt: 'Name 3 things you can hear', sense: 'Hear' },
    { n: 2, prompt: 'Name 2 things you can smell', sense: 'Smell' },
    { n: 1, prompt: 'Name 1 thing you can taste', sense: 'Taste' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'Rain', tagline: 'Breathe in the rain' },
    { id: 'waves', label: 'Ocean Waves', tagline: 'Breathe with the tide' },
    { id: 'noise', label: 'White Noise', tagline: 'For a quieter room' },
    { id: 'piano', label: 'Piano', tagline: 'Slow, gentle keys' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'United Nations · women’s safety, work and equal rights' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'Global · women survivors of war rebuilding their lives' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'Global · girls’ education' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'Global · farmed, wild and companion animals' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'Global · animal rescue and welfare' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'Global · formerly Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'Thailand · street dogs and cats' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'United Nations · children’s health, food and schooling' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'Global · homes and families for children without parental care' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'Global · protecting land and water' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'Global · buying and protecting rainforest' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'Global · clean, healthy oceans' },
  ],
};
