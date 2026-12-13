// Every PWA message key that android-native/ does NOT reference, and why. Read by
// test/native-key-coverage.test.js — see that file's header for what counts as "referenced".
//
// A key the PWA shows and Android does not is either a decision or a gap, and this file says which.
// Entries are exact keys or patterns where `*` stands for one or more key segments. Each status:
//   pwaOnly   — the PWA shows it and Android must not (a browser-only feature, or a recorded decision).
//   notShown  — the PWA's source names the key but no screen renders it (a key list, a dead table, an
//               unused default). Not a parity question; a PWA clean-up one.
//   computed  — Android builds the key at runtime in a way the scanner cannot follow. `source` is the
//               exact source text that builds it; the test fails if that text disappears.
//   gap       — the PWA shows it and Android does not, and nobody has decided that is right. OPEN.
//               Port it, or move it to pwaOnly with the decision that made it so.
//
// The test also fails on an entry that no longer matches an uncovered key: when Android starts
// referencing a key (a gap got ported) or the PWA stops using it, the entry must go. That is what
// keeps the gap list here true rather than historical.
//
// First written 2026-11-24. Measure the open gaps with:
//   node -e "const l=require('./test/android-key-coverage.cjs');console.log(Object.values(l).filter(e=>e.status==='gap').length)"

const NO_RELAY = 'The native apps have no push relay (PrivacyModel.kt, NotifSettingsModel.kt headers).';
const LAZY = 'A lazy-loaded web chunk; Android reads bundled assets synchronously.';

