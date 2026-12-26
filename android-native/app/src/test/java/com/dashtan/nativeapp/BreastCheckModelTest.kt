package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.BreastCheckModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * The breast self-check page against breastcheck-golden.json (scripts/native-parity-breastcheck-golden.mjs:
 * breastCheck.js's schedule and gates, statusCopy.js's words), plus the page's own write rules.
 * Swift twin: BreastCheckModelTests.swift.
 */
class BreastCheckModelTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }

    private fun records(e: JsonElement?): List<BreastCheckRecord> = e!!.jsonArray.map { r ->
        val o = r.jsonObject
        BreastCheckRecord(id = str(o["id"])!!, date = str(o["date"])!!, result = str(o["result"])!!,
            signs = o["signs"]?.jsonArray?.map { str(it)!! }.orEmpty(), side = str(o["side"]), note = str(o["note"]) ?: "",
            followedUp = (o["followedUp"] as? JsonPrimitive)?.booleanOrNull ?: false, createdAt = o["createdAt"]!!.jsonPrimitive.longOrNull!!)
    }

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    @Test fun scheduleStatusAndGatesMatchThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("breastcheck-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        fun check(what: String, w: Any?, got: Any?) { if (w != got && failures.size < 30) failures += "$what:\n  js=$w\n  kt=$got" }
        fun checkSchedule(seed: String, g: JsonObject, s: BreastCheckTwinAndImporters.BreastCheckScheduleResult) {
            val ws = g["schedule"]!!.jsonObject
            check("seed $seed schedule", listOf("mode", "state", "lastCheck", "windowStart", "windowEnd", "nextDate", "key").map { str(ws[it]) },
                listOf(s.mode, s.state, s.lastCheck, s.windowStart, s.windowEnd, s.nextDate, s.key))
            val st = BreastCheckModel.statusCopy(s, "jalali")
            val wst = g["status"]!!.jsonObject
            check("seed $seed status", str(wst["line"]) to str(wst["sub"]), st.line to st.sub)
        }
        try {
            for (gc in golden["cases"]!!.jsonArray) {
                val g = gc.jsonObject
                val seed = str(g["seed"])!!
                val input = bySeed[seed]!!.jsonObject["input"]!!.jsonObject
                val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                    days = PwaBackupCodec.sanitizeDays(bySeed[seed]!!.jsonObject["days"]), trackingGoal = str(input["trackingGoal"]) ?: "track",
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
                val s = BreastCheckTwinAndImporters.breastCheckSchedule(BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
                    a.bleedEpisodes, a.predictionsSuspended, records(g["checks"]), str(g["since"]), today))
                checkSchedule(seed, g, s)
                val profile = CoercionSafeStore.UserProfile(lifeStage = str(g["profile"]!!.jsonObject["lifeStage"])!!)
                check("seed $seed offered", g["reminderOffered"]!!.jsonPrimitive.booleanOrNull, BreastCheckTwinAndImporters.breastCheckReminderOffered(profile, a))
                check("seed $seed adolescent", g["adolescent"]!!.jsonPrimitive.booleanOrNull, BreastCheckTwinAndImporters.breastCheckAdolescent(profile, a))
            }
            for (gc in golden["monthly"]!!.jsonArray) {
                val g = gc.jsonObject
                val s = BreastCheckTwinAndImporters.breastCheckSchedule(BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
                    emptyList(), g["predictionsSuspended"]!!.jsonPrimitive.booleanOrNull!!, records(g["checks"]), str(g["since"]), today))
                checkSchedule(str(g["seed"])!!, g, s)
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    private val today = "2026-10-23"
    private fun add(list: List<BreastCheckRecord>, e: BreastCheckModel.Entry, replace: Boolean = true, id: String = "x", now: Long = 1) =
        BreastCheckModel.added(list, BreastCheckModel.AddRequest(e, today, replace, id, now))

    @Test fun oneRecordPerDayExceptUnderDecoyWhereNothingHiddenIsReplaced() {
        val first = add(emptyList(), BreastCheckModel.Entry("usual"), id = "a")
        val replaced = add(first, BreastCheckModel.Entry("changed", "left", listOf("lump")), id = "b", now = 2)
        assertEquals(listOf("b"), replaced.map { it.id })
        val decoy = add(first, BreastCheckModel.Entry("usual"), replace = false, id = "c", now = 2)
        assertEquals(listOf("a", "c"), decoy.map { it.id })
        assertFalse(BreastCheckModel.canSave(BreastCheckModel.Entry("changed")))   // needSign
        assertTrue(runCatching { add(emptyList(), BreastCheckModel.Entry("changed")) }.isFailure)
        assertEquals("", add(emptyList(), BreastCheckModel.Entry("usual", "left", listOf("lump"), "x")).single().note)   // usual carries nothing
    }

    @Test fun theNextStepCardIsTheLatestRecentUnresolvedChange() {
        val changed = BreastCheckRecord(id = "c", date = "2026-10-01", result = "changed", signs = listOf("lump"), createdAt = 1)
        assertEquals("c", BreastCheckModel.nextStepRecord(listOf(changed), today)?.id)
        assertNull(BreastCheckModel.nextStepRecord(listOf(changed.copy(followedUp = true)), today))
        assertNull(BreastCheckModel.nextStepRecord(listOf(changed.copy(date = "2026-09-01")), today))           // older than 30 days
        val laterUsual = BreastCheckRecord(id = "u", date = "2026-10-10", result = "usual", createdAt = 2)
        assertNull(BreastCheckModel.nextStepRecord(listOf(changed, laterUsual), today))                          // only the LATEST counts
        assertEquals(listOf("u", "c"), BreastCheckModel.history(listOf(changed, laterUsual)).map { it.id })
        assertEquals("breastcheck", com.dashtan.nativeapp.ui.model.FeedModel.actionTab("openBreastCheck"))
        assertEquals("data", com.dashtan.nativeapp.ui.model.FeedModel.actionTab("somethingNew"))
    }

    @Test fun everyLocaleGuideParses() {
        for (l in listOf("fa", "ar", "ur", "ps", "en", "es", "fr", "hy")) {
            val g = BreastCheckModel.parseGuide(File("src/main/assets/content/breastGuide.$l.json").readText())
            assertEquals(l, 3, g?.steps?.size)
        }
    }
}
