package com.dashtan.nativeapp.notifications

import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.DateCore.diff
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.AnalyzeResult
import com.dashtan.nativeapp.engine.CycleEngine.ClinicalCoOccurrence
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.i18n.NameCopy
import kotlinx.serialization.Serializable
import kotlin.math.abs

/**
 * Pure Kotlin port of `src/notifications.js`, `src/nativeNotifications.js`, `src/feed.js`,
 * and `src/androidWidget.js` (`src/narengi.js` moved to `core/Narengi.kt`, 2026-11-23).
 *
 * Verified against the exact JS source files:
 * - `src/nativeNotifications.js`:
 *   - `nativeIdFor(id)` computes the 32-bit signed integer hash `abs(h) % 2147483647` so every
 *     notification ID maps deterministically to a stable Android NotificationManager integer ID.
 * - `src/notifications.js`:
 *   - `wrap()` swaps in discreet copy when `hideContent = true` (default).
 *   - `personalizedPhaseSymptom(a, minCycles = 3)` requires `!a.developmentallyNormal`,
 *     `p.pattern == "premenstrual"`, `p.cycles >= 3`, and `PHASE_SYMPTOM_COPY.containsKey(p.id)`.
 *   - The pushes `notifEngine.check()` sends, in its order, with its gates and its words — all but the
 *     stale-app warning, which is PWA-only (2026-11-28)
 *     (every title and body through `I18n.t` with notifications.js's own keys). Held push-for-push to
 *     the real check() by `NotifModelGoldenTest` (test/fixtures/native-parity/notif-golden.json).
 *   - `coOccurrenceAlertStep`, `backupNudgeStep`, `habitNudgeStep`, and `breastCheckAlertStep`.
 * - `src/androidWidget.js`:
 *   - `buildWidgetSnapshot({ a, days, today, isDecoy, widgetDetail })`: defaults to `detail = false`
 *     with empty `line1` and `line2` when `!widgetDetail || isDecoy || !a.hasData || a.predictionsSuspended`.
 *   - `selectApplicablePendingLogs(logs, { days, today, isDecoy })`: enforces the 3 widget quick-log
 *     guards (`!isDecoy`, never overwrite an existing day, and `age in 0..MAX_PENDING_AGE_DAYS` where `MAX_PENDING_AGE_DAYS = 3`).
 */
object NotificationsAndWidgets {

    // --- 1. Notification Engine (`src/notifications.js` & `src/nativeNotifications.js`) ---

    const val PHASE_SYMPTOM_MIN_CYCLES = 3
    val CO_OCCURRENCE_SEND_DAYS = listOf(0, 3, 7)
    val BACKUP_NUDGE_SEND_DAYS = listOf(0, 3, 7)
    const val BACKUP_NUDGE_REPEAT_EVERY_DAYS = 7
    val HABIT_NUDGE_SEND_DAYS = listOf(0, 5, 10)
    val BREAST_CHECK_ALERT_HOURS = 9 to 21

    // Her hours (notifications.js reminderHours, 2026-10-29): what the pickers offer; anything else
    // stored reads as the default. 24 is reminderUntil's "no limit".
    val REMINDER_FROM_OPTIONS = listOf(6, 7, 8, 9, 10, 11, 12)
    val REMINDER_UNTIL_OPTIONS = listOf(20, 21, 22, 23, 24)
    val DAILY_LOG_HOUR_OPTIONS = listOf(17, 18, 19, 20, 21, 22, 23)

    /** Nothing fires outside [from, until); the daily-log reminder waits for [dailyLog]. */
    data class ReminderHours(val from: Int, val until: Int, val dailyLog: Int)

    /** notifications.js reminderHours: dailyLog is pulled inside the window so her own end time cannot silence it. */
    fun reminderHours(s: NotificationSettings): ReminderHours {
        fun pick(value: Int, options: List<Int>, fallback: Int) = if (value in options) value else fallback
        val from = pick(s.reminderFrom, REMINDER_FROM_OPTIONS, 9)
        val until = pick(s.reminderUntil, REMINDER_UNTIL_OPTIONS, 22)
        return ReminderHours(from, until, minOf(pick(s.dailyLogHour, DAILY_LOG_HOUR_OPTIONS, 20), until - 1))
    }

    /** notifications.js dailyQuoteHour: 09:00–20:00 at the defaults, never at or after `until`. */
    fun dailyQuoteHour(seed: Long, h: ReminderHours): Int =
        h.from + (seed % maxOf(1, minOf(12, h.until - h.from))).toInt()

