package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.security.CoercionSafeStore
import kotlin.math.max

/**
 * The first-run profile builder: a port of src/profileControls.js's ONBOARDING_QUESTIONS,
 * questionsFor, nextQuestionId, derivedTrackingGoal, buildProfileWrites and seedDaysFromOnboarding,
 * plus App.jsx's onComplete (seed only an empty history). Pure, so the BRANCHING is tested against
 * the PWA's own output (test/fixtures/native-parity/onboarding-golden.json) rather than against a
 * re-implementation; the screens (ui/OnboardingScreen.kt) hold no branching of their own.
 */
object OnboardingFlow {
    /** Whether the contraception option [id] shows as ticked: only once she has answered (Onboarding.jsx starts at `undefined`). */
    fun contraceptionPicked(d: Draft, id: String?): Boolean = d.contraceptionAnswered && d.contraceptionMethod == id

    /** What the screens have collected so far (Onboarding.jsx's `draft`). */
    data class Draft(
        val lifeStage: String? = null,
        val menarcheApprox: String? = null,
        val intents: List<String> = emptyList(),
        val effort: String? = null,
        val contraceptionMethod: String? = null,
        /** False until she taps a contraception option: null above is also the answer «نه / ترجیح می‌دم نگم». */
        val contraceptionAnswered: Boolean = false,
        /** '' until she answers; ISO date otherwise. */
        val lastDate: String = "",
        /** «یادم نیست — بعداً ثبت می‌کنم» (2026-11-29): no date, nothing seeded, no period-length question. */
        val lastPeriodSkipped: Boolean = false,
        val periodLen: Int = 5,
        val cycleLen: Int = 28,
        /** "regular" | "irregular" | null ("I don't know"). */
        val cycleStage: String? = null,
        /** Screen state (2026-11-29): «نمی‌دونم» shows ticked only once she has tapped an answer. */
        val cycleLengthAnswered: Boolean = false,
        val postpartumSince: String? = null,
        val postpartumBreastfeeding: Boolean = false,
        val preventConfirmed: Boolean = false,
        /** The safety gate must be answered by a tap (2026-11-29): false until she picks a card. */
        val preventAnswered: Boolean = false,
    )

    private class Question(val id: String, val shouldAsk: (Draft) -> Boolean)

    // Order and predicates exactly as profileControls.js ONBOARDING_QUESTIONS; the reasoning for each
    // predicate is written there and is not repeated here.
    private val QUESTIONS = listOf(
        Question("lifeStage") { true },
        Question("menarcheMonth") { it.lifeStage == "menarche" },
        Question("postpartumDetails") { it.lifeStage == "postpartum" },
        Question("contraception") { it.lifeStage != "pregnant" },
        Question("lastPeriod") { it.lifeStage != "pregnant" && it.lifeStage != "postpartum" },
        Question("periodLength") { it.lifeStage != "pregnant" && it.lifeStage != "postpartum" && !it.lastPeriodSkipped },
        Question("cycleLength") { it.lifeStage != "pregnant" && it.lifeStage != "postpartum" && it.lifeStage != "menarche" },
        Question("intent") { it.lifeStage != "pregnant" },
        // MANDATORY when she ticks «نگرانم باردار بشم» (§11.5): must not be optimised away.
        Question("preventGate") { "avoid" in it.intents },
        Question("effort") { derivedTrackingGoal(it).let { g -> g == "prevent" || g == "conceive" } },
        Question("mrsOffer") { it.lifeStage == "perimenopause" },
    )

    /** The goal implied so far. The safety gate's "yes" wins over a conceive tick (the stricter one). */
    fun derivedTrackingGoal(d: Draft): String = when {
        d.preventConfirmed -> "prevent"
        "conceive" in d.intents -> "conceive"
        else -> "track"
    }

