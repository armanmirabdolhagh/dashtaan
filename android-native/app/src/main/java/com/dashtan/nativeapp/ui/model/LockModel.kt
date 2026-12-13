package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState

/**
 * The app-lock rules of src/LockSettings.jsx, free of Android so they are unit-tested (LockModelTest).
 * Swift twin: Model/LockModel.swift. Every outcome is a message key from the PWA bundle.
 *
 * Until 2026-10-23 neither native app could set a PIN at all, so the lock, the decoy PIN and the
 * re-lock were unreachable. Each call hashes with PBKDF2 at 600k rounds: run them off the main thread.
 */
object LockModel {
    const val PIN_MIN = 4
    const val PIN_MAX = 12

    sealed class Outcome {
        data class Done(val state: VaultState, val pingKey: String) : Outcome()
        data class Refused(val pingKey: String) : Outcome()
    }

    /**
     * What a PIN field keeps: Persian and Arabic-Indic digits CONVERTED to Latin (a Persian keyboard
     * must work, and hashing always sees Latin, as in the PWA), everything else dropped, at most 12.
     */
    fun normalizePin(input: String): String = LocaleDigits.toLatinDigits(input).filter { it in '0'..'9' }.take(PIN_MAX)

    fun isLockOn(state: VaultState): Boolean = state.pinHash != null && state.pinSalt != null

    /** The whole lock section is absent under decoy, decoy option included (lockSettings.decoy.desc says so). */
    fun canManage(isDecoy: Boolean): Boolean = !isDecoy

    fun enable(state: VaultState, pin: String, repeat: String, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): Outcome {
        if (pin.length < PIN_MIN) return Outcome.Refused("lockSettings.ping.pinTooShort")
        if (pin != repeat) return Outcome.Refused("lockSettings.ping.pinMismatch")
        return Outcome.Done(CoercionSafeStore.withConfiguredPins(state, pin, iterations = iterations), "lockSettings.ping.enabled")
    }

    /** Turning the lock off needs the current PIN, and takes the decoy PIN with it (the PWA's `{enabled:false}`). */
    fun disable(state: VaultState, currentPin: String, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): Outcome {
        val hash = state.pinHash; val salt = state.pinSalt
        if (hash == null || salt == null) return Outcome.Refused("lockSettings.ping.wrongCurrentPin")
        if (currentPin.isEmpty() || CoercionSafeStore.hashPin(currentPin, salt, iterations) != hash) return Outcome.Refused("lockSettings.ping.wrongCurrentPin")
        return Outcome.Done(state.copy(pinHash = null, pinSalt = null, decoyHash = null, decoySalt = null), "lockSettings.ping.disabled")
    }

    /**
     * A decoy PIN equal to the real one could never open decoy mode — the real hash is checked first,
     * so it would always unlock the REAL data, the opposite of what she set it up for. Refused.
     */
    fun setDecoy(state: VaultState, pin: String, repeat: String, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): Outcome {
        val hash = state.pinHash; val salt = state.pinSalt
        require(hash != null && salt != null) { "a decoy PIN needs the lock on" }
        if (pin.length < PIN_MIN || pin.length > PIN_MAX) return Outcome.Refused("lockSettings.ping.pinTooShort")
        if (pin != repeat) return Outcome.Refused("lockSettings.ping.pinMismatch")
        if (CoercionSafeStore.hashPin(pin, salt, iterations) == hash) return Outcome.Refused("lockSettings.decoy.pingSameAsMain")
        val decoySalt = CoercionSafeStore.generateSalt()
        return Outcome.Done(state.copy(decoyHash = CoercionSafeStore.hashPin(pin, decoySalt, iterations), decoySalt = decoySalt), "lockSettings.decoy.pingSet")
    }

    fun removeDecoy(state: VaultState): Outcome.Done = Outcome.Done(state.copy(decoyHash = null, decoySalt = null), "lockSettings.decoy.pingRemoved")
}
