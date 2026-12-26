// Every Heitmann et al. 2014 citation, in every bundle, names the study population — added 2026-09-30.
// The study was in women being investigated for infertility; quoting it without that makes a
// finding about a selected population read as a fact about every user who spots before her period.
// aa8e5bf fixed the doctor-facing line; the patient-facing Insights card still lacked it.
// Anchored on behaviour (any string that cites Heitmann), not on key names, so a new citation is covered too.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const POPULATION_MARKER = { fa: 'ناباروری', en: 'infertility', ar: 'العقم', es: 'infertilidad', fr: 'infertilité', ur: 'بانجھ', ps: 'شنډتوب', hy: 'նպտղության' };

function faStrings() {
  const out = {};
  const text = fs.readFileSync(path.join(SRC, 'messages.fa.js'), 'utf8');
  for (const m of text.matchAll(/^\s*'([^']+)':\s*'((?:[^'\\]|\\.)*)',?\s*$/gm)) out[m[1]] = m[2];
  return out;
}
function bundle(locale) {
  return locale === 'fa' ? faStrings() : JSON.parse(fs.readFileSync(path.join(SRC, 'messages', `${locale}.json`), 'utf8'));
}

for (const [locale, marker] of Object.entries(POPULATION_MARKER)) {
  test(`${locale}: every Heitmann citation names the infertility-investigated population`, () => {
    const citing = Object.entries(bundle(locale)).filter(([, v]) => typeof v === 'string' && v.includes('Heitmann'));
    assert.ok(citing.length >= 2, `${locale}: expected the brief and the Insights card to cite Heitmann`);
    for (const [key, value] of citing) assert.ok(value.includes(marker), `${locale} ${key} cites Heitmann without the study population`);
  });
}
