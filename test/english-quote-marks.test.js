// English text uses English quote marks, not «» (2026-12-16).
//
// The English bundle was translated from the Persian, and «» came across with the words in many
// strings (the privacy policy, the help guide, the Data tab's Apple Health text and the Health
// permission sheet copied from it). Spanish, French and Arabic use «» legitimately, so this checks
// English only. The native apps' English bundles are generated from this file
// (scripts/native-i18n.mjs), so guarding the source guards all three platforms.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const BUNDLE = path.join(__dirname, '..', 'src', 'messages', 'en.json');

function keysWithGuillemets(messages) {
  return Object.entries(messages).filter(([, v]) => typeof v === 'string' && /[«»]/.test(v)).map(([k]) => k);
}

test('no English string contains « or »', () => {
  const messages = JSON.parse(readFileSync(BUNDLE, 'utf8'));
  assert.ok(Object.keys(messages).length > 0, 'control: the English bundle must load');
  assert.deepEqual(keysWithGuillemets(messages), [],
    'use English quote marks ("…") in English; «» is a leftover from translating the Persian');
});

test('the check sees a «» string (control)', () => {
  assert.deepEqual(keysWithGuillemets({ 'a.b.c': 'Tap «Save»', 'a.b.d': 'Tap "Save"' }), ['a.b.c']);
});
