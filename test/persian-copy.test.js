// Persian copy keeps the voice of the 2026-12-24 pass: «تو», no long dash
// joining sentences, no needless kasra, and never «لزوماً یعنی … نیست», which reads as "nothing is wrong".
// Negative controls: see the last test, which feeds each rule a sentence it must reject.
const test = require('node:test');
const assert = require('node:assert/strict');

const KASRA = '\u0650';
const LETTER = '\u0600-\u06FF\u200c';

/** «کِی» (when) keeps its kasra, because «کی» alone also means "who" in spoken Persian. */
const withoutSpokenWhen = text => text.replaceAll(`ک${KASRA}ی`, 'کی');

const RULES = {
  'a needless kasra': text => withoutSpokenWhen(text).includes(KASRA),
  'a long dash inside a sentence': text => /[\u0600-\u06FF»)]\s*—\s*\S/.test(text),
  'the formal «شما»': text => new RegExp(`(^|[^${LETTER}])شما([^${LETTER}ٔ]|$)`).test(text),
  'the ambiguous «لزوماً یعنی»': text => text.includes('لزوماً یعنی'),
};

const ALLOWED = new Set([
  'drsp.reportGrid.introBody', // text for her doctor, approved wording
]);

/** Written to both parents together, so its «شما» is a plural. */
const PLURAL_ARTICLE = 'parents-puberty-guide';

const brokenRules = text => Object.keys(RULES).filter(name => RULES[name](text));

const collectStrings = value => {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(collectStrings) : [];
};

test('Persian interface text follows the copy rules', async () => {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  const broken = Object.entries(MESSAGES_FA)
    .filter(([key]) => !ALLOWED.has(key))
    .flatMap(([key, text]) => brokenRules(text).map(rule => `${key}: ${rule}`));
  assert.deepEqual(broken, []);
});

test('the allowlist holds no key that no longer needs it', async () => {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  const stale = [...ALLOWED].filter(key => brokenRules(MESSAGES_FA[key] ?? '').length === 0);
  assert.deepEqual(stale, []);
});

test('Persian articles follow the copy rules', async () => {
  const { WIKI_ARTICLES } = await import('../src/wiki/wiki.fa.js');
  // `sources` quotes titles as published.
  const broken = WIKI_ARTICLES.flatMap(({ id, title, lead, items }) =>
    collectStrings([title, lead, items.map(({ q, a }) => [q, a])])
      .flatMap(text => brokenRules(text)
        .filter(rule => !(id === PLURAL_ARTICLE && rule === 'the formal «شما»'))
        .map(rule => `${id}: ${rule}: ${text.slice(0, 60)}`)));
  assert.deepEqual(broken, []);
});

test('each rule rejects the sentence it exists for', () => {
  assert.deepEqual(brokenRules('دردِ پریود'), ['a needless kasra']);
  assert.deepEqual(brokenRules('این طبیعی است — نگران نباش'), ['a long dash inside a sentence']);
  assert.deepEqual(brokenRules('سیکل شما'), ['the formal «شما»']);
  assert.deepEqual(brokenRules('این لزوماً یعنی مشکلی نیست'), ['the ambiguous «لزوماً یعنی»']);
  assert.deepEqual(brokenRules('کِی پیش پزشک برم؟ شمارهٔ مطب رو بزن'), []);
});
