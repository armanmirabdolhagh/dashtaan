// Tests for sanitizeEntry / sanitizeDays / sanitizeDeleted.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

test('sanitizeEntry: valid entry passes through unchanged (only whitelisted fields)', () => {
  const result = api.sanitizeEntry({ flow: 'medium', bbt: 36.5, energy: 3, notes: 'ok' });
  assert.deepEqual(result, { flow: 'medium', energy: 3, bbt: 36.5, notes: 'ok' });
});

test('sanitizeEntry: out-of-range bbt is DROPPED, not clamped to the boundary', () => {
  // Critical: sanitizeEntry drops, it does not clamp. A Kotlin port using
  // coerceIn(30.0, 45.0) would silently change this behavior — this test exists
  // specifically to catch that class of mistake.
  assert.deepEqual(api.sanitizeEntry({ bbt: 29.9 }), null);
  assert.deepEqual(api.sanitizeEntry({ bbt: 45.1 }), null);
  // boundary values themselves are valid (inclusive range)
  assert.deepEqual(api.sanitizeEntry({ bbt: 30 }), { bbt: 30 });
  assert.deepEqual(api.sanitizeEntry({ bbt: 45 }), { bbt: 45 });
});

test('sanitizeEntry: all-invalid input returns null, not an empty object', () => {
  const result = api.sanitizeEntry({ flow: 'not-a-real-flow', bbt: 999, energy: 99, lh: 'maybe' });
  assert.equal(result, null);
});

test('sanitizeEntry: array fields filter per-element rather than all-or-nothing', () => {
  const result = api.sanitizeEntry({
    disturbances: ['illness', 'not-a-real-disturbance'],
  });
  assert.deepEqual(result, { disturbances: ['illness'] });
});

test('sanitizeEntry: hormonalContraception/notPeriod only kept if exactly true, never set to false', () => {
  assert.deepEqual(api.sanitizeEntry({ hormonalContraception: true }), { hormonalContraception: true });
  assert.deepEqual(api.sanitizeEntry({ hormonalContraception: false }), null); // omitted, not {hormonalContraception:false}
  assert.deepEqual(api.sanitizeEntry({ notPeriod: true }), { notPeriod: true });
  assert.deepEqual(api.sanitizeEntry({ notPeriod: false }), null);
});

test('sanitizeEntry: sex kept with happened+protected when happened is true', () => {
  assert.deepEqual(api.sanitizeEntry({ sex: { happened: true, protected: true } }),
    { sex: { happened: true, protected: true } });
  assert.deepEqual(api.sanitizeEntry({ sex: { happened: true, protected: false } }),
    { sex: { happened: true, protected: false } });
});

test('sanitizeEntry: sex.protected forced to null when happened is false', () => {
  // protected is meaningless without happened — never carry a stray protection value.
  assert.deepEqual(api.sanitizeEntry({ sex: { happened: false, protected: true } }),
    { sex: { happened: false, protected: null } });
});

test('sanitizeEntry: sex.protected defaults to null when happened is true but protected missing/invalid', () => {
  assert.deepEqual(api.sanitizeEntry({ sex: { happened: true } }),
    { sex: { happened: true, protected: null } });
  assert.deepEqual(api.sanitizeEntry({ sex: { happened: true, protected: 'yes' } }),
    { sex: { happened: true, protected: null } }); // non-boolean protected → null
});

test('sanitizeEntry: sex omitted entirely when happened is not a strict boolean', () => {
  assert.deepEqual(api.sanitizeEntry({ sex: { happened: 'true', protected: true } }), null);
  assert.deepEqual(api.sanitizeEntry({ sex: { protected: true } }), null); // no happened
  assert.deepEqual(api.sanitizeEntry({ sex: 'active' }), null); // not an object
  assert.deepEqual(api.sanitizeEntry({ sex: null }), null);
});

test('sanitizeDays V14: full mixed garbage/valid object, exact verified output', () => {
  const input = {
    '2026-06-01': { flow: 'medium', bbt: 36.5, energy: 3, notes: 'ok' },
    '2026-06-02': { flow: 'not-a-real-flow', bbt: 999, energy: 99, lh: 'maybe' },
    'not-a-date': { flow: 'medium' },
    '2026-06-04': { bbt: 29.9 },
    '2026-06-05': { bbt: 45.1 },
    '2026-06-06': {
      bbt: 30, lh: 'peak', mucus: 'eggwhite',
      disturbances: ['illness', 'not-a-real-disturbance'],
      hormonalContraception: true, notPeriod: true,
    },
    '2026-06-07': null,
    '2026-06-08': {},
  };

  const result = api.sanitizeDays(input);

  assert.deepEqual(result, {
    '2026-06-01': { flow: 'medium', energy: 3, bbt: 36.5, notes: 'ok' },
    '2026-06-06': {
      bbt: 30, lh: 'peak', mucus: 'eggwhite',
      disturbances: ['illness'],
      hormonalContraception: true, notPeriod: true,
    },
  });
});

test('sanitizeDays: keys not matching YYYY-MM-DD are dropped before sanitizeEntry runs', () => {
  const result = api.sanitizeDays({ 'not-a-date': { flow: 'medium' } });
  assert.deepEqual(result, {});
});

test('sanitizeDeleted: keeps only valid date-keys with finite numeric values', () => {
  const result = api.sanitizeDeleted({
    '2026-06-01': 1718000000000,
    '2026-06-02': 'not-a-number',
    'bad-key': 1718000000000,
    '2026-06-03': NaN,
  });
  assert.deepEqual(result, { '2026-06-01': 1718000000000 });
});

// --- sanitizeGames (games store key; added 2026-07-10 with the memory/simon records) ---

