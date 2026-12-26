// Priorities 1b (no period for 3 months) and 2c (bleeding after sex). The engine
// notes are pinned in analyze.test.js (V235-V240); these vectors pin that buildDoctorQuestions
// surfaces them, and — the part that matters for privacy — that the bleeding-after-sex question
// only exists when the report's «فعالیت جنسی» switch (includeSex) is on, because the question
// itself tells whoever reads the summary that she has sex. Same headless bundling as
// doctor-questions-menarche-hmb.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

const NO_PERIOD = 'مدت زیادی است که پریود نشده‌ام';
const POSTCOITAL = 'بعد از رابطهٔ جنسی چند بار خونریزی';

let M;
test('load components.jsx (headless)', async () => {
  const entry = `import { buildDoctorQuestions } from '../src/components.jsx'; globalThis.__M = { buildDoctorQuestions };`;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__M;
});

const base = { days: {}, cycleHistory: [], intervals: [], bleedEpisodes: [] };
const qs = extra => M.buildDoctorQuestions({ ...base, ...extra }).map(x => x.q).join('\n');

test('Priority 1b: noPeriodNote produces the no-period question; absent note, absent question', () => {
  assert.ok(qs({ noPeriodNote: { daysSince: 95, threshold: 90 } }).includes(NO_PERIOD));
  assert.ok(!qs({}).includes(NO_PERIOD));
});

test('Priority 2c: the bleeding-after-sex question needs BOTH the note and includeSex', () => {
  const note = { episodes: 2, lastOn: '2026-03-15' };
  assert.ok(qs({ postcoitalBleedNote: note, includeSex: true }).includes(POSTCOITAL));
  assert.ok(!qs({ postcoitalBleedNote: note, includeSex: false }).includes(POSTCOITAL), 'report sex switch off: the question must not exist');
  assert.ok(!qs({ postcoitalBleedNote: note }).includes(POSTCOITAL), 'default is off');
});

test('Priority 1c: offPeriodPainNote produces its question; absent note, absent question', () => {
  const Q = 'روزهایی که پریود نیستم هم درد لگن دارم';
  assert.ok(qs({ offPeriodPainNote: { months: 4 } }).includes(Q));
  assert.ok(!qs({}).includes(Q));
});

// 2026-09-30: pain in every month of the window reads «در هر شش ماه گذشته».
test('Priority 1c: evidence reads "every one of the last six months" when allMonths', () => {
  const all = M.buildDoctorQuestions({ ...base, offPeriodPainNote: { months: 6, allMonths: true } });
  const some = M.buildDoctorQuestions({ ...base, offPeriodPainNote: { months: 4, allMonths: false } });
  assert.ok(all.some(x => x.ev && x.ev.includes('در هر شش ماه گذشته')));
  assert.ok(some.some(x => x.ev && x.ev.includes('ماه از شش ماه گذشته')));
});
