package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters as BCI
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/**
 * The Calendar's «پیشنهادهای امروز» (DailyHabit.jsx + digital-twin.js getTodayActions + twin-storage.js):
 * three small things she can do today, picked from her phase, energy, symptoms, life stage and what she
 * has done before. The twin state lives where the PWA backup keeps it (`twin` in the passthrough JSON),
 * so a backup carries her history both ways. Golden-tested against getTodayActions (habits-golden.json).
 * Under decoy the card is absent and the state is never read. Swift twin: HabitModel.swift.
 */
object HabitModel {
    /** twin-storage.js: the five priorities, in the order getTodayActions sorts ties by. */
    private val PRIORITY_CATEGORIES = listOf("sleep", "movement", "nutrition", "stress", "cycle")
    private const val MAX_HISTORY = 90
    private const val TWIN = "twin"

    /** One row on the card: the action, and whether she has ticked it today. */
    data class Row(val id: String, val titleKey: String, val descKey: String, val category: String, val done: Boolean)

    data class Request(
        val a: CycleEngine.AnalyzeResult,
        val days: Map<String, CycleEngine.DayEntry>,
        val today: String,
        val hour: Int?,
        val passthroughJson: String?,
        val catalog: Catalog,
    )

    private fun JsonElement?.obj(): JsonObject? = this as? JsonObject
    private fun JsonElement?.arr(): List<JsonElement> = (this as? JsonArray).orEmpty()
    private fun JsonElement?.str(): String? = (this as? JsonPrimitive)?.takeIf { it.isString }?.content
    private fun JsonElement?.num(): Double? = (this as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
    private fun JsonElement?.isTrue(): Boolean = (this as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull == true

    /** twin-storage.js sanitizeTwinState, for the fields the card reads. */
    fun twin(passthroughJson: String?): BCI.TwinState {
        val raw = Passthrough.get(passthroughJson, TWIN).obj() ?: JsonObject(emptyMap())
        val history = raw["actionHistory"].arr().mapNotNull { e ->
            val o = e.obj() ?: return@mapNotNull null
            val date = o["date"].str() ?: return@mapNotNull null
            if (o["actions"] !is JsonArray) return@mapNotNull null
            BCI.TwinDayHistory(date, o["actions"].arr().mapNotNull { x ->
                val ao = x.obj() ?: return@mapNotNull null
                val id = ao["id"].str() ?: return@mapNotNull null
                val hour = ao["hour"].num()?.takeIf { it == Math.floor(it) && it in 0.0..23.0 }?.toInt()
                BCI.TwinActionLog(id, ao["completed"].isTrue(), hour)
            })
        }.takeLast(MAX_HISTORY)
        val prio = raw["priorities"].obj()
        val priorities = PRIORITY_CATEGORIES.associateWith { k -> prio?.get(k).num()?.takeIf { it in 1.0..5.0 }?.toInt() }
        return BCI.TwinState(priorities, history, false /* rest mode retired 2026-11-19 */, raw["advancedPoolEnabled"].isTrue())
    }

    /** digital-twin.js getTodayActions: up to three actions, in the order the card shows them. */
    fun todayActions(req: Request): List<Catalog.DailyAction> {
        val catalog = req.catalog.dailyActions
        val twin = twin(req.passthroughJson)
        val a = req.a
        val days = req.days
        val today = req.today
        val yesterday = DateCore.addISO(today, -1)
        val current = withAnticipatedSymptoms(a, days[today]?.symptoms?.takeIf { it.isNotEmpty() } ?: days[yesterday]?.symptoms.orEmpty())
        val energy = days[today]?.energy ?: days[yesterday]?.energy ?: 3
        // Highest importance first; sortedByDescending is stable, so twin-storage's key order stays between equals.
        val priorities = PRIORITY_CATEGORIES.mapNotNull { k -> twin.priorities[k]?.let { k to it } }.sortedByDescending { it.second }.map { it.first }
        val recent = (1..3).flatMap { i -> twin.actionHistory.firstOrNull { it.date == DateCore.addISO(today, -i) }?.actions?.map { it.id }.orEmpty() }
        val audiences = buildList {
            if (a.pregnantActive) add("pregnant")
            if (a.postpartumActive) add("postpartum")
            if (a.breastfeeding) add("breastfeeding")
            if (a.developmentallyNormal) add("adolescent")
            if (BCI.painLoggedRecently(days, today)) add("inPain")
            if (BCI.weaknessLoggedRecently(days, today)) add("weak")
        }
        val picked = BCI.selectDailyActions(
            catalog = catalog.map { it.spec() }, phase = normalizePhase(ForecastAndProfile.claimablePhase(a)), energy = energy,
            priorities = priorities, today = today, actionHistory = recent, graceModeActive = twin.graceModeActive,
            currentSymptoms = current, recentSymptoms = BCI.recentSymptomIds(days, today),
            advancedPoolEnabled = twin.advancedPoolEnabled, habitWeights = BCI.computeHabitWeights(twin.actionHistory),
            hourWeights = BCI.computeHourAffinity(twin.actionHistory, req.hour), restrictedAudiences = audiences,
        )
        val byId = catalog.associateBy { it.id }
        return picked.mapNotNull { byId[it.id] }
    }

    /** The card's rows, with today's ticks from the twin history. */
    fun rows(req: Request): List<Row> {
        val done = twin(req.passthroughJson).actionHistory.firstOrNull { it.date == req.today }?.actions?.filter { it.completed }?.map { it.id }.orEmpty().toSet()
        return todayActions(req).map { Row(it.id, it.titleKey, it.descKey, it.category, it.id in done) }
    }

    data class Toggle(val id: String, val shown: List<String>, val today: String, val hour: Int)

    /**
     * DailyHabit.jsx toggleAction: today's entry records every action SHOWN, ticked or not (the habit
     * weights learn from what was offered and left), with the hour on the ticked ones only. Every other
     * twin field is kept exactly as it came; the history keeps its last 90 days.
     */
    fun withToggled(passthroughJson: String?, t: Toggle): String {
        val raw = Passthrough.get(passthroughJson, TWIN).obj() ?: JsonObject(emptyMap())
        val history = raw["actionHistory"].arr().toMutableList()
        val index = history.indexOfFirst { it.obj()?.get("date").str() == t.today }
        val done = history.getOrNull(index).obj()?.get("actions").arr()
            .mapNotNull { x -> x.obj()?.takeIf { it["completed"].isTrue() }?.get("id").str() }.toMutableSet()
        if (!done.remove(t.id)) done += t.id
        val actions = JsonArray(t.shown.map { id ->
            JsonObject(buildMap {
                put("id", JsonPrimitive(id)); put("completed", JsonPrimitive(id in done))
                if (id in done) put("hour", JsonPrimitive(t.hour))
            })
        })
        val entry = JsonObject(mapOf("date" to JsonPrimitive(t.today), "actions" to actions))
        if (index >= 0) history[index] = entry else history += entry
        return Passthrough.with(passthroughJson, TWIN, JsonObject(raw + ("actionHistory" to JsonArray(history.takeLast(MAX_HISTORY)))))
    }

    /** digital-twin.js normalizePhase: unknown or absent → follicular; pms → luteal. */
    internal fun normalizePhase(phase: String?): String = when (phase) {
        "pms" -> "luteal"
        "menstrual", "follicular", "ovulation", "luteal" -> phase
        else -> "follicular"
    }

    /** digital-twin.js withAnticipatedSymptoms: in her PMS window, the symptom her own history predicts counts as present. */
    internal fun withAnticipatedSymptoms(a: CycleEngine.AnalyzeResult, current: List<String>): List<String> {
        if (ForecastAndProfile.claimablePhase(a) != "pms") return current
        val id = NotificationsAndWidgets.personalizedPhaseSymptom(a) ?: return current
        return if (id in current) current else current + id
    }
}
