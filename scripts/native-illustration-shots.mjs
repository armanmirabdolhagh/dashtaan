// Shared by the native illustration generators (native-wiki-illustrations.mjs,
// native-breastcheck-illustrations.mjs): load a slice of the PWA under node, open a Chromium page
// with the app's own CSS and fonts, and save an element of it as WebP in both native apps.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import esbuild from 'esbuild';

export const ROOT = new URL('..', import.meta.url).pathname;
export const THEMES = ['light', 'dark'];
const RTL = new Set(['fa', 'ar', 'ur', 'ps']);
/** Drawn at 2x: sharp enough for the labels, and half the bytes of 3x for the low-end phones this app is for. */
const SCALE = 2;
const WEBP_QUALITY = 0.92;

/** Bundles `entry` (JSX, resolved from the repo root) and runs it; it leaves its exports on a global. */
export async function loadPwaSlice(entry) {
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic', keepNames: true,
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
}

/** A Chromium page `width` CSS px wide (plus the body padding), at the export scale. Close it with `close()`. */
export async function openShooter(width, harnessName) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: width + 32, height: 900 }, deviceScaleFactor: SCALE });
  const harness = `${tmpdir()}/${harnessName}.html`;
  return {
    /** Loads `body` under the app's CSS and fonts, in `lang`'s direction and `theme`. `style` is extra CSS. */
    async load({ lang, theme, style, body }) {
      // A file page, not setContent: an about:blank page may not read the app's CSS and fonts from disk.
      writeFileSync(harness, `<!doctype html><html lang="${lang}" dir="${RTL.has(lang) ? 'rtl' : 'ltr'}" data-theme="${theme}"><head>
        <link rel="stylesheet" href="file://${ROOT}public/vendor/fonts.css"><link rel="stylesheet" href="file://${ROOT}src/index.css">
        <style>body{margin:0;padding:16px;background:var(--bg)} ${style}</style></head><body>${body}</body></html>`);
      await page.goto(`file://${harness}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
    },
    /** Screenshots `selector` and writes it as `<file>.webp` under each of `dirs` (repo-relative). */
    async save(selector, dirs, file) {
      const png = await page.locator(selector).screenshot({ omitBackground: false });
      const webp = await page.evaluate(async ({ b64, q }) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', q).split(',')[1];
      }, { b64: png.toString('base64'), q: WEBP_QUALITY });
      const bytes = Buffer.from(webp, 'base64');
      for (const dir of dirs) { mkdirSync(ROOT + dir, { recursive: true }); writeFileSync(`${ROOT}${dir}/${file}.webp`, bytes); }
    },
    close: () => browser.close(),
  };
}
