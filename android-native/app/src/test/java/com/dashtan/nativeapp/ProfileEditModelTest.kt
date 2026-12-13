package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.ProfileEditModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** ProfileSettings.jsx / App.jsx onSetGoal as ProfileEditModel ports them. Swift twin: ProfileEditModelTests.swift. */
class ProfileEditModelTest {
    private val today = "2026-10-23"
    private val her = UserProfile(lifeStage = "reproductive", intents = listOf("bleeding"), completedAt = "2026-01-01",
        conceiveSince = null, drspPromptSince = null)

    @Test fun changingToPreventNeedsTheFamConfirmAndNothingElseDoes() {
        assertTrue(ProfileEditModel.needsPreventConfirm("track", "prevent"))
        assertTrue(ProfileEditModel.needsPreventConfirm("conceive", "prevent"))
        assertFalse(ProfileEditModel.needsPreventConfirm("prevent", "prevent"))
        assertFalse(ProfileEditModel.needsPreventConfirm("track", "conceive"))
    }

    @Test fun anEditKeepsTheRestOfHerProfile() {
        val s = VaultState(profile = her.copy(conceiveSince = "2026-05-01"), trackingGoal = "conceive")
        val p = ProfileEditModel.setLifeStage(s, "perimenopause", today).state.profile!!
        assertEquals("2026-01-01", p.completedAt)        // the old native card reset this to today
        assertEquals("2026-05-01", p.conceiveSince)      // ... and dropped this
        assertEquals(today, p.lastReviewedAt)
        assertEquals(listOf("bleeding"), p.intents)
    }

    @Test fun conceiveSinceIsStampedOnEnteringConceiveKeptOnResaveAndClearedOnLeaving() {
        val s = VaultState(profile = her)
        val c = ProfileEditModel.setGoal(s, "conceive", today).state
        assertEquals(today, c.profile!!.conceiveSince)
        assertEquals(today, ProfileEditModel.setGoal(c, "conceive", "2026-12-01").state.profile!!.conceiveSince)
        assertNull(ProfileEditModel.setGoal(c, "track", today).state.profile!!.conceiveSince)
    }

    @Test fun drspAutoStartsOnlyOnAndOnlyForAdultStages() {
        val s = VaultState(profile = her)
        val on = ProfileEditModel.setIntents(s, listOf("symptoms"), today)
        assertEquals(true, on.state.drspEnabled)
        assertEquals(today, on.state.profile!!.drspPromptSince)
        assertEquals("profileSettings.intents.drspAutoStartPing", on.pingKey)
        // Unticking never revokes it.
        assertEquals(true, ProfileEditModel.setIntents(on.state, emptyList(), today).state.drspEnabled)
        // A girl at menarche never has it switched on by a chip.
        val teen = VaultState(profile = her.copy(lifeStage = "menarche"))
        assertNull(ProfileEditModel.setIntents(teen, listOf("symptoms"), today).state.drspEnabled)
    }

    @Test fun literacyChangesNoTabsForAnyone() {
        // The wiki tab went 2026-11-03 (PWA profileControls.js INERT_INTENTS); literacy writes no tabs, a teen included.
        for (stage in listOf("menarche", her.lifeStage)) {
            val v = VaultState(profile = her.copy(lifeStage = stage))
            assertEquals(v.backupPassthroughJson, ProfileEditModel.setIntents(v, listOf("literacy"), today).state.backupPassthroughJson)
        }
    }

    @Test fun leavingAPregnancyArchivesItUnlessItWasUnderAWeek() {
        val long = VaultState(profile = her.copy(lifeStage = "pregnant"), pregnantSince = "2026-08-01")
        val ended = ProfileEditModel.setLifeStage(long, "reproductive", today).state
        assertNull(ended.pregnantSince)
        assertEquals(listOf(CycleEngine.PregnancyEpisode("2026-08-01", today)), ended.pregnancyHistory)
        val short = VaultState(profile = her.copy(lifeStage = "pregnant"), pregnantSince = "2026-10-20")
        assertTrue(ProfileEditModel.setLifeStage(short, "reproductive", today).state.pregnancyHistory.isEmpty())
        // Postpartum is a delivery, not an end: no archive entry, and (as in the PWA) pregnantSince is cleared.
        val delivered = ProfileEditModel.setLifeStage(long, "postpartum", today).state
        assertNull(delivered.pregnantSince)
        assertTrue(delivered.pregnancyHistory.isEmpty())
    }

    @Test fun lifeStageSideEffects() {
        val s = VaultState(profile = her, postpartum = CycleEngine.PostpartumState(since = "2026-01-01", breastfeeding = true))
        val peri = ProfileEditModel.setLifeStage(s, "perimenopause", today).state
        assertTrue(peri.perimenopauseFlag)
        assertNull(peri.postpartum!!.since)
        assertEquals("new", ProfileEditModel.setLifeStage(s, "menarche", today).state.cycleStage)
        assertEquals(today, ProfileEditModel.setLifeStage(s, "pregnant", today).state.pregnantSince)
    }

    @Test fun theAvoidHintShowsOnlyWhileTheGapIsReal() {
        assertTrue(ProfileEditModel.showAvoidHint(listOf("avoid"), "track"))
        assertFalse(ProfileEditModel.showAvoidHint(listOf("avoid"), "prevent"))
        assertFalse(ProfileEditModel.showAvoidHint(listOf("bleeding"), "track"))
    }

    // ── Contraception: App.jsx onContraceptionSet / onContraceptionStop ──

