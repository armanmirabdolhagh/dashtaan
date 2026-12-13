// Golden vectors for the native «گزارش‌های سالانه» cards, written by the PWA's own
// generateYearMedicalBrief (deferredPanels.jsx) and Insights.jsx's year rule.
//   node scripts/native-parity-yearbrief-golden.mjs
// writes test/fixtures/native-parity/yearbrief-golden.json. For every rich-golden patient, in each of
// the three calendars, it records the years the Insights tab offers (the calendar year of each period
// start, newest first, as Insights.jsx's yearOf reads it) and, per year, the card's summary sentence
// and the brief it opens (facts + questions with evidence), in Persian. The native YearReportModel
// suites must produce the same.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';

const ROOT = new URL('..', import.meta.url).pathname;
export const YEARBRIEF_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/yearbrief-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;
const CAL_SYSTEMS = ['jalali', 'gregorian', 'hijri'];

async function loadPwa() {
  const entry = `
    import { generateYearMedicalBrief } from './src/deferredPanels.jsx';
    import * as E from './src/engine.js';
    import { setLocale, jalali, hijri } from './src/format.js';
    globalThis.__yb = { generateYearMedicalBrief, E, setLocale, jalali, hijri };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__yb;
}

/** Insights.jsx yearOf, verbatim in behaviour: the year her calendar names for a date. */
function yearOfFor(calSystem, { jalali, hijri }) {
  return iso => {
    if (calSystem === 'gregorian') return +iso.slice(0, 4);
    const [gy, gm, gd] = iso.split('-').map(Number);
    if (calSystem === 'hijri') { const h = hijri.g2h(gy, gm, gd); if (h) return h[0]; }
    return jalali.g2j(gy, gm, gd)[0];
  };
}

export async function buildYearBriefGolden() {
  const pwa = await loadPwa();
  const { generateYearMedicalBrief, E, setLocale } = pwa;
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const lines = [];
  for (const c of rich.cases) {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    const byCal = {};
    for (const cal of CAL_SYSTEMS) {
      const yearOf = yearOfFor(cal, pwa);
      const years = [...new Set(a.starts.map(yearOf))].sort((x, y) => y - x);
      byCal[cal] = years.map(year => {
        const b = generateYearMedicalBrief(a, c.days, year, yearOf, cal, today);
        return b
          ? { year, summary: b.summary, facts: b.facts.map(f => [f.label, f.value]), questions: b.questions.map(q => [q.q, q.ev || null]) }
          : { year, summary: null };
      });
    }
    lines.push(JSON.stringify({ seed: c.seed, years: byCal }));
  }
  return `{"generatedBy":"scripts/native-parity-yearbrief-golden.mjs","today":${JSON.stringify(today)},"locale":"fa","cases":[\n${lines.join(',\n')}\n]}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(YEARBRIEF_GOLDEN_PATH, await buildYearBriefGolden());
  console.log(`wrote ${YEARBRIEF_GOLDEN_PATH}`);
}
