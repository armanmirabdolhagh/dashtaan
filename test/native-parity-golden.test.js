// The native ports (android-native/, ios-native/) replay test/fixtures/native-parity/analyze-golden.json
// through their own engines (CycleEngineGoldenTest.kt, GoldenParityTests.swift). That only works if the
// file still describes what src/engine.js does TODAY. This vector fails the moment an engine change
// lands without regenerating it — which is the moment the native apps stop "getting" the PWA's commits.
// Fix: `node scripts/native-parity-golden.mjs`, commit the file, then run both native suites; their
// failures list exactly what each port has to catch up on.
const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { after } = require('node:test');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets); // the backup generator bundles PWA modules with esbuild

test('native parity golden file matches what src/engine.js produces now', async () => {
  const gen = await import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'native-parity-golden.mjs')).href);
  const committed = readFileSync(gen.GOLDEN_PATH, 'utf8');
  assert.ok(gen.buildGolden() === committed,
    'src/engine.js output changed but test/fixtures/native-parity/analyze-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-golden.mjs`, then the Kotlin and Swift golden tests, and port what they report.');
});

test('native backup-codec golden file matches what the PWA import pipeline produces now', async () => {
  const gen = await import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'native-parity-backup-golden.mjs')).href);
  const committed = readFileSync(gen.BACKUP_GOLDEN_PATH, 'utf8');
  const reuseBlob = JSON.parse(committed).encrypted.blob;
  assert.ok(await gen.buildBackupGolden({ reuseBlob }) === committed,
    'migrateBackup / a sanitizer / extractProfileFields / the backup crypto changed but ' +
    'test/fixtures/native-parity/pwa-codec-golden.json was not regenerated. Run ' +
    '`node scripts/native-parity-backup-golden.mjs`, then both native backup-codec suites, and port what they report.');
});

test('native i18n bundles and rendering vectors match the PWA bundles now', async () => {
  // android-native/.../assets/i18n and ios-native/Dashtan/Resources/i18n are generated copies of
  // src/messages.fa.js + src/messages/*.json. A copy edit here that is not regenerated would ship
  // the old wording natively while every PWA test stays green.
  const gen = await import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'native-i18n.mjs')).href);
  const stale = Object.entries(gen.buildFiles())
    .filter(([rel, text]) => { try { return readFileSync(path.join(__dirname, '..', rel), 'utf8') !== text; } catch { return true; } })
    .map(([rel]) => rel);
  assert.deepEqual(stale, [], 'Stale native i18n files; run `node scripts/native-i18n.mjs`.');
});

const ROOT = path.join(__dirname, '..');
const staleOf = files => Object.entries(files)
  .filter(([rel, text]) => { try { return readFileSync(path.join(ROOT, rel), 'utf8') !== text; } catch { return true; } })
  .map(([rel]) => rel);

test('native catalogs (symptoms, groups, flow, mucus, …) match the PWA catalogs now', async () => {
  // A symptom added to symptoms.jsx reaches the native day sheets only through this file — the
  // pelvic-floor trio sat missing from both ports for weeks because there was no such file.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-catalogs.mjs')).href);
  assert.deepEqual(staleOf(await gen.buildFiles()), [], 'Stale native catalogs; run `node scripts/native-catalogs.mjs`.');
});

test('native icons match the PWA icons now (iOS SVGs re-rendered; Android files record the SVG they came from)', async () => {
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-icons.mjs')).href);
  const svgs = await gen.renderSvgs();
  const stale = staleOf({ ...(await gen.buildIosFiles(svgs)), [gen.ANDROID_INDEX]: gen.androidIndex(svgs) });
  for (const [name, svg] of Object.entries(svgs)) {
    const rel = `${gen.ANDROID_DIR}/dicon_${name}.xml`;
    let first = '';
    try { first = readFileSync(path.join(ROOT, rel), 'utf8').split('\n')[0]; } catch { /* missing */ }
    if (first !== gen.androidMarker(svg)) stale.push(rel);
  }
  // A leftover asset for an icon the PWA no longer has would keep shipping natively.
  const { readdirSync } = require('node:fs');
  for (const f of readdirSync(path.join(ROOT, gen.ANDROID_DIR))) {
    const m = /^dicon_(.*)\.xml$/.exec(f);
    if (m && !(m[1] in svgs)) stale.push(`${gen.ANDROID_DIR}/${f} (orphan)`);
  }
  assert.deepEqual(stale, [], 'Stale native icons; run `node scripts/native-icons.mjs`.');
});

