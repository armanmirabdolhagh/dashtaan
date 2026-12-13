package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.SexEntry
import com.dashtan.nativeapp.ui.model.DayLog
import org.junit.Assert.assertEquals
import org.junit.Test

/** The fast log's sex control (components.jsx SexControl): the «happened» toggle, and protection that SETS. */
class FastLogSexTest {
    @Test fun happenedTogglesAndTurningItOffClearsProtection() {
        val on = DayLog.toggleHappened(DayEntry())
        assertEquals(SexEntry(happened = true, protection = null), on.sex)
        val protectedOn = DayLog.setProtection(on, "unprotected")
        assertEquals(SexEntry(happened = false, protection = null), DayLog.toggleHappened(protectedOn).sex)
    }

    // SexControl's setProt: a second tap keeps the choice (the day sheet's toggleProtection clears it).
    @Test fun protectionSetsRatherThanToggles() {
        val e = DayLog.setProtection(DayEntry(), "protected")
        assertEquals(SexEntry(happened = true, protection = "protected"), DayLog.setProtection(e, "protected").sex)
        assertEquals(SexEntry(happened = true, protection = null), DayLog.toggleProtection(e, "protected").sex)
    }
}