    /** notifications.js formatReminderHour: «۲۰:۰۰» in her digits; 24 reads as 00:00. */
    fun formatReminderHour(hour: Int): String =
        com.dashtan.nativeapp.core.LocaleDigits.toLocaleDigits("%02d:00".format(java.util.Locale.ROOT, hour % 24))

    /** notifications.js PHASE_SYMPTOM_COPY: the symptom's label key and its self-care tip key. */
    data class SymptomCopy(val labelKey: String, val tipKey: String)

    val PHASE_SYMPTOM_COPY: Map<String, SymptomCopy> = listOf(
        "cramps", "bloating", "fatigue", "headache", "backache", "nausea", "breast_tender", "dyschezia",
        "dysuria", "mood_swings", "irritability", "anxiety", "depression", "food_craving", "insomnia", "acne"
    ).associateWith { SymptomCopy("symptom.label.$it", "symptom.tip.$it") }

    /**
     * notifSettings, with App.jsx's defaults (a toggle a user never touched gets the PWA's value).
     * pushRelay and widgetDetail are not here: the relay does not exist natively and the widget
     * choice is VaultState.widgetDetail.
     */
    @Serializable
    data class NotificationSettings(
        val period: Boolean = true,
        val pms: Boolean = false,
        val ovulation: Boolean = false,
        val dailyLog: Boolean = false,
        val doctorVisit: Boolean = true,
        val dailyQuote: Boolean = false,
        val backupNudge: Boolean = true,
        val hideContent: Boolean = true,
        /** Not on Android: its message says the phone deletes an unopened app's data,
         * which browsers do to a web app and Android does not do to an installed one (hibernation clears
         * the cache and permissions, never app data). Kept in the settings only so a PWA backup round-trips. */
        val staleAppWarning: Boolean = true,
        val coOccurrence: Boolean = true,
        val habitNudge: Boolean = false,
        val breastCheck: Boolean = false,
        val breastCheckSince: String? = null,
        // Her hours (2026-10-29); read through reminderHours(), never directly.
        val reminderFrom: Int = 9,
        val reminderUntil: Int = 22,
        val dailyLogHour: Int = 20
    ) {
        /** False when every reminder switch she sees is off: she wants no notifications. */
        val anyReminderOn: Boolean
            get() = period || pms || ovulation || dailyLog || doctorVisit || dailyQuote || backupNudge || coOccurrence || habitNudge || breastCheck
    }

    data class NotificationPayload(
        val id: String,
        val nativeId: Int,
        val channelId: String,
        val title: String,
        val body: String,
        /** What Android's lock screen shows (setPublicVersion): always the discreet wording. */
        val publicTitle: String = I18n.t("notif.hideContent.title"),
        val publicBody: String = I18n.t("notif.hideContent.body"),
        val isDiscreet: Boolean
    )

    /**
     * The bookkeeping notifications.js keeps under its own store keys (coOccurrenceAlert,
     * backupNudgeAlert, habitNudgeAlert, breastCheckAlert). Persisted in the vault so each push's
     * cadence survives between alarm ticks; a wipe resets it, as store.clear() does.
     */
    @Serializable
    data class NotifCadence(
        val coOccurrence: CoOccurrenceAlertState? = null,
        val backupNudge: NudgeAlertState? = null,
        val habitNudge: NudgeAlertState? = null,
        val breastCheckKey: String? = null,
        val bellCards: Map<String, BellPush.CardState> = emptyMap()
    )

    @Serializable
    data class CoOccurrenceAlertState(
        val key: String,
        val firstSeen: String,
        val acked: Boolean = false
    )

    data class CoOccurrenceStepResult(
        val fire: Boolean,
        val write: Boolean,
        val state: CoOccurrenceAlertState
    )

    @Serializable
    data class NudgeAlertState(
        val keyOrId: String,
        val firstSeen: String
    )

    data class NudgeStepResult(
        val fire: Boolean,
        val write: Boolean,
        val state: NudgeAlertState
    )

    data class PersonalizedSymptomMatch(val id: String, val cycles: Int)

    /**
     * Exact port of `nativeIdFor(id)` from `src/nativeNotifications.js`.
     * Uses 32-bit signed integer overflow (`Int` multiplication in Kotlin/JVM matches `Math.imul(31, h) | 0`)
     * followed by `abs(h) % 2147483647`.
     */
    fun nativeIdFor(id: String?): Int {
        val s = id ?: ""
        var h = 0
        for (ch in s) {
            h = 31 * h + ch.code
        }
        val absH = if (h == Int.MIN_VALUE) 0 else abs(h)
        return absH % 2147483647
    }

