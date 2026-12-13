// Golden vectors for the native doctor report and visit-prep questions, written by the PWA's own
// <MedicalReport> (components.jsx) and generateMedicalBrief (deferredPanels.jsx).
//   node scripts/native-parity-report-golden.mjs
// writes test/fixtures/native-parity/report-golden.json. For every rich-golden patient it renders the
// report to static markup in Persian (Jalali) with four option sets — nothing sensitive, the sex column,
// the DRSP summary, the DRSP summary plus the full daily grid — and an MRS archive (insights' mrsFor),
// and records the document as an ordered list of blocks: header lines, stat tiles, alerts, headings,
// tables (header row + body rows), notes, and a marker where a chart is drawn (BBT for a cycle, DRSP
// trend per item); the two DRSP option sets only for patients who have DRSP ratings. It also records the visit-prep brief (facts + questions) with the sex switch off and
// on. The native ReportModel suites must produce the same blocks; the PDF renderer only lays them out.
import { readFileSync, writeFileSync } from 'node:fs';
import esbuild from 'esbuild';
import { JSDOM } from 'jsdom';
import { profileFor, mrsFor } from './native-parity-insights-golden.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
export const REPORT_GOLDEN_PATH = `${ROOT}test/fixtures/native-parity/report-golden.json`;
const RICH = `${ROOT}test/fixtures/native-parity/analyze-rich-golden.json`;

/** The option sets the report preview offers (ReportPreview.jsx ReportOptions). */
export const OPTION_SETS = [
  { name: 'none', include: {}, drspEnabled: false },
  { name: 'sex', include: { sex: true }, drspEnabled: false },
  { name: 'drsp', include: { drsp: true }, drspEnabled: true },
  { name: 'drspDetail', include: { drsp: true, drspDetail: true, sex: true }, drspEnabled: true },
];

