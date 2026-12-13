// The «پیشنهادی» / "suggested" badge on pre-seeded doctors (added 2026-09-12).
//
// WHY THIS EXISTS AT ALL. The 31 pre-seeded practitioners shipped on 2026-09-12 under the word
// "safe" («امن») — a safety-grade claim nothing in this repo backs; they are a community
// recommendation, not a vetting result. The label was softened the same day, and the audit that
// caught it found the worse half: the word was never RENDERED anywhere. The list head said
// «پزشکان» and nothing else, so a seeded entry was visually identical to one she typed herself.
// An unlabelled suggestion reads as her own record, which is the opposite of informed.
//
// So these vectors are about a safety claim, not a chip. Two properties matter:
//   1. A seeded entry is badged; one she added is NOT. A badge on everything says nothing.
//   2. The badge survives a storage round-trip. It is derived from the `safe-doc-` id prefix
//      rather than stored as a field, precisely because sanitizeDoctors keeps only
//      id/name/phone/address/createdAt — a `suggested: true` flag would work in memory, vanish on
//      the next load, and take the distinction with it.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { withFixtureDoctors } = require('./fixtures/suggested-doctors.fixture.cjs');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function mountDoctorPage(props, interact) {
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
    import { DoctorPage } from '../src/tabs/DoctorPage.jsx';
    import { DEFAULT_FA_DOCTORS, isSuggestedDoctor } from '../src/defaultDoctors.js';
    import { sanitizeDoctors } from '../src/engine.js';
    globalThis.__probe = { React, act, createRoot, DoctorPage, DEFAULT_FA_DOCTORS, isSuggestedDoctor, sanitizeDoctors };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
    plugins: [withFixtureDoctors],   // the published list is empty; see the fixture's header
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const p = globalThis.__probe;

  const root = p.createRoot(document.getElementById('root'));
  await p.act(async () => { root.render(p.React.createElement(p.DoctorPage, props)); });
  if (interact) await interact(p, document);
  const doc = document;
  const html = doc.getElementById('root').innerHTML;
  const badges = [...doc.querySelectorAll('.archive-doctor-badge')].map(n => n.textContent);
  const cards = [...doc.querySelectorAll('.archive-doctor-card')].map(card => ({
    name: card.querySelector('.archive-doctor-name')?.textContent || '',
    badged: !!card.querySelector('.archive-doctor-badge'),
  }));
  await p.act(async () => { root.unmount(); });
  return { html, badges, cards, probe: p };
}

const baseProps = {
  visitRecords: [], setVisitRecords: () => {}, calSystem: 'jalali', ping: () => {}, isDecoy: false,
  // locale is load-bearing for this page as of 2026-09-13 — the suggested entries render only in
  // Persian (see the «الگوی» vectors at the bottom of this file). The badge vectors below are
  // about the badge, so they pin the language they were written against rather than inheriting a
  // default: an undeclared locale here would make them pass or fail for the wrong reason.
  locale: 'fa',
};

const SEEDED = { id: 'safe-doc-01', name: 'دکتر پیشنهادی', phone: '۰۲۱-۱۱۱۱۱۱۱۱', address: 'تهران', createdAt: 1 };
const HERS = { id: 'r4nd0m', name: 'دکتر خودم', phone: '', address: '', createdAt: 2 };

test('a seeded doctor is badged «پیشنهادی»; one she added herself is not', async () => {
  // Negative control: making isSuggestedDoctor return true unconditionally badges both cards and
  // fails the second assertion — a badge that appears on everything distinguishes nothing.
  const { cards, badges } = await mountDoctorPage({
    ...baseProps,
    doctors: [
      { id: 'safe-doc-01', name: 'دکتر پیشنهادی', phone: '', address: '', createdAt: 1 },
      { id: 'r4nd0m', name: 'دکتر خودم', phone: '', address: '', createdAt: 2 },
    ],
    setDoctors: () => {},
  });
  assert.equal(cards.length, 2, 'both doctors must render — the badge hides nothing');
  const seeded = cards.find(c => c.name.includes('دکتر پیشنهادی'));
  const hers = cards.find(c => c.name.includes('دکتر خودم'));
  assert.ok(seeded?.badged, 'the pre-seeded entry must carry the suggested badge');
  assert.ok(hers && !hers.badged, 'a doctor she added herself must NOT be badged — it is her own record, not a suggestion');
  assert.deepEqual(badges, ['پیشنهادی'], 'exactly one badge, reading «پیشنهادی»');
});

test('the badge never says «امن» — the claim this label exists to stop making', async () => {
  // The word is the whole point. «امن» ("safe") is a safety-grade claim about practitioners nobody
  // in this repo verified; «پیشنهادی» ("suggested") is what the list actually is. A future rewording
  // that reaches for the stronger word should fail here rather than ship.
  const { html } = await mountDoctorPage({
    ...baseProps,
    doctors: [{ id: 'safe-doc-01', name: 'دکتر پیشنهادی', phone: '', address: '', createdAt: 1 }],
    setDoctors: () => {},
  });
  assert.ok(!/\bامن\b/.test(html), 'no rendered string may describe these entries as "safe"');
});