    /**
     * Exact port of `seededDailyHash(seedStr)` from `src/notifications.js`.
     */
    fun seededDailyHash(seedStr: String): Long =
        com.dashtan.nativeapp.core.DateCore.computeSeededHash32(seedStr)

    fun channelForNotificationId(id: String, hideContent: Boolean): String {
        if (hideContent) return "dashtan_discreet_reminders"
        return when (id) {
            "period_alert", "period_today", "pms_alert", "ovulation_alert", "breast_check" ->
                "dashtan_cycle_alerts"
            "co_occurrence", "doctor_visit", "backup_nudge", "habit_nudge" ->
                "dashtan_clinical_nudges"
            else -> "dashtan_discreet_reminders"
        }
    }

    fun wrap(
        id: String,
        title: String,
        body: String,
        hideContent: Boolean = true
    ): NotificationPayload {
        val channelId = channelForNotificationId(id, hideContent)
        val nId = nativeIdFor(id)
        return if (hideContent) {
            NotificationPayload(
                id = id,
                nativeId = nId,
                channelId = channelId,
                title = I18n.t("notif.hideContent.title"),
                body = I18n.t("notif.hideContent.body"),
                isDiscreet = true
            )
        } else {
            NotificationPayload(
                id = id,
                nativeId = nId,
                channelId = channelId,
                title = title,
                body = body,
                isDiscreet = false
            )
        }
    }

    /**
     * Exact port of `coOccurrenceAlertStep(state, coOccurrence, todayIso)` from `src/notifications.js`.
     */
    fun coOccurrenceAlertStep(
        state: CoOccurrenceAlertState?,
        coOccurrence: ClinicalCoOccurrence,
        todayIso: String
    ): CoOccurrenceStepResult {
        val key = coOccurrence.axes.joinToString("+")
        if (state == null || state.key != key) {
            return CoOccurrenceStepResult(
                fire = true,
                write = true,
                state = CoOccurrenceAlertState(key = key, firstSeen = todayIso, acked = false)
            )
        }
        if (state.acked) {
            return CoOccurrenceStepResult(fire = false, write = false, state = state)
        }
        val age = diff(state.firstSeen, todayIso)
        if (age < 0) {
            return CoOccurrenceStepResult(
                fire = false,
                write = true,
                state = state.copy(firstSeen = todayIso)
            )
        }
        return CoOccurrenceStepResult(
            fire = CO_OCCURRENCE_SEND_DAYS.contains(age),
            write = false,
            state = state
        )
    }

    fun coOccurrenceAlertStep(firstSeenISO: String?, today: String): Int? {
        if (firstSeenISO == null) return null
        val elapsed = diff(firstSeenISO, today)
        val idx = CO_OCCURRENCE_SEND_DAYS.indexOf(elapsed)
        return if (idx >= 0) idx else null
    }

    fun backupNudgeStep(
        state: NudgeAlertState?,
        lastExport: Long?,
        todayIso: String
    ): NudgeStepResult {
        val key = lastExport?.toString() ?: "never"
        if (state == null || state.keyOrId != key) {
            return NudgeStepResult(fire = true, write = true, state = NudgeAlertState(key, todayIso))
        }
        val age = diff(state.firstSeen, todayIso)
        if (age < 0) {
            return NudgeStepResult(fire = false, write = true, state = state.copy(firstSeen = todayIso))
        }
        val lastBurstDay = BACKUP_NUDGE_SEND_DAYS.last()
        val fire = BACKUP_NUDGE_SEND_DAYS.contains(age) ||
            (age > lastBurstDay && (age - lastBurstDay) % BACKUP_NUDGE_REPEAT_EVERY_DAYS == 0)
        return NudgeStepResult(fire = fire, write = false, state = state)
    }

    fun habitNudgeStep(
        state: NudgeAlertState?,
        candidateId: String,
        todayIso: String
    ): NudgeStepResult {
        if (state == null || state.keyOrId != candidateId) {
            return NudgeStepResult(fire = true, write = true, state = NudgeAlertState(candidateId, todayIso))
        }
        val age = diff(state.firstSeen, todayIso)
        if (age < 0) {
            return NudgeStepResult(fire = false, write = true, state = state.copy(firstSeen = todayIso))
        }
        return NudgeStepResult(
            fire = HABIT_NUDGE_SEND_DAYS.contains(age),
            write = false,
            state = state
        )
    }

