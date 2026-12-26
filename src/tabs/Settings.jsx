// Settings tab (2026-08-06) — replaces the old bottom-sheet Settings drawer with a full page
// reachable from the header gear icon, per the design settings mockup (card-grouped rows,
// segmented pill toggles, chevron rows into sub-pages, a solid CTA pill at the bottom).
//
// Structural decisions made explicitly with the maintainers before building this (see chat):
//   - This is a real tab (goTab('settings') in App.jsx), not a dialog/overlay — the persistent
//     bottom nav stays visible underneath, matching the mockup's always-there tab bar. The four
//     sub-pages this links out to (NotificationSettings/SymptomSettings/PostpartumSettings/
//     PrivacyPolicy) are unchanged — they keep their existing full-screen `.notif-page` dialog
//     treatment, opened from the chevron rows below exactly like they were from the old drawer.
//   - The mockup's "Language" row was dropped at the time (no i18n system then). It returned once
//     the i18n bundles landed — see LanguagePicker below. The calendar-system toggle (the mockup's
//     "Calendar" row) is a separate control from it.
//   - The "Goal" row shows no control in the mockup, but the app already has a working 3-way
//     segmented control there (شناخت بدن/پیشگیری/بارداری) — dropping it would remove a real
//     feature, so it's kept, restyled to match the new card look.
//   - The mockup's black "Reset" pill is literally index.css's own `.btn-signal` ("draft START
//     style" per that file's design-system comment) — mapped to restarting onboarding (the action
//     already in the old drawer), not the destructive full data-wipe (that stays in the Data tab).
//   - The perimenopause self-report toggle moved from directly under the Goal row (its old drawer
//     position) to this page's Pregnancy/postpartum card, matching where the mockup's own toggle
//     sits (directly under the "Pragnency" row) — purely a layout move, same field, same behavior.
import React from 'react';
import { IcoBrush, IcoChecklist, IcoGame, IcoLampOff, IcoLampOn, IcoLockCircle, IcoMenuBoard, IcoNotification, IcoPhone, IcoRefreshDashed, IcoShieldTick, IcoSmile, IcoAppTiles } from '../icons.jsx';
import { APP_ICONS, APP_ICON_LINKS, readAppIcon, setAppIcon } from '../appIcon.js';
import { DisclosureRow, PageLinkRow, RowHead } from '../settingsRows.jsx';
import { NotificationSettings } from '../NotificationSettings.jsx';
import { LockSettings } from '../LockSettings.jsx';
import { InstallSettingsRow } from '../deferredPanels.jsx';
import { availableLocales, t } from '../i18n.js';
import { LANGUAGE_LABELS } from '../languageNames.js';
import { OPTIONAL_TAB_IDS, MAX_OPTIONAL_TABS } from '../engine.js';
import { hijri, toLocaleDigits } from '../format.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { regularityLabel } from '../content.jsx';

// Migrated 2026-08-24 (§4B ninth row) — every literal below resolved via t(), EXCEPT
// LANGUAGE_LABELS, which stays deliberately un-keyed — see its own comment just below: each
// language must be named in ITSELF regardless of the current interface locale, so a bundle key
// would be the wrong tool here on purpose, not an oversight.

// Computed once at module load: bundles are registered at import time and nothing adds one at
// runtime, so re-deriving this on every render would be work for a value that cannot change.
const LANGUAGES = availableLocales();

// Whether to offer the Hijri calendar at all. Computed once at module load, like LANGUAGES: it is
// a property of the JS engine, not of app state. A small-ICU Android WebView has no umm al-Qura
// calendar and would render dates wrong — or worse, silently render GREGORIAN dates labelled as
// Hijri — so the option must not appear there rather than appear and misbehave. See src/hijri.js.
const HIJRI_AVAILABLE = hijri.isAvailable();
// Each language by its OWN name (an endonym). Lives in languageNames.js since 2026-12-13, so the
// first-run onboarding switch can use the same list without pulling this file onto first paint;
// re-exported here for scripts/native-catalogs.mjs, so the native language lists show the same names.
export { LANGUAGE_LABELS };

