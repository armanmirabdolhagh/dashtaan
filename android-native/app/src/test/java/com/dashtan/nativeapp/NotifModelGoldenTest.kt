package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifCadence
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationEvaluationRequest
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.Catalog
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * Every lock-screen push src/notifications.js sends (test/fixtures/native-parity/notif-golden.json,
 * scripts/native-parity-notif-golden.mjs): the rich-golden patients at four clocks, with the PWA's
 * defaults, with every toggle on, in every locale, plus multi-day runs that carry the cadence state
 * and the once-a-day de-dupe from one call to the next. Rebuilt by
 * NotificationsAndWidgets.evaluateAllNotifications from the same days and analyze() inputs.
 * Swift twin: NotifModelGoldenTests.swift.
 */
class NotifModelGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }

    private fun file(rel: String): File = listOf("../../$rel", "../$rel").map(::File).first { it.exists() }
    private fun fixture(name: String): JsonObject = Json.parseToJsonElement(file("test/fixtures/native-parity/$name").readText()).jsonObject

    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }

    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun long(e: JsonElement?): Long? = str(e)?.toDouble()?.toLong()

    private val catalog by lazy { Catalog.parse(File("src/main/assets/catalogs.json").readText()) }
    private val quotes = mutableMapOf<String, List<String>>()
    private fun quotesFor(locale: String) = quotes.getOrPut(locale) {
        Json.decodeFromString<List<String>>(File("src/main/assets/content/quotes.$locale.json").readText())
    }

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
    }

    private lateinit var analyses: Map<String, Pair<CycleEngine.AnalyzeResult, Map<String, CycleEngine.DayEntry>>>

    private fun analyseAll(rich: JsonObject) {
        analyses = rich["cases"]!!.jsonArray.associate { c ->
            val case = c.jsonObject
            val input = case["input"]!!.jsonObject
            val days = PwaBackupCodec.sanitizeDays(case["days"])
            val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                days = days, trackingGoal = str(input["trackingGoal"]) ?: "track",
                cycleStage = decode<String>(input, "cycleStage"),
                perimenopauseFlag = decode<Boolean>(input, "perimenopauseFlag") ?: false,
                postpartum = decode<CycleEngine.PostpartumState>(input, "postpartum"),
                pregnantSince = decode<String>(input, "pregnantSince"),
                contraceptionState = decode<CycleEngine.ContraceptionState>(input, "contraceptionState"),
                contraceptionEvents = decode<CycleEngine.ContraceptionEvents>(input, "contraceptionEvents") ?: CycleEngine.ContraceptionEvents(),
                menarcheApprox = decode<String>(input, "menarcheApprox"),
                pregnancyHistory = decode<List<CycleEngine.PregnancyEpisode>>(input, "pregnancyHistory") ?: emptyList(),
                intents = decode<List<String>>(input, "intents"),
            ))
            case["seed"]!!.jsonPrimitive.content to (a to days)
        }
    }

    /** One case's inputs as the request the background check builds. */
    private fun request(seed: String, c: JsonObject, today: String, hour: Int, nowMs: Long, fired: Set<String>, cadence: NotifCadence): NotificationEvaluationRequest {
        val settings = json.decodeFromJsonElement<NotificationSettings>(c["settings"]!!).copy(breastCheckSince = str(c["breastCheckSince"]))
        val locale = str(c["locale"])!!
        val habit = str(c["habitNudgeCandidateId"])
        val (a, days) = analyses[seed]!!
        return NotificationEvaluationRequest(
            analysis = a, days = days, settings = settings, todayIso = today, currentHour = hour, nowMillis = nowMs,
            alreadyFiredTodayIds = fired,
            doctorVisits = c["doctorVisits"]!!.jsonArray.map { it.jsonPrimitive.content },
            lastExportMillis = long(c["lastExport"]),
            habitNudgeCandidateId = habit, habitTitleKey = habit?.let { catalog.actionTitleKeys[it] },
            twinGraceModeActive = c["twinGraceModeActive"]!!.jsonPrimitive.content.toBoolean(),
            quotes = quotesFor(locale), cadence = cadence,
        )
    }

    private fun shown(arr: JsonElement?) = arr!!.jsonArray.map { val o = it.jsonObject; Triple(str(o["id"]), str(o["title"]), str(o["body"])) }
    private fun got(r: NotificationsAndWidgets.FullNotificationEvaluationResult) = r.notifications.map { Triple(it.id, it.title, it.body) }

    @Test fun everyPushMatchesNotificationsJs() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("notif-golden.json")
        val prev = DateCore._getRawToday()
        DateCore.setToday(str(golden["today"])!!)
        val failures = mutableListOf<String>()
        var pushes = 0
        try {
            analyseAll(rich)
            for (g in golden["cases"]!!.jsonArray) {
                val c = g.jsonObject
                val seed = c["seed"]!!.jsonPrimitive.content
                val hour = c["hour"]!!.jsonPrimitive.content.toInt()
                I18n.setLocale(str(c["locale"])!!)
                val want = shown(c["shown"])
                val have = got(NotificationsAndWidgets.evaluateAllNotifications(
                    request(seed, c, str(c["today"])!!, hour, long(c["nowMs"])!!, emptySet(), NotifCadence())))
                pushes += want.size
                if (want != have && failures.size < 30) failures += "seed $seed @$hour ${str(c["locale"])}:\n  js=$want\n  kt=$have"
            }
            I18n.setLocale("fa")
            for (q in golden["sequences"]!!.jsonArray) {
                val sq = q.jsonObject
                val seed = sq["seed"]!!.jsonPrimitive.content
                var cadence = NotifCadence()
                val firedOn = mutableMapOf<String, MutableSet<String>>()
                for (st in sq["steps"]!!.jsonArray) {
                    val step = st.jsonObject
                    val today = str(step["today"])!!
                    val hour = step["hour"]!!.jsonPrimitive.content.toInt()
                    val fired = firedOn.getOrPut(today) { mutableSetOf() }
                    val r = NotificationsAndWidgets.evaluateAllNotifications(request(seed, sq, today, hour, long(step["nowMs"])!!, fired.toSet(), cadence))
                    cadence = r.nextCadence
                    fired += r.notifications.map { it.id }
                    val want = shown(step["shown"])
                    pushes += want.size
                    if (want != got(r) && failures.size < 30) failures += "sequence $seed $today @$hour:\n  js=$want\n  kt=${got(r)}"
                }
            }
        } finally {
            DateCore.setToday(prev)
            I18n.setLocale("fa")
        }
        assertTrue("only $pushes pushes", pushes > 1000)
        assertTrue("${failures.size} mismatches\n" + failures.joinToString("\n"), failures.isEmpty())
    }

    /** App.jsx: the open always stamps lastOpenedAt; a return stamps again only after an hour. */
    @Test fun openStampFollowsAppJsx() {
        val hour = NotificationsAndWidgets.OPEN_STAMP_THROTTLE_MS
        org.junit.Assert.assertEquals(1_000L, NotificationsAndWidgets.openStamp(999L, 1_000L, isLaunch = true))
        org.junit.Assert.assertNull(NotificationsAndWidgets.openStamp(1_000L, 1_000L + hour - 1, isLaunch = false))
        org.junit.Assert.assertEquals(1_000L + hour, NotificationsAndWidgets.openStamp(1_000L, 1_000L + hour, isLaunch = false))
    }
}
