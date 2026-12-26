package com.dashtan.nativeapp.notifications

import android.content.Context
import com.dashtan.nativeapp.core.PinDelay

/**
 * Where the wrong-PIN count lives (PinDelay): its own small file, not the vault, because it must survive a restart and
 * must not write to her data while it is locked. A count and a time, nothing else. Cleared by a right PIN and by the wipe.
 */
object NativePinTries {
    private const val PREFS = "dashtan_pin_tries"

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun read(context: Context): PinDelay.Tries = prefs(context).let { PinDelay.Tries(it.getInt("count", 0), it.getLong("until", 0L)) }

    fun recordWrong(context: Context, nowMillis: Long) {
        val next = PinDelay.afterWrongPin(read(context), nowMillis)
        prefs(context).edit().putInt("count", next.count).putLong("until", next.untilMillis).apply()
    }

    fun clear(context: Context) = prefs(context).edit().clear().apply()
}
