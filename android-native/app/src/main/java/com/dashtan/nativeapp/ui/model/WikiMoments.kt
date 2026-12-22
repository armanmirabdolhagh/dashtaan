package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.engine.PersonalAnswers
import com.dashtan.nativeapp.i18n.I18n
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * The wiki outside a tab (PWA 2026-11-01: WikiPage.jsx, PersonalAnswers.jsx, DangerCheck.jsx). There is no
 * wiki TAB since 2026-11-03, so the answers open from the moment the question comes up and from the
 * Insights «سؤال داری؟» box. Every entry point is absent under decoy: the
 * gates below are the one place the screens ask. Swift twin: WikiMoments.swift. Golden: personal-golden.json.
 */
object WikiMoments {
    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())

    // ── Entry gates (App.jsx wikiOpeners: every opener null under decoy) ──

    /** Insights «سؤال داری؟» search box: the one way into the wiki that is not tied to a moment. */
    fun showsInsightsSearch(isDecoy: Boolean) = !isDecoy
    /** The danger-sign check's openers (Insights link, warning cards, the three articles). */
    fun showsDangerCheck(isDecoy: Boolean) = !isDecoy
    /**
     * The «past your usual date» card on Calendar: never under decoy (her own lateness must not be on screen
     * then), and only once the headline itself escalates — PersonalAnswers.jsx `lateCardOnCalendar`
     * (2026-12-05): an unusually long cycle, or a confirmed date already passed. The article keeps the card.
     */
    fun showsLateCard(isDecoy: Boolean, a: CycleEngine.AnalyzeResult) =
        !isDecoy && (a.unusuallyLongCycle || (!a.predictionPending && (a.daysToNext ?: 0) < 0))
    /** The missed-pill article link in «پروفایل من», while a missed dose is active (`a.missedDoseActive`). */
    fun showsMissedPillLink(missedDoseActive: Boolean, isDecoy: Boolean) = !isDecoy && missedDoseActive

    // ── Answers from her own data ──

    /** PersonalAnswers.jsx `readsAsAdolescent`: her life stage says so, or the calendar-only first-years window is open. */
    fun readsAsAdolescent(a: CycleEngine.AnalyzeResult?, lifeStage: String?, audience: WikiModel.Audience) =
        (lifeStage != null && lifeStage in audience.adolescentLifeStages) || a?.developmentallyNormal == true

    /** What the answers from her own data read: the DISPLAY analysis and profile, so decoy is already applied. */
    data class Reader(val a: CycleEngine.AnalyzeResult, val today: String, val lifeStage: String?, val audience: WikiModel.Audience)

    /** LatenessNote: the facts paragraph, the next step, the link and the article it opens. */
    data class LateNote(val paragraphs: List<String>, val link: String, val article: String)

    /**
     * Null when LatenessNote renders nothing: the injectable's date does not apply, the engine's «no period
     * for 3 months» note speaks instead, or the usual date has not passed.
     */
    fun lateNote(r: Reader): LateNote? {
        val a = r.a
        if (!ForecastAndProfile.periodDateApplies(a) || a.noPeriodNote != null) return null
        val ctx = PersonalAnswers.latenessContext(a, r.today) ?: return null
        val teen = readsAsAdolescent(a, r.lifeStage, r.audience)
        val verdict = when (ctx.verdict) {
            "withinUsual" -> t("personal.late.withinUsual", "count" to ctx.longestPast)
            "beyondUsual" -> t("personal.late.beyondUsual")
            else -> t("personal.late.tooFewCycles")
        }
        val facts = listOf(t("personal.late.daysPast", "count" to ctx.daysPast), verdict)
        return LateNote(
            paragraphs = listOf(facts.joinToString(" "), t(if (teen) "personal.late.teenNote" else "personal.late.pregnancyStep")),
            link = t(if (teen) "wikiMoment.late.pubertyLink" else "wikiMoment.late.pregnancyLink"),
            article = if (teen) "puberty-menarche" else "pregnancy-tests",
        )
    }

    /** OpkStartNote's two sentences; [formatDate] is format.js fmtDate in her calendar. Null without enough cycles. */
    fun opkNote(r: Reader, formatDate: (String) -> String): List<String>? {
        val opk = PersonalAnswers.opkStartDay(r.a) ?: return null
        // A start date already behind her reads as "you missed it", so then only the cycle day is said.
        val first = if (opk.startDate >= r.today) t("personal.opk.start", "day" to opk.startCycleDay, "date" to formatDate(opk.startDate))
            else t("personal.opk.startDay", "day" to opk.startCycleDay)
        val basis = if (opk.basis == "shortest") t("personal.opk.basisShortest") else t("personal.opk.basisUsual", "offset" to PersonalAnswers.OPK_DAYS_BEFORE_PERIOD)
        return listOf(first, basis)
    }

    /** DrspPmsNote: (title, text). */
    fun drspNote(drspEnabled: Boolean): Pair<String, String> =
        if (drspEnabled) t("personal.drsp.titleOn") to t("personal.drsp.on") else t("personal.drsp.titleOff") to t("personal.drsp.off")

    /** What an opened article shows above its answers (PersonalAnswers.jsx `personalNotesFor`). */
    sealed interface ArticleNote {
        data object Late : ArticleNote
        data object Opk : ArticleNote
        data object Drsp : ArticleNote
        data class Check(val path: String) : ArticleNote
    }
    val ARTICLE_NOTES: Map<String, ArticleNote> = mapOf(
        "pregnancy-tests" to ArticleNote.Late,
        "conception" to ArticleNote.Opk,
        "pms-pmdd-science" to ArticleNote.Drsp,
        "pregnancy-bleeding-postpartum-cycle" to ArticleNote.Check("pregnancy"),
        "pregnancy-ended" to ArticleNote.Check("pregnancyEnded"),
        "bleeding-volume" to ArticleNote.Check("heavyBleeding"),
    )

    // ── The danger-sign check (dangerCheck.js; the table is content/dangerCheck.json) ──

    @Serializable data class Sign(val key: String, val level: String, val values: Map<String, Int>? = null)
    @Serializable data class Path(val id: String, val signs: List<Sign> = emptyList())
    /** [cards]: the Calendar warning cards' sign lists (pregnancy, afterBirth, pregnancyEnded), shared with the check. */
    @Serializable data class DangerTable(val emergencyNumber: Int = 115, val emergencyNumberLocales: List<String> = listOf("fa"),
                                         val levels: List<String> = listOf("emergency", "today", "watch"),
                                         val cards: Map<String, List<String>> = emptyMap(), val paths: List<Path> = emptyList()) {
        /** `emergencyNumberFor`: 115 is Iran's number, so it is shown and dialled only for Persian; null elsewhere (pre-review G2). */
        fun numberFor(locale: String): Int? =
            if (locale.split('-', '_').first().lowercase() in emergencyNumberLocales) emergencyNumber else null
    }

    private val json = Json { ignoreUnknownKeys = true }
    fun parseDangerTable(text: String?): DangerTable = text?.let { runCatching { json.decodeFromString<DangerTable>(it) }.getOrNull() } ?: DangerTable()

    data class Outcome(val level: String, val anySign: Boolean)

    /** `dangerOutcome`: the highest level ticked wins; unknown signs never lower anything. */
    fun outcome(table: DangerTable, path: String, ticked: Collection<String>): Outcome {
        val levels = table.paths.firstOrNull { it.id == path }?.signs.orEmpty().associate { it.key to it.level }
        val found = ticked.mapNotNull { levels[it] }
        return Outcome(table.levels.firstOrNull { it in found } ?: "watch", found.isNotEmpty())
    }

    /** DangerCheck.jsx `resultKind`: watch splits into "a sign worth a visit" and "nothing ticked". */
    fun resultKind(o: Outcome) = if (o.level == "watch") (if (o.anySign) "watchSign" else "none") else o.level

    /**
     * DangerCheck.jsx: «آزمایشی» on the chooser, the signs and the today/watch/none results, never above the
     * emergency result ("experimental" there invites her to discount "go now").
     */
    fun showsBadge(result: Outcome?) = result == null || resultKind(result) != "emergency"
}
