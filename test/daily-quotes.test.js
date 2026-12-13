const test = require('node:test');
const assert = require('node:assert/strict');
const { CONTENT_FA } = require('../src/content.fa.js');
const { CONTENT_EN } = require('../src/content.en.js');
const { CONTENT_ES } = require('../src/content.es.js');
const { CONTENT_FR } = require('../src/content.fr.js');

test('DAILY_QUOTES: Persian quotes do not contain "با اینکه آفلاینم"', () => {
  // Not a hardcoded count. This test is about the offline preamble, and the literal 120 that used
  // to sit here failed on 2026-09-13 for a reason that had nothing to do with what it asserts — two
  // fabricated attributions were deleted. A magic number in an unrelated test turns every
  // legitimate edit to the set into a false failure, so the invariant that actually matters is
  // stated instead: the four index-aligned bundles agree, and the set is not empty.
  const n = CONTENT_FA.DAILY_QUOTES.length;
  assert.ok(n > 0, 'the Persian quote set must not be empty');
  assert.equal(CONTENT_EN.DAILY_QUOTES.length, n);
  assert.equal(CONTENT_ES.DAILY_QUOTES.length, n);
  assert.equal(CONTENT_FR.DAILY_QUOTES.length, n);
  const matching = CONTENT_FA.DAILY_QUOTES.filter(q => q.includes('با اینکه آفلاینم'));
  assert.equal(matching.length, 0, 'No Persian quote should include "با اینکه آفلاینم"');

  // Verify non-empty and well-formed
  for (const q of CONTENT_FA.DAILY_QUOTES) {
    assert.equal(typeof q, 'string');
    assert.ok(q.length > 5);
  }
});

test('DAILY_QUOTES: English, Spanish, and French quotes do not contain offline preamble', () => {
  assert.equal(CONTENT_EN.DAILY_QUOTES.filter(q => q.includes("Even though I'm offline")).length, 0);
  assert.equal(CONTENT_ES.DAILY_QUOTES.filter(q => q.includes("Aunque esté desconectada")).length, 0);
  assert.equal(CONTENT_FR.DAILY_QUOTES.filter(q => q.includes("Même si je suis hors ligne")).length, 0);
});
