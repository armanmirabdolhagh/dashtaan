// The symptom / energy / mucus catalogs after the 2026-08-23 string extraction.
//
// symptoms.jsx used to carry Persian `label`/`desc` literals inline; it now carries
// `labelKey`/`descKey` and the words live in messages.fa.js. The failure this file exists to
// catch is specific and silent: `t()` never throws on an unknown key, it renders the key — so a
// mistyped or missing entry puts the literal text «symptom.label.cramps» on a chip in the day
// editor, and every existing test still passes because nothing else asserts what a chip says.
//
// i18n.test.js's static scanner already checks that keys written in source exist in the bundle.
// This file checks the other half that a scanner cannot: that the catalog ENTRIES each have a key
// at all (a `labelKey` someone forgot to add is not a literal for the scanner to find), and that
// every key resolves to something other than itself.
//
// Negative controls, verified before committing:
//   - deleting one 'symptom.label.*' entry from the bundle  -> "resolves to real text" fails
//   - dropping labelKey from one catalog entry              -> "every entry has a key" fails

const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { after } = require('node:test');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

// symptoms.jsx contains JSX icons, so it needs bundling rather than a plain dynamic import.
let mods;
async function load() {
  if (mods) return mods;
  const entry = `
    import * as S from '../src/symptoms.jsx';
    import * as I from '../src/i18n.js';
    globalThis.__cat = { S, I };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  mods = globalThis.__cat;
  return mods;
}

const CATALOGS = ['ENERGY_LEVELS', 'SYMPTOMS_PERIOD', 'MUCUS_TYPES', 'SYMPTOMS_PMS', 'SYMPTOMS_POSTPERIOD', 'SYMPTOMS'];

test('every catalog entry carries a labelKey — none was missed by the extraction', async () => {
  const { S } = await load();
  const missing = [];
  for (const name of CATALOGS) {
    assert.ok(Array.isArray(S[name]) && S[name].length > 0, `${name} must still be a non-empty array`);
    for (const entry of S[name]) {
      if (typeof entry.labelKey !== 'string') missing.push(`${name}: ${entry.id ?? entry.v}`);
      // The old property must be gone, or a consumer could keep reading a stale Persian literal
      // that no longer gets translated and that nobody would notice was frozen.
      if ('label' in entry) missing.push(`${name}: ${entry.id ?? entry.v} still has a raw \`label\``);
    }
  }
  assert.deepEqual(missing, [], missing.join('\n'));
});

test('MUCUS_TYPES keeps its descriptions too', async () => {
  const { S } = await load();
  for (const entry of S.MUCUS_TYPES) {
    assert.equal(typeof entry.descKey, 'string', `${entry.id} lost its descKey`);
    assert.ok(!('desc' in entry), `${entry.id} still has a raw \`desc\``);
  }
});

// Worklist 2026-12-05 item 9. The picker, the chart's lane height and Peak Day all read this ORDER as the
// fertility ladder, and engine.js keeps its own copy of the ids (_MUCUS_SET, which sanitizeEntry uses to
// drop unknown values). An id the catalog offers but the engine drops is a reading she logs and loses.
test('MUCUS_TYPES is the ladder dry → moist → sticky → creamy → eggwhite, and the engine keeps every id', async () => {
  const { S } = await load();
  assert.deepEqual(S.MUCUS_TYPES.map(m => m.id), ['dry', 'moist', 'sticky', 'creamy', 'eggwhite']);
  const engine = require('fs').readFileSync(require('path').join(__dirname, '../src/engine.js'), 'utf8');
  const m = engine.match(/const _MUCUS_SET=new Set\(\[([^\]]*)\]\)/);
  assert.ok(m, '_MUCUS_SET not found in engine.js');
  const set = m[1].split(',').map(x => x.trim().replace(/^'|'$/g, ''));
  assert.deepEqual([...set].sort(), S.MUCUS_TYPES.map(x => x.id).sort());
});

