// Saved screening results (added 2026-12-16). Saving is OPT-IN — nothing is written until she taps
// «ذخیره» — and a record is {id, toolId, date, totalScore, band}: never an answer, never PHQ-9 item 9.
//
// What lives where:
//   this file           the sanitizer's totality, the record builder, the band-key ledger against
//                       the real tool data in every locale, summarizeResult (the ONLY bridge from her
//                       answers to storage), the backup import, and source guards for the decoy
//                       refusal and the no-network / no-notification rule.
//   ui-smoke.test.js    the real user path: no save without the tap, the stored record's exact keys,
//                       undo, delete, and the real decoy unlock (invisible, unsaveable, export empty).
//   data-tab-import-merge.test.js   merge hands the file's list up for the union, replace takes it.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SR = require(path.join(ROOT, 'src', 'screening', 'screeningResults.js'));
const { extractProfileFields } = require(path.join(ROOT, 'src', 'backupProfile.js'));
const { MAX_ARCHIVE_RECORDS } = require(path.join(ROOT, 'src', 'engine.js'));
const LOCALES = ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];

const good = (o = {}) => ({ id: 'r1', toolId: 'gad7', date: '2026-12-01', totalScore: 12, band: 'moderate', ...o });

// ── the sanitizer is TOTAL ──────────────────────────────────────────────────────────────────
test('sanitizeScreeningResults: anything that is not an array is an empty list, never a throw', () => {
  for (const v of [undefined, null, 0, 'x', {}, { 0: good() }, true]) {
    assert.deepEqual(SR.sanitizeScreeningResults(v), []);
  }
});

test('sanitizeScreeningResults: one bad record never costs her the rest of the list', () => {
  const hostile = {};
  Object.defineProperty(hostile, 'toolId', { get() { throw new Error('boom'); }, enumerable: true });
  const list = [
    good({ id: 'a' }),
    null, 42, 'phq9', [good()], hostile,
    good({ id: 'b', toolId: 'mrs' }),            // not a tool this tab scores (MRS lives elsewhere)
    good({ id: 'c', toolId: 'someFutureTool' }), // a later build's tool
    good({ id: 'd', date: '2026-1-1' }),
    good({ id: 'e', date: 20261201 }),
    good({ id: 'f', totalScore: -1 }),
    good({ id: 'g', totalScore: 2.5 }),
    good({ id: 'h', totalScore: '12' }),
    good({ id: '' }),
    good({ id: 'x'.repeat(65) }),
    good({ id: 'z' }),
  ];
  const out = SR.sanitizeScreeningResults(list);
  assert.deepEqual(out.map(r => r.id), ['a', 'z'], 'only the two well-formed records survive, in order');
});

test('sanitizeScreeningResults: an unknown band drops the BAND, not the record (a later build\'s ladder)', () => {
  const [r] = SR.sanitizeScreeningResults([good({ band: 'extremelySevere' })]);
  assert.equal(r.band, null);
  assert.equal(r.totalScore, 12, 'the rest of the record is kept');
  const [n] = SR.sanitizeScreeningResults([good({ toolId: 'breast', band: 'any', totalScore: null })]);
  assert.equal(n.band, null, 'a tool with no band ladder can never carry a band');
});

test('sanitizeScreeningResults: anything beyond the five fields is stripped — answers can never ride along', () => {
  const [r] = SR.sanitizeScreeningResults([good({ toolId: 'phq9', band: 'mild', totalScore: 7,
    items: { 9: 3 }, values: [0, 0, 0, 0, 0, 0, 0, 0, 3], answers: [1], selfHarm: true, createdAt: 1 })]);
  assert.deepEqual(Object.keys(r).sort(), ['band', 'date', 'id', 'toolId', 'totalScore']);
});

