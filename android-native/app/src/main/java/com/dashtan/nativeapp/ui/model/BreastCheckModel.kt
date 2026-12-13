package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckScheduleResult
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.DateText
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * The breast self-check page (tabs/BreastCheckPage.jsx + breastCheck/statusCopy.js + breastCheck.js
 * addBreastCheck). The schedule itself is BreastCheckTwinAndImporters'; this is what the page says and
 * writes. Swift twin: BreastCheckModel.swift.
 *
 * Under decoy the page reads the DISPLAY archive (empty), a new record is still ADDED but never
 * replaces a same-day record she cannot see, and delete / followed-up are refused — App.jsx's rules.
 */
object BreastCheckModel {
    /** BreastCheckPage.jsx: how long a recent 'changed' record keeps the "next step" card up. */
    const val NEXT_STEP_DAYS = 30

    val SIGN_LABEL_KEYS = mapOf(
        "lump" to "breastCheck.sign.lump", "armpit" to "breastCheck.sign.armpit", "shape" to "breastCheck.sign.shape",
        "skin" to "breastCheck.sign.skin", "redness" to "breastCheck.sign.redness", "nipple" to "breastCheck.sign.nipple",
        "discharge" to "breastCheck.sign.discharge", "pain" to "breastCheck.sign.pain", "other" to "breastCheck.sign.somethingElse",
    )
    val SIDE_LABEL_KEYS = mapOf("right" to "breastCheck.side.right", "left" to "breastCheck.side.left", "both" to "breastCheck.side.both")

    data class Status(val line: String, val sub: String? = null)

    /** statusCopy.js: the status card's two lines for a schedule. */
    fun statusCopy(s: BreastCheckScheduleResult, calSystem: String): Status {
        fun date(iso: String?) = iso?.let { DateText.format(it, calSystem) } ?: ""
        val cycle = s.mode == "cycle"
        return when (s.state) {
            "bleeding" -> Status(t("breastCheck.status.bleeding"))
            "upcoming" -> Status(t(if (cycle) "breastCheck.status.upcomingCycle" else "breastCheck.status.upcomingMonthly", "date" to date(s.windowStart)))
            "due" -> Status(t("breastCheck.status.due"), t("breastCheck.status.dueSub"))
            "done" -> Status(if (cycle) t("breastCheck.status.doneCycle", "date" to date(s.lastCheck))
                else t("breastCheck.status.doneMonthly", "date" to date(s.lastCheck), "next" to date(s.nextDate)))
            "missed" -> Status(if (cycle) t("breastCheck.status.missedCycle") else t("breastCheck.status.missedMonthly", "next" to date(s.nextDate)))
            else -> Status(t("breastCheck.status.anytime"))
        }
    }

    /** The adolescent framing replaces the schedule's words (and the reminder) entirely. */
    fun adolescentStatus() = Status(t("breastCheck.status.adolescent"))

    data class Entry(val result: String, val side: String? = null, val signs: List<String> = emptyList(), val note: String = "")

    /** A 'changed' record needs at least one sign (ChangeForm's needSign). */
    fun canSave(e: Entry): Boolean = e.result == "usual" || e.signs.isNotEmpty()

    data class AddRequest(val entry: Entry, val today: String, val replaceSameDay: Boolean, val id: String, val now: Long)

    /** addBreastCheck: one record per day — a second tap replaces the first, except under decoy. */
    fun added(records: List<BreastCheckRecord>, req: AddRequest): List<BreastCheckRecord> {
        require(canSave(req.entry)) { "a changed record needs at least one sign" }
        val record = BreastCheckRecord(id = req.id, date = req.today, result = req.entry.result, signs = req.entry.signs,
            side = req.entry.side, note = req.entry.note, createdAt = req.now)
        val kept = if (req.replaceSameDay) records.filter { it.date != req.today } else records
        return BreastCheckTwinAndImporters.sanitizeBreastChecks(kept + record)
    }

    private fun latest(records: List<BreastCheckRecord>): BreastCheckRecord? =
        records.fold(null as BreastCheckRecord?) { best, r ->
            if (best == null || r.date > best.date || (r.date == best.date && r.createdAt > best.createdAt)) r else best
        }

    /** The "next step" card: the LATEST record, if it is a recent 'changed' one she has not raised with a doctor yet. */
    fun nextStepRecord(records: List<BreastCheckRecord>, today: String): BreastCheckRecord? =
        latest(records)?.takeIf { it.result == "changed" && !it.followedUp && DateCore.diff(it.date, today) <= NEXT_STEP_DAYS }

    /** HistoryList: newest date first; on one day, the later record first. */
    fun history(records: List<BreastCheckRecord>): List<BreastCheckRecord> =
        records.sortedWith(compareByDescending<BreastCheckRecord> { it.date }.thenByDescending { it.createdAt })

    /** engine.js genRecordId: base-36 time plus eight random base-36 characters (shared with MrsArchive). */
    fun newId(now: Long): String = MrsArchive.newId(now)

    // ── The guide (breastGuide.<locale>.js, generated to assets/content/breastGuide.<l>.json) ──

    @Serializable data class Titled(val title: String, val text: String)
    @Serializable data class When(val title: String, val cycle: String, val noCycle: String)
    @Serializable data class Points(val title: String, val points: List<String>, val rule: String? = null, val note: String? = null, val wait: String? = null)
    @Serializable data class Guide(
        val title: String, val intro: String, val `when`: When, val steps: List<Titled>, val shower: String,
        val normal: Points, val doctor: Points, val screening: Titled, val pregnancy: Titled, val adolescent: Titled,
        /** BREAST_GUIDE.figures: each illustration's caption, by name (poses, coverage, pressure). */
        val figures: Map<String, String> = emptyMap(),
    )

    /** BreastCheckPage.jsx Guide's `figures`: which illustrations sit under which step (by index). */
    private val STEP_FIGURES = listOf(listOf("poses"), listOf("coverage", "pressure"))
    fun figuresForStep(i: Int): List<String> = STEP_FIGURES.getOrElse(i) { emptyList() }

    private val json = Json { ignoreUnknownKeys = true }
    fun parseGuide(text: String): Guide? = runCatching { json.decodeFromString(Guide.serializer(), text) }.getOrNull()

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())
}
