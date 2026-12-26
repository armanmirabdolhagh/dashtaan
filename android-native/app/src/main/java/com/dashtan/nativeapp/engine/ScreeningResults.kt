package com.dashtan.nativeapp.engine

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put

/**
 * Saved screening results: port of `src/screening/screeningResults.js` (2026-12-16, Android 2026-12-16).
 *
 * A result is saved ONLY when she taps save on the result screen (the maintainers' decision: the tap is the
 * consent). A record is `{id, toolId, date, totalScore, band}` and nothing else: never her answers, so
 * never PHQ-9 item 9. [Record] has no field that could hold an answer, and [sanitize] builds each record
 * field by field, so a backup carrying `items` or `values` cannot get them into the vault.
 *
 * The sanitizer is TOTAL, as the PWA's: one bad record is dropped alone, an unknown band (a newer build's
 * ladder) drops only the band, a duplicate id keeps the first, the list is capped at the archive cap.
 * `PwaBackupCodecGoldenTest` holds it to the PWA's own output on `pwa-codec-golden.json`.
 */
object ScreeningResults {

    data class Record(val id: String, val toolId: String, val date: String, val totalScore: Int?, val band: String?)

    /** What saving one result stores beside the tool and the date (Screening.jsx `summarizeResult`). */
    data class Summary(val totalScore: Int?, val band: String?)

    /** SCREENING_RESULT_TOOL_IDS: every tool the app can score in any locale. */
    val TOOL_IDS = listOf("phq9", "gad7", "iof", "breast", "cvd", "thyroid", "uterine", "perinatal",
        "endo", "hmb", "isi", "findrisc", "threeiq", "psst", "cervical")

    /**
     * SCREENING_BAND_KEYS, in the tool's OWN order: the index is the position in the tool's `bands`
     * (phq9, gad7, findrisc) or its per-tool `branches` (isi, endo, hmb, threeiq, psst). cervical has
     * none on purpose: its steps encode «pregnant» and «never sexually active».
     */
    val BAND_KEYS: Map<String, List<String>> = mapOf(
        "phq9" to listOf("minimal", "mild", "moderate", "moderatelySevere", "severe"),
        "gad7" to listOf("minimal", "mild", "moderate", "severe"),
        "findrisc" to listOf("low", "slightlyElevated", "moderate", "high", "veryHigh"),
        "isi" to listOf("none", "subthreshold", "moderate", "severe"),
        "endo" to listOf("high", "moderate", "low"),
        "hmb" to listOf("high", "moderate", "low", "symptomsOnly"),
        "threeiq" to listOf("none", "stress", "urge", "mixed", "atypical"),
        "psst" to listOf("pmdd", "moderatePms", "mild"),
    )

    private const val MAX_SCORE = 999
    private const val MAX_ID = 64
    private val ISO = Regex("^\\d{4}-\\d{2}-\\d{2}$")

    /** `key(i)`: the band key at index [i] of the tool's ladder, or null. */
    fun bandKey(toolId: String, index: Int?): String? = index?.takeIf { it >= 0 }?.let { BAND_KEYS[toolId]?.getOrNull(it) }

    private fun cleanBand(toolId: String, v: String?): String? = v?.takeIf { BAND_KEYS[toolId]?.contains(it) == true }

    /** One record, or null. Built from named fields only. */
    private fun sanitizeOne(id: String?, toolId: String?, date: String?, totalScore: Int?, band: String?): Record? {
        if (toolId == null || toolId !in TOOL_IDS) return null
        if (date == null || !ISO.matches(date)) return null
        if (id.isNullOrEmpty() || id.length > MAX_ID) return null
        if (totalScore != null && totalScore !in 0..MAX_SCORE) return null
        return Record(id, toolId, date, totalScore, cleanBand(toolId, band))
    }

    private fun JsonElement?.string(): String? = (this as? JsonPrimitive)?.takeIf { it.isString }?.content