    @Test fun switchingMethodArchivesTheOldEpisodeClosedTodayWhenNeverStopped() {
        val s = VaultState(contraceptionState = CycleEngine.ContraceptionState("shortActing", "2026-01-10", null))
        val c = ProfileEditModel.setContraception(s, "copperIud", today).contraceptionState!!
        assertEquals(CycleEngine.ContraceptionState("copperIud", today, null,
            listOf(CycleEngine.ContraceptionEpoch("shortActing", "2026-01-10", today))), c)
    }

    @Test fun renewingTheRunningMethodUpdatesTheSameEpisodeWithoutArchiving() {
        val s = VaultState(contraceptionState = CycleEngine.ContraceptionState("injectable", "2026-07-01", null))
        val c = ProfileEditModel.setContraception(s, "injectable", today).contraceptionState!!
        assertEquals(today, c.since)
        assertTrue(c.history.isEmpty())
    }

    @Test fun restartingAfterAnExplicitStopIsANewEpisodeKeepingItsOwnStopDate() {
        val stopped = ProfileEditModel.stopContraception(
            VaultState(contraceptionState = CycleEngine.ContraceptionState("larc", "2025-03-01", null)), "2026-06-01")
        assertNull(ProfileEditModel.activeMethod(stopped))
        assertEquals("contraception.status.inactive", ProfileEditModel.contraceptionStatusKey(stopped))
        val c = ProfileEditModel.setContraception(stopped, "larc", today).contraceptionState!!
        assertEquals(listOf(CycleEngine.ContraceptionEpoch("larc", "2025-03-01", "2026-06-01")), c.history)
        assertEquals("larc", ProfileEditModel.activeMethod(VaultState(contraceptionState = c)))
    }

    // 2026-11-29: a method set and stopped (or replaced) on the same day was a mis-tap. Port of App.jsx.
    @Test fun aSameDayStopIsAnUndoThatKeepsHistory() {
        val past = listOf(CycleEngine.ContraceptionEpoch("larc", "2025-03-01", "2026-06-01"))
        val set = VaultState(contraceptionState = CycleEngine.ContraceptionState("injectable", today, null, past))
        val undone = ProfileEditModel.stopContraception(set, today).contraceptionState!!
        assertEquals(CycleEngine.ContraceptionState(history = past), undone)
        assertNull(ProfileEditModel.activeMethod(VaultState(contraceptionState = undone)))
    }

    @Test fun aMethodReplacedOnTheDayItWasSetIsNotArchived() {
        val s = VaultState(contraceptionState = CycleEngine.ContraceptionState("injectable", today, null))
        val c = ProfileEditModel.setContraception(s, "shortActing", today).contraceptionState!!
        assertTrue(c.history.isEmpty())
    }

    @Test fun stoppingWithNoMethodChangesNothingAndStatusFollowsTheMethod() {
        val none = VaultState()
        assertEquals(none, ProfileEditModel.stopContraception(none, today))
        fun key(m: String) = ProfileEditModel.contraceptionStatusKey(ProfileEditModel.setContraception(none, m, today))
        assertEquals("contraception.status.injectableActive", key("injectable"))
        assertEquals("contraception.status.copperIudActive", key("copperIud"))
        assertEquals("contraception.status.otherActive", key("shortActing"))
    }

    // ── Pregnancy and delivery: PostpartumSettings.jsx, onPostpartumClear, onPregnancyEnd ──

    @Test fun pregnancyOnClearsADeliveryButKeepsItsHistory() {
        val s = VaultState(postpartum = CycleEngine.PostpartumState("2025-01-01", true, listOf(CycleEngine.PostpartumEpoch("2022-02-02"))))
        val out = ProfileEditModel.startPregnancy(s, today)
        assertEquals(today, out.pregnantSince)
        assertEquals(CycleEngine.PostpartumState(null, false, listOf(CycleEngine.PostpartumEpoch("2022-02-02"))), out.postpartum)
    }

    @Test fun switchingPregnancyOffArchivesOnlyALongEntryButTheEndButtonAlwaysArchives() {
        val short = VaultState(pregnantSince = "2026-10-20", profile = her.copy(lifeStage = "pregnant"))
        val off = ProfileEditModel.pregnancyOff(short, today)
        assertNull(off.pregnantSince)
        assertTrue(off.pregnancyHistory.isEmpty())
        assertEquals("reproductive", off.profile!!.lifeStage)   // never left saying «باردار» with no pregnancy
        val ended = ProfileEditModel.pregnancyEnded(short, today)
        assertEquals(listOf(CycleEngine.PregnancyEpisode("2026-10-20", today)), ended.pregnancyHistory)
        val long = ProfileEditModel.pregnancyOff(short.copy(pregnantSince = "2026-08-01"), today)
        assertEquals(listOf(CycleEngine.PregnancyEpisode("2026-08-01", today)), long.pregnancyHistory)
    }

    @Test fun aDeliveryDateEndsPregnancyAndClearingItArchivesTheDate() {
        val d = ProfileEditModel.setDelivery(VaultState(pregnantSince = "2026-01-01"), "2026-10-01")
        assertNull(d.pregnantSince)
        assertEquals("2026-10-01", d.postpartum!!.since)
        assertTrue(ProfileEditModel.setBreastfeeding(d, true).postpartum!!.breastfeeding)
        val cleared = ProfileEditModel.clearDelivery(ProfileEditModel.setBreastfeeding(d, true))
        assertEquals(CycleEngine.PostpartumState(null, false, listOf(CycleEngine.PostpartumEpoch("2026-10-01"))), cleared.postpartum)
        assertNull(ProfileEditModel.clearDelivery(VaultState(postpartum = CycleEngine.PostpartumState())).postpartum)
    }
}
