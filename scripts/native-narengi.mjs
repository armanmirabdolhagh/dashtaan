// Narengi, the Calendar's mascot, rendered from the PWA's own drawings for the native apps.
//   iOS:     ios-native/Dashtan/Resources/Narengi.xcassets/<name>.imageset/<name>.svg (vector, ORIGINAL colours)
//   Android: android-native/app/src/main/res/drawable/<name>.xml (VectorDrawable)
// Both name an asset narengi_<theme>_<look id in snake case>, one per (theme, look).
// iOS: EVERY drawing the PWA ships, as Android (2026-12-04, the iOS parity audit batch A: the tap sequence and
// the blink need the seated, deadpan and blink drawings), plus Core/NarengiLooks.swift: looks.js's tables
// and narengi.js's timing constants, which its port of narengi.js (NotificationsAndWidgets.swift) and its
// mascot (UI/NarengiMascot.swift) read. Until 2026-11-29 iOS got one asset per state x variant and no
// tables, so it had no occasion looks and a hand-typed decoy table; until 2026-12-04 only the looks a
// day can open on (looks.js precachedLookIds()), since it drew no motion.
// Android: EVERY drawing the PWA ships (looks.js allLookIds(): the daily, occasion, blink and
// tap-sequence looks). Android also gets core/NarengiLooks.kt, the looks.js tables and narengi.js's
// timing constants, which its port of narengi.js (core/Narengi.kt) reads, so the sequence, the blink
// and the occasions match the PWA's.
// Each look is the drawing src/character/looks.js names, drawn by
// CharacterFigure.jsx's CharacterPaths. The web colours its three parts through index.css classes
// (.narengi-fill, -blush, -ink); a native asset has no stylesheet, so this script reads those rules
// out of index.css and writes them onto the shapes as presentation attributes, once per theme.
// Both carry the tap sequence, the log reaction, the blink and the idle loop (Android
// ui/NarengiMascot.kt; iOS UI/NarengiMascot.swift since 2026-12-04).
// Known loss, cosmetic: paint-order (VectorDrawable has none), so the dark-mode outline also draws
// its inner half over the silhouette's edge, under the ink.
// The look tables are generated too (iOS: NarengiLooks.swift; Android: NarengiLooks.kt):
// the native state machines kept their own hand-typed counts until 2026-11-23, those had drifted from
// the PWA's, and on some days the native mascot drew nothing.
// Regenerate after any change to looks.js, the drawings, narengi.js or the .narengi-* rules:
//   node scripts/native-narengi.mjs     (also part of `npm run native:regen`)
import { readFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { sha } from './native-icons.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
export const IOS_DIR = 'ios-native/Dashtan/Resources/Narengi.xcassets';
export const ANDROID_DIR = 'android-native/app/src/main/res/drawable';
export const ANDROID_INDEX = 'android-native/app/src/main/java/com/dashtan/nativeapp/ui/NarengiAssets.kt';
export const IOS_INDEX = 'ios-native/Dashtan/UI/NarengiAssets.swift';
export const ANDROID_LOOKS = 'android-native/app/src/main/java/com/dashtan/nativeapp/core/NarengiLooks.kt';
export const IOS_LOOKS = 'ios-native/Dashtan/Core/NarengiLooks.swift';

// The palette values index.css gives these custom properties in each theme (:root / [data-theme="dark"]).
const THEMES = {
  light: { '--narengi-outline': '#FFFFFF' }, // = --bg: invisible on the page
  dark: { '--narengi-outline': '#9DA1A6' },  // = --text-dim
};

/** {className: {prop: value}} for every `.narengi-*` rule in index.css (later rules win, as in CSS). */
export function narengiRules(css) {
  const rules = {};
  for (const m of css.matchAll(/^((?:\.narengi-[a-z-]+,?)+)\{([^}]*)\}/gm)) {
    const decls = Object.fromEntries(m[2].split(';').map(d => d.split(':').map(s => s.trim())).filter(([k, v]) => k && v));
    for (const sel of m[1].split(',')) rules[sel.slice(1)] = { ...(rules[sel.slice(1)] || {}), ...decls };
  }
  return rules;
}