test('every catalog key resolves to real text, not to the key itself', async () => {
  const { S, I } = await load();
  const broken = [];
  for (const name of CATALOGS) {
    for (const entry of S[name]) {
      for (const key of [entry.labelKey, entry.descKey].filter(Boolean)) {
        const text = I.t(key);
        // t() returns the key verbatim when it cannot resolve it — that is the whole failure mode.
        if (text === key) broken.push(`${name}/${entry.id ?? entry.v}: ${key} is not in the bundle`);
        else if (!text.trim()) broken.push(`${name}/${entry.id ?? entry.v}: ${key} resolves to empty`);
      }
    }
  }
  assert.deepEqual(broken, [], broken.join('\n'));
});

test('ids repeated across catalogs share ONE key — the de-duplication is real', async () => {
  const { S } = await load();
  // bloating / fatigue / breast_tender and friends appear in several catalogs and each repeat
  // used to carry its own copy of the same Persian string. Sharing a key is what stops the four
  // catalogs drifting apart, and it is only safe because no id had two different labels — that
  // was checked before the move and this pins it.
  const byId = new Map();
  for (const name of ['SYMPTOMS_PERIOD', 'SYMPTOMS_PMS', 'SYMPTOMS_POSTPERIOD', 'SYMPTOMS']) {
    for (const entry of S[name]) {
      if (byId.has(entry.id) && byId.get(entry.id) !== entry.labelKey) {
        assert.fail(`id ${entry.id} maps to two keys: ${byId.get(entry.id)} and ${entry.labelKey}`);
      }
      byId.set(entry.id, entry.labelKey);
    }
  }
  const repeated = [...byId.keys()].filter(id =>
    ['SYMPTOMS_PERIOD', 'SYMPTOMS_PMS', 'SYMPTOMS_POSTPERIOD', 'SYMPTOMS']
      .filter(n => S[n].some(e => e.id === id)).length > 1);
  assert.ok(repeated.length > 0, 'sanity: some ids really are shared across catalogs');
});

test('a few labels read as the exact Persian they always did', async () => {
  const { I } = await load();
  // Spot checks against the literals that were in symptoms.jsx before the move. The extraction
  // was scripted and every value was diffed against the original, but a handful of hard-coded
  // expectations here means a later careless edit to the bundle shows up as a test failure
  // rather than as changed clinical wording nobody noticed.
  assert.equal(I.t('symptom.label.cramps'), 'گرفتگی عضلانی');
  assert.equal(I.t('symptom.label.breast_tender'), 'حساسیت سینه');
  assert.equal(I.t('symptom.label.hot_flash'), 'گرگرفتگی');   // shortened on purpose 2026-10-16 (day-sheet pills)
  assert.equal(I.t('energy.level.1'), 'خیلی کم');
  assert.equal(I.t('mucus.type.eggwhite'), 'سفیده تخم‌مرغ');
  // Reworded on purpose 2026-12-05 (worklist item 9's copy table): same meaning, «هیچ» against «حسِ نم».
  assert.equal(I.t('mucus.desc.dry'), 'هیچ رطوبتی حس نمی‌کنی و لباس زیرت خشکه.');
});

// --- Placement of the two endometriosis-discriminator chips (added 2026-08-30) -----------------
//
// These two are placement-sensitive in a way the other chips are not, so their catalog membership
// is pinned rather than left to review:
//
//   dyschezia   — the clinical variable is specifically MENSTRUAL dyschezia (the pelvic-pain
//                 network's MenstrualDyschezia node). SYMPTOMS_PERIOD is the gate: offered on
//                 non-bleed days the same id would collect a different variable and quietly
//                 corrupt the signal, with nothing failing to show it.
//   dyspareunia — must be in the GENERAL catalog and always available (a deliberate product decision). Gating it
//                 on logged sex would hide it from anyone who missed logging that day, and from
//                 anyone who declines to log sex at all — the users most protective of their data.

test('dyschezia is offered on period days ONLY — the period catalog is what scopes it to menses', async () => {
  const { S } = await load();
  assert.ok(S.SYMPTOMS_PERIOD.some(e => e.id === 'dyschezia'), 'must be in the period catalog');
  for (const name of ['SYMPTOMS_PMS', 'SYMPTOMS_POSTPERIOD', 'SYMPTOMS']) {
    assert.ok(!S[name].some(e => e.id === 'dyschezia'),
      `${name} must not offer dyschezia — outside menses it is a different clinical variable`);
  }
});

