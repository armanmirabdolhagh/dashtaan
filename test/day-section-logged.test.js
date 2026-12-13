// daySectionLogged / DAY_SECTION_FIELDS (profileControls.js, 2026-10-11): the day sheet's rows show a
// mark when that day already has something in the section. Pure function, so plain vectors.
// Negative control (run): making isLoggedValue return true for an empty object fails vector 3.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../src/profileControls.js');

test('every day-sheet section says which fields it owns', async () => {
  const { DAY_SECTION_FIELDS, DAY_TAB_IDS } = await load();
  assert.deepEqual(Object.keys(DAY_SECTION_FIELDS).sort(), [...DAY_TAB_IDS].sort());
});

test('a section is logged when one of its fields carries something', async () => {
  const { daySectionLogged } = await load();
  assert.equal(daySectionLogged('bleed', { flow: 'medium' }), true);
  assert.equal(daySectionLogged('clinical', { bbt: 36.45 }), true);
  assert.equal(daySectionLogged('symptoms', { sympLevels: { cramps: 2 } }), true);
  assert.equal(daySectionLogged('sex', { sex: { happened: true } }), true);
  assert.equal(daySectionLogged('discharge', { flow: 'medium' }), false, 'another section\'s field is not this one');
});

test('empty values are not "logged" — null, [], {}, a level map of zeros', async () => {
  const { daySectionLogged } = await load();
  assert.equal(daySectionLogged('bleed', { flow: null }), false);
  assert.equal(daySectionLogged('symptoms', { symptoms: [], sympLevels: { cramps: 0 }, pain: {} }), false);
  assert.equal(daySectionLogged('energy', {}), false);
  assert.equal(daySectionLogged('energy', null), false);
});

test('under decoy the display entry has no sex field, so the row shows nothing', async () => {
  const { daySectionLogged } = await load();
  // displayDays strips `sex`; the function only ever sees what the editor shows.
  assert.equal(daySectionLogged('sex', { flow: 'light' }), false);
});
