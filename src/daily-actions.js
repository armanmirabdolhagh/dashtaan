/**
 * Wellness micro-actions library for the Digital Twin feature.
 * Pure JS module providing a catalog of actions and a selection algorithm.
 * All framing uses encouraging, wellness-focused language.
 *
 * @module daily-actions
 */

/**
 * @typedef {Object} WellnessAction
 * @property {string} id - Unique identifier for the action
 * @property {string} category - 'movement' | 'nutrition' | 'sleep' | 'stress' | 'hydration' | 'cycle'
 * @property {string[]} [phases] - Array of cycle phases this action is best suited for (e.g. 'menstrual', 'follicular', 'ovulation', 'luteal'). If omitted, valid for all phases.
 * @property {number} energyMin - Minimum energy level (1-5) to suggest this action
 * @property {string} titleKey - i18n key for the action title
 * @property {string} descKey - i18n key for the action description
 * @property {string} whyKey - i18n key explaining the wellness reasoning
 * @property {number} priority - Base priority 1-10 (higher is more prioritized)
 * @property {string} [overlap] - Actions sharing an overlap group ask for the same thing in other
 *   words; at most one of them is suggested per day (selectDailyActions step 4).
 */

/**
 * The catalog of wellness actions.
 * Contains at least 30 actions across movement, nutrition, sleep, stress, and hydration.
 * @type {WellnessAction[]}
 */
/**
 * LIFE-STAGE SAFETY, added 2026-09-22 — read this before adding an action or changing a class.
 *
 * WHY IT EXISTS NOW. These actions used to live on an opt-in tab. They are moving to the Calendar,
 * which every user sees, so the audience grows from "people who went looking" to everyone — and
 * the catalog tells her to drink ginger, peppermint, chamomile, turmeric, green tea and
 * ashwagandha, to take creatine and urolithin A, and to do HIIT, heavy resistance and axial bone
 * loading. Several of those carry pregnancy contraindications the repo has had on its open list
 * since the per-locale cultural pass. Widening the audience without gating them would have been
 * strictly worse than the opt-in tab.
 *
 * THE CLASSES ARE ABOUT THE APP, NOT ABOUT HER BODY. Each action declares what it ASKS HER TO DO,
 * which is an objective property of the copy — does it tell her to swallow something, does it tell
 * her to train hard — not a clinical judgement about any individual. This app does not get to
 * decide that ginger is unsafe for a particular pregnancy. It does get to decide that it will not
 * volunteer an herb or a heavy lift to a pregnant, postpartum, breastfeeding or adolescent user
 * with no clinician in the room. Anything more specific than that belongs to her doctor.
 *
 *   everyday  — breathing, sleep hygiene, walking, stretching, journaling, ordinary food and water.
 *   ingest    — an herb, a supplement, or a drink chosen for an active compound.
 *   exertion  — high intensity or deliberate skeletal loading.
 *
 * A FILTER, NOT A MULTIPLIER, and this is the one place that rule is inverted on purpose.
 * computeHabitWeights and computeHourAffinity are multipliers precisely so a decayed action can
 * still resurface. A contraindication is not a preference, and there is no score at which it
 * becomes appropriate to suggest ashwagandha to someone who is pregnant.
 *
 * FAILS CLOSED. An action with a missing or unrecognised `safety` is treated as `ingest`, the most
 * restrictive class — so a new action added without a class is withheld from the sensitive cohorts
 * rather than shown to them by default. Same shape as hasMissableDose()'s whitelist and
 * intentWantsDrsp()'s life-stage allowlist, for the same reason: the failure mode of forgetting has
 * to be silence, not exposure. `test/daily-actions-life-stage.test.js` additionally fails if any
 * catalog entry omits the field, so the default is a backstop rather than the mechanism.
 */
export const SAFETY_CLASSES = ['everyday', 'ingest', 'exertion'];

