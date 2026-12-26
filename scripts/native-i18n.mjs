// Copies the PWA's message bundles into both native apps, and writes rendering vectors.
// The native apps cannot read src/ at runtime, so each ships a copy:
//   android-native/app/src/main/assets/i18n/<locale>.json
//   ios-native/Dashtan/Resources/i18n/<locale>.json
// Both are GENERATED from src/messages.fa.js (the source language) and src/messages/<locale>.json.
// Never edit them; edit the PWA bundle and run:  node scripts/native-i18n.mjs
// test/native-parity-golden.test.js fails npm test when any copy is stale.
// test/fixtures/native-parity/i18n-golden.json holds what the PWA's real t() renders for every
// placeholder key in every locale (digits, plural categories, fallback to Persian), so the native
// t() implementations (I18n.kt, I18n.swift) can be held to it.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { MESSAGES_FA } from '../src/messages.fa.js';
import { registerBundle, t } from '../src/i18n.js';
import { setLocale, getLocale } from '../src/locale-core.js';

const ROOT = new URL('..', import.meta.url);
export const LOCALES = ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];
export const TARGET_DIRS = ['android-native/app/src/main/assets/i18n', 'ios-native/Dashtan/Resources/i18n'];
export const GOLDEN = 'test/fixtures/native-parity/i18n-golden.json';
const COUNTS = [0, 1, 2, 3, 11, 100, 1000000];

export function bundles() {
  const out = { fa: MESSAGES_FA };
  for (const l of LOCALES.slice(1)) out[l] = JSON.parse(readFileSync(new URL(`src/messages/${l}.json`, ROOT), 'utf8'));
  return out;
}

const stable = obj => JSON.stringify(Object.fromEntries(Object.keys(obj).sort().map(k => [k, obj[k]]))) + '\n';

/** Every file this script owns, as {relativePath: contents}. */
export function buildFiles() {
  const b = bundles();
  const files = {};
  for (const dir of TARGET_DIRS) for (const l of LOCALES) files[`${dir}/${l}.json`] = stable(b[l]);

  for (const l of LOCALES.slice(1)) registerBundle(l, b[l]);
  const prev = getLocale();
  const placeholderKeys = Object.keys(MESSAGES_FA).filter(k => /\{\w+\}/.test(MESSAGES_FA[k]) && !/\.(zero|one|two|few|many|other)$/.test(k)).sort();
  const pluralBases = new Set(LOCALES.flatMap(l => Object.keys(b[l]).filter(k => /\.(zero|one|two|few|many)$/.test(k)).map(k => k.replace(/\.(zero|one|two|few|many)$/, ''))));
  const cases = [];
  try {
    for (const locale of LOCALES) {
      setLocale(locale);
      for (const key of placeholderKeys) {
        const names = [...new Set((MESSAGES_FA[key].match(/\{(\w+)\}/g) || []).map(s => s.slice(1, -1)))];
        const numeric = Object.fromEntries(names.map(n => [n, 12]));
        const text = Object.fromEntries(names.map(n => [n, 'ab3']));
        cases.push({ locale, key, values: numeric, expected: t(key, numeric) });
        if (locale === 'fa') cases.push({ locale, key, values: text, expected: t(key, text) });
        // Every count only where some bundle actually has plural forms; elsewhere one count is enough.
        if (names.includes('count') && pluralBases.has(key)) for (const c of COUNTS) {
          const v = { ...numeric, count: c };
          cases.push({ locale, key, values: v, expected: t(key, v) });
        }
      }
      cases.push({ locale, key: 'no.such.key.anywhere', values: {}, expected: t('no.such.key.anywhere', {}) });
    }
  } finally {
    setLocale(prev);
  }
  const plural = {};
  for (const l of LOCALES) {
    const rules = new Intl.PluralRules(l);
    plural[l] = Object.fromEntries([...Array.from({ length: 220 }, (_, i) => i), 1000, 1000000, 2000000].map(n => [n, rules.select(n)]));
  }
  files[GOLDEN] = JSON.stringify({ plural, cases }) + '\n';
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [rel, text] of Object.entries(buildFiles())) {
    const url = new URL(rel, ROOT);
    mkdirSync(new URL('.', url), { recursive: true });
    writeFileSync(url, text);
  }
  console.log('wrote native i18n bundles and', GOLDEN);
}
