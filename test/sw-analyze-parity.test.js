// sw.js rebuilds analyze()'s inputs from the stored blob instead of React state, so every input
// App.jsx bundles has to be rebuilt the same way there, or a background notification disagrees with
// the open app. 2026-10-14: sw.js built `postpartum` without `history`, so a past delivery stopped
// being excluded from cycle statistics once postpartumSince was cleared (engine behaviour: V111).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = rel => fs.readFileSync(path.join(__dirname, '..', 'src', rel), 'utf8');

test('sw.js builds postpartum with its history, on the same condition as App.jsx', () => {
  const app = read('App.jsx');
  assert.match(app, /\(postpartumSince\|\|postpartumHistory\.length\)\?\{since:postpartumSince,breastfeeding:postpartumBreastfeeding,history:postpartumHistory\}:null/,
    'App.jsx reference shape (update this test with it if it changes)');
  const sw = read('sw.js');
  assert.match(sw, /const postpartumHistory = sanitizePostpartumHistory\(profile\.postpartumHistory \|\| \[\]\);/);
  assert.match(sw, /const postpartum = \(profile\.postpartumSince \|\| postpartumHistory\.length\)\s*\?\s*\{[^}]*history: postpartumHistory \}/);
  assert.match(sw, /import \{[^}]*sanitizePostpartumHistory[^}]*\} from '\.\/engine\.js';/);
});
