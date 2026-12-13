package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.security.PwaBackupCodec.BackupError
import com.dashtan.nativeapp.security.PwaBackupCodec.ImportMode
import com.dashtan.nativeapp.security.PwaBackupCodec.ImportOutcome
import com.dashtan.nativeapp.security.PwaBackupCodec.ImportRequest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Holds PwaBackupCodec to the PWA's own import pipeline. Every `expected` in
 * test/fixtures/native-parity/pwa-codec-golden.json was produced by src/engine.js (migrateBackup,
 * sanitize*), src/backupProfile.js (extractProfileFields) and deferredPanels.jsx (the encrypted blob).
 */
class PwaBackupCodecGoldenTest {

    private val golden: JsonObject by lazy {
        val f = listOf("../../test/fixtures/native-parity/pwa-codec-golden.json", "../test/fixtures/native-parity/pwa-codec-golden.json")
            .map(::File).firstOrNull { it.exists() } ?: error("pwa-codec-golden.json not found; run `node scripts/native-parity-backup-golden.mjs`")
        Json.parseToJsonElement(f.readText()).jsonObject
    }

    /**
     * Comparable form of a JSON value. Numbers become doubles (36 and 36.0 are one value); inside a
     * day entry an empty array or object is dropped, because JS keeps `symptoms: []` as a present
     * key while the typed port cannot tell empty from absent — and both mean "nothing logged".
     */
    private fun canon(e: JsonElement?, inDay: Boolean = false): Any? = when (e) {
        null, JsonNull -> null
        is JsonArray -> e.map { canon(it) }
        is JsonObject -> e.entries.mapNotNull { (k, v) ->
            if (inDay && ((v is JsonArray && v.isEmpty()) || (v is JsonObject && v.isEmpty()))) null else k to canon(v)
        }.toMap()
        is JsonPrimitive -> when {
            e.isString -> e.content
            e.booleanOrNull != null -> e.booleanOrNull
            else -> e.doubleOrNull
        }
    }

    private fun canonDoc(doc: JsonObject, keys: Set<String>): Map<String, Any?> = keys.associateWith { k ->
        if (k == "days") (doc[k] as JsonObject).mapValues { canon(it.value, inDay = true) } else canon(doc[k])
    }

    private fun withToday(block: () -> Unit) {
        val prev = DateCore._getRawToday()
        DateCore.setToday(golden["today"]!!.jsonPrimitive.content)
        try { block() } finally { DateCore.setToday(prev) }
    }

    @Test
    fun `every golden backup imports to exactly what the PWA restores`() = withToday {
        val failures = mutableListOf<String>()
        for (c in golden["cases"]!!.jsonArray) {
            val case = c.jsonObject
            val expected = case["expected"]!!.jsonObject
            val state = PwaBackupCodec.applyDocument(VaultState(), case["input"]!!.jsonObject)
            val actual = canonDoc(PwaBackupCodec.toDocument(state), expected.keys)
            val want = canonDoc(expected, expected.keys)
            for (k in expected.keys) if (actual[k] != want[k]) failures += "${case["name"]!!.jsonPrimitive.content} $k:\n  pwa=${want[k]}\n  kotlin=${actual[k]}"
        }
        assertTrue(failures.take(10).joinToString("\n"), failures.isEmpty())
    }

    @Test
    fun `opens the PWA-written encrypted backup and round-trips its own`() = withToday {
        val enc = golden["encrypted"]!!.jsonObject
        val pass = enc["passphrase"]!!.jsonPrimitive.content
        val expected = enc["expected"]!!.jsonObject
        val inner = PwaBackupCodec.readBackupFile(enc["blob"]!!.jsonPrimitive.content, pass)
        val state = PwaBackupCodec.applyDocument(VaultState(), inner)
        assertEquals(canonDoc(expected, expected.keys), canonDoc(PwaBackupCodec.toDocument(state), expected.keys))

        // Native export -> native import: same document again (fewer PBKDF2 rounds only for speed;
        // the default of 600k is what real exports use).
        val blob = PwaBackupCodec.encryptedExport(PwaBackupCodec.toDocument(state), pass, iterations = 1000)
        val reread = PwaBackupCodec.applyDocument(VaultState(), Json.parseToJsonElement(PwaBackupCodec.decryptBlob(blob, pass, 1000)).jsonObject["data"]!!.jsonObject)
        assertEquals(canonDoc(expected, expected.keys), canonDoc(PwaBackupCodec.toDocument(reread), expected.keys))
    }

