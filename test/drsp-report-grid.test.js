// Regression tests for the 2026-07-28 DrspReportGrid rebuild (DRSP_ITEM_LEVEL_SPEC.md §12.4,
// superseding the same day's earlier "sampled mid-cycle block" fix, and §12.5 for the trend
// charts). The report used to show ONLY the two C-PASS windows as one row of 14 day-columns,
// which forced sampling once a cycle ran past ~26 days. The fix keeps items as rows (matching the
// DRSP paper form) but stops trying to fit a whole cycle into one row of columns: the full,
// unsampled day range is chunked into fixed-width 14-day blocks and stacked vertically instead.
//
// Pure data functions, no React — bundled headlessly like drsp-insights.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

async function loadModules() {
  const entry = `
    import { buildDrspSpanLayout, drspDayPhase, drspDayLabel, drspChartReads } from '../src/components.jsx';
    import { toLocaleDigits } from '../src/format.js';
    globalThis.__M = { buildDrspSpanLayout, drspDayPhase, drspDayLabel, drspChartReads, toLocaleDigits };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__M;
}

let M;
test('load components.jsx (headless, no jsdom needed)', async () => {
  M = await loadModules();
  assert.equal(typeof M.buildDrspSpanLayout, 'function');
  assert.equal(typeof M.drspDayPhase, 'function');
  assert.equal(typeof M.drspDayLabel, 'function');
  assert.equal(typeof M.drspChartReads, 'function');
});

// ─────────────────────────────────────────────────────────────────────────────
// buildDrspSpanLayout — the complete day range and its chunking, closed vs. open interval
// ─────────────────────────────────────────────────────────────────────────────

test('buildDrspSpanLayout: a 28-day (closed) cycle shows days 1-27, chunked into a 14+13 split', () => {
  const r = M.buildDrspSpanLayout('2026-03-01', '2026-03-29', '2026-06-01');
  assert.equal(r.L, 28, 'L is the full cycle length, diff(onset, nextOnset)');
  assert.equal(r.dayNums.length, 27, 'day 28 belongs to the NEXT interval (it IS the next onset), so it is excluded here');
  assert.deepEqual(r.dayNums[0], 1);
  assert.deepEqual(r.dayNums[r.dayNums.length - 1], 27);
  assert.deepEqual(r.blocks.map(b => b.length), [14, 13], 'no day is dropped or duplicated across the chunk boundary');
  assert.deepEqual(r.blocks.flat(), r.dayNums, 'concatenating every block must reproduce the exact day-number sequence');
});

test('buildDrspSpanLayout: an open interval (no next onset) is bounded by today, L stays null', () => {
  const r = M.buildDrspSpanLayout('2026-05-01', null, '2026-05-20');
  assert.equal(r.L, null, "L is unknown until the next onset happens — must not be guessed");
  assert.equal(r.dayNums.length, 20, 'day 20 = today itself, inclusive');
  assert.deepEqual(r.blocks.map(b => b.length), [14, 6]);
});

test('buildDrspSpanLayout: a cycle interval shorter than the block size still produces exactly one (short) block, never zero', () => {
  const r = M.buildDrspSpanLayout('2026-03-01', '2026-03-10', '2026-06-01');
  assert.equal(r.dayNums.length, 8); // days 1-8, day 9 excluded (day L=9... wait nextOnset-1)
  assert.equal(r.blocks.length, 1);
  assert.deepEqual(r.blocks[0], r.dayNums);
});

// ─────────────────────────────────────────────────────────────────────────────
// drspDayPhase — the three visual treatments, including the short-cycle overlap tie-break
// ─────────────────────────────────────────────────────────────────────────────

test('drspDayPhase: days 1-3 (the bleed) and day 11 onward (mid-cycle) are both "mid" — neither scored, neither hidden', () => {
  assert.equal(M.drspDayPhase(1, 28), 'mid');
  assert.equal(M.drspDayPhase(3, 28), 'mid');
  assert.equal(M.drspDayPhase(11, 28), 'mid');
  assert.equal(M.drspDayPhase(20, 28), 'mid');
});

test('drspDayPhase: days 4-10 are "post" regardless of L (even when L is unknown/open)', () => {
  assert.equal(M.drspDayPhase(4, null), 'post');
  assert.equal(M.drspDayPhase(10, 45), 'post');
});

test('drspDayPhase: the last 7 days of a CLOSED interval are "pre"; an OPEN interval never returns "pre"', () => {
  assert.equal(M.drspDayPhase(21, 28), 'pre'); // L-7 = 21
  assert.equal(M.drspDayPhase(27, 28), 'pre'); // L-1 = 27
  assert.equal(M.drspDayPhase(20, 28), 'mid', 'one day before the premenstrual window starts is still mid, not pre');
  assert.equal(M.drspDayPhase(21, null), 'mid', 'no premenstrual window can be claimed for an open interval, no matter the day number');
});

test('drspDayPhase: a very short cycle where "pre" and "post" would overlap — "post" wins the tie, "pre" only gets the non-overlapping leftover', () => {
  // L=15: nominal pre window would be day 8-14, but post (4-10) already claims 8-10.
  const L = 15;
  assert.equal(M.drspDayPhase(8, L), 'post', 'post (days 4-10) takes priority over a nominally-pre day when they collide');
  assert.equal(M.drspDayPhase(10, L), 'post');
  assert.equal(M.drspDayPhase(11, L), 'pre', 'day 11 is past the post window and within the last 7 days, so it is pre');
  assert.equal(M.drspDayPhase(14, L), 'pre');
  // Sanity: every day 1..14 gets exactly one phase, no gaps, no double-claims possible by construction
  // (drspDayPhase is a total function over integers, this just documents the boundary explicitly).
});

// ─────────────────────────────────────────────────────────────────────────────
// drspDayLabel — column header text per phase
// ─────────────────────────────────────────────────────────────────────────────

test('drspDayPhase: a degenerate very-short interval (L below 11) never mistags an early day as "pre" — the dayNum>10 guard must apply even when the raw L-7 comparison alone would say otherwise', () => {
  // L=5: a bare "dayNum >= L-7" (i.e. >= -2) is true for every day >=1, which would wrongly tag
  // day 1 or 2 as 'pre' without the explicit dayNum>10 guard. Real cycles this short shouldn't
  // reach this code (engine.js filters intervals to >=15 days elsewhere), but this function must
  // still behave sanely and never emit a contradictory phase if malformed data ever does.
  assert.equal(M.drspDayPhase(1, 5), 'mid');
  assert.equal(M.drspDayPhase(2, 5), 'mid');
});

test('drspDayLabel: post days use the pre-existing "+N" relative label', () => {
  assert.equal(M.drspDayLabel(4, 'post', 28), '+' + M.toLocaleDigits(4));
  assert.equal(M.drspDayLabel(10, 'post', 28), '+' + M.toLocaleDigits(10));
});

test('drspDayLabel: pre days use the pre-existing relative-to-interval-end offset (negative)', () => {
  assert.equal(M.drspDayLabel(27, 'pre', 28), M.toLocaleDigits(27 - 28), 'day 27 of a 28-day cycle is "-1" relative to the next onset');
  assert.equal(M.drspDayLabel(21, 'pre', 28), M.toLocaleDigits(21 - 28), 'day 21 of a 28-day cycle is "-7"');
});

test('drspDayLabel: mid days (including the old bleed range) use an absolute "day N" label', () => {
  const label1 = M.drspDayLabel(1, 'mid', 28);
  const label15 = M.drspDayLabel(15, 'mid', 28);
  assert.ok(label1.includes('روز'));
  assert.ok(label15.includes('روز'));
  assert.notEqual(label1, label15, 'each day must get its own distinct label, not a shared placeholder');
});

// ─────────────────────────────────────────────────────────────────────────────
// drspChartReads — the data feeding DrspCoreDomainChart
// ─────────────────────────────────────────────────────────────────────────────

test('drspChartReads: only rated days are included, unrated days are skipped (never plotted as 0)', () => {
  const days = {
    '2026-03-01': { drsp: { '1': 5 } },
    '2026-03-03': { drsp: { '1': 2 } },
    // 2026-03-02 has no drsp at all
  };
  const dayNums = [1, 2, 3];
  const reads = M.drspChartReads(days, '2026-03-01', dayNums, 1);
  assert.equal(reads.length, 2);
  assert.deepEqual(reads[0], { day: 1, rating: 5 });
  assert.deepEqual(reads[1], { day: 3, rating: 2 });
});

test('drspChartReads: reads the correct item number, not a different one that happens to be rated the same day', () => {
  const days = { '2026-03-01': { drsp: { '1': 5, '4': 2 } } };
  const reads = M.drspChartReads(days, '2026-03-01', [1], 4);
  assert.deepEqual(reads, [{ day: 1, rating: 2 }]);
});

test('drspChartReads: no days rated at all returns an empty array, never throws', () => {
  assert.deepEqual(M.drspChartReads({}, '2026-03-01', [1, 2, 3], 1), []);
});
