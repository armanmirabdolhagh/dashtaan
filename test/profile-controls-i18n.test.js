// Regression coverage for profileControls.js's i18n migration — added 2026-08-24.
// test/profile-controls.test.js already covers the
// structural invariants (ids matching PROFILE_INTENTS, label uniqueness) via t()-resolved values
// after this pass; this file covers the one thing that doesn't: that EVERY LIFE_STAGE_OPTIONS and
// INTENT_OPTIONS entry's labelKey/subKey resolves to real, non-empty text (or null for the one
// deliberate null subKey), and that TRACKING_GOAL_LABEL_KEYS resolves and matches
// symptothermalGoalLabel's own output.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pc = require(path.join(__dirname, '..', 'src', 'profileControls.js'));
const { t } = require(path.join(__dirname, '..', 'src', 'i18n.js'));

test('every LIFE_STAGE_OPTIONS entry resolves a non-empty labelKey; subKey resolves or is deliberately null', () => {
  for (const o of pc.LIFE_STAGE_OPTIONS) {
    const label = t(o.labelKey);
    assert.notEqual(label, o.labelKey, `${o.id} labelKey did not resolve`);
    assert.ok(label.length > 0);
    if (o.subKey === null) {
      assert.equal(o.id, 'reproductive', 'only reproductive has no sub');
    } else {
      const sub = t(o.subKey);
      assert.notEqual(sub, o.subKey, `${o.id} subKey did not resolve`);
      assert.ok(sub.length > 0);
    }
  }
});

test('every INTENT_OPTIONS entry resolves a non-empty labelKey and subKey', () => {
  for (const o of pc.INTENT_OPTIONS) {
    const label = t(o.labelKey);
    const sub = t(o.subKey);
    assert.notEqual(label, o.labelKey, `${o.id} labelKey did not resolve`);
    assert.notEqual(sub, o.subKey, `${o.id} subKey did not resolve`);
    assert.ok(label.length > 0);
    assert.ok(sub.length > 0);
  }
});

test('TRACKING_GOAL_LABEL_KEYS resolves all three goals and matches symptothermalGoalLabel', () => {
  for (const goal of ['track', 'prevent', 'conceive']) {
    const key = pc.TRACKING_GOAL_LABEL_KEYS[goal];
    assert.ok(key, `${goal} missing from TRACKING_GOAL_LABEL_KEYS`);
    assert.notEqual(t(key), key);
  }
  assert.equal(pc.symptothermalGoalLabel(['bbt'], 'prevent'), t(pc.TRACKING_GOAL_LABEL_KEYS.prevent));
  assert.equal(pc.symptothermalGoalLabel(['mucus'], 'conceive'), t(pc.TRACKING_GOAL_LABEL_KEYS.conceive));
});

test('the avoid intent sub does not silently claim the fertile window is on — §11.5', () => {
  // Guards against a future rewording accidentally reintroducing the exact over-claim §11.5 exists
  // to prevent: the sub must describe the SAFETY QUESTION that follows, not the feature itself.
  const o = pc.INTENT_OPTIONS.find(x => x.id === 'avoid');
  const sub = t(o.subKey);
  assert.ok(sub.includes('ایمنی') || sub.includes('سؤال'), 'avoid sub should point at the safety gate, not claim a feature is on');
});
