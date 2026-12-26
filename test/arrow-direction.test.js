// Guard: every arrow glyph in every message bundle points the right way for its script direction.
//
// Why (2026-09-27). ← and → are not mirrored by the bidi algorithm, so the glyph a translator
// types is the glyph she sees. The bundles had drifted into disagreeing with themselves: Persian
// «بعدی ←» on the DRSP card but «بعدی →» in onboarding, a «← برگرد» back button pointing FORWARD in
// an RTL flow, and English "→ Back to list". Arabic was right everywhere, which is what showed the
// convention was intended and simply never guarded.
//
// The rule, derived rather than listed per key:
//   - a key whose last segment is a back/previous action gets the BACKWARD arrow;
//   - every other arrow (next, start, "go to", and breadcrumbs like «تنظیمات ← …») is FORWARD.
//   - forward points in reading direction: → in LTR, ← in RTL. Backward is the opposite.
// Direction comes from locale-core.js's own isRtl(), the same source <html dir> uses.
//
// Negative-controlled 2026-09-27: restoring the old «← برگرد» in messages.fa.js fails the fa vector
// naming onboarding.footer.backButton; restoring English "→ Back to list" fails the en vector.

const test = require('node:test');
const assert = require('node:assert/strict');

const BUNDLES = {
  fa: ['../src/messages.fa.js', 'MESSAGES_FA'],
  ar: ['../src/messages.ar.js', 'MESSAGES_AR'],
  ur: ['../src/messages.ur.js', 'MESSAGES_UR'],
  ps: ['../src/messages.ps.js', 'MESSAGES_PS'],
  en: ['../src/messages.en.js', 'MESSAGES_EN'],
  es: ['../src/messages.es.js', 'MESSAGES_ES'],
  fr: ['../src/messages.fr.js', 'MESSAGES_FR'],
  hy: ['../src/messages.hy.js', 'MESSAGES_HY'],
};
const BACKWARD_KEY = /\.(back|backButton|prev|prevButton|previous)$/;
const ARROWS = /[←→]/g;

function expectedArrow(key, rtl) {
  const forward = rtl ? '←' : '→';
  const backward = rtl ? '→' : '←';
  return BACKWARD_KEY.test(key) ? backward : forward;
}

for (const [locale, [file, name]] of Object.entries(BUNDLES)) {
  test(`arrows point the right way in the ${locale} bundle`, async () => {
    const { isRtl } = await import('../src/locale-core.js');
    const messages = (await import(file))[name];
    assert.ok(messages && Object.keys(messages).length > 100, `fixture guard: ${locale} bundle did not load`);
    const rtl = isRtl(locale);
    const wrong = [];
    let seen = 0;
    for (const [key, value] of Object.entries(messages)) {
      if (typeof value !== 'string') continue;
      const want = expectedArrow(key, rtl);
      for (const glyph of value.match(ARROWS) || []) {
        seen++;
        if (glyph !== want) wrong.push(`${key}: has ${glyph}, ${rtl ? 'RTL' : 'LTR'} wants ${want} — «${value}»`);
      }
    }
    assert.ok(seen > 0, `fixture guard: no arrows found in ${locale} — did the bundle shape change?`);
    assert.deepEqual(wrong, [], `${wrong.length} arrow(s) point the wrong way in ${locale}:\n${wrong.join('\n')}`);
  });
}
