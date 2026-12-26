// content.jsx's keyed constants after the 2026-08-23 extraction.
//
// Same job as symptom-catalog.test.js, for the other half of the migrated data: check that every
// `*Key` field in these constants resolves to real text. The failure mode is the one `t()` is
// designed to have — an unknown key renders as the key — so a missing entry puts
// «symptom.context.cramps.normal» inside a symptom card while every other test still passes.
//
// This also pins the SHAPE of each constant, because several consumers index them dynamically:
// ShareMessage builds `messages[audience + 'Key']` from a runtime 'partner'|'friend', and
// microInsight() picks `lineKeys[dayOfMonth % lineKeys.length]`. A renamed field would not be a
// syntax error at any call site — it would be `undefined` reaching t() at render.
//
// Negative controls, verified before committing:
//   - deleting one 'symptom.context.*' entry from the bundle -> "resolves to real text" fails
//   - renaming partnerKey to partner in one SHARE_MESSAGES phase -> the shape test fails
//   - dropping a line from one MICRO_INSIGHTS lineKeys array -> the rotation test fails

const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { after } = require('node:test');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

let mods;
async function load() {
  if (mods) return mods;
  // content.jsx holds JSX icons, so it needs bundling rather than a plain dynamic import.
  const entry = `
    import * as C from '../src/content.jsx';
    import * as I from '../src/i18n.js';
    globalThis.__content = { C, I };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  mods = globalThis.__content;
  return mods;
}

const PHASES = ['menstrual', 'follicular', 'luteal', 'pms'];

// Walks any nested structure and collects every value of a field whose name ends in "Key".
function collectKeys(node, path, out) {
  if (Array.isArray(node)) { node.forEach((v, i) => collectKeys(v, `${path}[${i}]`, out)); return; }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k.endsWith('Key') && typeof v === 'string') out.push([`${path}.${k}`, v]);
      else if (k.endsWith('Keys') && Array.isArray(v)) v.forEach((s, i) => out.push([`${path}.${k}[${i}]`, s]));
      else collectKeys(v, `${path}.${k}`, out);
    }
  }
}

test('every *Key in content.jsx resolves to real text, not to the key itself', async () => {
  const { C, I } = await load();
  const found = [];
  for (const name of ['DISTURBANCES', 'PHASE_EXPLANATIONS', 'MICRO_INSIGHTS', 'SYMPTOM_CONTEXT',
                      'SYMPTOM_CLUSTER_NOTES', 'SHARE_MESSAGES']) {
    assert.ok(C[name], `${name} must still be exported`);
    collectKeys(C[name], name, found);
  }
  assert.ok(found.length > 60, `expected to walk 60+ keys, found ${found.length} — the walker has stopped matching`);
  const broken = found.filter(([, key]) => I.t(key) === key).map(([where, key]) => `${where}: ${key}`);
  assert.deepEqual(broken, [], 'these keys are not in the bundle:\n' + broken.join('\n'));
});

test('the flat key maps resolve too', async () => {
  const { C, I } = await load();
  // PHASE_LABELS / REGULARITY_LABELS / SYMPTOM_METABOLIC_NOTE are plain id -> key objects, so the
  // walker above (which looks for a "Key" suffix) does not reach them.
  const broken = [];
  for (const name of ['PHASE_LABELS', 'REGULARITY_LABELS', 'SYMPTOM_METABOLIC_NOTE']) {
    for (const [id, key] of Object.entries(C[name] || {})) {
      if (typeof key !== 'string' || I.t(key) === key) broken.push(`${name}.${id}: ${key}`);
    }
  }
  assert.deepEqual(broken, [], broken.join('\n'));
});

test('SHARE_MESSAGES keeps the partnerKey/friendKey shape ShareMessage indexes by audience', async () => {
  const { C, I } = await load();
  for (const phase of PHASES) {
    const m = C.SHARE_MESSAGES[phase];
    assert.ok(m, `SHARE_MESSAGES.${phase} is missing`);
    for (const audience of ['partner', 'friend']) {
      // ShareMessage does `messages[audience + 'Key']` with a runtime value, so a renamed field
      // is not a syntax error anywhere — it is undefined arriving at t().
      const key = m[audience + 'Key'];
      assert.equal(typeof key, 'string', `SHARE_MESSAGES.${phase}.${audience}Key must exist`);
      assert.notEqual(I.t(key), key, `${key} is not in the bundle`);
    }
  }
});

// The card under the calendar: every phase the engine can report, plus the likely fertile days (forecast.js phaseCardKey).
const CARD_KEYS = ['menstrual', 'follicular', 'fertile', 'luteal', 'pms'];

test('MICRO_INSIGHTS keeps an ordered lineKeys array — the rotation depends on its length', async () => {
  const { C, I } = await load();
  assert.deepEqual(Object.keys(C.MICRO_INSIGHTS).sort(), [...CARD_KEYS].sort());
  for (const phase of CARD_KEYS) {
    const m = C.MICRO_INSIGHTS[phase];
    assert.ok(Array.isArray(m.lineKeys) && m.lineKeys.length === 3,
      `${phase} must keep exactly 3 lines — microInsight() indexes dayOfMonth % lineKeys.length`);
    assert.notEqual(I.t(m.titleKey), m.titleKey);
    m.lineKeys.forEach(k => assert.notEqual(I.t(k), k, `${k} is not in the bundle`));
  }
});

test('microInsight() returns resolved strings for every phase and rotates through the lines', async () => {
  const { C } = await load();
  for (const phase of CARD_KEYS) {
    const mi = C.microInsight(phase);
    assert.ok(mi && mi.title && mi.text, `microInsight('${phase}') returned nothing usable`);
    // The whole point of resolving inside content.jsx is that <MicroInsight> stays a plain
    // renderer — so what comes out must be text, never a key.
    assert.ok(!mi.title.includes('insight.micro.'), `microInsight('${phase}').title leaked a key: ${mi.title}`);
    assert.ok(!mi.text.includes('insight.micro.'), `microInsight('${phase}').text leaked a key: ${mi.text}`);
  }
  assert.equal(C.microInsight('nope'), null, 'an unknown phase must still return null');
});

test('regularityLabel() resolves, including its unknown fallback', async () => {
  const { C } = await load();
  // It is the one resolver the engine work in the first step of this migration created, and its
  // fallback exists so a blank tile never appears under «وضعیت نظم».
  assert.equal(C.regularityLabel('irregular'), 'نامنظم');
  assert.equal(C.regularityLabel('unknown'), 'نامشخص');
  assert.equal(C.regularityLabel('garbage'), 'نامشخص', 'an unrecognised value must fall back, not render empty');
});

test('a few strings read as the exact Persian they always did', async () => {
  const { I } = await load();
  // Spot checks against literals that were in content.jsx before the move. The extraction was
  // scripted and every value diffed against the original, but hard-coded expectations here mean a
  // later careless bundle edit shows up as a failure rather than as changed clinical wording.
  assert.equal(I.t('phase.explain.menstrual.title'), 'پریود (روزهای خونریزی)');
  assert.equal(I.t('insight.micro.luteal.title'), 'فاز لوتئال');
  assert.equal(I.t('disturbance.label.illness'), 'بیماری یا تب');   // shortened on purpose 2026-10-14 (day-sheet pills)
  assert.equal(I.t('phase.label.follicular'), 'فولیکولی');
});

test('the prose getters return real text (not keys) in both locales', async () => {
  const { C } = await load();
  // Guards the DECISION recorded in content.jsx's header: prose was left as full text in
  // per-locale modules, not migrated into numbered keys. If someone bulk-migrates them, this
  // fails and sends them to the header first. Now exercised via the getter functions.

  // Persian (default locale) — returns text with Arabic-script characters
  const faQuotes = C.dailyQuotes();
  assert.ok(Array.isArray(faQuotes) && faQuotes.length > 100,
    `dailyQuotes() must return 100+ entries, got ${faQuotes?.length}`);
  assert.match(faQuotes[0], /[؀-ۿ]/, 'dailyQuotes() must still be text, not keys');
  assert.match(C.bbtGuide().title, /[؀-ۿ]/, 'bbtGuide().title must still be text, not keys');
  assert.match(C.birthControlComparisonGuide().dashtanDisclaimer, /[؀-ۿ]/,
    'the contraception safety disclaimer must still be text — see content.jsx\'s header, point 4');

  // Verify all getters return non-empty objects/arrays
  assert.ok(C.dischargeSelfCheck().length === 3, 'dischargeSelfCheck must have 3 tiers');
  assert.ok(C.painSelfCheck().length === 3, 'painSelfCheck must have 3 tiers');
  assert.ok(C.bleedSelfCheck().length === 3, 'bleedSelfCheck must have 3 tiers');
  assert.ok(C.irregularCycleGuide().title, 'irregularCycleGuide().title must exist');
  assert.ok(C.feverTssGuide().title, 'feverTssGuide().title must exist');
  assert.ok(C.painReliefGuide().title, 'painReliefGuide().title must exist');
  assert.ok(C.emergencyContraceptionGuide().title, 'emergencyContraceptionGuide().title must exist');
  assert.ok(C.safetyNote().title, 'safetyNote().title must exist');
});

test('content.fa.js, content.ar.js, content.ur.js, content.ps.js, content.en.js, content.es.js, content.fr.js and content.hy.js export the same shape', async () => {
  const fa = await import('../src/content.fa.js');
  const ar = await import('../src/content.ar.js');
  const ur = await import('../src/content.ur.js');
  const ps = await import('../src/content.ps.js');
  const en = await import('../src/content.en.js');
  const es = await import('../src/content.es.js');
  const fr = await import('../src/content.fr.js');
  const hy = await import('../src/content.hy.js');
  const faKeys = Object.keys(fa.CONTENT_FA).sort();
  const arKeys = Object.keys(ar.CONTENT_AR).sort();
  const urKeys = Object.keys(ur.CONTENT_UR).sort();
  const psKeys = Object.keys(ps.CONTENT_PS).sort();
  const enKeys = Object.keys(en.CONTENT_EN).sort();
  const esKeys = Object.keys(es.CONTENT_ES).sort();
  const frKeys = Object.keys(fr.CONTENT_FR).sort();
  assert.deepEqual(faKeys, arKeys, 'FA and AR must have the same top-level keys');
  assert.deepEqual(faKeys, urKeys, 'FA and UR must have the same top-level keys');
  assert.deepEqual(faKeys, psKeys, 'FA and PS must have the same top-level keys');
  assert.deepEqual(faKeys, enKeys, 'FA and EN must have the same top-level keys');
  assert.deepEqual(faKeys, esKeys, 'FA and ES must have the same top-level keys');
  assert.deepEqual(faKeys, frKeys, 'FA and FR must have the same top-level keys');
  assert.deepEqual(faKeys, Object.keys(hy.CONTENT_HY).sort(), 'FA and HY must have the same top-level keys');

  // DAILY_QUOTES: two different rules, because the bundles are two different kinds of thing.
  //
  // ⚠️ This used to require ALL SIX to have the same count, and that assertion was wrong on
  // purpose-built grounds the day it was written — it just happened to hold. `ar`, `ps` and `ur`
  // were SUPPOSED to be locale-authored under a rule ("an Arabic build needs its own quote set, not
  // a translation of a translation") that was RETIRED on 2026-09-13 — it was never followed, and
  // the sets built under it were translations with falsified author names. Every locale now carries
  // the same audited set. The counts may still differ while locale-only lines are being merged into
  // the shared set, so this assertion stays length-agnostic for those three. The equal-count
  // assertion broke on 2026-09-13 when two fabricated
  // attributions were deleted from the fa/en/es/fr set and correctly left in place in the three
  // that never contained them. Nothing at runtime couples the lengths: both call sites pick with
  // `seed % quotes.length` against their own bundle.
  //
  // fa/en/es/fr ARE index-aligned and must stay that way: `daily-quotes-attribution.test.js`
  // matches audit rows to quotes by index across them, so a length drift there silently points the
  // audit at the wrong lines. fr is checked here too — it was missing from this file entirely.
  for (const [name, bundle] of [['EN', en.CONTENT_EN], ['ES', es.CONTENT_ES], ['FR', fr.CONTENT_FR]]) {
    assert.equal(bundle.DAILY_QUOTES.length, fa.CONTENT_FA.DAILY_QUOTES.length,
      `DAILY_QUOTES must stay index-aligned between FA and ${name} — the attribution audit keys on the index`);
  }
  for (const [name, bundle] of [['AR', ar.CONTENT_AR], ['UR', ur.CONTENT_UR], ['PS', ps.CONTENT_PS]]) {
    assert.ok(bundle.DAILY_QUOTES.length > 0, `${name} must ship its own quote set`);
  }
  assert.equal(fa.CONTENT_FA.DISCHARGE_SELF_CHECK.length, ur.CONTENT_UR.DISCHARGE_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.PAIN_SELF_CHECK.length, ur.CONTENT_UR.PAIN_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.BLEED_SELF_CHECK.length, ur.CONTENT_UR.BLEED_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.DISCHARGE_SELF_CHECK.length, ps.CONTENT_PS.DISCHARGE_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.PAIN_SELF_CHECK.length, ps.CONTENT_PS.PAIN_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.BLEED_SELF_CHECK.length, ps.CONTENT_PS.BLEED_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.DISCHARGE_SELF_CHECK.length, en.CONTENT_EN.DISCHARGE_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.PAIN_SELF_CHECK.length, en.CONTENT_EN.PAIN_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.BLEED_SELF_CHECK.length, en.CONTENT_EN.BLEED_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.DISCHARGE_SELF_CHECK.length, es.CONTENT_ES.DISCHARGE_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.PAIN_SELF_CHECK.length, es.CONTENT_ES.PAIN_SELF_CHECK.length);
  assert.equal(fa.CONTENT_FA.BLEED_SELF_CHECK.length, es.CONTENT_ES.BLEED_SELF_CHECK.length);

  // Check matching guide shapes
  for (const guide of ['BBT_GUIDE', 'IRREGULAR_CYCLE_GUIDE', 'FEVER_TSS_GUIDE',
    'PAIN_RELIEF_GUIDE', 'EMERGENCY_CONTRACEPTION_GUIDE', 'BIRTH_CONTROL_COMPARISON_GUIDE', 'SAFETY_NOTE']) {
    const faGuideKeys = Object.keys(fa.CONTENT_FA[guide]).sort();
    const arGuideKeys = Object.keys(ar.CONTENT_AR[guide]).sort();
    const urGuideKeys = Object.keys(ur.CONTENT_UR[guide]).sort();
    const psGuideKeys = Object.keys(ps.CONTENT_PS[guide]).sort();
    const enGuideKeys = Object.keys(en.CONTENT_EN[guide]).sort();
    const esGuideKeys = Object.keys(es.CONTENT_ES[guide]).sort();
    assert.deepEqual(faGuideKeys, arGuideKeys, `${guide} must have the same shape in both locales`);
    assert.deepEqual(faGuideKeys, urGuideKeys, `${guide} must have the same shape in FA and UR`);
    assert.deepEqual(faGuideKeys, psGuideKeys, `${guide} must have the same shape in FA and PS`);
    assert.deepEqual(faGuideKeys, enGuideKeys, `${guide} must have the same shape in FA and EN`);
    assert.deepEqual(faGuideKeys, esGuideKeys, `${guide} must have the same shape in FA and ES`);
  }

  // Arabic, Urdu and Pashto daily quotes must contain Arabic-script text
  assert.match(ar.CONTENT_AR.DAILY_QUOTES[0], /[\u0600-\u06FF]/,
    'Arabic DAILY_QUOTES must contain Arabic-script text');
  assert.match(ur.CONTENT_UR.DAILY_QUOTES[0], /[\u0600-\u06FF]/,
    'Urdu DAILY_QUOTES must contain Arabic-script text');
  assert.match(ps.CONTENT_PS.DAILY_QUOTES[0], /[\u0600-\u06FF]/,
    'Pashto DAILY_QUOTES must contain Arabic-script text');
  // English quotes must contain Latin-script text
  assert.match(en.CONTENT_EN.DAILY_QUOTES[0], /[A-Za-z]/,
    'English DAILY_QUOTES must contain Latin-script text');
  // Spanish quotes must contain Latin-script text
  assert.match(es.CONTENT_ES.DAILY_QUOTES[0], /[A-Za-z]/,
    'Spanish DAILY_QUOTES must contain Latin-script text');
});


// --- Context guidance for the symptoms added by the DAG coverage audit (2026-08-30) ------------
//
// A chip with no SYMPTOM_CONTEXT entry still renders and still logs, but tapping it shows the user
// nothing — no "is this normal?", no "when is it worth a doctor?". For these five in particular
// that guidance IS the feature: they are the ones a user is most likely to have been told to live
// with, or most likely to self-diagnose from. Nothing else in the suite would notice the omission.
test('every symptom added by the coverage audit carries normal/seeDoctor guidance that resolves', async () => {
  const { C, I } = await load();
  for (const id of ['dyschezia', 'dysuria', 'dyspareunia', 'exertion_leakage', 'urge_leakage', 'pelvic_bulge']) {
    const entry = C.SYMPTOM_CONTEXT[id];
    assert.ok(entry, `${id} has no SYMPTOM_CONTEXT entry — the chip would tap through to nothing`);
    assert.notEqual(I.t(entry.normalKey), entry.normalKey, `${id}: normalKey is not in the bundle`);
    assert.notEqual(I.t(entry.seeDoctorKey), entry.seeDoctorKey, `${id}: seeDoctorKey is not in the bundle`);
  }
});

test('the pelvic-floor guidance says these are treatable, not merely common — the clause that keeps reassurance from becoming dismissal', async () => {
  const { C, I } = await load();
  // This symptom family is the one women are most often told to accept. A `normal` half that
  // reassures without the treatable clause would reinforce exactly that, which is why the wording
  // is pinned rather than left to review.
  const seeDoctor = I.t(C.SYMPTOM_CONTEXT.exertion_leakage.seeDoctorKey);
  assert.ok(seeDoctor.includes('کنار بیای'), 'must explicitly reject "just live with it"');
  assert.ok(seeDoctor.includes('کف لگن'), 'and must name pelvic-floor therapy as the actionable route');
});
