// The PWA's icons, rendered from the same React components the web app draws, for the native apps.
//   iOS:     ios-native/Dashtan/Resources/Icons.xcassets/<name>.imageset/<name>.svg (vector, template)
//   Android: android-native/app/src/main/res/drawable/dicon_<name>.xml (VectorDrawable)
// currentColor becomes black and every asset is a TEMPLATE: the native UI tints it, exactly as the
// web inherits the text colour. Regenerate after any icon change:  node scripts/native-icons.mjs
// The SVG -> VectorDrawable step is scripts/svg-to-vector-drawable.mjs, with `svgpath` fetched into a
// temp folder on demand (NOT a dependency of this repo; pure JS, safe on any machine). The staleness vector in
// test/native-parity-golden.test.js only re-renders the SVGs (no network) and checks each Android
// file records the hash of the SVG it was converted from.
import { createHash } from 'node:crypto';
import esbuild from 'esbuild';

const ROOT = new URL('..', import.meta.url).pathname;
export const IOS_DIR = 'ios-native/Dashtan/Resources/Icons.xcassets';
export const ANDROID_DIR = 'android-native/app/src/main/res/drawable';

async function loadPwa() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import * as Icons from './src/icons.jsx';
    import { FlowDroplet, EnergyFace, MucusGlyph, SmellIcon, SexHeart, DISTURBANCES } from './src/components.jsx';
    import { SYMPTOMS, SYMPTOMS_PERIOD, SYMPTOMS_PMS, SYMPTOMS_POSTPERIOD } from './src/symptoms.jsx';
    import { HUB_TILES } from './src/games/GamesHub.jsx';
    globalThis.__ico = { HUB_TILES, React, renderToStaticMarkup, Icons, FlowDroplet, EnergyFace, MucusGlyph, SmellIcon, SexHeart, DISTURBANCES, SYMPTOM_LISTS: [SYMPTOMS, SYMPTOMS_PERIOD, SYMPTOMS_PMS, SYMPTOMS_POSTPERIOD] };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    // react-dom/server's node build requires builtins; an ESM data: module has no `require` of its own.
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.opus': 'dataurl', '.m4a': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__ico;
}

// "IcoSecPeriod" -> "sec_period"; asset names are lower snake case on both platforms.
// Exported so other generators name an icon the same way (native-catalogs.mjs's help screens).
export const iconAssetName = s => s.replace(/^Ico/, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
const snake = iconAssetName;

function normalise(svg) {
  return svg
    .replace(/currentColor/g, '#000000')
    // A cutout painted in the page background (IcoSecFluid's var(--ico-cutout, #fff)) cannot be
    // expressed in a one-colour template asset; it is dropped, so the overlap shows. Known loss.
    .replace(/fill:\s*var\(--ico-cutout[^)]*\)\)?/g, 'fill:none')
    // Hard-coded accents (IcoChat's #CC4429 ring) flatten into the template colour.
    .replace(/#CC4429/gi, '#000000')
    // CSS custom properties (an accent such as var(--signal)) have no native meaning; a template
    // asset is one colour anyway.
    .replace(/var\(--[a-z0-9-]+\)/g, '#000000')
    .replace(/ (aria-hidden|class|role)="[^"]*"/g, '')
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
}

/** {name: svgText} for every icon the native apps can draw. */
export async function renderSvgs() {
  const { HUB_TILES, React, renderToStaticMarkup: r, Icons, FlowDroplet, EnergyFace, MucusGlyph, SmellIcon, SexHeart, DISTURBANCES, SYMPTOM_LISTS } = await loadPwa();
  const h = React.createElement;
  const out = {};
  for (const [name, C] of Object.entries(Icons)) if (name.startsWith('Ico')) out[snake(name)] = normalise(r(h(C, { size: 24 })));
  for (let level = 1; level <= 4; level++) out[`flow_drop_${level}`] = normalise(r(h(FlowDroplet, { level })));
  for (let level = 1; level <= 5; level++) out[`energy_face_${level}`] = normalise(r(h(EnergyFace, { level })));
  for (const id of ['dry', 'moist', 'sticky', 'creamy', 'eggwhite']) out[`mucus_${id}`] = normalise(r(h(MucusGlyph, { id })));
  for (const id of ['fishy', 'yeasty_sweet', 'none']) out[`smell_${id}`] = normalise(r(h(SmellIcon, { id })));
  // The Rest hub's tiles have their own glyphs (src/games/hubTileIcons.jsx), stroke weights baked in per path.
  for (const { id, Icon } of HUB_TILES) out[`game_tile_${id}`] = normalise(r(h(Icon, { size: 24 })));
  out.sex_heart = normalise(r(h(SexHeart, { filled: false })));
  out.sex_heart_filled = normalise(r(h(SexHeart, { filled: true })));
  for (const { id, icon } of DISTURBANCES) out[`disturbance_${id}`] = normalise(r(h(Icons.I, { d: icon, size: 24 })));
  for (const list of SYMPTOM_LISTS) for (const { id, icon } of list) if (icon && !out[`symptom_${id}`]) out[`symptom_${id}`] = normalise(r(h(Icons.I, { d: icon, size: 24 })));
  return Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]]));
}

