// Golden vectors for the native fast log at the top of TODAY's day sheet (FastLog.jsx FastLogPanel).
//   node scripts/native-parity-fastlog-golden.mjs
// writes test/fixtures/native-parity/fastlog-golden.json. For every rich-golden patient it runs analyze()
// and records what FastLogPanel offers her today under a deterministic profile: the controls
// (profileControls.js rankLogControls cut to fastLogCap), the quick symptoms (topSymptomIds over the
// enabled list), whether the setup footer shows (needsProfileSetup) and which goal its sentence names
// (symptothermalGoalLabel). Every input is written into each case, so the native suites rebuild nothing
// from a seed rule. The empty list is a real answer: the panel then renders nothing.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';

const ROOT = new URL('..', import.meta.url).pathname;
export const FASTLOG_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/fastlog-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

/** profileControls.js and symptoms.jsx (JSX, so bundled), and the engine they read. */
async function loadPwa() {
  const entry = `
    import * as E from './src/engine.js';
    import { DEFAULT_ENABLED_SYMPTOMS } from './src/symptoms.jsx';
    import * as P from './src/profileControls.js';
    globalThis.__fl = { E, P, DEFAULT_ENABLED_SYMPTOMS };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__fl;
}

/** A deterministic profile: null for some (a user from before profiles), otherwise a stage and 0–4 intents. */
function profileFor(seed, { E, P }) {
  if (seed % 11 === 5) return null;
  const stages = P.LIFE_STAGE_OPTIONS.map(o => o.id);
  const intents = P.INTENT_OPTIONS.map(o => o.id).filter((_, k) => (seed >> k) % 3 === 1).slice(0, 4);
  return { lifeStage: stages[seed % stages.length], intents, drspPromptSince: seed % 4 === 0 ? E.addISO('2026-10-03', -40) : null };
}

/** symptothermalGoalLabel's verdict, as the KEY it translates (so one golden serves every locale). */
const goalKey = (P, controls, trackingGoal) => P.symptothermalGoalLabel(controls, trackingGoal) == null ? null : P.TRACKING_GOAL_LABEL_KEYS[trackingGoal];

export async function buildFastLogGolden() {
  const pwa = await loadPwa();
  const { E, P, DEFAULT_ENABLED_SYMPTOMS } = pwa;
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  const cases = rich.cases.map(c => {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    const profile = profileFor(c.seed, pwa);
    const drspEnabled = c.seed % 3 === 0;
    const isDecoy = c.seed % 7 === 3;
    const enabledSymptoms = c.seed % 2 === 0 ? null : DEFAULT_ENABLED_SYMPTOMS.slice(1);
    const controls = P.rankLogControls({ profile, a, entry: c.days[today], drspEnabled, isDecoy, today }).slice(0, P.fastLogCap(profile));
    return {
      seed: c.seed, profile, drspEnabled, isDecoy, enabledSymptoms,
      controls,
      symptoms: P.topSymptomIds(a, enabledSymptoms || DEFAULT_ENABLED_SYMPTOMS),
      setupNeeded: P.needsProfileSetup(profile),
      goalKey: goalKey(P, controls, a.trackingGoal),
    };
  });
  return JSON.stringify({ generatedBy: 'scripts/native-parity-fastlog-golden.mjs', today, defaultEnabledSymptoms: DEFAULT_ENABLED_SYMPTOMS, cases }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(FASTLOG_GOLDEN_PATH, await buildFastLogGolden());
  console.log(`wrote ${FASTLOG_GOLDEN_PATH}`);
}