test('sanitizeGames: garbage/missing input returns full defaults', () => {
  const d = api.sanitizeGames(null);
  assert.deepEqual(d, api.DEFAULT_GAMES);
  assert.deepEqual(api.sanitizeGames('nope'), api.DEFAULT_GAMES);
  assert.deepEqual(api.sanitizeGames({ unknownKey: 1 }), api.DEFAULT_GAMES);
  // defaults are a fresh copy, not a shared reference
  d.simon.best = 99;
  assert.equal(api.DEFAULT_GAMES.simon.best, 0);
});

test('sanitizeGames: valid records pass through, invalid ones fall back', () => {
  const r = api.sanitizeGames({
    ticTacToe: { difficulty: 'normal', wins: 3, losses: 1.9, draws: -2 },
    memory: { best: 14.7, pairs: 12 },
    simon: { best: 9 },
    ambient: { lastTrack: 'rain', volume: 0.3 },
    breathing: { pattern: '478', lastUsedAt: '2026-07-10T10:00:00.000Z' },
  });
  assert.equal(r.ticTacToe.difficulty, 'normal');
  assert.equal(r.ticTacToe.wins, 3);
  assert.equal(r.ticTacToe.losses, 1);   // floored
  assert.equal(r.ticTacToe.draws, 0);    // negative -> default
  assert.equal(r.memory.best, 14);       // floored
  assert.equal(r.simon.best, 9);
  assert.equal(r.ambient.lastTrack, 'rain');
  assert.equal(r.breathing.pattern, '478');
});

test('sanitizeGames: memory.best below the pair count is impossible and dropped; simon.best=0 is valid', () => {
  const r = api.sanitizeGames({ memory: { best: 0, pairs: 12 }, simon: { best: 0 } });
  assert.equal(r.memory.best, null);
  assert.equal(r.simon.best, 0);
  assert.equal(api.sanitizeGames({ memory: { best: 11, pairs: 12 } }).memory.best, null, 'fewer moves than pairs');
  assert.equal(api.sanitizeGames({ memory: { best: 12, pairs: 12 } }).memory.best, 12, 'a perfect game is a valid record');
});

// 2026-10-12: the Cards board grew from 6 to 12 pairs. A record set on the old board (no `pairs`, or
// pairs:6) could be as low as 6 moves — unbeatable on 12 pairs, so it must not survive the upgrade.
test('sanitizeGames: a memory record set on the old 6-pair board is dropped', () => {
  assert.equal(api.MEMORY_PAIRS, 12);
  assert.equal(api.sanitizeGames({ memory: { best: 14 } }).memory.best, null, 'pre-redesign record (no pairs field)');
  assert.equal(api.sanitizeGames({ memory: { best: 14, pairs: 6 } }).memory.best, null);
  assert.equal(api.sanitizeGames({ memory: { best: 14, pairs: 12 } }).memory.best, 14);
  assert.equal(api.sanitizeGames(null).memory.pairs, 12);
});

test('sanitizeGames: ambient favourites keep only known tracks, in catalogue order, once each', () => {
  const r = api.sanitizeGames({ ambient: { favorites: ['piano', 'bogus', 'rain', 'piano', 7] } });
  assert.deepEqual(r.ambient.favorites, ['rain', 'piano']);
  assert.deepEqual(api.sanitizeGames({ ambient: { favorites: 'rain' } }).ambient.favorites, [], 'not an array');
  assert.deepEqual(api.sanitizeGames(null).ambient.favorites, []);
});

test('sanitizeGames: dots-and-boxes record whitelisted like tic-tac-toe', () => {
  const r = api.sanitizeGames({ dots: { wins: 2.8, losses: -1, draws: 'x' } });
  assert.deepEqual(r.dots, { wins: 2, losses: 0, draws: 0 });
  assert.deepEqual(api.sanitizeGames(null).dots, { wins: 0, losses: 0, draws: 0 });
});

// --- sanitizeNotifRead (notification-center read history; added 2026-07-11) ---

test('sanitizeNotifRead: garbage/missing input returns empty object', () => {
  assert.deepEqual(api.sanitizeNotifRead(null), {});
  assert.deepEqual(api.sanitizeNotifRead('nope'), {});
  assert.deepEqual(api.sanitizeNotifRead(42), {});
});

test('sanitizeNotifRead: valid entry kept, fields whitelisted/defaulted', () => {
  const now = 1780000000000;
  const r = api.sanitizeNotifRead({
    '2026-07-11:phase': { t: now - 1000, title: 'فاز', text: 'متن', icon: 'moon', tone: 'info' },
    '2026-07-11:x': { t: now - 2000, title: 7, text: null, icon: 'bogus', tone: 'bogus' },
  }, now);
  assert.deepEqual(r['2026-07-11:phase'], { t: now - 1000, title: 'فاز', text: 'متن', icon: 'moon', tone: 'info' });
  // invalid field values fall back rather than dropping the entry
  assert.deepEqual(r['2026-07-11:x'], { t: now - 2000, title: '', text: '', icon: 'insight', tone: 'plain' });
});

test('sanitizeNotifRead: bad keys, bad timestamps, future timestamps dropped', () => {
  const now = 1780000000000;
  const r = api.sanitizeNotifRead({
    'not-a-key': { t: now - 1 },                       // key format
    '2026-07-11:ok!': { t: now - 1 },                  // id charset
    '2026-07-11:nostamp': {},                          // missing t
    '2026-07-11:future': { t: now + 60000 },           // future
    '2026-07-11:ok': { t: now - 1 },
  }, now);
  assert.deepEqual(Object.keys(r), ['2026-07-11:ok']);
});