test('native onboarding golden matches what profileControls.js produces now', async () => {
  // The question flow, buildProfileWrites and the seeded first period, replayed by both native
  // OnboardingFlow suites. A change to a predicate (the prevent gate, the DRSP allowlist) that is
  // not regenerated would leave both ports asking the old questions and writing the old profile.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-onboarding-golden.mjs')).href);
  assert.ok((await gen.buildOnboardingGolden()) === readFileSync(gen.ONBOARDING_GOLDEN_PATH, 'utf8'),
    'src/profileControls.js onboarding output changed but test/fixtures/native-parity/onboarding-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-onboarding-golden.mjs`, then both native OnboardingFlow suites, and port what they report.');
});

test('native Narengi looks match src/character/looks.js, its drawings and the .narengi-* rules now', async () => {
  // The mascot on the native Calendar is the PWA's own SVG with its CSS classes written onto the
  // shapes, per theme. A new look, a recoloured part or a new variant count must reach both ports.
  // Both draw one asset per look, every drawing the tap sequence and the blink need included (iOS since
  // 2026-12-04); each also gets the generated look tables its port of narengi.js reads.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-narengi.mjs')).href);
  const svgs = await gen.renderSvgs();
  const lookSvgs = await gen.renderLookSvgs();
  const stale = staleOf({ ...(await gen.buildIosFiles(svgs)), [gen.ANDROID_INDEX]: gen.androidIndex(lookSvgs),
    [gen.ANDROID_LOOKS]: await gen.androidLooks() });
  const { readdirSync } = require('node:fs');
  const marker = name => `<!-- generated by scripts/native-narengi.mjs from svg sha256 ${require('node:crypto').createHash('sha256').update(lookSvgs[name]).digest('hex')} -->`;
  for (const name of Object.keys(lookSvgs)) {
    const rel = `${gen.ANDROID_DIR}/${name}.xml`;
    let first = '';
    try { first = readFileSync(path.join(ROOT, rel), 'utf8').split('\n')[0]; } catch { /* missing */ }
    if (first !== marker(name)) stale.push(rel);
  }
  for (const f of readdirSync(path.join(ROOT, gen.ANDROID_DIR))) {
    const m = /^(narengi_.*)\.xml$/.exec(f);
    if (m && !(m[1] in lookSvgs)) stale.push(`${gen.ANDROID_DIR}/${f} (orphan)`);
  }
  // An imageset the generator no longer writes still ships in the app: Xcode bundles the whole folder.
  for (const f of readdirSync(path.join(ROOT, gen.IOS_DIR))) {
    const m = /^(narengi_.*)\.imageset$/.exec(f);
    if (m && !(m[1] in svgs)) stale.push(`${gen.IOS_DIR}/${f} (orphan)`);
  }
  assert.deepEqual(stale, [], 'Stale native Narengi assets; run `node scripts/native-narengi.mjs`.');
});

test('native Narengi rules golden matches src/narengi.js now', async () => {
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-narengi-golden.mjs')).href);
  assert.ok(gen.buildNarengiGolden() === readFileSync(gen.NARENGI_GOLDEN_PATH, 'utf8'),
    'src/narengi.js or src/character/looks.js changed but test/fixtures/native-parity/narengi-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-narengi-golden.mjs`, then NarengiGoldenTest.kt, and port what it reports to core/Narengi.kt.');
});

test('native wiki + screening content matches the PWA data now', async () => {
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-content.mjs')).href);
  assert.deepEqual(staleOf(await gen.buildFiles()), [], 'Stale native content; run `node scripts/native-content.mjs`.');
});

test('native WIDE engine golden (every analyze() field, rich patients) matches src/engine.js now', async () => {
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-rich-golden.mjs')).href);
  assert.ok((await gen.buildRichGolden()) === readFileSync(gen.RICH_GOLDEN_PATH, 'utf8'),
    'src/engine.js output changed but test/fixtures/native-parity/analyze-rich-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-rich-golden.mjs`, then both native rich-golden suites, and port what they report.');
});

test('native screening result vectors match the PWA Result component now', async () => {
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-screening-golden.mjs')).href);
  assert.ok((await gen.buildScreeningGolden()) === readFileSync(gen.SCREENING_GOLDEN_PATH, 'utf8'),
    'Screening.jsx or the screening data changed but test/fixtures/native-parity/screening-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-screening-golden.mjs`, then both native screening suites.');
});