    /** The predicates on the draft exactly as it stands, stale answers included (onboardingFlow.js rawQuestionsFor). */
    private fun rawQuestionsFor(d: Draft): List<String> = QUESTIONS.filter { it.shouldAsk(d) }.map { it.id }

    /**
     * What each question's answer resets to when it is not on her path (onboardingFlow.js
     * UNASKED_ANSWER). lifeStage is always asked; mrsOffer writes nothing.
     */
    private val UNASKED_ANSWER: List<Pair<String, (Draft) -> Draft>> = listOf(
        "menarcheMonth" to { d -> d.copy(menarcheApprox = null) },
        "postpartumDetails" to { d -> d.copy(postpartumSince = null, postpartumBreastfeeding = false) },
        "contraception" to { d -> d.copy(contraceptionMethod = null, contraceptionAnswered = false) },
        "lastPeriod" to { d -> d.copy(lastDate = "", lastPeriodSkipped = false) },
        "periodLength" to { d -> d.copy(periodLen = 5) },
        "cycleLength" to { d -> d.copy(cycleStage = null, cycleLen = 28, cycleLengthAnswered = false) },
        "intent" to { d -> d.copy(intents = emptyList()) },
        "preventGate" to { d -> d.copy(preventConfirmed = false, preventAnswered = false) },
        "effort" to { d -> d.copy(effort = null) },
    )

    /**
     * Port of onboardingFlow.js answeredDraft (2026-11-29): every answer to a question she is no
     * longer asked, put back to its default. The screens keep stale answers so «برگرد» and forward
     * again restores them; nothing may save one (unticking «شناختن روزهای پرخطر» after confirming
     * the gate saved prevent mode; switching to «باردارم» saved the pill and a seeded period).
     * Repeated until nothing changes: clearing intents takes the gate off, which takes effort off.
     */
    fun answeredDraft(draft: Draft): Draft {
        var d = draft
        repeat(QUESTIONS.size + 1) {
            val asked = rawQuestionsFor(d)
            var next = d
            for ((id, reset) in UNASKED_ANSWER) if (id !in asked) next = reset(next)
            // An answer her screens never offered is stale too (onboardingFlow.js, 2026-11-29): a
            // menarche girl keeps neither a conceive/avoid tick nor a copper IUD from an adult answer.
            val offered = intentOptionsFor(next.lifeStage).map { it.id }.toSet()
            next = next.copy(intents = next.intents.filter { it in offered })
            val method = next.contraceptionMethod
            if (method != null && contraceptionOptionsFor(next.lifeStage).none { it.first == method }) {
                next = next.copy(contraceptionMethod = null, contraceptionAnswered = false)
            }
            if (rawQuestionsFor(next) == asked) return next
            d = next
        }
        return d
    }

    /**
     * onboardingFlow.js intentOptionsFor (2026-11-29): a menarche girl is not offered conceive or avoid
     * (no fertility emphasis for this cohort, no contraception surface unprompted). «پروفایل من» is unfiltered.
     */
    private val MENARCHE_HIDDEN_INTENTS = setOf("conceive", "avoid")
    fun intentOptionsFor(lifeStage: String?): List<ForecastAndProfile.OptionItem> =
        if (lifeStage == "menarche") ForecastAndProfile.INTENT_OPTIONS.filter { it.id !in MENARCHE_HIDDEN_INTENTS }
        else ForecastAndProfile.INTENT_OPTIONS