test('the badge survives sanitizeDoctors — the reason it is derived, not stored', async () => {
  const { probe } = await mountDoctorPage({
    ...baseProps, doctors: [], setDoctors: () => {},
  });
  const { DEFAULT_FA_DOCTORS, isSuggestedDoctor, sanitizeDoctors } = probe;
  // sanitizeDoctors runs on every load and every save and keeps exactly five fields. A stored
  // `suggested: true` would be dropped here and the badge would silently disappear after one
  // reload — working in dev, gone in production, which is the failure mode this shape avoids.
  const stored = sanitizeDoctors([...DEFAULT_FA_DOCTORS, { id: 'mine', name: 'خودم', phone: '', address: '', createdAt: 1 }]);
  const suggested = stored.filter(isSuggestedDoctor);
  assert.equal(suggested.length, DEFAULT_FA_DOCTORS.length,
    'every seeded entry is still recognisable as suggested after a storage round-trip');
  assert.ok(!stored.filter(d => d.id === 'mine').some(isSuggestedDoctor),
    'her own record must not become "suggested" by passing through the sanitizer');
});

test('isSuggestedDoctor is total — it never throws on junk', async () => {
  const { probe } = await mountDoctorPage({ ...baseProps, doctors: [], setDoctors: () => {} });
  const { isSuggestedDoctor } = probe;
  // Same posture as every sanitizer in engine.js. This runs inside a render; a throw here would
  // take the Doctor page down through the ErrorBoundary, and under this app's threat model a
  // crashed screen is worse than an ugly one.
  for (const junk of [null, undefined, {}, { id: null }, { id: 42 }, 'safe-doc-01', 0]) {
    assert.equal(typeof isSuggestedDoctor(junk), 'boolean', `must return a boolean for ${JSON.stringify(junk)}`);
  }
  assert.equal(isSuggestedDoctor({ id: 'safe-doc-99' }), true);
  assert.equal(isSuggestedDoctor({ id: 'not-seeded' }), false);
});


// ── The suggested list is Persian-only ON SCREEN, not just at seed time (2026-09-13) ──────────
//
// a deliberate product decision: these 31 practitioners are Iranian and their entries — names, specialties,
// addresses — exist only in Persian. Seeding was already gated on the interface language; the
// RENDER was not, so a user who installed in Persian (or installed before ever picking a
// language, which seeds unconditionally) and then switched to Arabic kept reading Persian names
// over Tehran addresses in an Arabic UI. These vectors pin the display gate and, more
// importantly, pin that it is a DISPLAY gate.

test('a non-Persian interface hides the suggested entries and keeps her own', async () => {
  // Negative control: dropping the `shouldShowSuggestedDoctors` branch from visibleDoctorList
  // renders both cards and fails the first assertion.
  const { cards } = await mountDoctorPage({
    ...baseProps, locale: 'ar', doctors: [SEEDED, HERS], setDoctors: () => {},
  });
  assert.deepEqual(cards.map(c => c.name), ['دکتر خودم'],
    'only the doctor she typed herself may render outside Persian');
  assert.ok(cards.every(c => !c.badged), 'nothing left to badge — the badge marks suggested entries only');
});

test('fa-IR still gets the list — the region subtag must not empty it', async () => {
  const { cards } = await mountDoctorPage({
    ...baseProps, locale: 'fa-IR', doctors: [SEEDED, HERS], setDoctors: () => {},
  });
  assert.equal(cards.length, 2, 'a region subtag is still Persian; a strict === check would fail here');
});

test('hiding is RENDER-ONLY — adding a doctor in Arabic must not delete the hidden 31', async () => {
  // The vector that matters. The filter is applied to what is drawn, never to the array
  // addDoctor spreads — exactly the split decoy mode already uses. Get this wrong and switching
  // the interface language once, then adding one doctor, silently wipes every suggested entry off
  // her device. Negative control: filtering `doctors` in DoctorsSubPage instead of `visibleDoctors`
  // makes the written list length 2 and fails here.
  let written = null;
  await mountDoctorPage(
    { ...baseProps, locale: 'ar', doctors: [SEEDED, HERS], setDoctors: ds => { written = ds; } },
    async (p, doc) => {
      const nameInput = doc.querySelector('#doctor-add-form input.field-text');
      const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLInputElement.prototype, 'value').set;
      await p.act(async () => {
        setter.call(nameInput, 'دکتر تازه');
        nameInput.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
      });
      await p.act(async () => {
        doc.querySelector('#doctor-add-form').dispatchEvent(
          new doc.defaultView.Event('submit', { bubbles: true, cancelable: true }));
      });
    },
  );
  assert.ok(Array.isArray(written), 'the form must have submitted — otherwise this vector proves nothing');
  const ids = written.map(d => d.id);
  assert.ok(ids.includes('safe-doc-01'), 'the hidden suggested entry must survive a write made while it was invisible');
  assert.ok(ids.includes('r4nd0m'), 'her existing doctor must survive too');
  assert.equal(written.length, 3, 'exactly one record added, none dropped');
});
