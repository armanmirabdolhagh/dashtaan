package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.AnalyzeResult
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.ui.DateText
import kotlin.math.floor

/**
 * The notification centre's cards: a port of src/feed.js notifItemsForToday (generateAlertItems, then
 * generateDailyFeed), every sentence through t() with feed.js's own keys and conditions. Pure, and
 * checked card-for-card against the PWA (test/fixtures/native-parity/feed-golden.json,
 * FeedModelGoldenTest). Swift twin: Model/FeedModel.swift. Nearly all of this copy is
 * clinician-reviewed; the conditions for each card are the reviewed part.
 *
 * Replaces the native generateAlertItems' Persian literals, which were not the PWA's copy.
 * The daily quote card is gated on her notifSettings.dailyQuote, with the push's own seeded pick and hour.
 */
object FeedModel {
    data class Card(
        val id: String,
        /** "warn" | "signal" | "info" | "plain" */
        val tone: String,
        val icon: String,
        val title: String,
        val text: String,
        /** "openPregnancySettings" | "openProfileSettings" | "openBreastCheck" | "openReport" | "openBackup" | null */
        val action: String? = null,
        val actionLabel: String? = null,
        /** feed.js lateArticle: the screen adds the pregnancy-test (or first-years) article link. */
        val lateArticle: Boolean = false,
    ) {
        fun key(today: String) = "$today:$id"
    }

    /** The clock is passed in, not read: feed.js reads the local hour, day of month and Date.now(). */
    data class Request(
        val a: AnalyzeResult,
        val days: Map<String, DayEntry>,
        val today: String,
        val visitDue: Boolean,
        val calSystem: String,
        val lastExportMillis: Long?,
        val nowMillis: Long,
        val localHour: Int,
        val localDayOfMonth: Int,
        /** notifSettings.dailyQuote, and her language's quote pool (assets/content/quotes.<l>.json). */
        val dailyQuote: Boolean = false,
        val quotes: List<String> = emptyList(),
        /** Her hours, so the daily-log, backup and quote cards appear when her pushes would. */
        val hours: NotificationsAndWidgets.ReminderHours = NotificationsAndWidgets.reminderHours(NotificationsAndWidgets.NotificationSettings()),
        /** notifItemsForToday's extraItems ([FeedExtras]): placed between the alerts and the daily feed. */
        val extras: List<Card> = emptyList(),
    )

    /**
     * Today's cards for the notification centre AND the header bell's unread dot (App.jsx computes
     * notifItems once for both): the decoy masking lives here, so the two can never disagree.
     */
    data class Centre(
        val a: AnalyzeResult,
        val days: Map<String, DayEntry>,
        val vault: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState,
        val isDecoy: Boolean,
        val today: String,
        val nowMillis: Long,
        val localHour: Int,
        val localDayOfMonth: Int,
        val quotes: List<String> = emptyList(),
    )

    fun centreCards(c: Centre): List<Card> {
        // Under decoy the pregnancy-danger, IUD-pregnancy and late-injection signals never surface.
        val a = if (c.isDecoy) c.a.copy(pregnancyDangerSign = null, pregnancySignalWithIud = false, injectableLate = null) else c.a
        return cardsForToday(Request(
            a = a, days = c.days, today = c.today,
            visitDue = com.dashtan.nativeapp.engine.DrspAndMrsEngine.doctorVisitDue(c.vault.doctorVisits, c.today),
            calSystem = c.vault.displayPrefs.calSystem, lastExportMillis = c.vault.lastExportMillis, nowMillis = c.nowMillis,
            localHour = c.localHour, localDayOfMonth = c.localDayOfMonth,
            dailyQuote = c.vault.notifSettings.dailyQuote, quotes = c.quotes,
            hours = NotificationsAndWidgets.reminderHours(c.vault.notifSettings),
            extras = extras(c, a),
        ))
    }

