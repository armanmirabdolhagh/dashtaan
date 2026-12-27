package com.dashtan.nativeapp.ui

import com.dashtan.nativeapp.ui.model.DataTabModel

import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.withContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.foundation.layout.width
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.ui.focus.focusRequester
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.notifications.NativePinTries
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.security.CoercionSafeStore

/**
 * Jetpack Compose native UI root for Dashtan (`android-native`).
 *
 * Implements Dashtan's core UX and coercion-safety rules from `AGENTS.md`, `src/calendarMonth.js`,
 * `src/cycleHeadline.js`, `src/narengi.js`, and `src/profileControls.js`:
 * - Persian/RTL (`LayoutDirection.Rtl`), Jalali-first, dark-mode-first palette.
 * - Aligns Day 1 of each Jalali month to its real Saturday-first weekday column (`firstDow` 0..6)
 *   and renders previous/next month `leadDays` and `trailDays` (`src/calendarMonth.js`).
 * - Uses `ForecastAndProfile.nextPeriodHeadline` (with leave-one-out accuracy range fallback) and
 *   `ForecastAndProfile.claimablePhase`.
 * - Uses `ForecastAndProfile.rankLogControls` for `FastLogPanel` so the empty state is ABSENCE,
 *   adolescent (`menarche`) users only see prompts on `menstrual`/`pms` or self-logged days, and
 *   decoy mode only offers `['flow']` when due/bleeding.
 */
class MainActivity : ComponentActivity() {
    companion object {
        /** setRecentsScreenshotEnabled arrived in Android 13 (API 33); below it, FLAG_SECURE while paused. */
        const val RECENTS_API = 33
    }

    override fun onPause() {
        // Before super: the recent-apps picture of a pre-13 phone is taken as the activity leaves the screen.
        if (android.os.Build.VERSION.SDK_INT < RECENTS_API) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (android.os.Build.VERSION.SDK_INT < RECENTS_API) window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AppContent.init(this)
        // Recent apps: Android 13+ shows no picture of her screen there. Older phones get FLAG_SECURE while the
        // app is in the background only (onPause/onResume), so her own screenshots still work while she uses it.
        if (android.os.Build.VERSION.SDK_INT >= RECENTS_API) setRecentsScreenshotEnabled(false)
        // The recent-apps title follows the disguised launcher name when she chose it.
        LauncherIcon.applyTaskLabel(this)
        // Her language before the channels are named (Android's notification settings show them).
        com.dashtan.nativeapp.i18n.I18n.setLocale(
            com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(this).displayPrefs.locale)
        com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.ensureChannels(this)
        com.dashtan.nativeapp.notifications.DashtanNotificationScheduler.scheduleDailyChecks(
            this, com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(this).notifSettings)
        val openPrivacyPolicy = intent?.getBooleanExtra(
            com.dashtan.nativeapp.notifications.PermissionsRationaleActivity.EXTRA_OPEN_PRIVACY_POLICY,
            false
        ) == true
        setContent {
            DashtanRootApp(initialOpenPrivacyPolicy = openPrivacyPolicy)
        }
    }
}

/**
 * The theme and the layout direction follow her display preferences (Settings: language, lamp).
 * Colours, type and shapes are the PWA's design system: ui/theme/DashtanTheme.kt.
 */
@Composable
fun DashtanDarkRtlTheme(locale: String = "fa", theme: String = "dark", content: @Composable () -> Unit) {
    val dir = if (isRtlLocale(locale)) LayoutDirection.Rtl else LayoutDirection.Ltr
    CompositionLocalProvider(LocalLayoutDirection provides dir, LocalLocale provides locale) {
        com.dashtan.nativeapp.ui.theme.DashtanMaterialTheme(theme = theme) {
            // Text with no explicit colour reads the design's text colour, as on the web page.
            CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
                content()
            }
        }
    }
}