test('native Insights golden matches what the rendered <Insights> says now', async () => {
  // Renders src/tabs/Insights.jsx for the 120 rich-golden patients. Fails when any of its copy, or
  // the rule for which card shows when, moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-insights-golden.mjs')).href);
  assert.ok((await gen.buildInsightsGolden()) === readFileSync(gen.INSIGHTS_GOLDEN_PATH, 'utf8'),
    'src/tabs/Insights.jsx output changed but test/fixtures/native-parity/insights-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-insights-golden.mjs`, then both native InsightsModel suites, and port what they report.');
});

test('native Insights extras golden matches the mounted <Insights> with its explanations open', async () => {
  // Mounts Insights.jsx for the same patients and taps the confidence badge and the phase «؟» open:
  // «ثبت پریودهای قبلی» and her usual premenstrual symptoms (2026-11-24) live behind those taps.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-insights-extras-golden.mjs')).href);
  assert.ok((await gen.buildExtrasGolden()) === readFileSync(gen.EXTRAS_GOLDEN_PATH, 'utf8'),
    'Insights.jsx, PhaseChip or notifications.js usualPmsSymptomIds changed but test/fixtures/native-parity/insights-extras-golden.json ' +
    'was not regenerated. Run `node scripts/native-parity-insights-extras-golden.mjs`, then InsightsExtrasGoldenTest.kt, and port what it reports.');
});

test('native Rest-tab content and media match src/games now', async () => {
  // Breathing, yoga, grounding, ambient-track and Care content per locale, plus the pose images and
  // ambient recordings, copied byte for byte. A changed pose cue or a new organisation must reach both ports.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-games.mjs')).href);
  const stale = [];
  for (const [rel, text] of Object.entries(await gen.buildFiles())) {
    let have = null; try { have = readFileSync(path.join(ROOT, rel), 'utf8'); } catch { /* missing */ }
    if (have !== text) stale.push(rel);
  }
  for (const [rel, bytes] of Object.entries(gen.mediaFiles())) {
    let have = null; try { have = readFileSync(path.join(ROOT, rel)); } catch { /* missing */ }
    if (!have || !have.equals(bytes)) stale.push(rel);
  }
  assert.deepEqual(stale, [], 'Stale native Rest-tab files; run `node scripts/native-games.mjs`.');
});

test('native notification-centre golden matches what feed.js builds now', async () => {
  // feed.js notifItemsForToday for the 120 rich-golden patients at two clocks. Fails when a card's
  // reviewed copy, or the condition for showing it, moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-feed-golden.mjs')).href);
  assert.ok((await gen.buildFeedGolden()) === readFileSync(gen.FEED_GOLDEN_PATH, 'utf8'),
    'src/feed.js output changed but test/fixtures/native-parity/feed-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-feed-golden.mjs`, then both native FeedModel suites, and port what they report.');
});

test('native lock-screen push golden matches what notifications.js sends now', async () => {
  // notifEngine.check() run as sw.js runs it, for the rich-golden patients at four clocks, in every
  // locale, with hideContent on and off, plus multi-day runs that carry the cadence state. Fails when
  // a push's copy, gate or cadence moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-notif-golden.mjs')).href);
  assert.ok((await gen.buildNotifGolden()) === readFileSync(gen.NOTIF_GOLDEN_PATH, 'utf8'),
    'src/notifications.js output changed but test/fixtures/native-parity/notif-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-notif-golden.mjs`, then both native NotifModel suites, and port what they report.');
});

test('native breast self-check golden matches what breastCheck.js schedules and says now', async () => {
  // breastCheckSchedule + statusCopy + the reminder/adolescent gates, for the rich-golden patients and
  // a monthly group. Fails when the schedule, a gate or the status copy moves without the fixture.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-breastcheck-golden.mjs')).href);
  assert.ok(gen.buildBreastCheckGolden() === readFileSync(gen.BREASTCHECK_GOLDEN_PATH, 'utf8'),
    'src/breastCheck/ output changed but test/fixtures/native-parity/breastcheck-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-breastcheck-golden.mjs`, then both native BreastCheck suites, and port what they report.');
});