async function loadMascot() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { CharacterPaths } from './src/CharacterFigure.jsx';
    import * as narengi from './src/narengi.js';
    import * as looks from './src/character/looks.js';
    import { ART_LOADERS, ART_VIEWBOX, ART_WIDTH, ART_HEIGHT } from './src/character/artIndex.js';
    globalThis.__nr = { React, renderToStaticMarkup, CharacterPaths, narengi, looks, ART_LOADERS, ART_VIEWBOX, ART_WIDTH, ART_HEIGHT };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__nr;
}

/** One asset per look id ('hold-open-lantern' -> narengi_light_hold_open_lantern), on both platforms. */
export const lookAssetName = (theme, look) => `narengi_${theme}_${look.replace(/-/g, '_')}`;

// The native size: as tall as the PWA draws her (index.css .narengi height), width from the frame.
export const NATIVE_HEIGHT_DP = 112;

/** The rendered <svg> with every class resolved to presentation attributes for `theme`. */
export function resolveSvg(markup, rules, theme, { viewBox, width, height }) {
  const vars = THEMES[theme];
  const svg = markup.slice(markup.indexOf('<svg'), markup.lastIndexOf('</svg>') + 6);
  const value = v => v.replace(/var\((--[a-z-]+)\)/g, (_, k) => {
    if (!vars[k]) throw new Error(`native-narengi: no ${theme} value for ${k}`);
    return vars[k];
  });
  return svg
    .replace(/<svg [^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}">`)
    .replace(/ class="([^"]*)"/g, (_, cls) => {
      const decls = cls.split(/\s+/).filter(c => rules[c]).reduce((acc, c) => ({ ...acc, ...rules[c] }), {});
      return Object.entries(decls).map(([k, v]) => ` ${k}="${value(v)}"`).join('');
    })
    // Animation-only attributes have no native meaning.
    .replace(/ (style|data-[a-z]+)="[^"]*"/g, '');
}

// One look as a resolved <svg> for `theme`.
async function lookRenderer() {
  const nr = await loadMascot();
  const rules = narengiRules(readFileSync(new URL('../src/index.css', import.meta.url), 'utf8'));
  const size = { viewBox: nr.ART_VIEWBOX, height: NATIVE_HEIGHT_DP, width: Math.round(NATIVE_HEIGHT_DP * nr.ART_WIDTH / nr.ART_HEIGHT) };
  const render = async (theme, look) => {
    const art = (await nr.ART_LOADERS[look]()).default;
    const markup = nr.renderToStaticMarkup(nr.React.createElement('svg', { className: 'narengi', viewBox: nr.ART_VIEWBOX },
      nr.React.createElement(nr.CharacterPaths, { art })));
    return resolveSvg(markup, rules, theme, size);
  };
  return { nr, render };
}
const sortedByKey = out => Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]]));

/** iOS: {name: svgText} for every theme × look the PWA ships (looks.js allLookIds()), as Android: the tap
 *  sequence and the blink draw the seated, deadpan and blink looks (2026-12-04). */
export async function renderSvgs() {
  return renderLookSvgs();
}

/** Android: {name: svgText} for every theme × look the PWA ships (looks.js allLookIds()). */
export async function renderLookSvgs() {
  const { nr, render } = await lookRenderer();
  const out = {};
  for (const theme of Object.keys(THEMES)) {
    for (const look of nr.looks.allLookIds()) out[lookAssetName(theme, look)] = await render(theme, look);
  }
  return sortedByKey(out);
}

const kStr = s => JSON.stringify(s); // ids are [a-zA-Z0-9-]: a JSON string is a Kotlin string