    /**
     * onboardingFlow.js contraceptionOptionsFor: (id, titleKey); null id = «نه / ترجیح می‌دم نگم». A
     * menarche girl is asked about hormonal MEDICATION and is not offered the copper IUD; same ids.
     */
    private val CONTRACEPTION_OPTIONS: List<Pair<String?, String>> = listOf(
        "shortActing" to "onboarding.contraceptionOption.shortActing",
        "larc" to "onboarding.contraceptionOption.larc",
        "injectable" to "onboarding.contraceptionOption.injectable",
        "copperIud" to "onboarding.contraceptionOption.copperIud",
        null to "onboarding.contraceptionOption.none",
    )
    private val MENARCHE_CONTRACEPTION_OPTIONS: List<Pair<String?, String>> = listOf(
        "shortActing" to "onboarding.contraceptionOption.shortActingMenarche",
        "larc" to "onboarding.contraceptionOption.larc",
        "injectable" to "onboarding.contraceptionOption.injectable",
        null to "onboarding.contraceptionOption.none",
    )
    fun contraceptionOptionsFor(lifeStage: String?): List<Pair<String?, String>> =
        if (lifeStage == "menarche") MENARCHE_CONTRACEPTION_OPTIONS else CONTRACEPTION_OPTIONS
    /** (titleKey, subKey) of the contraception question. */
    fun contraceptionCopyFor(lifeStage: String?): Pair<String, String> =
        if (lifeStage == "menarche") "onboarding.contraception.titleMenarche" to "onboarding.contraception.subMenarche"
        else "onboarding.contraception.title" to "onboarding.contraception.sub"

    /**
     * onboardingFlow.js intentSubKeyFor (2026-11-29): the DRSP-naming sub only where onboarding will
     * switch DRSP on (ForecastAndProfile.intentWantsDrsp); elsewhere the symptoms section moving up is
     * the one true effect.
     */
    fun intentSubKeyFor(id: String, lifeStage: String?): String =
        if ((id == "symptoms" || id == "patterns") && !ForecastAndProfile.intentWantsDrsp(listOf(id), lifeStage)) "intentOption.symptoms.subNoDrsp"
        else "intentOption.$id.sub"

    /** Computed on [answeredDraft], so a stale answer cannot put a question on her path either. */
    fun questionsFor(d: Draft): List<String> = rawQuestionsFor(answeredDraft(d))

    /** The next question's id, or null when there is nothing left to ask. */
    fun nextQuestionId(d: Draft, currentId: String): String? {
        val visible = questionsFor(d)
        val i = visible.indexOf(currentId)
        return if (i >= 0 && i + 1 < visible.size) visible[i + 1] else null
    }

    /** buildProfileWrites' result, in the PWA's own shape (the golden compares it field by field). */
    data class Writes(
        val profile: CoercionSafeStore.UserProfile,
        val trackingGoal: String,
        /** true or null — never false: re-answering onboarding must not revoke a DRSP form in use. */
        val drspEnabled: Boolean?,
        val cycleStage: String?,
        val perimenopauseFlag: Boolean,
        val pregnantSince: String?,
        val postpartumSince: String?,
        val postpartumBreastfeeding: Boolean,
        val contraceptionMethod: String?,
        val contraceptionSince: String?,
    )

    fun buildWrites(draft: Draft, today: String): Writes {
        val d = answeredDraft(draft)
        val trackingGoal = derivedTrackingGoal(d)
        val wantsDrsp = ForecastAndProfile.intentWantsDrsp(d.intents, d.lifeStage)
        val isPostpartum = d.lifeStage == "postpartum"
        return Writes(
            profile = CoercionSafeStore.UserProfile(
                lifeStage = d.lifeStage ?: "undisclosed",
                intents = d.intents,
                trackingGoal = trackingGoal,
                menarcheApprox = d.menarcheApprox,
                effort = d.effort ?: "minimal",
                version = 1,
                completedAt = today,
                lastReviewedAt = today,
                drspPromptSince = if (wantsDrsp) today else null,
                conceiveSince = if (trackingGoal == "conceive") today else null,
            ),
            trackingGoal = trackingGoal,
            drspEnabled = if (wantsDrsp) true else null,
            cycleStage = if (d.lifeStage == "menarche") "new" else d.cycleStage,
            perimenopauseFlag = d.lifeStage == "perimenopause",
            pregnantSince = if (d.lifeStage == "pregnant") today else null,
            postpartumSince = if (isPostpartum) d.postpartumSince else null,
            postpartumBreastfeeding = isPostpartum && d.postpartumBreastfeeding,
            contraceptionMethod = d.contraceptionMethod,
            contraceptionSince = d.contraceptionMethod?.let { today },
        )
    }

