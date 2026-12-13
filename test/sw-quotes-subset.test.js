const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('@babel/parser');
const { stripComments } = require('./strip-comments.cjs');
const { buildAll, LOCALES, outPath } = require('../scripts/build-sw-quotes.cjs');

// WHAT THIS FILE PROTECTS (2026-10-06).
//
// sw.js used to statically import all six non-Persian `content.??.js` modules to render ONE thing,
// the background daily quote. It now fetches a generated projection of each module's DAILY_QUOTES
// (`src/quotes/quotes.??.json`). Four things have to stay true, and each fails silently:
//
//   1. The JSON must match its generator, or the worker sends a quote the app no longer has.
//   2. Every non-Persian locale needs a JSON file AND a loader, or that locale's users get no quote.
//   3. sw.js must not drift back to importing the content modules (the whole saving), and
//   4. a locale registered in the worker holds `{ DAILY_QUOTES }` ONLY — so no other content getter
//      may be reachable from the worker's module graph, or it reads `undefined` for her locale.

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SW = stripComments(read('src/sw.js'));

test('each quotes.??.json is exactly what scripts/build-sw-quotes.cjs produces', async () => {
  const fresh = await buildAll();
  for (const [rel, text] of Object.entries(fresh)) {
    assert.equal(read(rel), text,
      `${rel} is out of date (or was hand-edited). Run: node scripts/build-sw-quotes.cjs`);
  }
});

test('the quotes are VERBATIM copies of each content module', async () => {
  for (const locale of LOCALES) {
    const mod = await import(path.join(ROOT, `src/content.${locale}.js`));
    const source = mod[`CONTENT_${locale.toUpperCase()}`].DAILY_QUOTES;
    const projected = JSON.parse(read(outPath(locale))).DAILY_QUOTES;
    assert.deepEqual(projected, source, `quotes.${locale}.json diverges from content.${locale}.js`);
  }
});

test('every non-Persian shipped locale has a quotes file and a worker loader', () => {
  const shipped = read('src/i18n.js').match(/const SHIPPED_LOCALES = \[([^\]]+)\]/);
  assert.ok(shipped, 'i18n.js SHIPPED_LOCALES not found — update this guard');
  const locales = shipped[1].match(/'([a-z]{2})'/g).map(s => s.slice(1, 3)).filter(l => l !== 'fa');
  assert.deepEqual([...locales].sort(), [...LOCALES].sort(),
    'build-sw-quotes.cjs LOCALES must cover every shipped non-Persian locale');
  for (const locale of locales) {
    const url = `quotes${locale[0].toUpperCase()}${locale[1]}Url`;
    assert.match(SW, new RegExp(`import ${url} from '\\./quotes/quotes\\.${locale}\\.json\\?url'`),
      `sw.js must import the ${locale} quote pool as a ?url asset`);
    assert.match(SW, new RegExp(`registerContentLoader\\('${locale}', swQuotesLoader\\(${url}\\)\\)`),
      `sw.js must register a content loader for ${locale}`);
  }
});

test('sw.js no longer imports any per-locale content module', () => {
  assert.doesNotMatch(SW, /from '\.\/content\.[a-z]{2}\.js'/,
    'sw.js imports a content.??.js module again — that puts every guide in that language back ' +
    'inside the service worker. It needs only the quote pool: see scripts/build-sw-quotes.cjs.');
});

test('a failed quote load turns the daily quote off for that run instead of sending Persian', () => {
  assert.match(SW, /const quotesReady = profile\.locale \? await ensureContent\(profile\.locale\) : true;/);
  assert.match(SW, /\.\.\.\(quotesReady \? \{\} : \{ dailyQuote: false \}\)/);
});

// Guard 4. Walk the worker's static module graph and collect every name imported from the
// content dispatch modules. Anything beyond these three would read a field the worker never loads.
const ALLOWED_CONTENT_IMPORTS = new Set(['dailyQuotes', 'registerContentLoader', 'ensureContent']);
const CONTENT_DISPATCH = new Set(['src/content-core.js', 'src/content.jsx']);

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.normalize(path.join(path.dirname(fromFile), spec.split('?')[0]));
  for (const cand of [base, `${base}.js`, `${base}.jsx`]) {
    const abs = path.join(ROOT, cand);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return cand;
  }
  return null;
}

function contentImportsReachableFrom(entry) {
  const seen = new Set();
  const names = [];
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file) || !/\.(js|jsx)$/.test(file) || CONTENT_DISPATCH.has(file)) continue;
    seen.add(file);
    const ast = parse(read(file), { sourceType: 'module', plugins: ['jsx'] });
    for (const node of ast.program.body) {
      const isImport = node.type === 'ImportDeclaration';
      const isReexport = (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && node.source;
      if (!isImport && !isReexport) continue;
      const target = resolveImport(file, node.source.value);
      if (!target) continue;
      if (CONTENT_DISPATCH.has(target)) {
        if (node.type === 'ExportAllDeclaration') names.push(`* (from ${file})`);
        for (const s of node.specifiers || []) {
          names.push(s.type === 'ImportSpecifier' ? (s.imported.name || s.imported.value) : `${s.type} (from ${file})`);
        }
      }
      stack.push(target);
    }
  }
  return names;
}

test('the worker reaches no content getter except dailyQuotes', () => {
  const names = contentImportsReachableFrom('src/sw.js');
  assert.ok(names.includes('dailyQuotes'), 'expected notifications.js to import dailyQuotes — update this guard');
  const extra = names.filter(n => !ALLOWED_CONTENT_IMPORTS.has(n));
  assert.deepEqual(extra, [],
    `The service worker's graph now imports ${extra.join(', ')} from the content modules. The worker ` +
    'registers only { DAILY_QUOTES } per locale, so that getter would read undefined for every ' +
    'non-Persian user. Add the field to scripts/build-sw-quotes.cjs, or keep it out of the worker.');
});
