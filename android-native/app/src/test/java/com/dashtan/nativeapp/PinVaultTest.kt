package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.DataKeyCipher
import com.dashtan.nativeapp.security.InMemoryVaultCipher
import com.dashtan.nativeapp.security.PinKeyring
import com.dashtan.nativeapp.security.PinVault
import com.dashtan.nativeapp.security.SealedDocs
import com.dashtan.nativeapp.security.VaultCipher
import com.dashtan.nativeapp.security.VaultFileStore
import com.dashtan.nativeapp.security.VaultLockedException
import com.dashtan.nativeapp.ui.model.DirectoryAttachmentFiles
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

/**
 * The PIN as the key to her data (PinVault, 2026-11-12): each state, both crash points, the migration of a
 * PIN set before, decoy isolation and the decoy merge. Low PBKDF2 rounds keep the suite fast; the rounds
 * themselves are CoercionSafeStore's tested constant.
 */
class PinVaultTest {
    private val rounds = 1_000
    private val pin = "4826"
    private val secretNote = "secret-note-only-real"

    private class Env {
        val root: File = Files.createTempDirectory("pinvault").toFile()
        val dir = File(root, "vault")
        val att = File(root, "attachments")
        val device = InMemoryVaultCipher()
        fun vault() = PinVault(dir, device, att)
    }

    private fun realState(rounds: Int, pin: String) = CoercionSafeStore.withConfiguredPins(
        VaultState(
            days = mapOf(
                "2026-10-01" to DayEntry(flow = "medium", notes = secretNote, sex = CycleEngine.SexEntry(happened = true), modifiedAt = 1L),
                "2026-10-02" to DayEntry(flow = "light", modifiedAt = 2L),
            ),
            trackingGoal = "conceive",
            displayPrefs = CoercionSafeStore.DisplayPreferences(theme = "light"),
        ), pin, decoyPin = "9999", iterations = rounds,
    )

    private fun enabled(env: Env): Pair<PinVault, VaultState> {
        val v = env.vault()
        val s = realState(rounds, pin)
        v.save(s, 1)                     // a vault from before: device key only
        v.enable(pin, s, 2, rounds)
        return v to s
    }

    private fun opened(env: Env, name: String): ByteArray = env.device.open(File(env.dir, name).readBytes())

    @Test fun enableSealsTheVaultUnderThePinLayer() {
        val env = Env()
        val (v, _) = enabled(env)
        assertEquals(PinVault.Mode.REAL, v.mode())
        for (name in listOf(VaultFileStore.PRIMARY, VaultFileStore.MIRROR)) {
            val inner = opened(env, name)
            assertTrue("$name lacks the PIN layer", VaultCipher.isSealedWith(inner, DataKeyCipher.MAGIC))
            assertFalse(inner.toString(Charsets.ISO_8859_1).contains(secretNote))
        }
        // With the device key alone the vault is LOCKED, never "unreadable": nothing is moved aside.
        assertTrue(runCatching { VaultFileStore(env.dir, env.device).load() }.exceptionOrNull() is VaultLockedException)
        assertFalse(File(env.dir, VaultFileStore.UNREADABLE_DIR).exists())
    }

    @Test fun lockedShowsTheShellOnlyAndASaveCannotTouchTheData() {
        val env = Env()
        val (v, s) = enabled(env)
        val shell = v.lock()!!
        assertEquals(PinVault.Mode.LOCKED, v.mode())
        assertTrue(shell.days.isEmpty())
        assertEquals("track", shell.trackingGoal)
        assertEquals(s.pinHash, shell.pinHash)
        assertEquals("light", shell.displayPrefs.theme)
        // A screen that runs before unlock saves what it holds: the shell, stamped.
        v.save(shell.copy(lastOpenedAtMillis = 777L, days = emptyMap()), 3)
        val back = v.openReal(pin, nowMillis = 10L, revision = 4, iterations = rounds)!!
        assertEquals(s.days, back.days)
        assertEquals("conceive", back.trackingGoal)
        assertEquals(777L, back.lastOpenedAtMillis)
    }

