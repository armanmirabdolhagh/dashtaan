// Brand assets (2026-09-26, the د mark). Three things here fail silently if they drift:
// the boot splash is painted twice — static index.html, then React's App.jsx while IndexedDB
// loads — so two copies of the mark can disagree and the logo visibly jumps at mount; an icon
// path that names a file public/ does not have is a broken icon, not an error; and a
// notification badge without an alpha channel renders as a solid white square on Android,
// because the badge is used as a mask.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const PNG_COLOR_TYPE_OFFSET = 25;
const PNG_ALPHA_COLOR_TYPES = new Set([4, 6]); // grey+alpha, RGBA

function bootLogo(source, classAttr) {
  const svg = source.match(new RegExp(`<svg ${classAttr}="boot-logo"[^>]*>([\\s\\S]*?)</svg>`));
  assert.ok(svg, `no boot-logo svg found via ${classAttr}`);
  const d = svg[1].match(/<path d="([^"]+)"/)?.[1];
  const circle = svg[1].match(/<circle ([^/]+)\/>/)?.[1];
  return { viewBox: svg[0].match(/viewBox="([^"]+)"/)?.[1], d, circle };
}

// The React splash moved from App.jsx to src/BootSplash.jsx on 2026-11-17 (Root.jsx draws it too).
test('the boot splash mark is identical in index.html and BootSplash.jsx', () => {
  const html = bootLogo(read('index.html'), 'class');
  const jsx = bootLogo(read('src/BootSplash.jsx'), 'className');
  assert.ok(html.d && html.circle, 'index.html boot-logo is missing its path or dot');
  assert.deepEqual(jsx, html);
});

test('every icon the app references exists in public/', () => {
  const manifest = JSON.parse(read('public/manifest.json'));
  const referenced = new Set(manifest.icons.map((icon) => icon.src));
  for (const m of read('index.html').matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)) referenced.add(m[1]);
  for (const file of ['src/sw.js', 'src/notifications.js']) {
    for (const m of read(file).matchAll(/\b(?:icon|badge): '([^']+)'/g)) referenced.add(m[1]);
  }
  assert.ok(referenced.size >= 4, `expected the manifest, favicon and notification icons, found ${[...referenced]}`);
  for (const src of referenced) assert.ok(existsSync(join(ROOT, 'public', src)), `${src} is referenced but missing from public/`);
});

test('the notification badge is a transparent silhouette, not an opaque tile', () => {
  const badges = new Set();
  for (const file of ['src/sw.js', 'src/notifications.js']) {
    for (const m of read(file).matchAll(/\bbadge: '([^']+)'/g)) badges.add(m[1]);
  }
  assert.ok(badges.size > 0, 'no badge reference found — the anchor regex no longer matches');
  for (const src of badges) {
    const colorType = readFileSync(join(ROOT, 'public', src))[PNG_COLOR_TYPE_OFFSET];
    assert.ok(PNG_ALPHA_COLOR_TYPES.has(colorType), `${src} has no alpha channel (PNG colour type ${colorType})`);
  }
});
