// The wiki fixes from the 2026-12-10 clinical pre-review (A1, A2, A4, A5, B3, H1.3),
// checked in the GENERATED data the app renders (src/wiki/wiki.<locale>.js), so a re-extraction from
// an unfixed website copy fails here. The website itself is outside git.
//
// Negative control (run 2026-12-10): restoring the old Persian wild-carrot sentence in
// website/fa/wiki-myths.html and re-running scripts/extract-wiki.cjs fails the A4 vector for fa.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const load = async l => (await import(path.join(__dirname, '..', 'src', 'wiki', `wiki.${l}.js`))).WIKI_ARTICLES;
const flat = blocks => (blocks || []).map(b => b.lines.map(line => line.map(r => r.t).join('')).join('\n')).join('\n');
const answer = (articles, id, pick) => {
  const art = articles.find(a => a.id === id);
  assert.ok(art, `article ${id}`);
  const hits = art.items.map(it => flat(it.a)).filter(pick);
  assert.equal(hits.length, 1, `${id}: expected one matching answer, got ${hits.length}`);
  return hits[0];
};

test('A4 (myths): emergency pills are no longer "up to 5 days", in all seven locales', async () => {
  // The sentence each locale used to carry, and a marker the fixed one must carry (3 days / 72 h).
  const OLD = {
    fa: 'قرص‌های اورژانسی تا ۵ روز', en: 'emergency pills up to 5 days', ar: 'أو حبوب الطوارئ حتى 5 أيام',
    es: 'pastillas de emergencia hasta 5 días', fr: "pilule d'urgence jusqu'à 5 jours",
    ur: '5 دن تک ہنگامی گولیاں', ps: 'تر ۵ ورځو پورې بیړنۍ ګولۍ',
  };
  const NEW = { fa: '۷۲ ساعت', en: '72 hours', ar: '72 ساعة', es: '72 horas', fr: '72 heures', ur: '72 گھنٹے', ps: '۷۲ ساعتونو' };
  for (const l of Object.keys(OLD)) {
    const text = flat((await load(l)).find(a => a.id === 'myths').items.flatMap(it => it.a));
    assert.ok(!text.includes(OLD[l]), `${l}: the old "pills up to 5 days" sentence is back`);
    assert.ok(text.includes(NEW[l]), `${l}: levonorgestrel's 3-day (72-hour) limit is missing`);
  }
});

test('A1, A2, A5, B3, H1.3 in fa, en and ar', async () => {
  const C = {
    fa: { lev: 'تا ۷ روز (برای قرصِ فقط‌پروژسترونی ۲ روز)', vomit: 'بازهٔ ۲ ساعت', tea: 'در بارداری و برای بچه‌ها', b3: 'دو ساعت پشتِ سرِ هم)', d90: '۹۰ روز' },
    en: { lev: 'for 7 days (2 days for a progestogen-only pill)', vomit: 'go by the 2 hours', tea: 'in pregnancy or for children', b3: 'for two hours in a row)', d90: '90 days' },
    ar: { lev: '7 أيام (يومين إذا كانت حبتكِ من حبوب البروجستيرون فقط)', vomit: 'مدة الساعتين', tea: 'أثناء الحمل ولا للأطفال', b3: 'لساعتين متتاليتين)', d90: '90 يومًا' },
  };
  for (const [l, c] of Object.entries(C)) {
    const A = await load(l);
    const missed = A.find(a => a.id === 'missed-pill').items.map(it => flat(it.a)).join('\n');
    assert.ok(missed.includes(c.lev), `${l} A1: condoms after levonorgestrel`);
    assert.ok(missed.includes(c.vomit), `${l} A2: the 2-hour default for vomiting`);
    const myths = A.find(a => a.id === 'myths').items.map(it => flat(it.a)).join('\n');
    assert.ok(myths.includes(c.tea), `${l} A5: pennyroyal tea not in pregnancy or for children`);
    const ended = A.find(a => a.id === 'pregnancy-ended').items.map(it => flat(it.a)).join('\n');
    assert.ok(ended.includes(c.b3), `${l} B3: one heavy-bleeding threshold`);
    for (const id of ['puberty-menarche', 'parents-puberty-guide']) {
      assert.ok(A.find(a => a.id === id).items.some(it => flat(it.a).includes(c.d90)), `${l} H1.3: ${id} names the 90-day rule`);
    }
  }
  assert.ok(answer(await load('fa'), 'missed-pill', t => t.includes('استفراغ')).includes('لینسترنول'));
});