    /**
     * notifications.js `namablePmsPatterns`: the premenstrual patterns strong enough to name to her,
     * strongest first (engine order). ONE gate for every place that names them, so the adolescent
     * suppression cannot be missed by a new consumer: the push, the in-app feed line and the PMS
     * phase explanation in Insights all come through here.
     */
    fun namablePmsPatterns(a: AnalyzeResult?, minCycles: Int): List<CycleEngine.SymptomPattern> {
        if (a == null || a.developmentallyNormal) return emptyList()
        return a.symptomPatterns.filter { it.pattern == "premenstrual" && it.cycles >= minCycles }
    }

    /**
     * Exact port of `personalizedPhaseSymptom(a, minCycles = PHASE_SYMPTOM_MIN_CYCLES)` from `src/notifications.js`.
     * Requires `!a.developmentallyNormal`, `pattern == "premenstrual"`, `cycles >= minCycles`, and
     * presence in `PHASE_SYMPTOM_COPY`.
     */
    fun personalizedPhaseSymptomMatch(
        a: AnalyzeResult?,
        minCycles: Int = PHASE_SYMPTOM_MIN_CYCLES
    ): PersonalizedSymptomMatch? {
        val match = namablePmsPatterns(a, minCycles).firstOrNull { PHASE_SYMPTOM_COPY.containsKey(it.id) }
        return match?.let { PersonalizedSymptomMatch(id = it.id, cycles = it.cycles) }
    }

    /** notifications.js USUAL_PMS_SYMPTOMS_MAX: how many of her usual PMS symptoms the explanation names. */
    const val USUAL_PMS_SYMPTOMS_MAX = 3

    /**
     * notifications.js `usualPmsSymptomIds`: her usual premenstrual symptoms for the PMS phase
     * explanation in Insights (2026-11-24, placement decision: the explanation she opens herself,
     * never a push). Same bar as the push, but not limited to PHASE_SYMPTOM_COPY's ids: it names
     * symptoms, it does not attach a tip to them.
     */
    fun usualPmsSymptomIds(a: AnalyzeResult?): List<String> =
        namablePmsPatterns(a, PHASE_SYMPTOM_MIN_CYCLES).take(USUAL_PMS_SYMPTOMS_MAX).map { it.id }

    fun personalizedPhaseSymptom(a: AnalyzeResult, minCycles: Int = PHASE_SYMPTOM_MIN_CYCLES): String? =
        personalizedPhaseSymptomMatch(a, minCycles)?.id

    /** notifications.js phaseAlertCopy: personalized when the data supports it, the generic body otherwise. */
    fun phaseAlertCopy(titleKey: String, genericBodyKey: String, personalizedBodyKey: String, a: AnalyzeResult): Pair<String, String> {
        val copy = personalizedPhaseSymptomMatch(a)?.let { PHASE_SYMPTOM_COPY[it.id] }
            ?: return I18n.t(titleKey) to I18n.t(genericBodyKey)
        return I18n.t(titleKey) to I18n.t(personalizedBodyKey, mapOf("symptom" to I18n.t(copy.labelKey), "tip" to I18n.t(copy.tipKey)))
    }

    data class FullNotificationEvaluationResult(
        val notifications: List<NotificationPayload>,
        val nextCadence: NotifCadence
    )

    sealed class NotificationDispatchOutcome {
        data class Posted(val nativeId: Int) : NotificationDispatchOutcome()
        data object SkippedAlreadyFired : NotificationDispatchOutcome()
        data object PermissionDenied : NotificationDispatchOutcome()
        data class SecurityBlocked(val reason: String) : NotificationDispatchOutcome()
    }

    /**
     * SOLID abstraction for notification delivery so business logic and tests never depend on
     * concrete Android framework NotificationManager instances.
     */
    interface NotificationGateway {
        fun isPermissionGranted(): Boolean
        fun hasFiredOnDate(id: String, dateIso: String): Boolean
        fun deliver(payload: NotificationPayload, dateIso: String): NotificationDispatchOutcome
        fun cancelAll()
    }

    class InMemoryNotificationGateway(
        var permissionGranted: Boolean = true
    ) : NotificationGateway {
        private val firedByDate = mutableMapOf<String, MutableSet<String>>()
        private val activeNotifications = mutableListOf<NotificationPayload>()

        val deliveredPayloads: List<NotificationPayload> get() = activeNotifications.toList()

        override fun isPermissionGranted(): Boolean = permissionGranted

        override fun hasFiredOnDate(id: String, dateIso: String): Boolean =
            firedByDate[dateIso]?.contains(id) == true

        override fun deliver(payload: NotificationPayload, dateIso: String): NotificationDispatchOutcome {
            if (!permissionGranted) return NotificationDispatchOutcome.PermissionDenied
            val set = firedByDate.getOrPut(dateIso) { mutableSetOf() }
            if (!set.add(payload.id)) return NotificationDispatchOutcome.SkippedAlreadyFired
            activeNotifications.removeAll { it.nativeId == payload.nativeId }
            activeNotifications.add(payload)
            return NotificationDispatchOutcome.Posted(payload.nativeId)
        }

        override fun cancelAll() {
            activeNotifications.clear()
            firedByDate.clear()
        }
    }

