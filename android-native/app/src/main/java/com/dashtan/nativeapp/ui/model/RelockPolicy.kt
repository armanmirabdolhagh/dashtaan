package com.dashtan.nativeapp.ui.model

/**
 * App.jsx's re-lock rule: with a PIN set, an app left in the background for more than
 * [HIDDEN_LIMIT_MS] is locked again when she comes back. Under the coercion threat model a phone
 * picked up off the table must not open straight onto her data. The quick-lock button and an unlock
 * both clear the hidden stamp (App.jsx `hiddenAt.current = 0`).
 */
object RelockPolicy {
    const val HIDDEN_LIMIT_MS = 60_000L

    /**
     * Both stamps come from the MONOTONIC clock (`SystemClock.elapsedRealtime()`), never the wall
     * clock: `System.currentTimeMillis()` follows the phone's date and time setting, so whoever holds
     * the phone could set the clock back and the gap would never pass a minute (2026-11-12).
     * hiddenAtMillis is 0 when no hide has been recorded since the last unlock / quick-lock.
     * A clock that reads EARLIER than the hide stamp cannot happen with the monotonic clock; if it
     * ever does, the rule fails closed and locks.
     */
    fun shouldRelock(hasPin: Boolean, hiddenAtMillis: Long, nowMillis: Long): Boolean {
        if (!hasPin || hiddenAtMillis <= 0) return false
        val hiddenFor = nowMillis - hiddenAtMillis
        return hiddenFor < 0 || hiddenFor > HIDDEN_LIMIT_MS
    }

    /**
     * A PIN that has just been set locks the app at once, as the PWA does (App.jsx shows LockScreen
     * whenever `lock.enabled && !unlocked`): she proves the PIN on the spot rather than finding out
     * later, and the phone is never left open with a lock she believes is on. a deliberate product decision, 2026-11-08.
     */
    fun locksOnPinSet(hadPin: Boolean, hasPin: Boolean): Boolean = !hadPin && hasPin
}