async function loadPwa() {
  const entry = `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { MedicalReport } from './src/components.jsx';
    import { generateMedicalBrief } from './src/deferredPanels.jsx';
    import * as E from './src/engine.js';
    import { setLocale } from './src/format.js';
    globalThis.__rep = { React, renderToStaticMarkup, MedicalReport, generateMedicalBrief, E, setLocale };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic',
    banner: { js: `import { createRequire as __cr } from 'node:module'; const require = __cr(${JSON.stringify(ROOT)});` },
    loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.webm': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__rep;
}

const norm = s => s.replace(/\s+/g, ' ').trim();

/** The report as blocks, in document order. Every element the report draws maps to one block type. */
export function extractReport(html) {
  const doc = new JSDOM(`<body>${html}</body>`).window.document;
  const root = doc.querySelector('.med-report');
  const blocks = [];
  // The DRSP grid's colours and cell emphasis are clinical content (which days C-PASS scores, which
  // ratings cross its ≥4 / ≤3 line), so for that table the golden also records each column's phase
  // and each cell's mark, read from the classes index.css styles (2026-11-24; before this the native
  // ports drew plain numbers and the golden could not tell).
  const PHASE = el => (el.className.match(/drsp-report-(pre|post|mid)\b/) || [])[1] || null;
  const MARK = el => /drsp-report-threshold/.test(el.className) ? 'threshold'
    : /drsp-report-clear/.test(el.className) ? 'clear' : /drsp-report-mid-elevated/.test(el.className) ? 'midElevated' : null;
  const table = t => {
    const out = {
      type: 'table',
      head: [...t.querySelectorAll('thead th')].map(th => norm(th.textContent)),
      rows: [...t.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => norm(td.textContent))),
    };
    if (t.classList.contains('drsp-report-table')) {
      out.phases = [...t.querySelectorAll('thead th')].map(PHASE);
      out.marks = [...t.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(MARK));
    }
    return out;
  };
  // A DRSP trend chart also records its threshold label and its shaded windows (day ranges).
  const chart = svg => {
    const out = { type: 'chart', label: norm(svg.getAttribute('aria-label') || '') };
    const threshold = svg.querySelector('.drsp-chart-threshold');
    if (threshold) {
      out.threshold = norm(threshold.textContent);
      out.bands = [...svg.querySelectorAll('[data-band]')].map(r => [r.getAttribute('data-band'), r.getAttribute('data-from'), r.getAttribute('data-to')]);
    }
    return out;
  };
  const walk = el => {
    for (const n of el.children) {
      const c = n.classList;
      if (c.contains('med-header')) {
        blocks.push({ type: 'title', text: norm(n.querySelector('.med-title').textContent) });
        for (const m of n.querySelectorAll('.med-meta')) blocks.push({ type: 'meta', text: norm(m.textContent) });
      } else if (c.contains('med-grid')) {
        blocks.push({ type: 'stats', items: [...n.querySelectorAll('.med-stat')].map(s => [norm(s.querySelector('.med-stat-v').textContent), norm(s.querySelector('.med-stat-l').textContent)]) });
      } else if (c.contains('med-alert')) {
        blocks.push({ type: 'alert', text: norm(n.textContent) });
      } else if (c.contains('med-table-heading')) {
        // DrspReportGrid's empty state nests its body inside the heading.
        const inner = n.querySelector('div');
        blocks.push({ type: 'heading', text: norm([...n.childNodes].filter(x => x !== inner).map(x => x.textContent).join('')) });
        if (inner) blocks.push({ type: 'note', text: norm(inner.textContent) });
      } else if (c.contains('drsp-report-span')) {
        const title = n.querySelector('.drsp-report-span-title');
        blocks.push({ type: 'subheading', text: norm(title.textContent) });
        walk(n);
      } else if (c.contains('drsp-legend')) {
        // Each item with the phase its swatch shows (null for the scale line, which has none).
        blocks.push({ type: 'legend', items: [...n.children].map(x => [x.getAttribute('data-phase'), norm(x.textContent)]) });
      } else if (c.contains('drsp-report-span-title')) {
        // Read by the drsp-report-span branch above.
      } else if (c.contains('drsp-chart-grid')) {
        walk(n);
      } else if (c.contains('med-card')) {
        const tbl = n.querySelector('table');
        const blockTitle = n.querySelector('.drsp-report-block-title');
        if (blockTitle) blocks.push({ type: 'subheading', text: norm(blockTitle.textContent) });
        if (tbl) blocks.push(table(tbl));
        else if (n.querySelector('svg')) blocks.push(chart(n.querySelector('svg')));
        // A chart with too few readings draws a sentence instead.
        else blocks.push({ type: 'note', text: norm(n.textContent) });
      } else if (n.tagName === 'DIV') {
        if (n.children.length) walk(n); else blocks.push({ type: 'note', text: norm(n.textContent) });
      }
    }
  };
  walk(root);
  return blocks;
}

export async function buildReportGolden() {
  const { React, renderToStaticMarkup, MedicalReport, generateMedicalBrief, E, setLocale } = await loadPwa();
  const rich = JSON.parse(readFileSync(RICH, 'utf8'));
  const today = rich.today;
  E.setToday(today);
  setLocale('fa');
  const cases = [];
  const silence = console.error; console.error = () => {};
  try {
    for (const c of rich.cases) {
      const i = c.input;
      const a = E.analyze(c.days, i.trackingGoal, i.cycleStage, i.perimenopauseFlag, i.postpartum, i.pregnantSince,
        i.contraceptionState, i.contraceptionEvents, i.menarcheApprox, i.pregnancyHistory, i.intents);
      const mrsAssessments = mrsFor(c, today, E.addISO);
      // The DRSP option sets change nothing for a patient with no DRSP ratings: recorded only for those who have some.
      const hasDrsp = Object.values(c.days).some(d => d.drsp && Object.keys(d.drsp).length);
      const reports = {};
      for (const o of OPTION_SETS) {
        if (o.drspEnabled && !hasDrsp) continue;
        reports[o.name] = extractReport(renderToStaticMarkup(React.createElement(MedicalReport, {
          a, days: c.days, calSystem: 'jalali', reportInclude: o.include, drspEnabled: o.drspEnabled, mrsAssessments,
        })));
      }
      const brief = includeSex => {
        const b = generateMedicalBrief(a, c.days, today, 'jalali', { includeSex });
        return b && { facts: b.facts.map(f => [f.label, f.value]), questions: b.questions.map(q => [q.q, q.ev || null]) };
      };
      cases.push({ seed: c.seed, profile: profileFor(c, today, E.addISO), mrsAssessments, reports, brief: { plain: brief(false), sex: brief(true) } });
    }
  } finally { console.error = silence; }
  // One case per line: the file is large, and indentation would double it.
  const head = JSON.stringify({ generatedBy: 'scripts/native-parity-report-golden.mjs', today, locale: 'fa', optionSets: OPTION_SETS });
  return head.slice(0, -1) + ',"cases":[\n' + cases.map(c => JSON.stringify(c)).join(',\n') + '\n]}\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(REPORT_GOLDEN_PATH, await buildReportGolden());
  console.log(`wrote ${REPORT_GOLDEN_PATH}`);
}