    /**
     * Everything `notifEngine.check()` reads, passed in rather than read from a clock or a store.
     * [habitTitleKey] is the daily-actions catalog's title key for [habitNudgeCandidateId] (null when
     * the id is not in the catalog, which suppresses the push as check() does). [quotes] is the
     * locale's daily-quote pool; empty turns the daily quote off, as sw.js does when it cannot load it.
     */
    data class NotificationEvaluationRequest(
        val analysis: AnalyzeResult,
        val days: Map<String, DayEntry> = emptyMap(),
        val settings: NotificationSettings = NotificationSettings(),
        val todayIso: String,
        val currentHour: Int = 10,
        val nowMillis: Long = System.currentTimeMillis(),
        val isDecoy: Boolean = false,
        val alreadyFiredTodayIds: Set<String> = emptySet(),
        val doctorVisits: List<String> = emptyList(),
        val lastExportMillis: Long? = null,
        val habitNudgeCandidateId: String? = null,
        val habitTitleKey: String? = null,
        val twinGraceModeActive: Boolean = false,
        val breastChecks: List<BreastCheckTwinAndImporters.BreastCheckRecord> = emptyList(),
        val quotes: List<String> = emptyList(),
        val cadence: NotifCadence = NotifCadence(),
        /** Her Data-tab name; only push BODIES carry it (src/nameCopy.js), and the hidden text never does. */
        val profileName: String = "",
        /** The notification centre as she would find it (BellPush); null sends nothing for it. */
        val bell: BellPush.Bell? = null,
    )

    private const val DAY_MS = 86_400_000L
    private const val BACKUP_STALE_DAYS = 60

    /** App.jsx re-stamps lastOpenedAt at most once an hour after the open itself. */
    const val OPEN_STAMP_THROTTLE_MS = 3_600_000L

    /**
     * App.jsx's lastOpenedAt stamp (the PWA's stale-app warning reads it after a restore): the open always stamps;
     * coming back to the foreground stamps again when the last stamp is over an hour old. Null means
     * "leave it". Without it the warning reads the install time and fires every day from day five.
     */
    fun openStamp(lastOpenedAtMillis: Long?, nowMillis: Long, isLaunch: Boolean): Long? =
        if (isLaunch || nowMillis - (lastOpenedAtMillis ?: 0L) >= OPEN_STAMP_THROTTLE_MS) nowMillis else null

    /** Whole days since [then], floored as JS Math.floor does (a future timestamp gives a negative count). */
    private fun daysSince(nowMillis: Long, then: Long): Int = Math.floorDiv(nowMillis - then, DAY_MS).toInt()

    /**
     * Port of `notifEngine.check()` (src/notifications.js) as sw.js runs it: the same pushes (all but the
     * PWA-only stale-app warning) in
     * the same order, the same gates, the same words. The once-a-day de-dupe is [alreadyFiredTodayIds];
     * the cadence bookkeeping comes in as [NotificationEvaluationRequest.cadence] and goes out as
     * [FullNotificationEvaluationResult.nextCadence], written whether or not that day's push was a repeat,
     * exactly as check() writes its store keys.
     */
    fun evaluateAllNotifications(request: NotificationEvaluationRequest): FullNotificationEvaluationResult {
        val r = request
        val a = r.analysis
        val s = r.settings
        if (r.isDecoy) return FullNotificationEvaluationResult(emptyList(), r.cadence)

        val out = mutableListOf<NotificationPayload>()
        val fired = r.alreadyFiredTodayIds.toMutableSet()
        var cadence = r.cadence
        fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())
        fun emit(id: String, title: String, body: String) {
            if (fired.add(id)) out.add(wrap(id, title, body, s.hideContent))
        }
        val today = r.todayIso
        val hour = r.currentHour
        // Her hours: outside [from, until) nothing fires, and the cadence is left as it was.
        val hours = reminderHours(s)
        if (hour < hours.from || hour >= hours.until) return FullNotificationEvaluationResult(emptyList(), r.cadence)
        val isMorningOrLater = hour >= hours.from
        val hasAnyData = a.hasData || r.days.isNotEmpty()