test('sanitizeScreeningResults: dedupes by id (first wins) and caps at MAX_ARCHIVE_RECORDS, keeping the newest', () => {
  assert.deepEqual(SR.sanitizeScreeningResults([good({ id: 'a', totalScore: 1 }), good({ id: 'a', totalScore: 2 })])
    .map(r => r.totalScore), [1]);
  const many = Array.from({ length: MAX_ARCHIVE_RECORDS + 5 }, (_, i) => good({ id: 'n' + i }));
  const out = SR.sanitizeScreeningResults(many);
  assert.equal(out.length, MAX_ARCHIVE_RECORDS);
  assert.equal(out[out.length - 1].id, 'n' + (MAX_ARCHIVE_RECORDS + 4));
});

test('makeScreeningResult: builds exactly five fields from named inputs, or returns null', () => {
  const r = SR.makeScreeningResult({ toolId: 'phq9', date: '2026-12-16', totalScore: 17, band: 'moderatelySevere',
    values: [2, 2, 2, 2, 2, 2, 2, 2, 1], item9: 1 });
  assert.deepEqual(Object.keys(r).sort(), ['band', 'date', 'id', 'toolId', 'totalScore']);
  assert.ok(r.id && typeof r.id === 'string');
  assert.equal(SR.makeScreeningResult({ toolId: 'nope', date: '2026-12-16' }), null);
  assert.equal(SR.makeScreeningResult({ toolId: 'phq9', date: 'today' }), null);
  assert.equal(SR.makeScreeningResult(), null);
});

test('resultsForTool: newest first; a later save on the same day comes first', () => {
  const list = [good({ id: 'old', date: '2026-01-01' }), good({ id: 'd1', date: '2026-06-01' }),
    good({ id: 'other', toolId: 'phq9', date: '2026-12-01' }), good({ id: 'd2', date: '2026-06-01' })];
  assert.deepEqual(SR.resultsForTool(list, 'gad7').map(r => r.id), ['d2', 'd1', 'old']);
  assert.deepEqual(SR.resultsForTool(null, 'gad7'), []);
});

// ── the band-key ledger against the real data ──────────────────────────────────────────────
test('band keys: every ladder has exactly as many keys as the tool has bands/branches, in every locale', async () => {
  // Without this, a re-extraction that adds or removes a band shifts every saved key by one and the
  // history silently starts naming the wrong band.
  for (const loc of LOCALES) {
    const m = await import(path.join(ROOT, 'src', 'screening', `screening.${loc}.js`));
    for (const [id, keys] of Object.entries(SR.SCREENING_BAND_KEYS)) {
      const tool = m.SCREENING_TOOLS[id];
      if (!tool) continue;
      const branches = m.PER_TOOL_RESULT && m.PER_TOOL_RESULT[id] && m.PER_TOOL_RESULT[id].branches;
      const ladder = branches || tool.bands || [];
      // A locale may lack a tool's result copy (readyToolsFor hides it there); only check ladders that exist.
      if (!ladder.length) continue;
      assert.equal(ladder.length, keys.length, `${loc}/${id}: ${ladder.length} bands in the data, ${keys.length} keys`);
    }
  }
  const fa = await import(path.join(ROOT, 'src', 'screening', 'screening.fa.js'));
  for (const id of Object.keys(SR.SCREENING_BAND_KEYS)) {
    const has = (fa.PER_TOOL_RESULT?.[id]?.branches || fa.SCREENING_TOOLS[id]?.bands || []).length;
    assert.ok(has > 0, `fixture guard: fa has a ladder for ${id}`);
  }
});

test('the tool list: every saved-result tool is a real extracted tool, and mrs is not one', async () => {
  const fa = await import(path.join(ROOT, 'src', 'screening', 'screening.fa.js'));
  for (const id of SR.SCREENING_RESULT_TOOL_IDS) assert.ok(fa.SCREENING_TOOLS[id], id);
  assert.ok(!SR.SCREENING_RESULT_TOOL_IDS.includes('mrs'), 'MRS has its own archive (mrsAssessments)');
});

