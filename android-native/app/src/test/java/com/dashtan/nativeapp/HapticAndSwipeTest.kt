package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.PbacEntry
import com.dashtan.nativeapp.ui.model.HapticRule
import com.dashtan.nativeapp.ui.model.SwipeStep
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** G1–G3 of the Android parity audit (2026-12-04): SwipeArea.jsx's rule and the PWA's `haptic(ms)` calls. */
class HapticAndSwipeTest {
    @Test fun inRtlARightwardDragIsNextInLtrALeftwardOne() {
        assertEquals(SwipeStep.NEXT, SwipeStep.decide(80f, 0f, rtl = true))
        assertEquals(SwipeStep.PREV, SwipeStep.decide(-80f, 0f, rtl = true))
        assertEquals(SwipeStep.NEXT, SwipeStep.decide(-80f, 0f, rtl = false))
        assertEquals(SwipeStep.PREV, SwipeStep.decide(80f, 0f, rtl = false))
    }

    @Test fun aShortDragOrOneMoreDownThanAcrossIsNoStep() {
        assertNull(SwipeStep.decide(47f, 0f, rtl = true))
        assertEquals(SwipeStep.NEXT, SwipeStep.decide(48f, 0f, rtl = true))
        assertNull(SwipeStep.decide(90f, 90f, rtl = true))
        assertNull(SwipeStep.decide(90f, -120f, rtl = false))
    }

    @Test fun theContentFollowsOnlyAnAcrossDragAndAtMostItsCap() {
        assertEquals(0f, SwipeStep.follow(30f, 40f, 300f))
        assertEquals(60f, SwipeStep.follow(60f, 10f, 300f))
        assertEquals(135f, SwipeStep.follow(400f, 0f, 300f))
        assertEquals(-135f, SwipeStep.follow(-400f, 0f, 300f))
    }

    @Test fun aDayWritePulsesAsToggleDayDoes() {
        assertEquals(18, HapticRule.forDayWrite(null, DayEntry(flow = "light")))
        assertEquals(18, HapticRule.forDayWrite(DayEntry(flow = "light"), DayEntry(flow = "heavy")))
        assertEquals(8, HapticRule.forDayWrite(DayEntry(flow = "light"), null))
        assertEquals(8, HapticRule.forDayWrite(null, DayEntry(energy = 3)))
        assertEquals(8, HapticRule.forDayWrite(null, DayEntry(symptoms = listOf("cramps"))))
        assertEquals(8, HapticRule.forDayWrite(null, DayEntry(sympLevels = mapOf("cramps" to 2))))
        assertEquals(6, HapticRule.forDayWrite(null, DayEntry(pbac = PbacEntry(flooding = 1))))
        // Nothing for what the PWA does not pulse: a BBT typed digit by digit, a note, and no change at all.
        assertNull(HapticRule.forDayWrite(null, DayEntry(bbt = 36.5)))
        assertNull(HapticRule.forDayWrite(DayEntry(bbt = 36.5), DayEntry(bbt = 36.6)))
        assertNull(HapticRule.forDayWrite(DayEntry(), DayEntry(notes = "x")))
        assertNull(HapticRule.forDayWrite(null, null))
    }

    @Test fun aDurationMapsToATickATapOrAConfirm() {
        assertEquals(HapticRule.Feel.TICK, HapticRule.feel(6))
        assertEquals(HapticRule.Feel.TICK, HapticRule.feel(8))
        assertEquals(HapticRule.Feel.TAP, HapticRule.feel(10))
        assertEquals(HapticRule.Feel.TAP, HapticRule.feel(12))
        assertEquals(HapticRule.Feel.CONFIRM, HapticRule.feel(18))
        assertEquals(HapticRule.Feel.CONFIRM, HapticRule.feel(24))
    }
}
