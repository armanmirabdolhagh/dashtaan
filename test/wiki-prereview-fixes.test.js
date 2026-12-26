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
    es: 'pastillas de emergencia hasta 5 días', fr: 'pilule d’urgence jusqu’à 5 jours',
    ur: '5 دن تک ہنگامی گولیاں', ps: 'تر ۵ ورځو پورې بیړنۍ ګولۍ',
  };
  const NEW = { fa: '۷۲ ساعت', en: '72 hours', ar: '72 ساعة', es: '72 horas', fr: '72 heures', ur: '72 گھنٹے', ps: '۷۲ ساعتونو' };
  for (const l of Object.keys(OLD)) {
    const text = flat((await load(l)).find(a => a.id === 'myths').items.flatMap(it => it.a));
    assert.ok(!text.includes(OLD[l]), `${l}: the old "pills up to 5 days" sentence is back`);
    assert.ok(text.includes(NEW[l]), `${l}: levonorgestrel's 3-day (72-hour) limit is missing`);
  }
});

test('A1, A2, A5, B3, H1.3 in fa, en, ar and es', async () => {
  const C = {
    fa: { lev: '۷ روز برای قرص ترکیبی، پچ، حلقه یا قرص دروسپیرنون، و ۲ روز', vomit: 'بازهٔ ۴ ساعت', tea: 'در بارداری و برای بچه‌ها', b3: 'دو ساعت پشت سر هم)', d90: '۹۰ روز' },
    en: { lev: '7 days for the combined pill, patch, ring or drospirenone-only pill, and 2 days', vomit: 'go by 4 hours', tea: 'in pregnancy or for children', b3: 'for two hours in a row)', d90: '90 days' },
    ar: { lev: '7 أيام للحبة المركّبة أو اللصقة أو الحلقة أو حبة الدروسبيرينون، ويومين', vomit: 'مدة 4 ساعات', tea: 'أثناء الحمل ولا للأطفال', b3: 'لساعتين متتاليتين)', d90: '90 يومًا' },
    es: { lev: '7 días con la píldora combinada, el parche, el anillo o la de drospirenona sola, y 2 días', vomit: 'plazo de 4 horas', tea: 'no debe tomarse en el embarazo ni darse a los niños', b3: 'durante dos horas seguidas)', d90: '(90 días)' },
  };
  for (const [l, c] of Object.entries(C)) {
    const A = await load(l);
    const missed = A.find(a => a.id === 'missed-pill').items.map(it => flat(it.a)).join('\n');
    assert.ok(missed.includes(c.lev), `${l} A1: condoms after levonorgestrel`);
    assert.ok(missed.includes(c.vomit), `${l} A2: the 4-hour default for vomiting (2 hours until 2026-12-25)`);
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

// 2026-12-25. If she does not know her pill, the LONGEST vomiting window (4 h) is the cautious one: a
// shorter one tells her a pill she lost still counts. (For a LATE pill it is the reverse: 3 h stays.)
// And in week 3 a 28-pill pack has no "break" to skip, so the hormone-free pills must be named.
// French has its own article and is held by french-copy.test.js; ur and ps do not have this one yet.
test('missed-pill: unknown pill means the 4-hour vomiting window; week 3 skips the inactive pills', async () => {
  const C = {
    fa: { four: 'بازهٔ ۴ ساعت', two: 'بازهٔ ۲ ساعت', skip: 'قرص‌های بی‌هورمون (غیرفعال) را کنار بگذار' },
    en: { four: 'go by 4 hours', two: 'go by the 2 hours', skip: 'skip the hormone-free (inactive) pills' },
    ar: { four: 'مدة 4 ساعات', two: 'مدة الساعتين', skip: 'فاتركي الحبات الخالية من الهرمون (غير الفعّالة)' },
    hy: { four: 'առաջնորդվիր 4 ժամով', two: 'առաջնորդվիր 2 ժամով', skip: 'առանց հորմոնի (ոչ ակտիվ) հաբերը մի՛ ընդունիր' },
    es: { four: 'plazo de 4 horas', two: 'plazo de 2 horas', skip: 'sáltate las que no llevan hormonas (las inactivas)' },
  };
  for (const [l, c] of Object.entries(C)) {
    const items = (await load(l)).find(a => a.id === 'missed-pill').items.map(it => flat(it.a));
    assert.ok(items[4].includes(c.four), `${l}: the 4-hour default is missing`);
    assert.ok(!items[4].includes(c.two), `${l}: the 2-hour default is back`);
    assert.ok(items[1].includes(c.skip), `${l}: week 3 does not say to skip the inactive pills`);
  }
});

// 2026-12-21, prereview J1 gap 2. The A4 sentence in es/fr/ur/ps was translated from the English, so it
// carried an Iran-only sentence (where an IUD is fitted in Iran) and es/fr lost ulipristal, which is sold
// in Spain and France. These four files have no website source; they are edited directly.
// Negative control (run 2026-12-21): putting the old fr sentence back in src/wiki/wiki.fr.js fails this
// vector (it stops at the first assertion, the Iran sentence). The ulipristal check was controlled on its
// own the same day: removing only the ulipristal clause, Iran sentence still absent, fails it with
// "es: ulipristal … is missing", and the same in fr alone with "fr: …".
test('J1 gap 2 (myths): no Iran-only IUD sentence in es/fr/ur/ps; es and fr keep ulipristal', async () => {
  const IRAN = { es: 'En Irán, el DIU', fr: 'En Iran, le DIU', ur: 'ایران میں آئی یو ڈی', ps: 'په ایران کې IUD' };
  const ULI = { es: 'la de ulipristal, donde se venda, hasta 5 días', fr: 'la pilule à l’ulipristal, là où elle est vendue, jusqu’à 5 jours' };
  const IUD = { es: 'DIU de cobre hasta 5 días', fr: 'DIU au cuivre jusqu’à 5 jours', ur: '5 دن تک تانبے والا آئی یو ڈی', ps: 'تر ۵ ورځو پورې مسي IUD' };
  for (const l of Object.keys(IRAN)) {
    const myths = (await load(l)).find(a => a.id === 'myths').items.map(it => flat(it.a)).join('\n');
    assert.ok(!myths.includes(IRAN[l]), `${l}: the Iran-only IUD sentence is back`);
    assert.ok(myths.includes(IUD[l]), `${l}: the copper IUD's 5 days is missing`);
    if (ULI[l]) assert.ok(myths.includes(ULI[l]), `${l}: ulipristal (where sold, up to 5 days) is missing`);
  }
});

// 2026-12-21, prereview J1 gap 3. The puberty first-years answer said "a few months" can pass with no
// period right before the 90-day rule, which reads as a contradiction; now "a month or two". And the
// adolescent pain-guide dose line uses the guide's spoken register («بستگی داره»).
// Negative control (run 2026-12-21): restoring «چند ماه» in src/wiki/wiki.fa.js fails this vector.
test('J1 gap 3: "a month or two" before the 90-day rule (fa/en/ar); spoken dose line (fa)', async () => {
  const OLD = { fa: 'یکی دو پریود اول چند ماه خبری', en: 'sometimes a few months pass', ar: 'تمرّ بضعة أشهر' };
  const NEW = { fa: 'یکی دو پریود اول یکی دو ماه خبری نمی‌شود', en: 'sometimes a month or two pass', ar: 'يمرّ شهر أو شهران من دون دورة' };
  for (const l of Object.keys(OLD)) {
    const text = (await load(l)).find(a => a.id === 'puberty-menarche').items.map(it => flat(it.a)).join('\n');
    assert.ok(!text.includes(OLD[l]), `${l}: "a few months" is back`);
    assert.ok(text.includes(NEW[l]), `${l}: "a month or two" is missing`);
  }
  const fa = (await import(path.join(__dirname, '..', 'src', 'messages.fa.js'))).MESSAGES_FA;
  assert.equal(fa['painReliefGuide.adolescent.doseLine'], 'دوز برای زیر ۱۶ سال به سن و وزن بستگی داره؛ از داروساز بپرس');
});
