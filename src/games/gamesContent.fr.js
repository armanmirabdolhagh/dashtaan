// Provenance: French translation for Games / Relaxation hub

export const GAMES_CONTENT_FR = {
  BREATH_PATTERNS: {
    box: { label: 'Respiration carrée', phases: [
      { key: 'in', label: 'Inspirez', ms: 4000 },
      { key: 'hold1', label: 'Retenez', ms: 4000 },
      { key: 'out', label: 'Expirez', ms: 4000 },
      { key: 'hold2', label: 'Retenez', ms: 4000 },
    ]},
    '478': { label: 'Respiration 4-7-8', phases: [
      { key: 'in', label: 'Inspirez', ms: 4000 },
      { key: 'hold1', label: 'Retenez', ms: 7000 },
      { key: 'out', label: 'Expirez', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'Posture de l\'enfant', cue: 'Écartez les genoux, posez les hanches vers les talons et reposez le front au sol. Respirez lentement et profondément.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'Chat-Vache', cue: 'À quatre pattes, inspirez en cambrant doucement le dos, expirez en arrondissant la colonne. Répétez avec fluidité et rythme.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'Torsion allongée', cue: 'Allongée sur le dos, ramenez les genoux et laissez-les doucement basculer d\'un côté. Gardez les deux épaules bien au sol.', holdSec: 40, note: 'Torsion douce ; ne forcez pas en cas de douleur.' },
    { id: 'reclinebound', label: 'Posture de l\'angle lié allongé', cue: 'Allongée sur le dos, joignez la plante des pieds et ouvrez les genoux sur les côtés. Posez les mains confortablement le long du corps.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'Jambes contre le mur', cue: 'Rapprochez les hanches d\'un mur et étendez les jambes verticalement contre celui-ci. Idéal pour la détente générale et la circulation.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'Nommez 5 choses que vous pouvez voir', sense: 'Voir' },
    { n: 4, prompt: 'Nommez 4 choses que vous pouvez toucher ou ressentir', sense: 'Toucher' },
    { n: 3, prompt: 'Nommez 3 choses que vous pouvez entendre', sense: 'Entendre' },
    { n: 2, prompt: 'Nommez 2 choses que vous pouvez sentir (odeur)', sense: 'Sentir' },
    { n: 1, prompt: 'Nommez 1 chose que vous pouvez goûter', sense: 'Goûter' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'Pluie', tagline: 'Respirer sous la pluie' },
    { id: 'waves', label: 'Vagues de l\'océan', tagline: 'Respirer avec la marée' },
    { id: 'noise', label: 'Bruit blanc', tagline: 'Pour une pièce plus calme' },
    { id: 'piano', label: 'Piano', tagline: 'Notes lentes et douces' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'Nations unies · sécurité, travail et égalité des femmes' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'Mondial · des femmes rescapées de la guerre qui reconstruisent leur vie' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'Mondial · l’éducation des filles' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'Mondial · animaux d’élevage, sauvages et de compagnie' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'Mondial · sauvetage et bien-être animal' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'Mondial · anciennement Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'Thaïlande · chiens et chats des rues' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'Nations unies · santé, nutrition et école des enfants' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'Mondial · foyers et familles pour les enfants privés de parents' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'Mondial · protection des terres et des eaux' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'Mondial · achat et protection de forêts tropicales' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'Mondial · des océans propres et sains' },
  ],
};