    /**
     * App.jsx's extraNotifItems: the breast self-check card, then the profile proposals. Both read
     * the DISPLAY profile and archive, as App.jsx does, so under decoy no past check shows through.
     * Native difference: no proposal under decoy. Every proposal opens «پروفایل من», which this app
     * leaves out under decoy (SettingsScreen), so the card would lead nowhere — and an unprompted
     * invitation into the profile is what needsProfileSetup's null test exists to avoid.
     */
    private fun extras(c: Centre, a: AnalyzeResult): List<Card> {
        val shown = com.dashtan.nativeapp.security.CoercionSafeStore.displayVaultState(c.vault, c.isDecoy, forExport = false)
        val schedule = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.breastCheckSchedule(
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
                a.bleedEpisodes, a.predictionsSuspended,
                com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.sanitizeBreastChecks(shown.breastChecks),
                c.vault.notifSettings.breastCheckSince, c.today))
        val breast = FeedExtras.breastCheckCard(FeedExtras.BreastCheckCardRequest(
            schedule, enabled = c.vault.notifSettings.breastCheck, adolescent = a.developmentallyNormal, isDecoy = c.isDecoy))
        val proposals = if (c.isDecoy) emptyList()
            else FeedExtras.profileProposals(FeedExtras.ProposalRequest(shown.profile, FeedExtras.Signals.of(a), c.today))
        return listOfNotNull(breast) + proposals
    }

    fun unreadCount(cards: List<Card>, today: String, read: Map<String, NotificationsAndWidgets.NotifReadEntry>): Int =
        cards.count { !isRead(it, today, read) }

    private const val DAY_MS = 86_400_000L
    private const val BACKUP_STALE_DAYS = 60

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())

    fun cardsForToday(req: Request): List<Card> {
        if (!req.a.hasData) return emptyList()
        return alerts(req) + req.extras + dailyFeed(req).map { it.copy(tone = "plain") }
    }

    // ── Read state (feed.js isNotifRead, App.jsx markNotifRead) ──

    /**
     * Where a card's button leads (App.jsx NotifCenter onAction): a tab id. The pregnancy and profile
     * actions open «پروفایل من» in Settings; an action this build does not know lands on the Data tab.
     */
    fun actionTab(action: String): String = when (action) {
        "openPregnancySettings", "openProfileSettings" -> "settings"
        "openBreastCheck" -> "breastcheck"
        "openReport" -> "report"
        else -> "data"
    }

    private class LongCycleReason(val id: String, val title: String, val text: String)

    /** feed.js longCycleReason (2026-12-23): ONE card for a cycle that has run long, the most specific reason first. */
    private fun longCycleReason(a: CycleEngine.AnalyzeResult): LongCycleReason? {
        a.noPeriodNote?.let {
            return LongCycleReason("noPeriodLong", t("feed.alert.noPeriodLong.title"),
                t("feed.alert.noPeriodLong.text", "days" to it.daysSince, "count" to it.daysSince))
        }
        return when {
            a.noPeriodAskNote != null -> LongCycleReason("noPeriodAsk", t("feed.alert.noPeriodAsk.title"), t("feed.alert.noPeriodAsk.text"))
            a.emergencyPillLateNote != null -> LongCycleReason("emergencyPillLate", t("feed.alert.emergencyPillLate.title"), t("feed.alert.emergencyPillLate.text"))
            a.perimenopausePregnancyNote != null -> LongCycleReason("periPregnancyTest", t("feed.alert.periPregnancyTest.title"), t("feed.alert.periPregnancyTest.text"))
            a.unusuallyLongCycle -> LongCycleReason("unusuallyLongCycle", t("feed.alert.unusuallyLongCycle.title"), t("feed.alert.unusuallyLongCycle.text"))
            else -> null
        }
    }

    /** Informational alerts that stay read for a week once read with the same title; safety cards re-arm daily. */
    val STANDING_IDS = setOf("contraception", "highlyIrregular", "lowAdherence", "backupNudgeAlert",
        "fertileUnconfirmed", "missedDoseNoBleed")
    const val STANDING_REARM_DAYS = 7
    const val READ_KEEP_DAYS = 7

    fun isRead(card: Card, today: String, read: Map<String, NotificationsAndWidgets.NotifReadEntry>): Boolean {
        if (read.containsKey(card.key(today))) return true
        if (card.id !in STANDING_IDS) return false
        return read.any { (k, e) ->
            k.endsWith(":${card.id}") && e.title == card.title && DateCore.isValidIsoDate(k.take(10)) &&
                DateCore.diff(k.take(10), today) in 0 until STANDING_REARM_DAYS
        }
    }

    /** Marks a card read today, keeping only the last week of history (sanitizeNotifRead's pruning). */
    fun markRead(card: Card, today: String, read: Map<String, NotificationsAndWidgets.NotifReadEntry>): Map<String, NotificationsAndWidgets.NotifReadEntry> =
        (prune(read, today) + (card.key(today) to NotificationsAndWidgets.NotifReadEntry(title = card.title, readAt = today, text = card.text)))

    /** The «older» list: what she has read in the last week, newest first. */
    fun readHistory(read: Map<String, NotificationsAndWidgets.NotifReadEntry>, today: String): List<Pair<String, NotificationsAndWidgets.NotifReadEntry>> =
        prune(read, today).entries.sortedByDescending { it.key }.map { it.key to it.value }

    /**
     * The same list under decoy (NotifCenter.jsx, 2026-12-23, P5): the stored titles and texts can name her pregnancy or
     * her method, so it holds only today's decoy cards she has read, in their own words.
     */
    fun decoyReadHistory(cards: List<Card>, read: Map<String, NotificationsAndWidgets.NotifReadEntry>, today: String): List<Pair<String, NotificationsAndWidgets.NotifReadEntry>> =
        cards.filter { read.containsKey(it.key(today)) }.map { it.key(today) to NotificationsAndWidgets.NotifReadEntry(title = it.title, readAt = today, text = it.text) }

    private fun prune(read: Map<String, NotificationsAndWidgets.NotifReadEntry>, today: String) = read.filterKeys { k ->
        DateCore.isValidIsoDate(k.take(10)) && DateCore.diff(k.take(10), today) in 0 until READ_KEEP_DAYS
    }

    // ── generateDailyFeed ────────────────────────────────────────────────────────────────────

    private val PHASE_TIP_KEYS = mapOf(
        "menstrual" to listOf("feed.phaseTip.menstrual.0", "feed.phaseTip.menstrual.1", "feed.phaseTip.menstrual.2"),
        "follicular" to listOf("feed.phaseTip.follicular.0", "feed.phaseTip.follicular.1", "feed.phaseTip.follicular.2"),
        "luteal" to listOf("feed.phaseTip.luteal.0", "feed.phaseTip.luteal.1", "feed.phaseTip.luteal.2"),
        "pms" to listOf("feed.phaseTip.pms.0", "feed.phaseTip.pms.1", "feed.phaseTip.pms.2"),
    )
    private val PHASE_TITLE_KEYS = mapOf(
        "menstrual" to "feed.phaseTitle.menstrual", "follicular" to "feed.phaseTitle.follicular",
        "luteal" to "feed.phaseTitle.luteal", "pms" to "feed.phaseTitle.pms",
    )

    private fun dailyFeed(req: Request): List<Card> {
        val a = req.a
        val out = mutableListOf<Card>()
        val y = req.days[DateCore.addISO(req.today, -1)]
        val ySymptoms = y?.let { it.symptoms + it.pmsSymptoms + it.postSymptoms }.orEmpty()

        // Only for a phase she can be told she is in (claimablePhase).
        val phase = ForecastAndProfile.claimablePhase(a)
        val tips = PHASE_TIP_KEYS[phase].orEmpty()
        if (tips.isNotEmpty()) {
            out += Card("phase", "plain", "insight", t(PHASE_TITLE_KEYS.getValue(phase!!)), t(tips[req.localDayOfMonth % tips.size]))
        }
        if ("insomnia" in ySymptoms) out += Card("insomnia_nudge", "plain", "moon", t("feed.nudge.insomnia.title"), t("feed.nudge.insomnia.text"))
        if ("anxiety" in ySymptoms || "mood_swings" in ySymptoms) out += Card("cognitive_load", "plain", "note", t("feed.nudge.cognitiveLoad.title"), t("feed.nudge.cognitiveLoad.text"))
        if ("cramps" in ySymptoms) out += Card("physical_friction", "plain", "sun", t("feed.nudge.physicalFriction.title"), t("feed.nudge.physicalFriction.text"))
        // Not while pregnant or postpartum: her goal can still read 'conceive'.
        // Not on a hormonal method either (feed.js, 2026-11-29).
        if (a.trackingGoal != "track" && !a.predictionsSuspended && !a.contraception && req.days[req.today]?.bbt == null && (a.cycleDay ?: 0) > a.periodLength) {
            out += Card("bbt_action", "plain", "bell", t("feed.nudge.bbtAction.title"), t("feed.nudge.bbtAction.text"))
        }
        // Blood-colour education: on the first day of the episode only (clinically reviewed 2026-07-04).
        val ep = a.bleedEpisodes.firstOrNull { req.today >= it.start && req.today <= it.end }
        if (ep != null && req.today == ep.start) {
            out += if (ep.classification == "period") Card("blood_color_period", "plain", "insight", t("feed.bloodColor.period.title"), t("feed.bloodColor.period.text"))
            else Card("blood_color_spotting", "plain", "insight", t("feed.bloodColor.spotting.title"), t("feed.bloodColor.spotting.text"))
        }
        // The daily quote: the same seeded pick and hour as the push, so the two agree.
        if (req.dailyQuote && req.quotes.isNotEmpty()) {
            val seed = NotificationsAndWidgets.seededDailyHash(req.today)
            if (req.localHour >= NotificationsAndWidgets.dailyQuoteHour(seed, req.hours)) {
                out += Card("daily_quote", "plain", "note", t("feed.dailyQuote.title"), req.quotes[(seed % req.quotes.size).toInt()])
            }
        }
        return out
    }

    // ── generateAlertItems ───────────────────────────────────────────────────────────────────

    private fun personalizedSuffix(key: String, a: AnalyzeResult): String {
        val m = NotificationsAndWidgets.personalizedPhaseSymptomMatch(a) ?: return ""
        val copy = SYMPTOM_COPY[m.id] ?: return ""
        return t(key, "symptom" to I18n.t(copy.first), "tip" to I18n.t(copy.second))
    }

    private fun alerts(req: Request): List<Card> {
        val a = req.a
        val out = mutableListOf<Card>()
        val daysToNext = ForecastAndProfile.reminderDaysToNext(a, req.today) // the pushes' own rule (feed.js 2026-12-23)
        // Not off stale pre-pregnancy data, not after ~3 months without a period.
        val showPeriodAlert = !a.predictionsSuspended && a.noPeriodNote == null &&
            daysToNext != null && daysToNext in 0..3
        val showPmsAlert = daysToNext != null && !showPeriodAlert && ForecastAndProfile.claimablePhase(a) == "pms"

        a.pregnancyDangerSign?.let { sign ->
            val urgent = sign.level == "urgent"
            out += Card("pregnancyDanger", if (urgent) "warn" else "info", "insight", t("pregnancyWarning.card.title"),
                if (urgent) t("feed.alert.pregnancyDanger.text") else t("pregnancyWarning.card.note"))
        }
        if (a.injectableLate != null) out += Card("injectableLate", "warn", "insight", t("feed.alert.injectableLate.title"), t("feed.alert.injectableLate.text"))
        if (a.missingDataWarning && a.trackingGoal == "prevent" && !a.isOvulationConfirmed) {
            out += Card("missingData", "signal", "insight", t("feed.alert.missingData.title"), t("feed.alert.missingData.text"))
        }
        if (showPeriodAlert) {
            val title = when (daysToNext) { 0 -> t("feed.alert.periodAlert.title.today"); 1 -> t("feed.alert.periodAlert.title.tomorrow")
                else -> t("feed.alert.periodAlert.title.inDays", "days" to daysToNext, "count" to daysToNext) }
            out += Card("periodAlert", "signal", "bell", title, t("feed.alert.periodAlert.text") + personalizedSuffix("feed.alert.periodAlert.text.personalizedSuffix", a))
        }
        if (showPmsAlert) {
            out += Card("pmsAlert", "info", "bell", t("feed.alert.pmsAlert.title"),
                t("feed.alert.pmsAlert.text", "days" to daysToNext, "count" to daysToNext) + personalizedSuffix("feed.alert.pmsAlert.text.personalizedSuffix", a))
        }
        if (a.trackingGoal == "prevent") {
            out += Card("preventWarning", "signal", "insight", t("feed.alert.preventWarning.title"),
                t("feed.alert.preventWarning.text") + if (a.isHighlyIrregular) t("feed.alert.preventWarning.text.irregularSuffix") else t("feed.alert.preventWarning.text.suffix"))
        }
        val iudSuffix = if (a.pregnancySignalWithIud) " " + t("feed.alert.iudPregnancy.suffix") else ""
        val pregnancyTone = if (a.pregnancySignalWithIud) "warn" else "info"
        if (a.possiblePregnancy) {
            out += Card("possiblePregnancy", pregnancyTone, "insight", t("feed.alert.possiblePregnancy.title"),
                t("feed.alert.possiblePregnancy.text", "days" to a.daysSinceShift, "count" to a.daysSinceShift) + iudSuffix + " " + t("feed.alert.possiblePregnancy.warningSuffix"),
                "openPregnancySettings", t("feed.alert.possiblePregnancy.actionLabel"))
        }
        longCycleReason(a)?.let { reason ->
            out += Card(reason.id, if (reason.id == "noPeriodLong") "warn" else pregnancyTone, "insight", reason.title,
                reason.text + iudSuffix + " " + t("feed.alert.possiblePregnancy.warningSuffix"),
                "openPregnancySettings", t("feed.alert.unusuallyLongCycle.actionLabel"), lateArticle = true)
        }
        if (a.missedDoseNoBleedNote != null) {
            out += Card("missedDoseNoBleed", "info", "insight", t("feed.alert.missedDoseNoBleed.title"),
                t("feed.alert.missedDoseNoBleed.text") + " " + t("feed.alert.possiblePregnancy.warningSuffix"),
                "openPregnancySettings", t("feed.alert.unusuallyLongCycle.actionLabel"))
        }
        // A bleed after a year or more without one (2026-12-22): asks first when she did not log through the gap.
        a.bleedAfterLongGap?.let {
            out += Card("bleedAfterLongGap", "info", "insight", t("feed.alert.bleedAfterLongGap.title"),
                if (it.loggedThroughout) t("feed.alert.bleedAfterLongGap.text") else t("feed.alert.bleedAfterLongGap.textAsk"))
        }
        if (a.lowAdherence && a.trackingGoal != "track") {
            out += Card("lowAdherence", "info", "insight", t("feed.alert.lowAdherence.title"), t("feed.alert.lowAdherence.text", "days" to a.bbtLoggedThisCycle, "count" to a.bbtLoggedThisCycle))
        }
        if (a.contraception) out += Card("contraception", "signal", "insight", t("feed.alert.contraception.title"), t("feed.alert.contraception.text"))
        // Only for the goals that use a morning temperature, and never after ~3 months without a period.
        if (!a.contraception && !a.predictionsSuspended && a.noPeriodNote == null && !ForecastAndProfile.longGapHoldsPrediction(a) && a.trackingGoal != "track" &&
            a.predictionPending && (a.cycleDay ?: 0) > a.periodLength) {
            out += Card("predictionPending", "signal", "insight", t("feed.alert.predictionPending.title"),
                t("feed.alert.predictionPending.text", "date" to (a.predictionEarliest?.let { DateText.format(it, req.calSystem) } ?: "")))
        }
        // Measured only (2026-12-16); the prevent warning above keeps the raw flag on purpose.
        if (ForecastAndProfile.measuredIrregularity(a)) {
            out += if (a.developmentallyNormal) {
                Card("highlyIrregular", "info", "insight", t("feed.alert.highlyIrregular.developmental.title"), t("feed.alert.highlyIrregular.developmental.text"))
            } else when (a.cycleLengthBand) {
                // Short or long but steady cycles are frequent / infrequent, not variable.
                "short" -> Card("highlyIrregular", "signal", "insight", t("feed.alert.frequentCycles.title"), t("feed.alert.frequentCycles.text"))
                "long" -> Card("highlyIrregular", "signal", "insight", t("feed.alert.infrequentCycles.title"), t("feed.alert.infrequentCycles.text"))
                else -> Card("highlyIrregular", "signal", "insight", t("feed.alert.highlyIrregular.title"), t("feed.alert.highlyIrregular.text"))
            }
        }
        if (req.visitDue) {
            // The report is offered only with data behind it: a page of dashes reads as the app being broken.
            out += if (a.hasData) Card("doctorVisit", "info", "insight", t("feed.alert.doctorVisit.title"), t("feed.alert.doctorVisit.text"), "openReport", t("feed.alert.doctorVisit.actionLabel"))
            else Card("doctorVisit", "info", "insight", t("feed.alert.doctorVisit.title"), t("feed.alert.doctorVisit.text"))
        }
        // The fertile window the calendar paints; no fertility claim on a hormonal method (unless re-opened),
        // after a late injection, or unprompted to a developmentally-normal adolescent tracking only.
        val fertileKind = if (!a.predictionsSuspended && a.noPeriodNote == null && ForecastAndProfile.fertilityPromptApplies(a)) ForecastAndProfile.fertileDayKind(req.today, a) else null
        when (fertileKind) {
            "likely" -> out += Card("fertileAlert", "info", "bell", t("feed.alert.fertileAlert.title"),
                t(ForecastAndProfile.fertileAlertTextKey(a, req.today)))
            // Only a signs-based window may say she logged signs (feed.js).
            "unconfirmed" -> out += Card("fertileUnconfirmed", "info", "bell", t("feed.alert.fertileUnconfirmed.title"),
                t(if (ForecastAndProfile.currentFertileWindow(a)?.basis == "signs") "feed.alert.fertileUnconfirmed.text" else "feed.alert.fertileUnconfirmed.textNoSigns"))
        }
        if (!CycleEngine.hasLoggedDay(req.days[req.today]) && req.localHour >= req.hours.dailyLog) {
            out += Card("dailyLogAlert", "info", "note", t("feed.alert.dailyLogAlert.title"), t("feed.alert.dailyLogAlert.text"))
        }
        val hasAnyData = a.hasData || req.days.isNotEmpty()
        val staleDays = req.lastExportMillis?.let { floor((req.nowMillis - it).toDouble() / DAY_MS).toInt() }
        if (hasAnyData && req.localHour >= req.hours.from && (staleDays == null || staleDays >= BACKUP_STALE_DAYS)) {
            out += Card("backupNudgeAlert", "info", "bell", t("feed.alert.backupNudgeAlert.title"),
                if (staleDays == null) t("feed.alert.backupNudgeAlert.text.never") else t("feed.alert.backupNudgeAlert.text.stale", "days" to staleDays, "count" to staleDays),
                "openBackup", t("feed.alert.backupNudgeAlert.actionLabel"))
        }
        return out
    }

    /** notifications.js PHASE_SYMPTOM_COPY: (labelKey, tipKey). */
    private val SYMPTOM_COPY = mapOf(
        "cramps" to ("symptom.label.cramps" to "symptom.tip.cramps"), "bloating" to ("symptom.label.bloating" to "symptom.tip.bloating"),
        "fatigue" to ("symptom.label.fatigue" to "symptom.tip.fatigue"), "headache" to ("symptom.label.headache" to "symptom.tip.headache"),
        "backache" to ("symptom.label.backache" to "symptom.tip.backache"), "nausea" to ("symptom.label.nausea" to "symptom.tip.nausea"),
        "breast_tender" to ("symptom.label.breast_tender" to "symptom.tip.breast_tender"), "dyschezia" to ("symptom.label.dyschezia" to "symptom.tip.dyschezia"),
        "dysuria" to ("symptom.label.dysuria" to "symptom.tip.dysuria"), "mood_swings" to ("symptom.label.mood_swings" to "symptom.tip.mood_swings"),
        "irritability" to ("symptom.label.irritability" to "symptom.tip.irritability"), "anxiety" to ("symptom.label.anxiety" to "symptom.tip.anxiety"),
        "depression" to ("symptom.label.depression" to "symptom.tip.depression"), "food_craving" to ("symptom.label.food_craving" to "symptom.tip.food_craving"),
        "insomnia" to ("symptom.label.insomnia" to "symptom.tip.insomnia"), "acne" to ("symptom.label.acne" to "symptom.tip.acne"),
    )
}
