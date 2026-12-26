// The French copy as a French reader expects it (2026-12-24 copy pass). The app says «vous»; the
// articles said «tu» until then, and a few English strings had shipped inside the French bundle.
const test = require('node:test');
const assert = require('node:assert/strict');

const LETTER = 'A-Za-zÀ-ÖØ-öø-ÿœŒ';
// Speech to a partner, a mother's or a friend's words: «tu» is right there. So are quotations by named authors.
const SPOKEN_TU = ['tu es encore jeune', 'Je peux te toucher ici', 'tu t’y prends mal', 'pourquoi tu réagis',
  'Tu as tout le temps qu’il te faut', 'regarde doucement autour de toi', 'bouge un peu tes orteils', 'se tenir la main t’aiderait'];
const TU = new RegExp(`(?<![${LETTER}’-])(tu|toi|tes|te|t’)(?![${LETTER}])|(?<![${LETTER}])t’(?=[aeiouyéêh])`, 'i');

function strings(node, path, out) {
  if (typeof node === 'string') out.push([path, node]);
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (!['sources', 'href', 'id', 'key', 'color'].includes(key)) strings(value, `${path}.${key}`, out);
    }
  }
  return out;
}

async function frenchCopy() {
  const modules = ['messages.fr', 'content.fr', 'wiki/wiki.fr', 'screening/screening.fr', 'breastCheck/breastGuide.fr', 'games/gamesContent.fr'];
  const out = [];
  for (const m of modules) strings({ ...(await import(`../src/${m}.js`)) }, m, out);
  return out;
}

const isAuthorQuote = ([path, text]) => path.includes('DAILY_QUOTES') && !text.endsWith('(Dashtaan)');

test('French copy says «vous» everywhere except in quoted speech and share messages', async () => {
  const bad = (await frenchCopy())
    .filter(s => !isAuthorQuote(s) && !s[0].includes('.share.'))
    .filter(([, text]) => TU.test(SPOKEN_TU.reduce((t, phrase) => t.replace(phrase, ''), text)));
  assert.deepEqual(bad, []);
});

test('French punctuation: typographic apostrophes, and no space that can break before : ; ! ? »', async () => {
  const bad = (await frenchCopy()).filter(([, text]) => new RegExp(`[${LETTER}]'[${LETTER}]|[^\\s] [:;!?»](\\s|$)|« `).test(text));
  assert.deepEqual(bad, []);
});

test('no English sentence is left in the French bundle', async () => {
  const { MESSAGES_FR: fr } = await import('../src/messages.fr.js');
  const { MESSAGES_EN: en } = await import('../src/messages.en.js');
  const bad = Object.keys(fr).filter(k => fr[k] === en[k] && /[a-z]+ [a-z]{2,}/i.test(fr[k]));
  assert.deepEqual(bad, []);
});

// 2026-12-24 (the maintainers): in French, advice that differs by country follows French guidance, not the
// American, British or Iranian text it was translated from.
const wikiArticle = async id => {
  const { WIKI_ARTICLES } = await import('../src/wiki/wiki.fr.js');
  return JSON.stringify(WIKI_ARTICLES.find(article => article.id === id)).replace(/\u00a0/g, ' ');
};

test('French cervical screening follows HAS/INCa: from 25, HPV test every 5 years from 30, never from 21', async () => {
  const { SCREENING_TOOLS, PER_TOOL_RESULT } = await import('../src/screening/screening.fr.js');
  const [age] = SCREENING_TOOLS.cervical.questions;
  assert.deepEqual(age.options, ['Moins de 25 ans', 'De 25 à 29 ans', 'De 30 à 65 ans', 'Plus de 65 ans']);
  const { chain } = PER_TOOL_RESULT.cervical;
  for (const step of [1, 3, 8]) assert.match(chain[step].msg, /25/);
  for (const step of [9, 10]) assert.match(chain[step].msg, /test HPV tous les 5 ans/);
  assert.equal(chain[2].cls, null, 'a pregnant user may be due, so «no test needed now» may not head her answer');
  assert.doesNotMatch(JSON.stringify([SCREENING_TOOLS.cervical, chain]), /21/);
  assert.match(await wikiArticle('first-gynecologist-visit'), /commence à 25 ans/);
});

test('French missed-pill article keeps the French limits (12 h, 3 h, patch 24 h), not the British 48 h', async () => {
  const text = await wikiArticle('missed-pill');
  for (const limit of ['moins de 12 heures de retard', 'jusqu’à 3 heures de retard', 'décollé depuis moins de 24 heures', 'sorti depuis moins de 3 heures', 'dans les 5 jours avant l’oubli']) {
    assert.ok(text.includes(limit), `missing: ${limit}`);
  }
  assert.doesNotMatch(text, /pendant 2 jours/);
});

test('no French article sends her to 115: in France that number is the homelessness line', async () => {
  const { WIKI_ARTICLES } = await import('../src/wiki/wiki.fr.js');
  assert.doesNotMatch(JSON.stringify(WIKI_ARTICLES).replace(/"href":"[^"]*"/g, ''), /\b115\b/);
});

test('French breast and bone advice follows French guidance, not general or American ages', async () => {
  const { BREAST_GUIDE } = await import('../src/breastCheck/breastGuide.fr.js');
  const { YESNO_RESULT } = await import('../src/screening/screening.fr.js');
  assert.match(BREAST_GUIDE.screening.text, /dès 25 ans/);
  assert.match(BREAST_GUIDE.screening.text, /de 50 à 74 ans, de faire une mammographie tous les 2 ans/);
  assert.doesNotMatch(BREAST_GUIDE.screening.text, /[34]0 ans/);
  assert.doesNotMatch(YESNO_RESULT.iof.ageOnlyMsg, /américain|65 ans/);
});

test('French contraception after 40 keeps the French limits: combined methods stop at 50, no hormone test on hormonal contraception', async () => {
  const text = await wikiArticle('menopause');
  assert.ok(text.includes('à arrêter à 50 ans'));
  assert.ok(text.includes('méningiome'));
  assert.ok(text.includes('ne recommandent pas ces dosages'));
});
