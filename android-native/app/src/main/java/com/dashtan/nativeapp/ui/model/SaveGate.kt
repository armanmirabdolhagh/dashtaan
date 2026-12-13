package com.dashtan.nativeapp.ui.model

import kotlinx.coroutines.CancellationException

/**
 * One record form's save at a time (DoctorPage.jsx addVisit / TestsPage.jsx addTest, 2026-11-24): a second
 * tap while a save is running is ignored, as the PWA's `if (saving) return` does, and a save that throws
 * becomes [run]'s `onFailure` (the PWA's catch: «file too large») instead of crashing the screen.
 * [onBusy] reports the state, so the form can show «در حال ذخیره…». Main-thread only, like the taps.
 */
class SaveGate(private val onBusy: (Boolean) -> Unit = {}) {
    var busy = false
        private set

    /** Runs [block] unless a save is already running; false when the tap was ignored. */
    suspend fun run(onFailure: (Throwable) -> Unit, block: suspend () -> Unit): Boolean {
        if (busy) return false
        busy = true; onBusy(true)
        try {
            block()
        } catch (e: CancellationException) {
            throw e // the screen went away; nothing to report
        } catch (e: Throwable) {
            onFailure(e)
        } finally {
            busy = false; onBusy(false)
        }
        return true
    }
}
