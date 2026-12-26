package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.BellPush
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.ui.model.FeedModel
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test
import java.io.File

/** The bell's push against the PWA (bell-push-golden.json) and its wiring into the daily evaluation. */
class BellPushTest {
    private val today = "2026-03-10"
    private val warning = FeedModel.Card("noPeriodAsk", "info", "help", "a card's own words", "text")

    private val allOff = NotificationsAndWidgets.NotificationSettings(period = false, doctorVisit = false, backupNudge = false, coOccurrence = false)

    /** A calm mid-cycle analysis: nothing else in the daily evaluation has anything to say. */
    private val analysis = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = emptyMap())).copy(hasData = true)

    private fun golden() = Json.parseToJsonElement(
        listOf("../../test/fixtures/native-parity/bell-push-golden.json", "../test/fixtures/native-parity/bell-push-golden.json")
            .map(::File).first { it.exists() }.readText()).jsonObject
    private fun str(e: JsonElement?) = e!!.jsonPrimitive.content
    private fun card(o: JsonObject) = FeedModel.Card(str(o["id"]), str(o["tone"]), "", str(o["title"]), str(o["text"]))
    private fun bool(e: JsonElement?) = e!!.jsonPrimitive.boolean

    @Test fun everyStepMatchesThePwa() {
        for (run in golden()["runs"]!!.jsonArray.map { it.jsonObject }) {
            var state = emptyMap<String, BellPush.CardState>()
            for (s in run["steps"]!!.jsonArray.map { it.jsonObject }) {
                val cards = s["cards"]!!.jsonArray.map { it.jsonObject }.map { card(it) }
                val read = s["read"]!!.jsonObject.mapValues { NotificationsAndWidgets.NotifReadEntry(title = str(it.value.jsonObject["title"])) }
                val got = BellPush.step(state, BellPush.Bell(cards, read), str(s["today"]))
                val want = s["state"]!!.jsonObject.mapValues { (_, v) -> v.jsonObject.let { BellPush.CardState(str(it["since"]), str(it["last"]), bool(it["read"])) } }
                assertEquals("${str(run["name"])} @ ${str(s["today"])}", s["due"]!!.jsonArray.map(::str) to want, got.due.map { it.id } to got.state)
                state = got.state
            }
        }
    }

    @Test fun tipsCardsWithTheirOwnSwitchAndASwitchedOffAppAreLeftOut() {
        val g = golden()
        val cards = g["cards"]!!.jsonArray.map { it.jsonObject }.map { card(it) }
        for (v in g["announce"]!!.jsonArray.map { it.jsonObject }) {
            val on = v["on"]!!.jsonArray.map(::str)
            val s = allOff.copy(period = "period" in on, pms = "pms" in on, ovulation = "ovulation" in on, coOccurrence = "coOccurrence" in on)
            val a = analysis.copy(phase = str(v["phase"]), developmentallyNormal = bool(v["developmentallyNormal"]))
            assertEquals("$v", v["ids"]!!.jsonArray.map(::str), BellPush.cardsToAnnounce(cards, a, s).map { it.id })
        }
    }

    private fun evaluate(s: NotificationsAndWidgets.NotificationSettings, bell: BellPush.Bell?) = NotificationsAndWidgets.evaluateAllNotifications(
        NotificationsAndWidgets.NotificationEvaluationRequest(analysis = analysis, settings = s, todayIso = today, bell = bell))

    @Test fun theWordsMatchThePwa() {
        I18n.setLocale("fa")
        for (v in golden()["texts"]!!.jsonArray.map { it.jsonObject })
            assertEquals(str(v["title"]) to str(v["body"]), BellPush.text(v["due"]!!.jsonArray.map { card(it.jsonObject) }))
    }

    @Test fun theCardsWordsAreSentOnlyWhenSheShowsContent() {
        val bell = BellPush.Bell(listOf(warning), emptyMap())
        fun ping(hide: Boolean) = evaluate(NotificationsAndWidgets.NotificationSettings(hideContent = hide), bell).notifications.single { it.id == "bell_cards" }
        assertEquals(warning.title to warning.text, ping(hide = false).let { it.title to it.body })
        assertFalse(ping(hide = true).toString().contains(warning.title))
    }

    @Test fun switchedOffOrWithoutABellNothingIsSent() {
        val bell = BellPush.Bell(listOf(warning), emptyMap())
        assertTrue(evaluate(allOff, bell).notifications.none { it.id == "bell_cards" })
        assertTrue(evaluate(NotificationsAndWidgets.NotificationSettings(), null).notifications.none { it.id == "bell_cards" })
    }
}