test('sanitizeNotifRead: entries older than NOTIF_READ_KEEP_DAYS pruned', () => {
  const now = 1780000000000;
  const day = 86400000;
  const r = api.sanitizeNotifRead({
    '2026-07-01:old': { t: now - (api.NOTIF_READ_KEEP_DAYS * day + 1) },
    '2026-07-10:fresh': { t: now - 2 * day },
  }, now);
  assert.deepEqual(Object.keys(r), ['2026-07-10:fresh']);
});

// --- sanitizeEntry: drsp field (added phase 1, 2026-07-27) ---

test('sanitizeEntry: valid drsp object passes through with canonical string keys', () => {
  const result = api.sanitizeEntry({ drsp: { '1': 4, '4': 3, '24': 6 } });
  assert.deepEqual(result, { drsp: { '1': 4, '4': 3, '24': 6 } });
});

test('sanitizeEntry: drsp value 0 and 7 are rejected; valid entries survive', () => {
  const result = api.sanitizeEntry({ drsp: { '1': 0, '2': 7, '3': 1, '4': 6 } });
  assert.deepEqual(result, { drsp: { '3': 1, '4': 6 } });
});

test('sanitizeEntry: drsp key 0 and key 25 are rejected', () => {
  const result = api.sanitizeEntry({ drsp: { '0': 3, '25': 3, '1': 2 } });
  assert.deepEqual(result, { drsp: { '1': 2 } });
});

test('sanitizeEntry: drsp float value is rejected (integer only)', () => {
  const result = api.sanitizeEntry({ drsp: { '1': 2.5 } });
  assert.equal(result, null);
});

test('sanitizeEntry: drsp string value is rejected', () => {
  const result = api.sanitizeEntry({ drsp: { '1': '3' } });
  assert.equal(result, null);
});

test('sanitizeEntry: empty drsp object drops the field entirely', () => {
  const result = api.sanitizeEntry({ flow: 'medium', drsp: {} });
  assert.deepEqual(result, { flow: 'medium' });
  assert.ok(!Object.prototype.hasOwnProperty.call(result, 'drsp'));
});

test('sanitizeEntry: drsp with all-invalid entries drops the field', () => {
  const result = api.sanitizeEntry({ flow: 'medium', drsp: { '0': 3, '25': 3 } });
  assert.deepEqual(result, { flow: 'medium' });
});

test('sanitizeEntry: drsp capped at 24 keys', () => {
  // Build an object with 30 valid entries; only the first 24 encountered should survive.
  const input = {};
  for (let i = 1; i <= 30; i++) input[String(i)] = 3;
  const result = api.sanitizeEntry({ drsp: input });
  // Items 25–30 are invalid keys (>24); only 1–24 are valid, so all 24 survive.
  // But the cap of 24 also prevents any infinite loop even if keys were somehow valid.
  assert.equal(Object.keys(result.drsp).length, 24);
});

test('sanitizeEntry: drsp is independent of sympLevels — both can coexist', () => {
  const result = api.sanitizeEntry({
    flow: 'medium',
    sympLevels: { anxiety: 2 },
    drsp: { '4': 5 },  // DRSP item 4 = anxiety, 1–6 scale
  });
  assert.deepEqual(result, {
    flow: 'medium',
    sympLevels: { anxiety: 2 },
    drsp: { '4': 5 },
  });
});

test('sanitizeNotifRead: capped at 200 newest entries', () => {
  const now = 1780000000000;
  const raw = {};
  for (let i = 0; i < 250; i++) raw[`2026-07-11:item${i}`] = { t: now - i };
  const r = api.sanitizeNotifRead(raw, now);
  assert.equal(Object.keys(r).length, 200);
  assert.ok(r['2026-07-11:item0']);      // newest kept
  assert.ok(!r['2026-07-11:item249']);   // oldest dropped
});

// sanitizeContraceptionState / sanitizeContraceptionHistory / sanitizeEmergencyContraception /
// sanitizeMissedContraceptionDose / sanitizePostpartum / sanitizePregnantSince — added 2026-08-06
// to validate the new backup-export fields on import.
// An import file is untrusted input, same posture as sanitizeEntry/sanitizeDays above.

test('sanitizeContraceptionState: valid episode passes through unchanged', () => {
  assert.deepEqual(
    api.sanitizeContraceptionState({ method: 'injectable', since: '2026-01-01', stoppedAt: null }),
    { method: 'injectable', since: '2026-01-01', stoppedAt: null });
  assert.deepEqual(
    api.sanitizeContraceptionState({ method: 'shortActing', since: '2026-01-01', stoppedAt: '2026-03-01' }),
    { method: 'shortActing', since: '2026-01-01', stoppedAt: '2026-03-01' });
});

test('sanitizeContraceptionState: rejects an unknown method, missing since, or malformed dates', () => {
  assert.equal(api.sanitizeContraceptionState({ method: 'implantXYZ', since: '2026-01-01', stoppedAt: null }), null);
  assert.equal(api.sanitizeContraceptionState({ method: 'larc', since: null, stoppedAt: null }), null);
  assert.equal(api.sanitizeContraceptionState({ method: 'larc', since: '01-01-2026', stoppedAt: null }), null);
  assert.equal(api.sanitizeContraceptionState({ method: 'larc', since: '2026-01-01', stoppedAt: 'not-a-date' }), null);
  assert.equal(api.sanitizeContraceptionState(null), null);
  assert.equal(api.sanitizeContraceptionState('garbage'), null);
});

