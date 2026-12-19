package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.ScreeningResults
import com.dashtan.nativeapp.engine.ScreeningResults.Record
import com.dashtan.nativeapp.engine.ScreeningResults.Summary
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.DecoyCopy
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.security.PwaBackupCodec.ImportMode
import com.dashtan.nativeapp.security.PwaBackupCodec.ImportOutcome
import com.dashtan.nativeapp.security.PwaBackupCodec.ImportRequest
import com.dashtan.nativeapp.ui.model.ScreeningArchive
import com.dashtan.nativeapp.ui.model.ScreeningModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Saved screening results (gap 19 of docs/PLATFORM_PARITY.md, ported 2026-12-16). The PWA's own vectors
 * are in test/screening-results.test.js; the sanitizer and the summary are also held to the PWA's real
 * code by PwaBackupCodecGoldenTest and NativeContentModelsTest (pwa-codec-golden / screening-golden).
 */
class ScreeningResultsTest {

    private val phq9Saved = Record("r1", "phq9", "2026-12-01", 14, "moderate")

    private fun save(state: VaultState, toolId: String, summary: Summary, isDecoy: Boolean = false, id: String = "id-${state.screeningResults.size}") =
        ScreeningArchive.save(state, ScreeningArchive.SaveRequest(toolId, summary, "2026-12-16", id, isDecoy))

    private val fa by lazy { ScreeningModel.parse(File("src/main/assets/content/screening.fa.json").readText()) }

    @Test fun `a saved PHQ-9 result holds the total and the band and no per-item data`() {
        val tool = fa.readyTools().first { it.id == "phq9" }
        // Two answer sets with the same total that differ only at item 9 (self-harm): the summary, so
        // what is stored, cannot tell them apart.
        val a = listOf(2, 2, 2, 2, 2, 1, 1, 1, 0)
        val b = listOf(2, 2, 2, 2, 2, 1, 1, 0, 1)
        assertEquals(fa.summarize(tool, a), fa.summarize(tool, b))
        val saved = save(VaultState(), "phq9", fa.summarize(tool, b))!!
        val rec = saved.state.screeningResults.single()
        assertEquals(Record(saved.id, "phq9", "2026-12-16", 13, "moderate"), rec)
        // The record type has exactly these five fields: there is nowhere for an answer to go.
        assertEquals(setOf("id", "toolId", "date", "totalScore", "band"),
            Record::class.java.declaredFields.filterNot { java.lang.reflect.Modifier.isStatic(it.modifiers) }.map { it.name }.toSet())
        // And in both written forms (the backup and the on-device vault document) each record is those five keys.
        for (doc in listOf(PwaBackupCodec.toDocument(saved.state),
                PwaBackupCodec.toDocument(saved.state, PwaBackupCodec.DocumentOptions(includeNativeSection = true)))) {
            val r = doc["screeningResults"]!!.jsonArray.single().jsonObject
            assertEquals(setOf("id", "toolId", "date", "totalScore", "band"), r.keys)
            assertTrue(r.values.none { it is JsonArray || it is JsonObject })
        }
    }

    @Test fun `the sanitizer strips smuggled answers, keeps an unknown band as null and drops bad records alone`() {
        val raw = Json.parseToJsonElement("""[
            {"id":"a","toolId":"phq9","date":"2026-09-01","totalScore":14,"band":"moderate","items":[0,1,2,3,2,1,2,2,1]},
            {"id":"b","toolId":"gad7","date":"2026-09-02","totalScore":3,"band":"newBand"},
            {"id":"c","toolId":"nope","date":"2026-09-03","totalScore":1,"band":null},
            {"id":"d","toolId":"phq9","date":"2026-09-04","totalScore":2.5,"band":"mild"},
            {"id":"e","toolId":"phq9","date":"2026-09-05","totalScore":"3","band":"mild"},
            {"id":"a","toolId":"gad7","date":"2026-09-06","totalScore":1,"band":"minimal"},
            {"id":"f","toolId":"findrisc","date":"2026-09-07","totalScore":12.0,"band":"low"},
            7, null, "x"]""")
        assertEquals(listOf(
            Record("a", "phq9", "2026-09-01", 14, "moderate"),
            Record("b", "gad7", "2026-09-02", 3, null),
            Record("f", "findrisc", "2026-09-07", 12, "low"),
        ), ScreeningResults.sanitize(raw))
        assertEquals(emptyList<Record>(), ScreeningResults.sanitize(Json.parseToJsonElement("""{"a":1}""")))
    }

