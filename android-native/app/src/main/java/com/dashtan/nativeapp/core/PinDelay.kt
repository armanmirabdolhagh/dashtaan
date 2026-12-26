package com.dashtan.nativeapp.core

/**
 * The growing wait after wrong PINs (2026-12-23, fix list P11). Twin of src/pinDelay.js and PinDelay.swift.
 * The first tries are free: she may mistype, and under pressure she must be able to reach the decoy at once.
 */
object PinDelay {
    const val FREE_TRIES = 4
    /** After the 5th wrong try, the 6th, the 7th, then every one after. */
    val WAIT_SECONDS = listOf(30, 60, 300, 900)

    data class Tries(val count: Int = 0, val untilMillis: Long = 0L)

    fun waitAfter(count: Int): Long =
        if (count <= FREE_TRIES) 0L else WAIT_SECONDS[minOf(count - FREE_TRIES, WAIT_SECONDS.size) - 1] * 1000L

    fun afterWrongPin(tries: Tries, nowMillis: Long): Tries {
        val count = tries.count + 1
        return Tries(count, nowMillis + waitAfter(count))
    }

    /** How long the lock screen must still refuse a try. Never longer than that try's own wait, whatever the clock did. */
    fun waitLeft(tries: Tries, nowMillis: Long): Long = (tries.untilMillis - nowMillis).coerceIn(0L, waitAfter(tries.count))

    /** «4:05» for the lock screen. */
    fun format(waitMillis: Long): String {
        val seconds = (waitMillis + 999) / 1000
        return "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"
    }
}
