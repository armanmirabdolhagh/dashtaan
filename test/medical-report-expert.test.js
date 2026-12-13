// REPURPOSED 2026-08-30. These vectors used to assert that MedicalReport rendered a table of saved
// Bayesian expert assessments, and that buildDoctorQuestions promoted a high-risk one into
// Priority 0. Both read the `expertAssessments` persisted archive, which has been removed — the
// assessment is stateless now, so there are no stored records to tabulate or promote.
//
// Kept and INVERTED rather than deleted, for the same reason as expert-storage-decoy.test.js: the
// report and the doctor-question generator are exactly where a reintroduced archive would surface
// first, and a priority that can never fire reads as coverage that does not exist — the failure
// mode this repo already hit once with Priority 5 (2026-08-17).
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountMedicalReport(props) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;

  const entry = `
    import React from 'react'; import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { MedicalReport, buildDoctorQuestions } from '../src/components.jsx';
    globalThis.__probe = { React, act, createRoot, MedicalReport, buildDoctorQuestions };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const { React, act, createRoot, MedicalReport, buildDoctorQuestions } = globalThis.__probe;

  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(MedicalReport, props)); });
  return { root, act, buildDoctorQuestions };
}

const baseA = {
  cycleLength: 28, periodLength: 5, regularity: 'regular', cycleHistory: [],
  starts: ['2026-08-01'], personalLuteal: 12, isHighlyIrregular: false, developmentallyNormal: false,
};


test('MedicalReport: renders with no expertAssessments prop at all — the prop is gone, not merely optional', async () => {
  const { root, act } = await mountMedicalReport({ a: baseA, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  assert.ok(document.body.textContent.length > 0, 'the report must still render');
  await act(async () => { root.unmount(); });
});

test('MedicalReport: a stale expertAssessments array is ignored, not rendered', async () => {
  // Simulates a caller that was never updated, or an older backup's data reaching the component.
  const stale = [{ id: 'ea_1', date: '2026-08-26', domain: 'vaginitis',
    topOutcome: { state: 'bacterial_vaginosis', probability: 0.9, riskTier: 'HIGH_PROBABILITY' },
    doctorQuestions: ['STALE ASSESSMENT QUESTION'] }];
  const { root, act } = await mountMedicalReport({ a: baseA, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false, expertAssessments: stale });
  assert.ok(!document.body.textContent.includes('STALE ASSESSMENT QUESTION'),
    'the table is gone — passing records must produce nothing, not silently re-render them');
  await act(async () => { root.unmount(); });
});

test('buildDoctorQuestions: Priority 0 is gone — a stored high-risk assessment can no longer seed the list', async () => {
  const { root, act, buildDoctorQuestions } = await mountMedicalReport({ a: baseA, days: {}, calSystem: 'jalali', reportInclude: {}, drspEnabled: false });
  const stale = [{ id: 'ea_1', date: '2026-08-26', domain: 'vaginitis', isEmergency: true,
    topOutcome: { state: 'bacterial_vaginosis', probability: 0.95, riskTier: 'HIGH_PROBABILITY' },
    doctorQuestions: ['STALE ASSESSMENT QUESTION'] }];
  const qs = buildDoctorQuestions({ days: {}, cycleHistory: [], intervals: [], bleedEpisodes: [],
    isHighlyIrregular: false, developmentallyNormal: false, minCycle: 26, maxCycle: 30,
    expertAssessments: stale });
  assert.ok(!qs.some(q => q.q === 'STALE ASSESSMENT QUESTION'),
    'the generator must ignore the archive entirely, not merely happen to be called without it');
  await act(async () => { root.unmount(); });
});