test('native notification-centre extras golden matches profileProposals and breastCheckFeedItem now', async () => {
  // App.jsx's extraNotifItems: the «پروفایل من» drift proposals and the breast self-check card, per
  // rich patient and on the threshold grid. Fails when a rule, a threshold or the copy moves.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-feedextras-golden.mjs')).href);
  assert.ok((await gen.buildFeedExtrasGolden()) === readFileSync(gen.FEEDEXTRAS_GOLDEN_PATH, 'utf8'),
    'profileControls.js profileProposals or feed.js breastCheckFeedItem output changed but test/fixtures/native-parity/feedextras-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-feedextras-golden.mjs`, then FeedExtrasGoldenTest (Android), and port what it reports.');
});

test('native merge + decoy-strip golden matches mergeDays and applyDecoyStrip now', async () => {
  // The two data-safety functions the native ports re-implement by hand (2026-11-14). A drift here is
  // data loss on merge-import, or a field shown under decoy that the PWA hides.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-merge-decoy-golden.mjs')).href);
  assert.ok((await gen.buildMergeDecoyGolden()) === readFileSync(gen.MERGE_DECOY_GOLDEN_PATH, 'utf8'),
    'engine.js mergeDays, App.jsx applyDecoyStrip or sanitizeEntry changed but test/fixtures/native-parity/merge-decoy-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-merge-decoy-golden.mjs`, then MergeDecoyGoldenTest (Android) and MergeDecoyGoldenTests (iOS), and port what they report.');
});

test('native doctor report and visit-prep golden matches what <MedicalReport> renders now', async () => {
  // The rendered report (four option sets) and generateMedicalBrief, for the rich-golden patients.
  // Fails when a report table, a note or a visit question moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-report-golden.mjs')).href);
  assert.ok((await gen.buildReportGolden()) === readFileSync(gen.REPORT_GOLDEN_PATH, 'utf8'),
    'components.jsx MedicalReport or generateMedicalBrief output changed but test/fixtures/native-parity/report-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-report-golden.mjs`, then both native ReportGolden suites, and port what they report.');
});

test('native daily-suggestions golden matches what digital-twin.js picks now', async () => {
  // getTodayActions for the rich-golden patients with a twin state each, at two hours. Fails when the
  // action catalog, a filter or the scoring moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-habits-golden.mjs')).href);
  assert.ok(gen.buildHabitsGolden() === readFileSync(gen.HABITS_GOLDEN_PATH, 'utf8'),
    'src/digital-twin.js or src/daily-actions.js output changed but test/fixtures/native-parity/habits-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-habits-golden.mjs`, then both native HabitModel suites, and port what they report.');
});

test('native fast-log golden matches what FastLogPanel offers now', async () => {
  // rankLogControls cut to fastLogCap, topSymptomIds, the setup footer and its goal, per rich-golden
  // patient under a deterministic profile. Fails when a ranking rule, the cap or a gate moves.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-fastlog-golden.mjs')).href);
  assert.ok(await gen.buildFastLogGolden() === readFileSync(gen.FASTLOG_GOLDEN_PATH, 'utf8'),
    'src/profileControls.js fast-log output changed but test/fixtures/native-parity/fastlog-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-fastlog-golden.mjs`, then both native FastLog suites, and port what they report.');
});

test('native personal-answers golden matches engine.js, LatenessNote and dangerCheck.js now', async () => {
  // latenessContext / opkStartDay per rich-golden patient, the Persian LatenessNote she would see, and
  // the danger-sign outcome rule. Fails when a threshold, a sentence or a sign's level moves.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-personal-golden.mjs')).href);
  assert.ok(await gen.buildPersonalGolden() === readFileSync(gen.PERSONAL_GOLDEN_PATH, 'utf8'),
    'Personal answers or the danger-sign rule changed but test/fixtures/native-parity/personal-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-personal-golden.mjs`, then both native PersonalAnswers suites, and port what they report.');
});

test('native fertile-text golden matches forecast.js fertileAlertTextKey now', async () => {
  // Which text the fertile card and push carry (usual / bleeding-day / irregular / irregular keep-logging) for
  // hand-built patients that reach every branch. Fails when the choice moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-fertiletext-golden.mjs')).href);
  assert.ok(await gen.buildFertileTextGolden() === readFileSync(gen.FERTILETEXT_GOLDEN_PATH, 'utf8'),
    'The fertile card/push text choice changed but test/fixtures/native-parity/fertiletext-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-fertiletext-golden.mjs`, then both native FertileText suites, and port what they report.');
});