    /**
     * JS `cleanScore`: null/absent is null; an integer in range is kept; anything else (a string, a
     * fraction, a negative) makes the record malformed. Returns `Result.failure` for malformed.
     */
    private fun score(e: JsonElement?): kotlin.Result<Int?> {
        if (e == null || e is JsonNull) return kotlin.Result.success(null)
        val p = e as? JsonPrimitive ?: return kotlin.Result.failure(IllegalArgumentException())
        if (p.isString) return kotlin.Result.failure(IllegalArgumentException())
        val d = p.doubleOrNull ?: return kotlin.Result.failure(IllegalArgumentException())
        if (d.isNaN() || d.isInfinite() || d != Math.floor(d) || d < 0 || d > MAX_SCORE) return kotlin.Result.failure(IllegalArgumentException())
        return kotlin.Result.success(d.toInt())
    }

    /** `sanitizeScreeningResults`: never throws, never drops the list for one bad record. */
    fun sanitize(raw: JsonElement?): List<Record> {
        val out = mutableListOf<Record>()
        val seen = HashSet<String>()
        for (r in (raw as? JsonArray).orEmpty()) {
            val o = r as? JsonObject ?: continue
            val s = score(o["totalScore"])
            if (s.isFailure) continue
            val clean = sanitizeOne(o["id"].string(), o["toolId"].string(), o["date"].string(), s.getOrNull(), o["band"].string()) ?: continue
            if (seen.add(clean.id)) out += clean
        }
        return out.takeLast(BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS)
    }

    /** The same rules over records already in memory (a save, an undo, a loaded vault). */
    fun sanitize(list: List<Record>): List<Record> {
        val seen = HashSet<String>()
        return list.mapNotNull { sanitizeOne(it.id, it.toolId, it.date, it.totalScore, it.band) }
            .filter { seen.add(it.id) }.takeLast(BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS)
    }

    /** `makeScreeningResult`: the one way a record is made; null rather than a half-valid record. */
    fun make(id: String, toolId: String, date: String, summary: Summary): Record? =
        sanitizeOne(id, toolId, date, summary.totalScore, summary.band)

    /** `resultsForTool`: her saved results for one tool, newest first; a same-day tie keeps the later save first. */
    fun forTool(results: List<Record>, toolId: String): List<Record> =
        results.withIndex().filter { it.value.toolId == toolId }
            .sortedWith { x, y -> if (x.value.date == y.value.date) y.index - x.index else -x.value.date.compareTo(y.value.date) }
            .map { it.value }

    /** `mergeScreeningResults`' inputs: the raw on-device list, the file's raw array, and an id maker (engine.js genRecordId). */
    data class MergeRequest(val local: List<Record>, val incoming: JsonElement?, val newId: () -> String)

    /**
     * Merge-import (2026-12-16): the UNION of the device's list and the file's. Same result when
     * {toolId, date, totalScore, band} match (ids not compared). LOCAL WINS: every on-device record kept,
     * in order; a same id with different content gets a fresh id; past the cap, file records are left out.
     */
    fun merge(req: MergeRequest): List<Record> {
        val mine = sanitize(req.local)
        val theirs = sanitize(req.incoming)
        fun sig(r: Record) = listOf(r.toolId, r.date, r.totalScore?.toString() ?: "", r.band ?: "").joinToString("|")
        val seenSig = mine.map(::sig).toHashSet()
        val seenId = mine.map { it.id }.toHashSet()
        val added = mutableListOf<Record>()
        for (r in theirs) {
            if (!seenSig.add(sig(r))) continue
            val rec = if (r.id in seenId) r.copy(id = req.newId()) else r
            seenId += rec.id
            added += rec
        }
        val room = maxOf(0, BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS - mine.size)
        return if (room > 0) mine + added.drop(maxOf(0, added.size - room)) else mine
    }

    /** The backup file's shape, the PWA's key order. */
    fun toJson(list: List<Record>): JsonArray = buildJsonArray {
        list.forEach { r ->
            add(buildJsonObject {
                put("id", r.id); put("toolId", r.toolId); put("date", r.date)
                put("totalScore", r.totalScore?.let(::JsonPrimitive) ?: JsonNull)
                put("band", r.band?.let(::JsonPrimitive) ?: JsonNull)
            })
        }
    }
}
