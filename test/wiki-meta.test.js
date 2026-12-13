// Guards src/wiki/wikiMeta.js — the read-time estimate added 2026-09-02
// (WIKI_UI_AND_COPY_SPEC.md's "read time" meta badge). Real ESM module, loaded via dynamic
// import() rather than require(), which would throw ERR_REQUIRE_ESM.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const METAJS = path.join(__dirname, '..', 'src', 'wiki', 'wikiMeta.js');
const FAJS = path.join(__dirname, '..', 'src', 'wiki', 'wiki.fa.js');
const ARJS = path.join(__dirname, '..', 'src', 'wiki', 'wiki.ar.js');

test('wiki meta: estimateReadMinutes has a 1-minute floor and grows with real word count', async () => {
  const { estimateReadMinutes, wordCount } = await import(METAJS);
  const short = { title: 'ت', lead: 'یک جملهٔ کوتاه.', items: [] };
  assert.equal(estimateReadMinutes(short), 1, 'a near-empty article must floor to 1 minute, never 0');

  // A synthetic long article: 900 words of lead text should land well above the 1-minute floor at
  // the documented ~180 words/minute rate (900/180 = 5).
  const longLead = new Array(900).fill('کلمه').join(' ');
  assert.equal(wordCount(longLead), 900, 'fixture guard: the synthetic lead must really be 900 words');
  const long = { title: 'ت', lead: longLead, items: [] };
  assert.equal(estimateReadMinutes(long), 5);
});

test('wiki meta: estimateReadMinutes counts question and answer text, not just the lead', async () => {
  const { estimateReadMinutes } = await import(METAJS);
  const words = w => new Array(w).fill('کلمه').join(' ');
  const withoutItems = { title: 't', lead: words(50), items: [] };
  const withItems = {
    title: 't', lead: words(50),
    items: [{ q: words(50), a: [{ lines: [[{ t: words(500) }]] }] }],
  };
  // Negative control: if estimateReadMinutes only read title+lead and ignored items entirely, both
  // would come out equal (1 minute each) — this fails that regression specifically.
  assert.ok(estimateReadMinutes(withItems) > estimateReadMinutes(withoutItems),
    'an article whose Q&A items carry hundreds of words must estimate longer than one with none');
});

test('wiki meta: every real shipped article (both locales) gets a sane, non-fabricated estimate', async () => {
  const { estimateReadMinutes } = await import(METAJS);
  for (const modPath of [FAJS, ARJS]) {
    const { WIKI_ARTICLES } = await import(modPath);
    assert.ok(WIKI_ARTICLES.length > 0, `fixture guard: ${modPath} has no articles`);
    for (const a of WIKI_ARTICLES) {
      const n = estimateReadMinutes(a);
      assert.ok(n >= 1, `${a.id}: estimateReadMinutes must be >= 1, got ${n}`);
      // A real article (title+lead+several Q&A items) should not come back absurdly long — a
      // ceiling check against a plainly-wrong word-counting bug (e.g. counting characters instead
      // of words, which would inflate this by roughly the average word length).
      assert.ok(n < 60, `${a.id}: estimateReadMinutes looks implausible (${n} minutes) — check wordCount isn't counting characters`);
    }
  }
});