test('sanitizeContraceptionState: copperIud round-trips (the fourth bucket, added 2026-08-16)', () => {
  // Load-bearing beyond the obvious: an unknown method makes this function return null for the
  // WHOLE state object, not just drop the method string. Before copperIud was whitelisted here, a
  // backup containing it restored as "no contraception recorded at all" — see the sanitizer's own
  // comment in engine.js and docs/EXPORT_SCHEMA.md for the backward-compatibility hazard that
  // creates in the other direction (new backup, older build).
  assert.deepEqual(
    api.sanitizeContraceptionState({ method: 'copperIud', since: '2026-01-01', stoppedAt: null }),
    { method: 'copperIud', since: '2026-01-01', stoppedAt: null });
  assert.deepEqual(
    api.sanitizeContraceptionHistory([{ method: 'copperIud', since: '2024-01-01', stoppedAt: '2025-01-01' }]),
    [{ method: 'copperIud', since: '2024-01-01', stoppedAt: '2025-01-01' }]);
  // Widening the whitelist must not have widened it to everything.
  assert.equal(api.sanitizeContraceptionState({ method: 'copperiud', since: '2026-01-01', stoppedAt: null }), null,
    'case-sensitive: near-misses are still rejected');
});

test('suppressesOvulation / hasMissableDose: the two axes are genuinely independent, not the same list twice', () => {
  assert.equal(api.suppressesOvulation('shortActing'), true);
  assert.equal(api.suppressesOvulation('larc'), true);
  assert.equal(api.suppressesOvulation('injectable'), true);
  assert.equal(api.suppressesOvulation('copperIud'), false);
  assert.equal(api.suppressesOvulation(null), false);
  // larc suppresses ovulation but has no missable dose; copperIud has neither. If these two
  // predicates ever return identical answers for all four methods, one of them is redundant and
  // the split has quietly collapsed.
  assert.equal(api.hasMissableDose('shortActing'), true);
  assert.equal(api.hasMissableDose('injectable'), true);
  assert.equal(api.hasMissableDose('larc'), false);
  assert.equal(api.hasMissableDose('copperIud'), false);
  assert.equal(api.hasMissableDose(null), false);
});

test('sanitizeContraceptionHistory: keeps only valid, CLOSED episodes (stoppedAt required)', () => {
  const raw = [
    { method: 'shortActing', since: '2024-01-01', stoppedAt: '2024-06-01' }, // valid, closed
    { method: 'larc', since: '2024-07-01', stoppedAt: null },                // rejected: not closed
    { method: 'not-a-method', since: '2024-01-01', stoppedAt: '2024-06-01' }, // rejected: bad method
    { method: 'injectable', since: '2025-01-01', stoppedAt: '2025-10-01' },  // valid, closed
  ];
  assert.deepEqual(api.sanitizeContraceptionHistory(raw), [
    { method: 'shortActing', since: '2024-01-01', stoppedAt: '2024-06-01' },
    { method: 'injectable', since: '2025-01-01', stoppedAt: '2025-10-01' },
  ]);
});

test('sanitizeContraceptionHistory: non-array input returns [], and the result is capped at 24 entries', () => {
  assert.deepEqual(api.sanitizeContraceptionHistory(null), []);
  assert.deepEqual(api.sanitizeContraceptionHistory('garbage'), []);
  const raw = [];
  for (let i = 0; i < 30; i++) raw.push({ method: 'shortActing', since: `2020-01-${String(i % 28 + 1).padStart(2, '0')}`, stoppedAt: `2020-02-${String(i % 28 + 1).padStart(2, '0')}` });
  assert.equal(api.sanitizeContraceptionHistory(raw).length, 24);
});

test('sanitizeEmergencyContraception: valid entry passes, invalid type or date is rejected', () => {
  assert.deepEqual(api.sanitizeEmergencyContraception({ takenOn: '2026-01-01', type: 'lng' }), { takenOn: '2026-01-01', type: 'lng' });
  assert.deepEqual(api.sanitizeEmergencyContraception({ takenOn: '2026-01-01', type: 'upa' }), { takenOn: '2026-01-01', type: 'upa' });
  assert.equal(api.sanitizeEmergencyContraception({ takenOn: '2026-01-01', type: 'plan-c' }), null);
  assert.equal(api.sanitizeEmergencyContraception({ takenOn: 'garbage', type: 'lng' }), null);
  assert.equal(api.sanitizeEmergencyContraception(null), null);
});

test('sanitizeMissedContraceptionDose: valid loggedOn passes, malformed value is rejected', () => {
  assert.deepEqual(api.sanitizeMissedContraceptionDose({ loggedOn: '2026-01-01' }), { loggedOn: '2026-01-01' });
  assert.equal(api.sanitizeMissedContraceptionDose({ loggedOn: 'garbage' }), null);
  assert.equal(api.sanitizeMissedContraceptionDose(null), null);
});

test('sanitizePostpartum: valid {since,breastfeeding} passes, breastfeeding coerced to a strict boolean', () => {
  assert.deepEqual(api.sanitizePostpartum({ since: '2026-01-01', breastfeeding: true }), { since: '2026-01-01', breastfeeding: true });
  assert.deepEqual(api.sanitizePostpartum({ since: '2026-01-01', breastfeeding: 'yes' }), { since: '2026-01-01', breastfeeding: false });
  assert.deepEqual(api.sanitizePostpartum({ since: '2026-01-01' }), { since: '2026-01-01', breastfeeding: false });
  assert.equal(api.sanitizePostpartum({ since: null, breastfeeding: true }), null);
  assert.equal(api.sanitizePostpartum(null), null);
});

// sanitizePostpartumHistory — added 2026-08-09 alongside postpartum.history (the multiple-
// pregnancies fix, mirrors sanitizeContraceptionHistory above but keeps only `since`, not a full
// {method,since,stoppedAt} shape — see engine.js's `postpartum.history` param comment on analyze().

