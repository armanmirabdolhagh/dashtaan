// Pashto bundle: no Persian grammar, no Urdu letters (added 2026-12-13).
//
// The ps bundle had strings that were partly or wholly Persian («میانگین طول سایکل», «بازه پیش از
// حیض», «در محدوده») and a few in Urdu («کوئی علامت نه تھی», «سمجھ لیا»). Pashto shares many loanwords
// with Persian (شدید، وضعیت، دوره، معمول، مشاهده are ordinary Pashto, and «را» is a Pashto verb prefix), so this does NOT ban Persian words in
// general. It bans what Pashto grammar never uses: Persian prepositions and demonstratives, the
// Persian plural «‌های», Persian verb endings, the Persian «گ» (Pashto writes «ګ»), and letters that
// exist only in Urdu. A hit is a translation that slipped through, not a style choice.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ps = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/messages/ps.json'), 'utf8'));

// The questionnaires too (2026-12-23): until then five of them had whole section headings in Persian.
function flatten(value, at) {
  if (typeof value === 'string') return [[at, value]];
  return value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => flatten(v, `${at}.${k}`)) : [];
}
const questionnaires = async () => Object.fromEntries(flatten({ ...(await import('../src/screening/screening.ps.js')) }, 'screening'));

const W = '[\\u0600-\\u06FF\\u200c]';
const PERSIAN_WORDS = ['در', 'از', 'این', 'با', 'بین', 'پیش از', 'پس از', 'بعد از', 'است', 'بر پایهٔ',
  'آخرین', 'میانگین', 'هم‌زمان', 'مدت زمان', 'بازه', 'کنیم', 'کنید', 'می‌شود', 'به‌روزرسانی'];
const PERSIAN = new RegExp(`(?<!${W})(${PERSIAN_WORDS.join('|')})(?!${W})|${W}+\\u200cهای(?!${W})|ثبت\\u200cشده`, 'u');
const NOT_PASHTO_LETTERS = /[گےھٹڈںۓ۔।]/u; // Persian gaf; Urdu-only letters (ٹ ڈ ے ھ ں) and full stop; Devanagari danda

const hits = (re, bundle) => Object.entries(bundle).filter(([, v]) => re.test(v)).map(([k, v]) => `${k}: ${v.slice(0, 80)}`);

test('Pashto bundle: no Persian-only grammar words', () => {
  const bad = hits(PERSIAN, ps);
  assert.deepEqual(bad, [], 'Persian in the Pashto bundle:\n' + bad.join('\n'));
});

test('Pashto bundle: no Persian «گ» and no Urdu-only letters', () => {
  const bad = hits(NOT_PASHTO_LETTERS, ps);
  assert.deepEqual(bad, [], 'non-Pashto letters:\n' + bad.join('\n'));
});

test('Pashto questionnaires: no Persian grammar and no Persian or Urdu letters', async () => {
  const text = await questionnaires();
  assert.ok(Object.keys(text).length > 300, 'control: the text was read');
  assert.deepEqual(hits(PERSIAN, text), []);
  assert.deepEqual(hits(NOT_PASHTO_LETTERS, text), []);
});

test('the purity guards catch the strings they were written for', () => {
  // Negative controls on the pre-fix wording, so a loosened pattern fails here, not silently.
  const before = {
    a: 'میانگین طول سایکل (ورځ)', b: 'بازه پیش از حیض (ورځ +۴ تا +۱۰)', c: 'در محدوده معمول له مخې',
    d: 'شمېر سایکل‌های ثبت‌شده', e: 'به‌روزرسانی وضعیت', f: 'مشاهده در ترتیبات ←',
  };
  assert.equal(hits(PERSIAN, before).length, Object.keys(before).length);
  assert.equal(hits(NOT_PASHTO_LETTERS, { u: 'کوئی علامت نه تھی', g: 'رنگ وینه' }).length, 2);
  // …and pass ordinary Pashto that shares loanwords with Persian.
  assert.deepEqual(hits(PERSIAN, { x: 'که درد مو شدید وي', y: 'دا وضعیت لنډمهاله دی', z: 'د حیض په دوره کې', w: 'هره میاشت را وګرځېد' }), []);
});
