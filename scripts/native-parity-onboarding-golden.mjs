// Golden vectors for the native onboarding ports, written by the PWA's own profileControls.js.
//   node scripts/native-parity-onboarding-golden.mjs
// writes test/fixtures/native-parity/onboarding-golden.json. For each draft (an answer set the
// screens can produce) it records which questions are asked and in what order, the next-question
// step from each of them, buildProfileWrites() and seedDaysFromOnboarding(). The Kotlin and Swift
// OnboardingFlow tests replay every case. Safety-relevant on purpose: the prevent gate, the DRSP
// life-stage allowlist and the copper-IUD-vs-hormonal split all live in what this pins.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('..', import.meta.url).pathname;
export const ONBOARDING_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/onboarding-golden.json`;
export const TODAY = '2026-10-23';

const LIFE_STAGES = ['menarche', 'pregnant', 'postpartum', 'perimenopause', 'reproductive', 'undisclosed'];
const INTENT_SETS = [[], ['avoid'], ['conceive'], ['symptoms'], ['literacy'], ['patterns', 'bleeding'], ['avoid', 'conceive'], ['undecided']];
const CONTRACEPTION = [undefined, null, 'copperIud', 'shortActing', 'larc'];
const CYCLES = [
  { cycleStage: null, cycleLen: 28 },
  { cycleStage: 'regular', cycleLen: 32 },
  { cycleStage: 'irregular', cycleLen: 28 },
];
// '' = not answered; a date whose period would run past today exercises the "never seed the future" rule.
const LAST_DATES = ['', '2026-10-01', '2026-10-20'];
const EFFORTS = [null, 'full', 'moderate'];

function draftFor(i, lifeStage, intents, preventConfirmed) {
  const c = CYCLES[i % CYCLES.length];
  return {
    lifeStage,
    menarcheApprox: lifeStage === 'menarche' ? (i % 2 ? '2025-04' : null) : null,
    intents,
    effort: EFFORTS[i % EFFORTS.length],
    contraceptionMethod: CONTRACEPTION[i % CONTRACEPTION.length],
    lastDate: LAST_DATES[i % LAST_DATES.length],
    // «یادم نیست — بعداً ثبت می‌کنم» (2026-11-29): half the undated drafts skipped the question.
    lastPeriodSkipped: LAST_DATES[i % LAST_DATES.length] === '' && i % 2 === 0,
    periodLen: 3 + (i % 6),
    cycleLen: c.cycleLen,
    cycleStage: c.cycleStage,
    postpartumSince: lifeStage === 'postpartum' ? '2026-08-01' : null,
    postpartumBreastfeeding: lifeStage === 'postpartum' ? i % 2 === 0 : false,
    preventConfirmed,
    trackingGoal: preventConfirmed ? 'prevent' : 'track',
  };
}

export async function buildOnboardingGolden() {
  const pc = await import(pathToFileURL(`${ROOT}src/profileControls.js`).href);
  const cases = [];
  let i = 0;
  for (const lifeStage of LIFE_STAGES) {
    for (const intents of INTENT_SETS) {
      for (const preventConfirmed of [false, true]) {
        // The gate's answer only exists on paths that reach the gate.
        if (preventConfirmed && !intents.includes('avoid')) continue;
        const draft = draftFor(i++, lifeStage, intents, preventConfirmed);
        const questions = pc.questionsFor(draft).map(q => q.id);
        const next = Object.fromEntries(questions.map(id => [id, pc.nextQuestionId(draft, id)]));
        const seed = pc.seedDaysFromOnboarding(draft, TODAY);
        cases.push({
          draft: { ...draft, contraceptionMethod: draft.contraceptionMethod === undefined ? null : draft.contraceptionMethod },
          questions,
          next,
          trackingGoal: pc.derivedTrackingGoal(draft),
          writes: pc.buildProfileWrites(draft, TODAY),
          seedFlows: Object.fromEntries(Object.keys(seed).sort().map(k => [k, seed[k].flow])),
        });
      }
    }
  }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-onboarding-golden.mjs', today: TODAY, cases }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(ONBOARDING_GOLDEN_PATH, await buildOnboardingGolden());
  console.log(`wrote ${ONBOARDING_GOLDEN_PATH}`);
}
