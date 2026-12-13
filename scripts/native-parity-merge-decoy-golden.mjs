// Golden vectors for the two data-safety functions the native ports re-implement by hand:
// mergeDays (src/engine.js; the merge-import, "merge never destroys what is here") and
// applyDecoyStrip (src/App.jsx; what the decoy view may show). Every `expected` comes from the REAL
// PWA code. Android replays them in MergeDecoyGoldenTest.kt, iOS in MergeDecoyGoldenTests.swift.
// Regenerate after changing either function, sanitizeEntry, or the decoy lists:
//   node scripts/native-parity-merge-decoy-golden.mjs
// test/native-parity-golden.test.js fails npm test when this file goes stale.
import { writeFileSync } from 'node:fs';
import esbuild from 'esbuild';

const ROOT = new URL('..', import.meta.url).pathname;
export const MERGE_DECOY_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/merge-decoy-golden.json`;

async function loadPwa() {
  const entry = `
    import * as E from './src/engine.js';
    import { applyDecoyStrip } from './src/App.jsx';
    globalThis.__mergeDecoy = { E, applyDecoyStrip };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.css': 'empty' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__mergeDecoy;
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

const DATES = ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05', '2026-06-06'];
const STAMPS = [undefined, 1000, 2000, 3000];

// Merge: named cases first (each one a rule), then a seeded sweep over every stamp combination.
function mergeCases(E) {
  const day = (flow, m) => (m === undefined ? { flow } : { flow, _m: m });
  const named = [
    ['local newer wins', { d: day('heavy', 1000) }, { d: day('light', 2000) }, {}, {}, false],
    ['remote newer wins', { d: day('heavy', 3000) }, { d: day('light', 2000) }, {}, {}, false],
    ['tie keeps local', { d: day('heavy', 2000) }, { d: day('light', 2000) }, {}, {}, false],
    ['preferLocal keeps an older local', { d: day('heavy', 9000) }, { d: day('light', 1000) }, {}, {}, true],
    ['tombstone newer than the entry deletes it', { d: day('heavy', 1000) }, {}, {}, { d: 2000 }, true],
    ['tombstone tied with the entry deletes it', { d: day('heavy', 2000) }, {}, { d: 2000 }, {}, true],
    ['entry newer than the tombstone survives and drops it', { d: day('heavy', 3000) }, {}, {}, { d: 2000 }, false],
    ['no _m and no tombstone: local kept (onboarding seed)', {}, { d: day('medium') }, {}, {}, true],
    ['no _m and no tombstone: remote gained', { d: day('medium') }, {}, {}, {}, false],
    ['no _m against a tombstone: deleted', {}, { d: day('medium') }, { d: 1 }, {}, true],
    ['both tombstones: the later is kept', {}, {}, { d: 1000 }, { d: 3000 }, false],
  ].map(([name, remote, local, remoteDel, localDel, preferLocalOnConflict]) => {
    const iso = DATES[0];
    const at = o => Object.fromEntries(Object.entries(o).map(([, v]) => [iso, v]));
    return { name, remoteDays: at(remote), localDays: at(local), remoteDel: at(remoteDel), localDel: at(localDel), preferLocalOnConflict };
  });
  const r = rng(20261113), pick = xs => xs[Math.floor(r() * xs.length)];
  const flows = ['spotting', 'light', 'medium', 'heavy'];
  const swept = [];
  for (let n = 0; n < 40; n++) {
    const c = { name: `sweep ${n}`, remoteDays: {}, localDays: {}, remoteDel: {}, localDel: {}, preferLocalOnConflict: n % 2 === 0 };
    for (const iso of DATES) {
      if (r() < 0.6) c.remoteDays[iso] = day(pick(flows), pick(STAMPS));
      if (r() < 0.6) c.localDays[iso] = day(pick(flows), pick(STAMPS));
      const rd = pick(STAMPS); if (rd !== undefined && r() < 0.4) c.remoteDel[iso] = rd;
      const ld = pick(STAMPS); if (ld !== undefined && r() < 0.4) c.localDel[iso] = ld;
    }
    swept.push(c);
  }
  return [...named, ...swept].map(c => {
    const input = { ...c, remoteDays: E.sanitizeDays(c.remoteDays), localDays: E.sanitizeDays(c.localDays) };
    const { days, deleted } = E.mergeDays(input.remoteDays, input.localDays, input.remoteDel, input.localDel,
      { preferLocalOnConflict: input.preferLocalOnConflict });
    return { ...input, expected: { days, deleted } };
  });
}

// Decoy: entries carrying every stripped field and every kept field beside them.
function decoyCases(E, applyDecoyStrip) {
  const raw = {
    '2026-06-01': { flow: 'medium', sex: { happened: true, protected: false }, notes: 'a private note', _m: 1000 },
    '2026-06-02': { symptoms: ['cramps', 'dyspareunia', 'headache'], sympLevels: { cramps: 2, dyspareunia: 3 }, _m: 1000 },
    '2026-06-03': { pmsSymptoms: ['dyspareunia'], postSymptoms: ['dyspareunia', 'fatigue'], energy: 3, mucus: 'moist' },
    '2026-06-04': { pain: { side: 'left', location: 'pelvic', severity: 2, duration: 'hours', relief: 'helped', impact: 'limited', note: 'what happened' } },
    '2026-06-05': { drsp: { 1: 3, 2: 6, 24: 1 }, mucus: 'eggwhite', bbt: 36.71, lh: 'positive' },
    '2026-06-06': { flow: 'light', discharge: { consistency: 'thin_gray', odor: 'fishy' }, disturbances: ['illness'], hormonalContraception: true },
  };
  const days = E.sanitizeDays(raw);
  return [
    { name: 'decoy off returns the days unchanged', isDecoy: false, days, expected: applyDecoyStrip(false, days) },
    { name: 'decoy on strips sex, notes, drsp, pain.note and dyspareunia', isDecoy: true, days, expected: applyDecoyStrip(true, days) },
  ];
}

export async function buildMergeDecoyGolden() {
  const { E, applyDecoyStrip } = await loadPwa();
  return JSON.stringify({ generatedBy: 'scripts/native-parity-merge-decoy-golden.mjs', merge: mergeCases(E), decoy: decoyCases(E, applyDecoyStrip) }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(MERGE_DECOY_GOLDEN_PATH, await buildMergeDecoyGolden());
  console.log(`wrote ${MERGE_DECOY_GOLDEN_PATH}`);
}