    @Test fun `save and undo add and remove exactly that record, newest first per tool`() {
        val one = save(VaultState(screeningResults = listOf(phq9Saved)), "phq9", Summary(5, "mild"))!!
        assertEquals(2, one.state.screeningResults.size)
        assertEquals(one.id, ScreeningResults.forTool(one.state.screeningResults, "phq9").first().id)
        val undone = ScreeningArchive.delete(one.state, one.id, isDecoy = false)!!.state
        assertEquals(listOf(phq9Saved), undone.screeningResults)
        assertNull(ScreeningArchive.delete(undone, "missing", isDecoy = false))
        // A summary the sanitizer would reject (a score below zero) saves nothing.
        assertNull(save(VaultState(), "phq9", Summary(-1, null)))
        // Neither a score nor a band: nothing she could compare, never saved (2026-12-16).
        assertNull(save(VaultState(), "breast", Summary(null, null)))
        // A category-only tool saves its band key with no score.
        assertEquals(Record("e1", "endo", "2026-12-16", null, "low"), save(VaultState(), "endo", Summary(null, "low"), id = "e1")!!.state.screeningResults.single())
    }

    @Test fun `delete undo puts back exactly that record at its old index, once`() {
        val list = listOf(phq9Saved, Record("r2", "gad7", "2026-12-02", 3, "minimal"), Record("r3", "phq9", "2026-12-03", 9, "mild"))
        val d = ScreeningArchive.delete(VaultState(screeningResults = list), "r2", isDecoy = false)!!
        assertEquals(ScreeningArchive.Removed(list[1], 1), d.removed)
        fun req(id: String = "r2", isDecoy: Boolean = false) = ScreeningArchive.RestoreRequest(d.removed, id, isDecoy)
        assertEquals(list, ScreeningArchive.restore(d.state, req())!!.screeningResults)
        // Refused under decoy, for any id but the last deleted, and when it is already back.
        assertNull(ScreeningArchive.restore(d.state, req(isDecoy = true)))
        assertNull(ScreeningArchive.restore(d.state, req(id = "r3")))
        assertNull(ScreeningArchive.restore(VaultState(screeningResults = list), req()))
        assertNull(ScreeningArchive.restore(d.state, ScreeningArchive.RestoreRequest(null, "r2", false)))
        // A list that got shorter in between: the record goes to the end.
        assertEquals(listOf(list[1]), ScreeningArchive.restore(VaultState(), req())!!.screeningResults)
    }

    @Test fun `under decoy saving and deleting are refused and the results are invisible`() {
        val real = VaultState(screeningResults = listOf(phq9Saved))
        assertNull(save(real, "gad7", Summary(3, "minimal"), isDecoy = true))
        assertNull(ScreeningArchive.delete(real, "r1", isDecoy = true))
        assertEquals(emptyList<Record>(), CoercionSafeStore.displayVaultState(real, isDecoy = true).screeningResults)
        assertEquals(emptyList<Record>(), DecoyCopy.projection(real).screeningResults)
        // The decoy export carries [], the real one carries hers.
        assertEquals(JsonArray(emptyList()), PwaBackupCodec.toDocument(real, PwaBackupCodec.DocumentOptions(isDecoy = true))["screeningResults"])
        assertEquals(1, PwaBackupCodec.toDocument(real)["screeningResults"]!!.jsonArray.size)
        // A decoy session's edits merged back at the next real unlock leave hers as they were.
        val copy = DecoyCopy.fresh(real)
        val merged = DecoyCopy.merge(real, copy.copy(current = copy.current.copy(widgetDetail = true)), 1L)
        assertEquals(listOf(phq9Saved), merged.screeningResults)
    }

