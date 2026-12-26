package com.dashtan.nativeapp.notifications

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.FeedModel
import kotlinx.serialization.Serializable

/**
 * The bell's cards, announced on the phone (src/bellPush.js, 2026-12-23, the maintainers; the reasons are there). One notification
 * a day at most, hidden by `hideContent` like every other: a card is announced the day it appears, then on days 3 and 7
 * while unread; a tip once, under the switch it belongs to. Swift twin: BellPush.swift. Golden: bell-push-golden.json.
 */
object BellPush {
    private val ALERT_SEND_DAYS = listOf(0, 3, 7)
    private val FIRST_DAY_ONLY = listOf(0)
    private const val REARM_AFTER_DAYS = 7

    /** These return with every cycle in the same words, so a repeat tells her nothing new (the maintainers, 2026-12-24). They stay in the bell. */
    private val SEND_ONCE = setOf("preventWarning", "predictionPending", "missingData", "lowAdherence", "blood_color_period", "blood_color_spotting")

    /** The only tips sent to a girl in her first years: one explains what she sees, one answers cramps she logged. */
    private val TIPS_FOR_GIRLS = setOf("blood_color_period", "blood_color_spotting", "physical_friction")

    /** These have a notification of their own. */
    private val HAS_OWN_PUSH = setOf("periodAlert", "pmsAlert", "fertileAlert", "dailyLogAlert", "backupNudgeAlert", "doctorVisit", "daily_quote", "breastCheck")

    /** What the notification centre holds and what she has read there. */
    data class Bell(val cards: List<FeedModel.Card>, val read: Map<String, NotificationsAndWidgets.NotifReadEntry>)

    @Serializable
    data class CardState(val since: String, val last: String, val read: Boolean)

    data class Step(val due: List<FeedModel.Card>, val state: Map<String, CardState>)

    /** The switch a card follows, or null when it has none; a tip without one is never sent. No PMS: that switch sends its own. */
    private fun switchFor(c: FeedModel.Card, a: CycleEngine.AnalyzeResult, s: NotificationsAndWidgets.NotificationSettings): Boolean? = when (c.id) {
        "fertileUnconfirmed", "bbt_action" -> s.ovulation
        "blood_color_period", "blood_color_spotting" -> s.period
        "insomnia_nudge", "cognitive_load", "physical_friction" -> s.coOccurrence
        "phase" -> when (ForecastAndProfile.claimablePhase(a)) {
            "menstrual" -> s.period
            "follicular", "luteal" -> s.ovulation
            else -> null
        }
        else -> null
    }

    private fun isTip(c: FeedModel.Card) = c.tone == "plain"
    private fun sendDays(c: FeedModel.Card) = if (isTip(c) || c.id in SEND_ONCE) FIRST_DAY_ONLY else ALERT_SEND_DAYS

    /** With every reminder switch off she wants no notifications. */
    fun cardsToAnnounce(cards: List<FeedModel.Card>, a: CycleEngine.AnalyzeResult, s: NotificationsAndWidgets.NotificationSettings): List<FeedModel.Card> =
        if (!s.anyReminderOn) emptyList()
        else cards.filter { it.id !in HAS_OWN_PUSH && !(isTip(it) && a.developmentallyNormal && it.id !in TIPS_FOR_GIRLS) && (switchFor(it, a, s) ?: !isTip(it)) }

    /** A hash, not the title: this state sits beside a notification plan that opens without her PIN. */
    private fun hashOf(text: String): String = NotificationsAndWidgets.seededDailyHash(text).toString()

    /** A SEND_ONCE card goes by its id alone, so a new language does not make it new. */
    private fun cardHash(c: FeedModel.Card): String = hashOf(if (c.id in SEND_ONCE) c.id else "${c.id}|${c.title}")
    private val SEND_ONCE_HASHES = SEND_ONCE.map(::hashOf).toSet()

    private fun wasRead(c: FeedModel.Card, read: Map<String, NotificationsAndWidgets.NotifReadEntry>, since: String): Boolean =
        read.any { (key, e) -> key.drop(11) == c.id && e.title == c.title && DateCore.diff(key.take(10), since) < REARM_AFTER_DAYS }

    fun step(state: Map<String, CardState>, bell: Bell, today: String): Step {
        val next = state.filter { (hash, e) -> hash in SEND_ONCE_HASHES || DateCore.diff(e.last, today) in 0 until REARM_AFTER_DAYS }.toMutableMap()
        val due = mutableListOf<FeedModel.Card>()
        for (card in bell.cards) {
            val hash = cardHash(card)
            val since = next[hash]?.since ?: today
            val isRead = next[hash]?.read == true || wasRead(card, bell.read, since)
            next[hash] = CardState(since, today, isRead)
            if (DateCore.diff(since, today) in sendDays(card) && !isRead) due += card
        }
        return Step(due, next)
    }

    /** One card in its own words; several as a list of their titles, in the bell's order. */
    fun text(due: List<FeedModel.Card>): Pair<String, String> =
        due.singleOrNull()?.let { it.title to it.text } ?: (I18n.t("notif.hideContent.title") to due.joinToString("\n") { it.title })
}
