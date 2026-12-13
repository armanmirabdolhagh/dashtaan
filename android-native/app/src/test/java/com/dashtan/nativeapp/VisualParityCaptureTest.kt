package com.dashtan.nativeapp

import androidx.compose.ui.unit.dp
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.height
import android.view.View
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.CycleWidgetProvider
import com.dashtan.nativeapp.notifications.NativeVaultPersistence
import com.dashtan.nativeapp.notifications.QuickLogWidgetProvider
import com.dashtan.nativeapp.security.CoercionSafeStore.DisplayPreferences
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.DashtanRootApp
import com.dashtan.nativeapp.ui.DaySheet
import com.dashtan.nativeapp.ui.DaySheetChrome
import com.dashtan.nativeapp.ui.DaySheetRequest
import com.github.takahirom.roborazzi.captureRoboImage
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * The Android half of scripts/visual-parity.mjs. The script resolves test/fixtures/visual-parity/
 * states.json (defaults, datasets, profile, the seeded vault in the PWA's field names) and passes the
 * resolved file as `-PvisualParityStates`; this draws each state to build/visual-parity/<id>.png at
 * 411dp, 2x. Without that file every case is skipped. Docs: docs/VISUAL_PARITY.md. It draws only.
 *   daySheet  DaySheetChrome { DaySheet } at its natural height, the `panel` row opened
 *   app       DashtanRootApp in a 411 x heightDp window after `steps` (i18n keys), dialogs included
 *   widget    a home-screen widget's RemoteViews, inflated at its provider info's minWidth x minHeight
 */
/** The floating nav's band at the window's bottom edge (NavClearance). */
private const val NAV_BAND_DP = 110f

@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34])
class VisualParityCaptureTest(private val state: JsonObject, private val id: String) {
    @get:Rule val compose = createEmptyComposeRule()

    companion object {
        private const val TAG = "visual-parity"
        private const val WIDTH_DP = 411
        private const val SLOW_MS = 60_000L

        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{1}")
        fun states(): List<Array<Any>> {
            val path = System.getProperty("dashtan.visualParityStates").orEmpty()
            val file = java.io.File(path)
            if (path.isEmpty() || !file.exists()) return listOf(arrayOf(JsonObject(emptyMap()), "none"))
            return Json.parseToJsonElement(file.readText()).jsonArray.map { arrayOf(it.jsonObject, it.jsonObject["id"]!!.jsonPrimitive.content) }
        }
    }

    private fun str(key: String, from: JsonObject = state): String? = (from[key] as? JsonPrimitive)?.contentOrNull
    private val vault get() = state["vault"]!!.jsonObject
    private val locale get() = str("locale") ?: "fa"
    private val calSystem get() = str("calSystem") ?: "jalali"
    private val ctx get() = ApplicationProvider.getApplicationContext<android.content.Context>()

    @Before fun setUp() {
        assumeTrue(System.getProperty("dashtan.capture") == "true" && id != "none")
        // Robolectric has no Android Keystore: the vault is sealed with a software key here.
        com.dashtan.nativeapp.notifications.NativeVaultCipher.testOverride = com.dashtan.nativeapp.security.InMemoryVaultCipher()
        AppContent.init(ctx)
    }

    @Test fun capture() {
        val prev = DateCore._getRawToday()
        try {
            DateCore.setToday(str("today"))
            I18n.setLocale(locale)
            when (str("screen")) {
                "daySheet" -> daySheet()
                "app" -> app()
                "widget" -> widget()
                else -> error("$id: unknown screen ${str("screen")}")
            }
        } catch (e: Throwable) {
            // The script prints this on the composite instead of "gradle failed".
            java.io.File("build/visual-parity").mkdirs()
            java.io.File("build/visual-parity/$id.error.txt").writeText((e.message ?: e.toString()).lineSequence().first())
            throw e
        } finally { DateCore.setToday(prev) }
    }