    // 2026-12-26 (reproduced on an emulator): a rotation during the PIN check let a rebuilt lock screen, holding only
    // the shell, save over her vault once a background check had opened the key. Unwrapping now opens nothing.
    // Negative control (run 2026-12-26, restored): `unwrapReal` setting `dataKey` fails the days assertion here.
    @Test fun unwrappingTheKeyOpensNothingSoAShellSavedMeanwhileCannotReachHerData() {
        val env = Env()
        val (v, s) = enabled(env)
        val shell = v.lock()!!
        val key = v.unwrapReal(pin, rounds)!!
        assertEquals(PinVault.Mode.LOCKED, v.mode())
        // What the rebuilt screen does on her return: save the shell it holds, stamped.
        v.save(shell.copy(lastOpenedAtMillis = 555L), 3)
        assertEquals(PinVault.Mode.LOCKED, v.mode())
        val back = v.installReal(key, nowMillis = 10L, revision = 4)!!
        assertEquals(PinVault.Mode.REAL, v.mode())
        assertEquals(s.days, back.days)
        assertEquals("conceive", back.trackingGoal)
        assertEquals(555L, back.lastOpenedAtMillis)
    }

    @Test fun aKeyUnwrappedBeforeThePinLayerChangedIsRefused() {
        val env = Env()
        val (v, s) = enabled(env)
        v.lock()
        val stale = v.unwrapReal(pin, rounds)!!
        v.openReal(pin, 1L, 5, rounds)
        v.enable("7391", CoercionSafeStore.withConfiguredPins(s, "7391", iterations = rounds), 6, rounds) // a new PIN
        v.lock()
        assertNull(v.installReal(stale, 1L, 7))
        assertEquals(PinVault.Mode.LOCKED, v.mode())
        assertTrue(runCatching { v.unwrapReal(pin, rounds) }.isFailure)
    }

    @Test fun aWrongPinOpensNothingAndChangesNothing() {
        val env = Env()
        val (v, s) = enabled(env)
        v.lock()
        assertTrue(runCatching { v.openReal("0000", 1L, 5, rounds) }.isFailure)
        assertEquals(PinVault.Mode.LOCKED, v.mode())
        assertEquals(s.days, v.openReal(pin, 1L, 6, rounds)!!.days)
    }

    @Test fun decoyOpensTheStrippedCopyNeverTheRealVault() {
        val env = Env()
        val (v, _) = enabled(env)
        v.lock()
        val decoy = v.openDecoy()!!
        assertEquals(PinVault.Mode.DECOY, v.mode())
        assertNull(decoy.days["2026-10-01"]!!.notes)
        assertNull(decoy.days["2026-10-01"]!!.sex)
        assertEquals("medium", decoy.days["2026-10-01"]!!.flow)
        assertEquals("track", decoy.trackingGoal)
        val onDisk = opened(env, SealedDocs.DECOY).toString(Charsets.UTF_8)
        assertFalse("the decoy copy holds a real-only note", onDisk.contains(secretNote))
    }

    @Test fun anEditUnderDecoyMergesOnTheNextRealUnlockAndKeepsWhatDecoyCouldNotSee() {
        val env = Env()
        val (v, _) = enabled(env)
        v.lock()
        val decoy = v.openDecoy()!!
        val edited = decoy.copy(
            days = decoy.days + ("2026-10-01" to decoy.days.getValue("2026-10-01").copy(flow = "heavy", modifiedAt = 50L))
                - "2026-10-02" + ("2026-10-05" to DayEntry(flow = "spotting", modifiedAt = 51L)),
            deleted = decoy.deleted + ("2026-10-02" to 52L),
        )
        v.save(edited, 7)
        v.lock()
        val real = v.openReal(pin, nowMillis = 60L, revision = 8, iterations = rounds)!!
        val day1 = real.days.getValue("2026-10-01")
        assertEquals("heavy", day1.flow)
        assertEquals(secretNote, day1.notes)
        assertEquals(true, day1.sex?.happened)
        assertNull(real.days["2026-10-02"])
        assertEquals(52L, real.deleted["2026-10-02"])
        assertEquals("spotting", real.days.getValue("2026-10-05").flow)
        assertEquals("conceive", real.trackingGoal)
        // Merged once: the decoy copy now starts again from the real vault.
        v.lock(); v.openDecoy()
        assertEquals("heavy", v.load()!!.days.getValue("2026-10-01").flow)
    }

