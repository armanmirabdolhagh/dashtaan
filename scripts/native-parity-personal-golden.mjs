// Golden vectors for the wiki-outside-its-tab features the native apps port (2026-11-01):
//   node scripts/native-parity-personal-golden.mjs
// writes test/fixtures/native-parity/personal-golden.json with
//   - per rich-golden patient: engine.js `latenessContext` and `opkStartDay`, whether Calendar shows the
//     card (`lateCardOnCalendar`), and what the rendered
//     PersonalAnswers.jsx `LatenessNote` shows her in Persian (its paragraphs, its link, and which
//     article the link opens: the pregnancy-test article, or the puberty article for a girl in her
//     first years of periods), or null when the card renders nothing;
//   - the danger-sign check's outcome rule (dangerCheck.js `dangerOutcome`) for no sign, each sign,
//     every pair, every sign at once, and an unknown sign, on every path.
// The sign table itself reaches the apps as data (content/dangerCheck.json, scripts/native-content.mjs).
// Profiles come from the Insights golden's rule (`profileFor`), so the native suites rebuild nothing new.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { JSDOM } from 'jsdom';
import { profileFor } from './native-parity-insights-golden.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
export const PERSONAL_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/personal-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

async function loadPwa() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import * as PA from './src/PersonalAnswers.jsx';
    import * as D from './src/dangerCheck.js';
    import * as E from './src/engine.js';
    globalThis.__pa = { React, renderToStaticMarkup, PA, D, E };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__pa;
}

const norm = s => s.replace(/\s+/g, ' ').trim();

/** What LatenessNote renders, or null when it renders nothing. */
function lateNote({ React, renderToStaticMarkup, PA }, a, today, lifeStage) {
  const html = renderToStaticMarkup(React.createElement(PA.LatenessNote, { a, today, lifeStage, onOpenArticle: () => {} }));
  if (!html) return null;
  const doc = new JSDOM(`<body>${html}</body>`).window.document;
  return {
    paragraphs: [...doc.querySelectorAll('.personal-answer-body p')].map(p => norm(p.textContent)),
    link: norm(doc.querySelector('button')?.textContent || ''),
    article: PA.readsAsAdolescent(a, lifeStage) ? 'puberty-menarche' : 'pregnancy-tests',
  };
}

function dangerVectors(D) {
  const out = [];
  for (const path of D.DANGER_CHECK_PATHS) {
    const signs = D.dangerSigns(path);
    const sets = [[], ...signs.map(s => [s]), signs, ['not-a-sign']];
    for (let i = 0; i < signs.length; i++) for (let j = i + 1; j < signs.length; j++) sets.push([signs[i], signs[j]]);
    for (const ticked of sets) out.push({ path, ticked, ...D.dangerOutcome(path, ticked) });
  }
  out.push({ path: 'not-a-path', ticked: [], ...D.dangerOutcome('not-a-path', []) });
  return out;
}

export async function buildPersonalGolden() {
  const pwa = await loadPwa();
  const { E, D, PA } = pwa;
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  const cases = rich.cases.map(c => {
    const i = c.input;
    const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
      i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
    const { lifeStage } = profileFor(c, today, E.addISO);
    // lateCard (2026-12-05): whether Calendar shows the card at all (PersonalAnswers.jsx lateCardOnCalendar,
    // ported as WikiMoments.showsLateCard). `late` stays the article's card, which is unconditional.
    return { seed: c.seed, lifeStage, lateness: E.latenessContext(a, today), late: lateNote(pwa, a, today, lifeStage), opk: E.opkStartDay(a),
      lateCard: PA.lateCardOnCalendar(a) };
  });
  return JSON.stringify({ generatedBy: 'scripts/native-parity-personal-golden.mjs', today, cases, danger: dangerVectors(D) }, null, 1) + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(PERSONAL_GOLDEN_PATH, await buildPersonalGolden());
  console.log(`wrote ${PERSONAL_GOLDEN_PATH}`);
}
