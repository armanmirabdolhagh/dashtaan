// Guards src/dangerCheck.js — the danger-sign check's rules (2026-11-01, plan step 6).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const load = () => import(path.join(__dirname, '..', 'src', 'dangerCheck.js'));

test('every path asks about every sign its card lists, and nothing else from that card family', async () => {
  const m = await load();
  assert.deepEqual(m.dangerSigns('pregnancy').filter(k => k.startsWith('pregnancyWarning.')), m.PREGNANCY_WARNING_KEYS);
  assert.deepEqual(m.dangerSigns('afterBirth'), m.POSTPARTUM_WARNING_KEYS);
  assert.deepEqual(m.dangerSigns('pregnancyEnded'), m.PREGNANCY_END_RED_FLAG_KEYS);
  assert.deepEqual(m.dangerSigns('nonsense'), []);
  for (const p of m.DANGER_CHECK_PATHS) assert.ok(m.dangerPathConsistent(p), `${p}: a sign is shown without a level, or levelled but never shown`);
});

test('the cards read their sign lists from dangerCheck.js, so a card and the check cannot drift', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'components.jsx'), 'utf8');
  assert.match(src, /import \{[^}]*PREGNANCY_WARNING_KEYS[^}]*\} from '\.\/dangerCheck\.js'/);
  assert.ok(!/const PREGNANCY_WARNING_KEYS\s*=/.test(src), 'a second copy of the list is back in components.jsx');
  assert.ok(!/const POSTPARTUM_WARNING_KEYS\s*=/.test(src));
  assert.ok(!/const PREGNANCY_END_RED_FLAG_KEYS\s*=/.test(src));
});

test('the heavy-bleeding path reuses the PBAC card red flags at their own "act now" level', async () => {
  const { dangerOutcome } = await load();
  for (const k of ['pbac.card.redFlagRate', 'pbac.card.redFlagClots', 'pbac.card.redFlagSymptoms']) {
    assert.equal(dangerOutcome('heavyBleeding', [k]).level, 'emergency', k);
  }
  assert.deepEqual(dangerOutcome('heavyBleeding', ['dangerCheck.heavy.signs.long']), { level: 'watch', anySign: true });
});

test('outcomes only go up: one emergency sign makes the result an emergency', async () => {
  const { dangerOutcome } = await load();
  assert.equal(dangerOutcome('afterBirth', ['postpartumWarning.card.signs.discharge']).level, 'today');
  assert.equal(dangerOutcome('afterBirth', ['postpartumWarning.card.signs.discharge', 'postpartumWarning.card.signs.bleeding']).level, 'emergency');
  assert.equal(dangerOutcome('pregnancy', ['dangerCheck.pregnancy.signs.spotting', 'pregnancyWarning.card.signs.faint']).level, 'emergency');
});

// 2026-12-26, guideline check: the after-birth article calls both an emergency (CDC, urgent maternal warning signs).
test('after a birth, fever or pain and swelling in one leg is an emergency on its own', async () => {
  const { dangerOutcome } = await load();
  for (const k of ['fever', 'leg']) assert.equal(dangerOutcome('afterBirth', [`postpartumWarning.card.signs.${k}`]).level, 'emergency', k);
});

test('nothing ticked is "watch" without a sign; an unknown sign never lowers or raises anything', async () => {
  const { dangerOutcome } = await load();
  assert.deepEqual(dangerOutcome('pregnancy', []), { level: 'watch', anySign: false });
  assert.deepEqual(dangerOutcome('pregnancy', ['not.a.sign']), { level: 'watch', anySign: false });
  assert.equal(dangerOutcome('pregnancy', ['not.a.sign', 'pregnancyWarning.card.signs.fever']).level, 'today');
});

test('every sign and every level the check can show has Persian and English copy', async () => {
  const m = await load();
  const fa = (await import(path.join(__dirname, '..', 'src', 'messages.fa.js'))).MESSAGES_FA;
  const en = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'messages', 'en.json'), 'utf8'));
  for (const p of m.DANGER_CHECK_PATHS) {
    for (const k of m.dangerSigns(p)) {
      assert.ok(fa[k], `fa missing ${k}`);
      assert.ok(en[k], `en missing ${k}`);
    }
  }
});

// 2026-12-10, clinical pre-review B1 + B2.
// Negative controls (run 2026-12-10): putting 'dangerCheck.pregnancy.signs.spotting' back at 'watch'
// fails the first vector; dropping the shoulder key from PREGNANCY_END_RED_FLAG_KEYS fails the second
// (and dangerPathConsistent in the first vector of this file).

test('pregnancy: light spotting without pain is "be seen today", and the card footnote says today too', async () => {
  const { dangerOutcome } = await load();
  assert.deepEqual(dangerOutcome('pregnancy', ['dangerCheck.pregnancy.signs.spotting']), { level: 'today', anySign: true });
  const fa = (await import(path.join(__dirname, '..', 'src', 'messages.fa.js'))).MESSAGES_FA;
  assert.match(fa['pregnancyWarning.card.note'], /همین امروز/, 'the card footnote must not ask for less than the check');
});

test('after a pregnancy ends: shoulder-tip or one-sided pain is on the card and is an emergency', async () => {
  const m = await load();
  assert.ok(m.PREGNANCY_END_RED_FLAG_KEYS.includes('pregnancyEnd.card.redFlags.shoulder'), 'the card lists it');
  assert.ok(m.dangerSigns('pregnancyEnded').includes('pregnancyEnd.card.redFlags.shoulder'), 'the check asks it');
  assert.equal(m.dangerOutcome('pregnancyEnded', ['pregnancyEnd.card.redFlags.shoulder']).level, 'emergency');
});

// 2026-12-21, clinical pre-review J1 gap 1: `pregnancyEnd.card.redFlags.shoulder` shipped at
// 'emergency' with no es/fr/ur/ps value, so those readers saw one emergency-level danger sign in
// Persian script. i18n.test.js's coverage guards could not catch it because the key sat in
// test/pending-translation.cjs. This vector has no exemption list on purpose: every sign the check
// can show needs its own value in every locale that has a bundle (src/messages/<locale>.json, read
// from the directory, so a new locale is covered without editing this file), and that value must
// not be the Persian pasted in.
// Negative control (run 2026-12-21): deleting the key from src/messages/ps.json fails this vector.
test('every danger sign the check can show has its own value in every registered locale', async () => {
  const m = await load();
  const fa = (await import(path.join(__dirname, '..', 'src', 'messages.fa.js'))).MESSAGES_FA;
  const dir = path.join(__dirname, '..', 'src', 'messages');
  const locales = fs.readdirSync(dir).filter(f => /^[a-z]{2}\.json$/.test(f)).map(f => f.slice(0, 2));
  assert.ok(locales.length >= 6, `expected the six non-Persian bundles, found ${locales}`);
  const missing = [];
  for (const l of locales) {
    const b = JSON.parse(fs.readFileSync(path.join(dir, `${l}.json`), 'utf8'));
    for (const p of m.DANGER_CHECK_PATHS) {
      for (const k of m.dangerSigns(p)) {
        if (!fa[k]) missing.push(`fa ${k}`);
        if (typeof b[k] !== 'string' || !b[k].trim()) missing.push(`${l} ${k} (missing)`);
        else if (b[k] === fa[k]) missing.push(`${l} ${k} (is the Persian)`);
      }
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'danger signs without a translation:\n' + missing.join('\n'));
});