// PELVIC_TENSION_SYMPTOMS (added 2026-09-24). Painful sex and vulval burning are the logged signs
// most often tied to an over-tight pelvic floor, where squeezing exercises are the wrong direction:
// the treatment is learning to RELAX those muscles (ACOG CO 673 on vulvodynia — pelvic-floor
// physiotherapy; EAU chronic pelvic pain guideline). The squeeze actions declare
// `avoidWhenSymptoms` and are filtered out when any of these was logged recently
// (`recentSymptoms`, digital-twin.js); the relaxation-breathing action declares them as
// `targetSymptoms` and is boosted instead. Expert consensus rather than trial evidence — ⚠️.
export const PELVIC_TENSION_SYMPTOMS = ['dyspareunia', 'vaginal_burning'];
export const FAIL_CLOSED_SAFETY = 'ingest';

/** Which audiences each class is withheld from. */
export const SAFETY_WITHHELD_FROM = {
  everyday: [],
  ingest: ['pregnant', 'postpartum', 'breastfeeding', 'adolescent'],
  // Breastfeeding and adolescence are absent deliberately: neither is a reason to withhold
  // exercise, and treating them as one would be the app editorialising about her body rather than
  // about its own suggestions.
  // 'inPain' (2026-10-04): pain logged in the last PAIN_RECENT_DAYS days (digital-twin.js).
  // 'weak' (2026-11-18): leg weakness or dizziness logged in that same window (WEAKNESS_SYMPTOMS).
  exertion: ['pregnant', 'postpartum', 'inPain', 'weak'],
};

/** True when this action must not be offered to any of `audiences`. */
export function isActionWithheld(action, audiences) {
  if (!Array.isArray(audiences) || audiences.length === 0) return false;
  const cls = SAFETY_CLASSES.includes(action?.safety) ? action.safety : FAIL_CLOSED_SAFETY;
  const withheld = SAFETY_WITHHELD_FROM[cls] || SAFETY_WITHHELD_FROM[FAIL_CLOSED_SAFETY];
  return audiences.some(aud => withheld.includes(aud));
}

