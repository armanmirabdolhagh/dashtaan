package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState

/**
 * «پروفایل من»'s writes (src/ProfileSettings.jsx setLifeStage / setIntents / setGoal, App.jsx onSetGoal,
 * profileControls.js endPregnancyPatch / withConceiveSince). Pure and unit-tested (ProfileEditModelTest);
 * Swift twin: Model/ProfileEditModel.swift.
 *
 * Replaces the native card that rebuilt the whole profile from three fields on every tap — dropping
 * conceiveSince and drspPromptSince, resetting completedAt — and switched the goal to «prevent» with
 * no warning. Every edit here keeps the rest of her profile and stamps lastReviewedAt, as the PWA does.
 * Callers must not call these under decoy: the display profile there is DECOY_PROFILE, and writing it
 * back would overwrite her real one.
 */
object ProfileEditModel {
    /** profileControls.js: a pregnancy shorter than this is cleared, not archived, unless ended explicitly. */
    const val PREGNANCY_ARCHIVE_MIN_DAYS = 7

    data class Result(val state: VaultState, val pingKey: String? = null)

    private fun profileOf(state: VaultState) = state.profile ?: UserProfile()

    /** The FAM gate: changing TO prevent must be confirmed first, with onboarding's reviewed warning. */
    fun needsPreventConfirm(current: String, next: String) = next == "prevent" && current != "prevent"

    fun setLifeStage(state: VaultState, next: String, today: String): Result {
        require(ForecastAndProfile.LIFE_STAGE_OPTIONS.any { it.id == next }) { "unknown life stage $next" }
        var s = state.copy(profile = profileOf(state).copy(lifeStage = next, lastReviewedAt = today), perimenopauseFlag = next == "perimenopause")
        // Leaving a recorded pregnancy for anything but postpartum is a non-delivery end: archived.
        s = if (state.pregnantSince != null && next != "pregnant" && next != "postpartum") endPregnancy(s, today, explicit = false)
            else s.copy(pregnantSince = if (next == "pregnant") today else null)
        if (next != "postpartum") s = s.copy(postpartum = state.postpartum?.copy(since = null, breastfeeding = false))
        if (next == "menarche") s = s.copy(cycleStage = "new")
        return Result(s)
    }

    /**
     * Ticking an intent that wants DRSP auto-starts it, exactly as onboarding does — but only ever ON,
     * and only for the adult stages intentWantsDrsp allows. (literacy → Wiki tab went with the tab, 2026-11-03.)
     */
    fun setIntents(state: VaultState, next: List<String>, today: String): Result {
        val p = profileOf(state)
        val autoStart = ForecastAndProfile.intentWantsDrsp(next, p.lifeStage) && state.drspEnabled != true
        var s = state.copy(profile = p.copy(intents = next, lastReviewedAt = today, drspPromptSince = if (autoStart) today else p.drspPromptSince))
        if (autoStart) s = s.copy(drspEnabled = true)
        return Result(s, if (autoStart) "profileSettings.intents.drspAutoStartPing" else null)
    }

    /** App.jsx onSetGoal: the goal, and conceiveSince kept in step (stamped on entering conceive, cleared on leaving). */
    fun setGoal(state: VaultState, goal: String, today: String): Result {
        require(goal in setOf("track", "prevent", "conceive")) { "unknown goal $goal" }
        val p = state.profile
        val profile = when {
            p == null -> null
            goal == "conceive" -> if (p.conceiveSince != null) p else p.copy(conceiveSince = today)
            else -> if (p.conceiveSince != null) p.copy(conceiveSince = null) else p
        }
        return Result(state.copy(trackingGoal = goal, profile = profile))
    }

    /** The «avoid» intent is a PRIORITY, not a mode: point at the goal control while the gap is real (§11.5). */
    fun showAvoidHint(intents: List<String>, trackingGoal: String) = "avoid" in intents && trackingGoal != "prevent"

    fun toggleIntent(intents: List<String>, id: String): List<String> = ForecastAndProfile.toggleIntent(intents, id)

    // ── Contraception (App.jsx onContraceptionSet / onContraceptionStop) ──────────────────────

    /** Every method the contraception card offers: the hormonal ones plus the copper IUD. */
    val CONTRACEPTION_METHOD_IDS = CycleEngine.HORMONAL_CONTRACEPTION_METHODS + "copperIud"

    /**
     * Tapping a method means "using / renewing this as of today". A DIFFERENT method, or the same one
     * after an explicit stop, is a new episode: the old one is archived to history, closed today if
     * she never stopped it. Tapping the method already running (an injectable re-dose) updates the
     * SAME episode — archiving there would flood history with episodes that never really ended.
     */
    fun setContraception(state: VaultState, method: String, today: String): VaultState {
        require(method in CONTRACEPTION_METHOD_IDS) { "unknown contraception method $method" }
        val cur = state.contraceptionState
        val curMethod = cur?.method
        val curSince = cur?.since
        val sameOngoingEpisode = curMethod == method && cur.stoppedAt == null
        // An episode with no start date is dropped by the sanitizer anyway; archiving it would only add noise.
        // A method set and replaced on the same day was a mis-tap, not an episode: not archived (2026-11-29).
        val closedAt = cur?.stoppedAt ?: today
        val history = if (curMethod != null && curSince != null && !sameOngoingEpisode && closedAt > curSince)
            cur.history + CycleEngine.ContraceptionEpoch(curMethod, curSince, closedAt) else cur?.history.orEmpty()
        return state.copy(contraceptionState = CycleEngine.ContraceptionState(method, today, null, history))
    }

