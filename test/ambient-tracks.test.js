// Ambient track ids live in four places that nothing else ties together (2026-10-09, when 'piano'
// replaced 'drone'): each locale's AMBIENT_TRACKS, AmbientPlayer's FILE_TRACKS (recordings) or
// buildGraph (synth), engine.js's sanitizeGames whitelist, and the files on disk. A drifted id fails
// silently: the chip plays the wrong sound, or the last-used track is dropped on every load.
// Builtins only, so it runs under bare `node --test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const LOCALES = ['fa', 'en', 'ar', 'es', 'fr', 'ur', 'ps', 'hy'];
const SYNTH_ONLY = ['noise'];

const player = read('src/games/AmbientPlayer.jsx');
const fileTracksBlock = player.match(/const FILE_TRACKS = \{([\s\S]*?)\n\};/)[1];
const fileTrackIds = [...fileTracksBlock.matchAll(/^ {2}(\w+): \{$/gm)].map(m => m[1]);
// Every asset FILE_TRACKS points at, e.g. 'ambient-rain.webm'.
const referencedFiles = [...fileTracksBlock.matchAll(/new URL\('\.\/assets\/(ambient-[a-z]+\.(?:mp3|webm))', import\.meta\.url\)/g)].map(m => m[1]);
const whitelist = JSON.parse(read('src/engine.js').match(/const AMBIENT_TRACK_IDS=(\[[^\]]*\]);/)[1].replace(/'/g, '"'));

test('FILE_TRACKS is found and non-empty (guards the parsers below)', () => {
  assert.ok(fileTrackIds.length >= 1, 'FILE_TRACKS parse found no ids');
});

test('every locale lists the same ids, each playable and whitelisted', () => {
  const playable = [...fileTrackIds, ...SYNTH_ONLY].sort();
  for (const loc of LOCALES) {
    const src = read(`src/games/gamesContent.${loc}.js`);
    const block = src.match(/AMBIENT_TRACKS: \[([\s\S]*?)\]/)[1];
    const ids = [...block.matchAll(/id: '(\w+)'/g)].map(m => m[1]).sort();
    assert.deepEqual(ids, playable, `${loc}: AMBIENT_TRACKS ids differ from FILE_TRACKS + synth-only`);
  }
  assert.deepEqual([...whitelist].sort(), playable, 'sanitizeGames lastTrack whitelist out of sync');
});

test('every referenced recording exists and is served by the sw.js cache route', () => {
  const sw = read('src/sw.js');
  const routeSrc = sw.match(/\/\\\/assets\\\/ambient-[^\n]*?\$\/(?=\.test\(url\.pathname\))/);
  assert.ok(routeSrc, 'sw.js has no CacheFirst route for /assets/ambient-*');
  const route = new RegExp(routeSrc[0].slice(1, -1));
  for (const id of fileTrackIds) {
    assert.ok(referencedFiles.some(f => f.startsWith(`ambient-${id}.`)), `FILE_TRACKS.${id} has no source`);
  }
  for (const name of referencedFiles) {
    const file = `src/games/assets/${name}`;
    assert.ok(fs.statSync(path.join(ROOT, file)).size > 100_000, `${file} missing or truncated`);
    const [stem, ext] = name.split('.');
    assert.ok(route.test(`/assets/${stem}-AbC123_x.${ext}`), `sw.js route does not match the built ${name}`);
  }
});

test('no orphaned recordings ship in the assets folder', () => {
  const onDisk = fs.readdirSync(path.join(ROOT, 'src/games/assets')).filter(f => /^ambient-/.test(f)).sort();
  assert.deepEqual(onDisk, [...referencedFiles].sort());
});

test('recordings stay out of the precache manifest (they are fetched on first play)', () => {
  const globs = read('vite.config.js').match(/globPatterns: \[([^\]]*)\]/)[1];
  assert.ok(!/mp3|webm/.test(globs), 'audio added to globPatterns: megabytes at install for every user');
});