test('sanitizePostpartumHistory: keeps only valid {since} entries, drops garbage, ignores extra keys', () => {
  const raw = [
    { since: '2020-01-01', breastfeeding: true }, // valid — breastfeeding is stripped, not kept
    { since: 'not-a-date' },                       // rejected: malformed date
    { breastfeeding: true },                       // rejected: no since
    null,                                          // rejected: not an object
    'garbage',                                     // rejected: not an object
    { since: '2022-06-15' },                       // valid
  ];
  assert.deepEqual(api.sanitizePostpartumHistory(raw), [
    { since: '2020-01-01' },
    { since: '2022-06-15' },
  ]);
});

test('sanitizePostpartumHistory: non-array input returns [], and the result is capped at 24 entries', () => {
  assert.deepEqual(api.sanitizePostpartumHistory(null), []);
  assert.deepEqual(api.sanitizePostpartumHistory('garbage'), []);
  const raw = [];
  for (let i = 0; i < 30; i++) raw.push({ since: `2020-01-${String(i % 28 + 1).padStart(2, '0')}` });
  assert.equal(api.sanitizePostpartumHistory(raw).length, 24);
});

test('sanitizePregnantSince: valid ISO date passes, everything else is null', () => {
  assert.equal(api.sanitizePregnantSince('2026-01-01'), '2026-01-01');
  assert.equal(api.sanitizePregnantSince('garbage'), null);
  assert.equal(api.sanitizePregnantSince(null), null);
  assert.equal(api.sanitizePregnantSince(12345), null);
});

// sanitizeTests / sanitizeDoctors / sanitizeVisitRecords / sanitizeProfileName — added 2026-08-07
// with the Data-tab redesign's Test/Doctor archive pages, validated here as untested import input
// same posture as the 2026-08-06 fields above. These back both the on-device load path and
// backupProfile.js's extractProfileFields() (see backup-profile.test.js for that layer).

test('sanitizeTests: valid record passes, unknown/garbage entries dropped, defaults filled', () => {
  const raw = [
    { id: 'a1', date: '2026-01-01', category: 'hormone', label: 'HPV', attachmentId: 'att1', createdAt: 1000 },
    { date: 'not-a-date', label: 'bad date' },           // rejected: malformed date
    null,                                                 // rejected: not an object
    'garbage',                                            // rejected: not an object
    { date: '2026-02-01' },                               // valid: everything else optional
  ];
  const result = api.sanitizeTests(raw);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], { id: 'a1', date: '2026-01-01', category: 'hormone', label: 'HPV', attachmentId: 'att1', createdAt: 1000 });
  assert.equal(result[1].date, '2026-02-01');
  assert.equal(result[1].category, '');
  assert.equal(result[1].label, '');
  assert.equal(result[1].attachmentId, null);
  assert.ok(typeof result[1].id === 'string' && result[1].id.length > 0, 'missing id is generated, not left absent');
  assert.ok(typeof result[1].createdAt === 'number', 'missing createdAt defaults to now, not left absent');
});

test('sanitizeTests: non-array input returns [], and the result is capped at MAX_ARCHIVE_RECORDS', () => {
  assert.deepEqual(api.sanitizeTests(null), []);
  assert.deepEqual(api.sanitizeTests('garbage'), []);
  assert.deepEqual(api.sanitizeTests(undefined), []);
  const raw = [];
  for (let i = 0; i < api.MAX_ARCHIVE_RECORDS + 50; i++) raw.push({ date: '2026-01-01', label: `t${i}` });
  const result = api.sanitizeTests(raw);
  assert.equal(result.length, api.MAX_ARCHIVE_RECORDS);
  // the cap keeps the NEWEST (last) records, not the first
  assert.equal(result[result.length - 1].label, `t${api.MAX_ARCHIVE_RECORDS + 49}`);
});

test('sanitizeTests: attachmentId rejects non-strings and empty/oversized strings', () => {
  assert.equal(api.sanitizeTests([{ date: '2026-01-01', attachmentId: '' }])[0].attachmentId, null);
  assert.equal(api.sanitizeTests([{ date: '2026-01-01', attachmentId: 42 }])[0].attachmentId, null);
  assert.equal(api.sanitizeTests([{ date: '2026-01-01', attachmentId: 'x'.repeat(199) }])[0].attachmentId, 'x'.repeat(199));
  assert.equal(api.sanitizeTests([{ date: '2026-01-01', attachmentId: 'x'.repeat(200) }])[0].attachmentId, null);
});

test('sanitizeTests: label/category are length-capped, not rejected', () => {
  const result = api.sanitizeTests([{ date: '2026-01-01', label: 'l'.repeat(200), category: 'c'.repeat(100) }]);
  assert.equal(result[0].label.length, 120);
  assert.equal(result[0].category.length, 60);
});

test('sanitizeDoctors: valid record passes, entries with no name are dropped', () => {
  const raw = [
    { id: 'd1', name: 'Dr. Sara', phone: '+98...', address: 'Tehran', createdAt: 500 },
    { name: '' },                 // rejected: empty name
    { name: '   ' },              // rejected: whitespace-only name
    { phone: '+98' },             // rejected: no name at all
    null, 42, 'garbage',          // rejected: not objects
    { name: 'Dr. No-extras' },    // valid: phone/address optional
  ];
  const result = api.sanitizeDoctors(raw);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], { id: 'd1', name: 'Dr. Sara', phone: '+98...', address: 'Tehran', createdAt: 500 });
  assert.equal(result[1].name, 'Dr. No-extras');
  assert.equal(result[1].phone, '');
  assert.equal(result[1].address, '');
});

