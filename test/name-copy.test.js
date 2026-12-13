// Her name in warm copy (src/nameCopy.js, 2026-11-18). Covers the one fallback rule — a `.named`
// key is used only when there is a name AND the active locale defines it — the lock-screen guard
// (the name never reaches a hidden-content notification), and that every `.named` key is a whole
// sentence of its plain key plus {name}.
const test = require('node:test');
const assert = require('node:assert/strict');
const { before, after } = require('node:test');
const esbuild = require('esbuild');
const { pinLocalHour } = require('./pin-local-hour.cjs');

let restoreHour;
before(() => { restoreHour = pinLocalHour(10); });
after(() => restoreHour());

let M;
test('load modules', async () => {
  const entry = `
    import { notifEngine } from '../src/notifications.js';
    import { shortName, tName, greetingKey } from '../src/nameCopy.js';
    import { t, registerBundle, messageKeys } from '../src/i18n.js';
    import { setLocale } from '../src/locale-core.js';
    import { MESSAGES_FA } from '../src/messages.fa.js';
    import { MESSAGES_EN } from '../src/messages.en.js';
    globalThis.__N = { notifEngine, shortName, tName, greetingKey, t, registerBundle, messageKeys, setLocale, MESSAGES_FA, MESSAGES_EN };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl', '.json': 'json' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__N;
  M.registerBundle('en', M.MESSAGES_EN);
});

test('shortName: first word, capped, empty for nothing usable', () => {
  assert.equal(M.shortName(undefined), '');
  assert.equal(M.shortName('   '), '');
  assert.equal(M.shortName('  مهرو  میرزایی '), 'مهرو');
  assert.equal([...M.shortName('ا'.repeat(40))].length, 20);
});

test('tName: named sentence with a name, the plain sentence without one', () => {
  M.setLocale('fa');
  const plain = M.t('ticTacToe.status.win');
  assert.equal(M.tName('ticTacToe.status.win.named', 'ticTacToe.status.win', ''), plain);
  assert.equal(M.tName('ticTacToe.status.win.named', 'ticTacToe.status.win', '   '), plain);
  const named = M.tName('ticTacToe.status.win.named', 'ticTacToe.status.win', 'مهرو جان');
  assert.ok(named.includes('مهرو') && !named.includes('جان') && !named.includes('{name}'), named);
});

test('tName: another locale uses its own named and plain sentences, never Persian', () => {
  M.setLocale('en');
  try {
    assert.equal(M.tName('ticTacToe.status.win.named', 'ticTacToe.status.win', 'Sara'), 'You won, Sara!');
    assert.equal(M.tName('ticTacToe.status.win.named', 'ticTacToe.status.win', ''), M.MESSAGES_EN['ticTacToe.status.win']);
  } finally { M.setLocale('fa'); }
});

test('greetingKey: four day parts', () => {
  assert.equal(M.greetingKey(5), 'calendar.greeting.morning');
  assert.equal(M.greetingKey(11), 'calendar.greeting.morning');
  assert.equal(M.greetingKey(12), 'calendar.greeting.afternoon');
  assert.equal(M.greetingKey(17), 'calendar.greeting.evening');
  assert.equal(M.greetingKey(21), 'calendar.greeting.night');
  assert.equal(M.greetingKey(4), 'calendar.greeting.night');
});

test('every `.named` key is its plain key plus {name}: same other placeholders, plain key exists', () => {
  const placeholders = s => new Set([...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]));
  const named = Object.keys(M.MESSAGES_FA).filter(k => k.endsWith('.named'));
  assert.ok(named.length > 0);
  for (const key of named) {
    const plainKey = key.slice(0, -'.named'.length);
    assert.ok(Object.hasOwn(M.MESSAGES_FA, plainKey), `${key} has no plain key ${plainKey}`);
    const want = placeholders(M.MESSAGES_FA[plainKey]); want.add('name');
    assert.deepEqual(placeholders(M.MESSAGES_FA[key]), want, key);
  }
});

function captureFires(fn) {
  const fired = {};
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async (id, title, body) => { fired[id] = { title, body }; };
  return fn(fired).finally(() => { M.notifEngine.fire = real; });
}
const a = { predictionsSuspended: false, predictionPending: false, daysToNext: 1, pmsDays: 5, fertileStart: '2099-01-01' };
const settings = hideContent => ({ period: true, pms: false, ovulation: false, dailyLog: true, doctorVisit: false, backupNudge: false, dailyQuote: false, hideContent, from: 0, until: 24, dailyLogHour: 0 });

test('notification body carries her name when content is shown, title never does', () =>
  captureFires(async fired => {
    M.setLocale('fa');
    await M.notifEngine.check(a, {}, settings(false), [], null, 0, null, false, [], 'مهرو');
    assert.ok(fired.period_alert.body.includes('مهرو'), fired.period_alert.body);
    assert.ok(!fired.period_alert.title.includes('مهرو'));
  }));

test('no name: the push is the unchanged plain wording', () =>
  captureFires(async fired => {
    await M.notifEngine.check(a, {}, settings(false), [], null, 0, null, false, []);
    assert.equal(fired.period_alert.body, M.t('notif.periodAlert.body.generic'));
  }));

test('hidden lock-screen content never carries the name', () =>
  captureFires(async fired => {
    await M.notifEngine.check(a, {}, settings(true), [], null, 0, null, false, [], 'مهرو');
    assert.ok(Object.keys(fired).length > 0);
    for (const { title, body } of Object.values(fired)) {
      assert.ok(!title.includes('مهرو') && !body.includes('مهرو'), `${title} / ${body}`);
    }
  }));