// (Historical note, kept because it explains a shape you might otherwise 'fix': `npm run check`
// used to flag the 'jalali' string literal below as a missing import, matching it by substring
// against format.js's unrelated exported `jalali` object. That script was retired 2026-09-01 for
// exactly this class of imprecision — see AGENTS.md's verification block. The literal is only ever
// compared against calSystem, like every other calSystem==='jalali' check in the app.)

// Each language's name in the CURRENT interface language, shown as a quiet second line under its
// own-script name — so someone reading English who cannot tell «اردو» from «پښتو» by script alone
// still can. Static literal keys, never t(`settings.language.name.${code}`): a dynamic key blinds
// the i18n scanner (playbook §5).
export const LANGUAGE_NAME_KEYS = {
  fa: 'settings.language.name.fa', ar: 'settings.language.name.ar', ur: 'settings.language.name.ur',
  ps: 'settings.language.name.ps', en: 'settings.language.name.en', es: 'settings.language.name.es',
  fr: 'settings.language.name.fr', hy: 'settings.language.name.hy',
};

// Language picker (redesigned 2026-09-23, second pass): a DisclosureRow stating the current
// language, expanding to a single-column list — native name, localized name, radio indicator.
// Why not the wrapping chips it replaces: seven mixed-script chips wrapped into ragged rows at the
// top of the page, for a setting chosen once; and one stray tap flipped the whole interface (often
// RTL→LTR) with no confirmation. The list stays OPEN after a switch on purpose, so a mistaken tap is
// undone by one more tap on «فارسی» instead of a hunt through a UI in a language she may not read.
function LanguagePicker({ locale, saveAll }) {
  return (
    <DisclosureRow id="language" className="settings-row-language"
      label={t('settings.language.label')}
      value={LANGUAGE_LABELS[locale] || locale} valueLang={locale}>
      <div className="settings-lang-list">
        {LANGUAGES.map(code => {
          const selected = locale === code;
          // Skip the second line when it would only repeat the first — always true of the current
          // language, and true of «اردو» in a Persian or Urdu interface.
          const nativeName = LANGUAGE_LABELS[code] || code;
          const translated = LANGUAGE_NAME_KEYS[code] ? t(LANGUAGE_NAME_KEYS[code]) : null;
          const localName = translated && translated !== nativeName ? translated : null;
          return (
            <button key={code} type="button" className={'settings-lang-option' + (selected ? ' on' : '')}
              aria-pressed={selected}
              onClick={() => { if (!selected) saveAll({ locale: code }); }}>
              <span className="settings-lang-names">
                <span className="settings-lang-native" lang={code}>{nativeName}</span>
                {localName && <span className="settings-lang-local">{localName}</span>}
              </span>
              <span className="settings-lang-radio" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </DisclosureRow>
  );
}

// DrspRow lived here from 2026-08-09 until 2026-08-16, when it moved to «پروفایل من»
// (src/ProfileSettings.jsx) along with the rest of Card 3 — see PROFILE_ONBOARDING_SPEC.md §9. It
// now sits directly under the «الگو داشتن علائم» intent chip that makes it relevant, instead of at
// the bottom of a settings card a user reaches only if she is already browsing settings.

// Short status line for the «پروفایل من» row, so the row says something true about HER rather than
// a generic description. Falls back for a user who onboarded before the profile object existed.
// «آیکون برنامه» (2026-12-18): the mascot's face (the default) or the «د». The native apps'
// row also offers a disguised icon; a web app cannot disguise an icon already on the home screen, so
// the PWA offers only the two brand icons, and the description says the choice applies the next time
// Dashtan is added to the home screen (src/appIcon.js). Each option is the icon itself.
function AppIconRow() {
  const [choice, setChoice] = React.useState(readAppIcon);
  return (
    <div className="notif-row settings-row-app-icon" data-setting="appIcon">
      <RowHead icon={<IcoAppTiles/>} label={t('settings.launcherIcon.label')} desc={t('settings.launcherIcon.descWeb')} />
      <div className="seg-toggle settings-app-icon-toggle">
        {APP_ICONS.map(id => (
          <button key={id} className={choice === id ? 'on' : ''} aria-pressed={choice === id}
            aria-label={t(id === 'letter' ? 'settings.launcherIcon.letterAria' : 'settings.launcherIcon.mascotAria')}
            onClick={() => setChoice(setAppIcon(id))}>
            <img src={APP_ICON_LINKS[id].appleTouch} alt="" width="36" height="36" />
          </button>
        ))}
      </div>
    </div>
  );
}

function profileRowDesc(profile) {
  if (!profile) return t('settings.profileRowDesc.noProfile');
  const stageKeys = {
    menarche: 'settings.profileRowDesc.stage.menarche',
    reproductive: 'settings.profileRowDesc.stage.reproductive',
    perimenopause: 'settings.profileRowDesc.stage.perimenopause',
    pregnant: 'settings.profileRowDesc.stage.pregnant',
    postpartum: 'settings.profileRowDesc.stage.postpartum',
    undisclosed: 'settings.profileRowDesc.stage.undisclosed',
  };
  const stage = t(stageKeys[profile.lifeStage] || stageKeys.undisclosed);
  const n = Array.isArray(profile.intents) ? profile.intents.length : 0;
  return n ? t('settings.profileRowDesc.withCount', { stage, count: n }) : stage;
}

function Settings({
  calSystem, locale, saveAll, profile, theme, saveTheme, notifSettings, enabledTabs,
  setNotifSettings, ping, onOpenProfileSettings, onOpenPrivacy, onOpenBreastCheck,
  lock, isDecoy, a,
  installPlatform, installIsInstallable, installIsStandalone, onInstallApp,
}) {
  // Derived once: the optional-tabs card states the count in its header and every row gates on the
  // same limit, so reading enabledTabs a second time down there is just a chance for the two to
  // disagree — the count saying one thing while the switches do another.
  const chosenTabs = enabledTabs || [];
  // The count line only means something while the pool is larger than the cap. Since the wiki tab
  // went (2026-11-03) the pool is two and both fit, so «۲ از ۲ … اول یکی را خاموش کن» would invite
  // her to add a tab that does not exist. The cap stays as the ceiling for any future tab.
  const capBinds = OPTIONAL_TAB_IDS.length > MAX_OPTIONAL_TABS;
  const atTabLimit = capBinds && chosenTabs.length >= MAX_OPTIONAL_TABS;
  const restartSetup = async () => {
    if (isDecoy) return;
    const agreed = await askConfirm(t('settings.restartRow.confirm'), { confirmLabel: t('settings.restartRow.button'), cancelLabel: t('confirmDialog.button.cancel') });
    if (agreed) saveAll({ onboarded: false });
  };
  return (
    <div className="settings-page">
      {/* 2026-10-11 redesign (the design mockup): every row is its own outlined card with a glyph
          beside its label; the static one-line descriptions are gone, while live state (current
          language, lock on/off, days logged, the profile summary) still shows under the label.
          The card ORDER below is unchanged — the mockup's rows keep their relative order and the
          rows it does not show (install, widget, optional tabs, «فقط روی این دستگاه») keep the
          positions argued for in their own comments. Grouping divs stay for that order test;
          index.css makes them invisible and outlines each row instead. */}
      <div className="settings-page-title">{t('settings.page.title')}</div>

      {/* Card 1 — display prefs: calendar system, theme, tracking goal. */}
      <div className="card settings-card-display">
        {/* Language. Renders ONLY when a second message bundle actually exists — see
            availableLocales() in i18n.js. Deliberately NOT driven by format.js's LOCALES, which
            lists the three DIGIT tables. It is a separate control from «تقویم» below on purpose:
            language picks the words and numerals, the calendar system picks شمسی vs میلادی, and
            changing one must not move the other — test/format.test.js pins that orthogonality. */}
        {LANGUAGES.length > 1 && <LanguagePicker locale={locale} saveAll={saveAll} />}
        <div className="notif-row settings-row-calendar" data-setting="calendar">
          <RowHead icon={<IcoMenuBoard/>} label={t('settings.calendar.label')} />
          {/* Each button is a full 44px target; the visible pill is the inner span (mockup: 24px). */}
          <div className="seg-toggle settings-cal-toggle">
            <button className={calSystem === 'jalali' ? 'on' : ''} aria-pressed={calSystem === 'jalali'} onClick={() => saveAll({ calSystem: 'jalali' })}><span>{t('settings.calendar.jalali')}</span></button>
            <button className={calSystem === 'gregorian' ? 'on' : ''} aria-pressed={calSystem === 'gregorian'} onClick={() => saveAll({ calSystem: 'gregorian' })}><span>{t('settings.calendar.gregorian')}</span></button>
            {HIJRI_AVAILABLE && (
              <button className={calSystem === 'hijri' ? 'on' : ''} aria-pressed={calSystem === 'hijri'} onClick={() => saveAll({ calSystem: 'hijri' })}><span>{t('settings.calendar.hijri')}</span></button>
            )}
          </div>
        </div>
        <div className="notif-row settings-row-theme" data-setting="theme">
          <RowHead icon={<IcoBrush/>} label={t('settings.theme.label')} />
          <div className="seg-toggle settings-theme-toggle">
            <button className={theme === 'light' ? 'on' : ''} aria-pressed={theme === 'light'} aria-label={t('settings.theme.lightAriaLabel')} onClick={() => saveTheme('light')}><IcoLampOn size={26}/></button>
            <button className={theme === 'dark' ? 'on' : ''} aria-pressed={theme === 'dark'} aria-label={t('settings.theme.darkAriaLabel')} onClick={() => saveTheme('dark')}><IcoLampOff size={26}/></button>
          </div>
        </div>
        <AppIconRow />
      </div>

      {/* Card 1b — install-app row (added 2026-08-12, web.dev "Patterns for promoting PWA
          installation" — https://web.dev/articles/promote-install). This is the permanent,
          low-key entry point ("Navigation menu" pattern in that article): unlike InstallBanner
          (App.jsx, dismissible and only auto-shown on a real install signal), this row stays put
          until the app is installed — ready to install / iOS instructions / a conditional hint for
          anything else. See InstallSettingsRow's own comment in components.jsx for the reasoning.
          GONE once installed: a card whose only remaining job is to say
          «نصب شده» is clutter. "Installed" means opened as the installed PWA (display-mode
          standalone, or the `appinstalled` event this session). Limit: an installed PWA reopened in a plain browser
          tab cannot be told apart from a browser that never installed it, so the card shows there. */}
      {!installIsStandalone && (
        <div className="card settings-card-install">
          <InstallSettingsRow
            platform={installPlatform} installable={installIsInstallable} onInstall={onInstallApp}
          />
        </div>
      )}

      {/* Optional bottom-nav tabs (2026-08-30; rebuilt 2026-09-01).
          POSITION — settled after two moves, so the reasoning is here rather than in a commit.
          It is the LAST of the in-place controls, directly above the cards that navigate away
          (profile/notifications/lock, then privacy). That boundary is the point:

            calendar · theme · install · widget · THESE TABS   — decisions made right here
            profile · notifications · lock · privacy           — chevrons to somewhere else

          It briefly sat second, beside calendar system and theme, on the theory that all three are
          "how the app presents itself". That framing was too loose: theme and calendar system change
          how the app RENDERS, while this changes which FEATURES exist for her — nearer in meaning to
          the profile/notifications group it now sits above.

          NOT folded into that group's card, though, and not made a chevron of its own. That card is
          entirely rows that mean "go somewhere", and mixing switch rows into it makes one card speak
          two languages; a header plus three rows would also swamp its three one-liners. Giving it a
          sub-page instead would put a tap in front of the app's only discovery surface for two whole
          features, and three switches do not earn a full screen — AGENTS.md's own dialog-vs-tab
          history turns on whether a destination has real sub-navigation, and this has none.

          It cannot go much lower than this either. Until 2026-11-19 DEFAULT_ENABLED_TABS was ['games'], so «غربالگری»
          was OFF for every user and this card was the only place it was ever discovered
          (the «دانستنی‌ها» tab was removed 2026-11-03; the wiki opens from the Insights search box). That makes it a discovery surface, not filing.

          CONTROL: rows with a switch, not chips. The previous version rendered three bare
          `className="chip"` buttons — and THERE IS NO `.chip` RULE IN index.css, so they came out
          as unstyled browser buttons: no selected state, no theming, no 44px target. Worth stating
          plainly because it did not look like a missing stylesheet, it looked like a finished
          control that simply had no on/off affordance.

          Chips were also the wrong CONTROL even styled. A chip works for choosing among things she
          already recognises (symptoms). «غربالگری» is a tab she has never seen, so
          each row now says what the tab actually contains — the choice is informed rather than a
          guess at a one-word label.

          Presented as ONE bounded choice — "pick up to two" — rather than N independent switches,
          because the cap is what keeps the bar to five tabs on a 360px RTL screen. The count line
          states the ceiling BEFORE she meets it and explains itself when she does; the old version
          dropped disabled chips to 45% opacity with nothing saying why, which reads as a bug.

          Games is IN this pool rather than pinned on, which is the whole reason the cap can bind:
          3 pinned + 2 optional = 5. Since 2026-11-03 the pool is exactly two, so it does not bind
          and the count line is hidden (capBinds). See sanitizeEnabledTabs in engine.js.

          NOT hidden under decoy, deliberately. `enabledTabs` is not decoy-stripped and must not be:
          the bottom bar changing shape the moment a decoy PIN is entered is exactly the visible
          structural change the decoy design exists to avoid — the same reasoning that keeps
          `locale` alive through a wipe. Nothing here is personal data, and screening results are
          never persisted at all. */}
      <div className="card settings-card-tabs">
        <div className="notif-row settings-tabs-head">
          <div className="notif-info">
            <div className="notif-label">{t('settings.tabs.label')}</div>
            <div className="notif-desc">{t('settings.tabs.desc', { max: MAX_OPTIONAL_TABS })}</div>
            {capBinds && (
              <div className={'notif-desc settings-tabs-count' + (atTabLimit ? ' at-limit' : '')}>
                {atTabLimit
                  ? t('settings.tabs.countFull', { max: MAX_OPTIONAL_TABS })
                  : t('settings.tabs.count', { n: chosenTabs.length, max: MAX_OPTIONAL_TABS })}
              </div>
            )}
          </div>
        </div>
        {OPTIONAL_TAB_IDS.map(id => {
          const on = chosenTabs.includes(id);
          const blocked = !on && atTabLimit;
          // Literal keys, not t('app.tabs.'+id): a template key is invisible to i18n.test.js's
          // static scanner, which would blind both the missing-key and orphan guards.
          // The 'twin' branches were removed 2026-09-22 with the tab itself. Also gone: two
          // thinking-out-loud comments about whether IcoTwin was imported, which had shipped.
          // The 'wiki' branches went 2026-11-03 with that tab.
          const label = id === 'games' ? t('app.tabs.games') : t('app.tabs.screening');
          const desc = id === 'games' ? t('settings.tabs.gamesDesc') : t('settings.tabs.screeningDesc');
          const Icon = id === 'games' ? IcoGame : IcoChecklist;
          return (
            // A <label>, not a <div>, and that is load-bearing rather than semantic tidiness: the
            // checkbox below is opacity:0/width:0/height:0, so it has NO clickable area of its own.
            // The native label/input association is what forwards a tap from anywhere on the row to
            // it — the same reason every other toggle in this app (NotificationSettings,
            // PostpartumSettings, Onboarding) wraps its whole row this way. Shipped as a <div>
            // once, which made the control completely inert while still LOOKING correct.
            <label className={'notif-row settings-tab-row' + (blocked ? ' blocked' : '')} key={id}
              style={blocked ? undefined : { cursor: 'pointer' }}>
              <div className="notif-info">
                <div className="notif-label settings-tab-name"><Icon size={17}/>{label}</div>
                <div className="notif-desc">{desc}</div>
              </div>
              <span className="toggle">
                <input type="checkbox" checked={on} disabled={blocked} aria-label={label}
                  onChange={() => saveAll({ enabledTabs: on
                    ? chosenTabs.filter(x => x !== id)
                    : [...chosenTabs, id] })}/>
                <div className="toggle-track"/><div className="toggle-thumb"/>
              </span>
            </label>
          );
        })}
      </div>

      {/* Card 2 — «پروفایل من», «فقط روی این دستگاه», «تنظیم اعلان‌ها» & «قفل برنامه» */}
      <div className="card settings-card-subpages">
        <PageLinkRow className="settings-row-profile" icon={<IcoSmile/>} label={t('settings.profileRow.label')} desc={profileRowDesc(profile)} onClick={onOpenProfileSettings}/>
        {/* «فقط روی این دستگاه» moved here from the Data tab: it is a summary of
            what this device holds, which sits with the profile rather than with export/backup. `a` is
            App's analyze() over displayDays, so under decoy it summarises the decoy data, as before. */}
        <DisclosureRow id="deviceData" className="settings-row-device-data" icon={<IcoPhone/>}
          label={t('dataTab.overview.title')} value={t('dataTab.overview.subtitle', {count: a.loggedCount})}>
          <div className="kv"><span className="k">{t('dataTab.overview.loggedDaysLabel')}</span><span className="v num">{t('dataTab.overview.loggedDaysValue', {count: a.loggedCount})}</span></div>
          <div className="kv"><span className="k">{t('dataTab.overview.periodsLabel')}</span><span className="v num">{toLocaleDigits(a.hasData?a.periodsCount:0)}</span></div>
          <div className="kv"><span className="k">{t('dataTab.overview.cycleLengthLabel')}</span><span className="v num">{t('dataTab.overview.cycleLengthValue', {count: a.cycleLength})}</span></div>
          <div className="kv"><span className="k">{t('dataTab.overview.regularityLabel')}</span><span className="v">{a.hasData?regularityLabel(a.regularity):'—'}</span></div>
          <p className="note">{t('dataTab.overview.footer')}</p>
        </DisclosureRow>
        {/* Notifications and app lock open IN PLACE (2026-09-23, product decision) — short enough to
            read inline, unlike the profile form and the privacy document, which stay pages. */}
        <DisclosureRow id="notif" className="settings-row-notif" icon={<IcoNotification/>}
          label={t('settings.notifRow.label')}>
          <NotificationSettings inline notifSettings={notifSettings} setNotifSettings={setNotifSettings}
            saveAll={saveAll} ping={ping} onOpenBreastCheck={onOpenBreastCheck} />
        </DisclosureRow>
        {!isDecoy && (
          <DisclosureRow id="lock" className="settings-row-lock" icon={<IcoLockCircle/>}
            label={t('settings.lockRow.label')} value={lock?.enabled ? t('settings.lockRow.active') : t('settings.lockRow.inactive')}>
            <LockSettings inline lock={lock} setLock={nextLock => saveAll({ lock: nextLock })} ping={ping} isDecoy={isDecoy} />
          </DisclosureRow>
        )}
      </div>

      {/* Card 4 — privacy. */}
      <div className="card settings-card-privacy">
        <PageLinkRow className="settings-row-privacy" icon={<IcoShieldTick/>} label={t('settings.privacyRow.label')} onClick={onOpenPrivacy}/>
      </div>

      {/* Card 5 — restart onboarding. The mockup's black pill is index.css's own .btn-signal
          ("draft START style"); mapped to re-running onboarding, not the destructive full data
          wipe (App.wipeAll, still only in the Data tab — see this file's header comment). */}
      {/* Absent under decoy, refused there too, and asked first (2026-12-23, fix list P7): one tap from the decoy view
          replaced her real profile, goal and method. Android and iPhone already hid it. */}
      {!isDecoy && (
        <div className="card settings-card-restart">
          <div className="notif-row" style={{ border: 0 }}>
            <RowHead icon={<IcoRefreshDashed/>} label={t('settings.restartRow.label')} />
            <button className="btn-sm btn btn-signal" onClick={restartSetup}>{t('settings.restartRow.button')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export { Settings };