        // 1. Daily log reminder, from her dailyLog hour when nothing is logged today.
        if (s.dailyLog && !CycleEngine.hasLoggedDay(r.days[today]) && hour >= hours.dailyLog) {
            emit("daily_log", t("feed.alert.dailyLogAlert.title"),
                NameCopy.tName("feed.alert.dailyLogAlert.text.named", "feed.alert.dailyLogAlert.text", r.profileName))
        }
        // 2. Period tomorrow, and 2b. the predicted day itself.
        val periodOk = isMorningOrLater && s.period && !a.predictionsSuspended && a.noPeriodNote == null
        // A steady calendar names a day too (notifications.js 2026-12-23, E2).
        val toNext = ForecastAndProfile.reminderDaysToNext(a, today)
        if (periodOk && toNext == 1) {
            // Her name goes on the generic wording only; the personalized one already carries her pattern.
            val (title, body) = if (personalizedPhaseSymptom(a) != null)
                phaseAlertCopy("notif.periodAlert.title", "notif.periodAlert.body.generic", "notif.periodAlert.body.personalized", a)
            else t("notif.periodAlert.title") to
                NameCopy.tName("notif.periodAlert.body.generic.named", "notif.periodAlert.body.generic", r.profileName)
            emit("period_alert", title, body)
        }
        if (periodOk && toNext == 0) {
            emit("period_today", t("notif.periodAlert.title"),
                NameCopy.tName("notif.periodAlert.body.today.named", "notif.periodAlert.body.today", r.profileName))
        }
        // 3. First day of the PMS window.
        if (isMorningOrLater && s.pms && ForecastAndProfile.pmsClaimApplies(a) && toNext == a.pmsDays) {
            val (title, body) = phaseAlertCopy("notif.pmsAlert.title", "notif.pmsAlert.body.generic", "notif.pmsAlert.body.personalized", a)
            emit("pms_alert", title, body)
        }
        // 4. First day of the fertile window (never on an intact hormonal method).
        if (isMorningOrLater && s.ovulation && !a.predictionsSuspended && a.noPeriodNote == null &&
            ForecastAndProfile.fertilityClaimApplies(a) && a.injectableLate == null &&
            a.fertileStart != null && diff(today, a.fertileStart) == 0
        ) {
            emit("ovulation_alert", t("notif.fertilityAlert.title"),
                t(ForecastAndProfile.fertileAlertTextKey(a, today)))
        }
        // 5. Annual doctor visit, 30/7/5/3 days ahead and on the day.
        val visitDaysLeft = if (isMorningOrLater && s.doctorVisit) DrspAndMrsEngine.doctorVisitReminderDaysLeft(r.doctorVisits, today) else null
        if (visitDaysLeft != null) {
            val body = if (visitDaysLeft == 0) t("notif.doctorVisit.body.today") else t("notif.doctorVisit.body.soon", "days" to visitDaysLeft, "count" to visitDaysLeft)
            emit("doctor_visit", t("notif.doctorVisit.title"), body)
        }
        // 6. Backup nudge: day 0, 3 and 7 of an episode, then weekly.
        if (s.backupNudge && hour >= hours.from) {
            val lastExport = r.lastExportMillis?.takeIf { it != 0L }
            val staleDays = lastExport?.let { daysSince(r.nowMillis, it) }
            if (hasAnyData && (staleDays == null || staleDays >= BACKUP_STALE_DAYS)) {
                val step = backupNudgeStep(cadence.backupNudge, lastExport, today)
                if (step.write) cadence = cadence.copy(backupNudge = step.state)
                if (step.fire) {
                    val body = if (staleDays == null) t("feed.alert.backupNudgeAlert.text.never")
                        else t("feed.alert.backupNudgeAlert.text.stale", "days" to staleDays, "count" to staleDays)
                    emit("backup_nudge", t("feed.alert.backupNudgeAlert.title"), body)
                }
            }
        }
        // 7. Daily quote, one per day at an hour seeded from the date, inside her window.
        if (s.dailyQuote && r.quotes.isNotEmpty()) {
            val seed = seededDailyHash(today)
            val quote = r.quotes[(seed % r.quotes.size).toInt()]
            if (hour >= dailyQuoteHour(seed, hours)) emit("daily_quote", t("notif.dailyQuote.title"), quote)
        }
        // 8. The PWA's stale-app warning is not sent here: see NotificationSettings.staleAppWarning.
        // 9. Clinical co-occurrence: day 0, 3, 7, then silence; never for a developmentally-normal user.
        val co = a.clinicalCoOccurrence
        if (s.coOccurrence && co != null && !a.developmentallyNormal) {
            val step = coOccurrenceAlertStep(cadence.coOccurrence, co, today)
            if (step.write) cadence = cadence.copy(coOccurrence = step.state)
            if (step.fire) emit("co_occurrence", t("notif.coOccurrence.title"), t("notif.coOccurrence.body", "count" to co.count))
        }
        // 10. Habit nudge (no-guilt copy); suppressed outright in Grace Mode.
        if (s.habitNudge && r.habitNudgeCandidateId != null && !r.twinGraceModeActive && r.habitTitleKey != null) {
            val step = habitNudgeStep(cadence.habitNudge, r.habitNudgeCandidateId, today)
            if (step.write) cadence = cadence.copy(habitNudge = step.state)
            if (step.fire) emit("habit_nudge", t("notif.habitNudge.title"), NameCopy.tName("notif.habitNudge.body.named", "notif.habitNudge.body", r.profileName, mapOf("habit" to t(r.habitTitleKey))))
        }
        // 11. Breast self-check: one ping per window, daytime only; the words name nothing.
        if (s.breastCheck && !a.developmentallyNormal && hour >= BREAST_CHECK_ALERT_HOURS.first && hour < BREAST_CHECK_ALERT_HOURS.second) {
            val schedule = BreastCheckTwinAndImporters.breastCheckSchedule(
                bleedEpisodes = a.bleedEpisodes,
                predictionsSuspended = a.predictionsSuspended,
                checks = BreastCheckTwinAndImporters.sanitizeBreastChecks(r.breastChecks),
                since = s.breastCheckSince,
                today = today
            )
            val state = cadence.breastCheckKey?.let { BreastCheckTwinAndImporters.BreastCheckAlertState(it) }
            val step = BreastCheckTwinAndImporters.breastCheckAlertStep(state, schedule)
            if (step.write) cadence = cadence.copy(breastCheckKey = step.state?.key)
            if (step.fire) emit("breast_check", t("notif.breastCheck.title"), t("notif.breastCheck.body"))
        }
        // 12. The bell's other cards: one notification a day at most (BellPush).
        if (r.bell != null && a.hasData) {
            val step = BellPush.step(cadence.bellCards, r.bell.copy(cards = BellPush.cardsToAnnounce(r.bell.cards, a, s)), today)
            cadence = cadence.copy(bellCards = step.state)
            if (step.due.isNotEmpty()) BellPush.text(step.due).let { (title, body) -> emit("bell_cards", title, body) }
        }
        return FullNotificationEvaluationResult(out, cadence)
    }

    // --- 2. The notification centre's read record (`src/feed.js`; the cards themselves are ui/model/FeedModel.kt) ---

    data class NotifReadEntry(
        val title: String,
        val readAt: String? = null,
        /** The card's text, so the notification centre's «older» list can show it (App.jsx markNotifRead). */
        val text: String? = null
    )

    fun sanitizeNotifRead(raw: Map<String, NotifReadEntry>?): Map<String, NotifReadEntry> {
        if (raw == null) return emptyMap()
        val out = LinkedHashMap<String, NotifReadEntry>()
        val sortedKeys = raw.keys.sorted()
        for (key in sortedKeys.takeLast(BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS)) {
            if (key.length < 12) continue
            val dayPart = key.take(10)
            if (!com.dashtan.nativeapp.core.DateCore.isValidIsoDate(dayPart) || key[10] != ':') continue
            val entry = raw[key] ?: continue
            val cleanTitle = entry.title.take(240)
            out[key] = NotifReadEntry(title = cleanTitle, readAt = entry.readAt, text = entry.text?.take(2000))
        }
        return out
    }

    // --- 3. Narengi: ported in full to core/Narengi.kt (2026-11-23); the copy that lived here had a
    // simplified hard-day rule and no lookback bound. ---

    // --- 4. Home-Screen Widget Store & Pending Tap Queue (`src/androidWidget.js`) ---

    const val MAX_PENDING_AGE_DAYS = 3

    /**
     * What the widgets may show, written by the open app. There is NO "logged today" field
     * (2026-12-02): it was true only when a flow was logged, so anything drawn from it marked her
     * bleeding days on the home screen. `track` is the Insights bar, only with the detail she turned on.
     */
    data class WidgetSnapshot(
        val today: String = "",
        val detail: Boolean = false,
        val line1: String = "",
        val line2: String = "",
        val locale: String = I18n.FALLBACK,
        val track: com.dashtan.nativeapp.ui.model.InsightsModel.PhaseTrack? = null,
    )

    private const val TRACK_SEP = "\u001F"

    /** One line for the widget store; [decodeTrack] reverses it, and returns null for anything else. */
    fun encodeTrack(t: com.dashtan.nativeapp.ui.model.InsightsModel.PhaseTrack): String =
        (listOf(t.todayPct, t.todayLabel, t.periodW, t.pmsStart, t.pmsW, t.fertileStart, t.fertileW,
            t.fertileOpenStart, t.fertileOpenW) + t.ticks.flatMap { listOf(it.first, it.second) }).joinToString(TRACK_SEP)

    fun decodeTrack(s: String?): com.dashtan.nativeapp.ui.model.InsightsModel.PhaseTrack? = runCatching {
        val p = s!!.split(TRACK_SEP)
        require(p.size >= 9 && (p.size - 9) % 2 == 0)
        com.dashtan.nativeapp.ui.model.InsightsModel.PhaseTrack(
            todayPct = p[0].toDouble(), todayLabel = p[1], periodW = p[2].toDouble(), pmsStart = p[3].toDouble(),
            pmsW = p[4].toDouble(), fertileStart = p[5].toDouble(), fertileW = p[6].toDouble(),
            fertileOpenStart = p[7].toDouble(), fertileOpenW = p[8].toDouble(),
            ticks = p.drop(9).chunked(2).map { it[0].toDouble() to it[1] },
        )
    }.getOrNull()

    data class PendingWidgetLog(
        val iso: String,
        val action: String // "period"
    )

    @Volatile
    private var persistedWidgetSnapshot = WidgetSnapshot()

    fun buildAndSaveWidgetSnapshot(
        a: AnalyzeResult?,
        days: Map<String, DayEntry>,
        today: String,
        isDecoy: Boolean = false,
        widgetDetail: Boolean = false
    ): WidgetSnapshot {
        val base = WidgetSnapshot(today = today, locale = I18n.locale)
        if (!widgetDetail || isDecoy || a == null || !a.hasData || a.predictionsSuspended || a.cycleDay == null) {
            persistedWidgetSnapshot = base
            return base
        }

        // The cycle day, then the next period as ONE sentence in her language (widgetNextPeriodLine).
        val line1 = I18n.t("calendar.headline.cycleDay", mapOf("day" to a.cycleDay))
        val line2 = widgetNextPeriodLine(ForecastAndProfile.nextPeriodHeadline(a, today))

        // The bar only where Insights draws it (two periods logged): below that it would be a guess.
        val track = if (a.periodsCount >= 2) com.dashtan.nativeapp.ui.model.InsightsModel.phaseTrack(a, today) else null
        val detailed = base.copy(detail = true, line1 = line1, line2 = line2, track = track)
        persistedWidgetSnapshot = detailed
        return detailed
    }

    /**
     * The cycle widget's second line. A soft headline is already a whole sentence and stands alone; a
     * count gets its own complete widget key per case (2026-12-02). Until then the Calendar's count was
     * glued after «پریود بعدی:», which read «Next period: About 18 days left» and, when late,
     * «Next period: 3 days»: the opposite of three days late. One sentence per key, never two glued.
     */
    fun widgetNextPeriodLine(h: ForecastAndProfile.NextPeriodHeadline): String {
        val key = h.key ?: return ""
        if (h.soft) return I18n.t(key, mapOf("count" to h.count, "from" to h.from, "to" to h.to))
        val widgetKey = WIDGET_LINE_KEYS[key] ?: return ""
        return I18n.t(widgetKey, mapOf("count" to h.count))
    }

    /** The three counted headlines nextPeriodHeadline can return, each mapped to its widget sentence. */
    val WIDGET_LINE_KEYS = mapOf(
        "calendar.headline.daysUntil" to "widget.cycle.nextIn",
        "calendar.headline.daysUntilApprox" to "widget.cycle.nextInApprox",
        "calendar.headline.daysOverdue" to "widget.cycle.late",
    )

    fun selectApplicablePendingLogs(
        logs: List<PendingWidgetLog>?,
        days: Map<String, DayEntry>,
        today: String,
        isDecoy: Boolean
    ): List<String> {
        if (isDecoy || logs == null) return emptyList()
        return logs
            .filter { it.iso.isNotBlank() && it.action == "period" }
            .filter { !days.containsKey(it.iso) }
            .filter {
                val age = diff(it.iso, today)
                age in 0..MAX_PENDING_AGE_DAYS
            }
            .map { it.iso }
    }

    fun getWidgetSnapshot(): WidgetSnapshot = persistedWidgetSnapshot

    fun wipeWidgetData(): WidgetSnapshot {
        persistedWidgetSnapshot = WidgetSnapshot()
        return persistedWidgetSnapshot
    }
}
