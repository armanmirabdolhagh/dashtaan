package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.MotionSpec
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * G4–G8 of the Android parity audit (2026-12-04): the PWA's small motions, and the rule that every one of them
 * stops under reduced motion (index.css's global `prefers-reduced-motion` block). iOS twin: `MotionTests.swift`.
 */
class MotionTest {
    @Test fun equaliserFollowsEqBounce() {
        assertEquals(0.4, MotionSpec.eqScale(0.0, 0.0), 1e-9)
        assertEquals(1.0, MotionSpec.eqScale(0.5, 0.0), 1e-9)
        assertEquals(0.4, MotionSpec.eqScale(1.0, 0.0), 1e-9)
        assertEquals(1.0, MotionSpec.eqScale(0.7, 0.2), 1e-9)
        for (i in 0 until 200) {
            val v = MotionSpec.eqScale(i * 0.037, 0.4)
            assertTrue(v in 0.4 - 1e-9..1.0 + 1e-9)
        }
        // Control: the bars are out of step with each other.
        assertNotEquals(MotionSpec.eqScale(0.2, 0.0), MotionSpec.eqScale(0.2, 0.2), 1e-9)
    }

    /** `.ambient-eq` spans: 10, 14, 8 px with delays 0, .2, .4 s (index.css nth-child 2 and 3). */
    @Test fun equaliserBarsMatchThePwa() {
        assertEquals(listOf(10 to 0.0, 14 to 0.2, 8 to 0.4), MotionSpec.EQ_BARS)
    }

    /** Every file under ui/ that animates also asks reducedMotion(); Motion.kt is where it is defined. */
    @Test fun everyAnimationAsksReducedMotion() {
        val ui = File("src/main/java/com/dashtan/nativeapp/ui")
        val files = ui.walkTopDown().filter { it.extension == "kt" }.toList()
        assertTrue("found the ui sources", files.size > 20)
        val animates = listOf("animate", "AnimatedVisibility", "Animatable(", "rememberInfiniteTransition", "tween(")
        val offenders = files.filter { f ->
            val s = f.readText()
            animates.any { s.contains(it) } && !s.contains("reducedMotion()")
        }.map { it.name }
        assertEquals("animates without asking reducedMotion(): $offenders", emptyList<String>(), offenders)
    }
}
