// Wiki search, as a pure module so it can be tested without mounting the tab.
//
// WHY THIS EXISTS (2026-11-01). Mapping 250 real questions from Persian forums against the app showed
// that most of what women ask is already answered, but under words they do not type: the app says
// «PCOS» where they say «تنبلی تخمدان», «لکه‌بینی» (with a ZWNJ) where they type «لکه بینی», and
// never says «بی‌بی‌چک» at all. The old search matched the WHOLE query as one substring of a title,
// lead or question, so a natural query such as «لکه بینی قهوه ای» found nothing even though an
// article answers it. Three changes fix that:
//   1. Normalisation that treats ZWNJ as a space, so «لکه‌بینی», «لکه بینی» and «لکه‌ بینی» agree.
//   2. Word-by-word matching across the WHOLE article (answers included), ranked by how many words
//      matched, so one colloquial filler word cannot zero the result.
//   3. Per-locale synonym groups (src/wiki/wiki.synonyms.<locale>.js): a phrase in the query is
//      expanded to every phrase in its group.
//
// Articles are ranked by how many query words they match and only the best-matching ones are shown,
// so a word that occurs nowhere in the encyclopedia («چیکار», «توروخدا», a typo) cannot zero the result.

// Two-letter words in a typed query are almost always fillers («کی», «چی», «ای», «یه») and, matched
// at a word start, hit most of the encyclopedia. Synonym phrases are exempt: «ld» still works.
const MIN_TOKEN_LENGTH = 3;
const HEADLINE_WEIGHT = 3;

// Persian and Arabic forms of the same letters, diacritics, tatweel, and joiners. ZWNJ becomes a
// SPACE rather than vanishing: users type a space where the text has a ZWNJ, never the reverse.
export function normalizeForSearch(text) {
  if (typeof text !== 'string') return '';
  return ' ' + text
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ةۀ]/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u055A-\u055C\u055E]/g, '') // Armenian ՚ ՛ ՜ ՞ are written inside the word («ինչպե՞ս»)
    .replace(/\u200C|\u200D|\u00A0/g, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim() + ' ';
}

function collectText(node, out) {
  if (Array.isArray(node)) { node.forEach(child => collectText(child, out)); return; }
  if (node && typeof node === 'object') {
    if (typeof node.t === 'string') out.push(node.t);
    if (node.lines) collectText(node.lines, out);
  }
}

// One normalised string for the headline fields (title, lead, questions) and one for everything.
export function buildSearchIndex(articles) {
  return articles.map(article => {
    const headline = [article.title, article.lead, ...article.items.map(item => item.q)].join(' ');
    const body = [];
    article.items.forEach(item => collectText(item.a, body));
    return {
      article,
      title: normalizeForSearch(article.title),
      headline: normalizeForSearch(headline),
      all: normalizeForSearch(headline + ' ' + body.join(' ')),
    };
  });
}

// A term matches at a WORD START: «ال دی» must not match inside «احتمال دیگر», but «پریود» should
// match «پریودم». Haystacks and phrases are both space-padded by normalizeForSearch.
function containsWordStart(haystack, phrase) {
  return haystack.includes(' ' + phrase);
}

function normalizeGroups(groups) {
  return groups.map(group => group.map(phrase => normalizeForSearch(phrase).trim()).filter(Boolean));
}

// Splits the query into terms. Each term is a list of alternatives, any one of which satisfies it.
// Longest synonym phrases are taken first so «تست بارداری» wins over «بارداری».
export function parseQuery(query, synonymGroups = []) {
  let rest = normalizeForSearch(query);
  const terms = [];
  const phrases = normalizeGroups(synonymGroups)
    .flatMap(group => group.map(phrase => ({ phrase, group })))
    .sort((x, y) => y.phrase.length - x.phrase.length);
  for (const { phrase, group } of phrases) {
    if (!rest.includes(' ' + phrase + ' ')) continue;
    rest = rest.split(' ' + phrase + ' ').join(' ');
    if (!terms.some(term => term === group)) terms.push(group);
  }
  rest.trim().split(' ')
    .filter(token => token.length >= MIN_TOKEN_LENGTH)
    .forEach(token => terms.push([token]));
  return terms;
}

function termMatches(haystack, term) {
  return term.some(alternative => containsWordStart(haystack, alternative));
}

function countOccurrences(haystack, term) {
  return term.reduce((sum, alternative) => sum + haystack.split(' ' + alternative).length - 1, 0);
}

// Within the best-matching articles, the one that is ABOUT the query names its words in its TITLE
// first, then in its lead and questions, and mentions them often. Title before headline (2026-11-01,
// step 10 of the question-mapping plan): an article whose title is «کیت تخمک‌گذاری» must outrank one
// that only asks about it in a question.
function relevance(entry, terms) {
  return terms.reduce((sum, term) =>
    sum + HEADLINE_WEIGHT * countOccurrences(entry.headline, term) + countOccurrences(entry.all, term), 0);
}

// Returns articles ranked best-first, or null for an empty query. An article is returned only when
// it matches the most terms any article matches, so a query that one article answers in
// full does not drown in articles that share a single word with it.
export function searchWiki(index, query, synonymGroups = []) {
  const terms = parseQuery(query, synonymGroups);
  if (!terms.length) return null;
  const scored = index.map(entry => ({
    article: entry.article,
    matched: terms.filter(term => termMatches(entry.all, term)).length,
    titleMatched: terms.filter(term => termMatches(entry.title, term)).length,
    headlineMatched: terms.filter(term => termMatches(entry.headline, term)).length,
    relevance: relevance(entry, terms),
  }));
  const best = Math.max(...scored.map(s => s.matched));
  if (best === 0) return [];
  return scored
    .filter(s => s.matched === best)
    .sort((x, y) => (y.titleMatched - x.titleMatched) || (y.headlineMatched - x.headlineMatched) || (y.relevance - x.relevance))
    .map(s => s.article);
}