// EVIDENCE RULE FOR `phases` (2026-09-24). A phase gate is itself a claim ("this suits your luteal
// phase"), so it is kept only where the reason is supported and the copy says how strongly:
//   kept  — sleep/temperature (✅), cramp relief (✅), joint warm-up around ovulation (⚠️ Herzberg 2017,
//           low-strength evidence), protein/fibre-first and protein in the luteal phase (⚠️ small,
//           mixed findings — copy says "some studies"/"may").
//   removed — strength, HIIT, carbohydrate timing, creatine, zone-2, Kegels, social connection: the
//           systematic evidence finds trivial or no phase effect on performance or adaptation
//           (McNulty 2020, Sports Med; Colenso-Semple 2023, Front Sports Act Living). These now rely
//           on `energyMin` — the energy she logs herself — instead of a phase she has not reported.
// Don't add a phase gate back without a source and a matching ⚠️/✅ note in the action's copy.
export const ACTION_CATALOG = [
  // --- METABOLIC & GLYCEMIC HARMONY ---
  {
    id: 'metabolic_protein_fiber_first',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['luteal', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['cravings', 'brain_fog', 'fatigue'],
    titleKey: 'twin.action.metabolic_pff.title',
    descKey: 'twin.action.metabolic_pff.desc',
    whyKey: 'twin.action.metabolic_pff.why',
    priority: 7,
  },

  // --- BIOMECHANICS & JOINT DEFENSE ---
  {
    id: 'biomechanic_joint_stability',
    safety: 'everyday',
    category: 'movement',
    phases: ['follicular', 'ovulation'],
    energyMin: 2,
    titleKey: 'twin.action.biomechanic_laxity.title',
    descKey: 'twin.action.biomechanic_laxity.desc',
    whyKey: 'twin.action.biomechanic_laxity.why',
    priority: 7,
  },
  {
    id: 'biomechanic_hypertrophy_push',
    overlap: 'strengthSession',
    safety: 'exertion',
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    category: 'movement',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 3,
    titleKey: 'twin.action.biomechanic_strength.title',
    descKey: 'twin.action.biomechanic_strength.desc',
    whyKey: 'twin.action.biomechanic_strength.why',
    priority: 6,
  },

  // --- THERMOGENIC SLEEP & CORE COOLING ---
  {
    id: 'sleep_room_cooling',
    overlap: 'bedroomCooling',
    safety: 'everyday',
    category: 'sleep',
    phases: ['luteal', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['insomnia', 'hot_flash', 'night_sweats'],
    titleKey: 'twin.action.sleep_cooling.title',
    descKey: 'twin.action.sleep_cooling.desc',
    whyKey: 'twin.action.sleep_cooling.why',
    priority: 8,
  },
  {
    id: 'sleep_heat_dump_shower',
    safety: 'everyday',
    category: 'sleep',
    phases: ['luteal', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['insomnia', 'stress'],
    titleKey: 'twin.action.sleep_shower.title',
    descKey: 'twin.action.sleep_shower.desc',
    whyKey: 'twin.action.sleep_shower.why',
    priority: 7,
  },

  // --- 30-YEAR BONE & SARCOPENIA MOAT ---
  {
    id: 'bone_axial_session',
    safety: 'exertion',
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    category: 'movement',
    phases: [],
    energyMin: 3,
    titleKey: 'twin.action.bone_axial.title',
    descKey: 'twin.action.bone_axial.desc',
    whyKey: 'twin.action.bone_axial.why',
    priority: 6,
  },
  {
    id: 'cultural_cramp_tea',
    overlap: 'herbalTea',
    safety: 'ingest',
    category: 'nutrition',
    phases: ['menstrual', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['cramps', 'backache', 'fatigue', 'cold'],
    titleKey: 'twin.action.cultural_cramp.title',
    descKey: 'twin.action.cultural_cramp.desc',
    whyKey: 'twin.action.cultural_cramp.why',
    priority: 8,
  },
  {
    id: 'cultural_iron_meal',
    overlap: 'ironMeal',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['menstrual', 'follicular'],
    energyMin: 1,
    targetSymptoms: ['fatigue', 'dizzy', 'headache'],
    titleKey: 'twin.action.cultural_iron.title',
    descKey: 'twin.action.cultural_iron.desc',
    whyKey: 'twin.action.cultural_iron.why',
    priority: 8,
  },
  {
    id: 'cultural_energy_snack',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['luteal', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['cravings', 'brain_fog', 'fatigue'],
    titleKey: 'twin.action.cultural_snack.title',
    descKey: 'twin.action.cultural_snack.desc',
    whyKey: 'twin.action.cultural_snack.why',
    priority: 8,
  },
  {
    id: 'cultural_relax_tea',
    overlap: 'herbalTea',
    safety: 'ingest',
    category: 'stress',
    phases: ['luteal', 'lateLuteal', 'menstrual', 'ovulation'],
    energyMin: 1,
    targetSymptoms: ['anxiety', 'insomnia', 'stress', 'sad', 'mood_swings'],
    titleKey: 'twin.action.cultural_relax.title',
    descKey: 'twin.action.cultural_relax.desc',
    whyKey: 'twin.action.cultural_relax.why',
    priority: 8,
  },

  {
    id: 'pelvic_kegel_endurance',
    overlap: 'pelvicFloorSqueeze',
    safety: 'everyday',
    avoidWhenSymptoms: PELVIC_TENSION_SYMPTOMS,
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    category: 'movement',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 3,
    titleKey: 'twin.action.pelvic_endurance.title',
    descKey: 'twin.action.pelvic_endurance.desc',
    whyKey: 'twin.action.pelvic_endurance.why',
    priority: 6,
  },
  {
    id: 'pelvic_diaphragmatic_breathing',
    overlap: 'pacedBreathing',
    safety: 'everyday',
    targetSymptoms: PELVIC_TENSION_SYMPTOMS,
    category: 'movement',
    phases: ['luteal', 'lateLuteal', 'menstrual'], // Relaxation to ease cramps/hypertonicity
    energyMin: 1,
    titleKey: 'twin.action.pelvic_relax.title',
    descKey: 'twin.action.pelvic_relax.desc',
    whyKey: 'twin.action.pelvic_relax.why',
    priority: 7, // Highly important for cramps
  },

  // --- COGNITIVE / CELLULAR (Longevity Protocols) ---
  {
    id: 'creatine_boost',
    safety: 'ingest',
    pool: 'advanced', // 2026-09-21: excluded from default rotation (purchase/equipment/intensity) per catalog audit
    category: 'nutrition',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 1,
    titleKey: 'twin.action.creatine.title',
    descKey: 'twin.action.creatine.desc',
    whyKey: 'twin.action.creatine.why',
    priority: 6, // 2026-09-24: was 10 on a luteal brain-energy rationale with no evidence
  },
  {
    id: 'urolithin_a',
    safety: 'ingest',
    pool: 'advanced', // 2026-09-21: excluded from default rotation (purchase/equipment/intensity) per catalog audit
    category: 'nutrition',
    energyMin: 1,
    titleKey: 'twin.action.urolithin.title',
    descKey: 'twin.action.urolithin.desc',
    whyKey: 'twin.action.urolithin.why',
    priority: 9, // Mitochondrial clean-up
  },
  // --- MOVEMENT / TRAINING ---
  {
    id: 'walk_20min',
    safety: 'everyday',
    category: 'movement',
    energyMin: 2,
    titleKey: 'twin.action.walk20.title',
    descKey: 'twin.action.walk20.desc',
    whyKey: 'twin.action.walk20.why',
    priority: 8,
  },
  {
    id: 'zone2_cardio',
    safety: 'exertion',
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    pool: 'advanced', // 2026-09-21: excluded from default rotation (purchase/equipment/intensity) per catalog audit
    category: 'movement',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 3,
    titleKey: 'twin.action.zone2.title',
    descKey: 'twin.action.zone2.desc',
    whyKey: 'twin.action.zone2.why',
    priority: 10, // Extreme longevity priority
  },
  {
    id: 'hiit_training',
    safety: 'exertion',
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    pool: 'advanced', // 2026-09-21: excluded from default rotation (purchase/equipment/intensity) per catalog audit
    category: 'movement',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 4,
    titleKey: 'twin.action.hiit.title',
    descKey: 'twin.action.hiit.desc',
    whyKey: 'twin.action.hiit.why',
    priority: 9,
  },
  {
    id: 'heavy_resistance',
    overlap: 'strengthSession',
    safety: 'exertion',
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    pool: 'advanced', // 2026-09-21: excluded from default rotation (purchase/equipment/intensity) per catalog audit
    category: 'movement',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 4,
    titleKey: 'twin.action.heavy_resistance.title',
    descKey: 'twin.action.heavy_resistance.desc',
    whyKey: 'twin.action.heavy_resistance.why',
    priority: 10,
  },
  {
    id: 'grip_strength',
    // 'exertion' since 2026-10-04: its suggestion is hanging from a pull-up bar, which reached a
    // pregnant user logging one-sided pain (survey case 21).
    safety: 'exertion',
    category: 'movement',
    energyMin: 2,
    titleKey: 'twin.action.grip_strength.title',
    descKey: 'twin.action.grip_strength.desc',
    whyKey: 'twin.action.grip_strength.why',
    priority: 9, // Bone/muscle longevity reserve
  },
  {
    id: 'cramp_heat_breath_routine',
    overlap: 'pacedBreathing',
    safety: 'everyday',
    category: 'stress',
    phases: ['menstrual', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['cramps'],
    titleKey: 'twin.action.crampHeatBreath.title',
    descKey: 'twin.action.crampHeatBreath.desc',
    whyKey: 'twin.action.crampHeatBreath.why',
    priority: 8,
  },
  {
    id: 'posture_shoulder_roll',
    safety: 'everyday',
    category: 'movement',
    energyMin: 1,
    titleKey: 'twin.action.shoulderRoll.title',
    descKey: 'twin.action.shoulderRoll.desc',
    whyKey: 'twin.action.shoulderRoll.why',
    priority: 5,
  },
  {
    id: 'bedtime_shift_nudge',
    safety: 'everyday',
    category: 'sleep',
    phases: ['luteal', 'lateLuteal'],
    energyMin: 1,
    targetSymptoms: ['insomnia'],
    titleKey: 'twin.action.bedtimeShift.title',
    descKey: 'twin.action.bedtimeShift.desc',
    whyKey: 'twin.action.bedtimeShift.why',
    priority: 7,
  },
  {
    id: 'pelvic_floor_quick_tap',
    overlap: 'pelvicFloorSqueeze',
    safety: 'everyday',
    avoidWhenSymptoms: PELVIC_TENSION_SYMPTOMS,
    category: 'movement',
    energyMin: 1,
    titleKey: 'twin.action.pelvicQuickTap.title',
    descKey: 'twin.action.pelvicQuickTap.desc',
    whyKey: 'twin.action.pelvicQuickTap.why',
    priority: 5,
  },
  {
    id: 'gentle_stretch',
    safety: 'everyday',
    category: 'movement',
    energyMin: 1,
    titleKey: 'twin.action.stretch.title',
    descKey: 'twin.action.stretch.desc',
    whyKey: 'twin.action.stretch.why',
    priority: 7,
  },

  // --- NUTRITION ---
  {
    id: 'protein_prioritization',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['luteal', 'lateLuteal'],
    energyMin: 1,
    titleKey: 'twin.action.protein.title',
    descKey: 'twin.action.protein.desc',
    whyKey: 'twin.action.protein.why',
    priority: 8, // 2026-09-24: was 10; the luteal catabolism effect is small (⚠️), not a top priority
  },
  {
    id: 'complex_carbs',
    safety: 'everyday',
    category: 'nutrition',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 1,
    titleKey: 'twin.action.carbs.title',
    descKey: 'twin.action.carbs.desc',
    whyKey: 'twin.action.carbs.why',
    priority: 6, // 2026-09-24: was 9 on an insulin-sensitivity-peak rationale; now ungated, so neutral
  },
  {
    id: 'iron_rich_meal',
    overlap: 'ironMeal',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['menstrual'],
    energyMin: 1,
    titleKey: 'twin.action.iron.title',
    descKey: 'twin.action.iron.desc',
    whyKey: 'twin.action.iron.why',
    priority: 9,
  },
  {
    id: 'magnesium_boost',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['luteal', 'menstrual'],
    energyMin: 1,
    titleKey: 'twin.action.magnesium.title',
    descKey: 'twin.action.magnesium.desc',
    whyKey: 'twin.action.magnesium.why',
    priority: 8,
  },
  {
    id: 'omega3_focus',
    safety: 'ingest',
    category: 'nutrition',
    energyMin: 1,
    titleKey: 'twin.action.omega3.title',
    descKey: 'twin.action.omega3.desc',
    whyKey: 'twin.action.omega3.why',
    priority: 7,
  },
  {
    id: 'fiber_start',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['follicular', 'ovulation', 'luteal'],
    energyMin: 2,
    titleKey: 'twin.action.fiber.title',
    descKey: 'twin.action.fiber.desc',
    whyKey: 'twin.action.fiber.why',
    priority: 7,
  },
  {
    id: 'anti_inflammatory',
    safety: 'ingest',
    category: 'nutrition',
    phases: ['luteal', 'menstrual'],
    energyMin: 1,
    titleKey: 'twin.action.anti_inflammatory.title',
    descKey: 'twin.action.anti_inflammatory.desc',
    whyKey: 'twin.action.anti_inflammatory.why',
    priority: 8,
  },
  {
    id: 'vit_c_pairing',
    safety: 'everyday',
    category: 'nutrition',
    energyMin: 1,
    titleKey: 'twin.action.vitaminC.title',
    descKey: 'twin.action.vitaminC.desc',
    whyKey: 'twin.action.vitaminC.why',
    priority: 6,
  },
  {
    id: 'calcium_source',
    safety: 'everyday',
    category: 'nutrition',
    phases: ['luteal'],
    energyMin: 1,
    titleKey: 'twin.action.calcium.title',
    descKey: 'twin.action.calcium.desc',
    whyKey: 'twin.action.calcium.why',
    priority: 6,
  },

  // --- SLEEP ---
  {
    id: 'wind_down_routine',
    overlap: 'screenTime',
    safety: 'everyday',
    category: 'sleep',
    energyMin: 1,
    titleKey: 'twin.action.windDown.title',
    descKey: 'twin.action.windDown.desc',
    whyKey: 'twin.action.windDown.why',
    priority: 9,
  },
  {
    id: 'screen_reduction',
    overlap: 'screenTime',
    safety: 'everyday',
    category: 'sleep',
    energyMin: 1,
    titleKey: 'twin.action.screenReduce.title',
    descKey: 'twin.action.screenReduce.desc',
    whyKey: 'twin.action.screenReduce.why',
    priority: 8,
  },
  {
    id: 'sleep_timing',
    safety: 'everyday',
    category: 'sleep',
    energyMin: 2,
    titleKey: 'twin.action.sleepTiming.title',
    descKey: 'twin.action.sleepTiming.desc',
    whyKey: 'twin.action.sleepTiming.why',
    priority: 7,
  },
  {
    id: 'power_nap',
    safety: 'everyday',
    category: 'sleep',
    energyMin: 1,
    titleKey: 'twin.action.powerNap.title',
    descKey: 'twin.action.powerNap.desc',
    whyKey: 'twin.action.powerNap.why',
    priority: 6,
  },
  {
    id: 'sleep_environment',
    overlap: 'bedroomCooling',
    safety: 'everyday',
    category: 'sleep',
    energyMin: 2,
    titleKey: 'twin.action.sleepEnvironment.title',
    descKey: 'twin.action.sleepEnvironment.desc',
    whyKey: 'twin.action.sleepEnvironment.why',
    priority: 5,
  },

  // --- STRESS ---
  {
    id: 'deep_breathing',
    overlap: 'pacedBreathing',
    safety: 'everyday',
    category: 'stress',
    energyMin: 1,
    titleKey: 'twin.action.breathing.title',
    descKey: 'twin.action.breathing.desc',
    whyKey: 'twin.action.breathing.why',
    priority: 9,
  },
  {
    id: 'gratitude_journal',
    safety: 'everyday',
    category: 'stress',
    energyMin: 2,
    titleKey: 'twin.action.journaling.title',
    descKey: 'twin.action.journaling.desc',
    whyKey: 'twin.action.journaling.why',
    priority: 7,
  },
  {
    id: 'nature_time',
    safety: 'everyday',
    category: 'stress',
    energyMin: 2,
    titleKey: 'twin.action.nature.title',
    descKey: 'twin.action.nature.desc',
    whyKey: 'twin.action.nature.why',
    priority: 8,
  },
  {
    id: 'social_connection',
    safety: 'everyday',
    graceCompatible: false, // 2026-09-21: energyMin >= 3, excluded when Grace Mode is active
    category: 'stress',
    // phases removed 2026-09-24: no cycle-phase evidence for this action (see catalog header).
    energyMin: 3,
    titleKey: 'twin.action.socialConnect.title',
    descKey: 'twin.action.socialConnect.desc',
    whyKey: 'twin.action.socialConnect.why',
    priority: 6,
  },
  {
    id: 'digital_detox',
    overlap: 'screenTime',
    safety: 'everyday',
    category: 'stress',
    energyMin: 1,
    titleKey: 'twin.action.digitalDetox.title',
    descKey: 'twin.action.digitalDetox.desc',
    whyKey: 'twin.action.digitalDetox.why',
    priority: 7,
  },

  // --- HYDRATION ---
  {
    id: 'morning_water',
    safety: 'everyday',
    category: 'hydration',
    energyMin: 1,
    titleKey: 'twin.action.hydrationGoal.title',
    descKey: 'twin.action.hydrationGoal.desc',
    whyKey: 'twin.action.hydrationGoal.why',
    priority: 9,
  },
  {
    id: 'herbal_tea',
    overlap: 'herbalTea',
    safety: 'ingest',
    category: 'hydration',
    phases: ['luteal', 'menstrual'],
    energyMin: 1,
    titleKey: 'twin.action.herbalTea.title',
    descKey: 'twin.action.herbalTea.desc',
    whyKey: 'twin.action.herbalTea.why',
    priority: 8,
  },
  {
    id: 'electrolytes',
    safety: 'everyday',
    category: 'hydration',
    energyMin: 2,
    titleKey: 'twin.action.electrolytes.title',
    descKey: 'twin.action.electrolytes.desc',
    whyKey: 'twin.action.electrolytes.why',
    priority: 6,
  },
  {
    id: 'hydration_track',
    safety: 'everyday',
    category: 'hydration',
    energyMin: 1,
    titleKey: 'twin.action.waterTrack.title',
    descKey: 'twin.action.waterTrack.desc',
    whyKey: 'twin.action.waterTrack.why',
    priority: 7,
  }
];

/**
 * Computes a deterministic hash from an ISO date string.
 * Used to ensure stable action selection for a given day.
 * 
 * @param {string} isoDate - The ISO date string (e.g. '2023-10-25T10:00:00Z')
 * @returns {number} A positive integer hash
 */
function dayHash(isoDate) {
  let h = 0;
  for (let i = 0; i < isoDate.length; i++) {
    h = ((h << 5) - h + isoDate.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Computes a simple hash for a string, useful for seeding random selection.
 * @param {string} str - String to hash
 * @returns {number} A positive integer hash
 */
function stringHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Options for selecting daily actions.
 * @typedef {Object} SelectionOptions
 * @property {string} phase - Current cycle phase (e.g., 'follicular', 'luteal')
 * @property {number} energy - Current energy level (1-5)
 * @property {string[]} priorities - Array of category priorities (e.g., ['sleep', 'stress'])
 * @property {string} today - ISO date string representing today
 * @property {string[]} actionHistory - Array of action IDs recently completed or suggested (e.g., last 3 days)
 * @property {number} [cycleDay] - The current cycle day number (optional)
 */

/**
 * Selects exactly 3 appropriate wellness actions for the day.
 * Filters based on phase and energy, avoids recent history,
 * boosts priority based on user preferences, and uses a deterministic
 * random factor for stable, varied suggestions.
 * 
 * @param {SelectionOptions} options - The context for selecting actions
 * @returns {WellnessAction[]} Array of exactly 3 selected actions
 */
const DAILY_ACTION_COUNT = 3;

export function selectDailyActions({ phase, energy, priorities = [], today, actionHistory = [], graceModeActive, currentSymptoms = [], recentSymptoms = [], advancedPoolEnabled = false, habitWeights = {}, hourWeights = {}, restrictedAudiences = [] }) {
  // Extract just the date part for stable daily seeding
  const dateOnly = typeof today === 'string' ? today.split('T')[0] : String(today);
  const baseSeed = dayHash(dateOnly);

  // 1. Filter out actions that do not match the current phase, energy level, or are in recent history
  const validActions = ACTION_CATALOG.filter(action => {
    // Advanced-pool check: purchase/equipment/high-intensity actions are opt-in only
    // (2026-09-21 catalog audit)
    if (action.pool === 'advanced' && !advancedPoolEnabled) return false;

    // Life-stage safety (2026-09-22). FIRST among the filters, and a filter rather than a weight —
    // see SAFETY_CLASSES above. `restrictedAudiences` comes from the engine, never from the UI.
    if (isActionWithheld(action, restrictedAudiences)) return false;

    // Symptom contraindication (2026-09-24): a filter, not a weight, for the same reason as the
    // life-stage check above — see PELVIC_TENSION_SYMPTOMS.
    if (Array.isArray(action.avoidWhenSymptoms) && action.avoidWhenSymptoms.some(s => recentSymptoms.includes(s))) return false;

    // Grace Mode: strip high-energy tasks entirely rather than relying on the energy slider alone
    // (2026-09-21 — the graceModeActive param previously reached this function but was never
    // read)
    if (graceModeActive && action.graceCompatible === false) return false;

    // Energy check: user must have at least the minimum energy required for the action
    if (energy < action.energyMin) return false;

    // Phase check: if action has specific phases, current phase must be included
    if (action.phases && action.phases.length > 0) {
      if (!action.phases.includes(phase)) return false;
    }

    // History check: avoid repeating actions from the last 3 days
    if (actionHistory.includes(action.id)) return false;

    return true;
  });

  // 2. Score the valid actions
  const scoredActions = validActions.map(action => {
    let score = action.priority;

    // Boost score if the action matches a user priority
    if (priorities.includes(action.category)) {
      score += 3; 
    }

    // Symptom-match boost: currentSymptoms was previously accepted by this
    // function's signature and never read anywhere (// 2026-09-21). +6 is deliberately additive, not the "15x multiplier"
    // this feature was originally described as having — a multiplier at
    // that scale would dwarf every other scoring factor in this additive
    // system (priority is 1-10, the biggest existing bonus is +5).
    if (Array.isArray(action.targetSymptoms) && action.targetSymptoms.some(s => currentSymptoms.includes(s))) {
      score += 6;
    }

    // (2026-09-24) The "Endocrine Profile Bonus" that used to sit here added +5 to HIIT, heavy
    // resistance and complex carbs in follicular/ovulation and to zone-2, creatine, protein and
    // electrolytes in the luteal phase. It encoded the same phase-performance claims the catalog
    // header's evidence rule removed, and was removed with them.

    // Special logic to boost nap for low energy
    if (action.id === 'power_nap' && energy <= 2) {
      score += 2;
    }

    // Add deterministic pseudo-random variation (0 to 2) based on date + action ID
    // This provides variety among tied scores, but remains stable for the same day
    const actionSeed = stringHash(action.id);
    const randomFactor = (baseSeed + actionSeed) % 3;
    
    score += randomFactor;

    // Personal engagement weighting: a 1.0-neutral multiplier derived from
    // this user's own completion history (see computeHabitWeights in
    // digital-twin.js). Applied as a multiplier, not a filter, so a
    // symptom-matched or otherwise strongly-boosted action can still
    // resurface even with a decayed weight (2026-09-21).
    const habitWeight = habitWeights[action.id] ?? 1.0;
    score *= habitWeight;

    // Time-of-day affinity (2026-09-21): a small boost for an action she has historically completed
    // around this hour. Multiplier, never a filter, never below 1.0 — see computeHourAffinity in
    // digital-twin.js for why a penalty would be the wrong shape here.
    score *= hourWeights[action.id] ?? 1.0;

    return { action, score };
  });

  // 3. Sort by score descending
  scoredActions.sort((a, b) => {
    // Primary sort: score
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    // Secondary sort: stable fallback using the deterministic hash
    const hashA = (baseSeed + stringHash(a.action.id)) % 1000;
    const hashB = (baseSeed + stringHash(b.action.id)) % 1000;
    return hashB - hashA;
  });

  // 4. Return the top 3, at most one per overlap group: «۳۰ دقیقه قبل از خواب
  // صفحه نمایش رو کنار بذار» and «امشب یه ساعت زودتر گوشی رو کنار بذار» were offered side by side —
  // two suggestions, one request. Same-meaning actions share an `overlap` id in the catalog; a
  // lower-ranked one is skipped and the next distinct action takes its slot.
  const picked = [];
  const usedGroups = new Set();
  for (const { action } of scoredActions) {
    if (picked.length === DAILY_ACTION_COUNT) break;
    if (action.overlap && usedGroups.has(action.overlap)) continue;
    if (action.overlap) usedGroups.add(action.overlap);
    picked.push(action);
  }
  return picked;
}
