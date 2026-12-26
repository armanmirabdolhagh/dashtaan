package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.security.CoercionSafeStore
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * What the Insights tab says, as data: a port of src/tabs/Insights.jsx's derivations and of WHICH
 * note card appears WHEN, with every sentence built through t() exactly as the component builds it.
 * Pure, and checked string-for-string against the rendered PWA component
 * (test/fixtures/native-parity/insights-golden.json, InsightsModelGoldenTest). The screen
 * (ui/InsightsScreen.kt) only paints a [Page]. Most of this is clinical copy: nothing here may
 * reword it, and the rules for when a card shows are the reviewed part.
 */
object InsightsModel {
    /** What a note card's buttons do; the screen draws only the kinds it can carry out. */
    enum class ActionKind { DISMISS, DOCTOR, SCREENING, SETTINGS }

    data class Button(val label: String, val kind: ActionKind)

    data class Note(
        /** The id «تأیید و بستن» closes until her next period (noteDismissals.js). */
        val id: String,
        val title: String,
        val lines: List<String>,
        val items: List<String> = emptyList(),
        val buttons: List<Button> = emptyList(),
        /** PBAC only: the score bar under the score line. */
        val pbacTotal: Int? = null,
    )

    data class HistoryRow(val start: String, val title: String, val stats: List<Stat>, val periodLen: Int?)
    data class Stat(val text: String)

    data class PhaseTrack(
        val todayPct: Double,
        val todayLabel: String,
        val periodW: Double,
        val pmsStart: Double,
        val pmsW: Double,
        val fertileStart: Double,
        val fertileW: Double,
        val fertileOpenStart: Double,
        val fertileOpenW: Double,
        val ticks: List<Pair<Double, String>>,
    )

    data class Page(
        val title: String,
        val chips: List<Pair<String, String>>,
        val phaseChip: String?,
        val phaseId: String?,
        val confidence: String,
        val confidenceTier: String, // "high" | "mid" | "low"
        val confidenceExplainer: List<String>,
        /** «ثبت پریودهای قبلی» under the explanation (Insights.jsx `confAddPastPeriods`); null when not offered. */
        val confidencePastPeriods: PastPeriods? = null,
        /** The «؟» explanation of [phaseId] (PhaseChip's tooltip): "title — text"; null when there is no phase. */
        val phaseExplanation: String? = null,
        /** Her usual premenstrual symptoms (catalog ids) under the PMS explanation; empty off the PMS phase. */
        val usualPmsSymptomIds: List<String> = emptyList(),
        val track: PhaseTrack,
        val legend: List<String>,
        val summaryTitle: String,
        val tiles: List<Pair<String, String>>,
        val fullAnalysis: String,
        val notes: List<Note>,
        val historyTitle: String,
        val history: List<HistoryRow>,
        val historyHidden: Int,
        val historyToggle: String?,
        val disclaimerTitle: String,
        val disclaimerBody: String,
    ) {
        val disclaimer: String get() = "$disclaimerTitle $disclaimerBody"
    }

    data class Empty(val title: String, val body: String, val button: String)

    /** The hint and the button; the button opens the Calendar tab (Insights.jsx `onTabSwitch('calendar')`). */
    data class PastPeriods(val hint: String, val action: String, val opensTab: String = "calendar")

    /**
     * engine.js's calendar branch: under 4 complete cycles the confidence is 45 or 60 and rises with
     * each one, so this is where adding remembered earlier periods actually moves it (Insights.jsx).
     */
    const val CONF_FEW_CYCLES = 4

    data class Request(
        val a: CycleEngine.AnalyzeResult,
        val days: Map<String, DayEntry>,
        val today: String,
        val profile: CoercionSafeStore.UserProfile?,
        val trackingGoal: String,
        val calSystem: String,
        val enabledTabs: List<String>,
        /** noteDismissals: id -> the period start it was closed in. */
        val noteDismissals: Map<String, String>,
        val historyExpanded: Boolean = false,
        /** The MRS archive as the screens may show it (MrsArchive.visible: empty under decoy). */
        val mrsAssessments: List<MrsArchive.Assessment> = emptyList(),
    )

