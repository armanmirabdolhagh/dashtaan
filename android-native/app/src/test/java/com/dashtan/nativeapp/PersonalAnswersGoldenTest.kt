package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.PersonalAnswers
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.WikiModel
import com.dashtan.nativeapp.ui.model.WikiMoments
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * The wiki outside its tab against personal-golden.json (scripts/native-parity-personal-golden.mjs):
 * engine.js latenessContext / opkStartDay, the Persian LatenessNote, and dangerCheck.js's outcome rule
 * over content/dangerCheck.json. Swift twin: PersonalAnswersGoldenTests.swift.
 */
class PersonalAnswersGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun int(e: JsonElement?): Int? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.intOrNull
    private val audience = WikiModel.parseAudience(File("src/main/assets/content/wiki.audience.json").readText())
    private val table = WikiMoments.parseDangerTable(File("src/main/assets/content/dangerCheck.json").readText())

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    private fun analyze(case: JsonObject): CycleEngine.AnalyzeResult {
        val input = case["input"]!!.jsonObject
        return CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days = PwaBackupCodec.sanitizeDays(case["days"]), trackingGoal = str(input["trackingGoal"]) ?: "track",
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
    }

    private fun lateness(e: JsonElement?) = (e as? JsonObject)?.let {
        PersonalAnswers.Lateness(int(it["daysPast"])!!, int(it["longestPast"]), str(it["verdict"])!!)
    }
    private fun opk(e: JsonElement?) = (e as? JsonObject)?.let {
        PersonalAnswers.OpkStart(int(it["startCycleDay"])!!, str(it["startDate"])!!, str(it["basis"])!!)
    }
    private fun lateNote(e: JsonElement?) = (e as? JsonObject)?.let {
        WikiMoments.LateNote(it["paragraphs"]!!.jsonArray.map { p -> p.jsonPrimitive.content }, str(it["link"])!!, str(it["article"])!!)
    }

    @Test fun personalAnswersMatchThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("personal-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val a = analyze(bySeed[seed]!!.jsonObject)
                // The Calendar gate (2026-12-05): lateCardOnCalendar per patient, and never under decoy.
                if (WikiMoments.showsLateCard(isDecoy = true, a = a) && failures.size < 30) failures += "seed $seed: late card under decoy"
                val got = listOf(PersonalAnswers.latenessContext(a, today), PersonalAnswers.opkStartDay(a),
                    WikiMoments.lateNote(WikiMoments.Reader(a, today, str(gc["lifeStage"]), audience)),
                    WikiMoments.showsLateCard(isDecoy = false, a = a))
                val want = listOf(lateness(gc["lateness"]), opk(gc["opk"]), lateNote(gc["late"]),
                    (gc["lateCard"] as? JsonPrimitive)?.content?.toBoolean())
                if (got != want && failures.size < 30) failures += "seed $seed:\n js=$want\n kt=$got"
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    // DangerCheck.jsx (2026-12-21): «آزمایشی» everywhere in the check except above the emergency result.
    @Test fun experimentalBadgeIsAbsentOnlyOnTheEmergencyResult() {
        assertTrue("chooser / signs", WikiMoments.showsBadge(null))
        assertFalse("emergency", WikiMoments.showsBadge(WikiMoments.outcome(table, "afterBirth", listOf("postpartumWarning.card.signs.bleeding"))))
        assertTrue("today", WikiMoments.showsBadge(WikiMoments.outcome(table, "afterBirth", listOf("postpartumWarning.card.signs.fever"))))
        assertTrue("watch, a sign", WikiMoments.showsBadge(WikiMoments.Outcome("watch", true)))
        assertTrue("none", WikiMoments.showsBadge(WikiMoments.outcome(table, "afterBirth", emptyList())))
    }

    @Test fun dangerOutcomesMatchThePwa() {
        val failures = mutableListOf<String>()
        for (v in fixture("personal-golden.json")["danger"]!!.jsonArray) {
            val o = v.jsonObject
            val ticked = o["ticked"]!!.jsonArray.map { it.jsonPrimitive.content }
            val got = WikiMoments.outcome(table, str(o["path"])!!, ticked)
            val want = WikiMoments.Outcome(str(o["level"])!!, o["anySign"]!!.jsonPrimitive.booleanOrNull!!)
            if (got != want) failures += "${o["path"]} $ticked: js=$want kt=$got"
        }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    @Test fun everySignHasCopyAndEveryPathIsShown() {
        assertEquals(listOf("pregnancy", "heavyBleeding", "afterBirth", "pregnancyEnded").sorted(), table.paths.map { it.id }.sorted())
        // Keys the screens build from data (not literals, so NativeKeysExistTest cannot see them).
        val built = table.paths.map { "dangerCheck.path.${it.id}" } +
            listOf("emergency", "today", "watchSign", "none").flatMap { listOf("dangerCheck.result.$it.title", "dangerCheck.result.$it.text") } +
            table.cards.values.flatten()
        for (k in built) assertTrue("missing copy: $k", I18n.t(k) != k)
        for (p in table.paths) {
            assertTrue(p.id, p.signs.isNotEmpty())
            for (s in p.signs) assertTrue("missing copy: ${s.key}", I18n.t(s.key) != s.key)
        }
    }

    /** Coercion threat model: no way into the wiki, the check or her lateness from the decoy view. */
    @Test fun everyEntryIsAbsentUnderDecoy() {
        assertFalse(WikiMoments.showsInsightsSearch(isDecoy = true))
        assertFalse(WikiMoments.showsDangerCheck(isDecoy = true))
        // showsLateCard's decoy half is checked per golden patient above (it now needs an analysis).
        assertFalse(WikiMoments.showsMissedPillLink(missedDoseActive = true, isDecoy = true))
        assertTrue(WikiMoments.showsInsightsSearch(isDecoy = false))
        assertTrue(WikiMoments.showsMissedPillLink(missedDoseActive = true, isDecoy = false))
        assertFalse(WikiMoments.showsMissedPillLink(missedDoseActive = false, isDecoy = false))
    }
}
