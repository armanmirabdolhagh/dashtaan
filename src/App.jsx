import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { diff, getDirection, getLocale, jalali, setLocale, toLocaleDigits, todayISO } from './format.js';
import { getDefaultDoctors } from './defaultDoctors.js';
import { DEFAULT_GAMES, DEFAULT_ENABLED_TABS, PINNED_TAB_IDS, OPTIONAL_TAB_IDS, sanitizeEnabledTabs, SCHEMA_VERSION, analyze, doctorVisitDue, migrateBackup, sanitizeContraceptionHistory, sanitizeDays, sanitizeDeleted, sanitizeDoctors, sanitizeEnabledSymptoms, sanitizeGames, sanitizeMrsAssessments, sanitizeNotifRead, sanitizePostpartumHistory, sanitizePregnancyHistory, sanitizeProfile, sanitizeProfileName, sanitizeReportInclude, sanitizeTests, sanitizeVisitRecords, sanitizeVisits, symAliases } from './engine.js';
import { IcoBell, IcoCal, IcoCheck, IcoChecklist, IcoData, IcoGame, IcoHelp, IcoInfo, IcoInsight, IcoLock, IcoSettings, IcoWarning } from './icons.jsx';
import { store, storagePressure } from './storage.js';
import { NOTIF_PERMISSION_ASKED, NotifPermissionCard, notifPermissionAskDue, notifSwitchShownOn, readNotifPermission } from './NotifPermissionCard.jsx';
import { subscribeToPushRelay, unsubscribeFromPushRelay } from './pushRelay.js';
import { haptic, TOAST_ERROR } from './lib.js';
import { InstallBanner, LockScreen, MedicalReport, PrivacyPolicy, notifEngine, useInstallPrompt } from './components.jsx';
import { ReportPreview } from './ReportPreview.jsx';
import { ackCoOccurrence } from './notifications.js';
// Digital Twin plan Section 6 (2026-09-21): the habit-nudge notification needs twin state
// (actionHistory for the candidate pick, graceModeActive for the suppression) that otherwise
// lives only inside the habit card's own local state (src/DailyHabit.jsx — this named
// TwinTab.jsx until that tab was retired 2026-09-22). Rather than lift the whole Digital Twin
// engine into App.jsx's top-level state, the notification-check effect below does one small,
// independent read of the same 'twin' IndexedDB key right before calling notifEngine.check() —
// see that effect's own comment. Main-thread (foreground) delivery only; sw.js's background
// path does not read twin state (see sw.js's own comment on this).
import { getTwinState } from './twin-storage.js';
import { pickHabitNudgeCandidate, applyTwinDecoy } from './digital-twin.js';
import { wipeAttachmentFiles } from './attachments.js';
import { Onboarding } from './Onboarding.jsx';
import { BootSplash } from './BootSplash.jsx';
import { hasParkedOnboarding, takeParkedOnboarding } from './onboardingSession.js';
import { notifItemsForToday, breastCheckFeedItem, isNotifRead } from './feed.js';
import { breastCheckSchedule, breastCheckReminderOffered, breastCheckAdolescent, withBreastCheckReminder, sanitizeBreastChecks, addBreastCheck, markBreastCheckFollowedUp, withRestoredBreastCheckReminder } from './breastCheck/breastCheck.js';
import { sanitizeScreeningResults, makeScreeningResult, mergeScreeningResults } from './screening/screeningResults.js';
import { profileProposals, endPregnancyPatch, withConceiveSince } from './profileControls.js';
import { contraceptionSincePatch } from './contraceptionDates.js';
import { MrsSettings } from './MrsSettings.jsx';
import { personalNotesFor, readsAsAdolescent } from './PersonalAnswers.jsx';
import { ProfileSettings } from './ProfileSettings.jsx';
import { HelpGuideModal } from './HelpGuideModal.jsx';
import { SpotlightTour } from './SpotlightTour.jsx';
import { ConfirmHost } from './ConfirmDialog.jsx';
import { Calendar } from './tabs/Calendar.jsx';
import { ensureBundle, isBundleLoaded, t } from './i18n.js';
import { ensureContent } from './content.jsx';
import { sanitizeNoteDismissals, withNoteDismissed } from './noteDismissals.js';
import { hideStamp, shouldRelock } from './relock.js';
import { clearPinTries } from './pinDelay.js';
import { defaultCalSystemFor } from './calendarDefault.js';

// Code-split every tab except Calendar (the default tab — see docs/ARCHITECTURE.md).
// A user who only ever opens Calendar shouldn't have to download and parse Insights/Games/
// DoctorPage/TestsPage/Settings/NotifCenter's code too; each of these becomes its own chunk,
// fetched only the first time its tab is actually opened. See the PWA web.dev audit §4/§8
// for the bundle-size measurement that motivated this (measured 2026-08-12: one 642 KB chunk with
// no splitting at all). `.then(m => ({ default: m.X }))` is needed because these are named exports,
// not default exports — `React.lazy` only accepts a promise that resolves to `{ default }`.
const NotifCenter = React.lazy(() => import('./NotifCenter.jsx').then(m => ({ default: m.NotifCenter })));
const Insights = React.lazy(() => import('./tabs/Insights.jsx').then(m => ({ default: m.Insights })));
const DataTab = React.lazy(() => import('./tabs/DataTab.jsx').then(m => ({ default: m.DataTab })));
const TestsPage = React.lazy(() => import('./tabs/TestsPage.jsx').then(m => ({ default: m.TestsPage })));
const DoctorPage = React.lazy(() => import('./tabs/DoctorPage.jsx').then(m => ({ default: m.DoctorPage })));
const BreastCheckPage = React.lazy(() => import('./tabs/BreastCheckPage.jsx').then(m => ({ default: m.BreastCheckPage })));
const Games = React.lazy(() => import('./tabs/Games.jsx').then(m => ({ default: m.Games })));
const Screening = React.lazy(() => import('./tabs/Screening.jsx').then(m => ({ default: m.Screening })));
// The wiki as a sub-page, opened from the moment a question comes up (2026-11-01). Lazy like the
// tab: a woman who never taps a link never downloads the article data.
const WikiPage = React.lazy(() => import('./WikiPage.jsx').then(m => ({ default: m.WikiPage })));
const Settings = React.lazy(() => import('./tabs/Settings.jsx').then(m => ({ default: m.Settings })));

// Suspense fallback for the lazy tabs above. Deliberately minimal — chunks are small (tens of KB,
// not the old 642 KB monolith) and typically already cached after the first visit to a tab, so
// this should flash briefly if at all, not act as a real loading screen.
function TabFallback(){
  return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',minHeight:'40vh',color:'var(--text-dim)',fontSize:'var(--fs-sm)'}}>
      {t('app.shell.loading')}
    </div>
  );
}

// Pure function — exported so it can be unit-tested directly (the decoy strip is safety-critical
// per §8 and must have a regression guard that tests the actual code path, not a copy of it).
// Strips sex, notes, and drsp from every day entry when isDecoy is true.
// drsp is a psychiatric record (daily hopelessness/worthlessness ratings) — under the coercion
// threat model it is more dangerous than sex+notes. Derived chip sync (§7.3) goes dark for free.
// Symptom ids that must not survive decoy mode. Symptoms are otherwise NOT stripped, deliberately
// — a blank-looking app is itself a tell, and cramps/headache/fatigue reveal nothing a calendar
// doesn't already. But a chip whose MEANING discloses one of the three stripped categories
// re-leaks it through the back door: `dyspareunia` (added 2026-08-30) means "pain during sex", so
// its presence reveals sexual activity by implication even though `sex` itself was removed.
// Stripping the whole day's `sex` object and leaving a chip that implies it would be a security
// failure under this app's threat model, not a cosmetic gap.
//
// Consequence, and it is the intended one: analyze() runs on displayDays, so under decoy this
// symptom contributes nothing to any pattern — exactly as sex/notes/drsp already contribute
// nothing. "Don't have it" is the posture, not "have it and hide it".
export const DECOY_STRIPPED_SYMPTOM_IDS = ['dyspareunia'];

// Free-text fields nested INSIDE an otherwise-kept object (added 2026-09-05). Top-level free text
// (`notes`) is destructured out below; this list is for the case that actually slipped through —
// a note field added later, to a different component, inside an object the strip already passed.
//
// `pain.note` is the worked example and the reason this exists. `days[iso].pain` is
// {side, location, severity, duration, note}; the four structured fields are the same category as
// `flow` and are kept for the strip's own stated reason (a blank-looking app is itself a tell), but
// `note` arrived with PainCard long after the strip was written and its contents are arbitrary.
// Nobody decided that free text inside `pain` was acceptable while free text in `notes` was not —
// the strip simply never learned about it. Free text cannot be sanitised, only removed.
//
// Keyed by parent field so the parent object survives with its structured data intact. If you add
// another free-text field anywhere under `days[iso]`, add it here; test/decoy-strip.test.js's
// allowlist guard fails on any field of sanitizeEntry's that is neither stripped nor explicitly
// reviewed-and-kept, so a new one cannot slip through the same door twice.
export const DECOY_STRIPPED_NESTED_TEXT = { pain: ['note'] };

// The other half of stripping a NESTED field, and it does not arise for the top-level ones.
//
// `notes`/`sex`/`drsp` are top-level, so toggleDay's `{...stored, ...patch}` merge preserves them
// automatically: an edit made under decoy has to name the field to destroy it. `pain` is different
// — PainCard rebuilds the WHOLE pain object from what it can see (`{...pain, ...patch}`) and hands
// it over as one value, so once `note` is hidden from that component, tapping any pain control
// under decoy would write back a pain object without it and silently delete a note from real
// storage. Stripping the field without this would have swapped a disclosure bug for a data-loss bug.
//
// So: what the decoy view cannot see, it cannot destroy. Re-attach the stored hidden values to any
// patch that replaces their parent.
//
// ONE DELIBERATE EXCEPTION: `patch.pain === null` (PainCard's "clear pain data" button) lets the
// note go with the rest. That is an explicit destructive action on that record, not a side effect
// of adjusting a severity — and the alternative is a note that survives a clear she performed,
// invisibly, to resurface later on a day whose pain data she believes she deleted. Clear means clear.
// The top-level hidden fields (2026-11-14). The comment above assumed an edit "has to name the
// field to destroy it" and that no control under decoy would; but the day editor shows the note
// field, the «رابطه جنسی و پیشگیری» row and the DRSP card under decoy, each empty. Typing a note
// replaced her stored note; one DRSP tap replaced that day's whole DRSP record. Reproduced in
// Chromium on the real build. Now a patch to one of these is dropped when the stored day already
// holds a value for it: the decoy view cannot see that value, so it cannot replace it. Where the
// stored day has none, the patch goes through as before. Android drops these always
// (CoercionSafeStore.preserveDecoyHiddenNested keeps the raw sex/notes/drsp).
export const DECOY_HIDDEN_TOP_LEVEL = ['sex', 'notes', 'drsp'];
const _hasValue = v => v != null && v !== '' && !(typeof v === 'object' && Object.keys(v).length === 0);

export function preserveDecoyHiddenNested(isDecoy, storedEntry, patch) {
  if (!isDecoy || !patch || typeof patch !== 'object') return patch;
  let out = patch;
  for (const key of DECOY_HIDDEN_TOP_LEVEL) {
    if (!(key in patch) || !storedEntry || !_hasValue(storedEntry[key])) continue;
    if (out === patch) out = { ...patch };
    delete out[key];
  }
  for (const [parent, keys] of Object.entries(DECOY_STRIPPED_NESTED_TEXT)) {
    if (!(parent in patch)) continue;                 // patch doesn't touch it — nothing to lose
    if (!patch[parent] || typeof patch[parent] !== 'object') continue;   // null clear: see above
    const stored = storedEntry && storedEntry[parent];
    if (!stored || typeof stored !== 'object') continue;
    const hidden = {};
    for (const key of keys) if (stored[key] !== undefined) hidden[key] = stored[key];
    if (!Object.keys(hidden).length) continue;
    if (out === patch) out = { ...patch };             // copy only once, and only if there is work
    out[parent] = { ...patch[parent], ...hidden };
  }
  return out;
}

export function applyDecoyStrip(isDecoy, days) {
  if (!isDecoy) return days;
  const filtered = {};
  const dropIds = arr => Array.isArray(arr) ? arr.filter(id => !DECOY_STRIPPED_SYMPTOM_IDS.includes(id)) : arr;
  for (const k in days) {
    if (days[k]) {
      const { sex: _sex, notes: _notes, drsp: _drsp, ...rest } = days[k];
      // Copy before deleting: `rest.pain` is still the SAME object reference as the stored day, so
      // mutating it in place would strip the note from real state, not just from the decoy view —
      // a data-loss bug wearing a security fix's clothes.
      for (const [parent, keys] of Object.entries(DECOY_STRIPPED_NESTED_TEXT)) {
        if (rest[parent] && typeof rest[parent] === 'object') {
          const copy = { ...rest[parent] };
          for (const key of keys) delete copy[key];
          rest[parent] = copy;
        }
      }
      // Each of the three chip arrays is filtered, and sympLevels is keyed by the same ids — a
      // severity entry left behind for a removed chip is the same leak in a different field.
      if (rest.symptoms) rest.symptoms = dropIds(rest.symptoms);
      if (rest.pmsSymptoms) rest.pmsSymptoms = dropIds(rest.pmsSymptoms);
      if (rest.postSymptoms) rest.postSymptoms = dropIds(rest.postSymptoms);
      if (rest.sympLevels) {
        rest.sympLevels = Object.fromEntries(
          Object.entries(rest.sympLevels).filter(([id]) => !DECOY_STRIPPED_SYMPTOM_IDS.includes(id)));
      }
      filtered[k] = rest;
    }
  }
  return filtered;
}

// Neutral profile shown under decoy (added 2026-08-16). applyDecoyStrip above only reaches PER-DAY
// fields; `profile` is top-level, so without this it would sail through untouched — the same gap
// pregnantSince/postpartumSince had until Calendar.jsx's headline special-cased them (2026-08-09).
// Under this app's threat model `profile` is arguably the single most revealing object it stores:
// lifeStage says «باردارم»/«به‌تازگی زایمان کردم» in one word, `intents` says whether she is trying
// to avoid or achieve a pregnancy, and menarcheApprox is a birth-year proxy for a young user. All
// three are exactly what someone reading over her shoulder must not learn.
//
// Returns a neutral DEFAULT rather than null, for the same reason applyDecoyStrip keeps period data
// visible: a blank-looking app is itself a tell. Under decoy she looks like an ordinary user who
// hasn't answered much yet, which is unremarkable and true of many real users.
// Pure + exported so the decoy guarantee has a real regression test against the actual code path.
export const DECOY_PROFILE = Object.freeze({
  lifeStage:'undisclosed', menarcheApprox:null, intents:[], effort:'minimal',
  version:1, completedAt:null, lastReviewedAt:null, drspPromptSince:null,
});
export function applyProfileDecoy(isDecoy, profile) {
  return isDecoy ? DECOY_PROFILE : profile;
}

// Archive-array decoy strip (added 2026-08-22, IA review — "hide the history, not the section").
// Until this date, doctors/visitRecords/tests/mrsAssessments/contraceptionHistory/postpartumHistory
// went through NO decoy transform at all — applyDecoyStrip above only reaches per-day fields and
// applyProfileDecoy only reaches `profile`. That's a real gap under this app's own threat model:
// TestsPage's own TEST_CATEGORIES includes `pregnancy`/`sti`, and doctor-visit notes are
// unrestricted free text ("چی گفت، چی تجویز کرد"). a deliberate product decision: hide the HISTORY, not
// the whole Doctor/Tests/MRS section — the pages and their add-forms stay reachable and usable
// under decoy, only what's already on file disappears from view (and from a backup taken while
// decoy is active, since these same display* values also feed DataTab's export payload — matching
// how `profile`→`displayProfile` already does this for backups). Returns [] rather than filtering
// per-entry: unlike days (where a blank calendar is itself a tell), an empty archive list reads as
// an ordinary unused feature, which is true of plenty of real users.
//
// This does NOT touch the underlying state these six fields are read from — DoctorPage.jsx/
// TestsPage.jsx/MrsSettings.jsx each receive the REAL (undecoyed) array separately so their
// add-forms' `[...current, newRecord]` write basis is never a decoy-emptied list; only what they
// RENDER is filtered internally via their own `isDecoy` prop. See each file's own comment.
export function applyArchiveDecoy(isDecoy, arr) {
  return isDecoy ? [] : (Array.isArray(arr) ? arr : []);
}

// Every value `tab` can legitimately hold. The two engine lists cover the bottom nav; the four
// after them are reached from header icons and sub-page links and have no nav button of their own,
// which is why a naive "is this in the nav?" check is the wrong test (see the optional-tab
// fallback effect below for the same trap). Used to validate a deep link before it reaches setTab.
const KNOWN_TAB_IDS = [...PINNED_TAB_IDS, ...OPTIONAL_TAB_IDS, 'settings', 'notifications', 'doctor', 'tests', 'breastcheck'];