    /** null when there is a page; otherwise the "come back after two periods" card. */
    fun empty(a: CycleEngine.AnalyzeResult): Empty? =
        if (a.hasData && a.periodsCount >= 2) null
        else Empty(t("insights.empty.eyebrow"), t("insights.empty.body"), t("insights.empty.goToCalendar"))

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())
    private fun digits(n: Int) = LocaleDigits.toLocaleDigits(n.toString(), I18n.locale)
    private fun daysUnit(n: Int) = t("insights.hero.daysUnit", "count" to n)

    /** JS Math.round: half up, toward +Infinity. */
    private fun jsRound(x: Double): Int = floor(x + 0.5).toInt()

    /**
     * The phase track's geometry (Insights.jsx: periodW, fWin, pms, today caret), in her locale's digits.
     * ONE definition: the Insights screen and the home-screen cycle widget both draw from it.
     */
    fun phaseTrack(a: CycleEngine.AnalyzeResult, today: String): PhaseTrack {
        val lastStart = a.lastStart ?: today
        val len = a.cycleLength
        val cycleDay = a.cycleDay ?: 1
        val day = min(cycleDay, len + 7)
        fun pct(v: Double) = max(0.0, min(100.0, v / len * 100))

        // ── The phase track (Insights.jsx: periodW, fWin, pms, today caret) ──
        val fWin = ForecastAndProfile.currentFertileWindow(a)
        val winStart = fWin?.start ?: a.fertileStart ?: lastStart
        val winEnd = fWin?.end ?: a.fertileEnd ?: lastStart
        val unconfirmed = fWin?.unconfirmed == true
        // No window while the injection is late (ForecastAndProfile.fertileTintApplies, 2026-12-10, C3);
        // the cycle widget draws from this track too.
        val tint = ForecastAndProfile.fertileTintApplies(a)
        val fStartDay = max(1, DateCore.diff(lastStart, winStart) + 1)
        val fEndDay = max(1, DateCore.diff(lastStart, winEnd) + 1)
        val wholeUnconfirmed = unconfirmed && fWin?.unconfirmedFrom == fWin?.start
        val fSolidEndDay = if (unconfirmed) max(1, DateCore.diff(lastStart, fWin!!.unconfirmedFrom!!)) else fEndDay
        val fStart = pct(fStartDay.toDouble())
        val fW = if (!tint || wholeUnconfirmed) 0.0 else pct(fSolidEndDay.toDouble()) - fStart
        val fOpenStart = if (wholeUnconfirmed) fStart else pct(fSolidEndDay.toDouble())
        val fOpenW = if (tint && unconfirmed) pct(fEndDay.toDouble()) - fOpenStart else 0.0
        val pmsStartDay = len - a.pmsDays
        return PhaseTrack(
            todayPct = pct(min(day, len).toDouble()),
            todayLabel = digits(min(day, len)),
            periodW = pct(a.periodLength.toDouble()),
            pmsStart = pct(pmsStartDay.toDouble()),
            pmsW = pct(len.toDouble()) - pct(pmsStartDay.toDouble()),
            fertileStart = fStart,
            fertileW = max(0.0, fW),
            fertileOpenStart = fOpenStart,
            fertileOpenW = fOpenW,
            ticks = listOf(pct(1.0) to digits(1), pct(len.toDouble()) to digits(len)),
        )
    }

    fun build(req: Request): Page {
        val a = req.a
        val track = phaseTrack(a, req.today)
        val fOpenW = track.fertileOpenW

        val phase = ForecastAndProfile.claimablePhase(a)
        val legend = buildList {
            add(t("insights.legend.period")) // the bar's own order
            if (ForecastAndProfile.fertileTintApplies(a)) add(t("insights.legend.fertile"))
            if (fOpenW > 0) add(t("insights.legend.fertileOpen"))
            add(t("calendar.legend.pms")) // the web's Insights.jsx legend reads calendar.legend.pms
            add(t("insights.legend.today"))
        }

        val (historyRows, historyHidden) = history(req)
        return Page(
            title = t("insights.hero.title"),
            chips = listOf(daysUnit(a.periodLength) to t("insights.hero.periodLengthLabel"), daysUnit(a.cycleLength) to t("insights.hero.cycleLengthLabel")),
            phaseChip = phase?.let { phaseLabel(it) },
            phaseId = phase,
            confidence = t("insights.confidence.badge", "confidence" to digits(a.confidence)),
            confidenceTier = if (a.confidence >= 80) "high" else if (a.confidence >= 60) "mid" else "low",
            confidenceExplainer = confidenceExplainer(a),
            confidencePastPeriods = pastPeriods(a),
            phaseExplanation = phase?.let { phaseExplanation(it) },
            usualPmsSymptomIds = if (phase == "pms") NotificationsAndWidgets.usualPmsSymptomIds(a) else emptyList(),
            track = track,
            legend = legend,
            summaryTitle = t("insights.summary.title"),
            tiles = tiles(a, req.days),
            fullAnalysis = t("insights.fullAnalysis.title"),
            notes = notes(req),
            historyTitle = t("insights.history.title"),
            history = historyRows,
            historyHidden = historyHidden,
            historyToggle = if (historyHidden > 0 || req.historyExpanded)
                t(if (req.historyExpanded) "insights.history.showLess" else "insights.history.showMore") else null,
            disclaimerTitle = t("insights.disclaimer.title"),
            disclaimerBody = t("insights.disclaimer.body"),
        )
    }

    private fun phaseLabel(phase: String): String = when (phase) {
        "menstrual" -> t("phaseChip.label.menstrual")
        "follicular" -> t("phaseChip.label.follicular")
        "pms" -> t("phaseChip.label.pms")
        "luteal" -> t("phaseChip.label.luteal")
        else -> phase
    }

    /** The reason KEY behind the confidence number (Insights.jsx `confReasonKey`), in its exact order. */
    private fun confidenceReasonKey(a: CycleEngine.AnalyzeResult): String = when {
        a.contraception -> "insights.confidence.hormonal"
        a.justStoppedContraception && !a.isOvulationConfirmed -> "insights.confidence.contraStopped"
        a.emergencyContraceptionActive && !a.isOvulationConfirmed -> "insights.confidence.emergency"
        a.missedDoseActive && a.missedDoseManuallyActive && !a.isOvulationConfirmed -> "insights.confidence.missedDose"
        a.missedDoseActive && !a.missedDoseManuallyActive && !a.isOvulationConfirmed -> "insights.confidence.depoOverdue"
        a.isOvulationConfirmed && a.mucusCorroboratesShift == true -> "insights.confidence.mucusCorroborates"
        a.isOvulationConfirmed && a.mucusCorroboratesShift == false -> "insights.confidence.mucusDisagrees"
        a.isOvulationConfirmed -> "insights.confidence.bbtShift"
        ForecastAndProfile.measuredIrregularity(a) -> "insights.confidence.irregular" // the copy says cycles "fluctuated" (2026-12-16)
        else -> "insights.confidence.default"
    }

    /**
     * «ثبت پریودهای قبلی» (Insights.jsx `confAddPastPeriods`): only for the plain history reason (no
     * method, no confirmed shift, not highly irregular), under CONF_FEW_CYCLES complete cycles, and not
     * while predictions are suspended. Keyed on the reason KEY. Irregular cycles get no button on
     * purpose: that reason is about her body, not missing data.
     */
    private fun pastPeriods(a: CycleEngine.AnalyzeResult): PastPeriods? {
        val completed = a.cycleHistory.count { it.cycleLen != null }
        val offered = confidenceReasonKey(a) == "insights.confidence.default" && completed < CONF_FEW_CYCLES && !a.predictionsSuspended
        return if (offered) PastPeriods(t("insights.confidence.pastPeriods.hint"), t("insights.confidence.pastPeriods.action")) else null
    }

    /** PHASE_EXPLANATIONS (content-core.js) as PhaseChip shows them: "<title> — <text>". */
    private fun phaseExplanation(phase: String): String? {
        val (title, text) = when (phase) {
            "menstrual" -> "phase.explain.menstrual.title" to "phase.explain.menstrual.text"
            "follicular" -> "phase.explain.follicular.title" to "phase.explain.follicular.text"
            "pms" -> "phase.explain.pms.title" to "phase.explain.pms.text"
            "luteal" -> "phase.explain.luteal.title" to "phase.explain.luteal.text"
            else -> return null
        }
        return "${t(title)} — ${t(text)}"
    }

    /**
     * The line under the PMS explanation (PhaseChip's `phaseChip.usualSymptoms.line`), from the labels
     * of [Page.usualPmsSymptomIds]; null when there is nothing to name. Labels as the PWA's
     * `symptomLabel`: the catalog's label, or the id itself when the catalog does not carry it.
     */
    fun usualSymptomsLine(page: Page, catalog: Catalog): String? {
        if (page.phaseId != "pms" || page.usualPmsSymptomIds.isEmpty()) return null
        val labels = page.usualPmsSymptomIds.map { id -> catalog.symptomLabelKey(id)?.let { t(it) } ?: id }
        return t("phaseChip.usualSymptoms.line", "symptoms" to labels.joinToString(t("phaseChip.usualSymptoms.separator")))
    }

    /** The «what does this % mean» explainer: one honest reason, never the hand-tuned numbers. */
    private fun confidenceExplainer(a: CycleEngine.AnalyzeResult): List<String> {
        val reason = t(confidenceReasonKey(a))
        val bbtTip = (!a.contraception || a.missedDoseActive) && !a.isOvulationConfirmed
        return buildList {
            add("${t("insights.confidence.whatIsTitle")} ${t("insights.confidence.whatIsBody")}")
            add(reason)
            add(t("insights.confidence.strictNote"))
            if (bbtTip) add(t("insights.confidence.bbtTip"))
        }
    }

    private fun tiles(a: CycleEngine.AnalyzeResult, days: Map<String, DayEntry>): List<Pair<String, String>> {
        // Period intensity = the TYPICAL per-day flow (mean tier), never the single heaviest day.
        val level = mapOf("spotting" to 1, "light" to 2, "medium" to 3, "heavy" to 4)
        val label = mapOf(1 to t("insights.flow.spotting"), 2 to t("insights.flow.light"), 3 to t("insights.flow.medium"), 4 to t("insights.flow.heavy"))
        val tiers = (0 until a.periodLength).mapNotNull { i -> a.lastStart?.let { level[days[DateCore.addISO(it, i)]?.flow] } }
        val latestIsPregnancyEnd = a.lastStart != null && a.lastStart in a.pregnancyEndBleedStarts
        val intensity = if (tiers.isNotEmpty() && !latestIsPregnancyEnd) label[jsRound(tiers.sum().toDouble() / tiers.size)]!! else "—"

        // The ONE ovulation day this tab may show (Insights.jsx ovDay: absent on a hormonal method,
        // while suspended, after a no-period note, on a late injection, or inside her own period).
        val ovRaw = if (a.ovulation != null && a.lastStart != null && a.noPeriodNote == null && !a.contraception && !a.predictionsSuspended && a.injectableLate == null)
            DateCore.diff(a.lastStart, a.ovulation) + 1 else null
        val ovDay = ovRaw?.takeIf { it > a.periodLength }
        val ov = when {
            ovDay == null -> t("insights.summary.ovDayUnknown")
            a.isOvulationConfirmed -> t("insights.summary.ovDayVal", "day" to digits(ovDay))
            else -> t("insights.summary.ovDayApprox", "day" to ovDay)
        }
        return listOf(
            t("insights.summary.periodIntensityLabel") to intensity,
            t("insights.summary.pmsWindowLabel") to daysUnit(a.pmsDays),
            t("insights.summary.ovDayLabel") to ov,
            t("insights.summary.lutealPhaseLabel") to (if (a.lutealSamples > 0) daysUnit(a.avgLuteal) else "—"),
        )
    }

    private fun closed(req: Request, id: String) =
        com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.isNoteDismissed(req.noteDismissals, id, req.a.lastStart)

    private fun dismiss(key: String = "insights.action.dismiss") = Button(t(key), ActionKind.DISMISS)

    /** The note cards, in Insights.jsx's order and on its exact conditions. */
    fun notes(req: Request): List<Note> {
        val a = req.a
        val out = mutableListOf<Note>()

        if (a.hotFlashNote != null && !closed(req, "hotFlash") && !(a.perimenopauseEarlySignal || a.perimenopauseLateSignal)) {
            out += Note("hotFlash", t("insights.hotFlash.title"),
                listOf(if (a.hotFlashNote == "perimenopause") t("insights.hotFlash.perimenopause") else t("insights.hotFlash.general")),
                buttons = listOf(dismiss()))
        }
        a.clinicalCoOccurrence?.let { co ->
            // Keyed by its AXIS SET, as notifications re-arm on it: two axes becoming three re-opens it.
            val id = "coOccurrence:${co.axes.joinToString("+")}"
            if (!closed(req, id)) {
                val axisLabel = mapOf(
                    "pain" to t("insights.coOccurrence.axis.pain"),
                    "bleedVolume" to t("insights.coOccurrence.axis.bleedVolume"),
                    "bleedPattern" to t("insights.coOccurrence.axis.bleedPattern"),
                    "vulvovaginal" to t("insights.coOccurrence.axis.vulvovaginal"),
                    "ovulation" to t("insights.coOccurrence.axis.ovulation"),
                )
                out += Note(id, t("insights.coOccurrence.title"),
                    listOf(t("insights.coOccurrence.body", "count" to co.count), t("insights.coOccurrence.footer")),
                    items = co.axes.mapNotNull { axisLabel[it] },
                    buttons = listOf(Button(t("insights.coOccurrence.action"), ActionKind.DOCTOR), dismiss("insights.coOccurrence.dismiss")))
            }
        }
        fertilityHelpNote(req)?.let { (months, variant) ->
            if (!closed(req, "fertilityHelp")) {
                val body = when (variant) {
                    "irregularOverdue" -> t("insights.fertilityHelp.irregularOverdue", "months" to months, "count" to months)
                    "irregular" -> t("insights.fertilityHelp.irregular")
                    else -> t("insights.fertilityHelp.time", "months" to months, "count" to months)
                }
                out += Note("fertilityHelp", t("insights.fertilityHelp.title"), listOf(body, t("insights.fertilityHelp.partners")), buttons = listOf(dismiss()))
            }
        }
        a.offPeriodPainNote?.let { n ->
            if (!closed(req, "offPeriodPain")) out += Note("offPeriodPain", t("insights.offPeriodPain.title"),
                listOf(if (n.allMonths) t("insights.offPeriodPain.bodyAll") else t("insights.offPeriodPain.body", "months" to n.months, "count" to n.months)), buttons = listOf(dismiss()))
        }
        a.heavyFlowNote?.let { n ->
            if (!a.pbacMenorrhagiaSignal && !closed(req, "heavyFlow")) out += Note("heavyFlow", t("insights.heavyFlow.title"),
                listOf(t("insights.heavyFlow.body", "periods" to n.periods, "evaluated" to n.evaluated, "count" to n.evaluated)), buttons = listOf(dismiss()))
        }
        a.postcoitalBleedNote?.let { n ->
            if (!closed(req, "postcoitalBleed")) out += Note("postcoitalBleed", t("insights.postcoital.title"),
                listOf(t("insights.postcoital.body", "count" to n.episodes)), buttons = listOf(dismiss()))
        }
        if (a.betweenPeriodsBleedNote != null && !closed(req, "betweenPeriodsBleed")) {
            out += Note("betweenPeriodsBleed", t("insights.betweenPeriods.title"), listOf(t("insights.betweenPeriods.body")), buttons = listOf(dismiss()))
        }
        if (a.spottingPatternNote == "recurring-premenstrual-spotting" && !closed(req, "premenstrualSpotting")) {
            out += Note("premenstrualSpotting", t("insights.spotting.title"), listOf(t("insights.spotting.body")), buttons = listOf(dismiss()))
        }
        a.vaginalSymptomNote?.let { n ->
            if (!closed(req, "vaginalSymptom")) {
                val count = digits(n.count)
                val base = when (n.pattern) {
                    "post-menstrual" -> t("insights.vaginal.postMenstrual", "count" to count)
                    "premenstrual" -> t("insights.vaginal.premenstrual", "count" to count)
                    "no-cycle-anchor" -> t("insights.vaginal.noCycleAnchor", "count" to count)
                    else -> t("insights.vaginal.persistent", "count" to count)
                }
                val text = base + (if (n.dryMucusContext) " " + t("insights.vaginal.dryMucusContext") else "") + " " + t("insights.vaginal.visitPrepTip")
                out += Note("vaginalSymptom", t("insights.vaginal.title"), listOf(text), buttons = listOf(dismiss()))
            }
        }
        a.painPatternNote?.let { n ->
            if (!closed(req, "painPattern")) {
                val cyclic = n.timing == "cyclic-with-menses"
                val f = n.flags
                // «period pain is common» must not be said when painkillers fail or it stops her day.
                val severeCyclic = cyclic && (f.reliefFailed || f.dailyLifeImpact)
                val baseKey = when {
                    severeCyclic -> "insights.painPattern.cyclicSevere"
                    f.intensity -> if (cyclic) "insights.painPattern.cyclic" else "insights.painPattern.nonCyclic"
                    else -> if (cyclic) "insights.painPattern.cyclicLowIntensity" else "insights.painPattern.nonCyclicLowIntensity"
                }
                val sb = StringBuilder(t(baseKey, "cycles" to n.cycles, "count" to n.cycles))
                when (n.laterality) {
                    "unilateral" -> sb.append(' ').append(t("insights.painPattern.unilateral", "side" to
                        if (n.side == "left") t("insights.painPattern.side.left") else t("insights.painPattern.side.right")))
                    "midline" -> sb.append(' ').append(t("insights.painPattern.midline"))
                }
                if (f.worsening) sb.append(' ').append(t("insights.painPattern.worsening"))
                if (f.lingering) sb.append(' ').append(t("insights.painPattern.lingering"))
                if (f.reliefFailed) sb.append(' ').append(t("insights.painPattern.reliefFailed"))
                if (f.dailyLifeImpact) sb.append(' ').append(t("insights.painPattern.dailyLifeImpact"))
                out += Note("painPattern", t("insights.painPattern.title"), listOf(sb.toString()), buttons = listOf(dismiss("insights.painPattern.dismiss")))
            }
        }
        if ((a.perimenopauseEarlySignal || a.perimenopauseLateSignal) && !closed(req, "perimenopause")) {
            out += Note("perimenopause", t("insights.perimenopause.title"), buildList {
                if (a.perimenopauseEarlySignal) add(t("insights.perimenopause.early"))
                if (a.perimenopauseLateSignal) add(t("insights.perimenopause.late"))
                add(t("insights.perimenopause.disclaimer"))
            }, buttons = listOf(dismiss()))
        }
        a.latestPbacTotal?.let { total ->
            val eps = a.bleedEpisodes.filter { it.classification == "period" && it.pbacTotal != null }
            val prev = if (eps.size > 1) eps[eps.size - 2] else null
            val delta = prev?.let { total - it.pbacTotal!! }
            out += Note("pbac", t("insights.pbac.title"), buildList {
                add(t("insights.pbac.latestScore", "score" to digits(total)))
                if (delta != null) add(when {
                    delta == 0 -> t("insights.pbac.noChange")
                    delta > 0 -> t("insights.pbac.increase", "delta" to digits(delta))
                    else -> t("insights.pbac.decrease", "delta" to LocaleDigits.toLocaleDigits(delta.toString(), I18n.locale))
                })
                add(if (a.pbacMenorrhagiaSignal) t("insights.pbac.menorrhagiaSignal") else t("insights.pbac.normalSignal"))
                add(t("insights.pbac.qualityOfLife"))
            }, buttons = if ("screening" in req.enabledTabs) listOf(Button(t("insights.pbac.screenerLink"), ActionKind.SCREENING)) else emptyList(),
                pbacTotal = total)
        }
        // The MRS card (Insights.jsx): the latest total with its change from the one before, and the three subscales.
        MrsArchive.history(req.mrsAssessments).firstOrNull()?.let { row ->
            val s = row.assessment.score
            val head = t("insights.mrs.latestAssessment",
                "date" to com.dashtan.nativeapp.ui.DateText.format(row.assessment.date, req.calSystem, withYear = true), "total" to digits(s.total)) +
                when {
                    row.delta == null -> ""
                    row.delta == 0 -> t("insights.mrs.noChange")
                    row.delta > 0 -> t("insights.mrs.increase", "delta" to digits(row.delta))
                    else -> t("insights.mrs.decrease", "delta" to digits(row.delta))
                }
            val values = mapOf("somatic" to s.somatic, "psychological" to s.psychological, "urogenital" to s.urogenital)
            val breakdown = MrsArchive.DOMAINS.joinToString(" · ") { (id, key) -> "${t(key)} ${digits(values.getValue(id))}" }
            out += Note("mrs", t("insights.mrs.title"), listOf(head, breakdown), buttons = listOf(Button(t("insights.mrs.viewInSettings"), ActionKind.SETTINGS)))
        }
        val ovKey = when (a.ovulationPatternNote) {
            "possible-anovulatory-pattern" -> t("insights.ovulation.anovulatory")
            "possible-short-luteal-pattern" -> t("insights.ovulation.shortLuteal", "avg" to a.avgLuteal, "count" to a.avgLuteal)
            "possible-very-short-highphase" -> t("insights.ovulation.veryShortHighphase")
            else -> null
        }
        if (ovKey != null && !closed(req, "ovulationPattern")) {
            out += Note("ovulationPattern", t("insights.ovulation.title"), listOf(ovKey), buttons = listOf(dismiss()))
        }
        return out
    }

    /**
     * profileControls.js fertilityHelpNote: (months, variant) or null. Reads the DISPLAY profile, so
     * under decoy conceiveSince is null and the card does not exist.
     */
    fun fertilityHelpNote(req: Request): Pair<Int, String>? {
        val since = req.profile?.conceiveSince ?: return null
        val a = req.a
        if (req.trackingGoal != "conceive" || a.pregnantActive || a.postpartumActive) return null
        val months = floor(DateCore.diff(since, req.today) / 30.44).toInt()
        if (a.isHighlyIrregular || a.noPeriodNote != null) return months to (if (months >= 12) "irregularOverdue" else "irregular")
        return if (months >= 6) months to "time" else null
    }

    private const val HISTORY_COLLAPSED = 3

    /** Newest first; three unless expanded (Insights.jsx histList). */
    private fun history(req: Request): Pair<List<HistoryRow>, Int> {
        val a = req.a
        val all = a.starts.mapIndexed { i, start ->
            val periodLen = a.lens.getOrNull(i)
            val cycleLen = if (i < a.starts.size - 1) DateCore.diff(start, a.starts[i + 1]) else null
            Triple(start, periodLen, cycleLen)
        }.reversed()
        val shown = if (req.historyExpanded) all else all.take(HISTORY_COLLAPSED)
        val rows = shown.map { (start, periodLen, cycleLen) ->
            HistoryRow(
                start = start,
                title = com.dashtan.nativeapp.ui.DateText.format(start, req.calSystem, withYear = true),
                stats = buildList {
                    if (cycleLen != null) add(Stat(t("insights.hero.cycleLengthLabel") + " " + t("insights.history.days", "count" to cycleLen)))
                    add(Stat(t("insights.hero.periodLengthLabel") + " " + t("insights.history.days", "count" to (periodLen ?: "?"))))
                },
                periodLen = periodLen,
            )
        }
        return rows to (all.size - shown.size)
    }

    /** An open history row's symptoms (catalog ids, first-seen order) and notes. */
    fun historyDetail(row: HistoryRow, days: Map<String, DayEntry>): Pair<List<String>, List<String>> {
        val len = row.periodLen ?: return emptyList<String>() to emptyList()
        val seen = linkedSetOf<String>()
        val notes = mutableListOf<String>()
        for (d in 0 until len) {
            val rec = days[DateCore.addISO(row.start, d)] ?: continue
            (rec.symptoms + rec.pmsSymptoms + rec.postSymptoms).forEach { seen += it }
            rec.notes?.trim()?.takeIf { it.isNotEmpty() }?.let { notes += it }
        }
        return seen.toList() to notes
    }
}
