package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.ReportModel
import com.dashtan.nativeapp.ui.model.VisitBriefModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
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
 * The visit-prep brief and the doctor report against report-golden.json
 * (scripts/native-parity-report-golden.mjs: generateMedicalBrief and the rendered <MedicalReport>).
 * Swift twin: ReportGoldenTests.swift.
 */
class ReportGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun pairs(e: JsonElement?): List<Pair<String?, String?>> = (e as? JsonArray)?.map { p -> p.jsonArray.let { str(it[0]) to str(it[1]) } }.orEmpty()

    private val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    private fun analyze(case: JsonObject): Pair<CycleEngine.AnalyzeResult, Map<String, CycleEngine.DayEntry>> {
        val input = case["input"]!!.jsonObject
        val days = PwaBackupCodec.sanitizeDays(case["days"])
        return CycleEngine.analyze(CycleEngine.AnalyzeRequest(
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
        )) to days
    }

    /** Runs [check] for every patient with today pinned; returns the collected mismatches. */
    private fun eachCase(check: (seed: String, golden: JsonObject, a: CycleEngine.AnalyzeResult, days: Map<String, CycleEngine.DayEntry>, today: String, fail: (String) -> Unit) -> Unit): List<String> {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("report-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val (a, days) = analyze(bySeed[seed]!!.jsonObject)
                check(seed, gc, a, days, today) { if (failures.size < 30) failures += "seed $seed $it" }
            }
        } finally { DateCore.setToday(prev) }
        return failures
    }

    @Test fun theVisitBriefMatchesThePwa() {
        val failures = eachCase { _, gc, a, days, today, fail ->
            for ((name, includeSex) in listOf("plain" to false, "sex" to true)) {
                val want = gc["brief"]!!.jsonObject[name]
                val got = VisitBriefModel.brief(VisitBriefModel.Request(a, days, today, "jalali", includeSex, catalog))
                if (want == null || want is JsonNull) { if (got != null) fail("$name: js=null kt=$got"); continue }
                val w = want.jsonObject
                if (pairs(w["facts"]) != got?.facts) fail("$name facts:\n  js=${pairs(w["facts"])}\n  kt=${got?.facts}")
                if (pairs(w["questions"]) != got?.questions) fail("$name questions:\n  js=${pairs(w["questions"])}\n  kt=${got?.questions}")
            }
        }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    /** A block as the golden writes it: [type, text...]; tables as head + rows, stats as pairs. */
    private fun asList(b: ReportModel.Block): List<Any?> = when (b) {
        is ReportModel.Block.Title -> listOf("title", b.text)
        is ReportModel.Block.Meta -> listOf("meta", b.text)
        is ReportModel.Block.Stats -> listOf("stats", b.items.map { listOf(it.first, it.second) })
        is ReportModel.Block.Alert -> listOf("alert", b.text)
        is ReportModel.Block.Heading -> listOf("heading", b.text)
        is ReportModel.Block.Subheading -> listOf("subheading", b.text)
        is ReportModel.Block.Note -> listOf("note", b.text)
        // The DRSP grid's column phases and cell marks, the DRSP charts' threshold label and windows, and the
        // legend are compared too (2026-11-24): before, the golden could not see them and Android drew none.
        is ReportModel.Block.Table -> listOf("table", b.head, b.rows) + (if (b.phases != null) listOf(b.phases, b.marks) else emptyList())
        is ReportModel.Block.Chart -> listOf("chart", b.label) +
            (if (b.lineLabel != null) listOf(b.lineLabel, b.bands.map { listOf(it.phase, it.from.toString(), it.to.toString()) }) else emptyList())
        is ReportModel.Block.Legend -> listOf("legend", b.items.map { listOf(it.first, it.second) })
    }

    private fun asList(o: JsonObject): List<Any?> {
        fun strs(e: JsonElement?) = (e as JsonArray).map { str(it) }
        return when (val type = str(o["type"])) {
            "stats" -> listOf(type, o["items"]!!.jsonArray.map { strs(it) })
            "table" -> listOf(type, strs(o["head"]), o["rows"]!!.jsonArray.map { strs(it) }) +
                (if (o["phases"] != null) listOf(strs(o["phases"]), o["marks"]!!.jsonArray.map { strs(it) }) else emptyList())
            "chart" -> listOf(type, str(o["label"])) +
                (if (o["threshold"] != null) listOf(str(o["threshold"]), o["bands"]!!.jsonArray.map { strs(it) }) else emptyList())
            "legend" -> listOf(type, o["items"]!!.jsonArray.map { strs(it) })
            else -> listOf(type, str(o["text"]))
        }
    }

    @Test fun theReportMatchesTheRenderedPwa() {
        val golden = fixture("report-golden.json")
        val sets = golden["optionSets"]!!.jsonArray.map { it.jsonObject }
        val failures = eachCase { _, gc, a, days, today, fail ->
            val mrs = com.dashtan.nativeapp.ui.model.MrsArchive.sanitize(gc["mrsAssessments"])
            for (set in sets) {
                val name = str(set["name"])!!
                val want = gc["reports"]!!.jsonObject[name] ?: continue
                val inc = set["include"]!!.jsonObject
                fun on(k: String) = (inc[k] as? JsonPrimitive)?.content == "true"
                val got = ReportModel.build(ReportModel.Request(a, days, today, "jalali", ReportModel.Include(on("sex"), on("drsp"), on("drspDetail")),
                    (set["drspEnabled"] as JsonPrimitive).content == "true", mrs, catalog)).map(::asList)
                val w = want.jsonArray.map { asList(it.jsonObject) }
                if (w != got) {
                    val i = w.indices.firstOrNull { it >= got.size || w[it] != got[it] } ?: got.size
                    fail("$name block $i:\n  js=${w.getOrNull(i)}\n  kt=${got.getOrNull(i)}")
                }
            }
        }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }
}
