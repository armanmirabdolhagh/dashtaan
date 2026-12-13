// §12.3 groundwork vectors — DRSP_ITEM_LEVEL_SPEC.md's "three post-implementation findings"
//: §12.1 (data-loss) and §12.2 (persistent state) are shipped;
// §12.3 ("the Insights return is far thinner than the input") was still fully open. This covers
// the pure data-layer additions built toward it — typicalLevel, groupDrspSummariesByDomain,
// drspItemCoverageGap, and summarizeDrspItem's new typicalPremLevel/typicalPostLevel fields.
// None of this is wired into any UI yet: the actual display copy still needs a clinician pass,
// same as everything else on AGENTS.md's unreviewed-copy list. These are data functions only.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

async function loadModules() {
  const entry = `
    import { summarizeDrspItem, typicalLevel, groupDrspSummariesByDomain, drspItemCoverageGap, DRSP_DOMAIN_ORDER, DRSP_SCALE } from '../src/drsp.jsx';
    import { t } from '../src/i18n.js';
    globalThis.__M = { summarizeDrspItem, typicalLevel, groupDrspSummariesByDomain, drspItemCoverageGap, DRSP_DOMAIN_ORDER, DRSP_SCALE, t };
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
test('load drsp.jsx §12.3 groundwork exports', async () => {
  M = await loadModules();
  assert.equal(typeof M.typicalLevel, 'function');
  assert.equal(typeof M.groupDrspSummariesByDomain, 'function');
  assert.equal(typeof M.drspItemCoverageGap, 'function');
  assert.ok(Array.isArray(M.DRSP_DOMAIN_ORDER) && M.DRSP_DOMAIN_ORDER.length === 11);
});

// ─────────────────────────────────────────────────────────────────────────────
// typicalLevel — maps a continuous mean to the nearest §4b anchor
// ─────────────────────────────────────────────────────────────────────────────

test('typicalLevel: exact integer means map to their own anchor', () => {
  assert.equal(M.t(M.typicalLevel(1).labelKey), 'اصلاً');
  assert.equal(M.t(M.typicalLevel(4).labelKey), 'متوسط');
  assert.equal(M.t(M.typicalLevel(6).labelKey), 'بسیار شدید');
});

test('typicalLevel: rounds to nearest, not floor/ceil', () => {
  assert.equal(M.typicalLevel(3.4).v, 3, '3.4 rounds down to 3');
  assert.equal(M.typicalLevel(3.6).v, 4, '3.6 rounds up to 4');
  assert.equal(M.typicalLevel(3.5).v, 4, '.5 rounds up (Math.round convention)');
});

test('typicalLevel: clamps to the 1-6 scale even if given an out-of-range mean', () => {
  assert.equal(M.typicalLevel(0.2).v, 1);
  assert.equal(M.typicalLevel(7).v, 6);
});

test('typicalLevel: null/NaN input returns null rather than a fabricated level', () => {
  assert.equal(M.typicalLevel(null), null);
  assert.equal(M.typicalLevel(NaN), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// summarizeDrspItem — typicalPremLevel/typicalPostLevel (only computed once evaluated>0)
// ─────────────────────────────────────────────────────────────────────────────

test('summarizeDrspItem: typicalPremLevel/typicalPostLevel are null when insufficient (0 evaluated spans)', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [] });
  assert.equal(r.typicalPremLevel, null);
  assert.equal(r.typicalPostLevel, null);
});

test('summarizeDrspItem: typicalPremLevel/typicalPostLevel average premMean/postMean across evaluated spans', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true }, premMean: 5, postMean: 1 },
    { onset: 'b', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true }, premMean: 4, postMean: 2 },
  ] });
  // mean(5,4)=4.5 -> rounds to 5; mean(1,2)=1.5 -> rounds to 2
  assert.equal(r.typicalPremLevel.v, 5);
  assert.equal(r.typicalPostLevel.v, 2);
});

test("summarizeDrspItem: an 'insufficient' span (no premMean/postMean) is excluded from the typical-level average", () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'insufficient' },
    { onset: 'b', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true }, premMean: 6, postMean: 1 },
    { onset: 'c', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true }, premMean: 6, postMean: 1 },
  ] });
  assert.equal(r.typicalPremLevel.v, 6, 'the insufficient span contributes no premMean, so the average is unaffected by it');
  assert.equal(r.evaluated, 2, 'insufficient span still correctly excluded from the evaluated count');
});

test('summarizeDrspItem: typicalPremRatedDays/typicalPostRatedDays average rated-day counts across evaluated spans only', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [
    { onset: 'a', verdict: 'insufficient', premRatedDays: 2, postRatedDays: 1 },
    { onset: 'b', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true }, premMean: 6, postMean: 1, premRatedDays: 12, postRatedDays: 6 },
    { onset: 'c', verdict: 'fail', dims: { severity: true, duration: true, change: false, clearance: true }, premMean: 6, postMean: 1, premRatedDays: 14, postRatedDays: 8 },
  ] });
  assert.equal(r.typicalPremRatedDays, 13, 'mean(12,14)=13, the insufficient span excluded');
  assert.equal(r.typicalPostRatedDays, 7, 'mean(6,8)=7, the insufficient span excluded');
});

test('summarizeDrspItem: typicalPremRatedDays/typicalPostRatedDays are null when insufficient (0 evaluated spans)', () => {
  const r = M.summarizeDrspItem({ n: 11, spans: [] });
  assert.equal(r.typicalPremRatedDays, null);
  assert.equal(r.typicalPostRatedDays, null);
});

// ─────────────────────────────────────────────────────────────────────────────
// groupDrspSummariesByDomain — pure regrouping, no new severity math
// ─────────────────────────────────────────────────────────────────────────────

test('groupDrspSummariesByDomain: groups items under their domain, in DRSP_DOMAIN_ORDER', () => {
  const summaries = [
    { n: 18, domain: 'physical', label: 'حساسیت سینه‌ها', state: 'pattern', passed: 2, evaluated: 3, persistent: 0 },
    { n: 1, domain: 'depression', label: 'احساس افسردگی', state: 'no-pattern', passed: 0, evaluated: 2, persistent: 0 },
    { n: 19, domain: 'physical', label: 'نفخ و تورم', state: 'insufficient', passed: 0, evaluated: 0, persistent: 0 },
  ];
  const groups = M.groupDrspSummariesByDomain(summaries);
  assert.equal(groups.length, 2, 'only the two domains actually present appear');
  assert.equal(groups[0].domain, 'depression', 'depression sorts before physical per DRSP_DOMAIN_ORDER');
  assert.equal(groups[1].domain, 'physical');
  assert.equal(groups[1].items.length, 2, 'both physical items land in the same group');
});

test('groupDrspSummariesByDomain: a domain with no items present is simply absent, not shown empty', () => {
  const summaries = [{ n: 1, domain: 'depression', label: 'احساس افسردگی', state: 'no-pattern', passed: 0, evaluated: 2, persistent: 0 }];
  const groups = M.groupDrspSummariesByDomain(summaries);
  assert.equal(groups.length, 1);
  assert.ok(!groups.some(g => g.domain === 'anxiety'));
});

test('groupDrspSummariesByDomain: each item passes through unchanged (no severity aggregation across items)', () => {
  const item = { n: 1, domain: 'depression', label: 'احساس افسردگی', state: 'pattern', passed: 2, evaluated: 3, persistent: 0, typicalPremLevel: null, typicalPostLevel: null };
  const groups = M.groupDrspSummariesByDomain([item]);
  assert.deepEqual(groups[0].items[0], item);
});

// ─────────────────────────────────────────────────────────────────────────────
// drspItemCoverageGap — only looks at the MOST RECENT span
// ─────────────────────────────────────────────────────────────────────────────

test('drspItemCoverageGap: no spans yet -> null', () => {
  assert.equal(M.drspItemCoverageGap({ n: 11, spans: [] }), null);
});

test("drspItemCoverageGap: most recent span already sufficient (verdict != 'insufficient') -> null", () => {
  const item = { n: 11, spans: [
    { onset: 'a', verdict: 'insufficient', premRatedDays: 2, postRatedDays: 2, premRequired: 10, postRequired: 5 },
    { onset: 'b', verdict: 'pass', dims: {}, premMean: 5, postMean: 1, premRatedDays: 14, postRatedDays: 7, premRequired: 10, postRequired: 5 },
  ] };
  assert.equal(M.drspItemCoverageGap(item), null, 'only the LAST span matters, and it was sufficient');
});

test('drspItemCoverageGap: most recent span insufficient -> reports the exact shortfall, pure arithmetic', () => {
  const item = { n: 11, spans: [
    { onset: 'a', verdict: 'pass', dims: {}, premMean: 5, postMean: 1, premRatedDays: 14, postRatedDays: 7, premRequired: 10, postRequired: 5 },
    { onset: 'b', verdict: 'insufficient', premRatedDays: 6, postRatedDays: 3, premRequired: 10, postRequired: 5 },
  ] };
  const gap = M.drspItemCoverageGap(item);
  assert.equal(gap.onset, 'b');
  assert.equal(gap.premShort, 4, '10 required - 6 rated = 4 more premenstrual days needed');
  assert.equal(gap.postShort, 2, '5 required - 3 rated = 2 more postmenstrual days needed');
});

test('drspItemCoverageGap: never returns a negative shortfall even with unexpected input', () => {
  const item = { n: 11, spans: [
    { onset: 'a', verdict: 'insufficient', premRatedDays: 20, postRatedDays: 20, premRequired: 10, postRequired: 5 },
  ] };
  const gap = M.drspItemCoverageGap(item);
  assert.equal(gap.premShort, 0);
  assert.equal(gap.postShort, 0);
});

test('drspItemCoverageGap: defensively returns null for an older-shape span with no premRequired/postRequired', () => {
  const item = { n: 11, spans: [{ onset: 'a', verdict: 'insufficient' }] };
  assert.equal(M.drspItemCoverageGap(item), null);
});
