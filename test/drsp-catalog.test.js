// Regression guards for the DRSP catalog and the derived chip-sync invariant.
//
// These exist because the behaviour they check is CORRECT TODAY but would fail SILENTLY if
// broken — no exception, no visible symptom, just wrong clinical output. See spec §11b.
//
// Three properties, each mapping to a documented trap:
//
//   1. DRSP_ITEMS integrity (spec §4a item 1) — `scored`/`domain` must never follow the UI
//      section grouping. Item 8 (تنش‌های ارتباطی) reads like an interference item and is grouped
//      with them on screen 2, but on the C-PASS worksheet it is a SCORED item in the ANGER
//      domain. Setting scored:false on it would silently weaken a core emotional domain — the
//      one DSM-5 criterion A depends on.
//
//   2. Canonical-vs-display numbering (spec §4a box) — `drsp` keys are canonical DRSP numbers.
//      The card's reading order (`order`) diverges widely: order 2 is n 4, order 5 is n 8, and
//      orders 20/21 are n 21/20 (swapped). Keying storage by `order` would file اضطراب under
//      key 2 (= hopelessness), scramble every C-PASS domain, and mislabel every row of the
//      clinician grid. §4a calls this "the single most damaging silent bug available".
//
//   3. Derived chip sync (spec §7.3) — poolSymptoms may only DERIVE chip highlights from `drsp`
//      at render time. Writing into symptoms[]/sympLevels would (a) defeat the decoy strip, since
//      App.jsx strips `drsp` but not `symptoms`, (b) contaminate symptomPatterns' tap-log data,
//      and (c) corrupt the scale (sympLevels is 1–3, drsp is 1–6).
//
// drsp.jsx and symptoms.jsx are JSX/ESM, so they're bundled with esbuild and the named exports
// pulled off a probe — the same approach as decoy-strip.test.js and ui-smoke.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