val PINNED_TAB_IDS = listOf("calendar", "insights", "data")
val OPTIONAL_TAB_IDS = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.OPTIONAL_TAB_IDS
const val MAX_OPTIONAL_TABS = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.MAX_OPTIONAL_TABS
val DEFAULT_ENABLED_TABS = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DEFAULT_ENABLED_TABS

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashtanRootApp(initialOpenPrivacyPolicy: Boolean = false) {
    val context = androidx.compose.ui.platform.LocalContext.current
    // A first run has NO profile: that is what sends her through onboarding (needsProfileSetup).
    // Until 2026-10-23 this default carried a made-up "reproductive" profile, so onboarding never ran.
    val defaultVault = remember { CoercionSafeStore.VaultState(lastOpenedAtMillis = System.currentTimeMillis()) }
    var vaultState by remember {
        mutableStateOf(
            com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(context, defaultVault)
        )
    }
    fun updateVaultState(next: CoercionSafeStore.VaultState) {
        // The background check is the only writer of the push cadence, and it writes the stored vault,
        // not this copy: carry its value forward so a save from the screen never rolls it back (which
        // would restart the co-occurrence and backup reminders at day 0). A wipe does not come through here.
        val persisted = com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(context, next)
        val merged = next.copy(notifCadence = persisted.notifCadence)
        val scheduler = com.dashtan.nativeapp.notifications.DashtanNotificationScheduler
        val alarmsMoved = scheduler.alarmHours(merged.notifSettings) != scheduler.alarmHours(vaultState.notifSettings)
        vaultState = merged
        com.dashtan.nativeapp.notifications.NativeVaultPersistence.saveVaultState(context, merged)
        if (alarmsMoved) scheduler.scheduleDailyChecks(context, merged.notifSettings)
    }
    // A write that starts from the vault as it is NOW, not from a copy captured at some earlier
    // composition. Effects and lifecycle observers must use this: two of them firing before the next
    // recomposition each held the same stale copy, and the later save erased the earlier one (the
    // open stamp wiped the suggested doctors' seeding, 2026-11-08).
    fun modifyVaultState(transform: (CoercionSafeStore.VaultState) -> CoercionSafeStore.VaultState) = updateVaultState(transform(vaultState))

    // Language: the module locale (t() + digits) and the composition are written TOGETHER here,
    // the setAppLocale rule — module state alone schedules no redraw.
    val locale = vaultState.displayPrefs.locale
    remember(locale) {
        com.dashtan.nativeapp.i18n.I18n.setLocale(locale)
        com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.ensureChannels(context)
        locale
    }

    DashtanDarkRtlTheme(locale = locale, theme = vaultState.displayPrefs.theme) {
        DashtanAppBody(
            vaultState = vaultState,
            updateVaultState = ::updateVaultState,
            modifyVaultState = ::modifyVaultState,
            replaceVaultNoSave = { vaultState = it },
            initialOpenPrivacyPolicy = initialOpenPrivacyPolicy
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DashtanAppBody(
    vaultState: CoercionSafeStore.VaultState,
    updateVaultState: (CoercionSafeStore.VaultState) -> Unit,
    /** updateVaultState from the live vault: for effects and observers, which outlive the composition they captured. */
    modifyVaultState: ((CoercionSafeStore.VaultState) -> CoercionSafeStore.VaultState) -> Unit,
    replaceVaultNoSave: (CoercionSafeStore.VaultState) -> Unit,
    initialOpenPrivacyPolicy: Boolean,
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var isDecoyMode by remember { mutableStateOf(false) }
    var isLocked by remember { mutableStateOf(vaultState.pinHash != null) }
    // A PIN set just now locks at once (RelockPolicy.locksOnPinSet; App.jsx). Keyed on the vault, not on
    // the Settings button, so every way a PIN arrives behaves the same.
    var hadPin by remember { mutableStateOf(vaultState.pinHash != null) }
    androidx.compose.runtime.LaunchedEffect(vaultState.pinHash != null) {
        val nowHasPin = vaultState.pinHash != null
        if (com.dashtan.nativeapp.ui.model.RelockPolicy.locksOnPinSet(hadPin, nowHasPin)) isLocked = true
        hadPin = nowHasPin
    }
    // Re-lock after more than a minute in the background (App.jsx; model/RelockPolicy.kt).
    val hasPin by androidx.compose.runtime.rememberUpdatedState(vaultState.pinHash != null)
    // For the notification plan written when she leaves with her data open (NativeVaultPersistence).
    val liveVault by androidx.compose.runtime.rememberUpdatedState(vaultState)
    val lockedNow by androidx.compose.runtime.rememberUpdatedState(isLocked)
    val decoyNow by androidx.compose.runtime.rememberUpdatedState(isDecoyMode)
    val modifyVault by androidx.compose.runtime.rememberUpdatedState(modifyVaultState)
    val lifecycleOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
    androidx.compose.runtime.DisposableEffect(lifecycleOwner) {
        var hiddenAt = 0L
        var launched = false
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            when (event) {
                // Monotonic clock for the re-lock: the wall clock can be set back by whoever holds the phone.
                // Leaving with her data open: refresh the notification plan, which the background check needs once
                // this process is gone (the PIN layer closes her data to it). A no-op without a PIN layer.
                androidx.lifecycle.Lifecycle.Event.ON_STOP -> hiddenAt = android.os.SystemClock.elapsedRealtime().also {
                    if (!lockedNow && !decoyNow) com.dashtan.nativeapp.notifications.NativeVaultPersistence.refreshPlanInBackground(context, liveVault)
                }
                androidx.lifecycle.Lifecycle.Event.ON_START -> {
                    val shownAt = android.os.SystemClock.elapsedRealtime()
                    if (com.dashtan.nativeapp.ui.model.RelockPolicy.shouldRelock(hasPin, hiddenAt, shownAt)) isLocked = true
                    // The open stamp is a calendar fact (days since she last opened the app), so it keeps the wall clock.
                    val now = System.currentTimeMillis()
                    hiddenAt = 0L
                    // App.jsx's lastOpenedAt stamp (the stale-app warning's clock), on the open and on return.
                    val isLaunch = !launched
                    modifyVault { v -> NotificationsAndWidgets.openStamp(v.lastOpenedAtMillis, now, isLaunch)?.let { v.copy(lastOpenedAtMillis = it) } ?: v }
                    launched = true
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    // The Health Connect rationale link opens the privacy page itself (Settings → «حریم خصوصی»).
    val initialTab = if (initialOpenPrivacyPolicy) "settings" else "calendar"
    var activeTab by remember { mutableStateOf(initialTab) }
    var tabHistory by remember { mutableStateOf(listOf(initialTab)) }
    var selectedDateISO by remember { mutableStateOf<String?>(null) }
    var showCycleAnalysis by remember { mutableStateOf(false) }
    var showPrivacy by remember { mutableStateOf(initialOpenPrivacyPolicy) }
    var showMrs by remember { mutableStateOf(false) }
    // The wiki as a page over everything (WikiPage.jsx): an article, the search, or the danger-sign check.
    var wikiTarget by remember { mutableStateOf<WikiTarget?>(null) }
    /** A Settings card to open on arrival (the fast log's «تکمیل پروفایل من»); any tab change clears it. */
    // «پروفایل من» is a page, as ProfileSettings.jsx is (2026-11-05; it used to open in place).
    var showProfile by remember { mutableStateOf(false) }
    // DataTab.jsx visitTicks: the questions she has asked at the visit. Memory only; cleared on lock.
    var visitTicks by remember { mutableStateOf(setOf<String>()) }
    androidx.compose.runtime.LaunchedEffect(isLocked) { if (isLocked) visitTicks = emptySet() }
    // Locking closes her data (PinVault, 2026-11-12): from here until she unlocks the screen holds only the
    // shell, and any save writes nothing but the shell. Without a PIN layer this returns null and nothing changes.
    androidx.compose.runtime.LaunchedEffect(isLocked) {
        if (isLocked) com.dashtan.nativeapp.notifications.NativeVaultPersistence.lock(context, vaultState)?.let(replaceVaultNoSave)
    }
    // The guided tour: the screen it is about, or null. firstTourPending is set only by finishing onboarding.
    var tourScreen by remember { mutableStateOf<String?>(null) }
    // The guides drawer (HelpGuideModal.jsx), opened from the tour card on that tour's screen.
    var helpGuideScreen by remember { mutableStateOf<String?>(null) }
    var firstTourPending by remember { mutableStateOf(false) }
    // Locking (the quick-lock from any surface, or the re-lock) closes what covered the header, so unlocking, into
    // decoy too, never reopens it (iOS AppNavigationState.isLocked does the same). The drawers' own state leaves with them.
    androidx.compose.runtime.LaunchedEffect(isLocked) {
        if (isLocked) { selectedDateISO = null; helpGuideScreen = null; tourScreen = null }
    }
    val tourTargets = remember { androidx.compose.runtime.mutableStateMapOf<Int, androidx.compose.ui.geometry.Rect>() }
    // POST_NOTIFICATIONS (Android 13+), asked when she turns a reminder on, as the PWA asks the browser.
    var permissionCallback by remember { mutableStateOf<((Boolean) -> Unit)?>(null) }
    val permissionLauncher = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestPermission()
    ) { granted -> permissionCallback?.invoke(granted); permissionCallback = null }
    fun requestNotificationPermission(onResult: (Boolean) -> Unit) {
        if (com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.hasNotificationPermission(context)) return onResult(true)
        if (android.os.Build.VERSION.SDK_INT < 33) return onResult(false) // switched off in system settings; no prompt exists
        permissionCallback = onResult
        permissionLauncher.launch(android.Manifest.permission.POST_NOTIFICATIONS)
    }
    val snackbar = remember { androidx.compose.material3.SnackbarHostState() }
    // The one haptic helper's view (Haptics.kt): saveDay and deleteYear pulse as App.jsx's toggleDay/deleteDays do.
    val hostView = androidx.compose.ui.platform.LocalView.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    fun pingText(text: String) { scope.launch { snackbar.showSnackbar(text) } }
    // A ping does not outlive a lock. The host is not on screen while locked, so its timer would only
    // start after the unlock and replay the ping then; the PWA's toast runs out behind its lock screen.
    androidx.compose.runtime.LaunchedEffect(isLocked) { if (isLocked) snackbar.currentSnackbarData?.dismiss() }
    fun ping(key: String) = pingText(com.dashtan.nativeapp.i18n.I18n.t(key))

    // Insights.jsx's year trashcan (App.jsx deleteDays): the RAW days of that calendar year, tombstoned in one
    // write. Refused under decoy here, in the action, not only by hiding the button: from the decoy view it
    // would destroy sex, notes and DRSP she cannot see.
    fun deleteYear(year: Int): Int {
        if (isDecoyMode) return 0
        val model = com.dashtan.nativeapp.ui.model.YearReportModel
        val isos = model.datesInYear(vaultState.days, year, vaultState.displayPrefs.calSystem)
        val (next, removed) = model.withDaysDeleted(vaultState, isos, System.currentTimeMillis())
        if (removed > 0) { updateVaultState(next); Haptics.pulse(hostView, com.dashtan.nativeapp.ui.model.HapticRule.TICK) }
        return removed
    }

    // Reminders are on by default, but Android 13+ delivers none until she allows them, and it used to be asked only when
    // she switched one on (2026-12-23, fix list P15): most women were never asked. Since 2026-12-25 (web NotifPermissionCard)
    // the app no longer opens the system dialog by itself: a card on Calendar explains first, and her tap asks. Once ever;
    // Settings still asks when she turns a reminder on.
    val seenTours = vaultState.seenTours
    val setupDone = !CoercionSafeStore.needsProfileSetup(vaultState.profile) && !vaultState.onboardingPending
    var notifPermissionTick by remember { mutableStateOf(0) }
    val notifPermissionUndecided = remember(notifPermissionTick) {
        android.os.Build.VERSION.SDK_INT >= 33 &&
            !com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.hasNotificationPermission(context)
    }
    val notifAskDue = com.dashtan.nativeapp.ui.model.NotifPermissionPrompt.isDue(
        com.dashtan.nativeapp.ui.model.NotifPermissionPrompt.State(isLocked, isDecoyMode, setupDone, seenTours, vaultState.notifSettings,
            notifPermissionUndecided, activeTab))
    fun markNotifAsked() {
        modifyVault { v -> v.copy(seenTours = v.seenTours + com.dashtan.nativeapp.ui.model.NotifPermissionPrompt.ASKED) }
    }
    val notifAsk = if (!notifAskDue) null else NotifAsk(
        onAllow = {
            markNotifAsked()
            requestNotificationPermission { granted ->
                notifPermissionTick++
                if (!granted) ping("notifSettings.pushRelay.permissionDenied")
            }
        },
        // «فعلاً نه»: nothing is switched off; Settings shows each reminder off while the phone has given no permission.
        onLater = { markNotifAsked() },
    )

    // «پشتیبان خودکار ماهانه» (AutoBackup): at a real unlock once the month is up, after setup, after «الان پشتیبان
    // بگیر». Never under decoy, never locked, never before onboarding. The result is recorded only if she is still in
    // her real vault: a switch to decoy mid-write must not stamp the decoy copy.
    val autoBackup = vaultState.autoBackup
    androidx.compose.runtime.LaunchedEffect(isLocked, isDecoyMode, autoBackup.enabled, autoBackup.folder, autoBackup.lastSuccessMillis, autoBackup.lastFailedMillis) {
        val now = System.currentTimeMillis()
        val needsOnboarding = CoercionSafeStore.needsProfileSetup(vaultState.profile) || vaultState.onboardingPending
        if (!com.dashtan.nativeapp.ui.model.AutoBackup.mayRun(vaultState.autoBackup, now, isDecoyMode, isLocked, needsOnboarding)) return@LaunchedEffect
        val ok = com.dashtan.nativeapp.notifications.NativeAutoBackup.run(context, vaultState)
        if (lockedNow || decoyNow) return@LaunchedEffect
        modifyVault { v -> v.copy(autoBackup = if (ok) com.dashtan.nativeapp.ui.model.AutoBackup.succeeded(v.autoBackup, now) else com.dashtan.nativeapp.ui.model.AutoBackup.failed(v.autoBackup, now)) }
    }

    // Drain pending widget quick-logs safely (never in decoy, never overwriting existing days, <= 3 days old)
    androidx.compose.runtime.LaunchedEffect(isDecoyMode, isLocked) {
        if (!isLocked && !isDecoyMode) {
            val pending = com.dashtan.nativeapp.notifications.NativeWidgetStore.takePending(context)
            if (pending.isNotEmpty()) {
                val applicable = NotificationsAndWidgets.selectApplicablePendingLogs(
                    logs = pending,
                    days = vaultState.days,
                    today = DateCore.todayISO(),
                    isDecoy = false
                )
                if (applicable.isNotEmpty()) {
                    val updatedDays = vaultState.days.toMutableMap()
                    val now = System.currentTimeMillis()
                    for (iso in applicable) {
                        updatedDays[iso] = DayEntry(flow = "medium", modifiedAt = now)
                    }
                    updateVaultState(vaultState.copy(days = updatedDays))
                }
            }
        }
    }

    BackHandler(enabled = selectedDateISO != null || wikiTarget != null || showCycleAnalysis || showPrivacy || showMrs || showProfile || tabHistory.size > 1) {
        if (selectedDateISO != null) {
            selectedDateISO = null
        } else if (wikiTarget != null) {
            wikiTarget = null
        } else if (showMrs) {
            showMrs = false
        } else if (showProfile) {
            showProfile = false
        } else if (showPrivacy) {
            showPrivacy = false
        } else if (showCycleAnalysis) {
            showCycleAnalysis = false
        } else if (tabHistory.size > 1) {
            val updated = tabHistory.dropLast(1)
            tabHistory = updated
            activeTab = updated.last()
        }
    }

    fun navigateTab(tabId: String) {
        showProfile = false
        wikiTarget = null
        showCycleAnalysis = false
        showPrivacy = false
        showMrs = false
        if (tabId != activeTab) {
            activeTab = tabId
            tabHistory = tabHistory + tabId
        }
    }

    val displayVault = remember(vaultState, isDecoyMode) {
        CoercionSafeStore.displayVaultState(vaultState, isDecoy = isDecoyMode, forExport = false)
    }
    val displayDays = displayVault.days
    // App.jsx saveScreeningResult / deleteScreeningResult (2026-12-16). Saved ONLY from the result screen's
    // save tap; both read the decoy flag at the moment of the tap and refuse under decoy, writing nothing.
    // They start from the live vault (modifyVaultState), so an undo right after a save sees the save.
    fun saveScreeningResult(toolId: String, summary: com.dashtan.nativeapp.engine.ScreeningResults.Summary): String? {
        if (isDecoyMode) return null
        var savedId: String? = null
        val req = com.dashtan.nativeapp.ui.model.ScreeningArchive.SaveRequest(toolId, summary, DateCore.todayISO(),
            com.dashtan.nativeapp.ui.model.MrsArchive.newId(System.currentTimeMillis()), isDecoy = isDecoyMode)
        modifyVaultState { v -> com.dashtan.nativeapp.ui.model.ScreeningArchive.save(v, req)?.also { savedId = it.id }?.state ?: v }
        return savedId
    }
    // Delete keeps what it removed (and where) for the page's undo; no ping, the page shows the line (2026-12-16).
    val lastDeletedScreening = remember { arrayOfNulls<com.dashtan.nativeapp.ui.model.ScreeningArchive.Removed>(1) }
    fun deleteScreeningResult(id: String): Boolean {
        if (isDecoyMode) return false
        var done = false
        modifyVaultState { v ->
            com.dashtan.nativeapp.ui.model.ScreeningArchive.delete(v, id, isDecoy = isDecoyMode)
                ?.also { done = true; lastDeletedScreening[0] = it.removed }?.state ?: v
        }
        return done
    }
    fun restoreScreeningResult(id: String): Boolean {
        if (isDecoyMode) return false
        val last = lastDeletedScreening[0]
        if (last == null || last.record.id != id) return false
        lastDeletedScreening[0] = null
        var done = false
        val req = com.dashtan.nativeapp.ui.model.ScreeningArchive.RestoreRequest(last, id, isDecoy = isDecoyMode)
        modifyVaultState { v -> com.dashtan.nativeapp.ui.model.ScreeningArchive.restore(v, req)?.also { done = true } ?: v }
        return done
    }
    val displayProfile = displayVault.profile
    // Every way into the wiki is absent under decoy (App.jsx wikiOpeners), and the page closes when she locks
    // or the decoy view comes up: what the decoy view cannot reach, it must not find left open either.
    val wikiAudience = remember { com.dashtan.nativeapp.ui.model.WikiModel.parseAudience(AppContent.readAsset(context, "content/wiki.audience.json")) }
    androidx.compose.runtime.LaunchedEffect(isLocked, isDecoyMode) { if (isLocked || isDecoyMode) wikiTarget = null }
    val openWiki: ((WikiTarget) -> Unit)? = if (isDecoyMode) null else ({ t -> wikiTarget = t })
    val analysis = remember(displayVault) {
        CycleEngine.analyze(
            days = displayDays,
            trackingGoal = displayVault.trackingGoal,
            cycleStage = displayVault.cycleStage,
            perimenopauseFlag = displayVault.perimenopauseFlag,
            postpartum = displayVault.postpartum,
            pregnantSince = displayVault.pregnantSince,
            contraceptionState = displayVault.contraceptionState,
            contraceptionEvents = displayVault.contraceptionEvents,
            menarcheApprox = displayProfile?.menarcheApprox,
            pregnancyHistory = displayVault.pregnancyHistory,
            intents = displayProfile?.intents
        )
    }
    // App.jsx's load-time seeding of the suggested doctors: once ever, Persian only (until then the flag stays
    // off, so switching to Persian later seeds them). Names she already has are skipped.
    androidx.compose.runtime.LaunchedEffect(vaultState.defaultDoctorsSeeded, vaultState.displayPrefs.locale) {
        if (!vaultState.defaultDoctorsSeeded && com.dashtan.nativeapp.ui.model.ArchiveModel.showsSuggested(vaultState.displayPrefs.locale)) {
            val suggested = AppContent.readAsset(context, "content/defaultDoctors.json")?.let(com.dashtan.nativeapp.ui.model.ArchiveModel::parseSuggested).orEmpty()
            modifyVaultState { v ->
                if (v.defaultDoctorsSeeded) v
                else v.copy(defaultDoctorsSeeded = true, backupPassthroughJson = com.dashtan.nativeapp.ui.model.ArchiveModel.withDoctors(v.backupPassthroughJson,
                    com.dashtan.nativeapp.ui.model.ArchiveModel.seeded(com.dashtan.nativeapp.ui.model.ArchiveModel.doctors(v.backupPassthroughJson), suggested)))
            }
        }
    }
    // The missed-dose toggle (App.jsx onMissedDoseToggle), shared by the day sheet and «پروفایل من».
    // Refused under decoy: it would overwrite a real record the decoy view cannot see.
    fun toggleMissedDose() {
        if (isDecoyMode) return
        val ev = vaultState.contraceptionEvents ?: CycleEngine.ContraceptionEvents()
        updateVaultState(vaultState.copy(contraceptionEvents = ev.copy(
            missedDose = if (analysis.missedDoseManuallyActive) null else CycleEngine.MissedDoseEvent(loggedOn = DateCore.todayISO()))))
    }

    // Keep home-screen widget snapshot synchronized with current state & decoy redaction
    androidx.compose.runtime.LaunchedEffect(analysis, displayDays, isDecoyMode, vaultState.widgetDetail, isLocked, vaultState.displayPrefs.locale) {
        // Locked, the screen holds only the shell: the widget keeps what it showed rather than going blank.
        if (isLocked) return@LaunchedEffect
        val snap = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(
            a = analysis,
            days = displayDays,
            today = DateCore.todayISO(),
            isDecoy = isDecoyMode,
            widgetDetail = vaultState.widgetDetail
        )
        com.dashtan.nativeapp.notifications.NativeWidgetStore.writeSnapshot(context, snap)
    }

    if (isLocked) {
        PinUnlockScreen(
            vaultState = vaultState,
            // What the PIN unlocks (PinVault): her data for the real PIN, the decoy copy for the decoy one. The slow
            // key work runs in the background and opens nothing; the returned step opens it (prepareReal).
            prepareSession = { outcome, pin ->
                val persistence = com.dashtan.nativeapp.notifications.NativeVaultPersistence
                if (outcome == CoercionSafeStore.PinVerifyOutcome.DecoyUnlock) ({ persistence.openDecoy(context) }) else persistence.prepareReal(context, pin)
            },
            onUnlockReal = { opened ->
                opened?.let(replaceVaultNoSave)
                isDecoyMode = false
                isLocked = false
            },
            onUnlockDecoy = { opened ->
                com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(context)
                opened?.let(replaceVaultNoSave)
                isDecoyMode = true
                isLocked = false
            }
        )
        return
    }

    // First run (App.jsx `!onboarded`). Keyed on the DISPLAY profile being null, never on
    // `completedAt == null`: under decoy displayProfile is DECOY_PROFILE, whose completedAt is null,
    // and a completedAt test would walk someone under coercion into the profile questions.
    // Settings «شروع دوباره» (onboardingPending) runs it again, never under decoy (PrivacyModel.showsOnboarding).
    if (com.dashtan.nativeapp.ui.model.PrivacyModel.showsOnboarding(CoercionSafeStore.needsProfileSetup(displayProfile), vaultState.onboardingPending, isDecoyMode)) {
        // The first question's language switch writes the same field as Settings' language row (App.jsx
        // passes setAppLocale), so the choice is hers at once and survives a closed app mid-onboarding.
        // It also brings that language's calendar (SettingsModel.defaultCalSystemFor); Settings' row does not.
        OnboardingScreen(
            locale = vaultState.displayPrefs.locale,
            onLocaleChange = { l ->
                updateVaultState(vaultState.copy(displayPrefs = vaultState.displayPrefs.copy(
                    locale = l, calSystem = com.dashtan.nativeapp.ui.model.SettingsModel.defaultCalSystemFor(l))))
            },
        ) { draft ->
            val hadDays = vaultState.days.isNotEmpty()
            updateVaultState(com.dashtan.nativeapp.ui.model.OnboardingFlow.applyTo(vaultState, draft, DateCore.todayISO()).copy(onboardingPending = false))
            firstTourPending = true
            ping(com.dashtan.nativeapp.ui.model.OnboardingFlow.welcomePingKey(draft, DateCore.todayISO(), hadDays))
        }
        return
    }

    val enabledOptionalTabs = com.dashtan.nativeapp.ui.model.EnabledTabs.read(vaultState.backupPassthroughJson)
    // Calendar / Insights / <optional, in pool order> / Data: Data stays last so its position never
    // moves as optional tabs are toggled (App.jsx nav).
    val navTabs = listOf("calendar", "insights") + OPTIONAL_TAB_IDS.filter { it in enabledOptionalTabs } + "data"

    /** toggleDay: the display entry she edited, made safe for decoy and stamped, saved at once. */
    fun saveDay(iso: String, editedDisplayEntry: DayEntry) {
        val rawExisting = vaultState.days[iso]
        val safeEntry = CoercionSafeStore.preserveDecoyHiddenNested(
            rawExisting = rawExisting,
            editedFromDisplay = editedDisplayEntry.copy(modifiedAt = System.currentTimeMillis()),
            isDecoy = isDecoyMode
        )
        val updatedDays = vaultState.days.toMutableMap()
        val updatedDeleted = vaultState.deleted.toMutableMap()
        val now = System.currentTimeMillis()
        if (CycleEngine.hasLoggedDay(safeEntry)) {
            updatedDays[iso] = safeEntry
            updatedDeleted.remove(iso)
        } else {
            updatedDays.remove(iso)
            if (rawExisting != null) updatedDeleted[iso] = now
        }
        updateVaultState(vaultState.copy(days = updatedDays, deleted = updatedDeleted))
        Haptics.dayWrite(hostView, rawExisting, updatedDays[iso])
    }

    // One list for the notification centre and the bell's unread dot, as App.jsx's notifItems.
    val quotes = remember(vaultState.displayPrefs.locale) {
        AppContent.readAsset(context, "content/quotes.${com.dashtan.nativeapp.i18n.I18n.baseLanguage(com.dashtan.nativeapp.i18n.I18n.locale)}.json")
            ?.let { runCatching { kotlinx.serialization.json.Json.decodeFromString<List<String>>(it) }.getOrNull() }.orEmpty()
    }
    val centreNow = java.time.LocalDateTime.now()
    val centreCards = com.dashtan.nativeapp.ui.model.FeedModel.centreCards(com.dashtan.nativeapp.ui.model.FeedModel.Centre(
        a = analysis, days = displayDays, vault = vaultState, isDecoy = isDecoyMode, today = DateCore.todayISO(),
        nowMillis = System.currentTimeMillis(), localHour = centreNow.hour, localDayOfMonth = centreNow.dayOfMonth, quotes = quotes,
    ))
    val unreadNotifs = com.dashtan.nativeapp.ui.model.FeedModel.unreadCount(centreCards, DateCore.todayISO(), vaultState.notifRead)

    // App.jsx: the bell and the gear go back when their own tab is already open.
    fun goBackOrOpen(tabId: String) {
        if (activeTab == tabId && tabHistory.size > 1) {
            showProfile = false; showPrivacy = false; showMrs = false
            tabHistory = tabHistory.dropLast(1)
            activeTab = tabHistory.last()
        } else navigateTab(tabId)
    }
    val pageSurface = when {
        activeTab == "notifications" -> com.dashtan.nativeapp.ui.theme.PageSurface.Cream
        activeTab == "report" -> com.dashtan.nativeapp.ui.theme.PageSurface.Cream
        activeTab == "settings" && (showPrivacy || showMrs || showProfile) -> com.dashtan.nativeapp.ui.theme.PageSurface.Cream
        activeTab == "settings" -> com.dashtan.nativeapp.ui.theme.PageSurface.Settings
        else -> com.dashtan.nativeapp.ui.theme.PageSurface.Default
    }

    // The header's quick-lock, and the same action for everything that covers the header (QuickLock.kt): set once
    // here so no drawer, sheet or page can be given a different gate. Null without a PIN, decoy PIN included.
    val quickLock: (() -> Unit)? = if (vaultState.pinHash != null) ({ isLocked = true }) else null
    androidx.compose.runtime.CompositionLocalProvider(LocalQuickLock provides quickLock) {
    Box(Modifier.fillMaxSize().background(com.dashtan.nativeapp.ui.theme.PageSurfaces.background(pageSurface))) {
        // «پروفایل من», the MRS page and the doctor report cover the whole screen, header and nav included, as
        // their .notif-page does. Privacy stays under the header: in the PWA it is a drawer with its close button at the foot.
        val fullScreenPage = (activeTab == "settings" && (showProfile || showMrs) && !isDecoyMode) || activeTab == "report"
        Column(Modifier.fillMaxSize()) {
            if (!fullScreenPage) AppHeader(
                onNotifications = { goBackOrOpen("notifications") },
                onSettings = { goBackOrOpen("settings") },
                onQuickLock = quickLock,
                unreadNotifs = unreadNotifs,
                onHelp = { tourScreen = com.dashtan.nativeapp.ui.model.TourModel.tabToScreen(activeTab) },
                activeTab = activeTab,
            )
        Box(modifier = Modifier.fillMaxWidth().weight(1f)) {
            CompositionLocalProvider(LocalProfileName provides DataTabModel.profileName(vaultState.backupPassthroughJson)) {
            when (activeTab) {
                "calendar" -> CalendarScreen(
                    analysis = analysis,
                    displayDays = displayDays,
                    isDecoy = isDecoyMode,
                    onSelectDay = { iso -> selectedDateISO = iso },
                    calSystem = vaultState.displayPrefs.calSystem,
                    onTourTarget = { step, rect -> tourTargets[step] = rect },
                    sections = CalendarSectionsRequest(vaultState, isDecoyMode, AppContent.catalog(context), updateVaultState),
                    wiki = openWiki?.let { open -> CalendarWiki(
                        onOpenArticle = { open(WikiTarget.Article(it)) }, onStartCheck = { open(WikiTarget.Check(it)) }) },
                    onLogPeriodToday = {
                        val t = DateCore.todayISO()
                        saveDay(t, (displayDays[t] ?: DayEntry()).copy(flow = "medium"))
                        ping("calendar.empty.loggedPing")
                    },
                    onOpenBell = { navigateTab("notifications") },
                    notifAsk = notifAsk,
                )
                "insights" -> if (showCycleAnalysis) {
                    val catalog = AppContent.catalog(context)
                    val lang = com.dashtan.nativeapp.i18n.I18n.baseLanguage(com.dashtan.nativeapp.i18n.I18n.locale)
                    val guide = com.dashtan.nativeapp.ui.model.AnalysisModel.parseGuide(
                        AppContent.readAsset(context, "content/irregularGuide.$lang.json") ?: AppContent.readAsset(context, "content/irregularGuide.fa.json"))
                    val calSystem = displayVault.displayPrefs.calSystem
                    CycleAnalysisScreen(
                        blocks = com.dashtan.nativeapp.ui.model.AnalysisModel.build(com.dashtan.nativeapp.ui.model.AnalysisModel.Request(
                            analysis, displayDays, calSystem, displayVault.drspEnabled == true, catalog, guide)),
                        calSystem = calSystem, onBack = { showCycleAnalysis = false },
                        onNoMissedPeriod = { start, on -> saveDay(start, (displayDays[start] ?: DayEntry()).copy(noMissedPeriod = on)) })
                } else {
                    InsightsScreen(
                        request = com.dashtan.nativeapp.ui.model.InsightsModel.Request(
                            a = analysis, days = displayDays, today = DateCore.todayISO(), profile = displayProfile,
                            trackingGoal = displayVault.trackingGoal, calSystem = displayVault.displayPrefs.calSystem,
                            enabledTabs = enabledOptionalTabs.toList(), noteDismissals = vaultState.noteDismissals,
                            mrsAssessments = com.dashtan.nativeapp.ui.model.MrsArchive.visible(vaultState.backupPassthroughJson, isDecoyMode),
                        ),
                        actions = InsightsActions(
                            onDismissNote = { id ->
                                updateVaultState(vaultState.copy(noteDismissals = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
                                    .withNoteDismissed(vaultState.noteDismissals, id, analysis.lastStart)))
                            },
                            onOpenTab = ::navigateTab,
                            onOpenAnalysis = { showCycleAnalysis = true },
                            onDeleteYear = if (isDecoyMode) null else ::deleteYear,
                            onPing = ::pingText,
                            onOpenWikiSearch = openWiki?.takeIf { com.dashtan.nativeapp.ui.model.WikiMoments.showsInsightsSearch(isDecoyMode) }
                                ?.let { open -> { open(WikiTarget.Search) } },
                        ),
                    )
                }
                "data" -> DataScreen(
                    vault = vaultState,
                    isDecoy = isDecoyMode,
                    actions = DataScreenActions(
                        onReplaceVault = updateVaultState,
                        onPing = ::ping,
                        onWipeAll = {
                            // Refused under decoy here too, not only by the row's absence (App.wipeAll).
                            if (DataTabModel.canWipe(isDecoyMode)) {
                                com.dashtan.nativeapp.notifications.NativeVaultPersistence.wipe(context)
                                com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(context)
                                com.dashtan.nativeapp.notifications.NativeWidgetStore.wipe(context)
                                com.dashtan.nativeapp.notifications.NativeAttachmentStore.files(context).wipe()
                                // The monthly backup stops and gives its folder back; the file there stays
                                // (2026-12-18), and the wipe question said so.
                                com.dashtan.nativeapp.notifications.NativeAutoBackup.releaseFolder(context, vaultState.autoBackup.folder)
                                replaceVaultNoSave(CoercionSafeStore.wipeAll(vaultState))
                            }
                        },
                        onOpenTab = ::navigateTab,
                        visitPrep = VisitPrep(
                            com.dashtan.nativeapp.ui.model.VisitBriefModel.brief(com.dashtan.nativeapp.ui.model.VisitBriefModel.Request(
                                analysis, displayDays, DateCore.todayISO(), vaultState.displayPrefs.calSystem, "sex" in vaultState.reportInclude, AppContent.catalog(context))),
                            visitTicks,
                        ) { q -> visitTicks = if (q in visitTicks) visitTicks - q else visitTicks + q },
                    ),
                )
                "report" -> ReportScreen(ReportRequest(vaultState, isDecoyMode, analysis, displayDays, updateVaultState, onClose = {
                    // The header's ×: the same step back the system back gesture takes.
                    if (tabHistory.size > 1) { tabHistory = tabHistory.dropLast(1); activeTab = tabHistory.last() } else navigateTab("data")
                }))
                "doctor" -> DoctorScreen(ArchiveRequest(vaultState, isDecoyMode, analysis, updateVaultState, ::ping))
                "tests" -> TestsScreen(ArchiveRequest(vaultState, isDecoyMode, analysis, updateVaultState, ::ping))
                "breastcheck" -> BreastCheckScreen(BreastCheckRequest(
                    vault = vaultState, isDecoy = isDecoyMode, analysis = analysis, profile = displayProfile,
                    onReplaceVault = updateVaultState, onPing = ::ping, onOpenTab = ::navigateTab,
                    requestNotificationPermission = ::requestNotificationPermission,
                ))
                "games" -> RestScreen(vaultState.gamesJson) { updateVaultState(vaultState.copy(gamesJson = it)) }
                "screening" -> ScreeningScreen(ScreeningRequest(
                    // The display copy: empty under decoy, so no card line, no list and no count there.
                    results = displayVault.screeningResults, calSystem = vaultState.displayPrefs.calSystem,
                    // Absent under decoy (no button), and each action refuses under decoy too (ScreeningArchive).
                    onSave = if (isDecoyMode) null else ::saveScreeningResult,
                    onDelete = if (isDecoyMode) null else ::deleteScreeningResult,
                    onRestore = if (isDecoyMode) null else ::restoreScreeningResult,
                    onOpenBreastCheck = { navigateTab("breastcheck") },
                ))
                "notifications" -> NotificationsScreen(centreCards, vaultState, isDecoyMode, updateVaultState,
                    lateArticle = openWiki?.let { open ->
                        val link = com.dashtan.nativeapp.ui.model.WikiMoments.lateLink(
                            com.dashtan.nativeapp.ui.model.WikiMoments.readsAsAdolescent(analysis, displayProfile?.lifeStage, wikiAudience))
                        LateArticleLink(link.label) { open(WikiTarget.Article(link.article)) }
                    }) { action ->
                    navigateTab(com.dashtan.nativeapp.ui.model.FeedModel.actionTab(action))
                    // App.jsx opens «پروفایل من» itself for these, not just the Settings tab.
                    if (action in com.dashtan.nativeapp.ui.model.FeedExtras.PROFILE_PROPOSAL_ACTIONS && !isDecoyMode) showProfile = true
                }
                "settings" -> if (showPrivacy) {
                    val safety = remember(vaultState.displayPrefs.locale) {
                        AppContent.readAsset(context, "content/safety.${com.dashtan.nativeapp.i18n.I18n.baseLanguage(com.dashtan.nativeapp.i18n.I18n.locale)}.json")
                            ?.let { runCatching { kotlinx.serialization.json.Json.decodeFromString<Map<String, String>>(it) }.getOrNull() }
                    }
                    PrivacyScreen(safety = safety, onClose = { showPrivacy = false })
                } else if (showMrs && !isDecoyMode) {
                    MrsScreen(vaultState, updateVaultState) { showMrs = false }
                } else SettingsScreen(SettingsRequest(
                    vault = vaultState, isDecoy = isDecoyMode, analysis = analysis,
                    onReplaceVault = updateVaultState, onPing = ::ping,
                    onOpenPrivacy = { showPrivacy = true },
                    requestNotificationPermission = ::requestNotificationPermission,
                    onMissedDoseToggle = ::toggleMissedDose,
                    onOpenMrs = { showMrs = true },
                    onOpenProfile = { showProfile = true },
                    showProfile = showProfile && !isDecoyMode,
                    onCloseProfile = { showProfile = false },
                    onOpenWikiArticle = openWiki?.let { open -> { id: String -> open(WikiTarget.Article(id)) } },
                    onOpenBreastCheck = { navigateTab("breastcheck") },
                ))
            }
            }
        }

        }
        if (!fullScreenPage) FloatingNav(navTabs, activeTab, ::navigateTab, Modifier.align(Alignment.BottomCenter), surface = pageSurface)

        wikiTarget?.let { target ->
            WikiPageScreen(WikiPageRequest(target, isDecoy = isDecoyMode, lifeStage = displayProfile?.lifeStage,
                // The «آزمایشی» answers from her own data: built only outside decoy (App.jsx `personal`).
                notes = if (isDecoyMode) null else articleNoteContext(ArticleNoteRequest(
                    com.dashtan.nativeapp.ui.model.WikiMoments.Reader(analysis, DateCore.todayISO(), displayProfile?.lifeStage, wikiAudience),
                    displayVault.displayPrefs.calSystem, displayVault.drspEnabled == true) { path -> wikiTarget = WikiTarget.Check(path) }),
                onClose = { wikiTarget = null }))
        }

        // App.jsx's first-run effect: the Calendar tour opens by itself once, right after onboarding.
        androidx.compose.runtime.LaunchedEffect(firstTourPending, isDecoyMode, isLocked, activeTab, vaultState.seenTours) {
            if (com.dashtan.nativeapp.ui.model.TourModel.shouldAutoOpenCalendar(com.dashtan.nativeapp.ui.model.TourModel.AutoOpen(
                    firstTourPending, isDecoyMode, isLocked, activeTab, vaultState.seenTours))) {
                updateVaultState(vaultState.copy(seenTours = vaultState.seenTours + "calendar"))
                firstTourPending = false
                tourScreen = "calendar"
            }
        }
        // Pings sit UNDER the tour and the guides drawer, as the PWA's .toast (z 60) does under its
        // overlays (70, 9999): a welcome ping must not cover the first tour's card.
        androidx.compose.material3.SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(bottom = 96.dp))
        tourScreen?.let { id ->
            val screen = AppContent.catalog(context).helpScreens.firstOrNull { it.id == id }
            if (screen != null) TourOverlay(TourRequest(screen, targets = if (id == "calendar") tourTargets else emptyMap(),
                onClose = { tourScreen = null }, onOpenCatalog = { tourScreen = null; helpGuideScreen = id }))
        }
        helpGuideScreen?.let { id -> HelpGuideDrawer(AppContent.catalog(context), id, onClose = { helpGuideScreen = null }) }

        selectedDateISO?.let { iso ->
            // Material's sheet already turns an upward scroll of the half-open sheet into opening it
            // (its nested-scroll connection consumes the drag before the content scrolls) — the PWA's
            // peek behaviour (DaySheet.jsx, 2026-11-07).
            // Held here, not left to the sheet's default, so the handle can expand and collapse it.
            val daySheetState = androidx.compose.material3.rememberModalBottomSheetState()
            ModalBottomSheet(
                onDismissRequest = { selectedDateISO = null },
                sheetState = daySheetState,
                containerColor = Color.Black,
                contentColor = com.dashtan.nativeapp.ui.theme.DarkDashtanColors.text,
                shape = RoundedCornerShape(topStart = 29.dp, topEnd = 29.dp),
                scrimColor = Color.Black.copy(alpha = 0.74f),
                // Not null (it was until 2026-11-24): Material attaches TalkBack's expand / collapse / dismiss to
                // the drag handle's box only, so without one a half-open sheet could not be opened by a screen
                // reader. The handle draws nothing, as the PWA's grab bar is hidden (DaySheetHandle).
                dragHandle = { DaySheetHandle(daySheetState) },
            ) {
                // fillMaxHeight (2026-12-25): the sheet keeps ONE height, as the PWA's `.day-sheet.is-full`
                // does. Sized to its content, every card or section that opened changed the sheet's height,
                // and Material 1.3.1 then re-targets an expanded sheet to half-open: with very small text
                // (a Pixel 8, the maintainers) opening PBAC dropped the whole sheet and hid the card's red flags.
                // Content taller than the screen was capped already, which is why normal text never did it.
                DaySheetChrome(iso, vaultState.displayPrefs.calSystem, onClose = { selectedDateISO = null },
                    modifier = Modifier.fillMaxHeight()) {
                    DaySheet(DaySheetRequest(
                        iso = iso,
                        entry = displayDays[iso] ?: DayEntry(),
                        analysis = analysis,
                        profile = displayProfile,
                        trackingGoal = displayVault.trackingGoal,
                        drspEnabled = vaultState.drspEnabled == true,
                        enabledSymptoms = vaultState.enabledSymptoms,
                        calSystem = vaultState.displayPrefs.calSystem,
                        isDecoy = isDecoyMode,
                        onLog = { edited -> saveDay(iso, edited) },
                        // Under decoy these would overwrite a real record the decoy view cannot see.
                        onEmergencyContraception = { type ->
                            if (!isDecoyMode) {
                                val ev = vaultState.contraceptionEvents ?: CycleEngine.ContraceptionEvents()
                                updateVaultState(vaultState.copy(contraceptionEvents = ev.copy(
                                    emergencyContraception = type?.let { CycleEngine.EmergencyContraceptionEvent(takenOn = DateCore.todayISO(), type = it) })))
                            }
                        },
                        onMissedDoseToggle = ::toggleMissedDose,
                        onBleedAnswer = { w -> saveDay(w.start, w.applyTo(displayDays[w.start] ?: DayEntry())) },
                        onOpenProfile = {
                            selectedDateISO = null
                            navigateTab("settings")
                            if (!isDecoyMode) showProfile = true
                        },
                        seenTours = vaultState.seenTours,
                        // From the live vault: the day's own save has just gone through updateVaultState.
                        onFastLogUsed = { modifyVaultState { v -> v.copy(seenTours = v.seenTours + CoercionSafeStore.FAST_LOG_SETUP_SEEN) } },
                    ))
                }
            }
        }
    }
    }
}


/** components.jsx LockScreen: the PWA's words, digits only (Persian digits converted), real PIN checked first. */
@Composable
fun PinUnlockScreen(
    vaultState: CoercionSafeStore.VaultState = CoercionSafeStore.VaultState(),
    /**
     * Runs off the main thread after the PIN is accepted and must open NOTHING: it returns the step that opens what
     * that PIN opens (null from the step keeps what the screen holds). The step runs on the main thread, and only if
     * this screen is still in the composition.
     */
    prepareSession: (CoercionSafeStore.PinVerifyOutcome, String) -> () -> CoercionSafeStore.VaultState? = { _, _ -> { null } },
    onUnlockReal: (CoercionSafeStore.VaultState?) -> Unit,
    onUnlockDecoy: (CoercionSafeStore.VaultState?) -> Unit
) {
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    val scope = rememberCoroutineScope()
    var pin by remember { mutableStateOf("") }
    var wrong by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val context = androidx.compose.ui.platform.LocalContext.current
    fun waitNow() = com.dashtan.nativeapp.core.PinDelay.waitLeft(NativePinTries.read(context), System.currentTimeMillis())
    var waitLeft by remember { mutableStateOf(waitNow()) }
    androidx.compose.runtime.LaunchedEffect(waitLeft > 0) {
        while (waitLeft > 0) { kotlinx.coroutines.delay(minOf(1000L, waitLeft)); waitLeft = waitNow() }
    }
    fun submit() {
        if (pin.isEmpty() || busy || waitNow() > 0) return
        busy = true
        val candidate = pin
        scope.launch {
            // 600k PBKDF2 rounds, once or twice, and once more to unwrap the data key: off the main thread.
            val (outcome, open) = withContext(kotlinx.coroutines.Dispatchers.Default) {
                val o = CoercionSafeStore.verifyPin(candidate, vaultState)
                o to (if (o == CoercionSafeStore.PinVerifyOutcome.InvalidPin) null else prepareSession(o, candidate))
            }
            // 🔴 Back on the main thread. If the phone rotated during the check, this screen has left the composition,
            // its scope is cancelled and withContext has already thrown: nothing below runs and her vault stays
            // locked. The rebuilt screen holds only the shell, and a vault opened behind it would take the shell as
            // her data at its next save (reproduced 2026-12-26: her days and profile were gone). So open it HERE,
            // on the main thread, where the screen cannot be disposed between this check and the line after it.
            val opened = open?.invoke()
            busy = false
            if (outcome == CoercionSafeStore.PinVerifyOutcome.InvalidPin) NativePinTries.recordWrong(context, System.currentTimeMillis())
            else NativePinTries.clear(context)
            when (outcome) {
                CoercionSafeStore.PinVerifyOutcome.RealUnlock, CoercionSafeStore.PinVerifyOutcome.NoPinConfigured -> onUnlockReal(opened)
                CoercionSafeStore.PinVerifyOutcome.DecoyUnlock -> onUnlockDecoy(opened)
                CoercionSafeStore.PinVerifyOutcome.InvalidPin -> { wrong = true; pin = ""; waitLeft = waitNow() }
            }
        }
    }
    // The PIN field takes focus at once (`autoFocus`), so its edge is --line-strong and the keyboard is up.
    val focus = remember { androidx.compose.ui.focus.FocusRequester() }
    androidx.compose.runtime.LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    Box(Modifier.fillMaxSize().background(c.bg).semantics { contentDescription = com.dashtan.nativeapp.i18n.I18n.t("lockScreen.dialog.ariaLabel") }) {
        // components.jsx LockScreen's inline styles: a centred column, 18px apart, 24px from the edges, 180px wide controls.
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
            LockScreenGlyph()
            Text(tr("lockScreen.dialog.title"), fontSize = 18.sp, color = c.text)
            Text(tr("lockScreen.dialog.subtitle"), fontSize = 12.sp, color = c.textDim)
            PinField(pin, null, { wrong = false; pin = com.dashtan.nativeapp.ui.model.LockModel.normalizePin(it) },
                Modifier.width(LockScreenControlWidth).focusRequester(focus), PinFieldStyle.LockScreen, onDone = ::submit)
            if (waitLeft > 0) {
                val time = com.dashtan.nativeapp.core.LocaleDigits.toLocaleDigits(com.dashtan.nativeapp.core.PinDelay.format(waitLeft), com.dashtan.nativeapp.i18n.I18n.locale)
                Text(tr("lockScreen.dialog.waitText", "time" to time), fontSize = 12.sp, color = c.signal, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            } else if (wrong) Text(tr("lockScreen.dialog.errorText"), fontSize = 12.sp, color = c.signal)
            PwaButton(tr("lockScreen.dialog.unlockButton"), null, BtnKind.Plain, enabled = !busy && waitLeft == 0L, modifier = Modifier.width(LockScreenControlWidth), onClick = ::submit)
        }
    }
}

/** LockScreen's `width:180` on the PIN field and the unlock button. */
private val LockScreenControlWidth = 180.dp