/** core/NarengiLooks.kt: looks.js's tables and narengi.js's exported constants, for core/Narengi.kt. */
export async function androidLooks() {
  const { narengi: n, looks: l } = await loadMascot();
  const map = (entries, fn) => entries.map(([k, v]) => `        ${kStr(k)} to ${fn(v)},`).join('\n');
  const list = xs => `listOf(${xs.map(kStr).join(', ')})`;
  return `// GENERATED by scripts/native-narengi.mjs from src/character/looks.js and src/narengi.js — do not edit.
// Pure (no Android imports): core/Narengi.kt, the port of narengi.js, reads these, so a new look, a
// changed tap drawing or a new occasion reaches Android with \`node scripts/native-narengi.mjs\`.
package com.dashtan.nativeapp.core

object NarengiLooks {
    /** What tap 3 (sit) and tap 4 (deadpan) turn a look into; null = already seated (looks.js TAP_LOOKS). */
    data class Tap(val sit: String, val deadpan: String?)

    /** A date-only look (looks.js OCCASIONS): \`day\` by day, \`evening\` in the evening and at night. */
    data class Occasion(val jalaliMonth: Int, val jalaliDay: Int, val day: String, val evening: String)

    /** Each state's looks, in order: Narengi.variant picks by index (looks.js DAILY_LOOKS). */
    val dailyLooks: Map<String, List<String>> = linkedMapOf(
${map(Object.entries(l.DAILY_LOOKS), list)}
    )

    val tapLooks: Map<String, Tap?> = linkedMapOf(
${map(Object.entries(l.TAP_LOOKS), t => (t ? `Tap(${kStr(t.sit)}, ${t.deadpan ? kStr(t.deadpan) : 'null'})` : 'null'))}
    )

    val blinkLooks: Map<String, String> = linkedMapOf(
${map(Object.entries(l.BLINK_LOOKS), kStr)}
    )

    val occasions: Map<String, Occasion> = linkedMapOf(
${map(Object.entries(l.OCCASIONS), o => `Occasion(${o.jalali[0]}, ${o.jalali[1]}, ${kStr(o.day)}, ${kStr(o.evening)})`)}
    )

    /** The last n looks of a state never drawn under decoy (narengi.js NARENGI_DECOY_HIDDEN). */
    val decoyHidden: Map<String, Int> = linkedMapOf(
${map(Object.entries(n.NARENGI_DECOY_HIDDEN), String)}
    )

    /** Every drawing Android ships (looks.js allLookIds()): ui/NarengiAssets.kt has one per theme. */
    val allLooks: List<String> = ${list(l.allLookIds())}

    // narengi.js: the tap sequence and the blink.
    val REACTIONS: List<String> = ${list(n.NARENGI_REACTIONS)}
    const val NIGHT_TAP_REACTION = ${kStr(n.NIGHT_TAP_REACTION)}
    const val SEATED_TAP_REACTION = ${kStr(n.SEATED_TAP_REACTION)}
    const val TAP_RUN_GAP_MS = ${n.TAP_RUN_GAP_MS}L
    const val SIT_HOLD_MS = ${n.SIT_HOLD_MS}L
    const val DEADPAN_HOLD_MS = ${n.DEADPAN_HOLD_MS}L
    const val BLINK_EVERY_MS = ${n.BLINK_EVERY_MS}L
    const val BLINK_MS = ${n.BLINK_MS}L
}
`;
}

const sStr = kStr; // and a Swift string