test('sanitizeDoctors: non-array input returns [], and the result is capped at MAX_ARCHIVE_RECORDS', () => {
  assert.deepEqual(api.sanitizeDoctors(null), []);
  assert.deepEqual(api.sanitizeDoctors('garbage'), []);
  const raw = [];
  for (let i = 0; i < api.MAX_ARCHIVE_RECORDS + 10; i++) raw.push({ name: `Dr. ${i}` });
  assert.equal(api.sanitizeDoctors(raw).length, api.MAX_ARCHIVE_RECORDS);
});

test('sanitizeVisitRecords: valid record passes, malformed dates dropped, doctorId/notes defaulted', () => {
  const raw = [
    { id: 'v1', date: '2026-01-01', doctorId: 'd1', notes: 'went fine', attachmentId: 'att1', createdAt: 700 },
    { date: 'not-a-date', notes: 'bad date' },  // rejected: malformed date
    { date: '2026-02-01', doctorId: 123 },       // valid: non-string doctorId falls back to null
    null,                                          // rejected: not an object
  ];
  const result = api.sanitizeVisitRecords(raw);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], { id: 'v1', date: '2026-01-01', doctorId: 'd1', notes: 'went fine', attachmentId: 'att1', createdAt: 700 });
  assert.equal(result[1].doctorId, null);
  assert.equal(result[1].notes, '');
  assert.equal(result[1].attachmentId, null);
});

test('sanitizeVisitRecords: notes are capped at 4000 chars, not rejected', () => {
  const result = api.sanitizeVisitRecords([{ date: '2026-01-01', notes: 'n'.repeat(5000) }]);
  assert.equal(result[0].notes.length, 4000);
});

test('sanitizeVisitRecords: non-array input returns [], and the result is capped at MAX_ARCHIVE_RECORDS', () => {
  assert.deepEqual(api.sanitizeVisitRecords(null), []);
  assert.deepEqual(api.sanitizeVisitRecords('garbage'), []);
  const raw = [];
  for (let i = 0; i < api.MAX_ARCHIVE_RECORDS + 10; i++) raw.push({ date: '2026-01-01' });
  assert.equal(api.sanitizeVisitRecords(raw).length, api.MAX_ARCHIVE_RECORDS);
});

test('sanitizeProfileName: strings are trimmed and length-capped, non-strings fall back to empty', () => {
  assert.equal(api.sanitizeProfileName('  Parastoo  '), 'Parastoo');
  assert.equal(api.sanitizeProfileName('n'.repeat(100)).length, 60);
  assert.equal(api.sanitizeProfileName(null), '');
  assert.equal(api.sanitizeProfileName(42), '');
  assert.equal(api.sanitizeProfileName(undefined), '');
});

// --- sanitizeEntry: pbac field (added 2026-08-09, PBAC/Higham chart) ---

test('sanitizeEntry: valid pbac object passes through, missing groups default to all-zero', () => {
  const result = api.sanitizeEntry({ pbac: { pads: { soaked: 2 }, flooding: 1 } });
  assert.deepEqual(result, {
    pbac: {
      pads: { light: 0, moderate: 0, soaked: 2 },
      tampons: { light: 0, moderate: 0, soaked: 0 },
      clots: { small: 0, large: 0 },
      flooding: 1,
    },
  });
});

test('sanitizeEntry: pbac with a malformed group drops the WHOLE field (drop, not clamp)', () => {
  assert.deepEqual(api.sanitizeEntry({ pbac: { pads: 'garbage' } }), null);
  assert.deepEqual(api.sanitizeEntry({ pbac: { pads: { soaked: -1 } } }), null);
  assert.deepEqual(api.sanitizeEntry({ pbac: { pads: { soaked: 2.5 } } }), null);
  assert.deepEqual(api.sanitizeEntry({ pbac: { pads: { soaked: 21 } } }), null); // >20 count ceiling
  assert.deepEqual(api.sanitizeEntry({ pbac: { flooding: 'yes' } }), null);
  assert.deepEqual(api.sanitizeEntry({ pbac: 'garbage' }), null);
});

test('sanitizeEntry: pbac with every count zero is dropped entirely (nothing logged = absent, not a zero record)', () => {
  const result = api.sanitizeEntry({ pbac: { pads: { light: 0 }, tampons: {}, clots: {}, flooding: 0 } });
  assert.equal(result, null);
});

test('sanitizeEntry: pbac coexists with flow/other fields', () => {
  const result = api.sanitizeEntry({ flow: 'heavy', pbac: { clots: { large: 1 } } });
  assert.equal(result.flow, 'heavy');
  assert.deepEqual(result.pbac.clots, { small: 0, large: 1 });
});

// --- pbacDayScore (added 2026-08-09) — see analyze.test.js's PBAC section for the per-episode
// aggregation vectors; this is just the pure per-day arithmetic.

test('pbacDayScore: empty/absent pbac scores 0', () => {
  assert.equal(api.pbacDayScore(null), 0);
  assert.equal(api.pbacDayScore({}), 0);
});

// --- MRS (Menopause Rating Scale) — added 2026-08-09. See MRS_ITEMS' own comment in engine.js for
// the instrument/domain design and the copy-review caveat.

test('mrsScoreFor: sums all 11 items into the correct total and per-domain subscales', () => {
  const items = { 1: 2, 2: 1, 3: 0, 4: 3, 5: 2, 6: 1, 7: 4, 8: 0, 9: 1, 10: 2, 11: 3 };
  const result = api.mrsScoreFor(items);
  // somatic = items 1,2,3,11 = 2+1+0+3 = 6; psychological = 4,5,6,7 = 3+2+1+4 = 10;
  // urogenital = 8,9,10 = 0+1+2 = 3; total = 19
  assert.deepEqual(result, { total: 19, somatic: 6, psychological: 10, urogenital: 3 });
});

