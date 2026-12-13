// Guards src/wiki/wikiSearch.js and src/wiki/wiki.synonyms.fa.js (2026-11-01).
//
// The vectors are real searches, shortened from questions Persian women asked on forums (a
// 250-question mapping). Before this module, the whole query had to
// appear as one substring of a title, lead or question, and almost none of these found their article.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src', 'wiki');
const load = async () => {
  const [{ WIKI_ARTICLES }, { WIKI_SYNONYMS }, search] = await Promise.all([
    import(path.join(SRC, 'wiki.fa.js')),
    import(path.join(SRC, 'wiki.synonyms.fa.js')),
    import(path.join(SRC, 'wikiSearch.js')),
  ]);
  return { articles: WIKI_ARTICLES, synonyms: WIKI_SYNONYMS, ...search, index: search.buildSearchIndex(WIKI_ARTICLES) };
};

// [what she types, the article that answers it]. Each must rank in the top three. The list is shared
// with the native apps: scripts/native-content.mjs turns it into the ranked golden they replay.
const QUERIES = require('./fixtures/wiki-search-queries.json');

test('real searches find the article that answers them', async () => {
  const { index, synonyms, searchWiki, articles } = await load();
  const ids = new Set(articles.map(a => a.id));
  for (const [query, expected] of QUERIES.fa) {
    assert.ok(ids.has(expected), `fixture guard: "${expected}" is not a shipped article`);
    const top = searchWiki(index, query, synonyms).slice(0, 3).map(a => a.id);
    assert.ok(top.includes(expected), `«${query}» should rank ${expected} in the top three, got ${top.join(', ')}`);
  }
});

test('English searches work without synonyms', async () => {
  const { buildSearchIndex, searchWiki } = await load();
  const { WIKI_ARTICLES } = await import(path.join(SRC, 'wiki.en.js'));
  const index = buildSearchIndex(WIKI_ARTICLES);
  for (const [query, expected] of QUERIES.en) {
    const top = searchWiki(index, query, []).slice(0, 3).map(a => a.id);
    assert.ok(top.includes(expected), `"${query}" should rank ${expected} in the top three, got ${top.join(', ')}`);
  }
});

test('the native search golden is what this module returns now', async () => {
  // WikiSearch.kt and WikiSearch.swift replay this file; if it is stale, they test yesterday's search.
  const gen = await import(path.join(__dirname, '..', 'scripts', 'native-content.mjs'));
  const fs = require('node:fs');
  const committed = fs.readFileSync(path.join(__dirname, '..', gen.WIKI_SEARCH_GOLDEN), 'utf8');
  assert.equal((await gen.buildFiles())[gen.WIKI_SEARCH_GOLDEN], committed,
    'Stale wiki-search golden: run `node scripts/native-content.mjs`, then the Android and iOS search tests.');
});

test('a title match outranks a match only in a question', async () => {
  const { buildSearchIndex, searchWiki } = await load();
  const inQuestion = { id: 'q', title: 'چیز دیگری', lead: '', items: [{ q: 'کیت تخمک گذاری چیست؟', a: [] }, { q: 'کیت', a: [] }] };
  const inTitle = { id: 't', title: 'کیت تخمک گذاری', lead: '', items: [] };
  const ranked = searchWiki(buildSearchIndex([inQuestion, inTitle]), 'کیت تخمک گذاری', []).map(a => a.id);
  assert.deepEqual(ranked, ['t', 'q']);
});

test('ZWNJ and a typed space are the same word', async () => {
  const { normalizeForSearch } = await load();
  assert.equal(normalizeForSearch('لکه‌بینی'), normalizeForSearch('لکه بینی'));
  assert.equal(normalizeForSearch('بی‌بی‌چک'), normalizeForSearch('بی بی چک'));
  assert.equal(normalizeForSearch('چرخهٔ پريود'), normalizeForSearch('چرخه پریود'), 'hamza, Arabic yeh');
});

test('a phrase matches at a word start, never inside another word', async () => {
  const { searchWiki } = await load();
  const article = { id: 'x', title: 'عنوان', lead: 'به احتمال دیگر', items: [] };
  const { buildSearchIndex } = await load();
  const index = buildSearchIndex([article]);
  assert.deepEqual(searchWiki(index, 'ال دی', [['ال دی']]), [], '«ال دی» must not match inside «احتمال دیگر»');
  assert.equal(searchWiki(index, 'احتمال', []).length, 1, 'control: a real word still matches');
});

test('filler words cannot zero a search that has a real word in it', async () => {
  const { index, synonyms, searchWiki } = await load();
  const withFiller = searchWiki(index, 'تنبلی تخمدان توروخدا بیاین چیکار', synonyms).map(a => a.id);
  assert.ok(withFiller.includes('pcos'), `fillers must be dropped, got ${withFiller.join(', ')}`);
  assert.deepEqual(searchWiki(index, 'توروخدا بیاین', synonyms), [], 'only fillers: an honest empty result');
  assert.equal(searchWiki(index, '  ', synonyms), null, 'an empty box is not a search');
});

test('every synonym group is anchored in the encyclopedia, and no phrase is in two groups', async () => {
  const { index, synonyms, normalizeForSearch } = await load();
  const corpus = index.map(entry => entry.all).join(' ');
  const seen = new Map();
  synonyms.forEach((group, n) => {
    const anchor = normalizeForSearch(group[0]).trim();
    assert.ok(corpus.includes(' ' + anchor), `group ${n}: its first word «${group[0]}» appears nowhere, so the group finds nothing`);
    for (const phrase of group) {
      const key = normalizeForSearch(phrase).trim();
      assert.ok(!seen.has(key), `«${phrase}» is in groups ${seen.get(key)} and ${n}`);
      seen.set(key, n);
    }
  });
});
