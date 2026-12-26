// The app and guide string fixes from the 2026-12-10 clinical pre-review, batch 6:
// I1 (one clot size, "bigger than a coin, about 2.5 cm"), H1.2 (the self-check's "see a doctor" tier
// at every 1–2 hours, not the emergency threshold), H1.5 (the precaution box names the legend label
// she will actually see), H1.6 (LAM does not claim to track feeding), F5 C2 (the leg-pain note's
// emergency sentence) and I2 (the over-70-kg levonorgestrel note: take it anyway, never double it).
//
// Negative controls (run 2026-12-10): putting the old onboarding label back in en, or swapping the
// en legend label, fails H1.5; restoring "in less than an hour" in content.fa.js fails H1.2; adding
// "double" to the en levonorgestrel note fails I2.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const LOCALES = ['fa', 'en', 'ar', 'es', 'fr', 'ur', 'ps', 'hy'];
const src = p => path.join(__dirname, '..', 'src', p);
const msgs = async l => l === 'fa'
  ? (await import(src('messages.fa.js'))).MESSAGES_FA
  : JSON.parse(fs.readFileSync(src(`messages/${l}.json`), 'utf8'));
const content = async l => {
  const m = await import(src(`content.${l}.js`));
  return m[`CONTENT_${l.toUpperCase()}`];
};
const COIN = { fa: 'سکه', en: 'coin', ar: 'قطعة نقدية', es: 'moneda', fr: 'pièce de monnaie', ur: 'سکے', ps: 'سکې', hy: 'ետաղադրամից' };
const SIZE = { fa: '۲٫۵', en: '2.5', ar: '٢٫٥', es: '2,5', fr: '2,5', ur: '۲.۵', ps: '۲.۵', hy: '2,5' };

test('I1: the PBAC clot sign and the self-check name a coin AND about 2.5 cm, in every locale', async () => {
  for (const l of LOCALES) {
    const clots = (await msgs(l))['pbac.card.redFlagClots'];
    assert.ok(clots.includes(COIN[l]) && clots.includes(SIZE[l]), `${l} pbac: ${clots}`);
    const see = (await content(l)).BLEED_SELF_CHECK.find(x => x.key === 'seeDoctor');
    assert.ok(see, `${l}: seeDoctor tier`);
    assert.ok(see.text.includes(COIN[l]) && see.text.includes(SIZE[l]), `${l} self-check: ${see.text}`);
  }
});

test('H1.2: the self-check sends her to a doctor at every 1–2 hours, not at under an hour', async () => {
  const OLD = { fa: 'در کمتر از یک ساعت', en: 'less than an hour', es: 'menos de una hora', fr: 'moins d’une heure' };
  const NEW = { fa: 'هر ۱ تا ۲ ساعت', en: 'every 1 to 2 hours', ar: 'كل ساعة إلى ساعتين', es: 'cada 1 a 2 horas', fr: 'toutes les 1 à 2 heures', ur: 'ہر ۱ سے ۲ گھنٹے', ps: '۱ تر ۲ ساعتونو', hy: 'ամեն 1-2 ժամը մեկ' };
  for (const l of LOCALES) {
    const see = (await content(l)).BLEED_SELF_CHECK.find(x => x.key === 'seeDoctor');
    assert.ok(see.text.includes(NEW[l]), `${l}: ${see.text}`);
    if (OLD[l]) assert.ok(!see.text.includes(OLD[l]), `${l}: the emergency threshold is back in seeDoctor`);
  }
});

test('H1.5: the precaution box quotes the calendar legend label exactly, in every locale', async () => {
  for (const l of LOCALES) {
    const m = await msgs(l);
    const label = m['calendar.legend.fertileOpen'];
    assert.ok(m['onboarding.effort.precautionBox'].includes(label), `${l}: «${label}» not named`);
  }
});

test('H1.6: the LAM status no longer claims to track feeding; it tells her to switch the toggle', async () => {
  const OLD = { fa: 'خودش دنبال می‌کنه', en: 'tracks this automatically', es: 'monitoriza automáticamente', fr: 'suit automatiquement', ps: 'په خپله وڅاري' };
  for (const l of LOCALES) {
    const m = await msgs(l);
    const s = m['postpartumSettings.lam.active'];
    if (OLD[l]) {
      assert.ok(!s.includes(OLD[l]), `${l}: the "tracked automatically" claim is back`);
      assert.ok(s.includes('6') || s.includes('۶'), `${l}: names the 6-month mark`);
    }
  }
  assert.ok((await msgs('fa'))['postpartumSettings.lam.active'].includes('«فقط شیر خودم رو می‌دم»'));
});

