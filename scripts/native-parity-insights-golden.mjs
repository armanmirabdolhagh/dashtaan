// Golden vectors for the native Insights tab, written by rendering the PWA's own <Insights> component.
//   node scripts/native-parity-insights-golden.mjs
// writes test/fixtures/native-parity/insights-golden.json. It reuses the 120 patients of
// analyze-rich-golden.json (sanitized days + analyze inputs), gives each a profile, renders
// src/tabs/Insights.jsx to static markup in Persian, and records every string she would read, in
// order: the hero chips, the phase card's chips and legend, the summary tiles, each note card
// (title, paragraphs, bullet items, buttons), the cycle-history rows and the disclaimer. The native
// InsightsModel suites (InsightsModelGoldenTest.kt, InsightsModelGoldenTests.swift) must produce the
// same strings. Most of this page is clinical copy whose WHICH-card-WHEN rules are the point.
// Each case also carries a deterministic MRS archive (mrsFor), so the MRS card is covered.
// Not covered (absent from both ports for now): the yearly doctor-report section.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { JSDOM } from 'jsdom';

const ROOT = new URL('..', import.meta.url).pathname;
export const INSIGHTS_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/insights-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

async function loadPwa() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { Insights } from './src/tabs/Insights.jsx';
    import * as E from './src/engine.js';
    import { setLocale } from './src/format.js';
    globalThis.__ins = { React, renderToStaticMarkup, Insights, E, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__ins;
}

/** The profile the native side rebuilds from the same rule: deterministic per seed. */
export function profileFor(c, today, addISO) {
  const input = c.input;
  const lifeStage = input.cycleStage === 'new' ? 'menarche' : input.perimenopauseFlag ? 'perimenopause' : 'reproductive';
  const conceiveSince = input.trackingGoal === 'conceive' ? addISO(today, -((c.seed * 37) % 500)) : null;
  return { lifeStage, intents: input.intents || [], conceiveSince };
}

/**
 * A deterministic MRS archive per seed (0–3 assessments, a date tie included), so the Insights MRS card
 * is covered. Shapes as sanitizeMrsAssessments keeps them; the native side passes the same list.
 */
export function mrsFor(c, today, addISO) {
  const n = c.seed % 4;
  const out = [];
  for (let k = 0; k < n; k++) {
    const items = {};
    for (let i = 1; i <= 11; i++) items[String(i)] = (c.seed * 7 + i * 3 + k * 5) % 5;
    out.push({ id: `m${c.seed}-${k}`, date: addISO(today, -30 * ((k * 2 + c.seed) % 4)), items, createdAt: k });
  }
  return out;
}

const norm = s => s.replace(/\s+/g, ' ').trim();
const texts = (root, sel) => [...root.querySelectorAll(sel)].map(n => norm(n.textContent)).filter(Boolean);

/** Everything she reads, in order, from the rendered page. */
export function extract(html) {
  const doc = new JSDOM(`<body>${html}</body>`).window.document;
  const page = doc.querySelector('.insights-page');
  if (!page) {
    // Fewer than two periods: the one "come back later" card.
    const card = doc.querySelector('section.card');
    return { empty: { title: texts(card, '.eyebrow')[0] || '', body: texts(card, '.empty'), buttons: texts(card, 'button') } };
  }
  const cycleCard = page.querySelector('.cycle-card');
  const notes = [...page.querySelectorAll(':scope > section.card')]
    .filter(s => !s.classList.contains('cycle-card') && !s.classList.contains('hist-card'))
    .map(s => ({
      title: texts(s, ':scope > .eyebrow')[0] || '',
      // The PBAC card's score row is a div of spans, not a paragraph; it is read as lines too.
      lines: [...texts(s, ':scope > div:not(.eyebrow) > span'), ...texts(s, ':scope > p')],
      items: texts(s, ':scope > ul > li'),
      buttons: texts(s, 'button'),
    }));
  const hist = page.querySelector('.hist-card');
  return {
    title: texts(page, '.cycle-page-title')[0],
    chips: [...page.querySelectorAll('.cycle-chip')].map(c => [texts(c, '.cycle-chip-val')[0], texts(c, '.cycle-chip-label')[0]]),
    phaseChip: cycleCard ? (texts(cycleCard, '.phase-chip')[0] || null) : null,
    // The badge's own words, without the «؟» that opens its explainer.
    confidence: cycleCard ? norm([...cycleCard.querySelector('.conf-badge').childNodes].filter(n => !(n.classList && n.classList.contains('conf-badge-q'))).map(n => n.textContent).join('')) : null,
    legend: cycleCard ? texts(cycleCard, '.legend-dots > span') : [],
    summaryTitle: texts(page, '.cycle-summary-title')[0],
    tiles: [...page.querySelectorAll('.cycle-tile')].map(c => [texts(c, '.cycle-tile-label')[0], texts(c, '.cycle-tile-val')[0]]),
    fullAnalysis: texts(page, '.full-analysis-btn')[0],
    notes,
    history: {
      title: texts(hist, ':scope > .eyebrow')[0],
      rows: [...hist.querySelectorAll('.hist-row')].map(r => ({ title: texts(r, '.hist-title')[0], stats: texts(r, '.hist-stat') })),
      buttons: texts(hist, ':scope > button'),
    },
    disclaimer: norm([...page.children].at(-1).textContent),
  };
}

export async function buildInsightsGolden() {
  const { React, renderToStaticMarkup, Insights, E, setLocale } = await loadPwa();
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const cases = [];
  const silence = console.error; console.error = () => {}; // useLayoutEffect has no meaning on the server
  try {
    for (const c of rich.cases) {
      const i = c.input;
      const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
        i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
      const profile = profileFor(c, today, E.addISO);
      const mrsAssessments = mrsFor(c, today, E.addISO);
      const html = renderToStaticMarkup(React.createElement(Insights, {
        a, days: c.days, rawDays: c.days, today, profile, trackingGoal: i.trackingGoal, calSystem: 'jalali',
        drspEnabled: false, mrsAssessments, enabledTabs: ['games'], isDecoy: false, noteDismissedFor: {},
        onTabSwitch() {}, onAckCoOccurrence() {}, onDeleteDays() { return 0; }, ping() {}, onDismissNote() {},
        analysisOpen: false, onOpenAnalysis() {}, onCloseAnalysis() {},
      }));
      cases.push({ seed: c.seed, profile, mrsAssessments, page: extract(html) });
    }
  } finally { console.error = silence; }
  return JSON.stringify({ generatedBy: 'scripts/native-parity-insights-golden.mjs', today, locale: 'fa', cases }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(INSIGHTS_GOLDEN_PATH, await buildInsightsGolden());
  console.log(`wrote ${INSIGHTS_GOLDEN_PATH}`);
}