// ── summarizeResult: the only bridge from her answers to storage ───────────────────────────
let summarizeResult, bandTitle, faTools;
test('load Screening.jsx', async () => {
  const entry = `import { summarizeResult, bandTitle } from '../src/tabs/Screening.jsx';
    globalThis.__sr = { summarizeResult, bandTitle };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: path.join(ROOT, 'test'), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' } });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  ({ summarizeResult, bandTitle } = globalThis.__sr);
  const fa = await import(path.join(ROOT, 'src', 'screening', 'screening.fa.js'));
  // The shape Screening.jsx builds for each tool when it loads a locale.
  faTools = id => ({ ...fa.SCREENING_TOOLS[id], id,
    __yesno: fa.YESNO_RESULT?.[id] || null, __perTool: fa.PER_TOOL_RESULT?.[id] || null, __yesnoScale: fa.YESNO_SCALE || [] });
});

test('PHQ-9: a saved result contains NO per-item data — and item 9 cannot be told apart beyond the total', () => {
  const cfg = faTools('phq9');
  assert.equal(cfg.selfHarmIndex, 8, 'fixture guard: item 9 is the self-harm item');
  const item9Positive = [2, 2, 2, 2, 2, 2, 2, 1, 3];  // total 18, item 9 answered «تقریباً هر روز»
  const item9Negative = [2, 2, 2, 2, 2, 2, 3, 3, 0];  // total 18, item 9 «اصلاً»
  const a = summarizeResult(cfg, item9Positive);
  const b = summarizeResult(cfg, item9Negative);
  assert.deepEqual(Object.keys(a).sort(), ['band', 'totalScore'], 'the summary is two scalars');
  assert.deepEqual(a, b, 'two answer sets that differ at item 9 but share a total produce the SAME summary');
  const rec = SR.makeScreeningResult({ toolId: 'phq9', date: '2026-12-16', ...a });
  assert.deepEqual(Object.keys(rec).sort(), ['band', 'date', 'id', 'toolId', 'totalScore']);
  assert.ok(Object.values(rec).every(v => v === null || typeof v !== 'object'), 'no array or object anywhere in it');
  assert.equal(rec.totalScore, 18);
  assert.equal(rec.band, 'moderatelySevere');
});

test('summarizeResult: the saved band is the band the screen showed', () => {
  const phq = faTools('phq9');
  assert.deepEqual(summarizeResult(phq, Array(9).fill(0)), { totalScore: 0, band: 'minimal' });
  assert.deepEqual(summarizeResult(phq, Array(9).fill(3)), { totalScore: 27, band: 'severe' });
  assert.equal(bandTitle(phq, 'severe'), phq.bands[4].label, 'and its title is read back from the tool data');
  const gad = faTools('gad7');
  assert.deepEqual(summarizeResult(gad, [2, 2, 2, 2, 2, 1, 1]), { totalScore: 12, band: 'moderate' });
  const isi = faTools('isi');
  assert.deepEqual(summarizeResult(isi, Array(7).fill(2)), { totalScore: 14, band: 'subthreshold' });
  assert.equal(bandTitle(isi, 'subthreshold'), isi.__perTool.branches[1].title);
});

test('summarizeResult: FINDRISC saves its POINTS, not the option-index sum', () => {
  const cfg = faTools('findrisc');
  const top = cfg.questions.map(q => q.options.length - 1);
  const s = summarizeResult(cfg, top);
  const indexSum = top.reduce((a, b) => a + b, 0);
  assert.notEqual(s.totalScore, indexSum, 'fixture guard: points and index sum differ here');
  assert.equal(s.totalScore, cfg.questions.reduce((n, q, i) => n + (q.options[top[i]].points || 0), 0));
});

test('summarizeResult: tools whose screen shows no single score save none — breast above all', () => {
  const allYes = id => Array(faTools(id).questions.length).fill(0);
  for (const id of ['breast', 'thyroid', 'uterine', 'perinatal', 'cervical']) {
    assert.deepEqual(summarizeResult(faTools(id), allYes(id)), { totalScore: null, band: null }, id);
  }
  for (const id of ['endo', 'hmb', 'threeiq', 'psst']) {
    const s = summarizeResult(faTools(id), allYes(id));
    assert.equal(s.totalScore, null, `${id} prints a band title, not a score`);
    assert.ok(SR.SCREENING_BAND_KEYS[id].includes(s.band), `${id}: band ${s.band}`);
  }
  // The two yes/no tools that print a count save that count.
  assert.equal(summarizeResult(faTools('cvd'), allYes('cvd')).totalScore, faTools('cvd').questions.length);
  assert.equal(summarizeResult(faTools('iof'), allYes('iof')).totalScore, faTools('iof').questions.length);
});

// ── merge-import: a UNION, local wins (2026-12-16) ─────────────────────────────────
test('mergeScreeningResults: union deduped on {toolId, date, totalScore, band}; every local record kept as is', () => {
  const local = [good({ id: 'a' }), good({ id: 'b', toolId: 'phq9', totalScore: 9, band: 'mild' })];
  const file = [
    good({ id: 'other-phone' }),                                   // same result as 'a', other id: dropped
    good({ id: 'c', date: '2026-12-05', totalScore: 7, band: 'mild' }),   // new: added
    good({ id: 'c2', date: '2026-12-05', totalScore: 7, band: 'mild' }),  // duplicate inside the file
    good({ id: 'b', toolId: 'isi', totalScore: 3, band: 'none' }),        // id clash, different result
    { toolId: 'nope' },                                             // malformed: dropped, costs nothing
  ];
  const got = SR.mergeScreeningResults(local, file);
  assert.deepEqual(got.slice(0, 2), local, 'local records come first, unchanged, in their order');
  assert.equal(got.length, 4);
  assert.deepEqual(got[2], file[1]);
  assert.equal(got[3].toolId, 'isi', 'an id clash with different content keeps the file\'s result');
  assert.notEqual(got[3].id, 'b', '…under a fresh id, so the local record is not shadowed');
  assert.deepEqual(SR.mergeScreeningResults(local, undefined), local, 'nothing in the file: nothing changes');
  assert.deepEqual(SR.mergeScreeningResults(undefined, [good()]), [good()], 'empty device: the file\'s list');
});

test('mergeScreeningResults: at the cap, file records are left out — never a local one', () => {
  const local = Array.from({ length: MAX_ARCHIVE_RECORDS }, (_, i) => good({ id: 'l' + i, totalScore: i % 999 }));
  const got = SR.mergeScreeningResults(local, [good({ id: 'f', date: '2026-12-09', totalScore: 1 })]);
  assert.equal(got.length, MAX_ARCHIVE_RECORDS);
  assert.deepEqual(got, local, 'every local record survives a merge into a full list');
});

// ── backups ────────────────────────────────────────────────────────────────────────────────
test('backup import: an older file (no key) leaves her results untouched; a newer one is sanitized', () => {
  assert.equal(extractProfileFields({ days: {} }).screeningResults, undefined,
    'undefined is what tells saveAll to leave the device value alone');
  const got = extractProfileFields({ screeningResults: [good({ id: 'k' }), { toolId: 'phq9' }, good({ id: 'f', toolId: 'future' })] });
  assert.deepEqual(got.screeningResults.map(r => r.id), ['k']);
  assert.deepEqual(extractProfileFields({ screeningResults: 'garbage' }).screeningResults, []);
});

test('backup import: a key this build does not know (a NEWER build\'s field) costs nothing else', () => {
  // The same property an OLDER build relies on when it restores a file carrying screeningResults:
  // extractProfileFields names its keys, so an unknown top-level key is ignored, not fatal.
  const got = extractProfileFields({ profileName: 'P', someFutureArchive: [{ x: 1 }], screeningResults: [good()] });
  assert.equal(got.profileName, 'P');
  assert.equal(got.screeningResults.length, 1);
  assert.ok(!('someFutureArchive' in got));
});

test('backup export: both payloads carry screeningResults (plaintext and encrypted)', () => {
  const src = read('src/tabs/DataTab.jsx');
  const payloads = src.match(/mrsAssessments,breastChecks,screeningResults,breastCheckReminder/g) || [];
  assert.equal(payloads.length, 2, 'both export payloads must list screeningResults');
});

// ── decoy refusal lives in the ACTION, not only the render ─────────────────────────────────
function callbackBody(src, name) {
  const m = new RegExp(`const ${name}=useCallback\\(\\(([^)]*)\\)=>\\{([\\s\\S]*?)\\n  \\},\\[`).exec(src);
  assert.ok(m, `could not find ${name} in App.jsx`);
  return m[2];
}
const refusesFirst = body => /^\s*if\(decoyRef\.current\) return (null|false);/.test(body);

test('App.jsx: saving, deleting and un-deleting a screening result all refuse under decoy, first thing, via decoyRef', () => {
  const app = read('src/App.jsx');
  for (const name of ['saveScreeningResult', 'deleteScreeningResult', 'restoreScreeningResult']) {
    assert.ok(refusesFirst(callbackBody(app, name)), `${name} must open with if(decoyRef.current) return …`);
  }
  // Negative control: the same check on a body without the line fails.
  const stripped = callbackBody(app, 'deleteScreeningResult').replace(/^\s*if\(decoyRef\.current\) return false;/, '');
  assert.equal(refusesFirst(stripped), false, 'negative control: the guard must notice a missing refusal');
  // And the props reaching the tab are null under decoy.
  assert.match(app, /onSaveResult=\{isDecoy\?null:saveScreeningResult\}/);
  assert.match(app, /onDeleteResult=\{isDecoy\?null:deleteScreeningResult\}/);
  assert.match(app, /onRestoreResult=\{isDecoy\?null:restoreScreeningResult\}/);
  assert.match(app, /results=\{displayScreeningResults\}/);
});

// ── no network, nothing leaves the device, no notifications about results ────────────────
test('no network and no notification path touches saved screening results', () => {
  for (const f of ['src/screening/screeningResults.js', 'src/tabs/Screening.jsx']) {
    const s = read(f);
    for (const bad of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'showNotification', 'new Notification', 'postMessage(']) {
      assert.ok(!s.includes(bad), `${f} must not contain ${bad}`);
    }
  }
  for (const f of ['src/sw.js', 'src/notifications.js', 'src/feed.js', 'src/pushRelay.js', 'push-relay/src']) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const files = fs.statSync(p).isDirectory() ? fs.readdirSync(p).map(x => path.join(p, x)) : [p];
    for (const file of files) {
      assert.ok(!fs.readFileSync(file, 'utf8').includes('screeningResults'), `${path.relative(ROOT, file)} must never read screeningResults`);
    }
  }
});

// ── the claim matches the code ─────────────────────────────────────────────────────────────
test('privacy text: the in-app policy, PRIVACY.fa.md, PRIVACY.md and the banner all say saving needs her tap', () => {
  const { MESSAGES_FA } = require(path.join(ROOT, 'src', 'messages.fa.js'));
  assert.match(MESSAGES_FA['privacyPolicy.dialog.screeningParagraph'], /فقط وقتی خودت «ذخیره» رو بزنی/);
  assert.match(MESSAGES_FA['screening.page.savedOnTapNote'], /مگه خودت زیرش «ذخیره» رو بزنی/);
  assert.match(read('src/components.jsx'), /t\('privacyPolicy\.dialog\.screeningParagraph'\)/, 'the paragraph is rendered');
  assert.match(read('PRIVACY.fa.md'), /نتیجهٔ غربالگری هم ذخیره نمی‌شود، مگر این‌که خودتان زیر آن «ذخیره» را بزنید/, 'PRIVACY.fa.md (Persian) covers it');
  assert.match(read('PRIVACY.md'), /A screening result\s+is stored only if you tap «Save»/, 'PRIVACY.md (English) covers it');
  // What makes these TRUE is pinned behaviourally in ui-smoke: reaching a result stores nothing.
  assert.match(read('test/ui-smoke.test.js'), /reaching a result must save NOTHING on its own/);
});

// Prereview K3 (2026-12-21): "only on this phone" was false. An exported or auto backup carries the
// saved scores too (a saved PHQ-9 score is depression data). No locale may say "only" about the phone,
// and every locale must mention the backup in the four save strings.
test('save copy: no locale says the saved score is ONLY on this phone, and each names the backup', () => {
  const { MESSAGES_FA } = require(path.join(ROOT, 'src', 'messages.fa.js'));
  const KEYS = ['screening.save.explain', 'screening.save.done', 'screening.page.savedOnTapNote', 'screening.history.note'];
  const ONLY = { fa: /فقط روی همین گوشی/, en: /only on this phone/i, ar: /الهاتف فقط/, es: /solo en este teléfono/i,
    fr: /(seulement|uniquement) sur ce téléphone/i, ur: /صرف اسی فون/, ps: /یوازې په همدې موبایل/, hy: /միայն այս հեռախոսում/i };
  const BACKUP = { fa: /پشتیبان/, en: /backup/i, ar: /احتياطي/, es: /copia de seguridad/i, fr: /sauvegarde/i, ur: /بیک اپ/, ps: /بیک اپ/, hy: /պահուստային/ };
  const bundles = { fa: MESSAGES_FA };
  for (const l of ['en', 'ar', 'es', 'fr', 'ur', 'ps', 'hy']) bundles[l] = JSON.parse(read(`src/messages/${l}.json`));
  for (const [l, b] of Object.entries(bundles)) {
    for (const k of KEYS) {
      assert.ok(Object.hasOwn(b, k), `${l} ${k} missing`);
      assert.doesNotMatch(b[k], ONLY[l], `${l} ${k} still says "only on this phone"`);
    }
    for (const k of ['screening.save.explain', 'screening.page.savedOnTapNote', 'screening.history.note']) {
      assert.match(b[k], BACKUP[l], `${l} ${k} must mention the backup`);
    }
  }
  // The wipe clause: every locale says the wipe clears the PHONE, not backup files kept elsewhere
  // (es/fr/ur/ps added 2026-12-21; before that they said the wipe erases these, full stop).
  const NOT_BACKUPS = { fa: /نه از فایل‌های پشتیبانی/, en: /not from backup files/, ar: /لا من ملفات النسخ الاحتياطية/,
    es: /no de las copias de seguridad/, fr: /pas des fichiers de sauvegarde/, ur: /ان بیک اپ فائلوں سے نہیں/,
    ps: /نه له هغو بیک اپ فایلونو/, hy: /ոչ այն պահուստային ֆայլերից/ };
  for (const [l, b] of Object.entries(bundles)) {
    assert.match(b['screening.history.note'], NOT_BACKUPS[l], `${l} history note must not promise the wipe reaches backups`);
  }
});

test('wipeAll resets screeningResults in BOTH the fresh object and the React setter run', () => {
  // save-all-wiring.test.js checks `fresh` for every field but not the setter run, so without the
  // setter a wipe would empty storage while the list stayed on screen until reload. Negative control
  // run 2026-12-16: deleting `setScreeningResults([]);` from wipeAll fails this and passes that file.
  const app = read('src/App.jsx');
  const m = /const wipeAll=useCallback\(async\(\)=>\{([\s\S]*?)\n  \},\[/.exec(app);
  assert.ok(m, 'could not locate wipeAll');
  assert.match(m[1], /screeningResults:\[\]/, 'fresh object');
  assert.match(m[1], /setScreeningResults\(\[\]\)/, 'setter run');
});
