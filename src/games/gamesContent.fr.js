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
    { id: 'child', label: 'Posture de l’enfant', cue: 'Écartez les genoux, ramenez les hanches vers les talons et posez le front au sol. Respirez lentement et profondément.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'Chat-vache', cue: 'À quatre pattes, inspirez en creusant doucement le dos, expirez en l’arrondissant. Enchaînez les deux au rythme de votre souffle.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'Torsion allongée', cue: 'Allongée sur le dos, ramenez les genoux vers vous et laissez-les basculer doucement d’un côté. Gardez les deux épaules au sol.', holdSec: 40, note: 'La torsion doit rester douce ; ne forcez pas si vous avez mal.' },
    { id: 'reclinebound', label: 'Papillon allongé', cue: 'Allongée sur le dos, joignez les plantes de pieds et laissez les genoux s’ouvrir sur les côtés. Posez les bras le long du corps.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'Jambes contre le mur', cue: 'Approchez les hanches d’un mur et tendez les jambes contre lui, à la verticale. Idéal pour se détendre et pour la circulation.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'Nommez 5 choses que vous voyez', sense: 'Voir' },
    { n: 4, prompt: 'Nommez 4 choses que vous touchez ou ressentez', sense: 'Toucher' },
    { n: 3, prompt: 'Nommez 3 sons que vous entendez', sense: 'Entendre' },
    { n: 2, prompt: 'Nommez 2 odeurs que vous sentez', sense: 'Sentir' },
    { n: 1, prompt: 'Nommez 1 goût que vous avez en bouche', sense: 'Goûter' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'Pluie', tagline: 'Respirer sous la pluie' },
    { id: 'waves', label: 'Vagues', tagline: 'Respirer au rythme des vagues' },
    { id: 'noise', label: 'Bruit blanc', tagline: 'Pour une pièce plus calme' },
    { id: 'piano', label: 'Piano', tagline: 'Des notes lentes et douces' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'Nations unies · sécurité, travail et égalité des femmes' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'Monde · des femmes rescapées de la guerre qui reconstruisent leur vie' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'Monde · l’éducation des filles' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'Monde · animaux d’élevage, sauvages et de compagnie' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'Monde · sauvetage et bien-être des animaux' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'Monde · anciennement Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'Thaïlande · chiens et chats des rues' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'Nations unies · santé, nutrition et école des enfants' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'Monde · foyers et familles pour les enfants privés de parents' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'Monde · protection des terres et des eaux' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'Monde · achat et protection de forêts tropicales' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'Monde · des océans propres et sains' },
  ],
};