    @Test fun aDayClearedUnderDecoyKeepsItsHiddenFields() {
        val env = Env()
        val (v, _) = enabled(env)
        v.lock()
        val decoy = v.openDecoy()!!
        v.save(decoy.copy(days = decoy.days - "2026-10-01", deleted = decoy.deleted + ("2026-10-01" to 90L)), 9)
        v.lock()
        val day1 = v.openReal(pin, 95L, 10, rounds)!!.days.getValue("2026-10-01")
        assertNull(day1.flow)
        assertEquals(secretNote, day1.notes)
    }

    @Test fun crashAfterTheHeaderBeforeTheVaultStillOpens() {
        val env = Env()
        val v = env.vault()
        val s = realState(rounds, pin)
        v.save(s, 1)
        // What enable writes first, alone: the header, while the vault is still device-key-only.
        val key = PinKeyring.newDataKey(); val salt = CoercionSafeStore.generateSalt()
        SealedDocs(env.dir, env.device).write(SealedDocs.LOCK, PinKeyring.encodeHeader(PinKeyring.Header(salt, PinKeyring.wrap(key, pin, salt, rounds), s)))
        val fresh = env.vault()
        assertEquals(PinVault.Mode.LOCKED, fresh.mode())
        assertEquals(s.days, fresh.openReal(pin, 1L, 2, rounds)!!.days)
    }

    @Test fun crashAfterTheVaultBeforeTheHeaderGoesStillOpens() {
        val env = Env()
        val (v, s) = enabled(env)
        // What disable writes first, alone: the vault without the layer, while the header is still there.
        VaultFileStore(env.dir, env.device).save(s, 20)
        v.lock()
        assertEquals(s.days, v.openReal(pin, 1L, 21, rounds)!!.days)
    }

    @Test fun disableTakesTheLayerOffEverything() {
        val env = Env()
        val (v, s) = enabled(env)
        DirectoryAttachmentFiles(env.att, v.attachmentCipher()).write("a1", "lab".toByteArray())
        v.disable(s.copy(pinHash = null, pinSalt = null, decoyHash = null, decoySalt = null), 30)
        assertEquals(PinVault.Mode.NO_PIN_LAYER, v.mode())
        SealedDocs.ALL.forEach { assertFalse(it, File(env.dir, it).exists()) }
        assertEquals(s.days, VaultFileStore(env.dir, env.device).load()!!.days)
        assertArrayEquals("lab".toByteArray(), DirectoryAttachmentFiles(env.att, env.device).read("a1"))
    }

    @Test fun aPinSetBeforeThisChangeGetsItsLayerAtTheFirstRealUnlock() {
        val env = Env()
        val v = env.vault()
        val s = realState(rounds, pin)
        v.save(s, 1)
        File(env.att.apply { mkdirs() }, "old").writeBytes("plain-old".toByteArray())
        assertEquals(PinVault.Mode.NO_PIN_LAYER, v.mode())
        assertEquals(s.days, v.openReal(pin, 1L, 2, rounds)!!.days)
        assertEquals(PinVault.Mode.REAL, v.mode())
        assertTrue(VaultCipher.isSealedWith(opened(env, VaultFileStore.PRIMARY), DataKeyCipher.MAGIC))
        assertTrue(VaultCipher.isSealedWith(env.device.open(File(env.att, "old").readBytes()), DataKeyCipher.MAGIC))
    }

    @Test fun attachmentsNeedTheDataKeyOnceThePinLayerIsOn() {
        val env = Env()
        val (v, _) = enabled(env)
        DirectoryAttachmentFiles(env.att, v.attachmentCipher()).write("a2", "report".toByteArray())
        assertArrayEquals("report".toByteArray(), DirectoryAttachmentFiles(env.att, v.attachmentCipher()).read("a2"))
        v.lock()
        assertNull("locked: an attachment reads as missing", DirectoryAttachmentFiles(env.att, v.attachmentCipher()).read("a2"))
    }

    @Test fun theHeaderNamesNothingAboutHerCycle() {
        val env = Env()
        enabled(env)
        val text = opened(env, SealedDocs.LOCK).toString(Charsets.UTF_8)
        for (s in listOf(secretNote, "2026-10-01", "conceive", "medium")) assertFalse("header holds $s", text.contains(s))
        assertNotNull(PinKeyring.decodeHeader(kotlinx.serialization.json.Json.parseToJsonElement(text) as kotlinx.serialization.json.JsonObject))
    }
}
