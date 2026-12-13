package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/**
 * The Menopause Rating Scale archive (MrsSettings.jsx + engine.js sanitizeMrsAssessments), stored
 * where the PWA backup keeps it (`mrsAssessments`, in the vault's passthrough JSON), so a backup
 * round-trips it either way. analyze() never reads it: the trend is computed here, at the display
 * layer, as the PWA does. Under decoy the list is EMPTY ([visible]), as applyArchiveDecoy empties it.
 * Swift twin: MrsArchive.swift.
 */
object MrsArchive {
    private const val KEY = "mrsAssessments"
    /** engine.js MAX_ARCHIVE_RECORDS: a defensive cap, not a usage ceiling. */
    const val MAX_RECORDS = 1000
    /** engine.js MRS_SEVERITY_SCALE: 0..4, each with its bundle label. */
    val SEVERITY = (0..4).map { it to "mrsScale.v$it.label" }
    /** MrsSettings.jsx MRS_DOMAIN_ORDER / MRS_DOMAIN_LABELS. */
    val DOMAINS = listOf("somatic" to "mrsSettings.domain.somatic", "psychological" to "mrsSettings.domain.psychological",
        "urogenital" to "mrsSettings.domain.urogenital")

    data class Assessment(val id: String, val date: String, val items: Map<Int, Int>, val createdAt: Long) {
        val score: DrspAndMrsEngine.MrsScore get() = DrspAndMrsEngine.mrsScoreFor(items)
    }

    /** One history row: the assessment and its total's change from the chronologically previous one. */
    data class Row(val assessment: Assessment, val delta: Int?)

    data class NewAssessment(val draft: Map<Int, Int>, val today: String, val id: String, val now: Long)

    fun read(passthroughJson: String?): List<Assessment> = sanitize(Passthrough.get(passthroughJson, KEY))

    /** What the screens may show: nothing under decoy. */
    fun visible(passthroughJson: String?, isDecoy: Boolean): List<Assessment> = if (isDecoy) emptyList() else read(passthroughJson)

    fun write(passthroughJson: String?, list: List<Assessment>): String {
        val arr = JsonArray(list.takeLast(MAX_RECORDS).map { a ->
            JsonObject(mapOf(
                "id" to JsonPrimitive(a.id),
                "date" to JsonPrimitive(a.date),
                "items" to JsonObject(a.items.toSortedMap().entries.associate { (n, v) -> n.toString() to JsonPrimitive(v) }),
                "createdAt" to JsonPrimitive(a.createdAt),
            ))
        })
        return Passthrough.with(passthroughJson, KEY, arr)
    }

    /**
     * sanitizeMrsAssessments: a record needs an ISO date and at least one item in 0..4 (a PARTIAL one is
     * kept — mrsScoreFor scores a missing item 0, "unrated", not "absent"). A missing id gets a stable one.
     */
    fun sanitize(raw: JsonElement?): List<Assessment> {
        val arr = raw as? JsonArray ?: return emptyList()
        val out = arr.mapIndexedNotNull { index, el ->
            val o = el as? JsonObject ?: return@mapIndexedNotNull null
            val date = (o["date"] as? JsonPrimitive)?.takeIf { it.isString }?.content
            if (!DateCore.isValidIsoDate(date)) return@mapIndexedNotNull null
            val itemsObj = o["items"] as? JsonObject ?: return@mapIndexedNotNull null
            val items = DrspAndMrsEngine.MRS_ITEMS.mapNotNull { item ->
                val d = (itemsObj[item.n.toString()] as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
                d?.takeIf { it == Math.floor(it) && it in 0.0..4.0 }?.let { item.n to it.toInt() }
            }.toMap()
            if (items.isEmpty()) return@mapIndexedNotNull null
            val createdAt = (o["createdAt"] as? JsonPrimitive)?.takeIf { !it.isString }?.longOrNull ?: 0L
            val id = (o["id"] as? JsonPrimitive)?.takeIf { it.isString && it.content.isNotEmpty() }?.content ?: "mrs-$date-$index"
            Assessment(id, date!!, items, createdAt)
        }
        return out.takeLast(MAX_RECORDS)
    }

    /** engine.js genRecordId: base-36 time plus eight random base-36 characters. */
    fun newId(now: Long, random: kotlin.random.Random = kotlin.random.Random.Default): String =
        java.lang.Long.toString(now, 36) + (1..8).map { "0123456789abcdefghijklmnopqrstuvwxyz"[random.nextInt(36)] }.joinToString("")

    /** The form enforces completeness before submit; the sanitizer does not. */
    fun isComplete(draft: Map<Int, Int>): Boolean = DrspAndMrsEngine.MRS_ITEMS.all { draft[it.n] in 0..4 }

    fun added(list: List<Assessment>, new: NewAssessment): List<Assessment> {
        require(isComplete(new.draft)) { "an MRS assessment is saved only when every item is answered" }
        return list + Assessment(new.id, new.today, new.draft, new.now)
    }

    fun removed(list: List<Assessment>, id: String): List<Assessment> = list.filter { it.id != id }

    /** Newest first, each with its change from the one before it in time (the next row). */
    fun history(list: List<Assessment>): List<Row> {
        val sorted = list.sortedByDescending { it.date }
        return sorted.mapIndexed { i, a -> Row(a, sorted.getOrNull(i + 1)?.let { a.score.total - it.score.total }) }
    }

    /** MrsSettings.jsx: the form opens by itself only when there is no history yet. */
    fun formOpensFirst(list: List<Assessment>): Boolean = list.isEmpty()

    /** ProfileSettings.jsx: the row shows for the perimenopause flag, OR when she already has assessments (demote, don't hide). */
    fun rowVisible(perimenopauseFlag: Boolean, list: List<Assessment>): Boolean = perimenopauseFlag || list.isNotEmpty()
}
