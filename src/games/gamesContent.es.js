// Provenance: Spanish translation for Games / Relaxation hub

export const GAMES_CONTENT_ES = {
  BREATH_PATTERNS: {
    box: { label: 'Respiración cuadrada', phases: [
      { key: 'in', label: 'Inhala', ms: 4000 },
      { key: 'hold1', label: 'Mantén', ms: 4000 },
      { key: 'out', label: 'Exhala', ms: 4000 },
      { key: 'hold2', label: 'Mantén', ms: 4000 },
    ]},
    '478': { label: 'Respiración 4-7-8', phases: [
      { key: 'in', label: 'Inhala', ms: 4000 },
      { key: 'hold1', label: 'Mantén', ms: 7000 },
      { key: 'out', label: 'Exhala', ms: 8000 },
    ]},
  },
  YOGA_POSES: [
    { id: 'child', label: 'Postura del niño', cue: 'Separa las rodillas, baja las caderas hacia los talones y apoya la frente en el suelo. Respira lenta y profundamente.', holdSec: 40, note: undefined },
    { id: 'catcow', label: 'Gato-Vaca', cue: 'Colócate en cuatro puntos; inhala arqueando la espalda, exhala redondeando la columna. Repite de forma suave y rítmica.', holdSec: 45, note: undefined },
    { id: 'supinetwist', label: 'Torsión supina', cue: 'Acuéstate boca arriba, flexiona las rodillas hacia el pecho y déjalas caer suavemente hacia un lado. Mantén ambos hombros en el suelo.', holdSec: 40, note: 'Torsión suave; no fuerces si sientes dolor.' },
    { id: 'reclinebound', label: 'Ángulo enlazado reclinado', cue: 'Acuéstate boca arriba, junta las plantas de los pies y abre las rodillas hacia los lados. Apoya las manos cómodamente a los lados.', holdSec: 60, note: undefined },
    { id: 'legsupwall', label: 'Piernas en la pared', cue: 'Acerca las caderas a la pared y extiende las piernas hacia arriba apoyándolas. Muy beneficioso para la relajación general y la circulación.', holdSec: 90, note: undefined },
  ],
  GROUNDING_STEPS: [
    { n: 5, prompt: 'Nombra 5 cosas que puedas ver', sense: 'Ver' },
    { n: 4, prompt: 'Nombra 4 cosas que puedas tocar o sentir', sense: 'Tocar' },
    { n: 3, prompt: 'Nombra 3 cosas que puedas oír', sense: 'Oír' },
    { n: 2, prompt: 'Nombra 2 cosas que puedas oler', sense: 'Oler' },
    { n: 1, prompt: 'Nombra 1 cosa que puedas saborear', sense: 'Saborear' },
  ],
  AMBIENT_TRACKS: [
    { id: 'rain', label: 'Lluvia', tagline: 'Respira bajo la lluvia' },
    { id: 'waves', label: 'Olas del mar', tagline: 'Respira con la marea' },
    { id: 'noise', label: 'Ruido blanco', tagline: 'Para una habitación más tranquila' },
    { id: 'piano', label: 'Piano', tagline: 'Notas lentas y suaves' },
  ],
  // Organisations for the Care page (2026-10-12; children and nature added 2026-10-13), each with
  // a `group` — women, children, animals or nature. Persian lists Iranian organisations, every other locale
  // the international set; Instagram handles and donation pages, and the source behind each, are in
  // gamesContent.jsx's ORG_LINKS.
  CARE_ORGS: [
    { id: 'unwomen', group: 'women', name: 'UN Women', about: 'Naciones Unidas · seguridad, trabajo e igualdad de las mujeres' },
    { id: 'w4w', group: 'women', name: 'Women for Women International', about: 'Global · mujeres supervivientes de la guerra que rehacen su vida' },
    { id: 'malala', group: 'women', name: 'Malala Fund', about: 'Global · educación de las niñas' },
    { id: 'wap', group: 'animals', name: 'World Animal Protection', about: 'Global · animales de granja, salvajes y de compañía' },
    { id: 'ifaw', group: 'animals', name: 'IFAW', about: 'Global · rescate y bienestar animal' },
    { id: 'humaneworld', group: 'animals', name: 'Humane World for Animals', about: 'Global · antes Humane Society International' },
    { id: 'soidog', group: 'animals', name: 'Soi Dog Foundation', about: 'Tailandia · perros y gatos callejeros' },
    { id: 'unicef', group: 'children', name: 'UNICEF', about: 'Naciones Unidas · salud, alimentación y escuela para la infancia' },
    { id: 'sos', group: 'children', name: 'SOS Children’s Villages', about: 'Global · hogares y familias para niños sin cuidado parental' },
    { id: 'tnc', group: 'nature', name: 'The Nature Conservancy', about: 'Global · protección de tierras y aguas' },
    { id: 'rainforest', group: 'nature', name: 'Rainforest Trust', about: 'Global · compra y protección de selva tropical' },
    { id: 'ocean', group: 'nature', name: 'Ocean Conservancy', about: 'Global · océanos limpios y sanos' },
  ],
};