    /** The separate, explicit «I stopped» action: the episode stays current, closed today, until a new one starts. */
    fun stopContraception(state: VaultState, today: String): VaultState {
        val cur = state.contraceptionState
        if (cur?.method == null) return state
        // Same-day stop = undo of a mis-tap (2026-11-29): clear the current method, keep history.
        if (cur.since == today && cur.stoppedAt == null)
            return state.copy(contraceptionState = CycleEngine.ContraceptionState(history = cur.history))
        return state.copy(contraceptionState = cur.copy(stoppedAt = today))
    }

    /**
     * Moving the running episode's start to [iso] (App.jsx onContraceptionSinceChange): null when refused,
     * by [ContraceptionDates.withSince]'s rule or under decoy. The refusal sits HERE, not only in the screen:
     * the decoy view never shows the method, so it must not be able to rewrite its dates.
     */
    fun setContraceptionSince(state: VaultState, iso: String, today: String, isDecoy: Boolean): VaultState? {
        if (isDecoy) return null
        return ContraceptionDates.withSince(state.contraceptionState, iso, today)?.let { state.copy(contraceptionState = it) }
    }

    /** The method shown as running (pressed), or null. */
    fun activeMethod(state: VaultState): String? = state.contraceptionState?.takeIf { it.stoppedAt == null }?.method

    /** ContraceptionControl's status line. copperIud says the opposite of the others: her own signs still count. */
    fun contraceptionStatusKey(state: VaultState): String = when (activeMethod(state)) {
        null -> "contraception.status.inactive"
        "injectable" -> "contraception.status.injectableActive"
        "copperIud" -> "contraception.status.copperIudActive"
        else -> "contraception.status.otherActive"
    }

    // ── Pregnancy and delivery (PostpartumSettings.jsx, App.jsx onPostpartumClear / onPregnancyEnd) ──

    /** «باردارم» on: pregnant from today, and any recorded delivery cleared (its history kept). */
    fun startPregnancy(state: VaultState, today: String): VaultState =
        state.copy(pregnantSince = today, postpartum = state.postpartum?.copy(since = null, breastfeeding = false))

    /** «باردارم» switched off: a short entry is cleared, a longer one archived (onPregnancyEnd(false)). */
    fun pregnancyOff(state: VaultState, today: String): VaultState = endPregnancyFromSettings(state, today, explicit = false)

    /** «بارداری‌ام تمام شد», confirmed: always archived (onPregnancyEnd(true)). */
    fun pregnancyEnded(state: VaultState, today: String): VaultState = endPregnancyFromSettings(state, today, explicit = true)

    /** A delivery date is the birth path: postpartum from that date, pregnancy cleared (not archived, as the PWA). */
    fun setDelivery(state: VaultState, date: String): VaultState {
        require(DateCore.isValidIsoDate(date)) { "invalid delivery date $date" }
        val pp = state.postpartum ?: CycleEngine.PostpartumState()
        return state.copy(postpartum = pp.copy(since = date), pregnantSince = null)
    }

    fun setBreastfeeding(state: VaultState, on: Boolean): VaultState {
        val pp = state.postpartum ?: return state
        return state.copy(postpartum = pp.copy(breastfeeding = on))
    }

    /** «حذف این تاریخ»: the date being cleared is archived first, so that pregnancy's gap stays excluded. */
    fun clearDelivery(state: VaultState): VaultState {
        val pp = state.postpartum ?: return state
        val history = pp.since?.let { pp.history + CycleEngine.PostpartumEpoch(it) } ?: pp.history
        return state.copy(postpartum = if (history.isEmpty()) null else CycleEngine.PostpartumState(null, false, history))
    }

    /** A profile still saying «باردار» moves to the neutral reproductive stage in the SAME write. */
    private fun endPregnancyFromSettings(state: VaultState, today: String, explicit: Boolean): VaultState {
        val s = endPregnancy(state, today, explicit)
        val p = s.profile
        return if (p?.lifeStage == "pregnant") s.copy(profile = p.copy(lifeStage = "reproductive", lastReviewedAt = today)) else s
    }

    private fun endPregnancy(s: VaultState, today: String, explicit: Boolean): VaultState {
        val since = s.pregnantSince ?: return s
        if (today < since || (!explicit && DateCore.diff(since, today) < PREGNANCY_ARCHIVE_MIN_DAYS)) return s.copy(pregnantSince = null)
        return s.copy(pregnantSince = null, pregnancyHistory = s.pregnancyHistory + CycleEngine.PregnancyEpisode(since, today))
    }
}