// dysuria (added 2026-09-24) — same reasoning as dyschezia: NICE NG73 §1.3 names period-related
// pain passing urine; on non-bleed days the same chip would mostly collect urinary infections.
test('dysuria is offered on period days ONLY — same placement rule as dyschezia', async () => {
  const { S } = await load();
  assert.ok(S.SYMPTOMS_PERIOD.some(e => e.id === 'dysuria'), 'must be in the period catalog');
  for (const name of ['SYMPTOMS_PMS', 'SYMPTOMS_POSTPERIOD', 'SYMPTOMS']) {
    assert.ok(!S[name].some(e => e.id === 'dysuria'), `${name} must not offer dysuria`);
  }
});

test('dyspareunia is in the general catalog, so it is available on any day', async () => {
  const { S } = await load();
  assert.ok(S.SYMPTOMS.some(e => e.id === 'dyspareunia'),
    'gating this behind logged sex would hide it from exactly the users least likely to log sex');
});

// --- Pelvic-floor trio (added 2026-08-30, audit item C4) --------------------------------------
//
// Three separate ids, in the general catalog. Both properties are pinned because both were real
// decisions that a later "tidy-up" could undo without anything else failing.

test('the pelvic-floor trio is three DISTINCT symptoms, not one merged leakage chip', async () => {
  const { S } = await load();
  // The pelvic-floor network's entire discrimination is between these: leaking on exertion points
  // at stress incontinence, leaking after an urge at urgency incontinence, both at mixed. One
  // merged chip would collect a variable that answers none of those questions.
  for (const id of ['exertion_leakage', 'urge_leakage', 'pelvic_bulge']) {
    assert.ok(S.SYMPTOMS.some(e => e.id === id), `${id} must exist as its own catalog entry`);
  }
});


// User report (2026-11-18): «اسهال، یبوست به عنوان علائم نیاریم؟» — the chip existed but sat among the
// pelvic-floor and vulval symptoms. It belongs with the body symptoms, and each id appears once.
test('the digestive chip sits in the body block of the symptom sheet, once', async () => {
  const { S } = await load();
  const groups = S.SYMPTOM_SHEET_GROUPS;
  assert.ok(groups[1].includes('bloating'), 'control: block 1 is the body block');
  assert.ok(groups[1].includes('digestive'), 'digestive must be in the body block, beside bloating');
  const all = groups.flat();
  assert.equal(all.filter(id => id === 'digestive').length, 1);
  assert.equal(new Set(all).size, all.length, 'an id listed twice renders two chips');
});

// Worklist 2026-12-05 item 8: the two verified bugs in the old charting-error hint are tripwires.
// (1) fa said «لغزنده» (slippery) where en said "lubricant" — telling her slippery discharge may mislead, while
//     slippery is exactly the peak sign `eggwhite` asks her to log. The pharmacy term is «ژلِ روان‌کننده».
// (2) it must keep semen, arousal AND lubricant, and give an action (other times of day), never "ignore aroused days".
test('mucusPicker.card.confounders: no «لغزنده», names the lubricant gel, semen and arousal, and gives an action', async () => {
  const bundle = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const s = bundle['mucusPicker.card.confounders'];
  assert.ok(s, 'the key exists');
  assert.ok(!s.includes('لغزنده'), '«لغزنده» means slippery — the peak sign, not lubricant');
  assert.ok(s.includes('ژلِ روان‌کننده'), 'the lubricant is named as the pharmacy calls it');
  assert.ok(s.includes('منی') && s.includes('برانگیختگیِ جنسی'), 'semen and arousal both stay');
  assert.ok(s.includes('بقیهٔ روز'), 'an action: base the log on other times of day');
  assert.ok(bundle['mucusPicker.card.confoundersToggle'], 'the neutral toggle line exists');
});
