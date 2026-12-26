// A bundle value may never BE its own key (2026-09-22).
//
// THE BUG THIS EXISTS FOR. 31 keys in each of the six non-Persian bundles held the key string as
// the value — `"twin.action.hiit.desc": "twin.action.hiit.desc"` — so `t()` returned the identifier
// and a user read «twin.action.hiit.desc» on screen. 186 strings in total, four of them live on the
// Tests page in every non-Persian locale, including the label on a lab input.
//
// WHY EVERY EXISTING GUARD MISSED IT, which is the part worth keeping. i18n.test.js's six coverage
// checks and pending-translation.test.js both ask `Object.hasOwn(bundle, key)`. The key WAS present,
// so it counted as translated. And `t()`'s Persian fallback only fires on an ABSENT key, so it never
// fired either: the bundle had an answer, the answer was the question. Nothing was missing, nothing
// threw, and every guard was green.
//
// The lesson generalises past i18n: a coverage guard that checks for presence says nothing about
// content, and the cheap way to make it green is to put something — anything — in the slot. This
// repo already learned that once, when a Persian->Pashto substitution script scored 100% key
// coverage with values that were still Persian. Same guard, same blind spot, different filler.

const test = require('node:test');
const assert = require('node:assert/strict');

const BUNDLES = [['ar', 'MESSAGES_AR'], ['ur', 'MESSAGES_UR'], ['ps', 'MESSAGES_PS'],
                 ['en', 'MESSAGES_EN'], ['es', 'MESSAGES_ES'], ['fr', 'MESSAGES_FR'], ['hy', 'MESSAGES_HY']];

const load = async () => {
  const out = {};
  for (const [code, exp] of BUNDLES) out[code] = (await import(`../src/messages.${code}.js`))[exp];
  out.fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  return out;
};

test('control: the bundles loaded and actually contain keys', async () => {
  // Without this, a failed import gives six empty objects and the vector below passes by finding
  // nothing — the exact shape of guard this repo keeps being bitten by.
  const all = await load();
  for (const code of Object.keys(all)) {
    assert.ok(Object.keys(all[code] || {}).length > 500,
      `${code} bundle looks empty (${Object.keys(all[code] || {}).length} keys) — this guard is inert`);
  }
});

test('no message value is identical to its own key, in any bundle', async () => {
  const all = await load();
  const offenders = [];
  for (const code of Object.keys(all)) {
    for (const [k, v] of Object.entries(all[code])) {
      if (v === k) offenders.push(`${code}: ${k}`);
    }
  }
  assert.deepEqual(offenders, [],
    'these keys resolve to themselves, so t() renders a dotted identifier on screen:\n' +
    offenders.join('\n') +
    '\n\nThis is NOT a missing-key case and the coverage guards cannot see it: the key is present, ' +
    'so it counts as translated, and the Persian fallback never fires because the bundle has an ' +
    'answer. Either write the value, or DELETE the key from that bundle so the Persian fallback ' +
    'does its job and test/pending-translation.cjs counts the gap honestly.');
});

test('no value is merely the key with the surface prefix stripped', async () => {
  // The near-miss version: 'hiit.desc' as the value of 'twin.action.hiit.desc'. It renders a
  // slightly shorter identifier and would sail past the exact-match check above.
  const all = await load();
  const offenders = [];
  for (const code of Object.keys(all)) {
    for (const [k, v] of Object.entries(all[code])) {
      if (typeof v !== 'string' || v === k) continue;
      // Only a DOTTED, space-free suffix counts. An earlier version also flagged any value equal
      // to the key's last segment, which is a false positive by construction: «left» is the correct
      // English value for insights.painPattern.side.left. A guard that cries wolf on correct copy
      // gets deleted by the next person, so it is narrowed to the shape that can only be an
      // identifier.
      if (v.includes('.') && !v.includes(' ') && k.endsWith(v)) {
        offenders.push(`${code}: ${k} -> ${v}`);
      }
    }
  }
  assert.deepEqual(offenders, [],
    'these values look like a truncated form of their own key:\n' + offenders.join('\n'));
});
