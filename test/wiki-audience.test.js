// Guards src/wiki/wikiAudience.js — the adolescent allowlist for the wiki (2026-11-01).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src', 'wiki');
const load = () => import(path.join(SRC, 'wikiAudience.js'));

test('every shipped article is classified in exactly one list, in every locale', async () => {
  const { TEEN_VISIBLE_ARTICLES, ADULT_ONLY_ARTICLES } = await load();
  const teen = new Set(TEEN_VISIBLE_ARTICLES);
  const adult = new Set(ADULT_ONLY_ARTICLES);
  for (const id of teen) assert.ok(!adult.has(id), `${id} is in both lists`);
  for (const loc of ['fa', 'en', 'ar', 'ur', 'ps', 'es', 'fr', 'hy']) {
    const { WIKI_ARTICLES } = await import(path.join(SRC, `wiki.${loc}.js`));
    for (const a of WIKI_ARTICLES) {
      assert.ok(teen.has(a.id) || adult.has(a.id),
        `${loc}/${a.id} is unclassified: an adolescent cannot see it until it is added to one list in wikiAudience.js`);
    }
  }
  const { WIKI_ARTICLES: fa } = await import(path.join(SRC, 'wiki.fa.js'));
  const shipped = new Set(fa.map(a => a.id));
  for (const id of [...teen, ...adult]) assert.ok(shipped.has(id), `"${id}" is not a shipped article (typo or removed)`);
});

test('an adolescent sees only the allowlist; everyone else sees everything', async () => {
  const { articlesForReader } = await load();
  const articles = [{ id: 'puberty-menarche' }, { id: 'anal-safety' }, { id: 'a-new-article-nobody-classified' }];
  assert.deepEqual(articlesForReader(articles, 'menarche').map(a => a.id), ['puberty-menarche'],
    'fails closed: an unclassified article is hidden from her');
  for (const stage of ['reproductive', 'pregnant', 'postpartum', 'perimenopause', 'undisclosed', null, undefined]) {
    assert.equal(articlesForReader(articles, stage).length, 3, `${stage}: nothing hidden`);
  }
});

test('the protective answers stay visible to an adolescent', async () => {
  const { TEEN_VISIBLE_ARTICLES } = await load();
  for (const id of ['pregnancy-tests', 'missed-pill', 'contraception', 'puberty-menarche', 'first-gynecologist-visit']) {
    assert.ok(TEEN_VISIBLE_ARTICLES.includes(id), `${id} must stay visible to her`);
  }
});
