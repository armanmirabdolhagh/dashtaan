// Screening result vectors for the native ports, from the REAL PWA `Result` component
// (src/tabs/Screening.jsx) rendered to text. Covers every tool the PWA offers in each locale
// (`readyToolsFor`): the likert family, the data-shaped yes/no tools, the weighted tool and the
// per-tool clinical builders (thyroid, uterine, perinatal, endo, hmb, isi, threeiq, psst, cervical) —
// every answer combination for a small tool, the extremes and random sets for a larger one, each
// question drawing from its own scale. The native ports list a tool only with its result builder ported.
// Each case also carries `summary`: what saving that result stores (summarizeResult) and the band
// title shown with it again (bandTitle), so the native save is held to the PWA's.
// Regenerate after changing Screening.jsx or the screening data:  node scripts/native-parity-screening-golden.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import esbuild from 'esbuild';
import { LOCALES } from './native-i18n.mjs';
import { isScreeningWithheld } from '../src/screening/screeningMeta.js';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = new URL('../test/fixtures/native-parity/screening-golden.json', import.meta.url);
export const NATIVE_SCREENING_TOOLS = ['phq9', 'gad7', 'iof', 'breast', 'cvd', 'thyroid', 'uterine', 'perinatal',
  'endo', 'hmb', 'isi', 'findrisc', 'threeiq', 'psst', 'cervical'];
const PER_TOOL = 40;
/** The other locales check the copy, not the branching, so fewer sets do. */
const PER_TOOL_OTHER_LOCALES = 12;
/** Tools with at most this many answer combinations are enumerated whole. */
const EXHAUSTIVE_MAX = 512;

async function loadPwa() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { Result, readyToolsFor, summarizeResult, bandTitle } from './src/tabs/Screening.jsx';
    import { registerBundle } from './src/i18n.js';
    import { setLocale, getLocale } from './src/locale-core.js';
    globalThis.__scr = { React, renderToStaticMarkup, Result, readyToolsFor, summarizeResult, bandTitle, registerBundle, setLocale, getLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.opus': 'dataurl', '.m4a': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__scr;
}

/**
 * Answers a random set practically never reaches but a result sentence depends on: each yes/no question as the
 * ONLY yes (one major heart risk, age over 40 alone, bloating alone), and the total just under a cutoff.
 */
function targetedAnswerSets(tool) {
  const YES = 0, NO = 1;
  if (tool.type === 'yesno') return tool.questions.map((_, only) => tool.questions.map((__, i) => (i === only ? YES : NO)));
  if (tool.nearCutoff == null) return [];
  return [tool.questions.map((_, i) => (i < tool.nearCutoff ? 1 : 0)).map((v, i) => (i === 0 ? v + Math.max(0, tool.nearCutoff - tool.questions.length) : v))];
}

/** Visible text of rendered markup, one entry per block (div/p/li), buttons dropped. */
export function textBlocks(html) {
  const blocks = stripAll(html, /<button[\s\S]*?<\/button>/g)
    .replace(/<\/(div|p|li|ul)>|<(div|p|li|ul)[^>]*>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n');
  return stripAll(blocks, /<[^>]+>/g)
    .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function rng(seed) { let s = (seed * 104729) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export async function buildScreeningGolden() {
  const P = await loadPwa();
  const h = P.React.createElement;
  const prev = P.getLocale();
  const cases = [];
  try {
    for (const l of LOCALES.filter(l => !isScreeningWithheld(l))) {
      const m = await import(`../src/screening/screening.${l}.js`);
      if (l !== 'fa') P.registerBundle(l, JSON.parse((await import('node:fs')).readFileSync(new URL(`../src/messages/${l}.json`, import.meta.url), 'utf8')));
      P.setLocale(l);
      const ready = new Set(P.readyToolsFor(m));
      for (const id of NATIVE_SCREENING_TOOLS) {
        if (!ready.has(id) || !m.SCREENING_TOOLS[id]) continue;
        const tool = m.SCREENING_TOOLS[id];
        const cfg = { ...tool, id, __selfHarmNote: m.SELF_HARM_NOTE, __result: m.LIKERT4_RESULT,
          __yesno: (m.YESNO_RESULT && m.YESNO_RESULT[id]) || null, __yesnoScale: m.YESNO_SCALE || [],
          __perTool: (m.PER_TOOL_RESULT && m.PER_TOOL_RESULT[id]) || null };
        // Screening.jsx optionsFor: a question's own scale, else the shared yes/no scale or the tool's.
        const nOptsOf = q => (q && typeof q === 'object' && q.options ? q.options
          : tool.type === 'yesno' ? (m.YESNO_SCALE || []) : (tool.options || [])).length;
        const sizes = tool.questions.map(nOptsOf);
        const r = rng(cases.length + 1);
        // A small tool is answered every possible way in Persian, so every branch of its result is reached
        // (the branch logic is locale-free); otherwise, and in the other locales, the two extremes and random sets.
        const combos = sizes.reduce((p, n) => p * n, 1);
        const answerSets = combos <= EXHAUSTIVE_MAX && l === 'fa'
          ? Array.from({ length: combos }, (_, k) => sizes.map((n, i) => Math.floor(k / sizes.slice(i + 1).reduce((p, x) => p * x, 1)) % n))
          : [sizes.map(() => 0), sizes.map(n => n - 1)];
        while (answerSets.length < (l === 'fa' ? PER_TOOL : PER_TOOL_OTHER_LOCALES)) answerSets.push(sizes.map(n => Math.floor(r() * n)));
        answerSets.push(...targetedAnswerSets(tool));
        for (const values of answerSets) {
          const html = P.renderToStaticMarkup(h(P.Result, { cfg, values, onRestart: () => {}, onClose: () => {} }));
          // What a SAVE of this result would store (2026-12-16): the two scalars summarizeResult returns,
          // and the band title the saved line shows again. The native ports must save exactly this.
          const summary = P.summarizeResult(cfg, values);
          cases.push({ locale: l, id, values, expected: textBlocks(html),
            summary: { totalScore: summary.totalScore, band: summary.band, bandTitle: summary.band ? P.bandTitle(cfg, summary.band) : null } });
        }
      }
    }
  } finally {
    P.setLocale(prev);
  }
  return JSON.stringify({ tools: NATIVE_SCREENING_TOOLS, cases }) + '\n';
}

export const SCREENING_GOLDEN_PATH = OUT;

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(new URL('.', OUT), { recursive: true });
  writeFileSync(OUT, await buildScreeningGolden());
  console.log(`wrote ${OUT.pathname}`);
}

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
