// Regression test for backupNudgeBody (src/notifications.js).
//
// Added 2026-08-10 after a test-user report: the backup-nudge notification (and its in-app
// mirror, feed.js's backupNudgeAlert card) always said "بیش از ۶۰ روز گذشته" (more than 60 days
// have passed) no matter how long it had ACTUALLY been since the last export — even though the
// real elapsed day count (staleDays) was already computed right next to the hardcoded string, just
// never used. Fixed by interpolating the real value via toLocaleDigits, with a distinct message for "never
// exported at all" (staleDays === null, a different situation from "very stale").
//
// notifications.js is ESM and pulls in content.jsx/storage.js, so it's bundled with esbuild and
// probed via a data: URL import — same approach as drsp-catalog.test.js/decoy-strip.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { before: beforeAllPin, after: afterAllPin } = require('node:test');
const { pinLocalHour } = require('./pin-local-hour.cjs');
// Morning, so date-anchored alerts are past their earliest hour whatever time the suite runs.
let restoreHour;
beforeAllPin(() => { restoreHour = pinLocalHour(10); });
afterAllPin(() => restoreHour());
const esbuild = require('esbuild');

async function loadModule() {
  const entry = `
    import { backupNudgeBody, staleAppWarningTitle, staleAppWarningBody, STALE_APP_WARNING_DAYS, STALE_APP_SEND_DAYS, staleAppWarningDue, notifEngine, coOccurrenceAlertStep, CO_OCCURRENCE_SEND_DAYS, personalizedPhaseSymptom, phaseAlertCopy, PHASE_SYMPTOM_MIN_CYCLES, PHASE_SYMPTOM_COPY, habitNudgeStep, HABIT_NUDGE_SEND_DAYS } from '../src/notifications.js';
    import { setLocale, getLocale } from '../src/locale-core.js';
    import { ensureBundle, registerBundleLoader } from '../src/i18n.js';
    // i18n.js declares no loaders — each environment registers its own (main.jsx uses import(),
    // sw.js uses fetch). This bundle is built by esbuild, so import() resolves inside it the same
    // way the app's does. Without these, ensureBundle resolves false and every assertion below
    // reads the Persian fallback instead of the locale it names.
    registerBundleLoader('ar', () => import('../src/messages.ar.js').then(m => m.MESSAGES_AR));
    registerBundleLoader('ur', () => import('../src/messages.ur.js').then(m => m.MESSAGES_UR));
    registerBundleLoader('ps', () => import('../src/messages.ps.js').then(m => m.MESSAGES_PS));
    registerBundleLoader('en', () => import('../src/messages.en.js').then(m => m.MESSAGES_EN));
    registerBundleLoader('es', () => import('../src/messages.es.js').then(m => m.MESSAGES_ES));
    registerBundleLoader('fr', () => import('../src/messages.fr.js').then(m => m.MESSAGES_FR));
    globalThis.__notif = { backupNudgeBody, staleAppWarningTitle, staleAppWarningBody, STALE_APP_WARNING_DAYS, STALE_APP_SEND_DAYS, staleAppWarningDue, notifEngine, coOccurrenceAlertStep, CO_OCCURRENCE_SEND_DAYS, personalizedPhaseSymptom, phaseAlertCopy, PHASE_SYMPTOM_MIN_CYCLES, PHASE_SYMPTOM_COPY, habitNudgeStep, HABIT_NUDGE_SEND_DAYS, setLocale, getLocale, ensureBundle };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__notif;
}

let M;
test('load notifications.js', async () => {
  M = await loadModule();
  assert.equal(typeof M.backupNudgeBody, 'function');
});

test('backupNudgeBody: never-exported (staleDays===null) gets its own wording, with no day count at all', () => {
  const body = M.backupNudgeBody(null);
  assert.match(body, /هنوز هیچ فایل پشتیبانی نگرفتی/, 'distinct never-exported message');
  assert.ok(!/[0-9۰-۹]/.test(body), 'no stray day count when there is nothing to count');
});

test('backupNudgeBody: reflects the REAL elapsed day count, not a hardcoded 60 — regression for the 2026-08-10 report', () => {
  assert.match(M.backupNudgeBody(61), /۶۱ روز از آخرین پشتیبانت گذشته/);
  assert.match(M.backupNudgeBody(90), /۹۰ روز از آخرین پشتیبانت گذشته/);
  assert.match(M.backupNudgeBody(200), /۲۰۰ روز از آخرین پشتیبانت گذشته/);
  // the bug: every one of these used to literally render "بیش از ۶۰ روز گذشته" regardless of input
  assert.ok(!/بیش از ۶۰/.test(M.backupNudgeBody(90)), '90-day-stale body must not still say "over 60"');
  assert.ok(!/بیش از ۶۰/.test(M.backupNudgeBody(200)), '200-day-stale body must not still say "over 60"');
});

// ⚠️ ASYNC and awaiting ensureBundle since 2026-09-12, and the reason is the point of the test.
// Locale bundles are fetched on demand now (i18n.js's BUNDLE_LOADERS), so setLocale('ps') alone
// puts the module into Pashto with no Pashto MESSAGES in memory — and t() degrades to the Persian
// fallback rather than throwing, which is exactly the "hardcoded Persian" symptom this test was
// written for in the first place. Production awaits the same call at both of its setLocale sites
// (App.jsx's setAppLocale, sw.js's background run); a test that skipped it would be testing a
// sequence the app never performs. test/locale-wiring.test.js guards those two call sites.
test('backupNudgeBody: localized in all supported languages', async () => {
  const original = M.getLocale();
  for (const loc of ['ps', 'en', 'es', 'ar', 'ur', 'fr', 'fa']) await M.ensureBundle(loc);
  try {
    // Pashto (the user reported issue: previously showed hardcoded Persian)
    M.setLocale('ps');
    assert.match(M.backupNudgeBody(null), /تاسو تر دې دمه د شاتړ هېڅ فایل نه دی جوړ کړی/);
    assert.match(M.backupNudgeBody(61), /له وروستي شاتړ څخه ۶۱ ورځې تېرې شوې دي/);

    // English
    M.setLocale('en');
    assert.match(M.backupNudgeBody(null), /You haven't created any backup file yet/);
    assert.match(M.backupNudgeBody(61), /61 days have passed since the last backup/);

    // Spanish
    M.setLocale('es');
    assert.match(M.backupNudgeBody(null), /Todavía no has hecho ninguna copia de seguridad/);
    assert.match(M.backupNudgeBody(61), /Han pasado 61 días desde tu última copia de seguridad/);

    // Arabic
    M.setLocale('ar');
    assert.match(M.backupNudgeBody(null), /لم تقومي بإنشاء أي ملف نسخ احتياطي بعد/);
    assert.match(M.backupNudgeBody(61), /مرت ٦١ يومًا منذ آخر نسخ احتياطي/);

    // Urdu
    M.setLocale('ur');
    assert.match(M.backupNudgeBody(null), /آپ نے ابھی تک کوئی بیک اپ فائل نہیں بنائی/);
    assert.match(M.backupNudgeBody(61), /آخری بیک اپ سے ۶۱ دن گزر چکے ہیں/);
  } finally {
    M.setLocale(original);
  }
});

// --- staleAppWarning (added 2026-08-22) -----------------------------------------------------
// Regression coverage for the notification added after a real report: a user's Samsung phone
// wiped all her data after ~7 days of not opening the app (a storage-eviction failure mode, not
// the corruption one the localStorage mirror already covers — see App.jsx's storagePersistDenied
// comment). This alert tries to get her to reopen the app before that window closes. It can only
// fire through the same background-wake paths (Periodic Background Sync / push relay) every other
// notification here uses, so the tests below cover the GATING LOGIC — whether check() decides to
// try — not delivery, which this app has no way to guarantee from either thread.
function withFireSpy(fn) {
  const fired = [];
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async (id) => { fired.push(id); };
  return fn(fired).finally(() => { M.notifEngine.fire = real; });
}
const baseSettings = { period: false, pms: false, ovulation: false, dailyLog: false, doctorVisit: false, backupNudge: false, dailyQuote: false, hideContent: false, staleAppWarning: true };
const dayMs = 86400000;

// Copy split 2026-08-23: the day count moved to the TITLE and the body became the explanation, so
// the two halves no longer say the same thing twice. The body must ALSO no longer instruct her to
// go open the app — tapping the notification is what opens it, and that instruction is the specific
// thing the maintainers flagged as bad copy.
test('staleAppWarningTitle: interpolates the real elapsed day count', () => {
  assert.match(M.staleAppWarningTitle(5), /۵ روزه/);
  assert.match(M.staleAppWarningTitle(12), /۱۲ روزه/);
});

test('staleAppWarningBody: explains the mechanism, carries no day count, and does not tell her to go open the app', () => {
  const body = M.staleAppWarningBody();
  assert.ok(!/[0-9۰-۹]/.test(body), 'the count lives in the title now — repeating it here is the duplication that was removed');
  assert.ok(!/باز کن/.test(body), 'must not instruct her to open the app: the tap on this notification already does that');
  assert.match(body, /پاک/, 'must still state the actual risk plainly — this is a technical warning, not clinical copy');
});

test('stale_app_warning: does NOT fire when lastOpenedAt is 0/absent — never treated as "infinitely stale"', () =>
  withFireSpy(async (fired) => {
    const a = { hasData: true };
    const days = { '2026-08-01': { flow: 'medium' } };
    await M.notifEngine.check(a, days, baseSettings, [], null, 0);
    assert.ok(!fired.includes('stale_app_warning'), 'an absent timestamp must not be treated as maximally stale — that would false-alarm every existing user on their first check after this shipped');
  })
);

test('stale_app_warning: does NOT fire before STALE_APP_WARNING_DAYS have elapsed', () =>
  withFireSpy(async (fired) => {
    const a = { hasData: true };
    const days = { '2026-08-01': { flow: 'medium' } };
    const lastOpenedAt = Date.now() - (M.STALE_APP_WARNING_DAYS - 1) * dayMs;
    await M.notifEngine.check(a, days, baseSettings, [], null, lastOpenedAt);
    assert.ok(!fired.includes('stale_app_warning'));
  })
);

test('stale_app_warning: DOES fire once STALE_APP_WARNING_DAYS have elapsed and there is real data', () =>
  withFireSpy(async (fired) => {
    const a = { hasData: true };
    const days = { '2026-08-01': { flow: 'medium' } };
    const lastOpenedAt = Date.now() - M.STALE_APP_WARNING_DAYS * dayMs - 3600000;
    await M.notifEngine.check(a, days, baseSettings, [], null, lastOpenedAt);
    assert.ok(fired.includes('stale_app_warning'));
  })
);

// Cadence: day 5, 7, then weekly, nothing after day 30. Before, it fired on every
// day from day 5 with no end. Negative control: restoring `staleDays >= STALE_APP_WARNING_DAYS` as the
// condition fails the first vector below.
test('stale_app_warning: over 60 days without opening the app it fires on days 5, 7, 14, 21, 28 and never again', async () => {
  const firedOn = [];
  for (let d = 0; d <= 60; d++) {
    await withFireSpy(async (fired) => {
      const lastOpenedAt = Date.now() - d * dayMs - 3600000;
      await M.notifEngine.check({ hasData: true }, { '2026-08-01': { flow: 'medium' } }, baseSettings, [], null, lastOpenedAt);
      if (fired.includes('stale_app_warning')) firedOn.push(d);
    });
  }
  assert.deepEqual(firedOn, [5, 7, 14, 21, 28]);
});

test('staleAppWarningDue: the schedule starts at the day the settings row names', () => {
  assert.equal(M.STALE_APP_SEND_DAYS[0], M.STALE_APP_WARNING_DAYS);
  assert.equal(M.staleAppWarningDue(29), false);
  assert.equal(M.staleAppWarningDue(35), false);
});

test('stale_app_warning: does NOT fire for a user with no data yet — nothing to lose', () =>
  withFireSpy(async (fired) => {
    const a = { hasData: false };
    const days = {};
    const lastOpenedAt = Date.now() - (M.STALE_APP_WARNING_DAYS + 5) * dayMs;
    await M.notifEngine.check(a, days, baseSettings, [], null, lastOpenedAt);
    assert.ok(!fired.includes('stale_app_warning'));
  })
);

// Regression for the 2026-08-23 report ("in my android version it always show"). Two independent
// causes; this is the guard for the second one. The app being OPEN falsifies "you haven't opened
// this in N days", so a foreground check must never fire it however stale the stored timestamp is —
// and on open the timestamp IS stale, because the stamping effect's setState hasn't reached the
// notification ref yet when the heartbeat's first check runs. Negative control: deleting
// `&& inServiceWorker` from notifications.js makes this test fail.
//
// Every OTHER test in this section runs in plain node, where `window` is undefined and the module
// therefore takes its service-worker branch — that is the background path, which is the only path
// this notification is ever supposed to fire on.
test('stale_app_warning: never fires from the FOREGROUND thread, however stale the timestamp is', () =>
  withFireSpy(async (fired) => {
    const a = { hasData: true };
    const days = { '2026-08-01': { flow: 2 } };
    const lastOpenedAt = Date.now() - (M.STALE_APP_WARNING_DAYS + 30) * dayMs;
    // Make the module see a main-thread context: `window` present, notification permission granted
    // (that gate runs only outside the service worker, and reads through `self`).
    globalThis.window = globalThis;
    globalThis.self = globalThis;
    globalThis.Notification = { permission: 'granted' };
    try {
      await M.notifEngine.check(a, days, baseSettings, [], null, lastOpenedAt);
    } finally {
      delete globalThis.window; delete globalThis.self; delete globalThis.Notification;
    }
    assert.ok(!fired.includes('stale_app_warning'), 'the app is open — the warning it would show is false by construction');
  }));

test('stale_app_warning: respects the opt-out toggle (default on, but she can turn it off)', () =>
  withFireSpy(async (fired) => {
    const a = { hasData: true };
    const days = { '2026-08-01': { flow: 'medium' } };
    const lastOpenedAt = Date.now() - (M.STALE_APP_WARNING_DAYS + 5) * dayMs;
    await M.notifEngine.check(a, days, { ...baseSettings, staleAppWarning: false }, [], null, lastOpenedAt);
    assert.ok(!fired.includes('stale_app_warning'));
  })
);

// --- coOccurrenceAlertStep (added 2026-08-30) --------------------------------------------------
//
// The whole point of this notification is WHEN it stops, so the cadence is a pure exported
// function rather than logic buried in check() behind Notification.permission and IDB. Two
// failure modes it exists to prevent, both of which would look fine in a screenshot:
//   - it never stops, and nags someone who drifted off logging forever ("resolved" is not
//     observable — symptoms stop being logged, they are never logged as absent);
//   - it stops permanently on the first ack, so a genuinely NEW pattern later is never announced.

const CO = { axes: ['pain', 'bleedVolume'], count: 2 };

test('co-occurrence cadence: first sighting arms the episode and fires the same day', async () => {
  const { coOccurrenceAlertStep } = await loadModule();
  const r = coOccurrenceAlertStep(null, CO, '2026-05-01');
  assert.equal(r.fire, true);
  assert.equal(r.write, true);
  assert.deepEqual(r.state, { key: 'pain+bleedVolume', firstSeen: '2026-05-01', acked: false });
});

test('co-occurrence cadence: fires on days 0, 3 and 7 only — and is SILENT on every other day', async () => {
  const { coOccurrenceAlertStep, CO_OCCURRENCE_SEND_DAYS } = await loadModule();
  const state = { key: 'pain+bleedVolume', firstSeen: '2026-05-01', acked: false };
  const fired = [];
  for (let d = 0; d <= 14; d++) {
    const iso = `2026-05-${String(1 + d).padStart(2, '0')}`;
    if (coOccurrenceAlertStep(state, CO, iso).fire) fired.push(d);
  }
  assert.deepEqual(fired, CO_OCCURRENCE_SEND_DAYS,
    'a flat daily repeat is the specific failure this schedule exists to prevent');
  assert.ok(!fired.includes(8) && !fired.includes(14), 'it must go quiet after day 7, not continue');
});

test('co-occurrence cadence: an acknowledged episode never fires again, on any day', async () => {
  const { coOccurrenceAlertStep } = await loadModule();
  const state = { key: 'pain+bleedVolume', firstSeen: '2026-05-01', acked: true };
  for (const iso of ['2026-05-01', '2026-05-04', '2026-05-08', '2026-06-01']) {
    assert.equal(coOccurrenceAlertStep(state, CO, iso).fire, false, `must stay silent on ${iso}`);
  }
});

test('co-occurrence cadence: a NEW axis appearing is a new episode and re-arms even after an ack', async () => {
  const { coOccurrenceAlertStep } = await loadModule();
  const acked = { key: 'pain+bleedVolume', firstSeen: '2026-05-01', acked: true };
  const grown = { axes: ['pain', 'bleedVolume', 'vulvovaginal'], count: 3 };
  const r = coOccurrenceAlertStep(acked, grown, '2026-06-01');
  assert.equal(r.fire, true, '"and now this as well" is different news, not a repeat she dismissed');
  assert.equal(r.state.acked, false, 'the new episode starts unacknowledged');
  assert.equal(r.state.firstSeen, '2026-06-01', 'and its schedule restarts from today');
});

test('co-occurrence cadence: the SAME axis set after an ack does not re-arm just because time passed', async () => {
  const { coOccurrenceAlertStep } = await loadModule();
  const acked = { key: 'pain+bleedVolume', firstSeen: '2026-05-01', acked: true };
  assert.equal(coOccurrenceAlertStep(acked, CO, '2026-09-01').fire, false);
});

test('co-occurrence cadence: a stored date in the FUTURE re-anchors instead of firing forever', async () => {
  const { coOccurrenceAlertStep } = await loadModule();
  // Reachable via a clock change, a restored backup, or a timezone edge. Without the guard the
  // negative age matches no send-day, but firstSeen would stay in the future indefinitely.
  const state = { key: 'pain+bleedVolume', firstSeen: '2026-12-01', acked: false };
  const r = coOccurrenceAlertStep(state, CO, '2026-05-01');
  assert.equal(r.fire, false, 'do not fire off a nonsense age');
  assert.equal(r.write, true);
  assert.equal(r.state.firstSeen, '2026-05-01', 'it must re-anchor to today');
});

// --- Adolescent push suppression (added 2026-09-06, index task 26) ---------------------------
// Suppress the co-occurrence push and the personalized phase-symptom push for
// `a.developmentallyNormal` users. PUSH-ONLY — `clinicalCoOccurrence`/`symptomPatterns` themselves
// and their Insights-card renderings are untouched; these vectors test the notifEngine.check()
// firing decision, not the engine signal.
test('notifEngine.check: co-occurrence push does NOT fire for a developmentallyNormal user, even with a qualifying pattern', () =>
  withFireSpy2(async (fired) => {
    const a = { clinicalCoOccurrence: { axes: ['pain', 'vulvovaginal'], count: 2 }, developmentallyNormal: true };
    await M.notifEngine.check(a, {}, { ...baseSettings, coOccurrence: true }, [], null, null);
    assert.ok(!fired.some(f => f.id === 'co_occurrence'), 'must not push clinical alarm to an adolescent flagged developmentally normal');
  })
);

test('notifEngine.check: co-occurrence push still fires for the same pattern when developmentallyNormal is false — negative control for the vector above', () =>
  withFireSpy2(async (fired) => {
    const a = { clinicalCoOccurrence: { axes: ['pain', 'vulvovaginal'], count: 2 }, developmentallyNormal: false };
    await M.notifEngine.check(a, {}, { ...baseSettings, coOccurrence: true }, [], null, null);
    assert.ok(fired.some(f => f.id === 'co_occurrence'), 'a non-adolescent user with the identical pattern must still be alerted — proves the gate is developmentallyNormal-specific, not a general regression');
  })
);

// --- Personalized phase-entry alerts (added 2026-09-02) --------------------------------------
// the maintainers' idea: once a symptom recurs premenstrually across enough cycles, the existing
// period_alert/pms_alert pushes should name it and add one self-care tip instead of the generic
// text, rather than adding a third notification. personalizedPhaseSymptom()/phaseAlertCopy() are
// the pure pieces; the notifEngine.check() tests further down prove the two real call sites
// actually use them, and that hideContent/predictionsSuspended still gate the whole alert exactly
// as before.
function patternsFixture(overrides = {}) {
  return { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 3, premMean: 0.8, baseMean: 0.1 }], ...overrides };
}

test('personalizedPhaseSymptom: null with no symptomPatterns at all', () => {
  assert.equal(M.personalizedPhaseSymptom({}), null);
  assert.equal(M.personalizedPhaseSymptom({ symptomPatterns: [] }), null);
});

test('personalizedPhaseSymptom: PHASE_SYMPTOM_MIN_CYCLES is 3 — the maintainers\'s explicit bar, deliberately higher than engine.js symptomPatterns\' own 2-cycle floor', () => {
  assert.equal(M.PHASE_SYMPTOM_MIN_CYCLES, 3);
});

test('personalizedPhaseSymptom: null below the 3-cycle bar, even though the engine already surfaced the pattern at 2', () => {
  const a = { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 2, premMean: 0.8, baseMean: 0.1 }] };
  assert.equal(M.personalizedPhaseSymptom(a), null);
});

test('personalizedPhaseSymptom: matches once cycles reach the bar', () => {
  assert.deepEqual(M.personalizedPhaseSymptom(patternsFixture()), { id: 'cramps', cycles: 3 });
});

test('personalizedPhaseSymptom: a \'recurring\' (not phase-linked) pattern never personalizes, however many cycles', () => {
  const a = { symptomPatterns: [{ id: 'cramps', pattern: 'recurring', cycles: 9, premMean: 0.5, baseMean: 0.5 }] };
  assert.equal(M.personalizedPhaseSymptom(a), null, '\'recurring\' means frequent in both windows, i.e. NOT phase-linked — personalizing it would misattribute it to the phase');
});

test('personalizedPhaseSymptom: skips an id with no self-care tip and returns the next covered one', () => {
  const a = { symptomPatterns: [
    { id: 'made_up_untipped_symptom', pattern: 'premenstrual', cycles: 5, premMean: 0.9, baseMean: 0.1 },
    { id: 'headache', pattern: 'premenstrual', cycles: 4, premMean: 0.7, baseMean: 0.1 },
  ] };
  assert.deepEqual(M.personalizedPhaseSymptom(a), { id: 'headache', cycles: 4 });
});

test('personalizedPhaseSymptom: respects an explicit minCycles override', () => {
  const a = { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 4, premMean: 0.8, baseMean: 0.1 }] };
  assert.equal(M.personalizedPhaseSymptom(a, 5), null);
  assert.deepEqual(M.personalizedPhaseSymptom(a, 4), { id: 'cramps', cycles: 4 });
});

// --- Adolescent suggestion-effect suppression (added 2026-09-06, index task 26) ---------------
// The adolescent design research cites a study finding that "some users
// reported that their mood or pain levels changed according to app predictions, leading them to
// stop tracking" and names this push specifically as the mechanism. Gated inside
// personalizedPhaseSymptom() itself since it is the one choke point shared by this file's push AND
// feed.js's in-app daily-feed mirror (personalizedPhaseSuffix) — suppressing here suppresses both
// surfaces without duplicating the check at every call site.
test('personalizedPhaseSymptom: null for a developmentallyNormal user even with a fully-qualifying pattern', () => {
  const a = { ...patternsFixture(), developmentallyNormal: true };
  assert.equal(M.personalizedPhaseSymptom(a), null, 'the suggestion-effect gate must suppress the forecast regardless of how well the pattern otherwise qualifies');
});

test('personalizedPhaseSymptom: the identical pattern still personalizes when developmentallyNormal is false — negative control', () => {
  const a = { ...patternsFixture(), developmentallyNormal: false };
  assert.deepEqual(M.personalizedPhaseSymptom(a), { id: 'cramps', cycles: 3 }, 'proves the gate above is developmentallyNormal-specific, not a general regression in the matching logic');
});

test('phaseAlertCopy: falls back to generic wording for a developmentallyNormal user, never naming the symptom', () => {
  const a = { ...patternsFixture(), developmentallyNormal: true };
  const pms = M.phaseAlertCopy('notif.pmsAlert.title', 'notif.pmsAlert.body.generic', 'notif.pmsAlert.body.personalized', a);
  assert.equal(pms.body, 'احتمالاً روزهای پیش از پریودت شروع شده. یه ورزش ملایم یا چند حرکت کششی ممکنه این روزها حالت رو بهتر کنه.');
  assert.ok(!pms.body.includes('گرفتگی'), 'must not forecast the symptom to a developmentally-normal user');
});

test('phaseAlertCopy: generic branch: the exact pms_alert and period_alert words', () => {
  const noData = {};
  const period = M.phaseAlertCopy('notif.periodAlert.title', 'notif.periodAlert.body.generic', 'notif.periodAlert.body.personalized', noData);
  assert.equal(period.title, 'پریودت نزدیکه');
  assert.equal(period.body, 'پریودت احتمالاً فردا شروع می‌شه. اگه لازمه، پد یا تامپون دم دستت بذار.');
  const pms = M.phaseAlertCopy('notif.pmsAlert.title', 'notif.pmsAlert.body.generic', 'notif.pmsAlert.body.personalized', noData);
  assert.equal(pms.title, 'ورود به فاز پیش از قاعدگی (PMS)');
  assert.equal(pms.body, 'احتمالاً روزهای پیش از پریودت شروع شده. یه ورزش ملایم یا چند حرکت کششی ممکنه این روزها حالت رو بهتر کنه.');
});

test('phaseAlertCopy: personalized branch names the symptom and includes its self-care tip', () => {
  const pms = M.phaseAlertCopy('notif.pmsAlert.title', 'notif.pmsAlert.body.generic', 'notif.pmsAlert.body.personalized', patternsFixture());
  assert.match(pms.body, /گرفتگی زیر شکم/, 'must name the actual symptom label');
  assert.match(pms.body, /گرم کردن شکم/, 'must include the symptom.tip.cramps self-care line');
});

// notifEngine.check() integration — same withFireSpy shape as the rest of this file, but capturing
// the full (id, title, body) triple rather than just the id, since the thing under test IS the body.
function withFireSpy2(fn) {
  const fired = [];
  const real = M.notifEngine.fire;
  M.notifEngine.fire = async (id, title, body) => { fired.push({ id, title, body }); };
  return fn(fired).finally(() => { M.notifEngine.fire = real; });
}

test('notifEngine.check: pms_alert fires personalized text once the cycle bar is met', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false, daysToNext: 5, pmsDays: 5 };
    await M.notifEngine.check(a, {}, { ...baseSettings, pms: true }, [], null, null);
    const call = fired.find(f => f.id === 'pms_alert');
    assert.ok(call, 'pms_alert should have fired');
    assert.match(call.body, /گرفتگی زیر شکم/);
    assert.match(call.body, /گرم کردن شکم/);
  })
);

test('notifEngine.check: pms_alert falls back to the generic text below the cycle bar', () =>
  withFireSpy2(async (fired) => {
    const a = { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 2, premMean: 0.8, baseMean: 0.1 }],
      predictionsSuspended: false, predictionPending: false, daysToNext: 5, pmsDays: 5 };
    await M.notifEngine.check(a, {}, { ...baseSettings, pms: true }, [], null, null);
    const call = fired.find(f => f.id === 'pms_alert');
    assert.ok(call);
    assert.equal(call.body, 'احتمالاً روزهای پیش از پریودت شروع شده. یه ورزش ملایم یا چند حرکت کششی ممکنه این روزها حالت رو بهتر کنه.');
  })
);

test('notifEngine.check: period_alert fires personalized text once the cycle bar is met', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false, daysToNext: 1, pmsDays: 5 };
    await M.notifEngine.check(a, {}, { ...baseSettings, period: true }, [], null, null);
    const call = fired.find(f => f.id === 'period_alert');
    assert.ok(call);
    assert.match(call.body, /گرفتگی زیر شکم/);
  })
);

test('notifEngine.check: hideContent hides the personalized symptom text on the lock screen, same as every other alert', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false, daysToNext: 5, pmsDays: 5 };
    await M.notifEngine.check(a, {}, { ...baseSettings, pms: true, hideContent: true }, [], null, null);
    const call = fired.find(f => f.id === 'pms_alert');
    assert.ok(call);
    assert.equal(call.title, 'دشتان');
    assert.ok(!call.body.includes('گرفتگی'), 'personalized symptom text must not leak onto the lock screen');
  })
);

test('notifEngine.check: predictionsSuspended (pregnant/postpartum) suppresses the whole alert, personalized or not', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: true, predictionPending: false, daysToNext: 5, pmsDays: 5 };
    await M.notifEngine.check(a, {}, { ...baseSettings, pms: true }, [], null, null);
    assert.ok(!fired.some(f => f.id === 'pms_alert'), 'must not fire at all while predictions are suspended');
  })
);

test('notifEngine.check: pms_alert STILL fires for a developmentallyNormal user, but with the generic (non-forecasting) body — the base bleed-timing prediction is not suppressed, only the mood/symptom forecast', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), developmentallyNormal: true, predictionsSuspended: false, predictionPending: false, daysToNext: 5, pmsDays: 5 };
    await M.notifEngine.check(a, {}, { ...baseSettings, pms: true }, [], null, null);
    const call = fired.find(f => f.id === 'pms_alert');
    assert.ok(call, 'the alert itself (bleeding/PMS timing) must still reach her — §4.3 explicitly keeps this half, "predictions of bleeding are useful"');
    assert.equal(call.body, 'احتمالاً روزهای پیش از پریودت شروع شده. یه ورزش ملایم یا چند حرکت کششی ممکنه این روزها حالت رو بهتر کنه.', 'must be the generic body, never the personalized symptom forecast');
  })
);

// --- ovulation_alert contraception gate (2026-09-25) -------------------------------------------
// The body is feed.alert.fertileAlert.text — "the chance of pregnancy is at its highest". On
// hormonal contraception that is false unless a missed dose re-opened the risk, so it is gated
// exactly like feed.js's in-app card. The three vectors control each other: removing the gate fails
// the first; gating on contraception alone (no escape) fails the second and third.
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const fertileToday = () => ({ hasData: true, predictionsSuspended: false, fertileStart: localToday(), fertileEnd: localToday(), daysToNext: 14, pmsDays: 5 });

// Worklist 2026-12-05 item 2a: with the day-8 floor gone, a short cycle's fertile window can open ON her
// period, and the push fires there. Since the same day its body is the bleeding-day variant
// (`feed.alert.fertileAlert.textOnPeriod`): the window opens today even though she is bleeding, and sex on
// period days can lead to pregnancy when cycles are short. Any other first day keeps the usual text.
test('notifEngine.check: ovulation_alert on a short cycle\'s first period day uses the bleeding-day text', () =>
  withFireSpy2(async (fired) => {
    const E = require('./extract-engine.js').loadEngine();
    const today = localToday(), L = 18;
    const days = {};
    for (let c = 6; c >= 0; c--) for (let i = 0; i < 4; i++) { const iso = E.addISO(today, -c * L + i); if (iso <= today) days[iso] = { flow: 'medium' }; }
    E.setToday(today);
    const a = E.analyze(days, 'prevent', null);
    E.setToday(null);
    assert.equal(a.lastStart, today, 'fixture: today is cycle day 1');
    assert.equal(a.fertileStart, today, 'an 18-day cycle\'s window opens on day 1');
    await M.notifEngine.check(a, days, { ...baseSettings, ovulation: true }, [], null, null);
    const call = fired.find(f => f.id === 'ovulation_alert');
    assert.ok(call, 'the push fires on the first day of the window, bleeding or not');
    assert.match(call.body, /^روزهای باروریت از امروز شروع شده، با اینکه پریودی\./, 'the bleeding-day variant');
  })
);

// 2026-12-05: an irregular user avoiding pregnancy with no sign logged gets the irregular text as the
// push body too (`feed.alert.fertileAlert.textIrregular`), the same choice the card makes.
test('notifEngine.check: ovulation_alert for an irregular, calendar-only prevent user uses the irregular text', () =>
  withFireSpy2(async (fired) => {
    const E = require('./extract-engine.js').loadEngine();
    const today = localToday(), ints = [26, 34, 29, 24, 36, 31], starts = [];
    let s = E.addISO(today, -4); starts.push(s);
    for (let k = ints.length - 1; k >= 0; k--) { s = E.addISO(s, -ints[k]); starts.unshift(s); }
    const days = {};
    for (const st of starts) for (let i = 0; i < 4; i++) days[E.addISO(st, i)] = { flow: 'medium' };
    E.setToday(today);
    const a = E.analyze(days, 'prevent', null);
    E.setToday(null);
    assert.equal(a.regularity, 'irregular', 'fixture: irregular');
    assert.equal(a.fertileStart, today, 'fixture: the window opens today (cycle day 5)');
    assert.notEqual(a.phase, 'menstrual', 'fixture: not a period day');
    await M.notifEngine.check(a, days, { ...baseSettings, ovulation: true }, [], null, null);
    const call = fired.find(f => f.id === 'ovulation_alert');
    assert.ok(call, 'the push fires');
    assert.match(call.body, /^طول سیکل‌هات خیلی با هم فرق داره،/, 'the irregular variant');
  })
);

test('notifEngine.check: ovulation_alert for an irregular, calendar-only prevent user ALREADY logging temperature: keep-logging text', () =>
  withFireSpy2(async (fired) => {
    const E = require('./extract-engine.js').loadEngine();
    const today = localToday(), ints = [26, 34, 29, 24, 36, 31], starts = [];
    let s = E.addISO(today, -4); starts.push(s);
    for (let k = ints.length - 1; k >= 0; k--) { s = E.addISO(s, -ints[k]); starts.unshift(s); }
    const days = {};
    for (const st of starts) for (let i = 0; i < 4; i++) days[E.addISO(st, i)] = { flow: 'medium' };
    days[today] = { bbt: 36.4 };
    E.setToday(today);
    const a = E.analyze(days, 'prevent', null);
    E.setToday(null);
    assert.equal(a.regularity, 'irregular', 'fixture: irregular');
    assert.equal(a.fertileStart, today, 'fixture: the window opens today');
    assert.ok(a.bbtLoggedThisCycle > 0, 'fixture: a temperature logged this cycle');
    await M.notifEngine.check(a, days, { ...baseSettings, ovulation: true }, [], null, null);
    const call = fired.find(f => f.id === 'ovulation_alert');
    assert.ok(call, 'the push fires');
    assert.match(call.body, /دمای صبحت رو ادامه بده؛/, 'the keep-logging variant');
  })
);

test('notifEngine.check: ovulation_alert on a first fertile day that is NOT a period day keeps the usual text', () =>
  withFireSpy2(async (fired) => {
    await M.notifEngine.check({ ...fertileToday(), phase: 'follicular' }, {}, { ...baseSettings, ovulation: true }, [], null, null);
    const call = fired.find(f => f.id === 'ovulation_alert');
    assert.ok(call);
    assert.match(call.body, /^روزهای باروریت شروع شده؛/);
  })
);

test('notifEngine.check: ovulation_alert does NOT fire on hormonal contraception', () =>
  withFireSpy2(async (fired) => {
    await M.notifEngine.check({ ...fertileToday(), contraception: true, missedDoseActive: false }, {}, { ...baseSettings, ovulation: true }, [], null, null);
    assert.ok(!fired.some(f => f.id === 'ovulation_alert'), '"highest chance of pregnancy" is false for her');
  })
);

test('notifEngine.check: ovulation_alert DOES fire on hormonal contraception while a missed dose is active', () =>
  withFireSpy2(async (fired) => {
    await M.notifEngine.check({ ...fertileToday(), contraception: true, missedDoseActive: true }, {}, { ...baseSettings, ovulation: true }, [], null, null);
    assert.ok(fired.some(f => f.id === 'ovulation_alert'));
  })
);

test('notifEngine.check: ovulation_alert DOES fire on hormonal contraception after emergency contraception', () =>
  withFireSpy2(async (fired) => {
    await M.notifEngine.check({ ...fertileToday(), contraception: true, missedDoseActive: false, emergencyContraceptionActive: true }, {}, { ...baseSettings, ovulation: true }, [], null, null);
    assert.ok(fired.some(f => f.id === 'ovulation_alert'));
  })
);

test('notifEngine.check: ovulation_alert fires without contraception on the first fertile day', () =>
  withFireSpy2(async (fired) => {
    await M.notifEngine.check({ ...fertileToday(), contraception: false }, {}, { ...baseSettings, ovulation: true }, [], null, null);
    assert.ok(fired.some(f => f.id === 'ovulation_alert'));
  })
);

// --- habitNudgeStep (added 2026-09-21, Digital Twin plan Section 6) ----------------------------
//
// Same "when does it stop" concern as coOccurrenceAlertStep above, applied to a lower-stakes
// signal: reuses the identical self-terminating shape (pure cadence function, a small number of
// pings then silence, re-arm only on a genuine change — here, a different candidate id).

test('habit-nudge cadence: first sighting of a candidate arms it and fires the same day', async () => {
  const { habitNudgeStep } = await loadModule();
  const r = habitNudgeStep(null, 'gentle_stretch', '2026-09-01');
  assert.equal(r.fire, true);
  assert.equal(r.write, true);
  assert.deepEqual(r.state, { id: 'gentle_stretch', firstSeen: '2026-09-01' });
});

test('habit-nudge cadence: fires on days 0, 5 and 10 only — silent on every other day', async () => {
  const { habitNudgeStep, HABIT_NUDGE_SEND_DAYS } = await loadModule();
  const state = { id: 'gentle_stretch', firstSeen: '2026-09-01' };
  const fired = [];
  for (let d = 0; d <= 14; d++) {
    const iso = `2026-09-${String(1 + d).padStart(2, '0')}`;
    if (habitNudgeStep(state, 'gentle_stretch', iso).fire) fired.push(d);
  }
  assert.deepEqual(fired, HABIT_NUDGE_SEND_DAYS);
  assert.ok(!fired.includes(11) && !fired.includes(14), 'must go quiet after the last send day');
});

test('habit-nudge cadence: a DIFFERENT candidate id re-arms from day 0, even mid-cadence', async () => {
  const { habitNudgeStep } = await loadModule();
  const state = { id: 'gentle_stretch', firstSeen: '2026-09-01' };
  const r = habitNudgeStep(state, 'deep_breathing', '2026-09-08');
  assert.equal(r.fire, true, 'a genuinely new candidate is new news, not a repeat');
  assert.deepEqual(r.state, { id: 'deep_breathing', firstSeen: '2026-09-08' });
});

test('habit-nudge cadence: same candidate on an off day does not fire and does not rewrite state', async () => {
  const { habitNudgeStep } = await loadModule();
  const state = { id: 'gentle_stretch', firstSeen: '2026-09-01' };
  const r = habitNudgeStep(state, 'gentle_stretch', '2026-09-02'); // day 1, not a send day
  assert.equal(r.fire, false);
  assert.equal(r.write, false);
});

// --- notifEngine.check: habit_nudge (added 2026-09-21) ------------------------------------------

test('notifEngine.check: habit_nudge fires with open-invitation copy, never a "you haven’t done X" framing', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false };
    await M.notifEngine.check(a, {}, { ...baseSettings, habitNudge: true }, [], null, null, 'sleep_heat_dump_shower', false);
    const call = fired.find(f => f.id === 'habit_nudge');
    assert.ok(call, 'habit_nudge should have fired');
    assert.match(call.body, /دوش ولرم/, 'must name the actual habit (sleep_shower’s title) so the invitation is concrete');
    assert.ok(!/نکرد/.test(call.body) && !/انجام نداد/.test(call.body),
      'must not use non-completion phrasing ("did not do") anywhere in the body — no-guilt is the baseline for every user');
  })
);

test('notifEngine.check: habit_nudge does not fire when the setting is off', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false };
    await M.notifEngine.check(a, {}, { ...baseSettings, habitNudge: false }, [], null, null, 'sleep_heat_dump_shower', false);
    assert.ok(!fired.some(f => f.id === 'habit_nudge'));
  })
);

test('notifEngine.check: habit_nudge is suppressed OUTRIGHT while Grace Mode is active, not just softened', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false };
    await M.notifEngine.check(a, {}, { ...baseSettings, habitNudge: true }, [], null, null, 'sleep_heat_dump_shower', true);
    assert.ok(!fired.some(f => f.id === 'habit_nudge'), 'Grace Mode must fully suppress this notification, matching the plan’s explicit instruction');
  })
);

test('notifEngine.check: habit_nudge does not fire with no candidate', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false };
    await M.notifEngine.check(a, {}, { ...baseSettings, habitNudge: true }, [], null, null, null, false);
    assert.ok(!fired.some(f => f.id === 'habit_nudge'));
  })
);

test('notifEngine.check: habit_nudge with an unknown/stale candidate id (not in ACTION_CATALOG) fails safe, no throw', () =>
  withFireSpy2(async (fired) => {
    const a = { ...patternsFixture(), predictionsSuspended: false, predictionPending: false };
    await assert.doesNotReject(
      M.notifEngine.check(a, {}, { ...baseSettings, habitNudge: true }, [], null, null, 'no_such_action_id', false)
    );
    assert.ok(!fired.some(f => f.id === 'habit_nudge'), 'an id no longer in the catalog must not fire, not crash');
  })
);
