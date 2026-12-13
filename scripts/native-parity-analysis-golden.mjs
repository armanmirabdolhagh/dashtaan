// Golden vectors for the native «تحلیل کامل سیکل» page, written by rendering the PWA's own <CycleAnalysis>.
//   node scripts/native-parity-analysis-golden.mjs
// writes test/fixtures/native-parity/analysis-golden.json. For every rich-golden patient it renders
// src/tabs/CycleAnalysis.jsx to static markup in Persian (Jalali), with the DRSP form on for the
// patients who have DRSP ratings, and records the page as an ordered list of blocks (the red notes,
// each section, the irregular-cycle guide's trigger). Each block is its kind plus its tokens: every
// text she reads and every spoken label (aria-label, written «@…»), in document order; an <svg> counts
// only by its label. The native AnalysisModel suites must produce the same blocks; which section
// appears when, and every sentence in it, is the point. The charts' drawing is not compared.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { JSDOM } from 'jsdom';

const ROOT = new URL('..', import.meta.url).pathname;
export const ANALYSIS_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/analysis-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

async function loadPwa() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { CycleAnalysis } from './src/tabs/CycleAnalysis.jsx';
    import * as E from './src/engine.js';
    import { setLocale } from './src/format.js';
    globalThis.__ca = { React, renderToStaticMarkup, CycleAnalysis, E, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__ca;
}

const norm = s => s.replace(/\s+/g, ' ').trim();

/** Text and spoken labels in document order; an svg only by its label. */
function tokens(node, out = []) {
  for (const child of node.childNodes) {
    if (child.nodeType === 3) { const s = norm(child.textContent); if (s) out.push(s); continue; }
    if (child.nodeType !== 1) continue;
    const label = child.getAttribute('aria-label');
    if (label && child.getAttribute('aria-hidden') !== 'true') out.push('@' + norm(label));
    if (child.tagName.toLowerCase() === 'svg' || child.getAttribute('aria-hidden') === 'true') continue;
    tokens(child, out);
  }
  return out;
}

export function extractAnalysis(html) {
  const doc = new JSDOM(html).window.document;
  const page = doc.querySelector('.analysis-page');
  return [...page.children].filter(el => !el.classList.contains('analysis-title-row')).map(el => {
    const kind = el.classList.contains('analysis-note') ? 'note'
      : el.classList.contains('analysis-box') ? 'box'
      : el.classList.contains('analysis-section') ? 'section'
      : 'guide';
    return { kind, tokens: tokens(el) };
  });
}

export async function buildAnalysisGolden() {
  const { React, renderToStaticMarkup, CycleAnalysis, E, setLocale } = await loadPwa();
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const silence = console.error; console.error = () => {};
  const lines = [];
  try {
    for (const c of rich.cases) {
      const i = c.input;
      const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
        i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
      const drspEnabled = Object.values(c.days).some(d => d.drsp && Object.keys(d.drsp).length);
      const html = renderToStaticMarkup(React.createElement(CycleAnalysis, { a, days: c.days, calSystem: 'jalali', drspEnabled, onBack: () => {} }));
      lines.push(JSON.stringify({ seed: c.seed, drspEnabled, blocks: extractAnalysis(html) }));
    }
  } finally { console.error = silence; }
  return `{"generatedBy":"scripts/native-parity-analysis-golden.mjs","today":${JSON.stringify(today)},"locale":"fa","cases":[\n${lines.join(',\n')}\n]}\n`;
}

// Hand-built patients for sections no rich-golden patient reaches (added 2026-11-23). Separate file so
// the iOS suite, which reads analysis-golden.json by rich seed, is unaffected; Android reads both.
export const ANALYSIS_EXTRAS_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/analysis-extras-golden.json`;
const EXTRAS_TODAY = '2025-04-05';

// One of each symptomPatterns verdict on the same page: breast_tender premenstrual, headache mid-cycle
// (the 'midcycle' verdict), fatigue spread across the baseline (recurring). Four 28-day periods.
function midcyclePatient(E) {
  const starts = ['2025-01-01', '2025-01-29', '2025-02-26', '2025-03-26'];
  const days = {};
  for (const s of starts) for (let i = 0; i < 5; i++) days[E.addISO(s, i)] = { flow: i < 3 ? 'medium' : 'light' };
  const put = (iso, id) => { days[iso] = { ...(days[iso] || {}), symptoms: [...((days[iso] || {}).symptoms || []), id] }; };
  for (const nx of starts.slice(1)) {
    const at = o => E.addISO(nx, o);
    [-3, -2, -1].forEach(o => put(at(o), 'breast_tender'));
    [-14, -13, -12].forEach(o => put(at(o), 'headache'));
    [-20, -15, -9].forEach(o => put(at(o), 'fatigue'));
    [-19, -17, -11, -8].forEach(o => { if (!days[at(o)]) days[at(o)] = { energy: 3 }; });
  }
  return { name: 'symptom-patterns-all-verdicts', days: E.sanitizeDays(days), input: { trackingGoal: 'track', cycleStage: null } };
}

export async function buildAnalysisExtrasGolden() {
  const { React, renderToStaticMarkup, CycleAnalysis, E, setLocale } = await loadPwa();
  const prev = E._getRawToday();
  E.setToday(EXTRAS_TODAY);
  setLocale('fa');
  const silence = console.error; console.error = () => {};
  const lines = [];
  try {
    for (const c of [midcyclePatient(E)]) {
      const a = E.analyze(c.days, c.input.trackingGoal, c.input.cycleStage);
      const html = renderToStaticMarkup(React.createElement(CycleAnalysis, { a, days: c.days, calSystem: 'jalali', drspEnabled: false, onBack: () => {} }));
      lines.push(JSON.stringify({ ...c, blocks: extractAnalysis(html) }));
    }
  } finally { console.error = silence; E.setToday(prev); }
  return `{"generatedBy":"scripts/native-parity-analysis-golden.mjs","today":${JSON.stringify(EXTRAS_TODAY)},"locale":"fa","cases":[\n${lines.join(',\n')}\n]}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(ANALYSIS_GOLDEN_PATH, await buildAnalysisGolden());
  console.log(`wrote ${ANALYSIS_GOLDEN_PATH}`);
  writeFileSync(ANALYSIS_EXTRAS_GOLDEN_PATH, await buildAnalysisExtrasGolden());
  console.log(`wrote ${ANALYSIS_EXTRAS_GOLDEN_PATH}`);
}
