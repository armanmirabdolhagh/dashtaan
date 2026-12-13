'use strict';
// src/bbtEntry.js (the BBT field's store/warn rule) against the shared case file the Android port
// is also held to. If this fails after an intended rule change, regenerate the file from the new
// function and port the change to android-native's ui/model/BbtEntry.kt in the same commit.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const CASES = require('./fixtures/native-parity/bbt-entry-cases.json').cases;

test('bbt entry: the shared case file matches what the PWA rule does', async () => {
  const { bbtEntryVerdict } = await import(pathToFileURL(path.join(__dirname, '../src/bbtEntry.js')).href);
  assert.ok(CASES.length > 0);
  for (const c of CASES) {
    const { input, ...expected } = c;
    assert.deepEqual(bbtEntryVerdict(input), expected, `input ${JSON.stringify(input)}`);
  }
});

test('bbt entry: every warning and every outcome is exercised by the case file', () => {
  const warns = new Set(CASES.map(c => c.warnKey));
  for (const k of [null, 'bbtField.warning.fahrenheit', 'bbtField.warning.tooLow', 'bbtField.warning.outOfRange']) {
    assert.ok(warns.has(k), `no case produces ${k}`);
  }
  assert.ok(CASES.some(c => c.store && c.value === null), 'no "cleared" case');
  assert.ok(CASES.some(c => c.store && c.value !== null && c.warnKey), 'no "stored with a warning" case');
  assert.ok(CASES.some(c => !c.store && c.warnKey), 'no "refused with a warning" case');
});