    // Worklist 2026-12-05 item 9: «حسِ نم» is a mucus value from this release on. The codec keeps a fixed list
    // and DROPS anything else, so a web backup restored on a build without it would silently lose those days.
    @Test
    fun `a moist mucus day survives import, export and re-import`() {
        val backup = Json.parseToJsonElement("""{"days":{"2026-10-01":{"mucus":"moist","flow":"light"},"2026-10-02":{"mucus":"moist"}}}""").jsonObject
        val state = PwaBackupCodec.applyDocument(VaultState(), backup)
        assertEquals("moist", state.days["2026-10-01"]?.mucus)
        assertEquals("moist", state.days["2026-10-02"]?.mucus)
        val again = PwaBackupCodec.applyDocument(VaultState(), PwaBackupCodec.toDocument(state))
        assertEquals("moist", again.days["2026-10-01"]?.mucus)
        assertEquals("moist", again.days["2026-10-02"]?.mucus)
    }

    @Test
    fun `wrong passphrase, missing passphrase and foreign files are typed errors`() {
        val enc = golden["encrypted"]!!.jsonObject
        val blob = enc["blob"]!!.jsonPrimitive.content
        assertTrue(runCatching { PwaBackupCodec.readBackupFile(blob, "not-the-passphrase") }.exceptionOrNull() is BackupError.WrongPassphraseOrCorrupt)
        assertTrue(runCatching { PwaBackupCodec.readBackupFile(blob, null) }.exceptionOrNull() is BackupError.NeedsPassphrase)
        assertTrue(runCatching { PwaBackupCodec.readBackupFile("""{"hello":1}""") }.exceptionOrNull() is BackupError.NotDashtan)
        assertTrue(runCatching { PwaBackupCodec.readBackupFile("hello world") }.exceptionOrNull() is BackupError.NotDashtan)
    }

    @Test
    fun `merge keeps local days, never resurrects a deleted day, and replace is refused under decoy`() {
        val local = VaultState(
            days = mapOf("2026-09-01" to DayEntry(flow = "heavy", modifiedAt = 500L)),
            deleted = mapOf("2026-09-02" to 900L)
        )
        val file = Json.parseToJsonElement(
            """{"days":{"2026-09-01":{"flow":"light"},"2026-09-02":{"flow":"medium","_m":100},"2026-09-03":{"flow":"spotting"}},"deleted":{}}"""
        ).jsonObject
        val merged = (PwaBackupCodec.applyImport(ImportRequest(local, file, ImportMode.MERGE, isDecoy = false, nowMillis = 1000L)) as ImportOutcome.Applied).state
        assertEquals("heavy", merged.days["2026-09-01"]?.flow) // local wins on a same-day conflict
        assertTrue("2026-09-02" !in merged.days)               // tombstone (900) is newer than the file's entry (100)
        assertEquals("spotting", merged.days["2026-09-03"]?.flow)
        assertEquals(ImportOutcome.RefusedUnderDecoy, PwaBackupCodec.applyImport(ImportRequest(local, file, ImportMode.REPLACE, isDecoy = true, nowMillis = 1L)))
    }

    @Test
    fun `the vault document keeps native-only state and the export never carries it`() {
        val s = VaultState(pinHash = "h", pinSalt = "s", trackingGoal = "prevent", widgetDetail = true, days = mapOf("2026-09-01" to DayEntry(flow = "light")))
        val stored = PwaBackupCodec.toDocument(s, PwaBackupCodec.DocumentOptions(includeNativeSection = true))
        val back = PwaBackupCodec.fromVaultDocument(stored)
        assertEquals("h", back.pinHash); assertEquals("prevent", back.trackingGoal); assertTrue(back.widgetDetail)
        assertEquals("light", back.days["2026-09-01"]?.flow)
        assertTrue("native" !in PwaBackupCodec.toDocument(s))
    }

    @Test
    fun `the vault keeps her notification settings and the push cadence, and the export carries neither`() {
        val s = VaultState(
            notifSettings = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings(pms = true, hideContent = false, breastCheck = true, breastCheckSince = "2026-09-01"),
            notifCadence = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifCadence(coOccurrence = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.CoOccurrenceAlertState("pain+bleedVolume", "2026-10-01", acked = true), breastCheckKey = "k1")
        )
        val back = PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(s, PwaBackupCodec.DocumentOptions(includeNativeSection = true)))
        assertEquals(s.notifSettings, back.notifSettings)
        assertEquals(s.notifCadence, back.notifCadence)
        val exported = PwaBackupCodec.encode(PwaBackupCodec.toDocument(s))
        assertTrue("notifCadence" !in exported && "pain+bleedVolume" !in exported)
        // A vault written before these fields existed opens with the PWA's defaults.
        val old = PwaBackupCodec.fromVaultDocument(Json.parseToJsonElement("""{"native":{"theme":"dark"}}""").jsonObject)
        assertEquals(com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings(), old.notifSettings)
        assertEquals(com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifCadence(), old.notifCadence)
    }
}