/** Core/NarengiLooks.swift: looks.js's tables and narengi.js's timing, for NotificationsAndWidgets.swift and the mascot. */
export async function iosLooks() {
  const { narengi: n, looks: l } = await loadMascot();
  const map = (entries, fn) => entries.map(([k, v]) => `        ${sStr(k)}: ${fn(v)},`).join('\n');
  const list = xs => `[${xs.map(sStr).join(', ')}]`;
  return `// GENERATED by scripts/native-narengi.mjs from src/character/looks.js and src/narengi.js — do not edit.
// Pure (Foundation only): NotificationsAndWidgets.swift, the port of narengi.js, and UI/NarengiMascot.swift read
// these, so a new look, a changed tap drawing or a new occasion reaches iOS with \`node scripts/native-narengi.mjs\`.
public enum NarengiLooks {
    /// What tap 3 (sit) and tap 4 (deadpan) turn a look into; nil = already seated (looks.js TAP_LOOKS).
    public struct Tap: Equatable, Sendable {
        public let sit: String
        public let deadpan: String?
    }

    /// A date-only look (looks.js OCCASIONS): \`day\` by day, \`evening\` in the evening and at night.
    public struct Occasion: Equatable, Sendable {
        public let jalaliMonth: Int
        public let jalaliDay: Int
        public let day: String
        public let evening: String
    }

    /// Each state's looks, in order: computeNarengiVariant picks by index (looks.js DAILY_LOOKS).
    public static let dailyLooks: [String: [String]] = [
${map(Object.entries(l.DAILY_LOOKS), list)}
    ]

    public static let occasions: [String: Occasion] = [
${map(Object.entries(l.OCCASIONS), o => `Occasion(jalaliMonth: ${o.jalali[0]}, jalaliDay: ${o.jalali[1]}, day: ${sStr(o.day)}, evening: ${sStr(o.evening)})`)}
    ]

    /// The last n looks of a state never drawn under decoy (narengi.js NARENGI_DECOY_HIDDEN).
    public static let decoyHidden: [String: Int] = [
${map(Object.entries(n.NARENGI_DECOY_HIDDEN), String)}
    ]

    /// Every look's tap drawings; a look with an Optional.none value is already seated.
    public static let tapLooks: [String: Tap?] = [
${map(Object.entries(l.TAP_LOOKS), t => (t ? `Tap(sit: ${sStr(t.sit)}, deadpan: ${t.deadpan ? sStr(t.deadpan) : 'nil'})` : 'Optional<Tap>.none'))}
    ]

    /// A look's blink frame, for the looks that have one (looks.js BLINK_LOOKS).
    public static let blinkLooks: [String: String] = [
${map(Object.entries(l.BLINK_LOOKS), sStr)}
    ]

    /// Every drawing iOS ships (looks.js allLookIds()): the asset catalog has one per theme.
    public static let allLooks: [String] = ${list(l.allLookIds())}

    // narengi.js: the tap sequence and the blink.
    public static let REACTIONS: [String] = ${list(n.NARENGI_REACTIONS)}
    public static let NIGHT_TAP_REACTION = ${sStr(n.NIGHT_TAP_REACTION)}
    public static let SEATED_TAP_REACTION = ${sStr(n.SEATED_TAP_REACTION)}
    public static let TAP_RUN_GAP_MS = ${n.TAP_RUN_GAP_MS}
    public static let SIT_HOLD_MS = ${n.SIT_HOLD_MS}
    public static let DEADPAN_HOLD_MS = ${n.DEADPAN_HOLD_MS}
    public static let BLINK_EVERY_MS = ${n.BLINK_EVERY_MS}
    public static let BLINK_MS = ${n.BLINK_MS}
}
`;
}

const marker = svg => `<!-- generated by scripts/native-narengi.mjs from svg sha256 ${sha(svg)} -->`;

const contentsJson = name => JSON.stringify({
  images: [{ filename: `${name}.svg`, idiom: 'universal' }],
  info: { author: 'xcode', version: 1 },
  properties: { 'preserves-vector-representation': true, 'template-rendering-intent': 'original' },
}, null, 2) + '\n';

function names(svgs) { return Object.keys(svgs); }

const aspectOf = svgs => {
  const svg = Object.values(svgs)[0];
  const [w, h] = ['width', 'height'].map(k => Number(new RegExp(` ${k}="([\\d.]+)"`).exec(svg)[1]));
  return (w / h).toFixed(4);
};

