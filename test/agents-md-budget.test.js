// AGENTS.md is loaded into an agent's context at the start of every session, so it holds only the
// rules that fail silently if broken, and points into docs/ for the detail. This keeps it short.
// If it outgrows the limit, move detail into the right docs/ file and link it; don't raise the limit.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MAX_WORDS = 2500;
const src = fs.readFileSync(path.join(__dirname, '..', 'AGENTS.md'), 'utf8');

test('AGENTS.md stays within its word limit', () => {
  const words = src.split(/\s+/).filter(Boolean).length;
  assert.ok(words <= MAX_WORDS, `AGENTS.md is ${words} words; the limit is ${MAX_WORDS}. Move detail into docs/.`);
});
