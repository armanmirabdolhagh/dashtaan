// Illustrations are keyed by QUESTION INDEX (getWikiIllustration in src/wiki/wikiIllustrations.jsx,
// and the native manifest generated from it). A question inserted in front of an illustrated one on
// the website moves every later picture onto the wrong answer, and nothing else notices: the index
// still exists, the picture still renders. Found 2026-11-01, when an ovulation-kit question placed
// second in `conception` would have put the mucus drawing under the sperm answer.
//
// This pins the question each drawing was made for (Persian is the source locale). If a website edit
// moves a question on purpose, update getWikiIllustration's index AND this table in the same change.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DRAWN_FOR = {
  'cycle-fundamentals:1': 'چهار فازِ چرخه دقیقاً چه هستند؟',
  'bleeding-volume:0': 'مرزهایِ دقیقِ «طبیعی»، «سنگین»، و «کم» چیست؟',
  'conception:0': '«بازهٔ باروری» دقیقاً چند روز است؟',
  'conception:1': 'چرا پیش‌بینیِ روزِ تخمک‌گذاری فقط از روی طولِ چرخه‌های قبلی سخت است؟',
  'conception:2': 'ترشحاتِ دهانهٔ رحم چطور نشانهٔ باروری است؟',
  'conception:5': 'لقاح دقیقاً چطور اتفاق می‌افتد؟',
  'vaginal-microbiome:1': 'این تمیزکاریِ طبیعی دقیقاً چطور کار می‌کند؟',
  'contraception:0': '«استفادهٔ کامل» و «استفادهٔ واقعی» چه فرقی دارند؟',
  'freeze-grounding:0': '«فریزشدن» یا «رفتن» حینِ رابطه دقیقاً چیست؟',
  'first-time:1': 'شکلِ پردهٔ بکارت در همه یکسان است؟',
  'cycle-exercise:0': 'آیا قدرتِ بدن در فازهای مختلفِ چرخه فرق می‌کند؟',
  'healthy-sexual-dynamics:1': '«ترمز» و «گاز»ِ میلِ جنسی یعنی چه؟',
  'toy-safety:0': 'چه فرقی بینِ جنسِ «ایمن» و «پرخطر» وجود دارد؟',
  'anatomy:0': 'کلیتوریس چیست و فقط همان بخشِ بیرونی است؟',
  'anatomy:2': 'لابیا (لب‌های واژن) چرا شکل‌شان با هم فرق دارد؟',
};

const illustrated = () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'wiki', 'wikiIllustrations.jsx'), 'utf8');
  return [...src.matchAll(/articleId === '([a-z-]+)' && itemIndex === (\d+)/g)].map(m => `${m[1]}:${m[2]}`);
};

test('every illustrated question index is pinned here (the regex still finds the dispatcher)', () => {
  const found = illustrated();
  assert.ok(found.length > 0, 'getWikiIllustration\'s shape changed: this guard no longer sees it');
  assert.deepEqual([...found].sort(), Object.keys(DRAWN_FOR).sort());
});

test('each drawing still sits under the question it was drawn for', async () => {
  const { WIKI_ARTICLES } = await import(path.join(__dirname, '..', 'src', 'wiki', 'wiki.fa.js'));
  for (const key of illustrated()) {
    const [id, index] = key.split(':');
    const article = WIKI_ARTICLES.find(a => a.id === id);
    assert.ok(article, `${id} is not shipped`);
    assert.equal(article.items[Number(index)]?.q, DRAWN_FOR[key], `${key}: a question was inserted in front of this drawing`);
  }
});
