package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.SaveGate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The visit and test forms' save (DoctorPage.jsx / TestsPage.jsx `if (saving) return` and their catch). */
class SaveGateTest {
    @Test fun aSecondTapWhileSavingIsIgnored() = runBlocking {
        val states = mutableListOf<Boolean>()
        val gate = SaveGate { states += it }
        val release = CompletableDeferred<Unit>()
        var runs = 0
        val first = launch { gate.run({}) { runs++; release.await() } }
        yield() // the first save is now waiting on its write
        assertTrue(gate.busy)
        assertFalse(gate.run({}) { runs++ })
        release.complete(Unit); first.join()
        assertEquals(1, runs)
        assertFalse(gate.busy)
        assertEquals(listOf(true, false), states)
    }

    @Test fun aFailedSaveIsReportedAndTheFormCanSaveAgain() = runBlocking {
        val gate = SaveGate()
        var failed: Throwable? = null
        assertTrue(gate.run({ failed = it }) { throw java.io.IOException("disk full") })
        assertTrue(failed is java.io.IOException)
        assertFalse(gate.busy)
        var ran = false
        assertTrue(gate.run({}) { ran = true })
        assertTrue(ran)
    }
}
