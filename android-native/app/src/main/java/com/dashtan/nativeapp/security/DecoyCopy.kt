package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject

/**
 * What decoy mode opens once the PIN is the key to her data (2026-11-12). The decoy PIN must not be able
 * to open the real vault, so decoy opens a separate copy of exactly what the decoy view shows
 * ([projection]: CoercionSafeStore.displayVaultState under decoy), written at every real save and sealed
 * with the device key only.
 *
 * Edits under decoy go into that copy (`current`), beside the copy as it was written (`base`). The next
 * real unlock [merge]s the difference into the real vault through preserveDecoyHiddenNested, as an edit
 * under decoy always did. What merges: days (and their tombstones), the screen settings, the notification
 * settings and the widget choice. Anything else changed under decoy is not carried over; the decoy view
 * leaves little else editable.
 */
object DecoyCopy {
    data class Copy(val base: VaultState, val current: VaultState)

    fun projection(state: VaultState): VaultState = CoercionSafeStore.displayVaultState(state, isDecoy = true, forExport = false)

    fun fresh(state: VaultState): Copy = projection(state).let { Copy(it, it) }

    fun hasEdits(copy: Copy): Boolean = copy.base != copy.current

    fun merge(raw: VaultState, copy: Copy, nowMillis: Long): VaultState {
        if (!hasEdits(copy)) return raw
        val days = raw.days.toMutableMap()
        val deleted = raw.deleted.toMutableMap()
        for (iso in copy.base.days.keys + copy.current.days.keys) {
            val before = copy.base.days[iso]
            val after = copy.current.days[iso]
            if (before == after) continue
            // A day cleared under decoy is an edit to an empty display entry: what the decoy view could not
            // see (sex, notes, DRSP) survives it, exactly as saveDay does under decoy.
            val edited = after ?: DayEntry(modifiedAt = copy.current.deleted[iso] ?: nowMillis)
            val merged = CoercionSafeStore.preserveDecoyHiddenNested(days[iso], edited, isDecoy = true)
            if (CycleEngine.hasLoggedDay(merged)) {
                days[iso] = merged
                deleted.remove(iso)
            } else if (days.remove(iso) != null) {
                deleted[iso] = edited.modifiedAt ?: nowMillis
            }
        }
        fun <T> taken(base: T, current: T, real: T): T = if (current != base) current else real
        return raw.copy(
            days = days, deleted = deleted,
            displayPrefs = taken(copy.base.displayPrefs, copy.current.displayPrefs, raw.displayPrefs),
            notifSettings = taken(copy.base.notifSettings, copy.current.notifSettings, raw.notifSettings),
            widgetDetail = taken(copy.base.widgetDetail, copy.current.widgetDetail, raw.widgetDetail),
        )
    }

    private fun doc(state: VaultState): JsonObject =
        PwaBackupCodec.toDocument(state, PwaBackupCodec.DocumentOptions(includeNativeSection = true))

    fun encode(copy: Copy): JsonObject = buildJsonObject { put("base", doc(copy.base)); put("current", doc(copy.current)) }

    fun decode(o: JsonObject): Copy? = runCatching {
        Copy(PwaBackupCodec.fromVaultDocument(o["base"]!!.jsonObject), PwaBackupCodec.fromVaultDocument(o["current"]!!.jsonObject))
    }.getOrNull()
}