module.exports = {
  // ── pwaOnly ────────────────────────────────────────────────────────────────────────────────
  'installBanner.*': { status: 'pwaOnly', why: 'Installing the web app to the home screen.' },
  'installRow.*': { status: 'pwaOnly', why: 'Installing the web app to the home screen.' },
  'notifSettings.body.pwaNote': { status: 'pwaOnly', why: 'A note about installing the web app (NotifSettingsModel.kt header).' },
  'notif.staleAppWarning.*': { status: 'pwaOnly', why: "Decision 2026-11-28: the native apps do not send the stale-app warning. Its message says the phone deletes an unopened app's data, which browsers do to a web app and Android/iOS do not do to an installed app." },
  'notifSettings.toggles.staleAppWarning.*': { status: 'pwaOnly', why: "Decision 2026-11-28: the native apps do not send the stale-app warning. Its message says the phone deletes an unopened app's data, which browsers do to a web app and Android/iOS do not do to an installed app." },
  // Not `.*`: Android does use notifSettings.pushRelay.permissionDenied (its own permission message).
  'notifSettings.pushRelay.desc': { status: 'pwaOnly', why: NO_RELAY },
  'notifSettings.pushRelay.genericFail': { status: 'pwaOnly', why: NO_RELAY },
  'notifSettings.pushRelay.label': { status: 'pwaOnly', why: NO_RELAY },
  'notifSettings.pushRelay.notConfigured': { status: 'pwaOnly', why: NO_RELAY },
  'notifSettings.pushRelay.relayUnreachable': { status: 'pwaOnly', why: NO_RELAY },
  'notifSettings.pushRelay.subscribeFailed': { status: 'pwaOnly', why: NO_RELAY },
  'notifSettings.pushRelay.unsupported': { status: 'pwaOnly', why: NO_RELAY },
  'privacyPolicy.pushRelay.*': { status: 'pwaOnly', why: NO_RELAY },
  'app.alert.pushRelayFailed': { status: 'pwaOnly', why: NO_RELAY },
  'privacyPolicy.dialog.intro': { status: 'pwaOnly', why: 'Android shows privacyPolicy.dialog.introNative: the same sentence without the push-relay clause.' },
  'app.banner.persistWarning': { status: 'pwaOnly', why: 'navigator.storage.persist(): a browser storage state.' },
  'app.banner.storageBackupAtRisk': { status: 'pwaOnly', why: 'IndexedDB / localStorage-mirror health: browser storage states.' },
  'app.banner.storageCleared': { status: 'pwaOnly', why: 'IndexedDB / localStorage-mirror health: browser storage states.' },
  'app.banner.storageRestored': { status: 'pwaOnly', why: 'IndexedDB / localStorage-mirror health: browser storage states.' },
  'app.banner.storageUnavailable': { status: 'pwaOnly', why: 'IndexedDB / localStorage-mirror health: browser storage states.' },
  'app.banner.storageWarningDetailed': { status: 'pwaOnly', why: 'IndexedDB / localStorage-mirror health: browser storage states.' },
  'errorBoundary.*': { status: 'pwaOnly', why: "React's ErrorBoundary fallback screen." },
  'app.shell.loading': { status: 'pwaOnly', why: LAZY },
  'screening.page.loading': { status: 'pwaOnly', why: LAZY },
  'wiki.page.loading': { status: 'pwaOnly', why: LAZY },
  'wiki.page.loadError': { status: 'pwaOnly', why: LAZY },
  'breastCheck.page.loading': { status: 'pwaOnly', why: LAZY },
  'confirmDialog.button.cancel': { status: 'pwaOnly', why: "ConfirmDialog.jsx's generic defaults; Android's ConfirmDrawer always names the action (the Android parity audit 2026-11-15)." },
  'confirmDialog.button.confirm': { status: 'pwaOnly', why: "ConfirmDialog.jsx's generic defaults; Android's ConfirmDrawer always names the action (the Android parity audit 2026-11-15)." },
  'dataTab.backup.title': { status: 'pwaOnly', why: 'Decision C1: no plain export natively; Android has one encrypted backup row.' },
  'dataTab.backup.desc': { status: 'pwaOnly', why: 'Decision C1: no plain export natively.' },
  'dataTab.backup.exportButton': { status: 'pwaOnly', why: 'Decision C1: no plain export natively.' },
  'dataTab.backup.neverWarning': { status: 'pwaOnly', why: 'Decision C1: no plain export natively.' },
  'dataTab.backup.confirmPlaintext': { status: 'pwaOnly', why: 'Decision C1: no plain export natively.' },
  'dataTab.backup.pingReady': { status: 'pwaOnly', why: 'Decision C1: no plain export natively.' },
  'dataTab.encrypted.subtitle': { status: 'pwaOnly', why: "Decision C1: Android's single backup row uses the backup subtitle (DataTabModel.backupSubtitle)." },

  'app.nav.quickLockTitle': { status: 'pwaOnly', why: "A `title` hover tooltip. The spoken name is app.nav.quickLockAria (same words), which Android uses." },
  'helpGuide.header.helpBtnTitle': { status: 'pwaOnly', why: "A `title` hover tooltip. The spoken name is helpGuide.header.helpBtnAria, which Android uses." },

  // ── notShown ───────────────────────────────────────────────────────────────────────────────
  'twin.action.*.why': { status: 'notShown', why: "digital-twin.js lists the `.why` keys so i18n.test.js's orphan guard counts them, but no screen renders a whyKey." },
  'twin.gracemode.*': { status: 'notShown', why: "Only in digital-twin.js's key list; no screen renders it." },
  'twin.labs.estradiol': { status: 'notShown', why: "Only in digital-twin.js's key list; no screen renders it." },
  'twin.labs.unit.pgml': { status: 'notShown', why: "Only in digital-twin.js's key list; no screen renders it." },
  'twin.labs.log_button': { status: 'notShown', why: "Only in digital-twin.js's key list; no screen renders it." },
  'phase.label.*': { status: 'notShown', why: "content-core.js's PHASE_LABELS is imported but never read; the chip uses phaseChip.label.*." },
  'trackingGoal.label.track': { status: 'notShown', why: "profileControls.js's trackingGoalLabel() has no caller." },
  'insights.action.less': { status: 'notShown', why: "CycleAnalysis.jsx ExpandToggle's default label; its only caller passes its own." },
  'insights.action.more': { status: 'notShown', why: "CycleAnalysis.jsx ExpandToggle's default label; its only caller passes its own." },
  'visitBrief.panel.defaultReportTabLabel': { status: 'notShown', why: "VisitBrief's default prop; its only caller (Insights.jsx) passes insights.annualReports.dataTabLabel." },

  'granularSymptomGrid.expand.*': { status: 'notShown', why: "Both callers render pills: the day sheet's groups never collapse, and the discharge mirror's disclosureIds already holds every item it is given, so the toggle never appears." },
  'notifSettings.header.title': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'notifSettings.header.closeAriaLabel': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'lockSettings.header.closeAriaLabel': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'lockSettings.panel.eyebrow': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'postpartumSettings.header.title': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'postpartumSettings.header.closeAriaLabel': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'symptomSettings.header.title': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },
  'symptomSettings.header.closeAriaLabel': { status: 'notShown', why: "Only in the page-style header, which renders when `inline` is false; every caller passes `inline` (Settings.jsx, ProfileSettings.jsx). Android shows these settings in place too." },

  // ── computed ───────────────────────────────────────────────────────────────────────────────
  'lockSettings.decoy.desc.bold': { status: 'computed', source: 'I18n.t("$key.bold")', why: "SettingsScreen.kt's bold() fills {bold}." },
  'lockSettings.panel.warningBox.bold': { status: 'computed', source: 'I18n.t("$key.bold")', why: "SettingsScreen.kt's bold() fills {bold}." },
};
