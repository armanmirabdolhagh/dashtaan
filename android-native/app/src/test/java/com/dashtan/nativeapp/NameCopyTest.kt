package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.i18n.NameCopy
import com.dashtan.nativeapp.notifications.NotificationPlan
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.util.TimeZone

/**
 * Her name in warm copy (NameCopy.kt, port of src/nameCopy.js; the PWA's vectors are
 * test/name-copy.test.js): the fallback rule, the push body vs title vs hidden text, and that the
 * background plan reads the name from her vault.
 */
class NameCopyTest {
    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }
    @After fun reset() { I18n.setLocale("fa"); DateCore.setToday(null) }

    @Test fun shortNameIsTheFirstWordCapped() {
        assertEquals("", NameCopy.shortName(null))
        assertEquals("", NameCopy.shortName("   "))
        assertEquals("مهرو", NameCopy.shortName("  مهرو  میرزایی "))
        assertEquals("مهرو", NameCopy.shortName(" مهرو میرزایی"))   // JS \s, not Java's ASCII \s
        assertEquals(20, NameCopy.shortName("ا".repeat(40)).length)
    }

    @Test fun namedSentenceWithANamePlainWithout() {
        val plain = I18n.t("ticTacToe.status.win")
        assertEquals(plain, NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", ""))
        val named = NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", "مهرو جان")
        assertTrue(named, named.contains("مهرو") && !named.contains("جان") && !named.contains("{name}"))
        I18n.setLocale("en")
        assertEquals("You won, Sara!", NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", "Sara"))
    }

    @Test fun greetingKeyHasFourDayParts() {
        assertEquals("calendar.greeting.morning", NameCopy.greetingKey(5))
        assertEquals("calendar.greeting.morning", NameCopy.greetingKey(11))
        assertEquals("calendar.greeting.afternoon", NameCopy.greetingKey(12))
        assertEquals("calendar.greeting.evening", NameCopy.greetingKey(17))
        assertEquals("calendar.greeting.night", NameCopy.greetingKey(21))
        assertEquals("calendar.greeting.night", NameCopy.greetingKey(4))
    }

    private val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = emptyMap())).copy(
        hasData = true, predictionsSuspended = false, predictionPending = false, daysToNext = 1, pmsDays = 5)

    private fun periodAlert(hideContent: Boolean, name: String) = NotificationsAndWidgets.evaluateAllNotifications(
        NotificationsAndWidgets.NotificationEvaluationRequest(analysis = a, todayIso = "2026-01-10", currentHour = 10,
            settings = NotificationSettings(period = true, doctorVisit = false, backupNudge = false, staleAppWarning = false,
                coOccurrence = false, hideContent = hideContent), profileName = name)
    ).notifications.single { it.id == "period_alert" }

    @Test fun pushBodyCarriesHerNameTheTitleNever() {
        val p = periodAlert(hideContent = false, name = "مهرو")
        assertTrue(p.body, p.body.contains("مهرو"))
        assertFalse(p.title.contains("مهرو"))
        assertEquals(I18n.t("notif.periodAlert.body.generic"), periodAlert(hideContent = false, name = "").body)
    }

    @Test fun hiddenContentNeverCarriesHerName() {
        val p = periodAlert(hideContent = true, name = "مهرو")
        for (text in listOf(p.title, p.body, p.publicTitle, p.publicBody)) assertFalse(text, text.contains("مهرو"))
    }

    @Test fun theBackgroundPlanReadsHerNameFromTheVault() {
        val tehran = TimeZone.getTimeZone("Asia/Tehran")
        val days = mapOf("2026-10-20" to DayEntry(flow = "medium", modifiedAt = 1L))
        val s = VaultState(days = days, backupPassthroughJson = """{"profileName":"مهرو میرزایی"}""",
            notifSettings = NotificationSettings(dailyLog = true, hideContent = false))
        val plan = NotificationPlan.build(NotificationPlan.BuildRequest(s, "2026-11-12", emptyList(), tehran))
        val log = plan.entries.flatMap { it.payloads }.first { it.id == "daily_log" }
        assertTrue(log.body, log.body.contains("مهرو") && !log.body.contains("میرزایی"))
    }
}