test('mrsScoreFor: missing items contribute 0, not an error; garbage input returns all-zero', () => {
  assert.deepEqual(api.mrsScoreFor({ 1: 4 }), { total: 4, somatic: 4, psychological: 0, urogenital: 0 });
  assert.deepEqual(api.mrsScoreFor(null), { total: 0, somatic: 0, psychological: 0, urogenital: 0 });
  assert.deepEqual(api.mrsScoreFor({}), { total: 0, somatic: 0, psychological: 0, urogenital: 0 });
});

test('mrsScoreFor: out-of-range or non-integer item values are ignored, not clamped', () => {
  const result = api.mrsScoreFor({ 1: 5, 2: -1, 3: 2.5, 4: 3 });
  assert.deepEqual(result, { total: 3, somatic: 0, psychological: 3, urogenital: 0 });
});

test('sanitizeMrsAssessments: valid record passes, malformed dates/items dropped, partial items kept', () => {
  const raw = [
    { id: 'm1', date: '2026-01-01', items: { 1: 2, 2: 3 }, createdAt: 900 },
    { date: 'not-a-date', items: { 1: 1 } },       // rejected: malformed date
    { date: '2026-02-01', items: 'garbage' },       // rejected: items not an object
    { date: '2026-03-01' },                          // rejected: no items at all
    null, 42, 'garbage',                              // rejected: not objects
    { date: '2026-04-01', items: { 1: 2, 99: 4, 3: -1, 4: 2.5 } }, // partial: only item 1 survives
  ];
  const result = api.sanitizeMrsAssessments(raw);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], { id: 'm1', date: '2026-01-01', items: { 1: 2, 2: 3 }, createdAt: 900 });
  assert.deepEqual(result[1].items, { 1: 2 });
  assert.ok(typeof result[1].id === 'string' && result[1].id.length > 0);
  assert.ok(typeof result[1].createdAt === 'number');
});

test('sanitizeMrsAssessments: non-array input returns [], and the result is capped at MAX_ARCHIVE_RECORDS', () => {
  assert.deepEqual(api.sanitizeMrsAssessments(null), []);
  assert.deepEqual(api.sanitizeMrsAssessments('garbage'), []);
  assert.deepEqual(api.sanitizeMrsAssessments(undefined), []);
  const raw = [];
  for (let i = 0; i < api.MAX_ARCHIVE_RECORDS + 10; i++) raw.push({ date: '2026-01-01', items: { 1: 1 } });
  assert.equal(api.sanitizeMrsAssessments(raw).length, api.MAX_ARCHIVE_RECORDS);
});

// --- profile (added 2026-08-16, PROFILE_ONBOARDING_SPEC.md §6) ---------------------------------
// sanitizeProfile is load-bearing in three places at once: the on-device load path, the backup
// import path, and as the migration function for older profile versions. It must be TOTAL — never
// throw, and always return a fully-populated object for any object input — because every consumer
// (onboarding, the fast log, the profile editor, DayEditor's tab order) reads its fields directly.

test('sanitizeMenarcheApprox: accepts YYYY-MM in the past, rejects malformed, future, and implausible values', () => {
  api.setToday('2026-06-17');
  assert.equal(api.sanitizeMenarcheApprox('2020-03'), '2020-03');
  assert.equal(api.sanitizeMenarcheApprox('2026-06'), '2026-06', 'the current month is valid');
  assert.equal(api.sanitizeMenarcheApprox('2026-07'), null, 'future month');
  assert.equal(api.sanitizeMenarcheApprox('2030-01'), null, 'future year');
  // A future value is not merely wrong, it is dangerous: diff() would go negative and the
  // < DEVELOPMENTAL_DAY_SPAN comparison would pass forever, pinning her in the widened
  // adolescent irregularity band permanently.
  assert.equal(api.sanitizeMenarcheApprox('1900-01'), null, 'implausibly long ago');
  assert.equal(api.sanitizeMenarcheApprox('2020-13'), null, 'month out of range');
  assert.equal(api.sanitizeMenarcheApprox('2020-3'), null, 'unpadded month');
  assert.equal(api.sanitizeMenarcheApprox('2020-03-01'), null, 'full date is the wrong granularity');
  assert.equal(api.sanitizeMenarcheApprox(''), null);
  assert.equal(api.sanitizeMenarcheApprox(null), null);
  assert.equal(api.sanitizeMenarcheApprox(202003), null);
});

test('sanitizeProfile: a valid profile round-trips, and version is stamped to the current one', () => {
  api.setToday('2026-06-17');
  assert.deepEqual(api.sanitizeProfile({
    lifeStage: 'perimenopause', menarcheApprox: '1995-06',
    intents: ['symptoms', 'clinical'], effort: 'moderate',
    version: 1, completedAt: '2026-06-01', lastReviewedAt: '2026-06-10',
    drspPromptSince: '2026-06-01', conceiveSince: '2026-05-01',
  }), {
    lifeStage: 'perimenopause', menarcheApprox: '1995-06',
    intents: ['symptoms', 'clinical'], effort: 'moderate',
    version: 1, completedAt: '2026-06-01', lastReviewedAt: '2026-06-10',
    drspPromptSince: '2026-06-01', conceiveSince: '2026-05-01',
  });
});

