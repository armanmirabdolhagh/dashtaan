package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.RelockPolicy
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** App.jsx: `lock?.enabled && hiddenAt.current && Date.now() - hiddenAt.current > 60000`. */
class RelockPolicyTest {
    @Test fun locksOnlyWithAPinAfterMoreThanAMinuteHidden() {
        val hidden = 1_000_000L
        assertTrue(RelockPolicy.shouldRelock(true, hidden, hidden + 60_001))
        assertFalse(RelockPolicy.shouldRelock(true, hidden, hidden + 60_000))
        assertFalse(RelockPolicy.shouldRelock(false, hidden, hidden + 600_000))
        assertFalse(RelockPolicy.shouldRelock(true, 0, hidden + 600_000))
    }

    @Test fun aClockThatRunsBackwardsLocksRatherThanNever() {
        val hidden = 1_000_000L
        assertTrue(RelockPolicy.shouldRelock(true, hidden, hidden - 3_600_000))
        assertTrue(RelockPolicy.shouldRelock(true, hidden, hidden - 1))
        assertFalse(RelockPolicy.shouldRelock(false, hidden, hidden - 3_600_000))
    }

    /**
     * The rule is only as good as the clock fed to it. The wall clock follows the phone's date
     * setting, so setting it back an hour would keep the gap under a minute forever. Source-reading
     * guard: the hide/show stamps in MainActivity come from elapsedRealtime.
     */
    @Test fun mainActivityStampsTheHideWithTheMonotonicClock() {
        val src = java.io.File("src/main/java/com/dashtan/nativeapp/ui/MainActivity.kt").readText()
        val hide = Regex("""Lifecycle\.Event\.ON_STOP -> hiddenAt = ([\w.]+)\(\)""").find(src)
        assertTrue("ON_STOP hide stamp not found", hide != null)
        assertTrue("hide stamp uses ${hide!!.groupValues[1]}", hide.groupValues[1].endsWith("SystemClock.elapsedRealtime"))
        val show = Regex("""val (\w+) = ([\w.]+)\(\)\s*\n\s*if \(com\.dashtan\.nativeapp\.ui\.model\.RelockPolicy\.shouldRelock\(hasPin, hiddenAt, (\w+)\)""").find(src)
        assertTrue("shouldRelock call site not found", show != null)
        assertTrue("show stamp uses ${show!!.groupValues[2]}", show.groupValues[2].endsWith("SystemClock.elapsedRealtime"))
        assertTrue("shouldRelock is not fed the show stamp", show.groupValues[1] == show.groupValues[3])
    }

    @Test fun locksAtOnceOnlyWhenAPinIsNewlySet() {
        assertTrue(RelockPolicy.locksOnPinSet(hadPin = false, hasPin = true))
        assertFalse(RelockPolicy.locksOnPinSet(hadPin = true, hasPin = true))   // already locked/unlocked: no change
        assertFalse(RelockPolicy.locksOnPinSet(hadPin = true, hasPin = false))  // turning the lock off
        assertFalse(RelockPolicy.locksOnPinSet(hadPin = false, hasPin = false))
    }
}
