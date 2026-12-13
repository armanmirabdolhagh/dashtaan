// Guards the picker-category redesign (2026-09-01): SCREEN_GROUPS (Screening.jsx) now sorts the
// 15 TOOLS_READY rows under three headings instead of rendering one flat list. The risk this test
// exists for is the one this repo keeps hitting elsewhere — a silent gate: a tool present in
// TOOLS_READY but absent from every group would simply never render, with no error, no failing
// build, just a picker one row short of what the app believes it can score.
//
// SOURCE-READING, same technique as test/screening-ready.cjs: Screening.jsx is ESM+JSX and this is
// a pure data-shape check, so a full esbuild bundle would be doing a lot of work to answer a
// question the source text already contains.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { TOOLS_READY } = require('./screening-ready.cjs');

// The groups' data moved to screeningMeta.js (SCREEN_GROUP_TOOLS, 2026-10-25) so the native apps
// share it; Screening.jsx only attaches icons, which the second assertion below checks it still does.
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'screening', 'screeningMeta.js'), 'utf8');
const groupsBlock = /export const SCREEN_GROUP_TOOLS = \[([\s\S]*?)\n\];/.exec(src);
assert.ok(groupsBlock, 'SCREEN_GROUP_TOOLS must exist as a plain array literal in screeningMeta.js');
const screeningSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Screening.jsx'), 'utf8');
assert.ok(/const SCREEN_GROUPS = SCREEN_GROUP_TOOLS\.map\(/.test(screeningSrc),
  'Screening.jsx must build SCREEN_GROUPS from screeningMeta.js SCREEN_GROUP_TOOLS, not keep its own copy');

// One capture per group's own `tools: [...]` list — deliberately not a full JS parse, same
// "regex over the exact declaration shape" trade-off screening-ready.cjs already makes.
const toolLists = [...groupsBlock[1].matchAll(/tools:\s*\[([^\]]*)\]/g)]
  .map(m => m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean));

test('screening groups: every ready tool is listed in exactly one group', () => {
  const flattened = toolLists.flat();
  const counts = {};
  for (const id of flattened) counts[id] = (counts[id] || 0) + 1;

  const missing = TOOLS_READY.filter(id => !counts[id]);
  assert.deepEqual(missing, [],
    'every TOOLS_READY id must appear in some SCREEN_GROUPS.tools list, or it silently drops out of the picker:\n' + missing.join('\n'));

  const duplicated = Object.keys(counts).filter(id => counts[id] > 1);
  assert.deepEqual(duplicated, [],
    'a tool listed in two groups would render twice:\n' + duplicated.join('\n'));

  const unknown = flattened.filter(id => !TOOLS_READY.includes(id));
  assert.deepEqual(unknown, [],
    'SCREEN_GROUPS references a tool id that is not (or no longer) in TOOLS_READY:\n' + unknown.join('\n'));

  assert.equal(flattened.length, TOOLS_READY.length,
    'flattened SCREEN_GROUPS should be a permutation of TOOLS_READY, not a subset or superset');
});

test('screening groups: phq9 stays first overall — pinned by an existing ui-smoke assumption', () => {
  // test/ui-smoke.test.js's "lists the website instruments and runs one end to end" vector clicks
  // rows[0] and expects a zero-scoring LIKERT result (band text containing '۰'). Only phq9/gad7
  // are LIKERT_READY, where option 0 is the lowest-severity answer. Reordering SCREEN_GROUPS so a
  // yes/no tool (where option 0 means «بله» — a POSITIVE flag, not "none") renders first would make
  // that vector fail for an unrelated reason and read as a scoring bug, not a picker-order change.
  assert.equal(toolLists[0][0], 'phq9',
    'the first group\'s first tool must stay phq9 — see test/ui-smoke.test.js\'s screening end-to-end vector');
});
