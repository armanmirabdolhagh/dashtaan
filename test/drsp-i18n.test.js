// Regression coverage for drsp.jsx's i18n migration — added 2026-08-24. test/drsp-catalog.test.js already covers the catalog's structural invariants
// (canonical numbering, scored/domain integrity) and was updated in the same pass to resolve
// labelKey/glossKey via t(). This file covers the one thing that pass doesn't: that EVERY item's
// labelKey/promptKey — not just the three spot-checked in drsp-catalog.test.js — resolves to real,
// non-empty Persian text, i.e. no item was silently left with a dangling/misspelled key.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

async function loadModules() {
  const entry = `
    import { DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_LABEL_KEYS } from '../src/drsp.jsx';
    import { t } from '../src/i18n.js';
    globalThis.__M = { DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_LABEL_KEYS, t };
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
test('load drsp.jsx catalog', async () => {
  M = await loadModules();
  assert.equal(M.DRSP_ITEMS.length, 24);
});

test('every DRSP_ITEMS entry resolves a non-empty label and prompt', () => {
  for (const item of M.DRSP_ITEMS) {
    const label = M.t(item.labelKey);
    const prompt = M.t(item.promptKey);
    assert.notEqual(label, item.labelKey, `item n=${item.n} labelKey "${item.labelKey}" did not resolve — key missing from the bundle`);
    assert.notEqual(prompt, item.promptKey, `item n=${item.n} promptKey "${item.promptKey}" did not resolve — key missing from the bundle`);
    assert.ok(label.length > 0);
    assert.ok(prompt.length > 0);
  }
});

test('item 15 (insomnia) keeps its intentional «دیشب/امروز» anchoring, not normalized to «امروز»', () => {
  const item = M.DRSP_ITEMS.find(i => i.n === 15);
  assert.ok(M.t(item.promptKey).startsWith('دیشب/امروز'));
});

test('item 20 (headache) keeps its helper-text parenthetical about the doctor report', () => {
  const item = M.DRSP_ITEMS.find(i => i.n === 20);
  assert.ok(M.t(item.promptKey).includes('گزارش پزشکت'));
});

test('every DRSP_SCALE anchor resolves a non-empty label and gloss', () => {
  for (const s of M.DRSP_SCALE) {
    const label = M.t(s.labelKey);
    const gloss = M.t(s.glossKey);
    assert.notEqual(label, s.labelKey);
    assert.notEqual(gloss, s.glossKey);
  }
});

test('every scored item domain has a resolvable DRSP_DOMAIN_LABEL_KEYS entry', () => {
  for (const item of M.DRSP_ITEMS.filter(i => i.scored)) {
    const key = M.DRSP_DOMAIN_LABEL_KEYS[item.domain];
    assert.ok(key, `domain ${item.domain} missing from DRSP_DOMAIN_LABEL_KEYS`);
    assert.notEqual(M.t(key), key);
  }
});
