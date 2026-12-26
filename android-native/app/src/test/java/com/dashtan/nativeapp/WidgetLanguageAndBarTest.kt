package com.dashtan.nativeapp

import android.content.Context
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.BaseDashtanWidgetProvider
import com.dashtan.nativeapp.notifications.CycleWidgetProvider
import com.dashtan.nativeapp.notifications.MascotWidgetProvider
import com.dashtan.nativeapp.notifications.NativeWidgetStore
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.notifications.QuickLogWidgetProvider
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.model.InsightsModel
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.time.LocalDate

/**
 * The widgets' log button (neutral, «در صف» only briefly after a tap), her app language and
 * direction, and the cycle widget's bar. Everything is applied for real (RemoteViews.apply).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class WidgetLanguageAndBarTest {
    private val ctx: Context get() = ApplicationProvider.getApplicationContext()
    private val today = LocalDate.now().toString() // the providers read the real date
    private val prevToday = DateCore._getRawToday()

    @Before fun setUp() {
        AppContent.init(ctx)
        DateCore.setToday(today)
        NativeWidgetStore.wipe(ctx)
    }

    @After fun tearDown() { DateCore.setToday(prevToday); I18n.setLocale("fa") }

    private fun View.text(id: Int) = findViewById<TextView>(id).text.toString()
    private fun quicklog() = QuickLogWidgetProvider().buildViews(ctx).apply(ctx, FrameLayout(ctx))
    private fun cycle() = CycleWidgetProvider().buildViews(ctx).apply(ctx, FrameLayout(ctx))
    private fun word(locale: String, key: String): String { I18n.setLocale(locale); return I18n.t(key) }

    /** Two periods, the second six days ago: Insights' bar exists (periodsCount >= 2). */
    private fun twoPeriods(): Map<String, DayEntry> =
        (0 until 4).associate { DateCore.addISO(today, -34 + it) to DayEntry(flow = "medium") } +
            (0 until 4).associate { DateCore.addISO(today, -6 + it) to DayEntry(flow = "medium") }

    private fun snapshot(days: Map<String, DayEntry>, locale: String = "fa", decoy: Boolean = false, detail: Boolean = true) {
        I18n.setLocale(locale)
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
        NativeWidgetStore.writeSnapshot(ctx, NotificationsAndWidgets.buildAndSaveWidgetSnapshot(a, days, today, isDecoy = decoy, widgetDetail = detail))
    }

    @Test fun theButtonIsNeutralThenSaysQueuedBrieflyAfterATapThenNeutralAgain() {
        val neutral = word("fa", "widget.log.button")
        val queued = word("fa", "widget.log.queued")
        assertEquals(neutral, quicklog().text(R.id.widget_button))
        val now = System.currentTimeMillis()
        NativeWidgetStore.markLogTap(ctx, now)
        assertEquals(queued, quicklog().text(R.id.widget_button))
        NativeWidgetStore.markLogTap(ctx, now - BaseDashtanWidgetProvider.LOG_CONFIRM_MS - 1)
        assertEquals(neutral, quicklog().text(R.id.widget_button))
    }

    /** The leak this replaced: «✓ امروز ثبت شده» appeared only on days a flow was logged. */
    @Test fun aBleedingDayLooksLikeAnyOtherDayOnTheDiscreetWidget() {
        snapshot(twoPeriods() + (today to DayEntry(flow = "heavy")), detail = false)
        val bleeding = quicklog().text(R.id.widget_button)
        snapshot(twoPeriods(), detail = false)
        assertEquals(bleeding, quicklog().text(R.id.widget_button))
        assertEquals(word("fa", "widget.log.button"), bleeding)
    }

    @Test fun everyWidgetSpeaksHerAppLanguageInItsDirection() {
        for ((locale, dir) in listOf("en" to View.LAYOUT_DIRECTION_LTR, "fa" to View.LAYOUT_DIRECTION_RTL, "ar" to View.LAYOUT_DIRECTION_RTL, "fr" to View.LAYOUT_DIRECTION_LTR)) {
            snapshot(twoPeriods(), locale = locale, detail = false)
            I18n.setLocale("fa") // the widget must apply her language itself, not inherit the process's
            val expected = word(locale, "widget.log.button")
            I18n.setLocale("fa")
            for (root in listOf(quicklog(), cycle(), MascotWidgetProvider().buildViews(ctx).apply(ctx, FrameLayout(ctx)))) {
                assertEquals("$locale button", expected, root.text(R.id.widget_button))
                assertEquals("$locale direction", dir, root.findViewById<View>(R.id.widget_root).layoutDirection)
            }
        }
    }

    @Test fun theDetailedWidgetDrawsTheCycleDayAndTheInsightsBar() {
        snapshot(twoPeriods(), locale = "en")
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = twoPeriods()))
        assertEquals(InsightsModel.phaseTrack(a, today), NativeWidgetStore.track(ctx)) // one geometry, Insights'
        val root = cycle()
        assertEquals(View.VISIBLE, root.findViewById<View>(R.id.widget_line1).visibility)
        assertEquals(I18n.t("calendar.headline.cycleDay", mapOf("day" to a.cycleDay)), root.text(R.id.widget_line1))
        val bar = root.findViewById<ImageView>(R.id.widget_track)
        assertEquals(View.VISIBLE, bar.visibility)
        assertNotNull(bar.drawable)
        assertEquals(View.GONE, root.findViewById<View>(R.id.widget_neutral).visibility)
        assertEquals(word("en", "widget.log.period"), root.text(R.id.widget_button))
    }

    @Test fun underDecoyOrWithDetailOffThereIsNoBarAndNoDay() {
        for ((decoy, detail) in listOf(true to true, false to false)) {
            snapshot(twoPeriods(), decoy = decoy, detail = detail)
            assertNull("decoy=$decoy detail=$detail", NativeWidgetStore.track(ctx))
            val root = cycle()
            assertEquals(View.GONE, root.findViewById<View>(R.id.widget_track).visibility)
            assertEquals(View.GONE, root.findViewById<View>(R.id.widget_line1).visibility)
            assertEquals(View.VISIBLE, root.findViewById<View>(R.id.widget_neutral).visibility)
            assertEquals(word("fa", "widget.log.button"), root.text(R.id.widget_button))
        }
    }

    @Test fun withOnePeriodTheDayShowsButNotTheBar() {
        snapshot((0 until 4).associate { DateCore.addISO(today, -6 + it) to DayEntry(flow = "medium") })
        assertNull(NativeWidgetStore.track(ctx))
        val root = cycle()
        assertEquals(View.GONE, root.findViewById<View>(R.id.widget_track).visibility)
    }

    @Test fun aWipeForgetsHerLanguageAndTheBar() {
        snapshot(twoPeriods(), locale = "en")
        NativeWidgetStore.wipe(ctx)
        assertEquals(I18n.FALLBACK, NativeWidgetStore.locale(ctx))
        assertNull(NativeWidgetStore.track(ctx))
    }

    @Test fun theStoredBarSurvivesItsOwnEncodingAndRejectsAnythingElse() {
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = twoPeriods()))
        I18n.setLocale("ar")
        val t = InsightsModel.phaseTrack(a, today)
        assertEquals(t, NotificationsAndWidgets.decodeTrack(NotificationsAndWidgets.encodeTrack(t)))
        for (junk in listOf(null, "", "1|2|3", "x\u001Fy")) assertNull(NotificationsAndWidgets.decodeTrack(junk))
    }

    /**
     * The second line is one sentence per case (2026-12-02). When it was the Calendar's count glued after
     * «پریود بعدی:», English read «Next period: 3 days» on a period three days LATE.
     */
    @Test fun theSecondLineSaysLateWhenLateInEveryLanguage() {
        for (locale in listOf("fa", "ar", "ur", "ps", "en", "es", "fr", "hy")) {
            I18n.setLocale(locale)
            fun line(key: String, n: Int) = NotificationsAndWidgets.widgetNextPeriodLine(
                com.dashtan.nativeapp.engine.ForecastAndProfile.NextPeriodHeadline(key = key, count = n))
            assertEquals(locale, I18n.t("widget.cycle.late", mapOf("count" to 3)), line("calendar.headline.daysOverdue", 3))
            assertEquals(locale, I18n.t("widget.cycle.nextIn", mapOf("count" to 3)), line("calendar.headline.daysUntil", 3))
            assertEquals(locale, I18n.t("widget.cycle.nextInApprox", mapOf("count" to 3)), line("calendar.headline.daysUntilApprox", 3))
            assertNotEquals(locale, line("calendar.headline.daysUntil", 3), line("calendar.headline.daysOverdue", 3))
            for (k in listOf("widget.cycle.late", "widget.cycle.nextIn", "widget.cycle.nextInApprox"))
                assertNotEquals("$locale $k resolves to itself", k, I18n.t(k, mapOf("count" to 3)))
        }
        I18n.setLocale("fa")
    }

    /**
     * What the launcher reads follows the PHONE's language. A Persian «یادداشت» alone under the disguised
     * icon on an English phone is itself a tell.
     */
    @Test fun theLauncherWordsExistInEveryPhoneLanguage() {
        val persian = Regex("[\\u0600-\\u06FF]")
        for (q in listOf("en", "es", "fr", "hy")) {
            org.robolectric.RuntimeEnvironment.setQualifiers(q)
            val res = ApplicationProvider.getApplicationContext<Context>().resources
            for (id in listOf(R.string.launcher_disguised_label, R.string.widget_neutral_title, R.string.widget_log_neutral,
                    R.string.widget_quicklog_description, R.string.widget_mascot_description, R.string.widget_cycle_description))
                assertFalse("$q: ${res.getString(id)}", persian.containsMatchIn(res.getString(id)))
        }
        for ((q, disguised) in listOf("ar" to "ملاحظات", "ur" to "نوٹس", "ps" to "یادښتونه")) {
            org.robolectric.RuntimeEnvironment.setQualifiers(q)
            assertEquals(q, disguised, ApplicationProvider.getApplicationContext<Context>().getString(R.string.launcher_disguised_label))
        }
    }
}
