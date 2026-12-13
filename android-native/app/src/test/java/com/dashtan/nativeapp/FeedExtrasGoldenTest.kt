package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.FeedExtras
import com.dashtan.nativeapp.ui.model.FeedModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * The notification centre's extra cards against feedextras-golden.json
 * (scripts/native-parity-feedextras-golden.mjs): profileControls.js profileProposals per rich patient
 * and on a grid of threshold signals, and feed.js breastCheckFeedItem per patient.
 */
class FeedExtrasGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun bool(e: JsonElement?): Boolean = e!!.jsonPrimitive.booleanOrNull!!

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    private fun analyze(case: JsonObject): CycleEngine.AnalyzeResult {
        val input = case["input"]!!.jsonObject
        return CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days = PwaBackupCodec.sanitizeDays(case["days"]), trackingGoal = str(input["trackingGoal"]) ?: "track",
            cycleStage = decode<String>(input, "cycleStage"),
            perimenopauseFlag = decode<Boolean>(input, "perimenopauseFlag") ?: false,
            postpartum = decode<CycleEngine.PostpartumState>(input, "postpartum"),
            pregnantSince = decode<String>(input, "pregnantSince"),
            contraceptionState = decode<CycleEngine.ContraceptionState>(input, "contraceptionState"),
            contraceptionEvents = decode<CycleEngine.ContraceptionEvents>(input, "contraceptionEvents") ?: CycleEngine.ContraceptionEvents(),
            menarcheApprox = decode<String>(input, "menarcheApprox"),
            pregnancyHistory = decode<List<CycleEngine.PregnancyEpisode>>(input, "pregnancyHistory") ?: emptyList(),
            intents = decode<List<String>>(input, "intents"),
        ))
    }

    /** The golden's profile: null, or the keys profileProposals reads (a missing lifeStage reads as ""). */
    private fun profile(e: JsonElement?): CoercionSafeStore.UserProfile? = (e as? JsonObject)?.let {
        CoercionSafeStore.UserProfile(lifeStage = str(it["lifeStage"]) ?: "",
            intents = it["intents"]!!.jsonArray.map { x -> x.jsonPrimitive.content }, menarcheApprox = str(it["menarcheApprox"]),
            completedAt = str(it["completedAt"]), lastReviewedAt = str(it["lastReviewedAt"]))
    }

    private fun card(c: FeedModel.Card?): List<String?>? = c?.let { listOf(it.id, it.tone, it.icon, it.title, it.text, it.action, it.actionLabel) }
    private fun card(e: JsonElement?): List<String?>? = (e as? JsonObject)?.let {
        listOf("id", "tone", "icon", "title", "text", "action", "actionLabel").map { k -> str(it[k]) }
    }

    @Test fun profileProposalsMatchThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("feedextras-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        try {
            val analyses = mutableMapOf<String, CycleEngine.AnalyzeResult>()
            for (g in golden["patients"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val a = analyses.getOrPut(seed) { analyze(bySeed[seed]!!.jsonObject) }
                val got = FeedExtras.profileProposals(FeedExtras.ProposalRequest(profile(gc["profile"]), FeedExtras.Signals.of(a), today)).map(::card)
                val want = gc["cards"]!!.jsonArray.map(::card)
                if (got != want) failures += "patient $seed ${gc["profile"]}: got ${got.map { it?.first() }}, want ${want.map { it?.first() }}"
            }
            for (g in golden["signals"]!!.jsonArray) {
                val gc = g.jsonObject
                val a = gc["a"]!!.jsonObject
                val signals = FeedExtras.Signals(
                    pregnantSince = str(a["pregnantSince"]), postpartumSince = str(a["postpartumSince"]),
                    priorCycles = a["priorCycles"]!!.jsonPrimitive.intOrNull!!,
                    hasPremenstrualPattern = a["symptomPatterns"]!!.jsonArray.any { str(it.jsonObject["pattern"]) == "premenstrual" })
                val got = FeedExtras.profileProposals(FeedExtras.ProposalRequest(profile(gc["profile"]), signals, today)).map(::card)
                val want = gc["cards"]!!.jsonArray.map(::card)
                if (got != want) failures += "signals ${gc["profile"]} $a: got ${got.map { it?.first() }}, want ${want.map { it?.first() }}"
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.take(10).joinToString("\n"), failures.isEmpty())
    }

    @Test fun breastCheckCardMatchesThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("feedextras-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        var shown = 0
        try {
            val analyses = mutableMapOf<String, CycleEngine.AnalyzeResult>()
            for (g in golden["breast"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val a = analyses.getOrPut(seed) { analyze(bySeed[seed]!!.jsonObject) }
                val schedule = BreastCheckTwinAndImporters.breastCheckSchedule(BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
                    a.bleedEpisodes, a.predictionsSuspended, emptyList(), str(gc["since"]), today))
                val got = card(FeedExtras.breastCheckCard(FeedExtras.BreastCheckCardRequest(
                    schedule, enabled = bool(gc["enabled"]), adolescent = a.developmentallyNormal, isDecoy = bool(gc["isDecoy"]))))
                val want = card(gc["card"])
                if (listOf(schedule.state, schedule.mode, a.developmentallyNormal, got) != listOf(str(gc["state"]), str(gc["mode"]), bool(gc["adolescent"]), want)) {
                    failures += "breast $seed: got ${schedule.state}/${schedule.mode}/${got?.first()}, want ${str(gc["state"])}/${str(gc["mode"])}/${want?.first()}"
                }
                if (want != null) shown++
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.take(10).joinToString("\n"), failures.isEmpty())
        assertTrue("the golden must reach a shown card", shown > 0)
    }

    @Test fun centreShowsProposalsOutsideDecoyOnly() {
        // A patient whose engine sees a premenstrual pattern, with a profile that never asked for symptoms.
        val rich = fixture("analyze-rich-golden.json")
        val today = str(rich["today"])!!
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        try {
            val case = rich["cases"]!!.jsonArray.map { it.jsonObject }.first { c ->
                val a = analyze(c); a.hasData && a.symptomPatterns.any { it.pattern == "premenstrual" }
            }
            val a = analyze(case)
            val vault = CoercionSafeStore.VaultState(profile = CoercionSafeStore.UserProfile(lifeStage = "reproductive"))
            fun ids(isDecoy: Boolean) = FeedModel.centreCards(FeedModel.Centre(a = a, days = PwaBackupCodec.sanitizeDays(case["days"]),
                vault = vault, isDecoy = isDecoy, today = today, nowMillis = 0L, localHour = 12, localDayOfMonth = 1)).map { it.id }
            assertTrue(ids(false).toString(), "profileDriftSymptoms" in ids(false))
            assertTrue(ids(true).toString(), ids(true).none { it.startsWith("profile") })
        } finally { DateCore.setToday(prev) }
    }

    @Test fun everyProposalActionIsHandled() {
        // A proposal whose action the centre does not route would render a dead button (App.jsx's contract).
        for (action in FeedExtras.PROFILE_PROPOSAL_ACTIONS) assertEquals("settings", FeedModel.actionTab(action))
        assertEquals("breastcheck", FeedModel.actionTab("openBreastCheck"))
    }
}
