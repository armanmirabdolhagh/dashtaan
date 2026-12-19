// The app icon choice (Settings › «آیکون برنامه», 2026-12-18): the mascot's face is the default, the
// «د» a choice (src/appIcon.js). A web app cannot change an icon already on the home screen; what the
// choice changes is the icon links the page offers. These vectors pin that every link names a real
// file, that the head index.html ships IS the mascot's, and that the choice survives a wipe.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = join(__dirname, '..');
const read = p => readFileSync(join(ROOT, p), 'utf8');
let M;
const load = async () => (M ??= await import('../src/appIcon.js'));

function page(stored) {
  const dom = new JSDOM(read('index.html'), { url: 'http://localhost/' });
  if (stored) dom.window.localStorage.setItem('dashtan_app_icon', stored);
  globalThis.localStorage = dom.window.localStorage;
  return dom.window.document;
}
const head = doc => ({
  manifest: doc.querySelector('link[rel="manifest"]').getAttribute('href'),
  appleTouch: doc.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'),
  favicon: doc.querySelector('link[rel="icon"]').getAttribute('href'),
  faviconType: doc.querySelector('link[rel="icon"]').getAttribute('type'),
});

test('index.html ships the mascot\'s links, so the default needs no script', async () => {
  const { APP_ICON_LINKS } = await load();
  assert.deepEqual(head(page()), APP_ICON_LINKS.mascot);
});

test('every file each choice names exists, including each manifest\'s icons', async () => {
  const { APP_ICONS, APP_ICON_LINKS } = await load();
  assert.deepEqual([...APP_ICONS], ['mascot', 'letter']);
  for (const id of APP_ICONS) {
    const l = APP_ICON_LINKS[id];
    for (const f of [l.manifest, l.appleTouch, l.favicon]) assert.ok(existsSync(join(ROOT, 'public', f)), `${id}: ${f} missing`);
    for (const icon of JSON.parse(read(`public${l.manifest}`)).icons) assert.ok(existsSync(join(ROOT, 'public', icon.src)), `${l.manifest}: ${icon.src} missing`);
  }
  // The two manifests differ in their icons and nothing else.
  const a = JSON.parse(read('public/manifest.json')); const b = JSON.parse(read('public/manifest-letter.json'));
  assert.deepEqual({ ...a, icons: null }, { ...b, icons: null });
  assert.notDeepEqual(a.icons, b.icons);
});

test('a stored «د» choice swaps the head; switching back restores the mascot; junk reads as the mascot', async () => {
  const { applyAppIcon, setAppIcon, readAppIcon, APP_ICON_LINKS } = await load();
  let doc = page('letter');
  assert.equal(readAppIcon(), 'letter');
  applyAppIcon(undefined, doc);
  assert.deepEqual(head(doc), APP_ICON_LINKS.letter);

  globalThis.document = doc;
  try {
    assert.equal(setAppIcon('mascot'), 'mascot');
    assert.deepEqual(head(doc), APP_ICON_LINKS.mascot);
    assert.equal(localStorage.getItem('dashtan_app_icon'), null);
    assert.equal(setAppIcon('letter'), 'letter');
    assert.deepEqual(head(doc), APP_ICON_LINKS.letter);
    assert.equal(setAppIcon('disguised'), 'mascot', 'the web has no disguised icon');
  } finally { delete globalThis.document; }

  doc = page('something-else');
  assert.equal(readAppIcon(), 'mascot');
});

test('the choice survives a wipe: storage.js clear() never touches its key', () => {
  const src = read('src/storage.js');
  const clear = src.slice(src.indexOf('async clear(){'), src.indexOf('async clear(){') + 900);
  assert.match(clear, /startsWith\(MIRROR_PREFIX\)\|\|k\.startsWith\(REV_PREFIX\)/);
  const { MIRROR_PREFIX, REV_PREFIX } = Object.fromEntries(
    [...src.matchAll(/const (MIRROR_PREFIX|REV_PREFIX)\s*=\s*'([^']+)'/g)].map(m => [m[1], m[2]]));
  assert.ok(MIRROR_PREFIX && REV_PREFIX, 'prefix constants not found');
  assert.ok(!'dashtan_app_icon'.startsWith(MIRROR_PREFIX) && !'dashtan_app_icon'.startsWith(REV_PREFIX));
});

test('main.jsx applies the choice before rendering', () => {
  const src = read('src/main.jsx');
  assert.ok(src.indexOf('applyAppIcon();') > 0 && src.indexOf('applyAppIcon();') < src.indexOf('ReactDOM.createRoot('));
});
