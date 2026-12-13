// noteDismissals.js — the per-cycle «تأیید و بستن» for Insights notes (2026-10-14).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { isNoteDismissed, withNoteDismissed, sanitizeNoteDismissals } = require(path.join(__dirname, '..', 'src', 'noteDismissals.js'));

test('a note closed this cycle is closed; the same note in the next cycle is not', () => {
  const map = withNoteDismissed({}, 'heavyFlow', '2026-10-01');
  assert.equal(isNoteDismissed(map, 'heavyFlow', '2026-10-01'), true);
  assert.equal(isNoteDismissed(map, 'heavyFlow', '2026-10-30'), false, 'a new period re-opens it');
  assert.equal(isNoteDismissed(map, 'painPattern', '2026-10-01'), false, 'closing one note closes only that note');
});

test('closing a note drops entries from earlier cycles, so the stored map stays bounded', () => {
  const old = { heavyFlow: '2026-09-01', 'coOccurrence:a+b': '2026-09-01', painPattern: '2026-10-01' };
  assert.deepEqual(withNoteDismissed(old, 'hotFlash', '2026-10-01'), { painPattern: '2026-10-01', hotFlash: '2026-10-01' });
});

test('before any period is logged a note still closes, until one is', () => {
  const map = withNoteDismissed(null, 'hotFlash', null);
  assert.equal(isNoteDismissed(map, 'hotFlash', null), true);
  assert.equal(isNoteDismissed(map, 'hotFlash', '2026-10-01'), false);
});

test('the sanitizer is total: anything but {id: ISO date | "none"} is dropped, never thrown on', () => {
  for (const raw of [null, undefined, 'x', 3, [], ['a']]) assert.deepEqual(sanitizeNoteDismissals(raw), {});
  assert.deepEqual(
    sanitizeNoteDismissals({ ok: '2026-10-01', none: 'none', bad: '2026-1-1', num: 5, obj: {}, ['x'.repeat(81)]: '2026-10-01' }),
    { ok: '2026-10-01', none: 'none' });
});