test('F5 C2: the leg-pain note carries the emergency sentence and names no condition', async () => {
  const ER = { fa: 'اورژانس', en: 'emergency', ar: 'الطوارئ', es: 'urgencias', fr: 'urgences', ur: 'ایمرجنسی', ps: 'بیړنۍ', hy: 'շտապ օգնության' };
  for (const l of LOCALES) {
    const s = (await msgs(l))['painCard.radiatesToLeg.note'];
    assert.ok(s.includes(ER[l]), `${l}: ${s}`);
    assert.ok(!/cauda|equina|کودا/i.test(s), `${l}: the note must not name a condition`);
  }
});

test('I2 (fa/en/ar, then es/fr): the over-70-kg note says take it anyway, names the copper IUD, never doubling', async () => {
  const C = {
    fa: { anyway: 'باز هم هرچی زودتر بخورش', iud: 'آی‌یودی مسی', dbl: /دو برابر|دوبرابر|دو تا قرص/ },
    en: { anyway: 'Take it anyway', iud: 'copper IUD', dbl: /double|two doses|3 ?mg/i },
    ar: { anyway: 'تناوليها مع ذلك', iud: 'اللولب النحاسي', dbl: /مضاعف|جرعتين/ },
    // es and fr follow the Arabic draft (ulipristal kept as the better pill), follow-up 2026-12-10.
    es: { anyway: 'Tómala de todos modos', iud: 'DIU de cobre', dbl: /doble|duplic|dos dosis|3 ?mg/i, uli: 'ulipristal', flat: 'con un peso más alto' },
    fr: { anyway: 'Prenez-la quand même', iud: 'DIU au cuivre', dbl: /doubl|deux doses|3 ?mg/i, uli: 'ulipristal', flat: 'avec un poids plus élevé' },
  };
  for (const [l, c] of Object.entries(C)) {
    const g = (await content(l)).EMERGENCY_CONTRACEPTION_GUIDE;
    const lev = g.options[0].note;
    assert.ok(lev.includes('70') || lev.includes('۷۰') || lev.includes('٧٠'), `${l}: the weight line`);
    assert.ok(lev.includes(c.anyway), `${l}: take it anyway`);
    assert.ok(lev.includes(c.iud), `${l}: the copper IUD`);
    assert.ok(!c.dbl.test(lev), `${l}: suggests doubling the dose`);
    if (c.uli) assert.ok(lev.includes(c.uli), `${l}: ulipristal as the better pill`);
    if (c.flat) assert.ok(!lev.includes(c.flat), `${l}: the flat "less effective at a higher weight" clause is back`);
  }
});

test('H1.2 follow-up: the see-a-doctor tier carries no urgency in ar, ur, ps (it matches the Persian)', async () => {
  // The Persian ends «نیاز به بررسی پزشکی دارن، نه فقط ثبت و پیگیری» — a check, not an emergency.
  const URGENT = { ar: /عاجل|فوري|فوراً|فورًا/, ur: /فوری|فوراً|فورا/, ps: /عاجل|بیړن|ژر تر ژره/ };
  for (const [l, re] of Object.entries(URGENT)) {
    const see = (await content(l)).BLEED_SELF_CHECK.find(x => x.key === 'seeDoctor');
    assert.ok(!re.test(see.text), `${l}: "urgent" is back in seeDoctor: ${see.text}`);
  }
});

test('H1.4 (decided): the cervical tool tells a never-sexually-active user the start age does not depend on sex', async () => {
  // Chain position 1 is the "not married, never had sex" branch (website buildCervicalResult's order).
  // fa follows Iran's national programme (from 30, the maintainers 2026-09-30 and 2026-12-10); en/ar keep 21,
  // matching their own age branches. Every locale: risk very low, timing with a doctor, and never again
  // "screening is only for people who have had sex", which first-gynecologist-visit calls wrong.
  const C = {
    fa: { age: '۳۰ سالگی', low: 'خیلی کمه', doc: 'پزشکت', old: /فعلاً نیازی به این تست نیست/ },
    en: { age: 'at 21', low: 'very low', doc: 'doctor', old: /only for individuals with a history/ },
    ar: { age: '21', low: 'منخفض جدًا', doc: 'طبيبكِ', old: /لا داعي لهذا الفحص|يقتصر فحص/ },
  };
  for (const [l, c] of Object.entries(C)) {
    const m = await import(src(`screening/screening.${l}.js`));
    const msg = m.PER_TOOL_RESULT.cervical.chain[1].msg;
    for (const k of ['age', 'low', 'doc']) assert.ok(msg.includes(c[k]), `${l}: ${k} missing in «${msg}»`);
    assert.ok(!c.old.test(msg), `${l}: the old "only after sex" wording is back`);
  }
});
