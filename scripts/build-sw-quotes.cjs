#!/usr/bin/env node
/* Generates `src/quotes/quotes.<locale>.json` — the daily-quote pool of each non-Persian locale,
 * for the SERVICE WORKER only (2026-10-06).
 *
 * WHY THIS EXISTS. The background daily-quote push is the one thing in `sw.js` that reads a
 * per-locale CONTENT module, and it reads exactly one field of it: `DAILY_QUOTES`. Until this
 * change sw.js statically imported all six non-Persian `content.??.js` modules — every guide,
 * self-check and quote in six languages — and re-parsed them on every push and periodic sync, to
 * render one string. Static because an `import()` anywhere in the worker's graph is inlined by
 * vite-plugin-pwa's injectManifest build.
 *
 * WHY A PROJECTION AND NOT A SPLIT OF content.??.js. The punch-list item proposed moving each
 * content module's data into JSON behind a wrapper, the way messages.??.js was split. Rejected:
 * that moves clinically reviewed prose out from under its per-const review comments, for a worker
 * that needs none of it. A generated projection of the one field leaves every reviewed file
 * untouched. Same pattern as `build-sw-messages.cjs`.
 *
 * Persian is not projected: content-core.js imports CONTENT_FA statically as the fallback.
 *
 * Copy is moved VERBATIM. The JSON introduces no strings and changes no review status.
 *
 * Run:         node scripts/build-sw-quotes.cjs
 * Verified by: test/sw-quotes-subset.test.js (regenerates and diffs — the files cannot go stale).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = 'src/quotes';
const LOCALES = ['ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];

function outPath(locale) {
  return path.join(OUT_DIR, `quotes.${locale}.json`);
}

async function quotesFor(locale) {
  const mod = await import(path.join(ROOT, `src/content.${locale}.js`));
  const content = mod[`CONTENT_${locale.toUpperCase()}`];
  const quotes = content && content.DAILY_QUOTES;
  if (!Array.isArray(quotes) || quotes.length === 0 || !quotes.every(q => typeof q === 'string' && q)) {
    throw new Error(`content.${locale}.js: DAILY_QUOTES must be a non-empty array of strings`);
  }
  return quotes;
}

function render(locale, quotes) {
  return JSON.stringify({
    _generated: `by scripts/build-sw-quotes.cjs from src/content.${locale}.js — do not edit by hand`,
    DAILY_QUOTES: quotes,
  }, null, 1) + '\n';
}

/** Every generated file's path and expected text. Exported for the guard test. */
async function buildAll() {
  const files = {};
  for (const locale of LOCALES) files[outPath(locale)] = render(locale, await quotesFor(locale));
  return files;
}

async function main() {
  const files = await buildAll();
  fs.mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(ROOT, rel), text);
    process.stdout.write(`${rel}: ${(Buffer.byteLength(text, 'utf8') / 1024).toFixed(1)} kB\n`);
  }
}

module.exports = { buildAll, LOCALES, outPath };

if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