export const sha = text => createHash('sha256').update(text).digest('hex');
export const androidMarker = svg => `<!-- generated by scripts/native-icons.mjs from svg sha256 ${sha(svg)} -->`;

const contentsJson = name => JSON.stringify({
  images: [{ filename: `${name}.svg`, idiom: 'universal' }],
  info: { author: 'xcode', version: 1 },
  properties: { 'preserves-vector-representation': true, 'template-rendering-intent': 'template' },
}, null, 2) + '\n';

/** The iOS files (pure: no conversion step), as {relativePath: contents}. */
export async function buildIosFiles(svgs) {
  svgs = svgs || await renderSvgs();
  const files = { [`${IOS_DIR}/Contents.json`]: JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2) + '\n' };
  for (const [name, svg] of Object.entries(svgs)) {
    files[`${IOS_DIR}/${name}.imageset/${name}.svg`] = svg + '\n';
    files[`${IOS_DIR}/${name}.imageset/Contents.json`] = contentsJson(name);
  }
  return files;
}

export const SVGPATH = 'svgpath@2.6.0';

/** Android files, given the svgpath module: {relativePath: contents}. */
export const ANDROID_INDEX = 'android-native/app/src/main/java/com/dashtan/nativeapp/ui/DashtanIcons.kt';

/** A compile-checked name -> drawable map, so a missing icon is a build error, not a blank. */
export function androidIndex(svgs) {
  const rows = Object.keys(svgs).map(n => `        "${n}" to R.drawable.dicon_${n},`).join('\n');
  return `// GENERATED by scripts/native-icons.mjs — do not edit. One entry per icon the PWA draws.
package com.dashtan.nativeapp.ui

import com.dashtan.nativeapp.R

object DashtanIcons {
    val byName: Map<String, Int> = mapOf(
${rows}
    )
}
`;
}

export function buildAndroidFiles(svgs, svgpath, svgToVectorDrawable) {
  const files = { [ANDROID_INDEX]: androidIndex(svgs) };
  for (const [name, svg] of Object.entries(svgs)) {
    files[`${ANDROID_DIR}/dicon_${name}.xml`] = androidMarker(svg) + '\n' + svgToVectorDrawable(svg, svgpath);
  }
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { svgToVectorDrawable } = await import('./svg-to-vector-drawable.mjs');
  // svgpath is fetched into a throwaway folder: the PWA never needs it, so it stays out of package.json.
  const tmp = mkdtempSync(path.join(tmpdir(), 'dicons-'));
  execFileSync('npm', ['i', '--silent', '--no-audit', '--no-fund', '--prefix', tmp, SVGPATH], { stdio: 'inherit' });
  const svgpath = createRequire(path.join(tmp, 'x.js'))('svgpath');
  const svgs = await renderSvgs();
  const androidDir = path.join(ROOT, ANDROID_DIR);
  mkdirSync(androidDir, { recursive: true });
  for (const f of readdirSync(androidDir)) if (/^dicon_.*\.xml$/.test(f)) rmSync(path.join(androidDir, f));
  const iosDir = path.join(ROOT, IOS_DIR);
  rmSync(iosDir, { recursive: true, force: true });
  const files = { ...(await buildIosFiles(svgs)), ...buildAndroidFiles(svgs, svgpath, svgToVectorDrawable) };
  for (const [rel, text] of Object.entries(files)) {
    const p = path.join(ROOT, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text);
  }
  rmSync(tmp, { recursive: true, force: true });
  console.log(`wrote ${Object.keys(svgs).length} icons for iOS and Android`);
}
