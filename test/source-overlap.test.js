// Does a non-Persian bundle actually contain its own language?
//
// WHY THIS EXISTS. Every other i18n guard in this repo checks that a key has a VALUE. None checked
// what the value WAS. On 2026-09-13 that gap was measured: 202 Pashto and 159 Urdu values were
// still Persian, behind a bundle reporting 100% key coverage, because someone had satisfied the
// "every Persian key has an X value" guards by running a Persian->target word-substitution script
// over the source. It was naive SUBSTRING replacement, so it also produced words that exist in
// neither language — «دنانه», «امدن», «سبا» for "total", «کھیلابی» for "restore".
//
// WHY NOT A WORD LIST. The first detector used one and found 141 + 115 — about 70% — then reported
// it as the total. It looked for Persian words AND the absence of target-language words, so any
// string where the script had swapped in a few real Pashto/Urdu nouns (`ورځ`, `ډاکټر`, `دن`)
// scored as translated however much untouched Persian surrounded it. A word list also cannot
// decide shared Arabic loanwords: «حیض» and «اضطراب» are correct in all three languages.
//
// HOW THIS WORKS INSTEAD. Compare each value to ITS OWN PERSIAN SOURCE, word by word, and flag it
// when 60%+ of the source's content words survive verbatim. No dictionary, so loanwords are
// irrelevant — a shared word is only ever a fraction of the sentence. A vocabulary swap cannot
// fool it either: the swapped words stop matching while the untouched ones keep matching, which
// is precisely the signature it is looking for. Arabic scored ZERO from the first run onward,
// independently confirming Arabic had been translated properly all along.
//
// Negative controls run 2026-09-13, both confirmed failing before this file was committed:
//   - copying one fa value verbatim into ps                 -> that key is reported
//   - removing a key from ALLOWED that still trips          -> that key is reported
//   - adding a key to ALLOWED that does NOT trip            -> the shrink guard below fails
const test = require('node:test');
const assert = require('node:assert/strict');

const THRESHOLD = 0.6;
const MIN_CONTENT_WORDS = 3;

// Values that trip the heuristic but are CORRECT. Each needs a reason; "looks fine" is not one.
// This list may only shrink — the second test fails if an entry stops tripping, so a key that is
// reworded must be removed rather than left here to rot. That is the lesson from the MRS
// exemption in engine-locale-free.test.js, which was written as temporary and lasted 13 months.
//
// All three are the same shape: short strings whose Persian source is mostly Arabic-derived
// vocabulary that Urdu and Pashto share, so a correct translation legitimately reuses most of it.
const ALLOWED = new Map([
  ['ur:testsPage.form.labelPlaceholder',     'Urdu. «اختیاری» and «مثلاً» are shared; «ٹیسٹ کا نام» is Urdu.'],
  ['ps:dataTab.encrypted.pingNotDashtan',    'Pashto. «فایل» is a loanword and «دشتان» is the brand; «دا د … نه دی» is Pashto.'],
  ['ps:notifSettings.toggles.doctorVisit.label', 'Pashto. «دوره‌يي» and «معاینه» are shared; «د ډاکټر» is Pashto.'],
]);

const BUNDLES = [['ar', 'MESSAGES_AR'], ['ur', 'MESSAGES_UR'], ['ps', 'MESSAGES_PS'],
                 ['en', 'MESSAGES_EN'], ['es', 'MESSAGES_ES'], ['fr', 'MESSAGES_FR']];

// Arabic-script content words only. Placeholders are stripped first — {count} is identical in every
// language and would inflate the overlap. Short words are dropped: particles and prepositions are
// shared far too widely to carry signal.
const contentWords = s => String(s)
  .replace(/\{[^}]*\}/g, ' ')
  .replace(/[^؀-ۿ\s]/g, ' ')
  .split(/\s+/).filter(w => w.length >= 4);

const overlap = (faValue, value) => {
  const src = contentWords(faValue);
  if (src.length < MIN_CONTENT_WORDS) return null;   // too short to judge
  const got = new Set(contentWords(value));
  return src.filter(w => got.has(w)).length / src.length;
};

const load = async () => {
  const fa = (await import('../src/messages.fa.js')).MESSAGES_FA;
  const out = {};
  for (const [code, exp] of BUNDLES) out[code] = (await import(`../src/messages.${code}.js`))[exp];
  return { fa, out };
};

const trippingKeys = async () => {
  const { fa, out } = await load();
  const hits = [];
  for (const [code] of BUNDLES) {
    for (const key of Object.keys(out[code])) {
      if (!Object.hasOwn(fa, key)) continue;
      const ratio = overlap(fa[key], out[code][key]);
      if (ratio !== null && ratio >= THRESHOLD) hits.push(`${code}:${key}`);
    }
  }
  return hits;
};

test('source-overlap: no bundle value is still mostly its Persian source, verbatim', async () => {
  const offenders = (await trippingKeys()).filter(id => !ALLOWED.has(id));
  assert.deepEqual(offenders, [],
    `${offenders.length} value(s) retain ${THRESHOLD * 100}%+ of their Persian source's content ` +
    'words. That means the string was never translated — it was word-substituted, or copied. The ' +
    'per-locale coverage guards in i18n.test.js CANNOT see this: those keys all have values.\n' +
    'Translate them, or if a value is genuinely correct and only shares Arabic-derived vocabulary, ' +
    'add it to ALLOWED above WITH A REASON.\n' + offenders.join('\n'));
});

test('source-overlap: ALLOWED may only shrink — an entry that stopped tripping must be deleted', async () => {
  const tripping = new Set(await trippingKeys());
  const stale = [...ALLOWED.keys()].filter(id => !tripping.has(id));
  assert.deepEqual(stale, [],
    'these keys are exempted but no longer trip the check — they were reworded or deleted, so the ' +
    'exemption now protects nothing and will silently cover the next regression on that key. ' +
    'Remove them from ALLOWED:\n' + stale.join('\n'));
});

test('source-overlap: every ALLOWED entry carries a reason', () => {
  const empty = [...ALLOWED].filter(([, why]) => !why || why.trim().length < 20).map(([id]) => id);
  assert.deepEqual(empty, [], 'ALLOWED entries need a real reason, not a placeholder:\n' + empty.join('\n'));
});
