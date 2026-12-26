package com.dashtan.nativeapp.notifications

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifCadence
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.FeedModel
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import java.util.Calendar
import java.util.TimeZone

/**
 * The notifications of the next [DAYS] days, worked out while her data is open (2026-11-12, * choice). Once the PIN is the key to her data, the background check cannot read it while the phone is
 * locked; it sends from this plan instead, sealed with the device key (PinVault.writePlan).
 *
 * Each entry is exactly what the background check would compute at that day and hour from the vault as it
 * is now: the same `analyze()`, the same `evaluateAllNotifications`, the cadence carried from one entry to
 * the next. What the plan cannot know: anything she logs later without opening the app (a widget tap still
 * waiting in its queue), so the daily-log reminder may come on a day she logged from the widget. If the
 * app is not opened for [DAYS] days, the plan runs out and nothing is sent until she opens it.
 */
object NotificationPlan {
    const val DAYS = 14

    @Serializable
    data class Payload(
        val id: String, val nativeId: Int, val channelId: String, val title: String, val body: String,
        val publicTitle: String, val publicBody: String, val isDiscreet: Boolean,
    ) {
        fun toPayload() = NotificationsAndWidgets.NotificationPayload(id, nativeId, channelId, title, body, publicTitle, publicBody, isDiscreet)

        companion object {
            fun of(p: NotificationsAndWidgets.NotificationPayload) =
                Payload(p.id, p.nativeId, p.channelId, p.title, p.body, p.publicTitle, p.publicBody, p.isDiscreet)
        }
    }

    @Serializable
    data class Entry(val date: String, val hour: Int, val payloads: List<Payload>, val cadenceAfter: NotifCadence)

    /** [firedCadence]: the cadence after the last entry sent, carried back into the vault at the next real unlock. */
    @Serializable
    data class Plan(val entries: List<Entry> = emptyList(), val firedCadence: NotifCadence? = null)

    data class BuildRequest(val state: VaultState, val fromDay: String, val quotes: List<String>, val zone: TimeZone = TimeZone.getDefault())

    /** The background check's evaluation, for one day and hour, against "today" as the caller has set it. */
    fun evaluate(state: VaultState, today: String, hour: Int, nowMillis: Long, fired: Set<String>, quotes: List<String>, cadence: NotifCadence)
        : NotificationsAndWidgets.FullNotificationEvaluationResult {
        val analysis = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days = state.days, trackingGoal = state.trackingGoal, cycleStage = state.cycleStage,
            perimenopauseFlag = state.perimenopauseFlag, postpartum = state.postpartum, pregnantSince = state.pregnantSince,
            contraceptionState = state.contraceptionState, contraceptionEvents = state.contraceptionEvents,
            menarcheApprox = state.profile?.menarcheApprox, pregnancyHistory = state.pregnancyHistory, intents = state.profile?.intents,
        ))
        return NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis = analysis, days = state.days, settings = state.notifSettings, todayIso = today, currentHour = hour,
            nowMillis = nowMillis, alreadyFiredTodayIds = fired, doctorVisits = state.doctorVisits,
            lastExportMillis = state.lastExportMillis,
            breastChecks = state.breastChecks,
            quotes = quotes, cadence = cadence,
            profileName = com.dashtan.nativeapp.ui.model.DataTabModel.profileName(state.backupPassthroughJson),
            bell = BellPush.Bell(FeedModel.centreCards(FeedModel.Centre(
                a = analysis, days = state.days, vault = state, isDecoy = false, today = today, nowMillis = nowMillis,
                localHour = hour, localDayOfMonth = today.substring(8, 10).toInt(), quotes = quotes)), state.notifRead),
        ))
    }

    fun build(req: BuildRequest): Plan {
        require(DateCore.isValidIsoDate(req.fromDay)) { "bad day ${req.fromDay}" }
        val hours = DashtanNotificationScheduler.alarmHours(req.state.notifSettings).toList().distinct().sorted()
        var cadence = req.state.notifCadence
        val entries = mutableListOf<Entry>()
        for (offset in 0 until DAYS) {
            val day = DateCore.addISO(req.fromDay, offset)
            DateCore.withToday(day) {
                val fired = mutableSetOf<String>()
                for (hour in hours) {
                    val eval = evaluate(req.state, day, hour, millisAt(day, hour, req.zone), fired, req.quotes, cadence)
                    cadence = eval.nextCadence
                    fired += eval.notifications.map { it.id }
                    entries += Entry(day, hour, eval.notifications.map(Payload::of), cadence)
                }
            }
        }
        return Plan(entries)
    }

    /** What is due when a check runs: today's entries at or before this hour (the dispatcher's de-dupe drops repeats). */
    fun due(plan: Plan, today: String, hour: Int): List<Entry> = plan.entries.filter { it.date == today && it.hour <= hour }

    /** Five past [hour] on [day], local, the time the alarm for it is set to. */
    fun millisAt(day: String, hour: Int, zone: TimeZone): Long {
        val (y, m, d) = day.split("-").map(String::toInt)
        return Calendar.getInstance(zone).apply { clear(); set(y, m - 1, d, hour, 5, 0) }.timeInMillis
    }

    private val json = Json { ignoreUnknownKeys = true }

    fun encode(plan: Plan): JsonObject = json.encodeToJsonElement(Plan.serializer(), plan).jsonObject

    fun decode(doc: JsonObject): Plan? = runCatching { json.decodeFromJsonElement(Plan.serializer(), doc) }.getOrNull()
}