async function loadModules() {
  const entry = `
    import { DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_LABEL_KEYS, DRSP_CORE_IDS, DRSP_ID_TO_N, DRSP_BY_SCREEN } from '../src/drsp.jsx';
    import { poolSymptoms } from '../src/symptoms.jsx';
    import { t } from '../src/i18n.js';
    globalThis.__drsp = { DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_LABEL_KEYS, DRSP_CORE_IDS, DRSP_ID_TO_N, DRSP_BY_SCREEN, poolSymptoms, t };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__drsp;
}

let M;
test('load drsp.jsx + symptoms.jsx', async () => {
  M = await loadModules();
  assert.ok(Array.isArray(M.DRSP_ITEMS), 'DRSP_ITEMS should be an array');
  assert.equal(typeof M.poolSymptoms, 'function');
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. DRSP_ITEMS integrity (§4a)
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP_ITEMS: exactly 24 items with canonical n values 1–24, no duplicates', () => {
  assert.equal(M.DRSP_ITEMS.length, 24);
  const ns = M.DRSP_ITEMS.map(i => i.n).sort((a, b) => a - b);
  assert.deepEqual(ns, Array.from({ length: 24 }, (_, i) => i + 1));
});

test('DRSP_ITEMS: exactly items 20, 22, 23, 24 are unscored — no more, no fewer', () => {
  // The C-PASS worksheet excludes items 20 and 22–24 from DSM-5 criteria. 20 scored, 4 collected-only.
  const unscored = M.DRSP_ITEMS.filter(i => i.scored === false).map(i => i.n).sort((a, b) => a - b);
  assert.deepEqual(unscored, [20, 22, 23, 24]);
  assert.equal(M.DRSP_ITEMS.filter(i => i.scored === true).length, 20);
});

test('DRSP_ITEMS: item 8 is scored and in the ANGER domain despite its UI grouping', () => {
  // THE section-grouping trap. Item 8 sits on screen 2 next to the interference-flavoured items
  // and reads like one, but it is a scored ANGER-domain item on the C-PASS worksheet.
  const item8 = M.DRSP_ITEMS.find(i => i.n === 8);
  assert.ok(item8, 'item 8 must exist');
  assert.equal(item8.scored, true, 'item 8 must be scored — it is a DSM-5 anger-domain item');
  assert.equal(item8.domain, 'anger', 'item 8 belongs to the anger domain, not interference');
  assert.equal(item8.core, true, 'anger is a core emotional domain');
});

test('DRSP_ITEMS: the four core domains are exactly depression/anxiety/mood_lability/anger', () => {
  const coreDomains = new Set(M.DRSP_ITEMS.filter(i => i.core === true).map(i => i.domain));
  assert.deepEqual([...coreDomains].sort(), ['anger', 'anxiety', 'depression', 'mood_lability']);
});

test('DRSP_ITEMS: all 11 C-PASS domains are represented, and every scored item has one', () => {
  const domains = new Set(M.DRSP_ITEMS.filter(i => i.domain != null).map(i => i.domain));
  assert.equal(domains.size, 11, 'C-PASS defines 11 DSM-5 symptom domains');
  assert.deepEqual([...domains].sort(), [
    'anger', 'anxiety', 'appetite', 'concentration', 'depression', 'interest',
    'lethargy', 'mood_lability', 'overwhelm', 'physical', 'sleep',
  ]);
  // Every scored item must carry a domain (a scored item with no domain can never pass criterion B).
  for (const item of M.DRSP_ITEMS.filter(i => i.scored)) {
    assert.ok(item.domain, `scored item ${item.n} must have a domain`);
    assert.ok(M.DRSP_DOMAIN_LABEL_KEYS[item.domain], `domain ${item.domain} needs a label key`);
    assert.ok(M.t(M.DRSP_DOMAIN_LABEL_KEYS[item.domain]).length, `domain ${item.domain} needs a Persian label`);
  }
  // ...and unscored items must NOT carry one, so they can't leak into domain counts.
  for (const item of M.DRSP_ITEMS.filter(i => !i.scored)) {
    assert.equal(item.domain, null, `unscored item ${item.n} must not carry a domain`);
  }
});

test('DRSP_CORE_IDS matches the four screen-1 items (canonical n 1, 4, 5, 7)', () => {
  assert.deepEqual([...M.DRSP_CORE_IDS].sort((a, b) => a - b), [1, 4, 5, 7]);
  const screen1 = M.DRSP_ITEMS.filter(i => i.screen === 1).map(i => i.n).sort((a, b) => a - b);
  assert.deepEqual(screen1, [1, 4, 5, 7], 'screen 1 is the fast path: one item per core domain');
  // One per core domain — not four from the same one.
  const doms = M.DRSP_ITEMS.filter(i => i.screen === 1).map(i => i.domain).sort();
  assert.deepEqual(doms, ['anger', 'anxiety', 'depression', 'mood_lability']);
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Canonical-vs-display numbering (§4a box)
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP_ITEMS: display order 1–24 with no duplicates, and n !== order for known divergences', () => {
  const orders = M.DRSP_ITEMS.map(i => i.order).sort((a, b) => a - b);
  assert.deepEqual(orders, Array.from({ length: 24 }, (_, i) => i + 1));

  // The four divergences §4a calls out explicitly. If these ever coincide, someone has
  // "tidied" the catalog by renumbering — which is how storage keys get silently corrupted.
  const byOrder = o => M.DRSP_ITEMS.find(i => i.order === o);
  assert.equal(byOrder(2).n, 4,  'display 2 (اضطراب) is canonical DRSP 4');
  assert.equal(byOrder(5).n, 8,  'display 5 (تنش‌های ارتباطی) is canonical DRSP 8');
  assert.equal(byOrder(20).n, 21, 'display 20 (درد مفاصل) is canonical DRSP 21');
  assert.equal(byOrder(21).n, 20, 'display 21 (سردرد) is canonical DRSP 20 — swapped');
});

test('DRSP_ID_TO_N maps chip ids to CANONICAL n, never to display order', () => {
  // The map that drives chip sync. If it were built from `order`, anxiety would map to 2.
  assert.equal(M.DRSP_ID_TO_N.anxiety, 4, 'anxiety is canonical DRSP 4, not display position 2');
  assert.equal(M.DRSP_ID_TO_N.headache, 20, 'headache is canonical DRSP 20, not display 21');
  // Every mapped id must resolve back to an item carrying that same n.
  for (const [id, n] of Object.entries(M.DRSP_ID_TO_N)) {
    const item = M.DRSP_ITEMS.find(i => i.n === n);
    assert.ok(item, `DRSP_ID_TO_N[${id}] = ${n} must match a real item`);
    assert.equal(item.id, id, `item n=${n} should carry id ${id}`);
  }
});

test('DRSP_BY_SCREEN covers all 24 items exactly once, sorted by display order', () => {
  const seen = [];
  for (const screen of Object.keys(M.DRSP_BY_SCREEN)) {
    const items = M.DRSP_BY_SCREEN[screen];
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i].order > items[i - 1].order, `screen ${screen} must be in display order`);
    }
    seen.push(...items.map(i => i.n));
  }
  assert.deepEqual(seen.sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i + 1));
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. The 1–6 scale anchors (§4b) — row 4 is engine-coupled
// ─────────────────────────────────────────────────────────────────────────────

test('DRSP_SCALE: six anchors, and «شدید» is at 5 not 3 (the §6.4 collision guard)', () => {
  assert.equal(M.DRSP_SCALE.length, 6);
  assert.deepEqual(M.DRSP_SCALE.map(s => s.v), [1, 2, 3, 4, 5, 6]);
  // Dashtan's legacy sympLevels uses «شدید» for 3 (its max). DRSP 3 is *mild*. If «شدید» ever
  // lands on 3 again, the same word means two different severities in two live fields.
  assert.equal(M.t(M.DRSP_SCALE[2].labelKey), 'خفیف', 'position 3 must be خفیف (mild), never شدید');
  assert.equal(M.t(M.DRSP_SCALE[4].labelKey), 'شدید', 'position 5 is شدید (severe)');
  // Row 4 is the operational boundary: dimensions 1 and 2 threshold at >=4, dimension 4 clears
  // at <=3. Editing this string changes what the engine detects (spec §4b).
  assert.equal(M.t(M.DRSP_SCALE[3].labelKey), 'متوسط', 'position 4 is متوسط — the >=4 threshold anchor');
  for (const s of M.DRSP_SCALE) assert.ok(M.t(s.glossKey) && M.t(s.glossKey).length > 0, `anchor ${s.v} needs a gloss`);
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Derived chip sync (§7.3) — the invariant that keeps decoy mode meaningful
// ─────────────────────────────────────────────────────────────────────────────

test('poolSymptoms: a DRSP rating >=2 lights the mapped chip WITHOUT writing to the entry', () => {
  // anxiety = canonical DRSP 4. Rating it 3 should select the chip by derivation only.
  const entry = { drsp: { '4': 3 } };
  const snapshot = JSON.stringify(entry);
  const { selected, levels } = M.poolSymptoms(entry);

  assert.ok(selected.includes('anxiety'), 'chip should be derived as selected');
  // The three properties §7.3 depends on:
  assert.equal(entry.symptoms, undefined, 'must NOT write to symptoms[] — decoy strip covers drsp only');
  assert.equal(entry.sympLevels, undefined, 'must NOT write to sympLevels — it is a 1–3 field');
  assert.equal(JSON.stringify(entry), snapshot, 'poolSymptoms must not mutate the entry at all');
  assert.equal(levels.anxiety, undefined, 'no severity is derived — drsp is 1–6, sympLevels is 1–3');
});

test('poolSymptoms: a DRSP rating of 1 leaves the chip dark (1 = «اصلاً»)', () => {
  const { selected } = M.poolSymptoms({ drsp: { '4': 1 } });
  assert.ok(!selected.includes('anxiety'), 'DRSP 1 means "not at all" — the chip must stay unlit');
});

test('poolSymptoms: rating exactly 2 lights the chip (the present/absent boundary)', () => {
  const { selected } = M.poolSymptoms({ drsp: { '4': 2 } });
  assert.ok(selected.includes('anxiety'), '>=2 is the documented threshold');
});

test('poolSymptoms: tap-logged symptoms and derived DRSP chips coexist without collision', () => {
  // A tapped chip keeps its 1–3 sympLevel; a DRSP-derived chip adds no level. Both selected once.
  const entry = { symptoms: ['bloating'], sympLevels: { bloating: 2 }, drsp: { '4': 5 } };
  const { selected, levels } = M.poolSymptoms(entry);
  assert.ok(selected.includes('bloating'));
  assert.ok(selected.includes('anxiety'));
  assert.equal(levels.bloating, 2, 'tap-logged severity survives untouched');
  assert.equal(levels.anxiety, undefined, 'DRSP contributes no sympLevels entry');
  assert.equal(selected.filter(s => s === 'anxiety').length, 1, 'no duplicate chip ids');
});

test('poolSymptoms: an unmapped DRSP item (id:null) lights no chip', () => {
  // Item 2 (ناامیدی) has no SYMPTOMS counterpart. It must not invent one.
  const { selected } = M.poolSymptoms({ drsp: { '2': 6 } });
  assert.deepEqual(selected, [], 'items with id:null have no chip to light');
});

test('poolSymptoms: with drsp stripped (decoy mode), derived chips disappear', () => {
  // This is the payoff of §7.3: App.jsx strips one field and the whole DRSP surface goes dark.
  // If poolSymptoms had written into symptoms[], this assertion would fail and the decoy view
  // would leak a psychiatric record as lit chips.
  const full = { flow: 'medium', drsp: { '4': 5, '1': 6 } };
  const { drsp, ...stripped } = full; // eslint-disable-line no-unused-vars
  assert.ok(M.poolSymptoms(full).selected.includes('anxiety'), 'lit before the strip');
  assert.deepEqual(M.poolSymptoms(stripped).selected, [], 'dark after the strip — nothing persisted');
});
