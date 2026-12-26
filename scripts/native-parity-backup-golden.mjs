// Golden vectors for the native backup codec (android-native PwaBackupCodec.kt, ios-native
// PwaBackupCodec.swift). Every expected value comes from the REAL PWA code: migrateBackup, the
// sanitize* family, extractProfileFields and the encryptBackup/decryptBackup pair from
// deferredPanels.jsx. A native app must turn each `input` backup into exactly `expected` (and, for
// the encrypted case, open the PWA-written blob). Regenerate after changing any of those:
//   node scripts/native-parity-backup-golden.mjs
// test/native-parity-golden.test.js fails npm test when this file goes stale.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import esbuild from 'esbuild';

const TODAY = '2026-10-03';
const OUT = new URL('../test/fixtures/native-parity/pwa-codec-golden.json', import.meta.url);
const ROOT = new URL('..', import.meta.url).pathname;
// Keys native keeps as-is and writes back unchanged: it has no model for them yet, and dropping
// them would lose her data on a PWA -> native -> PWA round trip. Native never interprets them.
export const PASSTHROUGH_KEYS = ['twin', 'profileName', 'tests', 'doctors', 'visitRecords', 'mrsAssessments', 'breastCheckReminder', 'enabledTabs'];

async function loadPwa() {
  const entry = `
    import * as E from './src/engine.js';
    import { extractProfileFields } from './src/backupProfile.js';
    import { sanitizeBreastChecks } from './src/breastCheck/breastCheck.js';
    import { encryptBackup, decryptBackup } from './src/deferredPanels.jsx';
    globalThis.__pwa = { E, extractProfileFields, sanitizeBreastChecks, encryptBackup, decryptBackup };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__pwa;
}

// What a REPLACE import of `j` puts on the device, in backup-file shape. Mirrors DataTab.applyImport
// (days/deleted/doctorVisits) and extractProfileFields (everything else); a key absent from the
// file is absent here, meaning "leave the device's value alone". `_m` stamping is the caller's.
function canonical(P, j) {
  const { E } = P;
  const mj = E.migrateBackup(j);
  const days = E.sanitizeDays(mj.days);
  const deleted = E.sanitizeDeleted(mj.deleted || {});
  for (const k of Object.keys(days)) delete deleted[k];
  const out = { days, deleted };
  if (Array.isArray(j.doctorVisits)) out.doctorVisits = E.sanitizeVisits(j.doctorVisits);
  const pf = P.extractProfileFields(j);
  for (const k of ['contraception', 'contraceptionHistory', 'emergencyContraception', 'missedContraceptionDose',
    'postpartumHistory', 'pregnantSince', 'pregnancyHistory', 'breastChecks', 'screeningResults', 'profile']) {
    if (pf[k] !== undefined) out[k] = pf[k];
  }
  if (pf.postpartumSince !== undefined) out.postpartum = pf.postpartumSince ? { since: pf.postpartumSince, breastfeeding: pf.postpartumBreastfeeding } : null;
  for (const k of PASSTHROUGH_KEYS) if (k in j) out[k] = j[k];
  if (j.attachments && typeof j.attachments === 'object') out.attachments = j.attachments;
  return out;
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// Rich synthetic day logs: every field sanitizeEntry knows, plus deliberately invalid values.
function fuzzBackup(E, seed) {
  const r = rng(seed), pick = xs => xs[Math.floor(r() * xs.length)], chance = p => r() < p;
  const days = {};
  for (let i = 0; i < 60; i++) {
    if (!chance(0.55)) continue;
    const d = E.addISO(TODAY, -i), e = {};
    if (chance(0.3)) e.flow = pick(['spotting', 'light', 'medium', 'heavy', 'gushing', 3]);
    if (chance(0.3)) e.bbt = pick([36.4, 36.71, 36.55, 29.9, 45.1, '36.5']);
    if (chance(0.2)) e.lh = pick(['negative', 'positive', 'peak', 'high']);
    if (chance(0.2)) e.mucus = pick(['dry', 'moist', 'sticky', 'creamy', 'eggwhite', 'watery']);
    if (chance(0.2)) e.energy = pick([1, 3, 5, 0, 6, 2.5]);
    if (chance(0.3)) e.symptoms = pick([['cramps', 'headache'], ['bloating', 7, 'acne'], [], ['urge_leakage']]);
    if (chance(0.1)) e.pmsSymptoms = ['irritability'];
    if (chance(0.1)) e.postSymptoms = ['fatigue'];
    if (chance(0.15)) e.sympLevels = pick([{ cramps: 2 }, { cramps: 4, headache: 1 }, { x: '2' }]);
    if (chance(0.1)) e.disturbances = pick([['illness', 'travel'], ['party', 'stress']]);
    if (chance(0.05)) e.hormonalContraception = pick([true, 'yes']);
    if (chance(0.05)) e.notPeriod = pick([true, 1]);
    if (chance(0.1)) e.isPeriod = pick([true, true, 1]);
    if (chance(0.15)) e.sex = pick([{ happened: true, protected: false }, { happened: true, protected: true }, { happened: false, protected: true },
      { happened: true }, { happened: 'yes' }]);
    if (chance(0.15)) e.notes = pick(['short note', 'x'.repeat(2100), '']);
    if (chance(0.15)) e.pain = pick([{ side: 'left', location: 'pelvic', severity: 2, duration: 'hours', relief: 'helped', impact: 'limited', note: 'n'.repeat(90) },
      { side: 'up', severity: 5 }, { severity: 3, impact: 'stopped', relief: 'not_helped' }, {}]);
    if (chance(0.1)) e.discharge = pick([{ consistency: 'thin_gray', odor: 'fishy' }, { odor: 'none' }, { consistency: 'weird' }]);
    if (chance(0.1)) e.drsp = pick([{ 1: 3, 2: 6, 24: 1 }, { 0: 2, 25: 3, 3: 7, 4: 2 }, { a: 1 }]);
    if (chance(0.1)) e.pbac = pick([{ pads: { light: 2, soaked: 1 }, clots: { large: 1 }, flooding: 1 }, { pads: { light: -1 } },
      { tampons: { moderate: 3 } }, { pads: { light: 0 } }, 'heavy']);
    if (chance(0.3)) e._m = 1790000000000 + seed * 1000 + i;
    days[d] = e;
  }
  days['2026-13-99x'] = { flow: 'medium' };
  return {
    app: 'dashtan', schemaVersion: 4, v: 2, exported: '2026-10-03T08:00:00.000Z', days,
    deleted: { [E.addISO(TODAY, -70)]: 1789000000000, [E.addISO(TODAY, -1)]: 1789000000001, bad: 3, '2026-01-02': 'x' },
    doctorVisits: ['2026-05-01', '2026-02-01', '2026-05-01', 'nope', 7],
    contraception: pick([{ method: 'shortActing', since: '2026-01-01', stoppedAt: null }, { method: 'copperIud', since: '2025-06-01' },
      { method: 'ring', since: '2026-01-01' }, null]),
    contraceptionHistory: [{ method: 'larc', since: '2023-01-01', stoppedAt: '2024-01-01' }, { method: 'larc', since: '2024-02-01' }, { method: 'patch', since: '2022-01-01', stoppedAt: '2022-06-01' }],
    emergencyContraception: pick([{ takenOn: '2026-09-30', type: 'lng' }, { takenOn: '2026-09-30', type: 'other' }, null]),
    missedContraceptionDose: pick([{ loggedOn: '2026-09-29' }, { loggedOn: 'yesterday' }, null]),
    postpartum: pick([{ since: '2026-06-01', breastfeeding: true }, { since: '2026-06-01', breastfeeding: 'yes' }, null, { since: 'x' }]),
    postpartumHistory: [{ since: '2024-01-01' }, { since: 'bad' }, null],
    pregnantSince: pick([null, '2026-08-01', '08/01/2026']),
    pregnancyHistory: [{ since: '2025-01-01', endedOn: '2025-03-01', outcome: 'secret' }, { since: '2025-05-01', endedOn: '2025-04-01' }],
    breastChecks: [
      { id: 'b1', date: '2026-09-10', result: 'usual', signs: ['lump'], side: 'left', note: 'x', followedUp: true, createdAt: 1 },
      { id: 'b2', date: '2026-08-10', result: 'changed', signs: ['lump', 'alien', 'skin'], side: 'middle', note: '  y  ', followedUp: true, createdAt: 2 },
      { id: 'b3', date: '2026-07-10', result: 'unknown', createdAt: 3 }, { id: 'b4', date: 'bad', result: 'usual', createdAt: 4 }],
    // screeningResults (2026-12-16): one good record per shape, plus every way a record must be dropped
    // or trimmed — answers smuggled in (dropped field by field), an unknown band (kept, band null), an
    // unknown tool, a bad date/score/id, a duplicate id. Fixed, not drawn from rng, so the other keys'
    // random draws are unchanged.
    screeningResults: [
      { id: 's1', toolId: 'phq9', date: '2026-09-01', totalScore: 14, band: 'moderate', items: [0, 1, 2, 3, 2, 1, 2, 2, 1], values: [3] },
      { id: 's2', toolId: 'gad7', date: '2026-09-02', totalScore: 3, band: 'catastrophic' },
      { id: 's3', toolId: 'cervical', date: '2026-09-03', totalScore: null, band: null },
      { id: 's4', toolId: 'endo', date: '2026-09-04', band: 'low' },
      { id: 's5', toolId: 'mmse', date: '2026-09-05', totalScore: 1, band: null },
      { id: 's6', toolId: 'phq9', date: 'yesterday', totalScore: 1, band: 'mild' },
      { id: 's7', toolId: 'phq9', date: '2026-09-07', totalScore: 2.5, band: 'mild' },
      { id: 's8', toolId: 'phq9', date: '2026-09-08', totalScore: -1, band: 'mild' },
      { id: '', toolId: 'phq9', date: '2026-09-09', totalScore: 1, band: 'mild' },
      { id: 's1', toolId: 'gad7', date: '2026-09-10', totalScore: 9, band: 'mild' },
      { id: 's11', toolId: 'findrisc', date: '2026-09-11', totalScore: '12', band: 'low' },
      ['s12'], null,
      { id: 's13', toolId: 'isi', date: '2026-09-13', totalScore: 9, band: 'subthreshold' }],
    profile: pick([{ lifeStage: 'reproductive', menarcheApprox: '2010-04', intents: ['patterns', 'avoid', 'patterns', 'fly'], effort: 'full',
      completedAt: '2026-01-01', lastReviewedAt: null, drspPromptSince: '2026-09-01', conceiveSince: 'soon', version: 0 },
    { lifeStage: 'alien', menarcheApprox: '2030-01', intents: 'x' }, { menarcheApprox: '1950-01' }, null, ['array']]),
    profileName: 'Sara', enabledTabs: ['games', 'wiki'], tests: [], doctors: [], visitRecords: [], mrsAssessments: [],
    breastCheckReminder: { enabled: true, since: '2026-01-01' }, twin: { _v: 1, priorities: { sleep: 4 } },
    attachments: { att1: { name: 'r.pdf', mime: 'application/pdf', size: 3, dataUrl: 'data:application/pdf;base64,AAAA', addedAt: 5 } },
  };
}

// Shapes the fuzzer does not reach: legacy schemas, missing keys, empty files.
function handCases() {
  return [
    { name: 'schema1-cramp-migrates-to-symptom', input: { days: { '2026-01-01': { flow: 'heavy', cramp: 2 }, '2026-01-02': { cramp: 0, flow: 'light', symptoms: ['cramps'] } } } },
    { name: 'v2-marker-no-schemaVersion', input: { v: 2, days: { '2026-01-01': { cramp: 3, flow: 'medium' } } } },
    { name: 'only-days-every-other-key-absent', input: { app: 'dashtan', schemaVersion: 4, days: { '2026-02-02': { bbt: 36.6 } } } },
    { name: 'deleted-day-also-present-keeps-entry', input: { schemaVersion: 4, days: { '2026-03-03': { flow: 'light' } }, deleted: { '2026-03-03': 10, '2026-03-04': 11 } } },
    { name: 'empty-days-object', input: { schemaVersion: 4, days: {} } },
    { name: 'postpartum-null-clears', input: { schemaVersion: 4, days: {}, postpartum: null, contraception: null, pregnantSince: null, profile: null } },
  ];
}

// `reuseBlob`: an existing encrypted fixture. encryptBackup draws a fresh salt and IV every call,
// so the blob is reused whenever the PWA still decrypts it to the same payload; that keeps the file
// byte-stable across regenerations, which the staleness vector relies on.
export async function buildBackupGolden({ reuseBlob = null } = {}) {
  const P = await loadPwa();
  const prev = P.E._getRawToday();
  P.E.setToday(TODAY);
  try {
    const cases = handCases();
    for (let seed = 1; seed <= 40; seed++) cases.push({ name: `fuzz-${seed}`, input: fuzzBackup(P.E, seed) });
    for (const c of cases) c.expected = canonical(P, c.input);
    // The encrypted file exactly as DataTab writes it, made by the PWA's own encryptBackup, and
    // checked to open again with the PWA's own decryptBackup before it is trusted as a fixture.
    const passphrase = 'kaj-tavoos-1405!';
    const inner = cases.find(c => c.name === 'fuzz-3').input;
    const { app: _app, schemaVersion: _schemaVersion, exported, ...data } = inner;
    const payload = { app: 'dashtan', schemaVersion: 4, v: 3, encrypted: true, exported, data };
    let blob = null;
    if (reuseBlob) {
      try { if (JSON.stringify(await P.decryptBackup(reuseBlob, passphrase)) === JSON.stringify(payload)) blob = reuseBlob; } catch { /* stale or corrupt: make a new one */ }
    }
    if (!blob) blob = await P.encryptBackup(payload, passphrase);
    const reopened = await P.decryptBackup(blob, passphrase);
    if (JSON.stringify(reopened) !== JSON.stringify(payload)) throw new Error('PWA cannot reopen its own encrypted fixture');
    const encrypted = { passphrase, blob, expected: canonical(P, data) };
    return JSON.stringify({ today: TODAY, passthroughKeys: PASSTHROUGH_KEYS, cases, encrypted }) + '\n';
  } finally {
    P.E.setToday(prev);
  }
}

export const BACKUP_GOLDEN_PATH = OUT;

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(new URL('.', OUT), { recursive: true });
  const reuseBlob = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).encrypted?.blob ?? null : null;
  writeFileSync(OUT, await buildBackupGolden({ reuseBlob }));
  console.log(`wrote ${OUT.pathname}`);
}
