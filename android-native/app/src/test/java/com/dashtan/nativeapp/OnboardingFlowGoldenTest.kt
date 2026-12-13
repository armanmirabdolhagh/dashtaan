package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.OnboardingFlow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Replays test/fixtures/native-parity/onboarding-golden.json (written by the PWA's own
 * profileControls.js, scripts/native-parity-onboarding-golden.mjs) through OnboardingFlow: the
 * questions asked and their order, every next-question step, the derived goal, buildProfileWrites
 * and the seeded first period. Swift twin: OnboardingFlowGoldenTests.swift.
 */
class OnboardingFlowGoldenTest {
    private val golden: JsonObject by lazy {
        val f = listOf("../../test/fixtures/native-parity/onboarding-golden.json", "../test/fixtures/native-parity/onboarding-golden.json")
            .map(::File).first { it.exists() }
        Json.parseToJsonElement(f.readText()).jsonObject
    }

    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun strs(e: JsonElement?): List<String> = (e as? JsonArray)?.map { str(it)!! }.orEmpty()

    private fun draftOf(o: JsonObject) = OnboardingFlow.Draft(
        lifeStage = str(o["lifeStage"]),
        menarcheApprox = str(o["menarcheApprox"]),
        intents = strs(o["intents"]),
        effort = str(o["effort"]),
        contraceptionMethod = str(o["contraceptionMethod"]),
        lastDate = str(o["lastDate"]) ?: "",
        lastPeriodSkipped = (o["lastPeriodSkipped"] as? JsonPrimitive)?.booleanOrNull ?: false,
        periodLen = (o["periodLen"] as JsonPrimitive).intOrNull!!,
        cycleLen = (o["cycleLen"] as JsonPrimitive).intOrNull!!,
        cycleStage = str(o["cycleStage"]),
        postpartumSince = str(o["postpartumSince"]),
        postpartumBreastfeeding = (o["postpartumBreastfeeding"] as JsonPrimitive).booleanOrNull!!,
        preventConfirmed = (o["preventConfirmed"] as JsonPrimitive).booleanOrNull!!,
    )

    @Test fun everyCaseMatchesThePwa() {
        val today = str(golden["today"])!!
        val cases = golden["cases"]!!.jsonArray
        assertTrue("golden has cases", cases.size >= 40)
        val failures = mutableListOf<String>()
        cases.forEachIndexed { n, c ->
            val case = c.jsonObject
            val d = draftOf(case["draft"]!!.jsonObject)
            fun check(what: String, want: Any?, got: Any?) { if (want != got) failures += "#$n ${d.lifeStage} ${d.intents} $what: want $want, got $got" }

            check("questions", strs(case["questions"]), OnboardingFlow.questionsFor(d))
            case["next"]!!.jsonObject.forEach { (id, next) -> check("next($id)", str(next), OnboardingFlow.nextQuestionId(d, id)) }
            check("trackingGoal", str(case["trackingGoal"]), OnboardingFlow.derivedTrackingGoal(d))

            val w = case["writes"]!!.jsonObject
            val p = w["profile"]!!.jsonObject
            val got = OnboardingFlow.buildWrites(d, today)
            check("profile.lifeStage", str(p["lifeStage"]), got.profile.lifeStage)
            check("profile.menarcheApprox", str(p["menarcheApprox"]), got.profile.menarcheApprox)
            check("profile.intents", strs(p["intents"]), got.profile.intents)
            check("profile.effort", str(p["effort"]), got.profile.effort)
            check("profile.completedAt", str(p["completedAt"]), got.profile.completedAt)
            check("profile.lastReviewedAt", str(p["lastReviewedAt"]), got.profile.lastReviewedAt)
            check("profile.drspPromptSince", str(p["drspPromptSince"]), got.profile.drspPromptSince)
            check("profile.conceiveSince", str(p["conceiveSince"]), got.profile.conceiveSince)
            check("trackingGoal(writes)", str(w["trackingGoal"]), got.trackingGoal)
            // ABSENT in the PWA's writes means "leave the device's value alone"; it is never false.
            check("drspEnabled", (w["drspEnabled"] as? JsonPrimitive)?.booleanOrNull, got.drspEnabled)
            check("cycleStage", str(w["cycleStage"]), got.cycleStage)
            check("perimenopauseFlag", (w["perimenopauseFlag"] as JsonPrimitive).booleanOrNull, got.perimenopauseFlag)
            check("pregnantSince", str(w["pregnantSince"]), got.pregnantSince)
            check("postpartumSince", str(w["postpartumSince"]), got.postpartumSince)
            check("postpartumBreastfeeding", (w["postpartumBreastfeeding"] as JsonPrimitive).booleanOrNull, got.postpartumBreastfeeding)
            val contra = w["contraception"] as? JsonObject
            check("contraception.method", contra?.let { str(it["method"]) }, got.contraceptionMethod)
            check("contraception.since", contra?.let { str(it["since"]) }, got.contraceptionSince)
            check("enabledTabs (none since the wiki tab went, 2026-11-03)", null, (w["enabledTabs"] as? JsonArray)?.let { strs(it) })

            val seed = case["seedFlows"]!!.jsonObject.mapValues { str(it.value) }
            check("seed", seed, OnboardingFlow.seedDays(d, today).mapValues { it.value.flow }.toSortedMap())
        }
        assertTrue(failures.take(20).joinToString("\n"), failures.isEmpty())
    }

    @Test fun reRunningOnboardingNeverOverwritesLoggedDaysOrRevokesDrsp() {
        val vault = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(
            days = mapOf("2026-10-02" to com.dashtan.nativeapp.engine.CycleEngine.DayEntry(flow = "heavy")),
            drspEnabled = true,
        )
        val d = OnboardingFlow.Draft(lifeStage = "reproductive", lastDate = "2026-10-10", periodLen = 4)
        val out = OnboardingFlow.applyTo(vault, d, "2026-10-23")
        assertEquals(vault.days, out.days)
        assertEquals(true, out.drspEnabled)
    }

    @Test fun aFirstRunSeedsHerLastPeriod() {
        val d = OnboardingFlow.Draft(lifeStage = "reproductive", lastDate = "2026-10-10", periodLen = 4)
        val out = OnboardingFlow.applyTo(com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(), d, "2026-10-23")
        assertEquals(listOf("2026-10-10", "2026-10-11", "2026-10-12", "2026-10-13"), out.days.keys.sorted())
        assertEquals("reproductive", out.profile?.lifeStage)
    }
}
