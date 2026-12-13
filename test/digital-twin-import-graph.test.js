// Guard for the bug that let four whole test files fail silently for a day.
//
// digital-twin.js imports personalizedPhaseSymptom from notifications.js, which imported
// dailyQuotes from content.jsx. Node cannot load a `.jsx` file, so `node --test` on any of the
// four digital-twin test files died with ERR_UNKNOWN_FILE_EXTENSION before running a single
// assertion — and node --test reports that as a plain `'test failed'` with no visible cause, which
// is why it read as four broken features rather than one broken import. Fixed 2026-09-21 by
// splitting content.jsx's only JSX export (DISTURBANCES) away from its plain data (content-core.js).
//
// This test exists because that fix has nothing else protecting it: any future `import … from
// './something.jsx'` anywhere in digital-twin.js's chain silently re-breaks all four files the same
// way. It walks the real import graph rather than checking one known edge, so it catches the next
// one too — and it deliberately does NOT name content.jsx, because a guard that names an
// implementation blocks the fix to that implementation.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');

function reachableFrom(entry) {
  const seen = new Set();
  const jsx = [];
  const walk = (file, chain) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (file.endsWith('.jsx')) { jsx.push(chain.join(' -> ')); return; }
    let src;
    try { src = fs.readFileSync(file, 'utf8'); } catch { return; }
    for (const m of src.matchAll(/from\s+'(\.[^']+)'/g)) {
      const target = path.normalize(path.join(path.dirname(file), m[1]));
      walk(target, chain.concat(path.relative(SRC, target)));
    }
  };
  walk(entry, [path.relative(SRC, entry)]);
  return jsx;
}

test('digital-twin.js reaches no .jsx module — node --test must be able to load it', () => {
  const jsx = reachableFrom(path.join(SRC, 'digital-twin.js'));
  assert.deepStrictEqual(jsx, [],
    `digital-twin.js can reach a .jsx module, so node cannot load it and every digital-twin test ` +
    `file will fail with ERR_UNKNOWN_FILE_EXTENSION and no useful message. Offending chain(s):\n  ` +
    jsx.join('\n  ') + `\nMove the plain data the chain needs into a .js module, as content-core.js did.`);
});

test('the walker actually finds a .jsx module when one is reachable', () => {
  // Control for the vector above: without this, a walker that silently found nothing — a bad path,
  // a regex that stopped matching after a syntax change — would report an empty array forever and
  // pass regardless of the real import graph.
  const jsx = reachableFrom(path.join(SRC, 'App.jsx'));
  assert.ok(jsx.length > 0, 'the import walker found no .jsx reachable from App.jsx, which cannot be true — the walker itself is broken');
});