    @Test fun `wipe clears them and the vault document keeps them`() {
        val real = VaultState(screeningResults = listOf(phq9Saved))
        assertEquals(emptyList<Record>(), CoercionSafeStore.wipeAll(real).screeningResults)
        val back = PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(real, PwaBackupCodec.DocumentOptions(includeNativeSection = true)))
        assertEquals(listOf(phq9Saved), back.screeningResults)
    }

    @Test fun `merge-import unions results with local winning, replace takes the file, an older file leaves hers`() {
        val mine = VaultState(screeningResults = listOf(phq9Saved))
        val withKey = Json.parseToJsonElement("""{"days":{},"screeningResults":[{"id":"z","toolId":"gad7","date":"2026-10-01","totalScore":9,"band":"mild"},{"id":"other-phone","toolId":"phq9","date":"2026-12-01","totalScore":14,"band":"moderate"}]}""").jsonObject
        val older = Json.parseToJsonElement("""{"days":{}}""").jsonObject
        fun run(file: JsonObject, mode: ImportMode, isDecoy: Boolean = false) = (PwaBackupCodec.applyImport(ImportRequest(mine, file, mode, isDecoy = isDecoy, nowMillis = 1L)) as ImportOutcome.Applied).state
        val union = listOf(phq9Saved, Record("z", "gad7", "2026-10-01", 9, "mild"))
        assertEquals(union, run(withKey, ImportMode.MERGE).screeningResults)
        // Under decoy the merge runs against the raw vault, so hers are kept.
        assertEquals(union, run(withKey, ImportMode.MERGE, isDecoy = true).screeningResults)
        assertEquals(listOf(phq9Saved), run(older, ImportMode.MERGE).screeningResults)
        assertEquals(listOf(Record("z", "gad7", "2026-10-01", 9, "mild"), Record("other-phone", "phq9", "2026-12-01", 14, "moderate")), run(withKey, ImportMode.REPLACE).screeningResults)
        assertEquals(listOf(phq9Saved), run(older, ImportMode.REPLACE).screeningResults)
        assertNotNull(PwaBackupCodec.toDocument(mine)["screeningResults"])
    }

    @Test fun `merge is a union deduped on content, local records kept as is, a clashing id renamed, the cap never drops a local one`() {
        val b = Record("b", "phq9", "2026-12-02", 9, "mild")
        val local = listOf(phq9Saved, b)
        val file = Json.parseToJsonElement("""[
            {"id":"other-phone","toolId":"phq9","date":"2026-12-01","totalScore":14,"band":"moderate"},
            {"id":"n1","toolId":"gad7","date":"2026-12-03","totalScore":4,"band":"minimal"},
            {"id":"b","toolId":"phq9","date":"2026-12-04","totalScore":20,"band":"severe"},
            {"id":"n2","toolId":"gad7","date":"2026-12-03","totalScore":4,"band":"minimal"}]""")
        var n = 0
        fun merge(l: List<Record>, f: kotlinx.serialization.json.JsonElement?) = ScreeningResults.merge(ScreeningResults.MergeRequest(l, f) { "fresh${n++}" })
        val got = merge(local, file)
        assertEquals(local + Record("n1", "gad7", "2026-12-03", 4, "minimal") + Record("fresh0", "phq9", "2026-12-04", 20, "severe"), got)
        assertEquals(local, merge(local, null))
        assertEquals(listOf(phq9Saved), merge(emptyList(), Json.parseToJsonElement("""[{"id":"r1","toolId":"phq9","date":"2026-12-01","totalScore":14,"band":"moderate"}]""")))
        val full = List(com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS) { Record("l$it", "phq9", "2026-12-01", it % 999, null) }
        assertEquals(full, merge(full, Json.parseToJsonElement("""[{"id":"f","toolId":"phq9","date":"2026-12-09","totalScore":1,"band":null}]""")))
    }

    @Test fun `every band ladder matches its tool's data in every locale`() {
        for (f in File("src/main/assets/content").listFiles { x -> x.name.matches(Regex("screening\\.[a-z]{2}\\.json")) }!!) {
            val m = ScreeningModel.parse(f.readText())
            for (t in m.readyTools()) {
                val keys = ScreeningResults.BAND_KEYS[t.id] ?: continue
                // Every key resolves to a title; one past the end does not exist.
                keys.forEach { k -> assertNotNull("${f.name} ${t.id} $k", m.bandTitle(t, k)) }
            }
        }
    }
}