    private fun launch(heightDp: Int, content: @androidx.compose.runtime.Composable () -> Unit) {
        RuntimeEnvironment.setQualifiers("w${WIDTH_DP}dp-h${heightDp}dp-xhdpi")
        ActivityScenario.launch(ComponentActivity::class.java).onActivity { it.setContent { content() } }
        compose.waitForIdle()
    }

    private fun daySheet() {
        val date = str("date")!!
        val days = PwaBackupCodec.sanitizeDays(vault["days"])
        val profile = PwaBackupCodec.sanitizeProfile(vault["profile"])
        val goal = str("trackingGoal") ?: "track"
        // The arguments MainActivity passes that a state can set (the rest are absent here).
        val a = CycleEngine.analyze(days = days, trackingGoal = goal, menarcheApprox = profile?.menarcheApprox, intents = profile?.intents)
        launch(4000) {
            DashtanDarkRtlTheme(locale = locale, theme = str("theme") ?: "dark") {
                // The 22dp strip on top is Material's drag-handle slot, filled by the invisible DaySheetHandle in
                // MainActivity; DaySheetChrome's header starts 4dp under it, as the PWA's does.
                androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth().testTag(TAG)) {
                    androidx.compose.foundation.layout.Spacer(Modifier.fillMaxWidth().height(22.dp)
                        .background(androidx.compose.ui.graphics.Color.Black))
                    DaySheetChrome(date, calSystem, onClose = {}) {
                        DaySheet(DaySheetRequest(date, days[date] ?: DayEntry(), a, profile, goal, false, null, calSystem, false, {}, {}, {}))
                    }
                }
            }
        }
        str("panel")?.let(::openRow)
        compose.waitForIdle()
        compose.onNodeWithTag(TAG).captureRoboImage("build/visual-parity/$id.png")
    }

    /** Opens a row as she would, never with a second tap that would close it. */
    private fun openRow(panel: String) {
        val row = hasText(I18n.t("dayTab.label.$panel")) and hasClickAction()
        val expanded = SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "expanded")
        if (compose.onAllNodes(row and expanded).fetchSemanticsNodes().isEmpty()) compose.onNode(row).performClick()
    }

    /** The PWA vault (visual-parity.mjs vaultFor) as this app stores it. `fresh` = a first run. */
    private fun seededVault(): VaultState {
        if (state["fresh"]?.jsonPrimitive?.booleanOrNull == true) return VaultState()
        val notif = vault["notifSettings"]?.jsonObject ?: JsonObject(emptyMap())
        fun flag(k: String, d: Boolean) = (notif[k] as? JsonPrimitive)?.booleanOrNull ?: d
        val defaults = VaultState().notifSettings
        val base = VaultState(
            trackingGoal = str("trackingGoal", vault) ?: "track",
            cycleStage = str("cycleStage", vault),
            perimenopauseFlag = (vault["perimenopauseFlag"] as? JsonPrimitive)?.booleanOrNull == true,
            displayPrefs = DisplayPreferences(theme = str("theme", vault) ?: "dark", calSystem = str("calSystem", vault) ?: "jalali",
                locale = str("locale", vault) ?: "fa"),
            seenTours = (vault["seenTours"] as? JsonObject)?.filterValues { (it as? JsonPrimitive)?.booleanOrNull == true }?.keys ?: emptySet(),
            notifSettings = defaults.copy(dailyQuote = flag("dailyQuote", defaults.dailyQuote), dailyLog = flag("dailyLog", defaults.dailyLog)),
            onboardingPending = (vault["onboarded"] as? JsonPrimitive)?.booleanOrNull == false,
            lastExportMillis = (vault["lastExport"] as? JsonPrimitive)?.contentOrNull?.toLongOrNull(),
            lastOpenedAtMillis = (vault["lastOpenedAt"] as? JsonPrimitive)?.contentOrNull?.toLongOrNull(),
        )
        // The PWA stores postpartum as two top-level fields; its backup (what applyDocument reads) nests them.
        val doc = str("postpartumSince", vault)?.let { since ->
            JsonObject(vault + ("postpartum" to JsonObject(mapOf("since" to JsonPrimitive(since),
                "breastfeeding" to JsonPrimitive((vault["postpartumBreastfeeding"] as? JsonPrimitive)?.booleanOrNull == true)))))
        } ?: vault
        return PwaBackupCodec.applyDocument(base, doc)
    }

    private fun app() {
        NativeVaultPersistence.wipe(ctx)
        NativeVaultPersistence.saveVaultState(ctx, seededVault())
        launch(state["heightDp"]!!.jsonPrimitive.int) { DashtanRootApp() }
        for (step in (state["steps"] as? JsonArray).orEmpty()) runStep(step.jsonObject)
        compose.waitForIdle()
        @OptIn(com.github.takahirom.roborazzi.ExperimentalRoborazziApi::class)
        captureScreenRoboImage("build/visual-parity/$id.png")
    }

    private fun label(step: JsonObject, key: String): String {
        val params = (step["params"] as? JsonObject)?.mapValues { (it.value as JsonPrimitive).intOrNull ?: it.value.jsonPrimitive.content } ?: emptyMap()
        return I18n.t(step[key]!!.jsonPrimitive.content, params)
    }

    private fun labelled(text: String, prefix: Boolean = false) =
        if (!prefix) hasContentDescription(text) or hasText(text)
        else SemanticsMatcher("label starts with \"$text\"") { n ->
            (n.config.getOrElseNullable(SemanticsProperties.ContentDescription) { null }.orEmpty() +
                n.config.getOrElseNullable(SemanticsProperties.Text) { null }.orEmpty().map { it.text }).any { it.startsWith(text) }
        }

    /**
     * performScrollTo can leave a control at the bottom edge, under the floating nav or a ping, and a tap
     * at its centre then lands on those (a 1400dp state tapped «ذخیره» and opened the Calendar). A control
     * in that band is scrolled to the middle of the window first, where a person would tap it, so the tap
     * reaches the control, as Playwright's hit check makes sure on the PWA side.
     */
    private fun clearOfNav(node: androidx.compose.ui.test.SemanticsNodeInteraction, matcher: SemanticsMatcher) {
        val bounds = node.fetchSemanticsNode().boundsInRoot
        val rootBottom = compose.onAllNodes(androidx.compose.ui.test.isRoot()).fetchSemanticsNodes().maxOf { it.boundsInRoot.bottom }
        val navTop = rootBottom - NAV_BAND_DP * ctx.resources.displayMetrics.density
        if (bounds.bottom <= navTop) return
        val scrollers = compose.onAllNodes(androidx.compose.ui.test.hasScrollAction() and androidx.compose.ui.test.hasAnyDescendant(matcher))
        if (scrollers.fetchSemanticsNodes().isEmpty()) return
        scrollers.onLast().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.ScrollBy) { it(0f, bounds.center.y - rootBottom / 2) }
        compose.waitForIdle()
    }

    private fun prefix(step: JsonObject) = (step["prefix"] as? JsonPrimitive)?.booleanOrNull == true

    /** The same vocabulary as visual-parity.mjs runStep. */
    private fun runStep(step: JsonObject) {
        when {
            "tap" in step -> {
                val text = label(step, "tap")
                val nodes = compose.onAllNodes(labelled(text, prefix(step)) and hasClickAction())
                val nth = (step["nth"] as? JsonPrimitive)?.intOrNull ?: 0
                if (nodes.fetchSemanticsNodes().size <= nth && (step["optional"] as? JsonPrimitive)?.booleanOrNull == true) return
                check(nodes.fetchSemanticsNodes().size > nth) { "$id: tap: nothing labelled \"$text\" (${step["tap"]})" }
                runCatching { nodes[nth].performScrollTo() }
                clearOfNav(nodes[nth], labelled(text, prefix(step)))
                nodes[nth].performClick()
            }
            "type" in step -> {
                val field = (step["field"] as? JsonPrimitive)?.intOrNull ?: 0
                compose.onAllNodes(hasSetTextAction())[field].performTextInput(step["type"]!!.jsonPrimitive.content)
            }
            "waitFor" in step -> {
                val text = label(step, "waitFor")
                compose.waitUntil(SLOW_MS) { compose.onAllNodes(labelled(text, prefix(step))).fetchSemanticsNodes().isNotEmpty() }
            }
            "day" in step -> {
                // monthsBack / dayOfMonth: worked out by the script in her calendar system (one place for that rule).
                repeat(step["monthsBack"]!!.jsonPrimitive.int) {
                    compose.onNode(hasContentDescription(I18n.t("calendar.nav.prevMonth")) and hasClickAction()).performClick()
                    compose.waitForIdle()
                }
                val num = LocaleDigits.toLocaleDigits(step["dayOfMonth"]!!.jsonPrimitive.content, locale)
                compose.onAllNodes(hasText(num) and hasClickAction())[0].performClick()
            }
            // A date picker's select (`Select`, labelled "<aria>: <shown>"): open it, then choose the option drawn as
            // the number in her digits. The menu is a Popup, a root of its own, and its rows come last in the tree.
            "pick" in step -> {
                val field = compose.onAllNodes(labelled("${label(step, "pick")}:", prefix = true) and hasClickAction())
                check(field.fetchSemanticsNodes().isNotEmpty()) { "$id: pick: no select labelled \"${label(step, "pick")}\"" }
                runCatching { field[0].performScrollTo() }
                field[0].performClick()
                compose.waitForIdle()
                val num = LocaleDigits.toLocaleDigits(step["option"]!!.jsonPrimitive.content, locale)
                val rows = compose.onAllNodes(hasText(num) and hasClickAction())
                check(rows.fetchSemanticsNodes().isNotEmpty()) { "$id: pick: no option $num" }
                rows.onLast().performClick()
            }
            // Real time for work on other threads (PIN hashing), AND the same span on Compose's virtual
            // clock: a sleep alone never moves it, so a 4-second ping stayed on screen in every later
            // capture (gaps row D5), where the PWA's own clock had long since hidden its toast.
            "wait" in step -> step["wait"]!!.jsonPrimitive.int.toLong().let { ms ->
                Thread.sleep(ms)
                compose.mainClock.advanceTimeBy(ms)
            }
        }
        compose.waitForIdle()
    }

    private fun widget() {
        val views = when (str("widget")) {
            "quicklog" -> QuickLogWidgetProvider().buildViews(ctx)
            "cycle" -> CycleWidgetProvider().buildViews(ctx)
            "mascot" -> com.dashtan.nativeapp.notifications.MascotWidgetProvider().buildViews(ctx)
            else -> error("$id: unknown widget ${str("widget")}")
        }
        // Hosted in an activity (Roborazzi captures a View only from one), at the size its provider info
        // declares (minWidth x minHeight): what a launcher gives it, not its content's width.
        val info = java.io.File("src/main/res/xml/widget_${str("widget")}_info.xml").readText()
        fun dp(attr: String) = Regex("""android:$attr="(\d+)dp"""").find(info)!!.groupValues[1].toInt()
        RuntimeEnvironment.setQualifiers("w${WIDTH_DP}dp-h891dp-xhdpi")
        lateinit var view: View
        ActivityScenario.launch(ComponentActivity::class.java).onActivity { activity ->
            val px = { v: Int -> (v * activity.resources.displayMetrics.density).toInt() }
            view = views.apply(activity, FrameLayout(activity))
            activity.setContentView(FrameLayout(activity).apply { addView(view, FrameLayout.LayoutParams(px(dp("minWidth")), px(dp("minHeight")))) })
        }
        compose.waitForIdle()
        view.captureRoboImage("build/visual-parity/$id.png")
    }
}
