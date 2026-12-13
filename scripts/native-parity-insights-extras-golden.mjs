// Golden vectors for the two Insights additions of 2026-11-24, written by MOUNTING the PWA's own
// <Insights> in jsdom and opening what she opens herself (static markup cannot: both live behind a tap).
//   node scripts/native-parity-insights-extras-golden.mjs
// writes test/fixtures/native-parity/insights-extras-golden.json. For each of the 120 patients of
// analyze-rich-golden.json that gets a page, it records:
//   - confidence: the lines of the confidence explanation (after tapping the badge), and the
//     «ثبت پریودهای قبلی» hint + button when shown (and which tab the button opens);
//   - phase: the phase explanation (after tapping «؟»), and her usual premenstrual symptoms line.
// Plus `extra` cases built from real analyze() output where the 120 never reach a branch (a PMS
// day with patterns, the adolescent gate). The native InsightsModel suites must produce the same.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { JSDOM } from 'jsdom';

const ROOT = new URL('..', import.meta.url).pathname;
export const EXTRAS_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/insights-extras-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

// The browser globals React needs to mount, set only while building and restored afterwards, so
// importing this module (test/native-parity-golden.test.js does) changes nothing for its neighbours.
const DOM_GLOBALS = ['window', 'document', 'HTMLElement', 'requestAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT', 'navigator'];
let dom = null;
function withDom() {
  const saved = DOM_GLOBALS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    requestAnimationFrame: cb => setTimeout(cb, 0), IS_REACT_ACT_ENVIRONMENT: true, navigator: dom.window.navigator })) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true, enumerable: true });
  }
  return () => {
    for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
    dom.window.close();
  };
}

async function loadPwa() {
  const entry = `
    import React, { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { Insights } from './src/tabs/Insights.jsx';
    import * as E from './src/engine.js';
    import { setLocale } from './src/format.js';
    globalThis.__insx = { React, act, createRoot, Insights, E, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__insx;
}

const norm = s => s.replace(/\s+/g, ' ').trim();

/** An element's text split at its <br>s, skipping the children matching `skip`. */
function lines(el, skip) {
  const c = el.cloneNode(true);
  if (skip) c.querySelectorAll(skip).forEach(n => n.remove());
  c.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
  return c.textContent.split('\n').map(norm).filter(Boolean);
}

async function record(P, a, days, today) {
  const { React, act, createRoot, Insights } = P;
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root'));
  const switched = [];
  const click = el => act(async () => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  await act(async () => {
    root.render(React.createElement(Insights, {
      a, days, rawDays: days, today, trackingGoal: 'track', calSystem: 'jalali', drspEnabled: false, mrsAssessments: [],
      enabledTabs: ['games'], isDecoy: false, noteDismissedFor: {}, onTabSwitch: t => switched.push(t),
      onAckCoOccurrence() {}, onDeleteDays() { return 0; }, ping() {}, onDismissNote() {},
      analysisOpen: false, onOpenAnalysis() {}, onCloseAnalysis() {},
    }));
  });
  let out = null;
  const badge = document.querySelector('.cycle-card .conf-badge-btn');
  if (badge) {
    await click(badge);
    const explain = document.querySelector('.conf-explain');
    const past = explain.querySelector('.conf-past-periods');
    let pastPeriods = null;
    if (past) {
      const btn = past.querySelector('button');
      await click(btn);
      pastPeriods = { hint: norm(past.querySelector('p').textContent), action: norm(btn.textContent), opens: switched.at(-1) ?? null };
    }
    out = { confidence: { lines: lines(explain, '.conf-past-periods'), pastPeriods }, phase: null };
    const info = document.querySelector('.cycle-card .phase-info-btn');
    if (info) {
      await click(info);
      const tip = document.querySelector('.cycle-card .phase-tooltip');
      const usual = tip && tip.querySelector('.phase-tooltip-usual');
      out.phase = tip ? { text: lines(tip, '.phase-tooltip-usual').join(' '), usual: usual ? norm(usual.textContent) : null } : null;
    }
  }
  await act(async () => { root.unmount(); });
  return out;
}

// A PMS-phase patient with real premenstrual patterns, built from a real analyze() result: the
// 120 rich patients rarely sit on a PMS day with 3+ cycles of a pattern, so the symptom line and
// the adolescent gate are pinned here explicitly.
function extraCases(E, rich) {
  const [seed, base] = rich.cases.map(c => {
    const i = c.input;
    return [c.seed, E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents)];
  }).find(([, a]) => a.hasData && a.periodsCount >= 6 && !a.contraception && !a.predictionsSuspended && !a.developmentallyNormal
    && !a.noPeriodNote && !a.unusuallyLongCycle);
  // Stored as the base patient's seed plus the fields replaced, so a native suite rebuilds the
  // same `a` from its own analyze() of that patient.
  const p = (id, cycles, pattern = 'premenstrual') => ({ id, pattern, cycles, premMean: 0.8, baseMean: 0.1 });
  const patterns = [p('bloating', 5), p('headache', 4), p('acne', 2), p('cramps', 3, 'midcycle'), p('fatigue', 3), p('breast_tender', 3)];
  const x = (name, patch) => ({ name, seed, patch, a: { ...base, ...patch } });
  return [
    x('pms-four-namable', { phase: 'pms', developmentallyNormal: false, symptomPatterns: patterns }),
    x('pms-adolescent', { phase: 'pms', developmentallyNormal: true, symptomPatterns: patterns }),
    x('pms-none-namable', { phase: 'pms', developmentallyNormal: false, symptomPatterns: [p('acne', 2), p('cramps', 5, 'recurring')] }),
    x('luteal-with-patterns', { phase: 'luteal', developmentallyNormal: false, symptomPatterns: patterns }),
  ];
}

export async function buildExtrasGolden() {
  const restoreDom = withDom();
  try { return await build(); } finally { restoreDom(); }
}

async function build() {
  const P = await loadPwa();
  const { E, setLocale } = P;
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const cases = [];
  const extra = [];
  const silence = console.error; console.error = () => {};
  try {
    for (const c of rich.cases) {
      const i = c.input;
      const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
        i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
      cases.push({ seed: c.seed, page: await record(P, a, c.days, today) });
    }
    for (const x of extraCases(E, rich)) extra.push({ name: x.name, seed: x.seed, patch: x.patch, page: await record(P, x.a, {}, today) });
  } finally { console.error = silence; }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-insights-extras-golden.mjs', today, locale: 'fa', cases, extra }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(EXTRAS_GOLDEN_PATH, await buildExtrasGolden());
  console.log(`wrote ${EXTRAS_GOLDEN_PATH}`);
  process.exit(0);
}