test('native long-gap golden matches engine.js bleedAfterLongGap and what it holds back now', async () => {
  // A bleed after a year or more without one: the note, the held dates and phase, and the card, for hand-built
  // patients that reach every guard. No seeded patient has a year-long gap, so the other goldens cannot see this.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-longgap-golden.mjs')).href);
  assert.ok(await gen.buildLongGapGolden() === readFileSync(gen.LONGGAP_GOLDEN_PATH, 'utf8'),
    'The long-gap bleed rule or its card changed but test/fixtures/native-parity/longgap-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-longgap-golden.mjs`, then both native LongGap suites, and port what they report.');
});

test('native cycle-analysis golden matches what CycleAnalysis.jsx renders now', async () => {
  // The rendered «تحلیل کامل سیکل» page per rich-golden patient, as ordered blocks of text and spoken
  // labels. Fails when a section, its rule or a sentence moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-analysis-golden.mjs')).href);
  assert.ok(await gen.buildAnalysisGolden() === readFileSync(gen.ANALYSIS_GOLDEN_PATH, 'utf8'),
    'src/tabs/CycleAnalysis.jsx output changed but test/fixtures/native-parity/analysis-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-analysis-golden.mjs`, then both native AnalysisModel suites, and port what they report.');
  assert.ok(await gen.buildAnalysisExtrasGolden() === readFileSync(gen.ANALYSIS_EXTRAS_GOLDEN_PATH, 'utf8'),
    'src/tabs/CycleAnalysis.jsx or the symptomPatterns verdicts changed but test/fixtures/native-parity/analysis-extras-golden.json ' +
    'was not regenerated. Run `node scripts/native-parity-analysis-golden.mjs`, then AnalysisModelTest.kt, and port what it reports.');
});

test('native year-report golden matches what generateYearMedicalBrief writes now', async () => {
  // The Insights tab's year cards in all three calendars: the years, each summary, and the brief it opens.
  // Fails when the year rule, a fact, a question or its evidence moves without the fixture being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-parity-yearbrief-golden.mjs')).href);
  assert.ok(await gen.buildYearBriefGolden() === readFileSync(gen.YEARBRIEF_GOLDEN_PATH, 'utf8'),
    'deferredPanels.jsx generateYearMedicalBrief or Insights.jsx yearOf output changed but test/fixtures/native-parity/yearbrief-golden.json was not regenerated. ' +
    'Run `node scripts/native-parity-yearbrief-golden.mjs`, then both native YearReportModel suites, and port what they report.');
});

test('native wiki illustration manifest matches getWikiIllustration now, and every image exists', async () => {
  // Which question each illustration belongs to, probed from wikiIllustrations.jsx. The images are
  // rendered in a browser (scripts/native-wiki-illustrations.mjs), so only their presence is checked here.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-wiki-illustrations.mjs')).href);
  const want = await gen.buildManifest();
  for (const p of gen.MANIFEST_PATHS) {
    assert.ok(readFileSync(path.join(ROOT, p), 'utf8') === want,
      `src/wiki/wikiIllustrations.jsx changed but ${p} was not regenerated. Run \`node scripts/native-wiki-illustrations.mjs\` (needs Playwright's Chromium).`);
  }
  const { LOCALES } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-i18n.mjs')).href);
  const names = [...new Set(Object.values(JSON.parse(want).questions).flatMap(Object.values))];
  const missing = [];
  for (const name of names) for (const lang of LOCALES) for (const theme of ['light', 'dark']) {
    for (const f of [`android-native/app/src/main/assets/wiki/${name}-${lang}-${theme}.webp`, `ios-native/Dashtan/Resources/wiki/${name}-${lang}-${theme}.webp`]) {
      if (!existsSync(path.join(ROOT, f))) missing.push(f);
    }
  }
  assert.deepEqual(missing, [], 'wiki illustrations missing; run `node scripts/native-wiki-illustrations.mjs`');
});

test('native calendar data (Hijri table, Intl month and weekday names) and the month-grid golden match the PWA now', async () => {
  // hijri.js + format.js + calendarMonth.js. Fails when ICU's umm al-Qura table, a month name or the
  // grid's prev/next rule moves without the native copies being regenerated.
  const gen = await import(pathToFileURL(path.join(ROOT, 'scripts', 'native-calendar.mjs')).href);
  for (const [rel, text] of Object.entries(gen.buildFiles())) {
    assert.ok(text === readFileSync(path.join(ROOT, rel), 'utf8'),
      `${rel} is stale. Run \`node scripts/native-calendar.mjs\`, then both native CalendarMonth suites, and port what they report.`);
  }
});
