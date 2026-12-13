// The Rest tab's content and media for the native apps: breathing patterns, yoga poses, grounding
// steps, ambient tracks and the Care organisations per locale (src/games/gamesContent.*.js, with
// gamesContent.jsx's ORG_LINKS resolved exactly as careOrgs() resolves them), the five pose images
// and the three ambient recordings (public domain; docs/AMBIENT_AUDIO_SOURCES.md). The noise track
// is synthesized natively (softNoise), as in the PWA.
//   node scripts/native-games.mjs        (test/native-parity-golden.test.js catches a stale copy)
import { readFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { LOCALES } from './native-i18n.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
export const CONTENT_DIRS = ['android-native/app/src/main/assets/content', 'ios-native/Dashtan/Resources/content'];
export const POSES = ['child', 'catcow', 'supinetwist', 'reclinebound', 'legsupwall'];
export const TRACKS = ['rain', 'waves', 'piano'];
/** [source in src/games/assets, Android res path, iOS resource path] */
export const MEDIA = [
  ...POSES.map(p => [`pose-${p}.webp`, `android-native/app/src/main/res/drawable-nodpi/pose_${p}.webp`, `ios-native/Dashtan/Resources/games/pose-${p}.webp`]),
  ...TRACKS.map(t => [`ambient-${t}.mp3`, `android-native/app/src/main/res/raw/ambient_${t}.mp3`, `ios-native/Dashtan/Resources/games/ambient-${t}.mp3`]),
];

async function loadContent() {
  const entry = `
    import { breathPatterns, yogaPoses, groundingSteps, ambientTracks, careOrgs } from './src/games/gamesContent.jsx';
    import { setLocale } from './src/format.js';
    globalThis.__games = { breathPatterns, yogaPoses, groundingSteps, ambientTracks, careOrgs, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.webp': 'empty', '.mp3': 'empty', '.webm': 'empty' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__games;
}

export async function buildFiles() {
  const g = await loadContent();
  const files = {};
  for (const l of LOCALES) {
    g.setLocale(l);
    const text = JSON.stringify({
      breathPatterns: g.breathPatterns(),
      // Object.entries order, which is what the PWA's toggle shows ('478' sorts first in JS); Swift dictionaries keep no order.
      breathOrder: Object.keys(g.breathPatterns()),
      yogaPoses: g.yogaPoses().map(({ id, label, cue, holdSec, note }) => ({ id, label, cue, holdSec, note: note ?? null })),
      groundingSteps: g.groundingSteps(),
      ambientTracks: g.ambientTracks(),
      careOrgs: g.careOrgs(),
    }) + '\n';
    for (const dir of CONTENT_DIRS) files[`${dir}/games.${l}.json`] = text;
  }
  g.setLocale('fa');
  return files;
}

/** Binary media: Buffer per destination path. */
export function mediaFiles() {
  const out = {};
  for (const [src, android, ios] of MEDIA) {
    const bytes = readFileSync(`${ROOT}src/games/assets/${src}`);
    out[android] = bytes; out[ios] = bytes;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync, mkdirSync } = await import('node:fs');
  const write = (rel, data) => { const url = new URL(rel, `file://${ROOT}`); mkdirSync(new URL('.', url), { recursive: true }); writeFileSync(url, data); };
  for (const [rel, text] of Object.entries(await buildFiles())) write(rel, text);
  for (const [rel, bytes] of Object.entries(mediaFiles())) write(rel, bytes);
  console.log('wrote native games content + media');
}
