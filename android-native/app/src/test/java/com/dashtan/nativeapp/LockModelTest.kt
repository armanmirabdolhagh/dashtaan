package com.dashtan.nativeapp

import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.PinVerifyOutcome
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.LockModel
import com.dashtan.nativeapp.ui.model.LockModel.Outcome
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** src/LockSettings.jsx's rules as LockModel ports them. Swift twin: LockModelTests.swift. */
class LockModelTest {
    private val fast = 1_000 // the rules, not the cost: 600k rounds are pinned by the security tests

    private fun done(o: Outcome) = (o as Outcome.Done).state
    private fun refused(o: Outcome) = (o as Outcome.Refused).pingKey
    private fun locked(pin: String = "1234") = done(LockModel.enable(VaultState(), pin, pin, fast))

    @Test fun persianDigitsAreConvertedNotDropped() {
        assertEquals("1234", LockModel.normalizePin("۱۲۳۴"))
        assertEquals("5678", LockModel.normalizePin("٥٦٧٨"))
        assertEquals("123456789012", LockModel.normalizePin("12a3456789012345"))
    }

    @Test fun enablingNeedsFourDigitsTwiceAndThenUnlocksWithThem() {
        assertEquals("lockSettings.ping.pinTooShort", refused(LockModel.enable(VaultState(), "123", "123", fast)))
        assertEquals("lockSettings.ping.pinMismatch", refused(LockModel.enable(VaultState(), "1234", "1235", fast)))
        val s = locked()
        assertTrue(LockModel.isLockOn(s))
        assertEquals(PinVerifyOutcome.RealUnlock, CoercionSafeStore.verifyPin("1234", s, fast))
        assertEquals(PinVerifyOutcome.InvalidPin, CoercionSafeStore.verifyPin("9999", s, fast))
    }

    @Test fun turningOffNeedsTheCurrentPinAndTakesTheDecoyWithIt() {
        val s = done(LockModel.setDecoy(locked(), "5555", "5555", fast))
        assertEquals("lockSettings.ping.wrongCurrentPin", refused(LockModel.disable(s, "0000", fast)))
        assertEquals("lockSettings.ping.wrongCurrentPin", refused(LockModel.disable(s, "", fast)))
        val off = done(LockModel.disable(s, "1234", fast))
        assertFalse(LockModel.isLockOn(off))
        assertNull(off.decoyHash); assertNull(off.decoySalt)
    }

    @Test fun aDecoyEqualToTheRealPinIsRefusedBecauseItWouldOpenTheRealData() {
        assertEquals("lockSettings.decoy.pingSameAsMain", refused(LockModel.setDecoy(locked(), "1234", "1234", fast)))
    }

    @Test fun theDecoyPinOpensDecoyAndTheRealOneStillOpensReal() {
        val s = done(LockModel.setDecoy(locked(), "5555", "5555", fast))
        assertEquals(PinVerifyOutcome.DecoyUnlock, CoercionSafeStore.verifyPin("5555", s, fast))
        assertEquals(PinVerifyOutcome.RealUnlock, CoercionSafeStore.verifyPin("1234", s, fast))
        val removed = LockModel.removeDecoy(s).state
        assertEquals(PinVerifyOutcome.InvalidPin, CoercionSafeStore.verifyPin("5555", removed, fast))
        assertEquals(PinVerifyOutcome.RealUnlock, CoercionSafeStore.verifyPin("1234", removed, fast))
    }

    @Test fun decoyPinLengthIsBounded() {
        assertEquals("lockSettings.ping.pinTooShort", refused(LockModel.setDecoy(locked(), "12", "12", fast)))
        assertEquals("lockSettings.ping.pinMismatch", refused(LockModel.setDecoy(locked(), "5555", "5556", fast)))
    }

    @Test fun theLockSectionIsAbsentUnderDecoy() {
        assertFalse(LockModel.canManage(isDecoy = true))
        assertTrue(LockModel.canManage(isDecoy = false))
    }
}