test('sanitizeProfile: is TOTAL — every unknown or malformed field falls back to a neutral default rather than throwing or being preserved', () => {
  api.setToday('2026-06-17');
  assert.deepEqual(api.sanitizeProfile({}), {
    lifeStage: 'undisclosed', menarcheApprox: null, intents: [], effort: 'minimal',
    version: 1, completedAt: null, lastReviewedAt: null, drspPromptSince: null, conceiveSince: null,
  }, 'an empty object still yields a complete profile — consumers never see a half-built one');

  const junk = api.sanitizeProfile({
    lifeStage: 'wizard', menarcheApprox: 'whenever',
    intents: ['symptoms', 'symptoms', 'nonsense', 42, null], effort: 'heroic',
    version: 99, completedAt: 'yesterday', lastReviewedAt: 5, drspPromptSince: 'soon',
  });
  assert.equal(junk.lifeStage, 'undisclosed');
  assert.equal(junk.menarcheApprox, null);
  assert.deepEqual(junk.intents, ['symptoms'], 'unknown intents dropped, duplicates deduped, order preserved');
  assert.equal(junk.effort, 'minimal');
  assert.equal(junk.version, 1, 'version is stamped, not preserved — this function IS the migration');
  assert.equal(junk.completedAt, null);
  assert.equal(junk.lastReviewedAt, null);
  assert.equal(junk.drspPromptSince, null);
  // A profile written before this field existed must sanitize to "no window", i.e. the unlimited
  // prompt every DRSP user had before the auto-start shipped. Absent must never read as expired.
  assert.equal(api.sanitizeProfile({ lifeStage: 'reproductive' }).drspPromptSince, null);
});

test('sanitizeProfile: non-object input returns null, so "no profile yet" stays distinguishable from "an empty profile"', () => {
  // The distinction matters: null means she has never completed onboarding, which is what the
  // fast log and the profile editor branch on. An all-defaults object means she answered and
  // declined to say — a different state with different UI.
  assert.equal(api.sanitizeProfile(null), null);
  assert.equal(api.sanitizeProfile(undefined), null);
  assert.equal(api.sanitizeProfile('garbage'), null);
  assert.equal(api.sanitizeProfile(42), null);
  assert.equal(api.sanitizeProfile([{ lifeStage: 'pregnant' }]), null, 'an array is not a profile');
});

// --- days[iso].discharge (added 2026-08-30, audit item C3) -------------------------------------
//
// A PATHOLOGY axis, and the vectors below exist mostly to keep it from being quietly merged into
// `mucus`, which is the FERTILITY ladder. The two sit adjacent in the day editor and answer
// superficially similar questions; merging them would destroy the `eggwhite` fertile-window signal
// that every prevent/conceive user depends on.

// Worklist 2026-12-05 item 9: 'moist' is a mucus value. An id outside _MUCUS_SET is dropped, so
// without it a logged «حسِ نم» would vanish on the next save and on every import.
test('sanitizeEntry: a moist mucus reading survives', () => {
  assert.equal(api.sanitizeEntry({ mucus: 'moist' }).mucus, 'moist');
  assert.equal(api.sanitizeEntry({ mucus: 'damp', flow: 'light' }).mucus, undefined, 'an unknown id is still dropped');
});

test('sanitizeEntry: a valid discharge record survives, and does not disturb mucus', () => {
  const out = api.sanitizeEntry({ mucus: 'eggwhite', discharge: { consistency: 'thin_gray', odor: 'fishy' } });
  assert.deepEqual(out.discharge, { consistency: 'thin_gray', odor: 'fishy' });
  assert.equal(out.mucus, 'eggwhite', 'the two fields are independent and must both survive');
});

test('sanitizeEntry: either sub-key alone is valid — she may notice a smell and nothing else', () => {
  assert.deepEqual(api.sanitizeEntry({ discharge: { odor: 'fishy' } }).discharge, { odor: 'fishy' });
  assert.deepEqual(api.sanitizeEntry({ discharge: { consistency: 'normal' } }).discharge, { consistency: 'normal' });
});

test('sanitizeEntry: unknown discharge values are dropped per-key, not silently coerced', () => {
  const out = api.sanitizeEntry({ discharge: { consistency: 'eggwhite', odor: 'fishy' } });
  assert.deepEqual(out.discharge, { odor: 'fishy' },
    'a mucus id must NOT be accepted as a consistency — that is exactly the conflation to prevent');
});

test('sanitizeEntry: an empty or fully-invalid discharge object is dropped, leaving the rest of the day intact', () => {
  // Paired with a real field so the assertion isolates the discharge drop: with nothing valid at
  // all sanitizeEntry returns null for the whole entry, which is correct but tests something else.
  assert.equal(api.sanitizeEntry({ flow: 'light', discharge: {} }).discharge, undefined);
  assert.equal(api.sanitizeEntry({ flow: 'light', discharge: { consistency: 'nope' } }).discharge, undefined);
  assert.equal(api.sanitizeEntry({ flow: 'light', discharge: 'fishy' }).discharge, undefined,
    'a non-object must not throw or survive');
  assert.equal(api.sanitizeEntry({ flow: 'light', discharge: {} }).flow, 'light',
    'a bad discharge value must never take the rest of the day down with it');
});

test('sanitizeEntry: fractional values on the integer scales are DROPPED (energy, sympLevels, pain.severity)', () => {
  // The UI writes whole steps only and the native ports store integers; 2.5 used to survive here,
  // so a crafted backup read differently in the PWA and in the native apps.
  assert.equal(api.sanitizeEntry({ energy: 2.5 }), null);
  assert.deepEqual(api.sanitizeEntry({ energy: 3, sympLevels: { cramps: 2.5, headache: 2 } }), { energy: 3, sympLevels: { headache: 2 } });
  assert.deepEqual(api.sanitizeEntry({ pain: { severity: 1.5, side: 'left' } }), { pain: { side: 'left' } });
  assert.deepEqual(api.sanitizeEntry({ pain: { severity: 2 } }), { pain: { severity: 2 } });
});
