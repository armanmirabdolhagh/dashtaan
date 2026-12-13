// Website-only wiki articles never reach the apps.
//
// The website's wiki index (website/<locale>/wiki.html) links every article, and
// scripts/extract-wiki.cjs builds the app's wiki from those links. An article that belongs on the
// website only is listed in that script's WEBSITE_ONLY set. This test is the rule that keeps it out:
//   1. the set exists and is non-empty (so a refactor cannot silently drop the filter),
//   2. the extractor actually applies it to the ids it reads from the index,
//   3. no listed id appears in any app's wiki data: the PWA (src/wiki), Android and iOS.
// To make another article website-only, add its id (the part after "wiki-") to WEBSITE_ONLY.
// Uses only node builtins, so it also runs under a bare `node --test`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const EXTRACTOR = path.join(ROOT, 'scripts', 'extract-wiki.cjs');
const APP_WIKI_DIRS = [
  'src/wiki',
  'android-native/app/src/main/assets/content',
  'ios-native/Dashtan/Resources/content',
];

function websiteOnlyIds(source) {
  const m = /const WEBSITE_ONLY = new Set\(\[([^\]]*)\]\)/.exec(source);
  assert.ok(m, 'scripts/extract-wiki.cjs must declare `const WEBSITE_ONLY = new Set([...])`');
  return [...m[1].matchAll(/'([a-z-]+)'/g)].map(x => x[1]);
}

function appWikiFiles() {
  const files = [];
  for (const rel of APP_WIKI_DIRS) {
    const dir = path.join(ROOT, rel);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (/^wiki/.test(name) && /\.(js|jsx|json)$/.test(name)) files.push(path.join(dir, name));
    }
  }
  return files;
}

// Exported so the negative control below can run the same check on planted content.
function findLeaks(ids, files) {
  const leaks = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    for (const id of ids) if (text.includes(id)) leaks.push(`${path.relative(ROOT, f)}: ${id}`);
  }
  return leaks;
}

const source = fs.readFileSync(EXTRACTOR, 'utf8');
const ids = websiteOnlyIds(source);

test('website-only: the extractor declares a non-empty WEBSITE_ONLY set', () => {
  assert.ok(ids.length > 0, 'WEBSITE_ONLY is empty');
  assert.ok(ids.includes('period-tracker-apps'), 'period-tracker-apps must stay website-only');
});

test('website-only: the extractor filters index ids through WEBSITE_ONLY', () => {
  assert.match(source, /\.filter\(id => !WEBSITE_ONLY\.has\(id\)\)/,
    'readIndexGroups must drop WEBSITE_ONLY ids from the ids it reads from wiki.html');
});

test('website-only: no listed article appears in any app wiki data', () => {
  const files = appWikiFiles();
  assert.ok(files.some(f => f.includes(path.join('src', 'wiki'))), 'found no PWA wiki files to check');
  assert.deepStrictEqual(findLeaks(ids, files), []);
});

test('website-only: the leak check fails on planted content (negative control)', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wiki-leak-'));
  const planted = path.join(dir, 'wiki.fa.js');
  fs.writeFileSync(planted, `export const X = [{ id: '${ids[0]}' }];`);
  try {
    assert.strictEqual(findLeaks(ids, [planted]).length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
