package com.dashtan.nativeapp

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.filterToOne
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.CycleAnalysisScreen
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.DaySheet
import com.dashtan.nativeapp.ui.DaySheetRequest
import com.dashtan.nativeapp.ui.ScreeningScreen
import com.dashtan.nativeapp.ui.WikiScreen
import com.dashtan.nativeapp.ui.model.WikiModel
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Renders the real screens on the JVM and saves PNGs, so a reviewer can SEE the native UI without a
 * phone. Opt-in (`-Pcapture`), because Robolectric's first run downloads an Android runtime.
 * It also asserts the screens carry the PWA's words, not raw keys.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ScreensCaptureTest {
    @get:Rule val compose = createComposeRule()

    @Before fun setUp() {
        assumeTrue(System.getProperty("dashtan.capture") == "true")
        // Robolectric has no Android Keystore: the vault is sealed with a software key here.
        com.dashtan.nativeapp.notifications.NativeVaultCipher.testOverride = com.dashtan.nativeapp.security.InMemoryVaultCipher()
        AppContent.init(ApplicationProvider.getApplicationContext())
        DateCore.setToday("2026-10-03")
    }

    private fun sampleDays(): Map<String, DayEntry> {
        val d = mutableMapOf<String, DayEntry>()
        var s = "2026-05-02"
        repeat(5) { c ->
            for (i in 0 until 5) d[DateCore.addISO(s, i)] = DayEntry(flow = if (i < 2) "heavy" else "medium", energy = 2 + (i % 3),
                symptoms = if (i < 2) listOf("cramps", "fatigue") else emptyList())
            for (i in 22 until 27) d[DateCore.addISO(s, i)] = DayEntry(symptoms = listOf("bloating", "irritability"), energy = 2)
            s = DateCore.addISO(s, 28 + (c % 3))
        }
        return d
    }

    /** A rich-golden patient (the PWA screenshots use the same seeds), with today pinned to the golden's. */
    private fun richCase(seed: String): Pair<CycleEngine.AnalyzeResult, Map<String, DayEntry>> {
        val file = listOf("../../test/fixtures/native-parity/analyze-rich-golden.json", "../test/fixtures/native-parity/analyze-rich-golden.json")
            .map { java.io.File(it) }.first { it.exists() }
        val root = kotlinx.serialization.json.Json.parseToJsonElement(file.readText())
        DateCore.setToday(root.jsonObject["today"]!!.jsonPrimitive.content)
        val case = root.jsonObject["cases"]!!.jsonArray.first { it.jsonObject["seed"]!!.jsonPrimitive.content == seed }.jsonObject
        val days = com.dashtan.nativeapp.security.PwaBackupCodec.sanitizeDays(case["days"])
        val goal = case["input"]!!.jsonObject["trackingGoal"]?.jsonPrimitive?.contentOrNull ?: "track"
        return CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days, trackingGoal = goal)) to days
    }

    private fun shot(name: String, locale: String, theme: String = "dark", content: @androidx.compose.runtime.Composable () -> Unit) {
        I18n.setLocale(locale)
        compose.setContent {
            DashtanDarkRtlTheme(locale = locale, theme = theme) {
                Surface(color = MaterialTheme.colorScheme.background) { content() }
            }
        }
        compose.onRoot().captureRoboImage("build/screens/$name.png")
    }

    private fun androidx.compose.ui.test.junit4.ComposeContentTestRule.onRoot() = onNode(androidx.compose.ui.test.isRoot())

    @Test fun daySheetSymptomsFa() {
        val days = sampleDays()
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
        shot("day_sheet_closed_fa", "fa") {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp)) {
                DaySheet(DaySheetRequest("2026-10-03", days["2026-10-03"] ?: DayEntry(symptoms = listOf("cramps")), a, null, "track", true, null, "jalali", false, {}, {}, {}))
            }
        }
        compose.onNode(androidx.compose.ui.test.hasText(I18n.t("dayTab.label.symptoms")) and androidx.compose.ui.test.hasClickAction()).performClick()
        compose.onRoot().captureRoboImage("build/screens/day_sheet_symptoms_fa.png")
        compose.onNode(androidx.compose.ui.test.hasText(I18n.t("dayTab.label.bleed")) and androidx.compose.ui.test.hasClickAction()).performClick()
        compose.onRoot().captureRoboImage("build/screens/day_sheet_bleed_fa.png")
    }

    /** The sheet as MainActivity shows it (black chrome + head + rows), in the LIGHT app theme: it must stay black. */
    @Test fun daySheetChromeFa() {
        val days = sampleDays()
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
        shot("day_sheet_chrome_fa", "fa", "light") {
            com.dashtan.nativeapp.ui.DaySheetChrome("2026-10-03", "jalali", onClose = {}) {
                DaySheet(DaySheetRequest("2026-10-03", DayEntry(symptoms = listOf("cramps")), a, null, "track", false, null, "jalali", false, {}, {}, {}))
            }
        }
        compose.onNode(androidx.compose.ui.test.hasText(I18n.t("dayTab.label.symptoms")) and androidx.compose.ui.test.hasClickAction()).performClick()
        compose.onRoot().captureRoboImage("build/screens/day_sheet_chrome_open_fa.png")
    }

    /** A past day (no fast log), each panel open in turn: compare with the PWA's DayEditor at 411px. */
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    @Test fun daySheetPanelsFa() {
        val days = sampleDays()
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
        shot("day_sheet_past_fa", "fa") {
            com.dashtan.nativeapp.ui.DaySheetChrome("2026-09-20", "jalali", onClose = {}) {
                DaySheet(DaySheetRequest("2026-09-20", DayEntry(symptoms = listOf("cramps")), a, null, "track", false, null, "jalali", false, {}, {}, {}))
            }
        }
        for ((key, name) in listOf("dayTab.label.symptoms" to "symptoms", "dayTab.label.bleed" to "bleed", "dayTab.label.discharge" to "discharge",
                "dayTab.label.clinical" to "clinical", "dayTab.label.sex" to "sex", "dayTab.label.energy" to "energy")) {
            compose.onNode(androidx.compose.ui.test.hasText(I18n.t(key)) and androidx.compose.ui.test.hasClickAction()).performClick()
            compose.onRoot().captureRoboImage("build/screens/day_sheet_past_${name}_fa.png")
        }
    }

    @Test fun daySheetEnglishLight() {
        val days = sampleDays()
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
        shot("day_sheet_closed_en_light", "en", "light") {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp)) {
                DaySheet(DaySheetRequest("2026-10-03", DayEntry(mucus = "eggwhite"), a, null, "conceive", false, null, "gregorian", false, {}, {}, {}))
            }
        }
        compose.onNode(androidx.compose.ui.test.hasText(I18n.t("dayTab.label.discharge")) and androidx.compose.ui.test.hasClickAction()).performClick()
        compose.onRoot().captureRoboImage("build/screens/day_sheet_discharge_en_light.png")
    }

    /** Today's sheet: the fast log on top (flow, PBAC, pain for a bleeding + symptoms profile), then the bleed row's cards. */
    @Config(qualifiers = "w411dp-h3200dp")
    @Test fun daySheetTodayFastLogFa() {
        val prev = DateCore._getRawToday()
        DateCore.setToday("2026-10-03")
        try {
            val days = sampleDays() + mapOf("2026-10-02" to DayEntry(flow = "heavy"), "2026-10-03" to DayEntry(flow = "medium"))
            val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
            val profile = com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile(lifeStage = "reproductive", intents = listOf("bleeding", "symptoms"))
            shot("day_sheet_today_fastlog_fa", "fa") {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp)) {
                    DaySheet(DaySheetRequest("2026-10-03", days.getValue("2026-10-03"), a, profile, "track", false, null, "jalali", false, {}, {}, {}))
                }
            }
            compose.onNode(androidx.compose.ui.test.hasText(I18n.t("dayTab.label.bleed")) and androidx.compose.ui.test.hasClickAction()).performClick()
            compose.onRoot().captureRoboImage("build/screens/day_sheet_today_bleed_fa.png")
        } finally { DateCore.setToday(prev) }
    }

    /** The full analysis for a rich-golden patient (compare the PWA's page for the same seed). */
    @Config(qualifiers = "w411dp-h2600dp")
    @Test fun cycleAnalysisFa() {
        val (a, days) = richCase("12")
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        I18n.setLocale("fa")
        val guide = com.dashtan.nativeapp.ui.model.AnalysisModel.parseGuide(AppContent.readAsset(ctx, "content/irregularGuide.fa.json"))
        val blocks = com.dashtan.nativeapp.ui.model.AnalysisModel.build(com.dashtan.nativeapp.ui.model.AnalysisModel.Request(a, days, "jalali", false, AppContent.catalog(ctx), guide))
        shot("cycle_analysis_fa", "fa") { CycleAnalysisScreen(blocks, "jalali") {} }
    }

    /** The skipped-cycle question (2026-10-28): SkippedCycleQuestionTest's V258 patient, both answers on screen. */
    @Config(qualifiers = "w411dp-h2600dp")
    @Test fun cycleAnalysisSkippedQuestionFa() {
        val prev = DateCore._getRawToday()
        try {
            DateCore.setToday("2025-07-20")
            var s = "2025-01-01"
            val days = mutableMapOf<String, DayEntry>()
            for (o in listOf(0, 30, 30, 30, 30, 62)) {
                s = DateCore.addISO(s, o)
                for (i in 0 until 5) days[DateCore.addISO(s, i)] = DayEntry(flow = if (i < 3) "medium" else "light")
            }
            val a = CycleEngine.analyze(days, "track", null)
            val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
            I18n.setLocale("fa")
            val blocks = com.dashtan.nativeapp.ui.model.AnalysisModel.build(com.dashtan.nativeapp.ui.model.AnalysisModel.Request(a, days, "jalali", false, AppContent.catalog(ctx), null))
            shot("cycle_analysis_skipped_question_fa", "fa") { CycleAnalysisScreen(blocks, "jalali", onNoMissedPeriod = { _, _ -> }) {} }
            compose.onNodeWithText(I18n.t("insights.skippedCycle.no")).assertExists()
        } finally { DateCore.setToday(prev) }
    }

    /** «تنظیم اعلان‌ها» with her hours (2026-10-29), the daily-log reminder on so its own picker shows. */
    @Config(qualifiers = "w411dp-h2600dp")
    @Test fun notificationSettingsHoursFa() {
        val vault = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(
            notifSettings = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings(dailyLog = true, reminderUntil = 23))
        val a = CycleEngine.analyze(sampleDays(), "track", null)
        shot("settings_notifications_hours_fa", "fa") {
            com.dashtan.nativeapp.ui.SettingsScreen(com.dashtan.nativeapp.ui.SettingsRequest(vault = vault, isDecoy = false, analysis = a,
                onReplaceVault = {}, onPing = {}, initialOpen = "notif"))
        }
        compose.onNodeWithText(I18n.t("notifSettings.hours.title")).assertExists()
        compose.onNodeWithText(I18n.t("notifSettings.toggles.dailyLog.desc", mapOf("time" to "۲۰:۰۰"))).assertExists()
    }

    /** The whole Insights page, tall enough to see every card (compare /shots/pwa-insights-dark-full.png). */
    @org.robolectric.annotation.Config(qualifiers = "w411dp-h2600dp")
    @Test fun insightsFullDarkFa() {
        val (a, days) = richCase("12")
        val req = com.dashtan.nativeapp.ui.model.InsightsModel.Request(a, days, DateCore.todayISO(), null, "track", "jalali", listOf("games"), emptyMap())
        shot("insights_full_dark_fa", "fa") {
            com.dashtan.nativeapp.ui.InsightsScreen(req, com.dashtan.nativeapp.ui.InsightsActions({}, {}, {}, onDeleteYear = { 0 }))
        }
    }

    /** The whole app as she opens it: header, Calendar tab and floating nav, from a seeded vault. */
    private fun appShot(name: String, theme: String, locale: String = "fa", calSystem: String = "jalali",
                        tweak: (com.dashtan.nativeapp.security.CoercionSafeStore.VaultState) -> com.dashtan.nativeapp.security.CoercionSafeStore.VaultState = { it }) {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val vault = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(
            days = sampleDays(),
            profile = com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile(lifeStage = "reproductive", trackingGoal = "track", completedAt = "2026-05-01"),
        ).let { tweak(it.copy(displayPrefs = it.displayPrefs.copy(theme = theme, locale = locale, calSystem = calSystem))) }
        com.dashtan.nativeapp.notifications.NativeVaultPersistence.saveVaultState(ctx, vault)
        I18n.setLocale(locale)
        compose.setContent { com.dashtan.nativeapp.ui.DashtanRootApp() }
        compose.onRoot().captureRoboImage("build/screens/$name.png")
    }

    @Test fun appCalendarDarkFa() = appShot("app_calendar_dark_fa", "dark")
    @Test fun appCalendarLightFa() = appShot("app_calendar_light_fa", "light")
    @Test fun appCalendarDarkEn() = appShot("app_calendar_dark_en", "dark", "en")
    /** The whole Calendar tab, down to the blocks under the month (phase note, suggestions, share card). */
    @org.robolectric.annotation.Config(qualifiers = "w411dp-h2600dp")
    @Test fun appCalendarFullDarkFa() = appShot("app_calendar_full_dark_fa", "dark")

    /**
     * The suggested doctors are seeded on the first launch and STAY seeded. Until 2026-11-08 the
     * launch's open-stamp save wrote a vault copy captured before the seeding, erasing it, and the
     * seeding effect never ran again (its key had not changed): the archive stayed empty. Both writes
     * now transform the live vault (modifyVaultState).
     */
    @Test fun suggestedDoctorsSurviveLaunch() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        com.dashtan.nativeapp.notifications.NativeVaultPersistence.wipe(ctx)
        com.dashtan.nativeapp.notifications.NativeVaultPersistence.saveVaultState(ctx, com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(
            days = sampleDays(),
            profile = com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile(lifeStage = "reproductive", trackingGoal = "track", completedAt = "2026-05-01")))
        I18n.setLocale("fa")
        compose.setContent { com.dashtan.nativeapp.ui.DashtanRootApp() }
        compose.waitForIdle()
        val saved = com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx)
        org.junit.Assert.assertTrue("seeding flag lost", saved.defaultDoctorsSeeded)
        org.junit.Assert.assertTrue("suggested doctors lost", com.dashtan.nativeapp.ui.model.ArchiveModel.doctors(saved.backupPassthroughJson).isNotEmpty())
    }

    /** A first run: no vault on disk, so no profile, so onboarding — then a whole path to the Calendar. */
    @Test fun onboardingFirstRunFa() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        com.dashtan.nativeapp.notifications.NativeVaultPersistence.wipe(ctx)
        com.dashtan.nativeapp.notifications.NativeVaultPersistence.saveVaultState(ctx, com.dashtan.nativeapp.security.CoercionSafeStore.VaultState())
        I18n.setLocale("fa")
        compose.setContent { com.dashtan.nativeapp.ui.DashtanRootApp() }
        compose.onRoot().captureRoboImage("build/screens/onboarding_1_life_stage_fa.png")
        fun tap(key: String) { compose.onNodeWithText(I18n.t(key)).performScrollTo().performClick(); compose.waitForIdle() }
        tap("lifeStageOption.reproductive.label")            // single-select: records AND advances
        compose.onRoot().captureRoboImage("build/screens/onboarding_2_contraception_fa.png")
        tap("onboarding.contraceptionOption.copperIud")
        compose.onRoot().captureRoboImage("build/screens/onboarding_3_last_period_fa.png")
        tap("onboarding.footer.nextButton")                  // the picker reported today
        tap("onboarding.footer.nextButton")                  // period length 5
        compose.onRoot().captureRoboImage("build/screens/onboarding_5_cycle_fa.png")
        tap("onboarding.cycleLength.unknownTitle")
        tap("intentOption.avoid.label")
        compose.onRoot().captureRoboImage("build/screens/onboarding_6_intent_fa.png")
        tap("onboarding.footer.nextButton")
        compose.onRoot().captureRoboImage("build/screens/onboarding_7_prevent_gate_fa.png")
        tap("onboarding.preventGate.declineTitle")           // last question: no auto-finish
        tap("onboarding.footer.startButton")
        compose.onRoot().captureRoboImage("build/screens/onboarding_8_done_calendar_fa.png")
        val saved = com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx)
        org.junit.Assert.assertEquals("reproductive", saved.profile?.lifeStage)
        org.junit.Assert.assertEquals(listOf("avoid"), saved.profile?.intents)
        // «avoid» alone must never reach prevent mode; only the gate's "yes" does (§11.5).
        org.junit.Assert.assertEquals("track", saved.trackingGoal)
        org.junit.Assert.assertEquals("copperIud", saved.contraceptionState?.method)
        org.junit.Assert.assertTrue(saved.days.isNotEmpty())
        // The Calendar tour opened by itself, once, right after onboarding (App.jsx's first-run effect).
        compose.onNodeWithText(I18n.t("helpGuide.screens.calendar.step1.title")).assertExists()
        org.junit.Assert.assertTrue("calendar" in saved.seenTours)
    }

    @Test fun appOtherTabsDarkFa() {
        appShot("app_calendar_dark_fa_tabs", "dark")
        for ((id, file) in listOf("insights" to "app_insights_dark_fa", "data" to "app_data_dark_fa", "games" to "app_games_dark_fa")) {
            compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.tabs.$id"))).performClick()
            compose.waitForIdle()
            compose.onRoot().captureRoboImage("build/screens/$file.png")
        }
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.settingsAria"))).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/app_settings_dark_fa.png")
    }

    /**
     * The Settings and Notifications tabs on their own page palette (index.css .full-cream-theme): light
     * Settings is white, light Notifications almond; «پروفایل من» is a page now; the gear goes back when
     * Settings is already open (App.jsx).
     */
    @org.robolectric.annotation.Config(qualifiers = "w411dp-h2400dp")
    @Test fun themedPagesAndProfilePageFa() {
        appShot("app_calendar_light_fa_themed", "light")
        val gear = { compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.settingsAria"))) }
        gear().performClick(); compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/app_settings_light_fa.png")
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("settings.profileRow.label"))).performScrollTo().performClick()
        compose.waitForIdle()
        compose.onNodeWithText(I18n.t("profileSettings.header.title")).assertExists()
        compose.onNodeWithText(I18n.t("settings.page.title")).assertDoesNotExist()
        compose.onRoot().captureRoboImage("build/screens/settings_profile_page_light_fa.png")
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("profileSettings.header.closeAriaLabel"))).performClick()
        compose.waitForIdle()
        compose.onNodeWithText(I18n.t("settings.page.title")).assertExists()
        gear().performClick(); compose.waitForIdle()
        compose.onNodeWithText(I18n.t("settings.page.title")).assertDoesNotExist()
    }

    /** Setting a PIN through the real Settings UI: saved, the app locks at once (D1), the PIN opens it, and the header gains the quick-lock button. */
    @org.robolectric.annotation.Config(qualifiers = "w390dp-h2400dp")
    @Test fun settingsLockFlowFa() {
        appShot("app_calendar_dark_fa_lockflow", "dark")
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.quickLockAria"))).assertCountEquals(0)
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.settingsAria"))).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/settings_dark_fa.png")
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("settings.lockRow.label"))).performScrollTo().performClick()
        compose.onNodeWithText(I18n.t("lockSettings.panel.enableButton")).performScrollTo().performClick()
        val fields = compose.onAllNodes(androidx.compose.ui.test.hasSetTextAction())
        fields[0].performTextInput("۱۲۳۴")   // Persian digits must work
        fields[1].performTextInput("1234")
        compose.onRoot().captureRoboImage("build/screens/settings_lock_set_dark_fa.png")
        compose.onNodeWithText(I18n.t("lockSettings.panel.saveButton")).performScrollTo().performClick()
        compose.onAllNodesWithText(I18n.t("lockSettings.panel.saveButton"))[1].performClick() // the confirm dialog
        compose.waitUntil(timeoutMillis = 60_000) {
            com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx).pinHash != null
        }
        val saved = com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx)
        org.junit.Assert.assertEquals(com.dashtan.nativeapp.security.CoercionSafeStore.PinVerifyOutcome.RealUnlock,
            com.dashtan.nativeapp.security.CoercionSafeStore.verifyPin("1234", saved))
        compose.waitForIdle()
        // Locked at once (RelockPolicy.locksOnPinSet), as the PWA is: no quick-lock needed.
        compose.waitUntil(timeoutMillis = 10_000) { compose.onAllNodesWithText(I18n.t("lockScreen.dialog.unlockButton")).fetchSemanticsNodes().isNotEmpty() }
        compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.quickLockAria"))).assertCountEquals(0)
        // The PIN is now the key to her data (PinVault): locked, the app holds none of her days.
        val persistence = com.dashtan.nativeapp.notifications.NativeVaultPersistence
        org.junit.Assert.assertEquals(com.dashtan.nativeapp.security.PinVault.Mode.LOCKED, persistence.mode(ctx))
        org.junit.Assert.assertTrue(persistence.loadVaultState(ctx).days.isEmpty())
        compose.onAllNodes(androidx.compose.ui.test.hasSetTextAction())[0].performTextInput("1234")
        compose.onNodeWithText(I18n.t("lockScreen.dialog.unlockButton")).performClick()
        compose.waitUntil(timeoutMillis = 60_000) { compose.onAllNodesWithText(I18n.t("lockScreen.dialog.unlockButton")).fetchSemanticsNodes().isEmpty() }
        compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.quickLockAria"))).assertCountEquals(1)
        // The real PIN opened it again: every day she had is back, in memory and on screen.
        org.junit.Assert.assertEquals(com.dashtan.nativeapp.security.PinVault.Mode.REAL, persistence.mode(ctx))
        org.junit.Assert.assertEquals(saved.days, persistence.loadVaultState(ctx).days)
        org.junit.Assert.assertTrue(saved.days.isNotEmpty())
        compose.onRoot().captureRoboImage("build/screens/settings_lock_on_dark_fa.png")
    }

    /** «پروفایل من»: the contraception card writes through the real path — stored AND on screen. */
    @org.robolectric.annotation.Config(qualifiers = "w390dp-h2400dp")
    @Test fun settingsProfileContraceptionAndPostpartumFa() {
        appShot("app_calendar_dark_fa_profile", "dark")
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.settingsAria"))).performClick()
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("settings.profileRow.label"))).performScrollTo().performClick()
        compose.onNodeWithText(I18n.t("contraception.method.injectable")).performScrollTo().performClick()
        compose.waitUntil(timeoutMillis = 30_000) {
            com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx).contraceptionState?.method == "injectable"
        }
        compose.onNodeWithText(I18n.t("contraception.status.injectableActive")).assertExists()
        compose.onNodeWithText(I18n.t("contraception.missedDose.toggleButton")).assertExists()   // a dosed method
        compose.onNodeWithText(I18n.t("contraception.method.copperIud")).performScrollTo().performClick()
        compose.waitUntil(timeoutMillis = 30_000) {
            com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx).contraceptionState?.history?.size == 1
        }
        compose.onAllNodesWithText(I18n.t("contraception.missedDose.toggleButton")).assertCountEquals(0)   // fit-and-forget
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("profileSettings.postpartum.label"))).performScrollTo().performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/settings_profile_contraception_dark_fa.png")
    }

    /** The Rest hub and four of its pages, through the real tab. */
    @org.robolectric.annotation.Config(qualifiers = "w390dp-h1400dp")
    @Test fun restHubDarkFa() {
        appShot("app_calendar_dark_fa_rest", "dark")
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.tabs.games"))).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/rest_hub_dark_fa.png")
        for ((key, file) in listOf("gamesHub.titles.breathing" to "rest_breathing", "gamesHub.titles.versus" to "rest_versus",
                "gamesHub.titles.memory" to "rest_memory", "gamesHub.titles.care" to "rest_care", "gamesHub.titles.listen" to "rest_listen",
                "gamesHub.titles.yoga" to "rest_yoga", "gamesHub.titles.simon" to "rest_simon", "gamesHub.titles.grounding" to "rest_grounding")) {
            compose.onNodeWithText(I18n.t(key)).performScrollTo().performClick()
            compose.waitForIdle()
            compose.onRoot().captureRoboImage("build/screens/${file}_dark_fa.png")
            compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("gamesHub.actions.close"))).performClick()
            compose.waitForIdle()
        }
    }

    /** The notification centre: today's cards, then one marked read moves to the older list. */
    @org.robolectric.annotation.Config(qualifiers = "w390dp-h1600dp")
    @Test fun notificationsDarkFa() {
        appShot("app_calendar_dark_fa_notifs", "dark", tweak = { it.copy(notifSettings = it.notifSettings.copy(dailyQuote = true)) })
        bell().performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/notifications_dark_fa.png")
        val checks = compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(I18n.t("notifCenter.action.markReadAriaLabel")))
        val before = checks.fetchSemanticsNodes().size
        org.junit.Assert.assertTrue("no cards to read", before > 0)
        checks[0].performClick()
        compose.waitForIdle()
        compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(I18n.t("notifCenter.action.markReadAriaLabel"))).assertCountEquals(before - 1)
        compose.onNodeWithText(I18n.t("notifCenter.section.old")).assertExists()
        compose.onRoot().captureRoboImage("build/screens/notifications_read_dark_fa.png")
    }

    /** The header bell, whichever label it carries (with an unread count or without). */
    private fun bell() = compose.onNode(androidx.compose.ui.test.SemanticsMatcher("bell") { n ->
        n.config.getOrElseNullable(androidx.compose.ui.semantics.SemanticsProperties.ContentDescription) { null }?.any {
            it == I18n.t("app.nav.notifsAria") || it.startsWith(I18n.t("app.nav.notifsUnreadAria", mapOf("count" to 0)).substringBefore("("))
        } == true
    })

    /** The launcher icon: tapping each picture swaps the launcher entry (LauncherIcon.kt). */
    @org.robolectric.annotation.Config(qualifiers = "w390dp-h3200dp")
    @Test fun settingsLauncherIconFa() {
        appShot("app_calendar_dark_fa_li", "dark")
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        val icon = com.dashtan.nativeapp.ui.LauncherIcon
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.settingsAria"))).performClick()
        compose.waitForIdle()
        compose.onNodeWithText(I18n.t("settings.launcherIcon.label")).performScrollTo().assertExists()
        org.junit.Assert.assertEquals(icon.MASCOT, icon.current(ctx))
        for (choice in listOf(icon.LETTER, icon.DISGUISED, icon.MASCOT)) {
            compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t(com.dashtan.nativeapp.ui.launcherIconAriaKey(choice))))
                .performScrollTo().performClick()
            compose.waitForIdle()
            org.junit.Assert.assertEquals(choice, icon.current(ctx))
            if (choice == icon.DISGUISED) compose.onRoot().captureRoboImage("build/screens/settings_launcher_icon_dark_fa.png")
        }
    }

    /** Notification settings open in place; privacy is a page; rest mode switches in the notification centre. */
    @org.robolectric.annotation.Config(qualifiers = "w390dp-h3200dp")
    @Test fun settingsNotificationsPrivacyRestFa() {
        appShot("app_calendar_dark_fa_np", "dark")
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("app.nav.settingsAria"))).performClick()
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("settings.notifRow.label"))).performScrollTo().performClick()
        compose.waitForIdle()
        compose.onNodeWithText(I18n.t("notifSettings.toggles.coOccurrence.label")).assertExists()
        compose.onRoot().captureRoboImage("build/screens/settings_notifications_dark_fa.png")
        compose.onNodeWithText(I18n.t("notifSettings.hideContent.label")).performScrollTo().performClick() // no permission prompt for this one
        compose.waitForIdle()
        org.junit.Assert.assertFalse(com.dashtan.nativeapp.notifications.NativeVaultPersistence.loadVaultState(ctx).notifSettings.hideContent)
        compose.onNodeWithText(I18n.t("settings.privacyRow.label")).performScrollTo().performClick()
        compose.waitForIdle()
        compose.onNodeWithText(I18n.t("privacyPolicy.dialog.title")).assertExists()
        compose.onAllNodesWithText(I18n.t("privacyPolicy.pushRelay.title")).assertCountEquals(0)
        compose.onRoot().captureRoboImage("build/screens/privacy_dark_fa.png")
        compose.onNodeWithText(I18n.t("privacyPolicy.dialog.closeButton")).performScrollTo().performClick()
        bell().performClick()
        compose.waitForIdle()
        // Rest mode's switch was removed 2026-11-19: the notification centre must not offer it.
        compose.onAllNodesWithText(I18n.t("twin.gracemode.desc")).assertCountEquals(0)
    }

    @Test fun calendarHijriAndGregorianFa() {
        appShot("app_calendar_hijri_dark_fa", "dark", calSystem = "hijri")
        compose.onNodeWithText(com.dashtan.nativeapp.ui.model.CalendarMonth.monthName("hijri", 4), substring = true).assertExists()
    }

    @Test fun calendarGregorianEn() = appShot("app_calendar_gregorian_dark_en", "dark", locale = "en", calSystem = "gregorian")

    @Test fun calendarTourFromTheHeaderFa() {
        appShot("app_calendar_dark_fa_tour_before", "dark")
        compose.onNode(androidx.compose.ui.test.hasContentDescription(I18n.t("helpGuide.header.helpBtnAria"))).performClick()
        compose.waitForIdle()
        compose.onNodeWithText(I18n.t("helpGuide.screens.calendar.step1.title")).assertExists()
        compose.onRoot().captureRoboImage("build/screens/tour_calendar_1_dark_fa.png")
        compose.onNodeWithText(I18n.t("helpGuide.modal.nextButton")).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/tour_calendar_2_dark_fa.png")
        compose.onNodeWithText(I18n.t("helpGuide.tour.skipButton")).performClick()
        compose.waitForIdle()
        compose.onAllNodesWithText(I18n.t("helpGuide.screens.calendar.step3.title")).assertCountEquals(0)
    }

    @Test fun appDaySheetDarkFa() {
        appShot("app_calendar_dark_fa_before_sheet", "dark")
        // Today's cell (2026-10-03 = 11 Mehr): the only enabled cell carrying that number.
        compose.onAllNodes(androidx.compose.ui.test.hasText(com.dashtan.nativeapp.core.LocaleDigits.toLocaleDigits("11", "fa")))
            .filterToOne(androidx.compose.ui.test.hasClickAction()).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/app_day_sheet_dark_fa.png")
    }

    @Config(qualifiers = "w411dp-h1600dp")
    @Test fun wikiFa() = shot("wiki_fa", "fa") { WikiScreen() }
    @Test fun wikiAr() = shot("wiki_ar", "ar") { WikiScreen() }

    /** An opened article with its illustration (the PWA's component, drawn to an image). */
    @Config(qualifiers = "w411dp-h2400dp")
    @Test fun wikiIllustrationFa() {
        shot("wiki_open_fa", "fa") { WikiScreen() }
        val title = WikiModel.parseArticles(java.io.File("src/main/assets/content/wiki.fa.json").readText()).first { it.id == "cycle-fundamentals" }.title
        compose.onNodeWithText(title).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/wiki_open_fa.png")
    }

    /** The doctor report on its white sheet, for the rich patient the PWA screenshot uses. */
    @Config(qualifiers = "w411dp-h2600dp")
    @Test fun reportFa() {
        val (a, days) = richCase("12")
        val vault = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(days = days)
        shot("report_fa", "fa") { com.dashtan.nativeapp.ui.ReportScreen(com.dashtan.nativeapp.ui.ReportRequest(vault, false, a, days, {})) }
    }

    /** The tests archive: the «+» beside the intro, the outlined form, the white attach button. */
    @Test fun testsFa() {
        val (a, days) = richCase("12")
        val vault = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(days = days)
        shot("tests_fa", "fa") { com.dashtan.nativeapp.ui.TestsScreen(com.dashtan.nativeapp.ui.ArchiveRequest(vault, false, a, {}, {})) }
    }

    @Config(qualifiers = "w411dp-h1600dp")
    @Test fun screeningFa() = shot("screening_fa", "fa") { ScreeningScreen() }

    @Test fun screeningEn() {
        shot("screening_en", "en") { ScreeningScreen() }
        compose.onNodeWithText(I18n.t("screening.group.mind")).assertExists()
    }
    // ── The wiki outside its tab (2026-11-01) ──

    private fun lateReader(): com.dashtan.nativeapp.ui.model.WikiMoments.Reader {
        // sampleDays' last period starts 2026-08-25 with ~29-day cycles: on 2026-10-03 she is past her usual date.
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = sampleDays()))
        val audience = WikiModel.parseAudience(java.io.File("src/main/assets/content/wiki.audience.json").readText())
        return com.dashtan.nativeapp.ui.model.WikiMoments.Reader(a, DateCore.todayISO(), "reproductive", audience)
    }
    private fun dangerTable() = com.dashtan.nativeapp.ui.model.WikiMoments.parseDangerTable(java.io.File("src/main/assets/content/dangerCheck.json").readText())

    /** Insights «سؤال داری؟», the late-period card and an open warning card. */
    private fun wikiEntries(theme: String) {
        val note = com.dashtan.nativeapp.ui.model.WikiMoments.lateNote(lateReader())!!
        shot("wiki_entries_${theme}_fa", "fa", theme) {
            Column(Modifier.padding(16.dp)) {
                com.dashtan.nativeapp.ui.InsightsWikiEntry({})
                com.dashtan.nativeapp.ui.LateNoteCard(note) {}
                com.dashtan.nativeapp.ui.PregnancyWarningCard(dangerTable(), open = true) {}
            }
        }
        compose.onNodeWithText(I18n.t("wikiEntry.insights.placeholder")).assertExists()
    }
    @Config(qualifiers = "w411dp-h1200dp") @Test fun wikiEntriesDarkFa() = wikiEntries("dark")
    @Config(qualifiers = "w411dp-h1200dp") @Test fun wikiEntriesLightFa() = wikiEntries("light")

    /** The danger-sign check: the paths, the signs (one ticked) and the emergency result. */
    private fun dangerCheck(theme: String) {
        shot("danger_check_paths_${theme}_fa", "fa", theme) { Column(Modifier.padding(16.dp)) { com.dashtan.nativeapp.ui.DangerCheckCard(dangerTable(), null) } }
        compose.onNodeWithText(I18n.t("dangerCheck.path.pregnancy")).performClick()
        compose.onNodeWithText(I18n.t("pregnancyWarning.card.signs.bleeding")).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/danger_check_signs_${theme}_fa.png")
        compose.onNodeWithText(I18n.t("dangerCheck.button.result")).performClick()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/screens/danger_check_result_${theme}_fa.png")
        compose.onNodeWithText(I18n.t("dangerCheck.result.emergency.title")).assertExists()
    }
    @Config(qualifiers = "w411dp-h1400dp") @Test fun dangerCheckDarkFa() = dangerCheck("dark")
    @Config(qualifiers = "w411dp-h1400dp") @Test fun dangerCheckLightFa() = dangerCheck("light")

    /** The wiki page opened on the pregnancy-test article, scrolled to it, with her lateness at its top. */
    @Config(qualifiers = "w411dp-h891dp")
    @Test fun wikiPageArticleFa() {
        val notes = com.dashtan.nativeapp.ui.articleNoteContext(com.dashtan.nativeapp.ui.ArticleNoteRequest(lateReader(), "jalali", false) {})
        shot("wiki_page_article_fa", "fa") {
            com.dashtan.nativeapp.ui.WikiPageScreen(com.dashtan.nativeapp.ui.WikiPageRequest(
                com.dashtan.nativeapp.ui.WikiTarget.Article("pregnancy-tests"), false, "reproductive", notes) {})
        }
        compose.onNodeWithText(I18n.t("personal.late.title")).assertExists()
    }
}
