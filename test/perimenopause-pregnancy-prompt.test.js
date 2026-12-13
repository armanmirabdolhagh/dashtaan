// Perimenopause and the pregnancy-test prompt (2026-11-14).
//
// Question: with life stage `perimenopause` set (perimenopauseFlag=true), noPeriodNoteFor is silenced
// on purpose. Does a perimenopausal user with no period for ~100 days and sex logged still get the
// `unusuallyLongCycle` pregnancy-test prompt? Pregnancy is still possible in the transition.
//
// Answer, measured: YES once she has three or more periods logged (the prompt is not gated on
// perimenopauseFlag, so she gets it exactly as anyone else does). With fewer than three periods
// logged she got NOTHING that mentions a test: `unusuallyLongCycle` needs three starts and
// `noPeriodNote` (whose copy tells her to test first) is excluded for her. Closed 2026-11-15 by
// `perimenopausePregnancyNote` (vectors at the end); its copy ships unreviewed.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { loadEngine } = require('./extract-engine.js');

const E = loadEngine();
const TODAY = '2026-11-14';

// Periods of five days at the given gaps, the last one `sinceLast` days before TODAY, and a logged
// day (with sex) every ten days since then, so the activity gates see an engaged user.
function history(gaps, sinceLast) {
  const days = {};
  let s = E.addISO(TODAY, -sinceLast);
  const starts = [s];
  for (const g of gaps.slice().reverse()) { s = E.addISO(s, -g); starts.unshift(s); }
  for (const st of starts) for (let i = 0; i < 5; i++) days[E.addISO(st, i)] = { flow: i < 2 ? 'heavy' : 'medium' };
  for (let d = sinceLast - 6; d > 0; d -= 10) {
    days[E.addISO(TODAY, -d)] = { mood: ['calm'], sex: { happened: true } };
  }
  return days;
}
const analyze = (days, peri) => { E.setToday(TODAY); try { return E.analyze(days, 'track', null, peri); } finally { E.setToday(null); } };

let generateAlertItems;
test('load feed.js', async () => {
  const out = await esbuild.build({
    stdin: { contents: `import { generateAlertItems } from '../src/feed.js'; globalThis.__periFeed = { generateAlertItems };`, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  ({ generateAlertItems } = globalThis.__periFeed);
});

test('perimenopause, three periods logged, day 100 with sex logged: the pregnancy-test prompt shows', () => {
  const a = analyze(history([38, 45], 100), true);
  assert.equal(a.unusuallyLongCycle, true);
  assert.equal(a.noPeriodNote, null, 'the no-period note stays silenced for perimenopause, as designed');
  const ids = generateAlertItems(a, {}, TODAY, false).map(i => i.id);
  assert.ok(ids.includes('unusuallyLongCycle'), `alert ids: ${ids.join(',')}`);
});

test('perimenopause does not change the prompt: same answer with the flag off (control)', () => {
  for (const gaps of [[38, 45], [40, 70, 45], [40, 110, 45]]) {
    const days = history(gaps, 100);
    assert.equal(analyze(days, true).unusuallyLongCycle, analyze(days, false).unusuallyLongCycle, `gaps ${gaps}`);
  }
});

test('a history that already holds a longer gap than today\'s: no prompt, for anyone (by design)', () => {
  assert.equal(analyze(history([40, 110, 45], 100), true).unusuallyLongCycle, false);
});

// 2026-11-15, a deliberate product decision: the gap is closed by `perimenopausePregnancyNote` (engine.js) and its
// `periPregnancyTest` card. Negative control: returning null from perimenopausePregnancyNoteFor
// fails the first two vectors below.
test('perimenopause, under three periods logged, period late: the calm pregnancy-test prompt shows', () => {
  for (const gaps of [[], [40]]) {
    const a = analyze(history(gaps, 100), true);
    assert.deepEqual(a.perimenopausePregnancyNote, { daysSince: 100 }, `gaps ${gaps}`);
    const ids = generateAlertItems(a, {}, TODAY, false).map(i => i.id);
    assert.ok(ids.includes('periPregnancyTest'), `alert ids: ${ids.join(',')}`);
  }
});

test('the prompt waits for 60 days, and for her one logged gap + 5', () => {
  assert.equal(analyze(history([], 59), true).perimenopausePregnancyNote, null, 'day 59: not late for her stage yet');
  assert.ok(analyze(history([], 60), true).perimenopausePregnancyNote, 'day 60');
  assert.equal(analyze(history([80], 84), true).perimenopausePregnancyNote, null, 'one logged gap of 80: 84 days on is not late');
  assert.ok(analyze(history([80], 85), true).perimenopausePregnancyNote, '85 days on (cycle day 86, the unusuallyLongCycle rule) is');
});

// 2026-12-10 (clinical pre-review A3): the cut-off moved from 365 to 730 days. 12 months defines
// menopause after the fact; it is not when contraception can stop before 50 (FSRH: 2 years). The old
// vector asserted silence at 365, which was the error. Negative control: setting
// PERI_POSTMENOPAUSE_DAYS back to 365 fails the day-365 and day-729 assertions below.
test('it stops at 2 years, is silent without the perimenopause flag or with three periods, and needs activity', () => {
  assert.ok(analyze(history([], 365), true).perimenopausePregnancyNote, '12 months: still prompted, she may be under 50');
  assert.ok(analyze(history([], 729), true).perimenopausePregnancyNote, 'day 729: still prompted');
  assert.equal(analyze(history([], 730), true).perimenopausePregnancyNote, null, '2 years: FSRH\'s under-50 rule, past which it stops');
  assert.equal(analyze(history([40], 100), false).perimenopausePregnancyNote, null, 'flag off: noPeriodNote covers her');
  assert.equal(analyze(history([38, 45], 100), true).perimenopausePregnancyNote, null, 'three starts: unusuallyLongCycle covers her');
  const quiet = history([], 100);
  for (const k of Object.keys(quiet)) if (!quiet[k].flow) delete quiet[k];
  assert.equal(analyze(quiet, true).perimenopausePregnancyNote, null, 'no logs since the period: she may just have stopped opening the app');
});

test('the same short history WITHOUT perimenopause does get the no-period note, which says to test first', () => {
  const a = analyze(history([], 100), false);
  assert.ok(a.noPeriodNote, 'one period logged, day 100: the no-period note fires');
  assert.ok(generateAlertItems(a, {}, TODAY, false).some(i => i.id === 'noPeriodLong'));
  assert.equal(analyze(history([], 100), true).noPeriodNote, null, 'and the perimenopause flag silences it');
});