    /**
     * The seeded period: the start she dated and the length she gave, every day plain "medium" and
     * nothing she did not say (onboardingFlow.js, 2026-11-29: the invented heavy days fed
     * heavyFlowNote). The prior period, when she knows her cycle length, is whole. Never after today.
     */
    fun seedDays(draft: Draft, today: String): Map<String, DayEntry> {
        val d = answeredDraft(draft)
        if (d.lastDate.isEmpty()) return emptyMap()
        val len = max(1, d.periodLen)
        val seed = linkedMapOf<String, DayEntry>()
        fun addPeriod(start: String) {
            for (i in 0 until len) {
                val iso = DateCore.addISO(start, i)
                if (iso <= today && iso !in seed) seed[iso] = DayEntry(flow = "medium")
            }
        }
        addPeriod(d.lastDate)
        // A known prior start gives the engine one real interval instead of a cold start.
        if (d.cycleStage == "regular") addPeriod(DateCore.addISO(d.lastDate, -d.cycleLen))
        return seed
    }

    /** onboardingFlow.js welcomePingKey: «first prediction ready» only when a period was seeded. */
    fun welcomePingKey(draft: Draft, today: String, hadDays: Boolean): String = when {
        hadDays -> "app.ping.profileUpdated"
        seedDays(draft, today).isNotEmpty() -> "app.ping.profileWelcome"
        answeredDraft(draft).lifeStage.let { it == "pregnant" || it == "postpartum" } -> "app.ping.profileWelcomePlain"
        else -> "app.ping.profileWelcomeNoPeriod"
    }

    /** onboardingFlow.js HORMONAL_ONBOARDING_METHODS (= the engine's hormonal list; copper IUD is not on it). */
    val HORMONAL_ONBOARDING_METHODS = setOf("shortActing", "larc", "injectable")
    fun usesHormonalMethod(draft: Draft): Boolean = answeredDraft(draft).contraceptionMethod in HORMONAL_ONBOARDING_METHODS

    /**
     * App.jsx onComplete: the writes, plus the seeded period only when she has no history yet (a
     * re-run must not overwrite logged days). Histories the writes do not mention are kept.
     */
    fun applyTo(vault: CoercionSafeStore.VaultState, d: Draft, today: String): CoercionSafeStore.VaultState {
        val w = buildWrites(d, today)
        val now = System.currentTimeMillis()
        val days = if (vault.days.isEmpty()) seedDays(d, today).mapValues { it.value.copy(modifiedAt = now) } else vault.days
        val ppHistory = vault.postpartum?.history.orEmpty()
        val postpartum = when {
            w.postpartumSince != null -> CycleEngine.PostpartumState(w.postpartumSince, w.postpartumBreastfeeding, ppHistory)
            ppHistory.isNotEmpty() -> CycleEngine.PostpartumState(null, false, ppHistory)
            else -> null
        }
        val cHistory = vault.contraceptionState?.history.orEmpty()
        val contraception = when {
            w.contraceptionMethod != null -> CycleEngine.ContraceptionState(w.contraceptionMethod, w.contraceptionSince, null, cHistory)
            cHistory.isNotEmpty() -> CycleEngine.ContraceptionState(history = cHistory)
            else -> null
        }
        return vault.copy(
            days = days,
            profile = w.profile,
            trackingGoal = w.trackingGoal,
            cycleStage = w.cycleStage,
            perimenopauseFlag = w.perimenopauseFlag,
            drspEnabled = if (w.drspEnabled == true) true else vault.drspEnabled,
            pregnantSince = w.pregnantSince,
            postpartum = postpartum,
            contraceptionState = contraception,
        )
    }
}
