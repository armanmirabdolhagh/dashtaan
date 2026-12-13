// AGENTS.md routes readers to docs/ for detail. A pointer that does not resolve sends a reader
// exploring the code instead, so every doc it names must exist, and every doc it names must be
// listed in docs/README.md, the map of the folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const agentsMd = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
const refs = [...new Set(agentsMd.match(/docs\/[A-Za-z0-9_./-]+\.md/g) || [])];

test('every docs/*.md path AGENTS.md cites exists', () => {
  assert.ok(refs.length >= 5, 'suspiciously few doc references; did the regex break?');
  const missing = refs.filter(r => !fs.existsSync(path.join(ROOT, r)));
  assert.deepEqual(missing, [], 'AGENTS.md cites docs that do not exist: ' + missing.join(', '));
});

test('every doc AGENTS.md cites is listed in docs/README.md', () => {
  const map = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  const unlisted = refs.filter(r => r !== 'docs/README.md' && !map.includes(r.slice('docs/'.length)));
  assert.deepEqual(unlisted, [], 'docs/README.md does not list: ' + unlisted.join(', '));
});

test('every docs/*.md file is listed in docs/README.md', () => {
  const map = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  const files = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.md') && f !== 'README.md');
  const unlisted = files.filter(f => !map.includes(`(${f})`));
  assert.deepEqual(unlisted, [], 'docs/README.md does not list: ' + unlisted.join(', '));
});