function App(){
  const[storeReady,setReady]=useState(false);
  const[onboarded,setOnboarded]=useState(true);
  // The app build starts with only Persian's BOOT SUBSET in memory (i18n.js, the import's comment):
  // enough for the onboarding branch, not for anything after it. `ready` therefore also waits for
  // the full bundle whenever she is onboarded, so the splash stays up rather than a screen of raw
  // keys, and no `ready`-gated effect builds a toast or a notification from the subset. The fetch
  // starts on mount, so in practice it lands while she is still answering the first question.
  // SETTLED, not succeeded: a failed fetch must never leave her on the splash for good — the
  // degradation is the same raw-key one a missing key already gets (i18n.js header).
  const[faSettled,setFaSettled]=useState(()=>isBundleLoaded('fa'));
  useEffect(()=>{ if(!faSettled) ensureBundle('fa').then(()=>setFaSettled(true)); },[faSettled]);
  const ready=storeReady&&(!onboarded||faSettled);
  const[tab,setTab]=useState('calendar');
  // goTab: wraps setTab with History API so Android back button navigates tabs instead of exiting
  // «تحلیل کامل سیکل» is a page INSIDE the Insights tab with the nav still on screen, so a tab tap
  // can leave it open. Leaving closes it and REPLACES its history entry rather than stacking the
  // new tab on top: otherwise the next back press would land on a dead entry for a page that is
  // no longer showing (2026-10-16).
  const[showFullAnalysis,setShowFullAnalysis]=useState(false);
  const fullAnalysisRef=useRef(false);
  useEffect(()=>{ fullAnalysisRef.current=showFullAnalysis; },[showFullAnalysis]);
  const goTab=useCallback((t)=>{
    if(fullAnalysisRef.current){ fullAnalysisRef.current=false; setShowFullAnalysis(false); window.history.replaceState({tab:t},''); }
    else window.history.pushState({tab:t},'');
    setTab(t);
  },[]);
  // Bumped when she taps the Rest tab while already on it: GamesHub closes any open game and shows
  // the hub, like its own back button. No history entry — she is not changing tab.
  const[gamesHomeSignal,setGamesHomeSignal]=useState(0);
  // openSubPage: same History-API contract as goTab, for the full-screen `.notif-page` sub-pages
  // (پروفایل من, notifications/lock/symptom/postpartum/MRS settings, privacy) that are driven by
  // show* booleans rather than the `tab` value. Pushing an entry is what lets the phone back button
  // (popstate, below) close them — without it, back skipped straight past the open sub-page and
  // only changed the tab underneath, which read as "back does nothing". Closing goes through
  // history.back() too, so every open has exactly one matching entry and one close path.
  const openSubPage=useCallback((setter)=>{ window.history.pushState({panel:true},''); setter(true); },[]);
  // The wiki sub-page (WikiPage.jsx) carries a TARGET rather than a boolean: which article to open,
  // or which danger-sign check to start ({articleId} | {check} | {search:true}). Same history
  // contract as openSubPage; a falsy target is "closed", so popstate's setter(false) closes it.
  const[wikiTarget,setWikiTarget]=useState(null);
  const openWiki=useCallback((target)=>{ window.history.pushState({panel:true},''); setWikiTarget(target||{search:true}); },[]);
  const[theme,setTheme]=useState('dark');
  const[calSystem,setCalSystem]=useState('jalali');
  // Interface language. TWO writes have to happen together for every change — see setAppLocale
  // below — which is why nothing calls setLocaleState directly.
  // getLocale prevents a wrong-direction (or wrong-lang) frame at the onboarding→App handover; persistence comes from the parked onboarding result via setAppLocale; pinned by "the choice survives into App after onboarding: stored, and on screen" (en: dir, ar: lang; test/first-run-locale.test.js).
  const[locale,setLocaleState]=useState(getLocale);
  // The language she most recently CHOSE, which leads `locale` (the language on SCREEN) by however
  // long that choice's bundle takes to load (2026-12-13). Written synchronously by setAppLocale and
  // read in two places: the render-scope savedStateRef line, so a re-render inside that window
  // cannot rebuild the ref from the old `locale` and have the next saveAll store it back; and
  // setAppLocale's own .then, so a superseded choice whose bundle lands late is dropped.
  // test/locale-save-race.test.js drives both.
  const localeTargetRef=useRef(locale);
  const[days,setDays]=useState({});
  const[toast,setToast]=useState(null);
  const[sel,setSel]=useState(null);
  // Whether the day sheet is FULL (true) or only PEEKING (false) — see DaySheet.jsx. Not persisted.
  const[daySheetFull,setDaySheetFull]=useState(false);
  // Called here, unconditionally, before App's early returns (!ready / lock / !onboarded) —
  // NOT inside either JSX branch that renders InstallBanner below. Those two branches are
  // mutually exclusive early-return trees, so a component mounted inside either of them gets
  // unmounted the instant the other one renders; `beforeinstallprompt` only fires once per page
  // load, so a remount loses the captured event for good. Keeping the hook here means the
  // listener (and the captured install-prompt event) survive the onboarding→main-app transition.
  const{bannerMode:installBannerMode,install:installApp,dismiss:dismissInstall,platform:installPlatform,installable:installIsInstallable,standalone:installIsStandalone}=useInstallPrompt();
  // pendingClinicalOpen (added 2026-08-09, IA fix): DataTab's "برو به تب تقویم" button used to just
  // switch tabs and leave the user to find today's date and the right DayEditor sub-tab themselves.
  // This flag, set alongside setSel(today) below, tells Calendar/DayEditor to open straight on the
  // right sub-tab — same "jump + land in the right place" idea as the sex tab's own scrollToEc,
  // just carried across the App.jsx tab boundary instead of within one DayEditor. (That row's
  // destination became 'sex' on 2026-08-16 when contraception moved there; the deep link is only
  // as good as the tab id in it, and nothing but a test will tell you when it goes stale.)
  // Which DayEditor tab a freshly-selected day should land on, or null for its own default.
  // Was a `pendingClinicalOpen` boolean until 2026-08-16; the fast log needs to land on any tab,
  // not just clinical, so it carries a tab id now (see DayEditor's openTab comment).
  const[pendingDayTab,setPendingDayTab]=useState(null);
  const[showPrivacy,setShowPrivacy]=useState(false);
  const[showReport,setShowReport]=useState(false);   // doctor-report preview (2026-09-21)
  const[showMrsSettings,setShowMrsSettings]=useState(false);
  const[showProfileSettings,setShowProfileSettings]=useState(false);
  // Which «پروفایل من» row to open on arrival — same shape as pendingDataRow. Only the feed's
  // «openPregnancySettings» sets it, since pregnancy/postpartum became an in-place row (2026-09-23).
  const[pendingProfileRow,setPendingProfileRow]=useState(null);
  const[pendingDataRow,setPendingDataRow]=useState(null);
  const[showHelpGuide,setShowHelpGuide]=useState(false);
  const[showSpotlightTour,setShowSpotlightTour]=useState(false);
  const[helpGuideScreen,setHelpGuideScreen]=useState('calendar');
  // Per-screen "already saw the guided tour" flags, {screenKey:true}. PERSISTED (5-place saveAll +
  // wipeAll fresh below). Deliberately reset on wipe — a wiped device is meant to look like a fresh
  // install, which re-shows the tours. Drives the first-visit auto-launch effect further down.
  const[seenTours,setSeenTours]=useState({});
  // fertileNoteDismissedFor (2026-10-08): the cycle start (a.lastStart) for which she closed the
  // «باروری تأییدنشده» note under the calendar. The note stays closed for that cycle and comes back
  // when a new period starts one. Same class as seenTours: UI state, reset on wipe, not in backups.
  const[fertileNoteDismissedFor,setFertileNoteDismissedFor]=useState(null);
  // noteDismissedFor (2026-10-14): {noteId: cycle start} for the Insights notes she closed — each
  // stays closed until a new period starts. Same class as the field above. See noteDismissals.js.
  const[noteDismissedFor,setNoteDismissedFor]=useState({});
  // pushRelay default flipped true->on (2026-08-06+1, a deliberate product decision) — was opt-in since
  // it's the one feature that talks to a server at all (see PRIVACY.md's push-relay section). The
  // default flip alone does nothing real by itself; see the subscribeToPushRelay effect below,
  // which is what actually establishes the subscription the first time this is true.
  const[notifSettings,setNotifSettings]=useState({period:true,pms:false,ovulation:false,dailyLog:false,doctorVisit:true,dailyQuote:false,backupNudge:true,hideContent:true,pushRelay:true,staleAppWarning:true,coOccurrence:true,habitNudge:false,breastCheck:false,breastCheckSince:null});
  const today=todayISO();
  // Day-change re-render (2026-09-24). `today` is recomputed on every render, but NOTHING rendered
  // when the date changed: `a` below was memoised without it, and the Android WebView stays alive
  // for days while she opens and closes the app, so she reopened it in the morning to yesterday's
  // cycle day, countdown and phase — and the hourly notification check read the same stale `a` —
  // until she happened to log something. Setting the same string is a React no-op, so this costs
  // one render per real day change and nothing otherwise. Visibility covers resume (timers are
  // suspended in the background); the midnight timer covers the app sitting open across midnight.
  const[,setRenderedDay]=useState(today);
  useEffect(()=>{
    let timer=null;
    const sync=()=>setRenderedDay(todayISO());
    const armMidnight=()=>{
      const now=new Date();
      const nextMidnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,1);
      timer=setTimeout(()=>{ sync(); armMidnight(); }, nextMidnight-now);
    };
    armMidnight();
    const onVis=()=>{ if(document.visibilityState==='visible') sync(); };
    document.addEventListener('visibilitychange',onVis);
    return ()=>{ clearTimeout(timer); document.removeEventListener('visibilitychange',onVis); };
  },[]);
  const[tj0,tj1]=jalali.g2j(...today.split('-').map(Number));
  const[vy,setVy]=useState(tj0),[vm,setVm]=useState(tj1);
  // The Gregorian/Hijri month Calendar's own prev/next moved to ({cal,y,m}), or null — see
  // `vNative` in Calendar.jsx. Cleared by every other setV(), so it cannot outlive the cursor.
  const[vNative,setVNative]=useState(null);
  const[trackingGoal,setTrackingGoal]=useState('track');
  const[cycleStage,setCycleStage]=useState(null);
  // Self-reported perimenopause signal (added 2026-07-30) — deliberately a separate boolean, not a
  // 4th cycleStage value, since "irregular" and "perimenopausal" aren't mutually exclusive (see the
  // param comment on analyze() in engine.js). Only affects hotFlashNote's routing/copy.
  const[perimenopauseFlag,setPerimenopauseFlag]=useState(false);
  // profile (added 2026-08-16) — the one persisted object behind the profile-driven onboarding,
  // fast log and «پروفایل من» page. See engine.js's sanitizeProfile comment for the schema and for
  // why the existing top-level fields below stay authoritative while profile.lifeStage mirrors
  // them. null until she completes (or re-runs) onboarding; every consumer must tolerate that.
  const[profile,setProfile]=useState(null);
  // Postpartum entry point (added 2026-07-30) — a DATED event (delivery date), unlike the
  // undated self-report buckets above, so it's two fields rather than one flag. See the
  // `postpartum` param comment on analyze() in engine.js for what it drives (lochia
  // reclassification, prediction suspension, confidence cap, LAM status).
  const[postpartumSince,setPostpartumSince]=useState(null);
  const[postpartumBreastfeeding,setPostpartumBreastfeeding]=useState(false);
  // postpartumHistory (added 2026-08-09, mirrors contraceptionHistory below) — array of PAST,
  // already-superseded {since} episodes, archived by onPostpartumClear whenever a recorded
  // delivery date is explicitly cleared (the only way a second date can ever be entered — see
  // PostpartumSettings.jsx). Needed so rawIntervals' pregnancy-gap exclusion (engine.js) still
  // works for a SECOND (or later) pregnancy, not just the current one — see the `postpartum.history`
  // param comment on analyze() in engine.js for the full reasoning.
  const[postpartumHistory,setPostpartumHistory]=useState([]);
  // Currently-pregnant entry point (added 2026-08-01) — the app sets this itself (todayISO() at
  // toggle time) rather than asking for a date, unlike postpartumSince. See the `pregnantSince`
  // param comment on analyze() in engine.js for what it drives (prediction suspension, confidence
  // cap, no BBT-shift-overrides-cap exception unlike postpartum). Mutually exclusive with
  // postpartumSince — PostpartumSettings.jsx clears one whenever the other is set.
  const[pregnantSince,setPregnantSince]=useState(null);
  // pregnancyHistory (added 2026-09-24) — past pregnancies that ended without a delivery date, as
  // {since, endedOn} ONLY. See engine.js's `pregnancyHistory` param comment for why no outcome is
  // ever stored, and profileControls.js's endPregnancyPatch for the one writer.
  const[pregnancyHistory,setPregnancyHistory]=useState([]);
  // Hormonal contraception (redesigned 2026-08-02) — {method,since,stoppedAt}|null, a persisted
  // state, NOT a per-day log. Was a per-day `days[iso].hormonalContraception` boolean she'd have
  // had to re-tap every single day to keep accurate; now set once via DayEditor's BBT/clinical
  // section (components.jsx) and read forward automatically. See the `contraceptionState` param
  // comment on analyze() in engine.js for what it drives.
  const[contraception,setContraception]=useState(null);
  // contraceptionHistory (added 2026-08-06) — array of PAST, already-closed episodes,
  // {method,since,stoppedAt}[], archived by onContraceptionSet below the moment a genuinely new
  // episode starts (not on a same-method renewal). `contraception` above only ever holds the
  // CURRENT episode and gets fully overwritten on every switch — without this array, every past
  // episode's own post-stop transition interval was permanently unrecoverable and sat uncorrected
  // in rawIntervals's history stats. See engine.js's `contraceptionState.history` param comment for
  // the full design.
  const[contraceptionHistory,setContraceptionHistory]=useState([]);
  // Emergency contraception + missed dose (added 2026-08-02) — {takenOn,type}|null and
  // {loggedOn}|null, short-lived dated EVENTS, not ongoing state like `contraception` above. See
  // engine.js's `contraceptionEvents` param comment for the full reasoning (both auto-expire on
  // their own after a short window; neither has a "stop" action because there's nothing to stop).
  const[emergencyContraception,setEmergencyContraception]=useState(null);
  const[missedContraceptionDose,setMissedContraceptionDose]=useState(null);
  const[lock,setLock]=useState(null);
  const[unlocked,setUnlocked]=useState(false);
  const hiddenAt=useRef(null);
  const [isDecoy,setIsDecoy]=useState(false);
  const[deleted,setDeleted]=useState({});
  const[lastExport,setLastExport]=useState(0);
  // lastOpenedAt (added 2026-08-22) — ms timestamp, stamped every time the app actually finishes
  // loading (the ready-effect below), NOT on every render. Exists solely to back the
  // staleAppWarning notification (notifications.js) — see that file's own comment for why this is
  // a real, separate signal from lastExport (an export can happen once and then go stale for
  // months; this tracks whether she's opening the app AT ALL). 0 means "never recorded" — treated
  // by notifications.js as "don't fire" rather than "infinitely stale", so shipping this doesn't
  // immediately false-alarm every existing user on their first post-update background check.
  const[lastOpenedAt,setLastOpenedAt]=useState(0);
  const[doctorVisits,setDoctorVisits]=useState([]);
  // Data-tab redesign (added 2026-08-07) — profileName is the editable display name at the top of
  // the Data tab; tests/doctors/visitRecords are the three new archive arrays. All pure
  // archive/cosmetic data with zero analyze() consumer — see engine.js's sanitizeTests/
  // sanitizeDoctors/sanitizeVisitRecords comment for why these are separate from doctorVisits/
  // contraceptionState rather than reusing either. Neither Doctor (2026-08-08) nor Tests
  // (2026-08-08, same day) still uses a showXPage overlay flag — both are real tabs now
  // (goTab('doctor')/goTab('tests')) so the header/bottom nav stay visible underneath, same
  // treatment Notifications/Settings already got. See DoctorPage.jsx's/TestsPage.jsx's own header
  // comments for the full reasoning.
  const[profileName,setProfileNameState]=useState('');
  const[tests,setTests]=useState([]);
  // Starts EMPTY, not with the suggested list. The load effect below decides what goes here: a
  // returning user gets her stored list, and a genuinely fresh install gets the suggestions seeded
  // in the `else` branch. Initialising with getDefaultDoctors('fa') put the Tehran suggestion list
  // into the first render for EVERY user including English and Spanish ones, who then saw them
  // replaced a tick later when storage came back — a visible flash of content that was never
  // theirs, and the wrong first impression for a woman who did not choose Persian.
  const[doctors,setDoctors]=useState([]);
  const[defaultDoctorsSeeded,setDefaultDoctorsSeeded]=useState(false);
  const[visitRecords,setVisitRecords]=useState([]);
  // MRS (Menopause Rating Scale) assessment archive (added 2026-08-09) — see engine.js's
  // sanitizeMrsAssessments comment for why this is shaped like tests/doctors/visitRecords (a pure
  // archive array, zero analyze() consumer) rather than like the day-keyed `drsp` field.
  const[mrsAssessments,setMrsAssessments]=useState([]);
  // Breast self-check archive (added 2026-09-26) — same archive shape as mrsAssessments: a plain
  // array of dated records, no analyze() consumer. breastCheck.js owns its sanitizer and schedule.
  const[breastChecks,setBreastChecks]=useState([]);
  // Saved screening results (added 2026-12-16) — written ONLY when she taps «ذخیره» on a result.
  // {id, toolId, date, totalScore, band}, never her answers: screening/screeningResults.js.
  const[screeningResults,setScreeningResults]=useState([]);
  // Bayesian Expert System assessment archive (added 2026-08-26) — persistent, validated triage history.
  const[reportInclude,setReportInclude]=useState({sex:false}); // privacy-sensitive fields excluded from medical report by default
  // Ticks on the «آماده‌سازی برای ویزیت» questions. Deliberately NOT persisted: a saved record of
  // which questions she raised with a doctor is exactly the kind of trace the coercion threat model
  // keeps off the device. Held here (not in DataTab) so a tab switch mid-visit keeps them; cleared on
  // every unlock (real or decoy PIN) and on wipe, and gone when the app closes.
  const[visitTicks,setVisitTicks]=useState({});
  const[enabledSymptoms,setEnabledSymptoms]=useState(null); // null = show all (backwards compat); string[] = show only these ids
  const[drspEnabled,setDrspEnabled]=useState(false); // DRSP daily severity tracking — off by default (§7.1)
  // Which OPTIONAL bottom-nav tabs are on. Three tabs are pinned; this holds at most two more.
  // See sanitizeEnabledTabs in engine.js for why the cap is what makes the 360px RTL bar work.
  const[enabledTabs,setEnabledTabs]=useState(DEFAULT_ENABLED_TABS);
  const[games,setGames]=useState(DEFAULT_GAMES); // Games/Relax hub settings — see GAMES_HUB_SPEC.md §3
  const[notifRead,setNotifRead]=useState({}); // notification-center read history — see sanitizeNotifRead in engine.js
  const[storageDegraded,setStorageDegraded]=useState(false); // true = IndexedDB failed, running on in-memory fallback (nothing persists across reload)
  // true = this launch's data came from the localStorage mirror because the IndexedDB vault was
  // destroyed under us (Chromium corruption-recovery after a force-stop — see storage.js header).
  // The user's data is fine; we surface it anyway because it means this device is actively
  // hostile to browser storage and they should be exporting backups.
  const[storageRecovered,setStorageRecovered]=useState(false);
  // true = the vault was destroyed AND there was no mirror to recover from (e.g. the wipe
  // happened before this device ever wrote a mirror). The user is being sent back to onboarding
  // through no fault of their own, so say so rather than silently pretending they're new.
  const[storageWiped,setStorageWiped]=useState(false);
  // true = the localStorage MIRROR can no longer be written, or the origin is close enough to its
  // quota that it soon won't be (2026-09-05). Deliberately a different state from storageDegraded
  // above, because it is a different fact: IndexedDB is working and every entry IS being saved.
  // What has stopped is the backstop against the Samsung/Chromium corruption event — the one
  // mechanism that has actually cost real users their data here. Telling her "your entries aren't
  // being saved" would be false, and would teach her to ignore the banner that means it.
  //
  // Two triggers, one state and one message, because they call for the identical action from her:
  // export a backup, and free some space. Reactive (a mirror write already failed) and predictive
  // (navigator.storage.estimate() says we are near the ceiling) differ only in how much warning
  // she gets, not in what she should do about it.
  const[storageAtRisk,setStorageAtRisk]=useState(false);
  // true = navigator.storage.persist() was asked and DENIED (or already false and re-asking still
  // returned false). Added 2026-08-22 after a real report: a user was silently routed back to
  // onboarding with everything gone after ~7 days of not opening the app on a Samsung phone — no
  // force-stop, no corruption event, just inactivity. That doesn't match the mirror fix's failure
  // mode (IndexedDB corrupts on an unclean shutdown; localStorage, a separate backing store,
  // survives) — it matches storage EVICTION, which clears an origin's storage wholesale (IDB *and*
  // localStorage together, so the mirror can't help) when the browser/OS decides an unused site's
  // data isn't worth keeping. `persist()` is the one browser-level defense against exactly that,
  // and this app already calls it — but the call result was previously discarded (`catch(_){}`
  // below, and no success/failure branch at all), so a denied grant was completely invisible. A
  // user whose grant failed had zero warning that her data was one quiet week away from eviction.
  // This can't retroactively fix a device that's already been denied — Chrome bases the grant on
  // site-engagement heuristics this app can't force — but it at least tells her, so she can export
  // a real backup instead of finding out the way this report did.
  const[storagePersistDenied,setStoragePersistDenied]=useState(false);
  // Session-scoped dismissal for the banner above (2026-08-23). Deliberately NOT persisted: the
  // eviction risk doesn't go away because she tapped ×, so it should return next launch — see the
  // banner's own comment for why it is dismissible at all.
  const[persistWarnDismissed,setPersistWarnDismissed]=useState(false);

  // Mirror of all persisted state — updated on every render AND immediately inside saveAll.
  // Lets saveAll always read fresh values even when called multiple times between React flushes,
  // eliminating the stale-closure data loss that would occur if a second rapid save used an
  // outdated closure snapshot for fields it didn't explicitly pass.
  const savedStateRef=useRef({});
  // NOTE: this line was
  // missing `contraceptionHistory` — since it rebuilds the whole ref object from scratch every
  // render (not a merge), that meant `cur.contraceptionHistory` reset to undefined after any render
  // that followed a saveAll() call touching some OTHER field, clobbering saveAll's own internal
  // ref write moments later. Fixed alongside this edit since it's the same line.
  savedStateRef.current={days,theme,onboarded,calSystem,locale,notifSettings,trackingGoal,cycleStage,perimenopauseFlag,profile,postpartumSince,postpartumBreastfeeding,postpartumHistory,pregnantSince,pregnancyHistory,contraception,contraceptionHistory,emergencyContraception,missedContraceptionDose,lock,deleted,lastExport,lastOpenedAt,doctorVisits,reportInclude,enabledSymptoms,drspEnabled,games,notifRead,profileName,tests,doctors,defaultDoctorsSeeded,visitRecords,mrsAssessments,breastChecks,screeningResults,seenTours,enabledTabs,fertileNoteDismissedFor,noteDismissedFor};
  // `locale` above is the one on SCREEN; what saveAll must store is what she CHOSE, which leads it
  // while a bundle loads (localeTargetRef). Equal at every other moment.
  savedStateRef.current.locale=localeTargetRef.current;

  useEffect(()=>{(async()=>{
    const d=await store.get();
    if(d){
      // Schema-migration gate for LIVE data, not just imported backup files. Previously
      // migrateBackup/SCHEMA_VERSION only ran on file import — an already-open tab (or a tab
      // opened right after a schema-changing deploy silently took over via the SW's
      // skipWaiting/clients.claim) would load old-shaped `days` straight into sanitizeDays with
      // no migration step at all. Stamping schemaVersion on every save (see saveAll below) means
      // this check is a cheap no-op once a user is on the current version, and only does real
      // work right after a version bump.
      let rawDays=d.days||{}, rawDeleted=d.deleted||{};
      const storedVersion=typeof d.schemaVersion==='number'?d.schemaVersion:undefined;
      if(storedVersion===undefined||storedVersion<SCHEMA_VERSION){
        const migrated=migrateBackup({days:rawDays,deleted:rawDeleted,schemaVersion:storedVersion});
        rawDays=migrated.days; rawDeleted=migrated.deleted;
      }
      setDays(sanitizeDays(rawDays));
      setTheme(d.theme||'dark');
      setOnboarded(d.onboarded!==false);
      setSeenTours(d.seenTours&&typeof d.seenTours==='object'?d.seenTours:{});
      setFertileNoteDismissedFor(typeof d.fertileNoteDismissedFor==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.fertileNoteDismissedFor)?d.fertileNoteDismissedFor:null);
      setNoteDismissedFor(sanitizeNoteDismissals(d.noteDismissedFor));
      setCalSystem(d.calSystem||'jalali');
      // Awaited, unlike every other setter in this effect: the stored locale's bundle has to be in
      // memory before the first render, or a returning English user sees Persian until the fetch
      // lands. `ready` is still false at this point, so nothing is on screen to flicker.
      // `ensureContent` rides alongside from 2026-09-13: the per-locale guide/self-check/quote
      // prose went lazy the same day and resolves through the SAME synchronous fallback, so a
      // returning Arabic user would otherwise read a Persian daily quote on her first feed.
      // Both are TOTAL — they resolve `false` rather than rejecting — so a failed chunk fetch
      // paints Persian instead of taking the screen down.
      await Promise.all([ensureBundle(d.locale||'fa'), ensureContent(d.locale||'fa')]);
      setAppLocale(d.locale||'fa');
      if(d.notifSettings) setNotifSettings({period:true,pms:false,ovulation:false,dailyLog:false,doctorVisit:true,dailyQuote:false,backupNudge:true,hideContent:true,pushRelay:true,staleAppWarning:true,coOccurrence:true,habitNudge:false,breastCheck:false,breastCheckSince:null, ...d.notifSettings}); // merge so new toggles get their own sensible default for existing users (backupNudge opt-out on, dailyQuote opt-in off, hideContent opt-out on, pushRelay opt-out on as of 2026-08-06+1, staleAppWarning opt-out ON as of 2026-08-22 — see lock-screen content-exposure note in AGENTS.md and the push-relay default-flip note above; habitNudge opt-in OFF as of 2026-09-21, Digital Twin plan Section 6 — a discretionary nudge, same posture as dailyQuote)
      if(d.trackingGoal) setTrackingGoal(d.trackingGoal); // <-- Moved here, where 'd' actually exists!
      if(d.cycleStage) setCycleStage(d.cycleStage);
      if(d.perimenopauseFlag===true) setPerimenopauseFlag(true);
      // profile: always sanitized on load (like contraceptionHistory below, unlike the unsanitized
      // sibling fields) — sanitizeProfile IS the migration function for older profile versions, so
      // skipping it here would leave a v1 object unmigrated in a future build.
      if(d.profile) setProfile(sanitizeProfile(d.profile));
      if(d.postpartumSince) setPostpartumSince(d.postpartumSince);
      if(d.postpartumBreastfeeding===true) setPostpartumBreastfeeding(true);
      // postpartumHistory (added 2026-08-09): sanitized on load, same reasoning as
      // contraceptionHistory just below — its entries feed rawIntervals's exclusion loop directly.
      if(d.postpartumHistory) setPostpartumHistory(sanitizePostpartumHistory(d.postpartumHistory));
      if(d.pregnantSince) setPregnantSince(d.pregnantSince);
      if(d.pregnancyHistory) setPregnancyHistory(sanitizePregnancyHistory(d.pregnancyHistory));
      if(d.contraception) setContraception(d.contraception);
      // contraceptionHistory (added 2026-08-06): sanitized on load, unlike its sibling fields above
      // — those are unsanitized on the LOCAL on-device load path by longstanding (if inconsistent)
      // convention, but this array has no such precedent to match, and it's also the one field of
      // this group whose entries feed directly into rawIntervals's exclusion loop, where a malformed
      // entry could silently misclassify real cycle history rather than just showing wrong.
      if(d.contraceptionHistory) setContraceptionHistory(sanitizeContraceptionHistory(d.contraceptionHistory));
      if(d.emergencyContraception) setEmergencyContraception(d.emergencyContraception);
      if(d.missedContraceptionDose) setMissedContraceptionDose(d.missedContraceptionDose);
      if(d.lock) setLock(d.lock);
      setDeleted(sanitizeDeleted(rawDeleted));
      if(d.lastExport) setLastExport(d.lastExport);
      if(d.lastOpenedAt) setLastOpenedAt(d.lastOpenedAt);
      if(d.doctorVisits) setDoctorVisits(sanitizeVisits(d.doctorVisits));
      if(d.reportInclude) setReportInclude(sanitizeReportInclude(d.reportInclude));
      if('enabledSymptoms' in d) setEnabledSymptoms(sanitizeEnabledSymptoms(d.enabledSymptoms));
      if(d.drspEnabled===true) setDrspEnabled(true);
      // Screening joined DEFAULT_ENABLED_TABS 2026-11-19. saveAll writes enabledTabs on every
      // save, so every existing install stored the old default ['games'] and would never see it.
      // Promote exactly that stored value ONCE. The flag rides in seenTours (persisted, reset on wipe),
      // so turning Screening off afterwards sticks.
      const storedTabs=sanitizeEnabledTabs(d.enabledTabs); // unconditional: absent must resolve to the default, not stay stale
      const screeningPromoted=!!(d.seenTours&&d.seenTours.screeningTabDefault);
      const promoteScreening=!screeningPromoted&&storedTabs.length===1&&storedTabs[0]==='games';
      setEnabledTabs(promoteScreening?[...DEFAULT_ENABLED_TABS]:storedTabs);
      if(!screeningPromoted) setSeenTours(s=>({...s,screeningTabDefault:true}));
      if(d.games) setGames(sanitizeGames(d.games));
      if(d.notifRead) setNotifRead(sanitizeNotifRead(d.notifRead)); // also prunes >7-day-old history on every load
      if(d.profileName) setProfileNameState(sanitizeProfileName(d.profileName));
      if(d.tests) setTests(sanitizeTests(d.tests));
      let docList = Array.isArray(d.doctors) ? sanitizeDoctors(d.doctors) : [];
      let docsSeeded = d.defaultDoctorsSeeded === true;
      // Through getDefaultDoctors rather than comparing the locale here, so the region-subtag
      // handling lives in ONE place — a second copy of the rule is a second place for it to drift.
      const suggested = getDefaultDoctors(d.locale || 'fa');
      if (suggested.length > 0 && !docsSeeded) {
        const existingNames = new Set(docList.map(doc => doc.name.trim()));
        const toAdd = suggested.filter(doc => !existingNames.has(doc.name.trim()));
        docList = [...docList, ...toAdd];
        docsSeeded = true;
      }
      setDoctors(docList);
      setDefaultDoctorsSeeded(docsSeeded);
      if(d.visitRecords) setVisitRecords(sanitizeVisitRecords(d.visitRecords));
      if(d.mrsAssessments) setMrsAssessments(sanitizeMrsAssessments(d.mrsAssessments));
      if(d.breastChecks) setBreastChecks(sanitizeBreastChecks(d.breastChecks));
      if(d.screeningResults) setScreeningResults(sanitizeScreeningResults(d.screeningResults));
    } else {
      setOnboarded(false);
      // Fresh install: no stored locale to read, so this seeds on the default ('fa'). A user who
      // picks another language during onboarding keeps the list — same as one who switches later —
      // because `defaultDoctorsSeeded` makes seeding a once-ever event rather than a standing rule,
      // and silently deleting records she can see is worse than leaving ones she can delete herself.
      setDoctors(getDefaultDoctors('fa'));
      setDefaultDoctorsSeeded(true);
    }
    // Storage durability: ask the browser not to evict our data (best-effort, once).
    // NOTE: this guards against EVICTION only. It does NOT protect against Chromium destroying a
    // corrupted IndexedDB store outright — which is the actual failure mode seen on Samsung
    // devices. The localStorage mirror in storage.js is what covers that case; don't mistake this
    // line for the fix. See the "Why a mirror exists" block in storage.js.
    try{
      if(navigator.storage&&navigator.storage.persist){
        const already=await navigator.storage.persisted();
        const granted=already||await navigator.storage.persist();
        if(!granted) setStoragePersistDenied(true);
      }
    }catch {}
    // IndexedDB may have failed open/read above, silently dropping us onto storage.js's in-memory
    // fallback — everything still *looks* like it's saving for the rest of this tab's life, then
    // vanishes on close/reload. Surface it instead of letting it stay silent.
    if(store.usingFallback) setStorageDegraded(true);
    // The vault was wiped and we served this session from the mirror instead. Data is intact, so
    // this is informational rather than an error — but it's the user's cue to export a backup,
    // because the next wipe could catch the mirror too.
    if(store.recovered) setStorageRecovered(true);
    else if(store.wasWiped) setStorageWiped(true);
    // Mirror health. The reactive half (a write has already failed) is free to read; the
    // predictive half costs one async call, done here at boot rather than per-write because the
    // pressure it measures builds over weeks. A null result means "couldn't tell" — older Android
    // WebViews have no estimate() — and must never be read as healthy, hence the explicit .tight.
    if(store.mirrorDegraded) setStorageAtRisk(true);
    else { try{ const p=await storagePressure(); if(p&&p.tight) setStorageAtRisk(true); }catch {} }
    setReady(true);
  })();},[]);

  // Seed initial history entry so the very first back-press has somewhere to pop to, and consume a
  // deep link if the app was opened from one (sw.js's notificationclick, cold-start path).
  //
  // TWO fixes here, 2026-09-12, both to the same six lines:
  //
  // 1. THE QUERY IS STRIPPED. `replaceState(state, '')` takes no URL argument, so the old version
  //    left `?tab=data&row=backup` in `location.search` for the life of the tab — every subsequent
  //    reload re-read it and re-opened the Data tab. Tap the backup notification once and the app
  //    opened on Data from then on. Passing `location.pathname` as the third argument rewrites the
  //    URL as well as the state, so the link is consumed exactly once.
  // 2. THE TAB IS VALIDATED. `setTab(params.get('tab'))` accepted any string, and every one of the
  //    nineteen render guards in this file is a `tab==='…'` equality test — so an unrecognised
  //    value rendered NOTHING, a blank screen with a nav bar. AGENTS.md's own words: "a blank or
  //    crashed screen is worse than an ugly one." KNOWN_TAB_IDS is built from the engine's own two
  //    lists plus the four header/sub-page ids that have no nav button, so it cannot drift from
  //    what this file actually renders the way a hand-written literal would.
  useEffect(()=>{
    try {
      const params = new URLSearchParams(window.location.search);
      const rawTab = params.get('tab');
      const targetTab = KNOWN_TAB_IDS.includes(rawTab) ? rawTab : null;
      const targetRow = params.get('row');
      if (targetTab) {
        setTab(targetTab);
        window.history.replaceState({tab: targetTab}, '', window.location.pathname);
      } else {
        // Covers both "no deep link" and "a deep link naming a tab this build cannot render" —
        // the second lands on Calendar rather than on nothing, and still strips the bad query.
        window.history.replaceState({tab:'calendar'},'', rawTab ? window.location.pathname : undefined);
      }
      if (targetRow) setPendingDataRow(targetRow);
    } catch {
      window.history.replaceState({tab:'calendar'},'');
    }
  },[]);
  // The open sub-pages, ordered child-most first, refreshed every render so the single popstate
  // listener below always sees current values without re-subscribing. A back-press closes the
  // topmost open sub-page (the one whose history entry is on top); only when none is open does the
  // gesture fall through to restoring the tab. Order matters: MRS/postpartum/symptom can be layered
  // ON TOP of «پروفایل من», so they must be closed before it.
  const subPagesRef=useRef(null);
  subPagesRef.current=[
    // First: the wiki page can open ON TOP of «پروفایل من» (the missed-dose link), never under it.
    ['wiki',!!wikiTarget,setWikiTarget],
    ['mrs',showMrsSettings,setShowMrsSettings],
    ['privacy',showPrivacy,setShowPrivacy],
    ['report',showReport,setShowReport],
    ['profile',showProfileSettings,setShowProfileSettings],
    ['fullAnalysis',showFullAnalysis,setShowFullAnalysis],
  ];
  // Android back button: popstate fires when the user presses back. Close the topmost open
  // sub-page first (consuming the entry openSubPage pushed); otherwise restore the tab.
  useEffect(()=>{
    const onPop=(e)=>{
      const open=(subPagesRef.current||[]).find(p=>p[1]);
      if(open){ open[2](false); return; }
      setTab((e.state&&e.state.tab)||'calendar');
    };
    window.addEventListener('popstate',onPop);
    return()=>window.removeEventListener('popstate',onPop);
  },[]);

  // THREE surfaces carry a theme colour and they must not drift apart again:
  //   1. index.html's static <meta name="theme-color"> — what paints before any JS runs
  //   2. public/manifest.json's "theme_color"/"background_color" — what Android uses for the
  //      installed app's chrome and OS-generated splash; a manifest has ONE value and cannot be
  //      theme-aware, so it tracks the DARK value because the app ships dark-by-default
  //      (<html data-theme="dark">)
  //   3. this effect, which overrides (1) at runtime whenever the user flips theme
  // 2026-08-18: (1) and (2) were reconciled to #1B1B19 but this line still forced #111110 back on
  // mount, so the reconciliation was undone by the app itself a few milliseconds after first paint.
  // The dark value here MUST equal index.html's meta and the manifest's theme_color. Light mode
  // legitimately differs at runtime (the meta tag is allowed to change; the manifest is not).
  // 2026-09-27: both values now equal the page's own --bg (dark --ink #141414, light --paper
  // #FFFFFF). The old #1B1B19/#F5F3EF were left over from the Earth & Stone palette, so on
  // Android the installed app's status bar was a visibly different strip above the page and the
  // app did not look full-screen. If --paper or --ink changes, change these three with it.
  // THE PAIRED WRITE. format.js's setLocale() is module state, not React state, so calling it
  // alone changes what the next render WOULD produce and schedules no render — every number and
  // string already on screen keeps the old language until something unrelated re-renders. That is
  // exactly the `profile`/`setProfile` failure AGENTS.md records ("it saves correctly and the UI
  // never updates until the next app load"), and it is why this is one function rather than two
  // calls at each site: a half-write is not expressible. `test/locale-wiring.test.js` reads this
  // file and fails if setLocaleState is ever called from anywhere else.
  //
  // ⚠️ ASYNC since 2026-09-12, and the paired write is still atomic: locale bundles are fetched on
  // demand now (i18n.js's BUNDLE_LOADERS), so switching before the bundle is in memory would paint
  // one frame of Persian into an English interface. `ensureBundle` is TOTAL — it resolves `false`
  // rather than rejecting when the chunk cannot be fetched — so the write happens either way and a
  // locale whose chunk failed renders Persian text, the same degradation a missing key already
  // produces. The two writes stay inside the one `.then`, so a half-write is still not expressible.
  //
  // ⚠️ And the async window is where two bugs lived until 2026-12-13 (test/locale-save-race.test.js):
  // a re-render in it rebuilt savedStateRef from the OLD `locale`, so the next saveAll for any other
  // field stored the old language back; and two picks could land out of order, leaving the screen
  // on the first while storage held the second. `localeTargetRef` is written HERE, synchronously,
  // and the .then applies its pair only while `next` is still the latest choice.
  const setAppLocale=useCallback((next)=>{ localeTargetRef.current=next; Promise.all([ensureBundle(next), ensureContent(next)]).then(()=>{ if(localeTargetRef.current!==next) return; setLocale(next); setLocaleState(next); }); },[]);

  // lang/dir follow the locale. `dir` is the consequential half: fa and ar are RTL, en is LTR, and
  // the whole stylesheet is written with logical properties precisely so this one attribute can
  // flip the layout. Kept beside the theme effect because both are the same kind of thing — a
  // document-level attribute mirroring a display preference.
  useEffect(()=>{
    const el=document.documentElement;
    el.setAttribute('lang',locale);
    el.setAttribute('dir',getDirection(locale));
  },[locale]);

  useEffect(()=>{
    document.documentElement.setAttribute('data-theme',theme);
    const m=document.querySelector('meta[name=theme-color]');
    if(m)m.setAttribute('content',theme==='dark'?'#141414':'#FFFFFF');
  },[theme]);

  // ping(msg) confirms (✓); ping(msg, TOAST_ERROR) reports a failure or refusal (⚠, role=alert).
  const ping=useCallback((msg,tone)=>{setToast({msg,tone});clearTimeout(ping._t);ping._t=setTimeout(()=>setToast(null),3200);},[]);

  const saveAll=useCallback(async({days:nd,theme:nt,onboarded:no,calSystem:nc,locale:nloc,notifSettings:nn,trackingGoal:ntg,cycleStage:ncs,perimenopauseFlag:npmf,profile:nprof,postpartumSince:npps,postpartumBreastfeeding:nppb,postpartumHistory:npph,pregnantSince:nprs,pregnancyHistory:nprh,contraception:ncontra,contraceptionHistory:nch,emergencyContraception:nec,missedContraceptionDose:nmcd,lock:nl,deleted:nde,lastExport:nle,lastOpenedAt:nloa,doctorVisits:ndv,reportInclude:nri,enabledSymptoms:nes,drspEnabled:ndsp,games:ng,notifRead:nnr,profileName:npn,tests:nts,doctors:ndoc,defaultDoctorsSeeded:ndds,visitRecords:nvr,mrsAssessments:nmrs,breastChecks:nbc,screeningResults:nsr,seenTours:nst,enabledTabs:net,fertileNoteDismissedFor:nfnd,noteDismissedFor:nndf})=>{
    // Read missing fields from the ref (always current — updated each render AND after each saveAll).
    const cur=savedStateRef.current;
    let DOC=ndoc!==undefined?ndoc:cur.doctors,DDS=ndds!==undefined?ndds:cur.defaultDoctorsSeeded;
    // Seed the suggested-doctor list on the FIRST switch to Persian, and do it HERE — above the
    // savedStateRef write below, beside the declarations it reassigns.
    //
    // ⚠️ It used to sit forty lines further down, after the ref write and next to the setState
    // calls, which broke the invariant the ref write's own comment states: the ref captured the
    // pre-seed values (doctors: [], defaultDoctorsSeeded: false) while store.set wrote the seeded
    // ones, so until React committed the re-render the ref and storage disagreed. A second saveAll
    // landing in that window reads `cur.doctors` — empty — writes the empty list back, and re-arms
    // DDS, so a suggested doctor she had deleted could reappear on her next language change.
    // The setState calls stay below with the others; only the resolution moves.
    //
    // ⚠️ And it must stay BELOW the `const … LOC=…` line that follows, not above it (fixed
    // 2026-09-24). Until then these two lines read `LOC` one statement before its declaration —
    // a temporal-dead-zone ReferenceError whenever the short-circuit reached it (a language switch
    // with no doctors and nothing seeded yet: every non-Persian user after «حذف همه داده‌هام», and
    // every one who installed before seeding existed). saveAll rejected before setAppLocale or
    // store.set, so the language picker silently did nothing, and the seeding this block exists
    // for could never run. `no-use-before-define` in .oxlintrc.json now fails lint on the pattern.
    const D=nd??cur.days,T=nt??cur.theme,O=no!=null?no:cur.onboarded,C=nc??cur.calSystem,LOC=nloc??cur.locale,N=nn??cur.notifSettings,G=ntg??cur.trackingGoal,CS=ncs!==undefined?ncs:cur.cycleStage,PMF=npmf!==undefined?npmf:cur.perimenopauseFlag,PROF=nprof!==undefined?nprof:cur.profile,PPS=npps!==undefined?npps:cur.postpartumSince,PPB=nppb!==undefined?nppb:cur.postpartumBreastfeeding,PPH=npph!==undefined?npph:cur.postpartumHistory,PRS=nprs!==undefined?nprs:cur.pregnantSince,PRH=nprh!==undefined?nprh:cur.pregnancyHistory,CONTRA=ncontra!==undefined?ncontra:cur.contraception,CH=nch!==undefined?nch:cur.contraceptionHistory,EC=nec!==undefined?nec:cur.emergencyContraception,MCD=nmcd!==undefined?nmcd:cur.missedContraceptionDose,L=nl!==undefined?nl:cur.lock,DEL=nde!==undefined?nde:cur.deleted,LE=nle!==undefined?nle:cur.lastExport,LOA=nloa!==undefined?nloa:cur.lastOpenedAt,DV=ndv!==undefined?ndv:cur.doctorVisits,RI=nri!==undefined?nri:cur.reportInclude,ES=nes!==undefined?nes:cur.enabledSymptoms,DSP=ndsp!==undefined?ndsp:cur.drspEnabled,GM=ng!==undefined?ng:cur.games,NR=nnr!==undefined?nnr:cur.notifRead,PN=npn!==undefined?npn:cur.profileName,TS=nts!==undefined?nts:cur.tests,VR=nvr!==undefined?nvr:cur.visitRecords,MRS=nmrs!==undefined?nmrs:cur.mrsAssessments,BC=nbc!==undefined?nbc:cur.breastChecks,SR=nsr!==undefined?sanitizeScreeningResults(nsr):cur.screeningResults,ST=nst!==undefined?nst:cur.seenTours,ET=net!==undefined?sanitizeEnabledTabs(net):cur.enabledTabs,FND=nfnd!==undefined?nfnd:cur.fertileNoteDismissedFor,NDF=nndf!==undefined?nndf:cur.noteDismissedFor;
    const seedSuggestedDoctors = nloc!==undefined && DOC.length===0 && !DDS && getDefaultDoctors(LOC).length>0;
    if(seedSuggestedDoctors){ DOC=getDefaultDoctors(LOC); DDS=true; }
    // Update the ref immediately so a second saveAll call before the next React render sees
    // the already-resolved values, not stale closure state from the previous snapshot.
    savedStateRef.current={days:D,theme:T,onboarded:O,calSystem:C,locale:LOC,notifSettings:N,trackingGoal:G,cycleStage:CS,perimenopauseFlag:PMF,profile:PROF,postpartumSince:PPS,postpartumBreastfeeding:PPB,postpartumHistory:PPH,pregnantSince:PRS,pregnancyHistory:PRH,contraception:CONTRA,contraceptionHistory:CH,emergencyContraception:EC,missedContraceptionDose:MCD,lock:L,deleted:DEL,lastExport:LE,lastOpenedAt:LOA,doctorVisits:DV,reportInclude:RI,enabledSymptoms:ES,drspEnabled:DSP,games:GM,notifRead:NR,profileName:PN,tests:TS,doctors:DOC,defaultDoctorsSeeded:DDS,visitRecords:VR,mrsAssessments:MRS,breastChecks:BC,screeningResults:SR,seenTours:ST,enabledTabs:ET,fertileNoteDismissedFor:FND,noteDismissedFor:NDF};
    if(nd!==undefined)setDays(D);
    if(nt!==undefined)setTheme(T);
    if(no!=null)setOnboarded(O);
    if(nc!==undefined)setCalSystem(C);
    if(nloc!==undefined)setAppLocale(LOC);
    if(seedSuggestedDoctors){ setDoctors(DOC); setDefaultDoctorsSeeded(DDS); }
    if(nn!==undefined)setNotifSettings(N);
    if(ntg!==undefined)setTrackingGoal(G);
    if(ncs!==undefined)setCycleStage(CS);
    if(npmf!==undefined)setPerimenopauseFlag(PMF);
    if(nprof!==undefined)setProfile(PROF);
    if(npps!==undefined)setPostpartumSince(PPS);
    if(nppb!==undefined)setPostpartumBreastfeeding(PPB);
    if(npph!==undefined)setPostpartumHistory(PPH);
    if(nprs!==undefined)setPregnantSince(PRS);
    if(nprh!==undefined)setPregnancyHistory(PRH);
    if(ncontra!==undefined)setContraception(CONTRA);
    if(nch!==undefined)setContraceptionHistory(CH);
    if(nec!==undefined)setEmergencyContraception(EC);
    if(nmcd!==undefined)setMissedContraceptionDose(MCD);
    if(nl!==undefined)setLock(L);
    if(nde!==undefined)setDeleted(DEL);
    if(nle!==undefined)setLastExport(LE);
    if(nloa!==undefined)setLastOpenedAt(LOA);
    if(ndv!==undefined)setDoctorVisits(DV);
    if(nri!==undefined)setReportInclude(RI);
    if(nes!==undefined)setEnabledSymptoms(ES);
    if(ndsp!==undefined)setDrspEnabled(DSP);
    if(ng!==undefined)setGames(GM);
    if(nnr!==undefined)setNotifRead(NR);
    if(npn!==undefined)setProfileNameState(PN);
    if(nts!==undefined)setTests(TS);
    if(ndoc!==undefined)setDoctors(DOC);
    if(ndds!==undefined)setDefaultDoctorsSeeded(DDS);
    if(nvr!==undefined)setVisitRecords(VR);
    if(nmrs!==undefined)setMrsAssessments(MRS);
    if(nbc!==undefined)setBreastChecks(BC);
    if(nsr!==undefined)setScreeningResults(SR);
    if(nst!==undefined)setSeenTours(ST);
    if(net!==undefined)setEnabledTabs(ET);
    if(nfnd!==undefined)setFertileNoteDismissedFor(FND);
    if(nndf!==undefined)setNoteDismissedFor(NDF);
    // Stamp the current schema version on every save so the load-time migration check above is a
    // cheap no-op for users already on this version, and only does real migration work the first
    // load after a future schema bump.
    await store.set({days:D,theme:T,onboarded:O,calSystem:C,locale:LOC,notifSettings:N,trackingGoal:G,cycleStage:CS,perimenopauseFlag:PMF,profile:PROF,postpartumSince:PPS,postpartumBreastfeeding:PPB,postpartumHistory:PPH,pregnantSince:PRS,pregnancyHistory:PRH,contraception:CONTRA,contraceptionHistory:CH,emergencyContraception:EC,missedContraceptionDose:MCD,lock:L,deleted:DEL,lastExport:LE,lastOpenedAt:LOA,doctorVisits:DV,reportInclude:RI,enabledSymptoms:ES,drspEnabled:DSP,games:GM,notifRead:NR,profileName:PN,tests:TS,doctors:DOC,defaultDoctorsSeeded:DDS,visitRecords:VR,mrsAssessments:MRS,breastChecks:BC,screeningResults:SR,seenTours:ST,enabledTabs:ET,fertileNoteDismissedFor:FND,noteDismissedFor:NDF,schemaVersion:SCHEMA_VERSION});
    if(store.usingFallback) setStorageDegraded(true); // React bails out (no re-render) if already true
    if(store.mirrorDegraded) setStorageAtRisk(true);   // same: cheap to re-set, no-op once true
  },[]);

  const saveDays=useCallback(nd=>saveAll({days:nd}),[saveAll]);

  // Full device wipe, behind DataTab's «حذف همه داده‌هام». Lives here, not in DataTab, because
  // clearing storage alone is NOT enough: saveAll persists from savedStateRef, so any user action
  // after a storage-only clear re-persists the PIN hash, doctor visits, notification settings and
  // symptom selection straight back into both IndexedDB and the localStorage mirror. That was a
  // real bug (confirmed empirically 2026-07-25) — the button promised «برگشتی نیست» while leaving
  // recoverable state behind. Resetting React state and the ref alongside the clear is what makes
  // the promise true.
  //
  // What goes: every field derived from what the user logged or configured about herself — days,
  // deleted-tombstones, doctor visits, export timestamp, notification read-history, cycle stage,
  // report-field choices, symptom-catalog selection, games settings, notification settings, and
  // `lock`. The PIN is deliberately included: `lock` also carries the decoy hash, and under this
  // app's coercion threat model a wiped app that still demands a PIN is itself evidence that there
  // was something worth hiding. A wipe should look like a fresh install, because that is the point.
  //
  // What stays: `theme`, `calSystem` and `locale` — display preferences that reveal nothing, and
  // resetting them would flash the UI to a different appearance mid-wipe. `locale` especially:
  // a wipe that silently reverts the interface to Persian in front of whoever prompted it is a
  // louder signal than anything it erased.
  const wipeAll=useCallback(async()=>{
    // Refused under decoy (2026-09-25) — the row is absent there too; see DataTab's wipe row. The
    // refusal lives HERE, not only in the render branch, and reads decoyRef (declared further down,
    // read at call time) rather than a captured isDecoy, for the reasons deleteDays gives.
    if(decoyRef.current) return false;
    const keep={theme:savedStateRef.current.theme, calSystem:savedStateRef.current.calSystem, locale:savedStateRef.current.locale};
    // lastOpenedAt: kept at "now", not reset to 0 — she is demonstrably using the app right now
    // (that's what triggered this wipe), and zeroing it would make the very next background check
    // treat her as having been silent since the epoch. lastExport DOES reset to 0 above/below —
    // different field, different meaning (whether a backup file exists, not whether she's active).
    const fresh={days:{},deleted:{},doctorVisits:[],lastExport:0,lastOpenedAt:Date.now(),notifRead:{},cycleStage:null,perimenopauseFlag:false,profile:null,postpartumSince:null,postpartumBreastfeeding:false,postpartumHistory:[],pregnantSince:null,pregnancyHistory:[],contraception:null,contraceptionHistory:[],emergencyContraception:null,missedContraceptionDose:null,lock:null,
      trackingGoal:'track',reportInclude:{sex:false},enabledSymptoms:null,drspEnabled:false,games:DEFAULT_GAMES,
      notifSettings:{period:true,pms:false,ovulation:false,dailyLog:false,doctorVisit:true,dailyQuote:false,backupNudge:true,hideContent:true,pushRelay:true,staleAppWarning:true,coOccurrence:true,habitNudge:false,breastCheck:false,breastCheckSince:null},
      profileName:'',tests:[],doctors:getDefaultDoctors(keep.locale),defaultDoctorsSeeded:getDefaultDoctors(keep.locale).length>0,visitRecords:[],mrsAssessments:[],breastChecks:[],screeningResults:[],enabledTabs:[...DEFAULT_ENABLED_TABS],
      onboarded:false,seenTours:{},fertileNoteDismissedFor:null,noteDismissedFor:{}, ...keep};
    // Update the ref BEFORE the awaits below, so a save racing this wipe writes the emptied
    // profile rather than the old one.
    savedStateRef.current=fresh;
    setDays({});setDeleted({});setDoctorVisits([]);setLastExport(0);setLastOpenedAt(fresh.lastOpenedAt);setNotifRead({});
    setCycleStage(null);setPerimenopauseFlag(false);setProfile(null);setPostpartumSince(null);setPostpartumBreastfeeding(false);setPostpartumHistory([]);setPregnantSince(null);setPregnancyHistory([]);setContraception(null);setContraceptionHistory([]);setEmergencyContraception(null);setMissedContraceptionDose(null);setLock(null);setTrackingGoal('track');setReportInclude({sex:false});
    setEnabledSymptoms(null);setDrspEnabled(false);setGames(DEFAULT_GAMES);setNotifSettings(fresh.notifSettings);
    // Tests/doctors/visit-records: their METADATA (attachment name/mime/size/addedAt, plus a
    // base64 dataUrl for any attachment predating the 2026-09-06 OPFS move) lives under storage.js's
    // 'attachments' key in the SAME IndexedDB object store as 'profile', so store.clear() below
    // wipes that part. The BINARY content of an OPFS-backed attachment does NOT live there — OPFS
    // is a third storage substrate outside IndexedDB's reach, and store.clear() alone would leave a
    // readable lab-result photo behind. wipeAttachmentFiles() (below) closes that.
    setProfileNameState('');setTests([]);setDoctors(fresh.doctors);setDefaultDoctorsSeeded(fresh.defaultDoctorsSeeded);setVisitRecords([]);setMrsAssessments([]);setBreastChecks([]);setScreeningResults([]);
    setSeenTours({});setVisitTicks({});setFertileNoteDismissedFor(null);setNoteDismissedFor({});setEnabledTabs([...DEFAULT_ENABLED_TABS]);setIsDecoy(false);setUnlocked(false);
    // Back to onboarding: with `lock` gone there is nothing to unlock, and a fresh-install state is
    // both the honest result of "delete everything" and the safest thing for a coerced user to be
    // looking at. Set last so the UI doesn't swap out from under the state resets above.
    setOnboarded(false);
    // Let any in-flight save land first, otherwise it could commit after the clear and resurrect
    // the profile — the exact failure this function exists to prevent.
    await store.waitForPendingWrites();
    await store.clear().catch(()=>{});
    // Push-relay subscription (added 2026-08-06) lives outside this profile object entirely — a
    // browser PushManager subscription plus a matching record on the Cloudflare Worker — so
    // resetting notifSettings.pushRelay to false above does NOT actually remove it. Same bar as
    // storage.js's mirror-clearing comment: "delete all my data" leaving a live registration
    // behind (even one carrying no health data) would be a real inconsistency between what was
    // asked for and what happened, not a cosmetic gap. Best-effort — a wipe must still complete
    // even if the relay is unreachable right now.
    unsubscribeFromPushRelay().catch(()=>{});
    clearPinTries(); // the lock is gone, so its wrong-try count must not outlive it (src/pinDelay.js)
    // OPFS attachment binaries (moved here 2026-09-06 — see attachments.js's header comment and
    // this function's own comment above the tests/doctors resets). Best-effort, like the relay
    // unsubscribe: a wipe must still complete even if OPFS is unavailable/absent.
    wipeAttachmentFiles().catch(()=>{});
  },[]);
  // Stamp lastOpenedAt once per real app open, backing the staleAppWarning notification
  // (notifications.js). Deliberately a SEPARATE effect from the initial load effect above, not
  // folded into it: this saveAll() call reads savedStateRef.current, which only reflects the
  // just-loaded real state once a render has happened AFTER the load effect's setState calls
  // landed. Firing it from inside the load effect itself would read the pre-load default ref
  // (days:{}, etc.) and risk writing those stale defaults back over real data on the very save that
  // was supposed to be harmless — the same class of race this file's other ref-timing comments
  // warn about. Runs once per `ready` transition (mount → loaded), not on every render.
  //
  // TWO BUGS FIXED 2026-08-23, both reported as "the stale-app warning always shows on Android":
  //
  // 1. **`setLastOpenedAt` was missing.** This is row 4 of AGENTS.md's own five-place table, and it
  //    failed exactly as that row predicts, twice over. The heartbeat reads `notifRef.current`,
  //    which is built from REACT STATE — so for the whole session the notification check kept
  //    seeing the PREVIOUS open's timestamp, i.e. the very "you haven't opened this in N days"
  //    value that was true one second before she opened it. Worse, the render-scope
  //    `savedStateRef.current={...}` line rebuilds from that same stale state, so the next
  //    `saveAll()` for ANY other field (logging a day, changing a setting) wrote the ancient
  //    timestamp straight back over the fresh one on disk. `lastOpenedAt` could therefore never
  //    advance past the day this shipped, and the warning fired every single day, forever.
  //
  // 2. **A long-lived WebView never re-stamps.** `ready` flips once per PROCESS, not per open. An
  //    installed app's page can stay alive for days while she opens and closes it, so a mount-only
  //    stamp under-reports every one of those opens. Re-stamped on `visibilitychange`, throttled to once an hour so ordinary tab/app
  //    switching doesn't turn a full `saveAll()` write into churn.
  useEffect(()=>{
    if(!ready) return;
    const stamp=()=>{
      const now=Date.now();
      if(now-(savedStateRef.current.lastOpenedAt||0) < 3600000) return; // throttle: ≤1 write/hour
      setLastOpenedAt(now);      // ← without this the value below is clobbered back on the next save
      saveAll({lastOpenedAt:now});
    };
    setLastOpenedAt(Date.now());
    saveAll({lastOpenedAt:Date.now()}); // the open itself always stamps, unthrottled
    const onVis=()=>{ if(document.visibilityState==='visible') stamp(); };
    document.addEventListener('visibilitychange',onVis);
    return ()=>document.removeEventListener('visibilitychange',onVis);
  },[ready]); // saveAll is stable ([] deps)
  const saveTheme=useCallback(nt=>saveAll({theme:nt}),[saveAll]);
  // onContraceptionSet: "using/renewing method as of today" — covers both starting a new method
  // and (for injectable specifically) logging a renewed dose, always todayISO() regardless of
  // which case it is. onContraceptionStop: the separate, explicit "I stopped" action — see
  // components.jsx's DayEditor comment for why these are deliberately not a single toggle.
  //
  // Archiving to contraceptionHistory (added 2026-08-06): this used to be a flat overwrite —
  // whatever was in `contraception` before was gone, permanently, the instant a new method was set,
  // whether or not she'd explicitly stopped the old one first (tapping a DIFFERENT method button
  // switches directly, no separate stop step required). That silently destroyed every past
  // episode's own record, which rawIntervals's post-stop exclusion needs to stay accurate over a
  // user's full history — see engine.js's contraceptionState.history comment for
  // the empirical false-positive this caused.
  //
  // Only archive when this is a genuinely NEW episode, not a same-method renewal (tapping the
  // already-active injectable button again to log a fresh dose must keep updating the SAME episode,
  // not fork a new one every renewal — that would flood history with entries that were never really
  // separate episodes). "New episode" = a different method, OR the same method restarting after an
  // explicit stop (a real gap happened in between, clinically meaningful either way). If she never
  // explicitly stopped the old one before switching, it's closed HERE, implicitly, at today's date —
  // the switch itself is the closing event, there is no earlier date to use.
  const onContraceptionSet=useCallback(method=>{
    const cur=savedStateRef.current.contraception;
    const today=todayISO();
    const patch={contraception:{method,since:today,stoppedAt:null}};
    if(cur&&cur.method){
      const sameOngoingEpisode=cur.method===method&&!cur.stoppedAt;
      if(!sameOngoingEpisode){
        const closedEpisode=cur.stoppedAt?cur:{...cur,stoppedAt:today};
        // A method set and replaced on the same day was a mis-tap, not an episode (2026-11-29):
        // archiving it would write the zero-length record engine.js's isUnusedContraceptionEpisode
        // has to ignore. Episodes that really ran are archived exactly as before.
        if(closedEpisode.stoppedAt>closedEpisode.since)
          patch.contraceptionHistory=[...(savedStateRef.current.contraceptionHistory||[]),closedEpisode];
      }
    }
    saveAll(patch);
  },[saveAll]);
  const onContraceptionStop=useCallback(()=>{
    const cur=savedStateRef.current.contraception;
    if(!cur||!cur.method) return;
    const today=todayISO();
    // Same-day stop = undo (2026-11-29). The method buttons save "as of today" in one tap, and this
    // was the only way back out of a mis-tap: a tap on «آمپول» then «متوقفش کردم» recorded an
    // injection started and stopped on one day, and the engine discarded her next three cycles as
    // post-injection recovery. No method can have run for zero days, so clear the record instead.
    if(cur.since===today && !cur.stoppedAt){ saveAll({contraception:null}); return; }
    saveAll({contraception:{...cur,stoppedAt:today}});
  },[saveAll]);
  // onContraceptionSinceChange (added 2026-11-18): the method buttons always mean "as of today",
  // so this is how she says she really started earlier. Bounds and the knock-on change to the
  // previous episode live in contraceptionDates.js. Refused under decoy: the decoy view never
  // shows the method, so it must not be able to rewrite its dates either.
  const onContraceptionSinceChange=useCallback(iso=>{
    if(decoyRef.current) return false;
    const cur=savedStateRef.current;
    const patch=contraceptionSincePatch({contraception:cur.contraception,history:cur.contraceptionHistory||[]},iso,todayISO());
    if(!patch) return false;
    saveAll(patch);
    return true;
  },[saveAll]);
  // onPostpartumClear (added 2026-08-09, mirrors onContraceptionSet's archiving above — see the
  // `postpartum.history` param comment on analyze() in engine.js): PostpartumSettings.jsx only ever
  // lets a SECOND delivery date be entered after the first is explicitly cleared ("حذف این تاریخ" —
  // there's no UI slot for two active dates at once). A flat `saveAll({postpartumSince:null})` would
  // silently destroy the ability to ever exclude that first pregnancy's own cycle-length gap from
  // rawIntervals again — the exact bug class the 2026-08-06 contraceptionHistory fix closed for
  // contraception, still open here until now. Archives the date being cleared into
  // postpartumHistory first, same "only archive if there was something to archive" guard as
  // onContraceptionSet.
  const onPostpartumClear=useCallback(()=>{
    const since=savedStateRef.current.postpartumSince;
    const patch={postpartumSince:null,postpartumBreastfeeding:false};
    if(since) patch.postpartumHistory=[...(savedStateRef.current.postpartumHistory||[]),{since}];
    saveAll(patch);
  },[saveAll]);
  // onPregnancyEnd (added 2026-09-24): every non-delivery exit from «باردارم» funnels through
  // endPregnancyPatch (profileControls.js). `explicit` is true only for the «بارداری‌ام تمام شد»
  // button. A profile still saying «باردار» is moved to the neutral reproductive stage in the SAME
  // save, so the mirror in `profile` can't disagree with pregnantSince for even one render.
  // pregnancyEndPatch reads the RAW archive from savedStateRef, never the decoy display copy — a
  // patch built on the emptied display list would overwrite her real history with one entry.
  // ProfileSettings merges it into its own life-stage save (one saveAll, not two).
  const pregnancyEndPatch=useCallback((explicit)=>{
    const cur=savedStateRef.current;
    return endPregnancyPatch({pregnantSince:cur.pregnantSince,pregnancyHistory:cur.pregnancyHistory,today:todayISO(),explicit});
  },[]);
  const onPregnancyEnd=useCallback((explicit)=>{
    const cur=savedStateRef.current;
    const patch=pregnancyEndPatch(explicit);
    if(cur.profile&&cur.profile.lifeStage==='pregnant') patch.profile={...cur.profile,lifeStage:'reproductive',lastReviewedAt:todayISO()};
    saveAll(patch);
  },[saveAll,pregnancyEndPatch]);
  // onSetGoal (added 2026-09-24): every tracking-goal change also keeps profile.conceiveSince in
  // step (withConceiveSince). It reads the RAW profile from savedStateRef and skips the profile
  // write entirely under decoy — building it from the decoy display profile would overwrite her
  // real one with DECOY_PROFILE.
  const onSetGoal=useCallback((g)=>{
    const cur=savedStateRef.current;
    const patch={trackingGoal:g};
    if(!decoyRef.current){ const prof=withConceiveSince(cur.profile,g,todayISO()); if(prof!==cur.profile) patch.profile=prof; }
    saveAll(patch);
  },[saveAll]);
  const toggleDay=useCallback((iso,patch)=>{
    const next={...savedStateRef.current.days};
    const del={...savedStateRef.current.deleted};
    if(patch===null){ haptic(8); delete next[iso]; del[iso]=Date.now(); }
    else{
      // Only default flow to 'medium' when the caller is actually starting a period
      // (explicitly passing flow) or a day entry already exists. Clinical-only writes
      // (BBT/LH/mucus/disturbances/etc. logged on a non-period day) must NOT silently
      // create a bleed day — BBT/LH/mucus need to be logged every day, period or not.
      const ex=next[iso]||((patch&&patch.flow!=null)?{flow:'medium',cramp:0,symptoms:[],notes:''}:{symptoms:[],pmsSymptoms:[],notes:''});
      if(patch&&patch.flow!=null) haptic(18); // stronger pulse when logging/changing period flow
      // Under decoy, re-attach nested free text the editor could not see, so adjusting a visible
      // control cannot silently delete it from real storage. See preserveDecoyHiddenNested.
      // `ex` is the RAW stored day (savedStateRef), which is exactly what this needs.
      const safePatch=preserveDecoyHiddenNested(isDecoy, next[iso], patch||{});
      next[iso]={...ex,...safePatch,_m:Date.now()};
      if(del[iso]) delete del[iso];
    }
    saveAll({days:next, deleted:del});
    // isDecoy is a real dep (2026-09-05): preserveDecoyHiddenNested branches on it, and a stale
    // `false` captured from before the decoy PIN was entered would restore the very data-loss path
    // it exists to close. days/deleted are still read from the ref, not from deps.
  },[saveAll,isDecoy]);

  // deleteDays — bulk delete for a list of ISO keys, added 2026-09-07 for the per-year trashcan on
  // the Insights year cards (decision D4). Four things make this correct rather than a loop:
  //
  //  1. ONE saveAll for the whole batch. `toggleDay` reads `savedStateRef`, so N sequential calls
  //     each race the last and only the final one survives. A year is ~50-300 days; this is exactly where that bites.
  //  2. TOMBSTONES, not just removal. `del[iso]=Date.now()` for every key, the same as
  //     `toggleDay(iso, null)`. Without it, merge-importing any older backup silently restores the
  //     whole year — the threat-model bug task 5 fixed for single days, at 300x the scale. A woman
  //     deleting a year is removing something she does not want on the device.
  //  3. REFUSES UNDER DECOY, unconditionally and here rather than only in the UI. The button is
  //     absent under decoy (Insights.jsx), but a guard that lives only in a render branch is one
  //     refactor from being gone, and the failure is unrecoverable: `displayDays` hides
  //     sex/notes/drsp/pain.note, so a delete performed from the decoy view destroys real data the
  //     person doing it cannot see — the exact harm `preserveDecoyHiddenNested` exists to prevent,
  //     with no possible recovery. Under coercion it would also hand whoever holds the phone a
  //     bulk-destroy control. `decoyRef` rather than `isDecoy`: see its
  //     definition below.
  //  4. Returns the number actually deleted, so the caller can report what happened instead of
  //     assuming; 0 is a real answer (nothing matched) and must not read as success.
  const deleteDays=useCallback((isos)=>{
    if(decoyRef.current) return 0;
    if(!Array.isArray(isos)||!isos.length) return 0;
    const cur=savedStateRef.current;
    const next={...cur.days};
    const del={...cur.deleted};
    let n=0;
    for(const iso of isos){ if(next[iso]!==undefined){ delete next[iso]; n++; } del[iso]=Date.now(); }
    if(!n) return 0;
    haptic(8);
    saveAll({days:next, deleted:del});
    return n;
  },[saveAll]);

  // Unified symptom logging: `sid` is a canonical id (from SYMPTOMS). There is no longer a
  // period/PMS/post category at log time. Writes go to the single `symptoms` field; any legacy
  // copies of the same symptom (old pmsSymptoms/postSymptoms entries, pp_* aliases) are stripped
  // so toggling off fully clears it and data progressively consolidates onto `symptoms`.
  const setSymptomLevel = useCallback((iso, sid, level) => {
    haptic(8); // light tick on every symptom toggle
    const ex = savedStateRef.current.days[iso] || {};
    const ids = symAliases(sid); // canonical id + any legacy aliases
    const strip = arr => (arr || []).filter(s => !ids.includes(s));
    let symptoms = strip(ex.symptoms);
    const pmsSymptoms = strip(ex.pmsSymptoms);
    const postSymptoms = strip(ex.postSymptoms);
    const levels = { ...(ex.sympLevels || {}) };
    ids.forEach(k => delete levels[k]);

    if (level !== 0) { symptoms = [...symptoms, sid]; levels[sid] = level; }

    const next = { ...savedStateRef.current.days };
    next[iso] = { ...ex, symptoms, pmsSymptoms, postSymptoms, sympLevels: levels, _m: Date.now() };
    saveDays(next);
  }, [saveDays]); // saveDays is stable; days read from ref

  // If she turns OFF the optional tab she is currently standing on, the nav button vanishes and she
  // is stranded on a screen with no way back except the hardware back button. Fall back to Calendar.
  //
  // Scoped to OPTIONAL_TAB_IDS deliberately: `tab` legitimately holds ids that are NOT in the bottom
  // nav at all — 'settings', 'notifications', 'doctor', 'tests' are reached from header icons and
  // sub-pages, and a naive "is this tab in the nav?" check would bounce the user out of every one
  // of them.
  useEffect(()=>{
    if(OPTIONAL_TAB_IDS.includes(tab) && !enabledTabs.includes(tab)) setTab('calendar');
  },[tab,enabledTabs]);

  // Deep link from a notification tapped while the app is ALREADY OPEN. sw.js posts a message
  // rather than calling client.navigate(), because navigate() is a full page reload — see that
  // call site for the threat-model and unflushed-note reasons. This is the receiving half: it
  // routes in React, so nothing reloads and nothing is lost.
  //
  // Same validation as the URL path, for the same reason and deliberately not shared with it: a
  // message is less trustworthy than a query string, not more — anything with a handle to this
  // client can post one — so `tab` is checked against KNOWN_TAB_IDS before it reaches setTab.
  // Nothing here can write data; the worst a forged message can do is change which tab is shown.
  useEffect(()=>{
    if(!('serviceWorker' in navigator)) return;
    const onMessage = e => {
      const d = e.data;
      if(!d || d.type !== 'dashtan-navigate') return;
      if(!KNOWN_TAB_IDS.includes(d.tab)) return;
      goTab(d.tab);
      if(typeof d.row === 'string' && d.row) setPendingDataRow(d.row);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return ()=>navigator.serviceWorker.removeEventListener('message', onMessage);
  },[goTab]);

  const displayDays = useMemo(() => applyDecoyStrip(isDecoy, days), [isDecoy, days]);
  // displayProfile is to `profile` what displayDays is to `days` — EVERY consumer downstream reads
  // this one, never the raw state, so decoy mode can't be defeated by one component forgetting.
  const displayProfile = useMemo(() => applyProfileDecoy(isDecoy, profile), [isDecoy, profile]);
  // The ways into the wiki sub-page (2026-11-01, plan step 3). EVERY one is null under decoy: the
  // components treat a missing opener as "render no link", so the gate lives here, once, instead
  // of in each surface that shows a link.
  const wikiOpeners = useMemo(() => isDecoy
    ? { article: null, check: null, search: null }
    : {
      article: articleId => openWiki({ articleId }),
      check: path => openWiki({ check: path || 'choose' }),
      search: () => openWiki({ search: true }),
    }, [isDecoy, openWiki]);
  // The six archive-style fields (added 2026-08-22, IA review — see applyArchiveDecoy's own
  // comment). Only feed these into consumers that show a COUNT or SUMMARY without their own
  // internal write path (DataTab's row subtitles, the export payload, ProfileSettings' MRS gate).
  // DoctorPage/TestsPage/MrsSettings get the REAL arrays plus a plain `isDecoy` prop instead, and
  // filter what they RENDER internally — see each file's own comment for why.
  const displayDoctors = useMemo(() => applyArchiveDecoy(isDecoy, doctors), [isDecoy, doctors]);
  const displayVisitRecords = useMemo(() => applyArchiveDecoy(isDecoy, visitRecords), [isDecoy, visitRecords]);
  const displayTests = useMemo(() => applyArchiveDecoy(isDecoy, tests), [isDecoy, tests]);
  const displayMrsAssessments = useMemo(() => applyArchiveDecoy(isDecoy, mrsAssessments), [isDecoy, mrsAssessments]);
  const displayBreastChecks = useMemo(() => applyArchiveDecoy(isDecoy, breastChecks), [isDecoy, breastChecks]);
  // Saved screening results: under decoy NOTHING of them is visible — no card line, no history, no
  // count — and the export payload carries [] (2026-12-16).
  const displayScreeningResults = useMemo(() => applyArchiveDecoy(isDecoy, screeningResults), [isDecoy, screeningResults]);
  const displayContraceptionHistory = useMemo(() => applyArchiveDecoy(isDecoy, contraceptionHistory), [isDecoy, contraceptionHistory]);
  const displayPostpartumHistory = useMemo(() => applyArchiveDecoy(isDecoy, postpartumHistory), [isDecoy, postpartumHistory]);
  // pregnancyHistory is fed to analyze() through its DISPLAY copy, unlike postpartumHistory above:
  // the engine's recentPregnancyEnd drives a card, and under decoy that card must not exist.
  const displayPregnancyHistory = useMemo(() => applyArchiveDecoy(isDecoy, pregnancyHistory), [isDecoy, pregnancyHistory]);
  // history (added 2026-08-09) is included even when postpartumSince itself is null — a past
  // episode still needs to reach rawIntervals's exclusion logic in engine.js even after the current
  // episode has graduated/been cleared with nothing new set yet. Same "bundle even when the
  // current-episode half is empty" reasoning as contraceptionForEngine below.
  const postpartum=useMemo(()=>(postpartumSince||postpartumHistory.length)?{since:postpartumSince,breastfeeding:postpartumBreastfeeding,history:postpartumHistory}:null,[postpartumSince,postpartumBreastfeeding,postpartumHistory]);
  // Decoy (2026-10-14): the tracking goal and the contraception record go through display copies,
  // like the profile. Passed raw, analyze() under decoy still produced preventWarning, missingData,
  // lowAdherence, contraception and injectableLate, and the notification centre listed them —
  // «this method of prevention isn't certain» to whoever opened the bell. Under decoy she is an
  // ordinary «شناخت بدن» user with no method on file. Edits made there still write real state, the
  // same accepted trade «پروفایل من» records for the profile.
  const displayTrackingGoal = isDecoy ? 'track' : trackingGoal;
  const displayContraception = isDecoy ? null : contraception;
  // Same for the self-reported perimenopause flag (2026-10-14): «پروفایل من» already blanked it, but
  // analyze() still got it, so Insights' hot-flash card said «پیرایائسگی» under decoy.
  const displayPerimenopauseFlag = isDecoy ? false : perimenopauseFlag;
  // contraceptionEvents bundles the two new short-lived event inputs (added 2026-08-02) — see
  // engine.js's `contraceptionEvents` param comment. Built inline rather than stored as one piece
  // of state, since emergencyContraception/missedContraceptionDose are independently persisted.
  const contraceptionEvents=useMemo(()=>isDecoy?{emergencyContraception:null,missedDose:null}:{emergencyContraception,missedDose:missedContraceptionDose},[isDecoy,emergencyContraception,missedContraceptionDose]);
  // contraceptionForEngine (added 2026-08-06) bundles the current episode with contraceptionHistory
  // the same way `postpartum` above bundles two separately-persisted fields into one object — see
  // engine.js's contraceptionState.history param comment. Built even when `contraception` itself is
  // null: past episodes still need to reach rawIntervals's exclusion logic even if she's currently
  // on no method at all.
  const contraceptionForEngine=useMemo(()=>({...(displayContraception||{}),history:displayContraceptionHistory}),[displayContraception,displayContraceptionHistory]);
  // menarcheApprox reads off displayProfile, not profile — under decoy it is null, so a young
  // user's widened irregularity band silently reverts to the adult default rather than leaking her
  // approximate age through the analysis. Honest trade-off, deliberately in the safe direction.
  const menarcheApprox = displayProfile?.menarcheApprox ?? null;
  // `today` is a dependency although it is not an argument: analyze() reads the date itself
  // (todayISO), so without it the cycle day, countdown and phase stay on the day `a` was last
  // computed — see the day-change re-render next to `today` above.
  // intents (2026-10-08) pick the fertile window's mode (engine.js fertileWindowModeFor): the `avoid`
  // tick keeps an unconfirmed window open. From displayProfile, so under decoy it is [] — the same
  // window an ordinary «شناخت بدن» user sees, rather than one that gives the tick away.
  const intents = displayProfile?.intents ?? null;
  const a=useMemo(()=>analyze(displayDays, displayTrackingGoal, cycleStage, displayPerimenopauseFlag, postpartum, pregnantSince, contraceptionForEngine, contraceptionEvents, menarcheApprox, displayPregnancyHistory, intents),[displayDays, displayTrackingGoal, cycleStage, displayPerimenopauseFlag, postpartum, pregnantSince, contraceptionForEngine, contraceptionEvents, menarcheApprox, displayPregnancyHistory, intents, today]);
  // "For you" blocks at the top of an opened article (PersonalAnswers.jsx). Outside decoy only. A
  // check started from inside the page replaces the page's target rather than stacking a second
  // history entry: back still closes the page in one press.
  const wikiPersonal = useMemo(() => isDecoy ? null : personalNotesFor({
    a, today, lifeStage: displayProfile?.lifeStage ?? null, calSystem, drspEnabled,
    onStartCheck: path => setWikiTarget({ check: path }),
  }), [isDecoy, a, today, displayProfile, calSystem, drspEnabled]);
  // Closing the «باروری تأییدنشده» note closes it for THIS cycle only (keyed on its start).
  // The fast log's legacy-user setup note shows until she first logs through the fast log
  //. Rides in seenTours like `calendar`/`screeningTabDefault`: persisted, reset
  // on wipe, not in backups. Reads the ref so it never drops a flag set earlier in the same render.
  const markFastLogSetupSeen=useCallback(()=>{ saveAll({seenTours:{...(savedStateRef.current.seenTours||{}),fastLogSetup:true}}); },[saveAll]);
  const dismissFertileNote=useCallback(()=>{ if(a.lastStart) saveAll({fertileNoteDismissedFor:a.lastStart}); },[a.lastStart,saveAll]);
  // Reads savedStateRef, not the render's noteDismissedFor, so two quick closes cannot lose one.
  const dismissNote=useCallback(id=>{ saveAll({noteDismissedFor:withNoteDismissed(savedStateRef.current.noteDismissedFor,id,a.lastStart)}); },[a.lastStart,saveAll]);

  // onEmergencyContraceptionLog: tapping a type always means "took it today" with that type; type
  // null means "clear" (mis-tap correction — safe here since clearing only ever moves the engine
  // back toward its stricter default, never the risky direction, unlike onContraceptionStop's
  // deliberately-separate-action design above). onMissedDoseToggle mirrors it: toggles off the
  // CURRENTLY LIVE MANUAL window (`a.missedDoseManuallyActive`, not just whether a stale value
  // happens to still be stored, and — as of 2026-08-06 — deliberately NOT `a.missedDoseActive`,
  // which can now also be true from injectable's automatic date-derived path with no manual
  // `missedContraceptionDose` set at all; keying this toggle off the combined flag would make a tap
  // during that window try to "clear" a field that was never set, a visible no-op) so the button's
  // label and its behavior can never disagree once the 7-day manual window has quietly expired —
  // see components.jsx's DayEditor comment for the matching UI.
  const onEmergencyContraceptionLog=useCallback(type=>{
    saveAll({emergencyContraception: type===null?null:{takenOn:todayISO(),type}});
  },[saveAll]);
  const onMissedDoseToggle=useCallback(()=>{
    saveAll({missedContraceptionDose: a.missedDoseManuallyActive?null:{loggedOn:todayISO()}});
  },[saveAll,a.missedDoseManuallyActive]);

  // Notification-center items for today (alerts + daily feed, moved off the Today tab 2026-07-11).
  // Derived here rather than inside NotifCenter because the header bell's unread badge needs the
  // same list even while the page is closed.
  const visitDue=doctorVisitDue(doctorVisits, today);
  // Profile drift (§10): propose, never silently adapt. Built from displayProfile so a decoy
  // session can't surface «هنوز باردار هستی؟» in the notification list — which would defeat the
  // decoy for the same reason Calendar's headline had to special-case those states.
  // `locale` is a dependency even though it is not an argument: both builders resolve their
  // title/text through t(), which reads the module-level locale React cannot see. Without it,
  // switching language leaves the notification centre showing strings resolved in the old
  // language until an unrelated dep changes (or a reload) — the paired-write setAppLocale updates
  // the locale and re-renders, but a memo whose listed deps are unchanged hands back stale copy.
  // Under decoy there are NO profile proposals at all (2026-12-16; the native apps already
  // did this). Every proposal's button opens «پروفایل من», the page decoy exists to keep a holder
  // away from, and they are judged against the fake DECOY_PROFILE (no intents), so e.g. the symptoms
  // one fired for every decoy user with premenstrual symptoms. One gate here fails closed for any
  // proposal added later; gating each builder would need someone to remember it every time.
  const profileProposalItems=useMemo(()=>isDecoy?[]:profileProposals(displayProfile, a, today, diff),[isDecoy, displayProfile, a, today, locale]);
  // Breast self-check (2026-09-26). The schedule reads the DISPLAY archive, so under decoy the page
  // shows no trace of a past check; the in-app item is an unprompted surface and is never built
  // under decoy at all (breastCheckFeedItem's own gate).
  const breastCheckStatus=useMemo(()=>breastCheckSchedule({bleedEpisodes:a.bleedEpisodes, predictionsSuspended:a.predictionsSuspended, checks:displayBreastChecks, since:notifSettings.breastCheckSince||null, today}),[a, displayBreastChecks, notifSettings.breastCheckSince, today]);
  const extraNotifItems=useMemo(()=>{
    const item=breastCheckFeedItem(breastCheckStatus, {enabled:!!notifSettings.breastCheck, adolescent:!!a.developmentallyNormal, isDecoy});
    return item ? [item, ...profileProposalItems] : profileProposalItems;
  },[breastCheckStatus, notifSettings.breastCheck, a.developmentallyNormal, isDecoy, profileProposalItems, locale]);
  // Under decoy a pregnancy is still on file (Calendar shows its generic decoy headline for it), so
  // the engine can still raise pregnancyDangerSign from the flow/pain days decoy keeps visible. Its
  // card title says «pregnancy» outright; drop it from the list there (2026-10-14).
  const notifAnalysis=useMemo(()=>(isDecoy&&a.pregnancyDangerSign)?{...a,pregnancyDangerSign:null}:a,[isDecoy,a]);
  const notifItems=useMemo(()=>notifItemsForToday(notifAnalysis, displayDays, today, visitDue, calSystem, notifSettings, lastExport, extraNotifItems),[notifAnalysis, displayDays, today, visitDue, calSystem, notifSettings, lastExport, extraNotifItems, locale]);
  const unreadNotifs=notifItems.filter(it=>!isNotifRead(it, notifRead)).length;

  // decoyRef: stable callbacks (deleteDays, the breast-check writes) must see the CURRENT decoy
  // state, not the value captured when they were made — the staleness bug that would let a
  // coerced session write to, or delete from, the real log.
  const decoyRef=useRef(isDecoy);
  decoyRef.current=isDecoy;

  // Breast self-check writes (2026-09-26). Both read decoyRef at call time, like deleteDays: under
  // decoy a new record is ADDED but never replaces a same-day record she cannot see, and a delete
  // is refused outright (the decoy list is empty, so this is the second lock on that door).
  const saveBreastCheck=useCallback(entry=>{
    const cur=savedStateRef.current.breastChecks||[];
    saveAll({breastChecks:addBreastCheck(cur, entry, {today:todayISO(), replaceSameDay:!decoyRef.current})});
  },[saveAll]);
  const followUpBreastCheck=useCallback(id=>{
    if(decoyRef.current) return;
    const cur=savedStateRef.current.breastChecks||[];
    saveAll({breastChecks:markBreastCheckFollowedUp(cur, id)});
    ping(t('breastCheck.next.followedUpDone'));
  },[saveAll, ping]);
  const deleteBreastCheck=useCallback(id=>{
    if(decoyRef.current) return;
    const cur=savedStateRef.current.breastChecks||[];
    saveAll({breastChecks:cur.filter(r=>r.id!==id)});
    ping(t('breastCheck.history.deleted'));
  },[saveAll, ping]);
  // Screening results (2026-12-16). Saved ONLY from the result screen's «ذخیره» tap. Both actions read
  // decoyRef at call time and REFUSE under decoy: a save there would write into her real archive
  // from a view that cannot show it, and a delete would destroy a result she cannot see. The
  // buttons are absent under decoy as well; this is the second lock on the same door.
  const saveScreeningResult=useCallback((toolId, summary)=>{
    if(decoyRef.current) return null;
    // A result with neither a score nor a band says nothing she could compare: never saved (the
    // button is absent for those tools too; this is the second layer).
    if(summary?.totalScore==null && summary?.band==null) return null;
    const rec=makeScreeningResult({toolId, date:todayISO(), totalScore:summary?.totalScore??null, band:summary?.band??null});
    if(!rec) return null;
    saveAll({screeningResults:[...(savedStateRef.current.screeningResults||[]), rec]});
    return rec.id;
  },[saveAll]);
  // Delete keeps the record it removed (and where it sat) so the page's undo can put back exactly that
  // record in exactly that place — the list's same-day order is the array order.
  const lastDeletedScreeningRef=useRef(null);
  const deleteScreeningResult=useCallback((id)=>{
    if(decoyRef.current) return false;
    const cur=savedStateRef.current.screeningResults||[];
    const index=cur.findIndex(r=>r.id===id);
    if(index<0) return false;
    lastDeletedScreeningRef.current={rec:cur[index], index};
    saveAll({screeningResults:cur.filter(r=>r.id!==id)});
    return true;
  },[saveAll]);
  // Undo of a delete: only the record this session just removed, and only once.
  const restoreScreeningResult=useCallback((id)=>{
    if(decoyRef.current) return false;
    const last=lastDeletedScreeningRef.current;
    if(!last || last.rec.id!==id) return false;
    lastDeletedScreeningRef.current=null;
    const cur=savedStateRef.current.screeningResults||[];
    if(cur.some(r=>r.id===id)) return false;
    const next=[...cur]; next.splice(Math.min(last.index, next.length), 0, last.rec);
    saveAll({screeningResults:next});
    return true;
  },[saveAll]);
  // The browser's notification permission, re-read after each request (NotifPermissionCard, the breast-check switch).
  const [notifPermission, setNotifPermission] = useState(readNotifPermission);
  // The one place the reminder is switched on from inside the app, so the permission request
  // lives here. Turning it off needs no permission and is also offered in Notification settings.
  const setBreastCheckReminder=useCallback(async checked=>{
    if(checked && 'Notification' in window && Notification.permission!=='granted'){
      const perm=await Notification.requestPermission();
      setNotifPermission(perm); // the switch shows what the browser now allows
      if(perm!=='granted'){ ping(t('notifSettings.pushRelay.permissionDenied'), TOAST_ERROR); return; }
    }
    const next=withBreastCheckReminder(savedStateRef.current.notifSettings, checked, todayISO());
    setNotifSettings(next);
    saveAll({notifSettings:next});
  },[saveAll, ping]);

  const markNotifRead=useCallback(it=>{
    haptic(8);
    const cur=savedStateRef.current.notifRead;
    // sanitizeNotifRead also prunes >7-day-old entries and enforces the 200-entry cap on write.
    saveAll({notifRead: sanitizeNotifRead({...cur, [it.key]:{t:Date.now(), title:it.title, text:it.text, icon:it.icon, tone:it.tone}})});
  },[saveAll]);

  // Ref for notification checks — always holds the latest engine output without being part of
  // the notification effect's dep array, so the hourly interval isn't reset (and the 1h clock
  // restarted from zero) every time the user logs a day.
  const notifRef=useRef({});
  notifRef.current={a,displayDays,notifSettings,doctorVisits,lastExport,lastOpenedAt,breastChecks,profileName,bell:isDecoy?null:{cards:notifItems,read:notifRead}};

  // Trigger notification checks on load and set up a foreground heartbeat. This is the fallback
  // path that covers every browser (including ones without Periodic Background Sync support —
  // see the registration effect below); it only runs while this tab/PWA is actually open, which
  // is the whole reason the background path was added.
  useEffect(() => {
    if (ready && onboarded) {
      // Reads from notifRef so each call always uses the latest values without re-creating
      // the interval on every data change.
      const check=async()=>{
        const{a,displayDays,notifSettings,doctorVisits,lastExport,lastOpenedAt,breastChecks,profileName,bell}=notifRef.current;
        // Digital Twin plan Section 6: an independent, best-effort read of the 'twin' key —
        // getTwinState() already returns a safe default on any read failure (see its own
        // try/catch), so a habit-nudge computation failure here degrades to "no candidate this
        // check" rather than breaking every OTHER notification in the same check() call. Kept
        // outside notifRef on purpose: this is fresh data read at call time, not app-render state.
        let habitNudgeCandidateId=null, twinGraceModeActive=false;
        try{
          // applyTwinDecoy before ANYTHING reads this state (2026-09-21). Every other notification
          // is decoy-safe because it is computed from displayDays, which is already stripped; this
          // one read the twin key raw and could name a health habit on the lock screen while the
          // decoy view was showing. decoyRef.current, not isDecoy: this effect's deps are stable,
          // so a captured isDecoy would be the mount-time value — always false — forever.
          const twinState=applyTwinDecoy(decoyRef.current, await getTwinState());
          twinGraceModeActive=!!twinState?.graceModeActive;
          habitNudgeCandidateId=pickHabitNudgeCandidate(twinState?.actionHistory)?.id ?? null;
        }catch {}
        // breastChecks is the REAL archive, not the decoy-emptied one: it only decides WHEN the
        // reminder fires, and its text names nothing (notif.breastCheck.*), so the decoy view has
        // nothing to protect here — while an emptied list would re-send a reminder she has done.
        try{ await notifEngine.check(a,displayDays,notifSettings,doctorVisits,lastExport,lastOpenedAt,habitNudgeCandidateId,twinGraceModeActive,breastChecks,profileName,bell); }catch {}
      };
      check(); // immediate on open
      const interval = setInterval(check, 3600000);
      return () => clearInterval(interval);
    }
  }, [ready, onboarded]); // stable — fresh values always come from notifRef at call time

  // Register Periodic Background Sync (added 2026-08-06) so sw.js's background notification check
  // (see that file's own comment for the full "why") can run on a schedule even while this tab is
  // closed — the heartbeat above alone meant notifications never fired until the app was reopened.
  // Best-effort and silent: unsupported browsers (Firefox, iOS Safari), non-installed PWAs, and
  // origins the browser hasn't granted the permission to (no user-facing prompt for it — Chrome
  // decides based on site-engagement heuristics) all just fall through to the `catch` and keep
  // relying on the foreground heartbeat, which is unaffected by any of this.
  useEffect(() => {
    if (!(ready && onboarded)) return;
    (async () => {
      try {
        if (!('serviceWorker' in navigator)) return;
        const reg = await navigator.serviceWorker.ready;
        if (!('periodicSync' in reg)) return;
        const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
        if (status.state !== 'granted') return;
        // minInterval is a floor, not a promise — the browser decides actual wake cadence.
        await reg.periodicSync.register('dashtan-notif-check', { minInterval: 6 * 60 * 60 * 1000 });
      } catch { /* unsupported/ungranted — foreground heartbeat above still covers this case */ }
    })();
  }, [ready, onboarded]);

  // Actually establish the push-relay subscription now that pushRelay defaults to true
  // (2026-08-06+1). Flipping the default alone is cosmetic — subscribeToPushRelay() was previously
  // only ever called from NotificationSettings.jsx's manual toggle — so this effect performs the
  // real PushManager.subscribe() + relay registration the first time notifSettings.pushRelay is (or
  // becomes) true. Idempotent: subscribeToPushRelay() checks pushManager.getSubscription() first,
  // so re-running this on every dependency change never creates a duplicate subscription.
  // On failure (permission denied, unsupported browser, relay unreachable) this mirrors the manual
  // toggle's own behavior — flip the setting back to false rather than leave it showing "on" with
  // no real subscription behind it — and tells the maintainers once via toast rather than staying silently
  // wrong.
  // Never while the browser is still undecided (2026-12-25): subscribing would open its permission
  // dialog unannounced. NotifPermissionCard explains first, and her tap is what asks.
  useEffect(() => {
    if (!(ready && onboarded && notifSettings.pushRelay)) return;
    if (readNotifPermission() === 'default') return;
    (async () => {
      const result = await subscribeToPushRelay();
      // 'relay-unreachable' (2026-10-06) is transient: a blocked or flaky connection to Cloudflare
      // used to switch her push setting off for good. The local subscription is kept and this
      // effect re-registers it on the next open, so it is no longer treated as a failure.
      if (!result.ok && !['not-configured', 'unsupported', 'relay-unreachable'].includes(result.reason)) {
        saveAll({ notifSettings: { ...notifSettings, pushRelay: false } });
        ping(t('app.alert.pushRelayFailed'), TOAST_ERROR);
      }
    })();
  }, [ready, onboarded, notifSettings.pushRelay, notifPermission]);

  const askNotifPermission = notifPermissionAskDue({ permission: notifPermission, isDecoy, relayOn: notifSettings.pushRelay, seenTours, tab });
  const declineNotifPermission = useCallback(() => {
    const cur = savedStateRef.current;
    const next = { ...cur.notifSettings, pushRelay: false };
    setNotifSettings(next);
    saveAll({ notifSettings: next, seenTours: { ...cur.seenTours, [NOTIF_PERMISSION_ASKED]: true } });
  }, [saveAll]);
  const allowNotifPermission = useCallback(async () => {
    const permission = await window.Notification.requestPermission();
    if (permission !== 'granted') {
      declineNotifPermission();
      ping(t('app.alert.pushRelayFailed'), TOAST_ERROR);
      return;
    }
    saveAll({ seenTours: { ...savedStateRef.current.seenTours, [NOTIF_PERMISSION_ASKED]: true } });
    setNotifPermission(permission); // re-runs the effect above, which subscribes
  }, [saveAll, ping, declineNotifPermission]);

  // Every way the app locks (2026-12-23, fix list P4). An open article stayed mounted behind the lock screen, so after
  // the decoy PIN whoever held the phone was looking at, say, «pregnancy tests». Closing goes through history.back()
  // because opening pushed an entry; onDecoy below clears it again in case that pop has not arrived.
  const lockNow=useCallback(()=>{
    if(subPagesRef.current?.find(([id])=>id==='wiki')?.[1]) window.history.back();
    setUnlocked(false);
  },[]);
  useEffect(()=>{
    const onVis=()=>{
      // Both clocks, failing closed: the wall clock alone could be set back (src/relock.js).
      if(document.hidden){ hiddenAt.current=hideStamp(); }
      else if(lock?.enabled && shouldRelock(hiddenAt.current)){ lockNow(); }
    };
    document.addEventListener('visibilitychange',onVis);
    return()=>document.removeEventListener('visibilitychange',onVis);
  },[lock,lockNow]);

  const openHelpGuide = useCallback((screenKey, mode = 'spotlight') => {
    let targetScreen = 'calendar';
    if (screenKey) {
      targetScreen = screenKey;
    } else if (showMrsSettings) {
      targetScreen = 'mrsSettings';
    } else if (showProfileSettings) {
      targetScreen = 'profileSettings';
    } else if (showPrivacy) {
      targetScreen = 'privacy';
    } else if (showReport) {
      targetScreen = 'data';   // no tour of its own; the report is opened from the Data tab
    } else if (tab === 'doctor') {
      targetScreen = 'doctor';
    } else if (tab === 'tests') {
      targetScreen = 'tests';
    } else if (tab === 'breastcheck') {
      targetScreen = 'breastCheck';
    } else if (tab === 'insights') {
      targetScreen = 'insights';
    } else if (tab === 'games') {
      targetScreen = 'games';
    } else if (tab === 'data') {
      targetScreen = 'data';
    } else if (tab === 'notifications') {
      targetScreen = 'notifications';
    } else if (tab === 'settings') {
      targetScreen = 'settings';
    } else {
      targetScreen = 'calendar';
    }
    setHelpGuideScreen(targetScreen);
    if (mode === 'modal') {
      setShowHelpGuide(true);
    } else {
      setShowSpotlightTour(true);
    }
  }, [showMrsSettings, showProfileSettings, showPrivacy, showReport, tab]);

  // First-run tour: ONE screen, ONE time (the maintainers 2026-09-26, narrowing the 2026-09-14 manual-only
  // rule). The Calendar tour opens by itself only right after she finishes onboarding in this
  // session — never on any other screen, never for an already-onboarded user opening the app,
  // never under decoy, never while locked. `seenTours.calendar` (persisted, reset on wipe) stops a
  // re-run of onboarding from showing it twice, and is also what ends this effect: once it is
  // written the effect returns early, so the pending flag never needs resetting.
  // Every other screen's tour is the header ? button.
  const[firstTourPending,setFirstTourPending]=useState(false);
  useEffect(()=>{
    if(!firstTourPending||!ready||!onboarded||isDecoy) return;
    if(lock?.enabled&&!unlocked) return;
    if(tab!=='calendar'||seenTours.calendar) return;
    saveAll({seenTours:{...seenTours,calendar:true}});
    openHelpGuide('calendar');
  },[firstTourPending,ready,onboarded,isDecoy,lock,unlocked,tab,seenTours,saveAll,openHelpGuide]);

  // Onboarding's result, saved. ONE handler for both ways it can arrive (2026-11-17): from this
  // file's own <Onboarding> (after a wipe, or any start that is not a clean first run), or parked by
  // Root.jsx, which runs a clean first run's onboarding before this file is mounted — so the
  // profile is only ever written here, through saveAll.
  const completeOnboarding=useCallback(({seedDays, writes, welcomeKey})=>{
    const hasExistingDays = Object.keys(savedStateRef.current.days||{}).length>0;
    saveAll(hasExistingDays ? {...writes} : {days:seedDays, ...writes});
    // welcomeKey (onboardingFlow.js welcomePingKey): «first prediction ready» only when a period was
    // seeded. The keys are written out so i18n.test.js's scanner sees each one.
    const WELCOME={'app.ping.profileWelcome':t('app.ping.profileWelcome'),'app.ping.profileWelcomeNoPeriod':t('app.ping.profileWelcomeNoPeriod'),'app.ping.profileWelcomePlain':t('app.ping.profileWelcomePlain')};
    ping(hasExistingDays ? t('app.ping.profileUpdated') : (WELCOME[welcomeKey] || t('app.ping.profileWelcome')));
    setFirstTourPending(true);
  },[saveAll,ping]);
  // The onboarding language switch also picks that language's calendar (calendarDefault.js); Settings'
  // language row does not, so a calendar she chose later is never changed by switching the words.
  const pickOnboardingLocale=useCallback((next)=>{ setAppLocale(next); saveAll({calSystem:defaultCalSystemFor(next)}); },[setAppLocale,saveAll]);
  useEffect(()=>{
    if(!storeReady||onboarded) return;
    const parked=takeParkedOnboarding();
    if(parked) completeOnboarding(parked);
  },[storeReady,onboarded,completeOnboarding]);

  if(!ready) return <BootSplash/>;

  if(lock?.enabled && !unlocked) return <LockScreen lock={lock} onUnlock={()=>{hiddenAt.current=null;setVisitTicks({});setIsDecoy(false);setUnlocked(true);}} onDecoy={()=>{hiddenAt.current=null;setWikiTarget(null);setVisitTicks({});setIsDecoy(true);setUnlocked(true);}}/>;
  if(!onboarded) return (
    <div className="app">
      <div className="banner-stack">
        {storageDegraded&&(
          <div className="storage-banner is-alert" role="alert">
            {t('app.banner.storageUnavailable')}
          </div>
        )}
        {storageWiped&&(
          <div className="storage-banner is-alert" role="alert">
            {t('app.banner.storageCleared')}
          </div>
        )}
      </div>
      {/* A flow she finished before this file loaded is being saved by the effect above: the
          splash, not question one again, for the frame before it lands. */}
      {hasParkedOnboarding() ? <BootSplash/> : <Onboarding onComplete={completeOnboarding} locale={locale} onLocaleChange={pickOnboardingLocale}
        installBanner={<InstallBanner mode={installBannerMode} onInstall={installApp} onDismiss={dismissInstall} variant="toast"/>}/>}
    </div>
  );

  const isThemedTab=tab==='settings'||tab==='notifications';

  return (
    <>
      {/* full-cream-theme (added 2026-08-06+2, extended +3 to cover Notifications too) — the
          the design mockups for both the Settings and Notifications screens paint the ENTIRE screen
          cream (header + nav included, not just the content between them), plus a solid black nav
          pill. Neither tab's own content div covers the header, so this class goes on .app itself:
          it extends the same cream/dark-warm split behind the header (.head has no background of
          its own, so .app's shows through it), and lets .nav be scoped to black only while one of
          these two tabs is active — see the index.css rules under this class name. */}
      {/* Settings is the exception since 2026-10-12: its mockup is white, not cream (light theme
          only — dark keeps the warm dark of the class above). Notifications stays cream. */}
      <div className={'app no-print'+(isThemedTab?' full-cream-theme':'')+(tab==='settings'?' settings-white':'')}>
        {toast&&(toast.tone===TOAST_ERROR
          ? <div className="toast toast-error" role="alert"><IcoWarning size={18}/><span>{toast.msg}</span></div>
          : <div className="toast" role="status"><IcoCheck size={18}/><span>{toast.msg}</span></div>)}
        {/* Storage banner stack. `.banner-stack` exists for ONE reason: these render above
            `<header className="head">`, which is the element that carries the app's top
            safe-area inset — so a banner had none, and on an edge-to-edge Android screen its
            first line rendered UNDER the status bar, half-unreadable (real phone screenshot,
            2026-08-23). The inset goes on the stack rather than on `.storage-banner` so it
            applies once, to whichever banner happens to be first, and not again to a second one
            below it. The three inline style blobs that used to be here are now two classes —
            they were byte-identical apart from the colour pair. */}
        <div className="banner-stack">
          {storageDegraded&&(
            <div className="storage-banner is-alert" role="alert">
              <span className="storage-banner-icon" aria-hidden="true"><IcoWarning size={16}/></span>
              <span className="storage-banner-text">{t('app.banner.storageWarningDetailed')}</span>
            </div>
          )}
          {storageRecovered&&(
            <div className="storage-banner is-info" role="status">
              <span className="storage-banner-icon" aria-hidden="true"><IcoInfo size={16}/></span>
              <span className="storage-banner-text">{t('app.banner.storageRestored')}</span>
            </div>
          )}
          {/* is-info and role="status", not is-alert: her data IS being saved. This warns that the
              corruption backstop is failing, which is serious but not urgent, and overstating it
              would compete with the two genuine alerts above. Suppressed while storageDegraded is
              up — if IndexedDB itself is dead, the mirror's health is not the headline. */}
          {storageAtRisk&&!storageDegraded&&(
            <div className="storage-banner is-info" role="status">
              <span className="storage-banner-icon" aria-hidden="true"><IcoInfo size={16}/></span>
              <span className="storage-banner-text">{t('app.banner.storageBackupAtRisk')}</span>
            </div>
          )}
          {storagePersistDenied&&!persistWarnDismissed&&(
            <div className="storage-banner is-info" role="status">
              <span className="storage-banner-icon" aria-hidden="true"><IcoInfo size={16}/></span>
              <span className="storage-banner-text">{t('app.banner.persistWarning')}</span>
              <button
                className="storage-banner-x"
                type="button"
                aria-label={t('app.banner.close')}
                onClick={()=>setPersistWarnDismissed(true)}
              >×</button>
            </div>
          )}
        </div>

      <header className="head">
        <div className="brand">
          <span className="wordmark">دشتان</span>
          <span className="wordmark-en" lang="en">DASHTAAN</span>
        </div>
        <div className="head-actions">
          <button className="iconbtn head-help-btn" aria-label={t('helpGuide.header.helpBtnAria')} title={t('helpGuide.header.helpBtnTitle')} onClick={()=>openHelpGuide()}>
            <IcoHelp/>
          </button>
          <button className="iconbtn" aria-label={unreadNotifs>0?t('app.nav.notifsUnreadAria', { count: toLocaleDigits(unreadNotifs) }):t('app.nav.notifsAria')} onClick={()=>tab==='notifications'?window.history.back():goTab('notifications')} style={tab==='notifications'?{color:'var(--signal)'}:undefined}>
            <IcoBell dot={unreadNotifs>0}/>
          </button>
          <button className="iconbtn" aria-label={t('app.nav.settingsAria')} onClick={()=>tab==='settings'?window.history.back():goTab('settings')} style={tab==='settings'?{color:'var(--signal)'}:undefined}><IcoSettings/></button>
          {lock?.enabled&&(
            <button className="iconbtn head-quicklock-btn" aria-label={t('app.nav.quickLockAria')} title={t('app.nav.quickLockTitle')} onClick={()=>{hiddenAt.current=null;lockNow();}}>
              <IcoLock/>
            </button>
          )}
        </div>
      </header>

      {/* One request at a time: the install banner waits until she has answered this one. */}
      {askNotifPermission
        ? <NotifPermissionCard onAllow={allowNotifPermission} onLater={declineNotifPermission}/>
        : <InstallBanner mode={installBannerMode} onInstall={installApp} onDismiss={dismissInstall}/>}

      {showPrivacy&&<PrivacyPolicy onClose={()=>window.history.back()}/>}

      {/* Doctor-report preview. Fed displayDays, exactly like the .print-only copy below — the
          decoy strip is not something this page opts into, it is what it receives. Closing goes
          through history.back() so the × and the hardware back button take the same path. */}
      {showReport&&(
        <ReportPreview a={a} days={displayDays} calSystem={calSystem}
          reportInclude={reportInclude} drspEnabled={drspEnabled} mrsAssessments={displayMrsAssessments}
          setReportInclude={ri=>saveAll({reportInclude:sanitizeReportInclude(ri)})}
          onExport={()=>window.print()}
          onClose={()=>window.history.back()}/>
      )}

      {showSpotlightTour&&(
        <SpotlightTour
          screenId={helpGuideScreen}
          isDecoy={isDecoy}
          onClose={()=>setShowSpotlightTour(false)}
          onOpenCatalog={(s)=>{
            setShowSpotlightTour(false);
            if(s) setHelpGuideScreen(s);
            setShowHelpGuide(true);
          }}
        />
      )}

      {/* The app's own yes/no question (ConfirmDialog.jsx). Inside the unlocked tree on purpose:
          locking unmounts it, and an open question then answers «no». */}
      <ConfirmHost/>

      {showHelpGuide&&(
        <HelpGuideModal initialScreen={helpGuideScreen} isDecoy={isDecoy} onClose={()=>setShowHelpGuide(false)}/>
      )}

      {showMrsSettings&&(
        <MrsSettings mrsAssessments={mrsAssessments} isDecoy={isDecoy} saveAll={saveAll} calSystem={calSystem} onClose={()=>window.history.back()}/>
      )}
      {/* «پروفایل من» (2026-08-16) — gets displayProfile, not raw profile, like every other consumer
          (see applyProfileDecoy). Under decoy it therefore shows the neutral default and any edit
          she makes writes THAT, which is the intended trade: the alternative is a settings page
          that displays «باردارم» to whoever is holding the phone. */}
      {showProfileSettings&&(
        <ProfileSettings profile={displayProfile} mrsAssessments={displayMrsAssessments} saveAll={saveAll} a={a} calSystem={calSystem} ping={ping}
          trackingGoal={displayTrackingGoal} perimenopauseFlag={isDecoy?false:perimenopauseFlag} drspEnabled={drspEnabled}
          // Under decoy the pregnancy/delivery dates are blanked like the profile itself (fixed
          // 2026-09-24): passed raw, the «بارداری و پس از زایمان» row said a pregnancy was on file and
          // opened to a ticked «باردارم» with its date and the «بارداری‌ام تمام شد» button.
          postpartumSince={isDecoy?null:postpartumSince} postpartumBreastfeeding={isDecoy?false:postpartumBreastfeeding} pregnantSince={isDecoy?null:pregnantSince}
          onPostpartumClear={onPostpartumClear} onPregnancyEnd={onPregnancyEnd} pregnancyEndPatch={pregnancyEndPatch} onSetGoal={onSetGoal} enabledSymptoms={enabledSymptoms}
          contraception={displayContraception} onContraceptionSet={onContraceptionSet}
          onContraceptionStop={onContraceptionStop} onMissedDoseToggle={onMissedDoseToggle}
          contraceptionHistory={displayContraceptionHistory} onContraceptionSinceChange={onContraceptionSinceChange}
          onOpenWikiArticle={wikiOpeners.article}
          onOpenMrsSettings={()=>openSubPage(setShowMrsSettings)}
          targetRow={pendingProfileRow} onTargetRowOpened={()=>setPendingProfileRow(null)}
          childOpen={showMrsSettings||!!wikiTarget}
          onClose={()=>window.history.back()}/>
      )}
      {wikiTarget&&(
        <React.Suspense fallback={null}>
          <WikiPage target={wikiTarget} isDecoy={isDecoy} lifeStage={displayProfile?.lifeStage??null}
            personal={wikiPersonal} onClose={()=>window.history.back()}/>
        </React.Suspense>
      )}
      <h1 className="sr-only">{({calendar:t('app.tabs.calendar'),insights:t('app.tabs.insights'),games:t('app.tabs.games'),data:t('app.tabs.data'),settings:t('app.tabs.settings'),notifications:t('app.tabs.notifications'),doctor:t('app.tabs.doctor'),tests:t('app.tabs.tests'),breastcheck:t('app.tabs.breastCheck')})[tab]||'Dashtan'}</h1>
      <React.Suspense fallback={<TabFallback/>}>
      {tab==='notifications'&&(
        <NotifCenter items={notifItems} notifRead={notifRead} calSystem={calSystem} isDecoy={isDecoy}
          onOpenArticle={wikiOpeners.article} adolescent={readsAsAdolescent(a, displayProfile?.lifeStage??null)}
          onMarkRead={markNotifRead}
          onAction={action=>{
            if(action==='openPregnancySettings'){ setPendingProfileRow('postpartum'); openSubPage(setShowProfileSettings); }
            else if(action==='openProfileSettings'){ openSubPage(setShowProfileSettings); }
            else if(action==='openBackup'){ setPendingDataRow('backup'); goTab('data'); }
            // openReport goes straight to the PREVIEW, not to the Data-tab row the backup nudge
            // uses. The asymmetry is the button's own label: it says «گزارش رو ببین», so landing
            // on a settings row with a collapsed section would be the label lying. She is already
            // inside the app and has just tapped a button asking for the document — that is a
            // different act from a lock-screen tap, which still lands on the notifications tab.
            else if(action==='openReport'){ openSubPage(setShowReport); }
            else if(action==='openBreastCheck'){ goTab('breastcheck'); }
          }}/>
      )}
      {tab==='calendar'&&<Calendar a={a} profileName={profileName} fertileNoteDismissedFor={fertileNoteDismissedFor} onDismissFertileNote={dismissFertileNote} days={displayDays} today={today} calSystem={calSystem} profile={displayProfile} vy={vy} vm={vm}
        vNative={vNative} setV={(y,m,native=null)=>{setVy(y);setVm(m);setVNative(native);}} sel={sel} setSel={setSel} onLog={toggleDay} onSymptom={setSymptomLevel} ping={ping} trackingGoal={displayTrackingGoal} enabledSymptoms={enabledSymptoms} drspEnabled={drspEnabled} contraception={displayContraception} onEmergencyContraceptionLog={onEmergencyContraceptionLog} onMissedDoseToggle={onMissedDoseToggle} isDecoy={isDecoy} openTab={pendingDayTab} onTabOpened={()=>setPendingDayTab(null)} onRequestDayTab={setPendingDayTab} onOpenProfile={()=>openSubPage(setShowProfileSettings)} fastLogSetupSeen={!!seenTours.fastLogSetup} onFastLogUsed={markFastLogSetupSeen} sheetFull={daySheetFull} setSheetFull={setDaySheetFull}
        onOpenBell={()=>goTab('notifications')} onStartDangerCheck={wikiOpeners.check}/>}
      {/* onAckCoOccurrence: acknowledging the card is what stops the day-0/3/7 alert repeating.
          Deliberately routed through the CARD rather than a notification action — the card is
          where the content is, and "until it resolves" is not observable from logs (symptoms stop
          being logged, never logged as absent), so an explicit ack is the only honest terminator.
          See notifications.js's co-occurrence block. */}
      {tab==='insights'&&<Insights a={a} noteDismissedFor={noteDismissedFor} onDismissNote={dismissNote} days={displayDays} today={today} profile={displayProfile} trackingGoal={displayTrackingGoal} onTabSwitch={t=>goTab(t)} calSystem={calSystem} drspEnabled={drspEnabled} mrsAssessments={displayMrsAssessments} onAckCoOccurrence={ackCoOccurrence} enabledTabs={enabledTabs} rawDays={days} isDecoy={isDecoy} onDeleteDays={deleteDays} onLogDay={toggleDay} ping={ping}
        analysisOpen={showFullAnalysis} onOpenAnalysis={()=>openSubPage(setShowFullAnalysis)} onCloseAnalysis={()=>window.history.back()}
        onOpenWikiSearch={wikiOpeners.search}/>}
      {tab==='data' && <DataTab
        a={a}
        days={displayDays}
        rawDays={days}
        isDecoy={isDecoy}
        lock={lock}
        setLock={l=>saveAll({lock:l})}
        deleted={deleted}
        onImport={(mDays,mDel,mVisits,profile,mergeArchives)=>{
          // breastCheckReminder is not a saveAll field: fold it into this device's notifSettings.
          const {breastCheckReminder, ...fields}=profile||{};
          const notif=breastCheckReminder ? {notifSettings:withRestoredBreastCheckReminder(savedStateRef.current.notifSettings, breastCheckReminder, todayISO())} : {};
          // Merge-import UNIONS saved screening results against the raw on-device list (local wins).
          // savedStateRef, not the decoy-blanked display copy, so a merge under decoy keeps hers.
          const sr=mergeArchives&&mergeArchives.screeningResults
            ? {screeningResults:mergeScreeningResults(savedStateRef.current.screeningResults, mergeArchives.screeningResults)} : {};
          saveAll({days:mDays,deleted:mDel,doctorVisits:mVisits,...fields,...sr,...notif});
        }}
        lastExport={lastExport}
        setExport={()=>saveAll({lastExport:Date.now()})}
        doctorVisits={doctorVisits}
        setVisits={v=>saveAll({doctorVisits:sanitizeVisits(v)})}
        today={today}
        calSystem={calSystem}
        reportInclude={reportInclude}
        visitTicks={visitTicks}
        onToggleVisitTick={q=>setVisitTicks(v=>({...v,[q]:!v[q]}))}
        onWipe={wipeAll}
        ping={ping}
        // Export payload only. Under decoy the archives beside these were already blanked, but the
        // current method, EC, missed dose and pregnancy/delivery dates went into the file raw
        // (2026-10-14).
        contraception={displayContraception}
        contraceptionHistory={displayContraceptionHistory}
        emergencyContraception={isDecoy?null:emergencyContraception}
        missedContraceptionDose={isDecoy?null:missedContraceptionDose}
        postpartumSince={isDecoy?null:postpartumSince}
        postpartumBreastfeeding={isDecoy?false:postpartumBreastfeeding}
        postpartumHistory={displayPostpartumHistory}
        pregnantSince={isDecoy?null:pregnantSince}
        pregnancyHistory={displayPregnancyHistory}
        profile={displayProfile}
        profileName={profileName}
        setProfileName={n=>saveAll({profileName:sanitizeProfileName(n)})}
        tests={displayTests}
        doctors={displayDoctors}
        visitRecords={displayVisitRecords}
        mrsAssessments={displayMrsAssessments}
        enabledTabs={enabledTabs}
        onOpenReportPreview={()=>openSubPage(setShowReport)}
        onOpenTestsPage={()=>goTab('tests')}
        onOpenDoctorPage={()=>goTab('doctor')}
        breastChecks={displayBreastChecks}
        screeningResults={displayScreeningResults}
        // null under decoy, like the archive beside it: an export taken there must not say she uses this.
        breastCheckReminder={isDecoy ? null : {enabled:!!notifSettings.breastCheck, since:notifSettings.breastCheckSince||null}}
        onOpenBreastCheckPage={()=>goTab('breastcheck')}
        targetRow={pendingDataRow}
        onTargetRowOpened={()=>setPendingDataRow(null)}
      />}
      {tab==='doctor' && (
        <DoctorPage doctors={doctors} setDoctors={ds=>saveAll({doctors:sanitizeDoctors(ds)})}
          visitRecords={visitRecords} setVisitRecords={vr=>saveAll({visitRecords:sanitizeVisitRecords(vr)})}
          calSystem={calSystem} ping={ping} isDecoy={isDecoy} locale={locale}/>
      )}
      {tab==='tests' && (
        <TestsPage tests={tests} setTests={ts=>saveAll({tests:sanitizeTests(ts)})} calSystem={calSystem} ping={ping} isDecoy={isDecoy} analyzeResult={a}/>
      )}
      {tab==='breastcheck' && (
        <BreastCheckPage records={displayBreastChecks} schedule={breastCheckStatus} calSystem={calSystem} isDecoy={isDecoy} ping={ping}
          adolescent={breastCheckAdolescent(displayProfile, a)}
          reminder={{offered:breastCheckReminderOffered(displayProfile, a), needsProfile:displayProfile==null, enabled:notifSwitchShownOn({wanted:notifSettings.breastCheck, key:'breastCheck', permission:notifPermission}), onToggle:setBreastCheckReminder, onPermissionDenied:()=>ping(t('notifSettings.pushRelay.permissionDenied'), TOAST_ERROR)}}
          onSave={saveBreastCheck} onDelete={deleteBreastCheck} onFollowedUp={followUpBreastCheck}
          onOpenDoctor={()=>goTab('doctor')} onOpenProfile={()=>openSubPage(setShowProfileSettings)}/>
      )}
      {/* null, not a no-op: ActionCard renders its 'start guided exercise' button only when this
          prop is truthy, so a user who has turned the Rest tab off sees no button instead of a
          button that goes nowhere. Section 5's whole point was one canonical guided flow; a dead
          link to it is worse than the duplicated instructions it replaced. */}
      {/* Its routes reuse the existing sub-page openers and the day-tab request the fast log already
          uses, so nothing is relocated. (A line claiming Screening "reads DISPLAY state
          (displayMrsAssessments)" sat here until 2026-09-12, directly above the render that passes
          only `locale`, contradicting the comment on the next line. It described a prop that was
          never passed.) */}
      {/* Stateless by construction: it persists nothing, so it needs no decoy strip, no backup
          field and no wipe path. Only the locale, to pick the right instrument bundle. */}
      {tab==='screening' && <Screening locale={locale} onOpenBreastCheck={()=>goTab('breastcheck')}
        calSystem={calSystem} results={displayScreeningResults}
        onSaveResult={isDecoy?null:saveScreeningResult} onDeleteResult={isDecoy?null:deleteScreeningResult}
        onRestoreResult={isDecoy?null:restoreScreeningResult}/>}
      {tab==='games' && <Games games={games} onUpdate={patch=>saveAll({games:sanitizeGames({...games, ...patch})})} homeSignal={gamesHomeSignal} profileName={profileName}/>}
      {tab==='settings' && <Settings
        calSystem={calSystem} locale={locale} saveAll={saveAll} profile={displayProfile} a={a}
        theme={theme} saveTheme={saveTheme} notifSettings={notifSettings} lock={lock} isDecoy={isDecoy}
        enabledTabs={enabledTabs}
        setNotifSettings={setNotifSettings} ping={ping}
        onOpenProfileSettings={()=>openSubPage(setShowProfileSettings)} onOpenPrivacy={()=>openSubPage(setShowPrivacy)}
        onOpenBreastCheck={()=>goTab('breastcheck')}
        installPlatform={installPlatform} installIsInstallable={installIsInstallable}
        installIsStandalone={installIsStandalone} onInstallApp={installApp}
      />}
      </React.Suspense>

      {/* Bottom nav: three PINNED tabs plus whichever optional ones she has on, at most two.
          Order is Calendar / Insights / <optional…> / Data on purpose — Data stays last so its
          position never moves as tabs are toggled, and the optional ones grow into the middle.
          The ids come from OPTIONAL_TAB_IDS (engine.js), so the bar's order is the pool's order
          rather than the order she happened to tick the boxes. */}
      <nav className="nav" aria-label={t('app.nav.mainAria')}><div className="nav-inner">
        <button className={'tab'+(tab==='calendar'?' active':'')} onClick={()=>goTab('calendar')} aria-label={t('app.tabs.calendar')}><IcoCal/><span className="tab-label">{t('app.tabs.calendar')}</span></button>
        <button className={'tab'+(tab==='insights'?' active':'')} onClick={()=>goTab('insights')} aria-label={t('app.tabs.insights')}><IcoInsight/><span className="tab-label">{t('app.tabs.insights')}</span></button>
        {enabledTabs.includes('games')&&<button className={'tab'+(tab==='games'?' active':'')} onClick={()=>tab==='games'?setGamesHomeSignal(n=>n+1):goTab('games')} aria-label={t('app.tabs.games')}><IcoGame/><span className="tab-label">{t('app.tabs.games')}</span></button>}
        {enabledTabs.includes('screening')&&<button className={'tab'+(tab==='screening'?' active':'')} onClick={()=>goTab('screening')} aria-label={t('app.tabs.screening')}><IcoChecklist/><span className="tab-label">{t('app.tabs.screening')}</span></button>}
        <button className={'tab'+(tab==='data'?' active':'')} onClick={()=>goTab('data')} aria-label={t('app.tabs.data')}><IcoData/><span className="tab-label">{t('app.tabs.data')}</span></button>
      </div></nav>
      </div>

      {/* This only shows up when generating the PDF */}
      <div className="print-only">
        <MedicalReport a={a} days={displayDays} calSystem={calSystem} reportInclude={reportInclude} drspEnabled={drspEnabled} mrsAssessments={displayMrsAssessments} />
      </div>
    </>
  );
}

export default App;