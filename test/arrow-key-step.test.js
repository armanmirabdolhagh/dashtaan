const test = require('node:test');
const assert = require('node:assert/strict');

// locale-core.js's arrowKeyStep (2026-10-06): Left/Right step in the READING direction. Both tours
// had the RTL mapping hardcoded, so every LTR user's → went back. Negative control: swapping the
// forward key fails the en and fa vectors below.

test('arrowKeyStep follows the reading direction of every locale', async () => {
  const { arrowKeyStep, RTL_LOCALES } = await import('../src/locale-core.js');
  for (const loc of ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy', 'ar-SY']) {
    const rtl = RTL_LOCALES.includes(loc.split('-')[0]);
    assert.equal(arrowKeyStep(rtl ? 'ArrowLeft' : 'ArrowRight', loc), 'next', `${loc}: forward key`);
    assert.equal(arrowKeyStep(rtl ? 'ArrowRight' : 'ArrowLeft', loc), 'prev', `${loc}: back key`);
  }
});

test('arrowKeyStep ignores every other key', async () => {
  const { arrowKeyStep } = await import('../src/locale-core.js');
  for (const key of ['ArrowUp', 'ArrowDown', 'Escape', 'Enter', 'a']) assert.equal(arrowKeyStep(key, 'en'), null);
});

test('both tours route arrow keys through arrowKeyStep, not a hardcoded direction', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { stripComments } = require('./strip-comments.cjs');
  for (const f of ['HelpGuideModal.jsx', 'SpotlightTour.jsx']) {
    const src = stripComments(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'));
    assert.match(src, /arrowKeyStep\(e\.key\)/, `${f} must use arrowKeyStep`);
    assert.doesNotMatch(src, /e\.key === 'Arrow(Left|Right)'/, `${f} hardcodes an arrow direction again`);
  }
});