export function iosIndex(svgs) {
  return `// GENERATED by scripts/native-narengi.mjs — do not edit.
// Every Narengi look the asset catalog carries (narengi_<theme>_<look id, snake case>). Which look to
// draw when: Core/NarengiLooks.swift and NotificationsAndWidgets.narengiDisplay.
enum NarengiAssets {
    static let names: Set<String> = [
${names(svgs).map(n => `        "${n}",`).join('\n')}
    ]

    /// The asset name for \`look\` (a NarengiLooks id) in \`theme\` ("light" | "dark"), or nil.
    static func name(theme: String, look: String) -> String? {
        let name = "narengi_\\(theme)_\\(look.replacingOccurrences(of: "-", with: "_"))"
        return names.contains(name) ? name : nil
    }

    /// Width / height of every look (they share one frame).
    static let aspect: Double = ${aspectOf(svgs)}
}
`;
}

export function androidIndex(lookSvgs) {
  return `// GENERATED by scripts/native-narengi.mjs — do not edit.
// A compile-checked name -> drawable map (narengi_<theme>_<look id, snake case>), so a missing look is
// a build error, not a blank. Which look to draw when: core/NarengiLooks.kt and core/Narengi.kt.
package com.dashtan.nativeapp.ui

import com.dashtan.nativeapp.R

object NarengiAssets {
    val byName: Map<String, Int> = mapOf(
${names(lookSvgs).map(n => `        "${n}" to R.drawable.${n},`).join('\n')}
    )

    /** The drawable for \`look\` (a NarengiLooks id) in \`theme\` ("light" | "dark"), or null. */
    fun drawableFor(theme: String, look: String): Int? = byName["narengi_\${theme}_\${look.replace('-', '_')}"]

    /** Width / height of every look (they share one frame). */
    const val ASPECT: Float = ${aspectOf(lookSvgs)}f
}
`;
}

export async function buildIosFiles(svgs) {
  const files = { [`${IOS_DIR}/Contents.json`]: JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2) + '\n', [IOS_INDEX]: iosIndex(svgs), [IOS_LOOKS]: await iosLooks() };
  for (const [name, svg] of Object.entries(svgs)) {
    files[`${IOS_DIR}/${name}.imageset/${name}.svg`] = svg + '\n';
    files[`${IOS_DIR}/${name}.imageset/Contents.json`] = contentsJson(name);
  }
  return files;
}

export async function buildAndroidFiles(lookSvgs, svgpath, svgToColorVectorDrawable) {
  const files = { [ANDROID_INDEX]: androidIndex(lookSvgs), [ANDROID_LOOKS]: await androidLooks() };
  for (const [name, svg] of Object.entries(lookSvgs)) files[`${ANDROID_DIR}/${name}.xml`] = marker(svg) + '\n' + svgToColorVectorDrawable(svg, svgpath);
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { svgToColorVectorDrawable } = await import('./svg-to-vector-drawable.mjs');
  const { SVGPATH } = await import('./native-icons.mjs');
  const tmp = mkdtempSync(path.join(tmpdir(), 'narengi-'));
  execFileSync('npm', ['i', '--silent', '--no-audit', '--no-fund', '--prefix', tmp, SVGPATH], { stdio: 'inherit' });
  const svgpath = createRequire(path.join(tmp, 'x.js'))('svgpath');
  const svgs = await renderSvgs();
  const lookSvgs = await renderLookSvgs();
  const androidDir = path.join(ROOT, ANDROID_DIR);
  mkdirSync(androidDir, { recursive: true });
  for (const f of readdirSync(androidDir)) if (/^narengi_.*\.xml$/.test(f)) rmSync(path.join(androidDir, f));
  rmSync(path.join(ROOT, IOS_DIR), { recursive: true, force: true });
  const files = { ...(await buildIosFiles(svgs)), ...(await buildAndroidFiles(lookSvgs, svgpath, svgToColorVectorDrawable)) };
  for (const [rel, text] of Object.entries(files)) {
    const p = path.join(ROOT, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text);
  }
  rmSync(tmp, { recursive: true, force: true });
  console.log(`wrote ${Object.keys(svgs).length} Narengi assets for iOS and ${Object.keys(lookSvgs).length} for Android`);
}
