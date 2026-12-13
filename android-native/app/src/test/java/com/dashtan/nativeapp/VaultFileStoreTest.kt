package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.InMemoryVaultCipher
import com.dashtan.nativeapp.security.VaultCipher
import com.dashtan.nativeapp.security.VaultFileStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.assertArrayEquals
import org.junit.Test
import java.io.File
import java.nio.file.Files

/** The on-device vault must keep EVERYTHING across a restart (it used to keep five day fields). */
class VaultFileStoreTest {

    private fun richState() = VaultState(
        days = mapOf(
            "2026-09-01" to DayEntry(
                flow = "heavy", bbt = 36.55, lh = "peak", mucus = "eggwhite", energy = 2, symptoms = listOf("cramps", "urge_leakage"),
                pmsSymptoms = listOf("irritability"), sympLevels = mapOf("cramps" to 3), disturbances = listOf("travel"), notPeriod = false,
                pain = CycleEngine.PainEntry(severity = 3, location = "pelvic", side = "left", duration = "hours", impact = "stopped", relief = "not_helped", note = "n"),
                discharge = CycleEngine.DischargeEntry(consistency = "thin_gray", odor = "fishy"),
                sex = CycleEngine.SexEntry(happened = true, protection = "unprotected"), drsp = mapOf(1 to 4, 12 to 6), notes = "note",
                pbac = CycleEngine.PbacEntry(pads = CycleEngine.PbacCounts(1, 2, 3), flooding = 1), modifiedAt = 1234L
            )
        ),
        deleted = mapOf("2026-08-01" to 99L),
        profile = UserProfile(lifeStage = "reproductive", intents = listOf("patterns"), trackingGoal = "prevent", completedAt = "2026-01-01", drspPromptSince = "2026-09-01"),
        trackingGoal = "prevent", perimenopauseFlag = true, drspEnabled = true,
        postpartum = CycleEngine.PostpartumState(since = "2026-06-01", breastfeeding = true, history = listOf(CycleEngine.PostpartumEpoch("2024-01-01"))),
        contraceptionState = CycleEngine.ContraceptionState(method = "copperIud", since = "2025-01-01", history = listOf(CycleEngine.ContraceptionEpoch("larc", "2022-01-01", "2023-01-01"))),
        contraceptionEvents = CycleEngine.ContraceptionEvents(emergencyContraception = CycleEngine.EmergencyContraceptionEvent("2026-09-30", "lng")),
        pregnancyHistory = listOf(CycleEngine.PregnancyEpisode("2025-01-01", "2025-03-01")),
        breastChecks = listOf(BreastCheckRecord(id = "b", date = "2026-09-10", result = "changed", signs = listOf("lump"), side = "left", note = "x", followedUp = true, createdAt = 5L)),
        pinHash = "ph", pinSalt = "ps", decoyHash = "dh", decoySalt = "ds", widgetDetail = true, doctorVisits = listOf("2026-05-01"),
        noteDismissals = mapOf("fertile" to "2026-09-01"), lastExportMillis = 77L,
        backupPassthroughJson = """{"profileName":"P","attachments":{"a":{"name":"r.pdf"}}}"""
    )

    private fun tempDir(): File = Files.createTempDirectory("vault").toFile()
    private val cipher = InMemoryVaultCipher()

    @Test
    fun `a saved vault loads back field for field`() {
        val store = VaultFileStore(tempDir(), cipher)
        val s = richState()
        store.save(s, revision = 1)
        assertEquals(s, store.load())
    }

    @Test
    fun `a corrupted primary falls back to the mirror, which carries everything but attachments`() {
        val dir = tempDir()
        val store = VaultFileStore(dir, cipher)
        store.save(richState(), revision = 1)
        File(dir, VaultFileStore.PRIMARY).writeText("{not json")
        val back = store.load()!!
        assertEquals(richState().days, back.days)
        assertEquals(richState().pinHash, back.pinHash)
        assertEquals("""{"profileName":"P"}""", back.backupPassthroughJson)
    }

    @Test
    fun `the newer revision wins and wipe leaves nothing to load`() {
        val dir = tempDir()
        val store = VaultFileStore(dir, cipher)
        store.save(richState(), revision = 5)
        store.save(VaultState(trackingGoal = "conceive"), revision = 6)
        assertEquals("conceive", store.load()!!.trackingGoal)
        store.wipe()
        assertFalse(store.exists())
        assertNull(store.load())
    }

    // ---- Encryption at rest (2026-11-12) ----

    private fun legacyPlainFile(state: VaultState, revision: Long, dir: File) {
        // What the store wrote before 2026-11-12: the same document, unsealed.
        val plainStore = VaultFileStore(dir, PassThroughCipher)
        plainStore.save(state, revision)
        listOf(VaultFileStore.PRIMARY, VaultFileStore.MIRROR).forEach { name ->
            val f = File(dir, name); f.writeBytes(PassThroughCipher.open(f.readBytes()))
        }
    }

    /** Frames bytes like a sealed file without encrypting: only for writing the legacy layout above. */
    private object PassThroughCipher : VaultCipher {
        override fun seal(plain: ByteArray) = VaultCipher.MAGIC + ByteArray(12) + plain
        override fun open(sealed: ByteArray) = sealed.copyOfRange(16, sealed.size)
        override fun destroyKey() = Unit
    }

    @Test
    fun `nothing of her data is readable in the files on disk`() {
        val dir = tempDir()
        VaultFileStore(dir, cipher).save(richState(), revision = 1)
        for (name in listOf(VaultFileStore.PRIMARY, VaultFileStore.MIRROR)) {
            val bytes = File(dir, name).readBytes()
            assertTrue("$name is not sealed", VaultCipher.isSealed(bytes))
            val text = bytes.toString(Charsets.ISO_8859_1)
            for (secret in listOf("urge_leakage", "unprotected", "copperIud", "2026-09-01", "\"_rev\"", "pinHash")) {
                assertFalse("$name leaks $secret", text.contains(secret))
            }
        }
    }

    @Test
    fun `a vault written before encryption still loads, and is sealed in place`() {
        val dir = tempDir()
        legacyPlainFile(richState(), revision = 3, dir = dir)
        val store = VaultFileStore(dir, cipher)
        assertTrue(store.hasLegacyPlaintext())
        assertEquals(richState(), store.load())
        assertEquals(2, store.sealLegacyPlaintext())
        assertFalse(store.hasLegacyPlaintext())
        assertTrue(VaultCipher.isSealed(File(dir, VaultFileStore.PRIMARY).readBytes()))
        assertEquals(richState(), store.load())
        assertEquals(0, store.sealLegacyPlaintext())
    }

    @Test
    fun `an altered primary fails its tag and the mirror is used`() {
        val dir = tempDir()
        val store = VaultFileStore(dir, cipher)
        store.save(richState(), revision = 1)
        val f = File(dir, VaultFileStore.PRIMARY)
        val bytes = f.readBytes(); bytes[bytes.size - 5] = (bytes[bytes.size - 5].toInt() xor 1).toByte(); f.writeBytes(bytes)
        assertEquals(richState().days, store.load()!!.days)
    }

    @Test
    fun `files no key can open are moved aside, never left to be overwritten, and come back when readable`() {
        val dir = tempDir()
        VaultFileStore(dir, cipher).save(richState(), revision = 7)
        val strangerKey = VaultFileStore(dir, InMemoryVaultCipher())
        assertNull(strangerKey.load())
        assertFalse("live copies must be moved aside", strangerKey.exists())
        val aside = File(dir, VaultFileStore.UNREADABLE_DIR).listFiles()!!.single()
        assertTrue(File(aside, VaultFileStore.PRIMARY).isFile && File(aside, VaultFileStore.MIRROR).isFile)
        // The first-run save that follows writes fresh files; the moved-aside copies are untouched.
        val aside0 = File(aside, VaultFileStore.PRIMARY).readBytes()
        // With the right key again (the error cleared) and no live copy, the moved-aside set is restored.
        val back = VaultFileStore(dir, cipher)
        assertEquals(richState(), back.load())
        assertTrue(back.exists())
        assertArrayEquals(aside0, File(dir, VaultFileStore.PRIMARY).readBytes())
        assertFalse(File(dir, VaultFileStore.UNREADABLE_DIR).listFiles()!!.any())
    }

    @Test
    fun `wipe also removes copies moved aside`() {
        val dir = tempDir()
        VaultFileStore(dir, cipher).save(richState(), revision = 1)
        VaultFileStore(dir, InMemoryVaultCipher()).load()
        val store = VaultFileStore(dir, cipher)
        store.wipe()
        assertFalse(File(dir, VaultFileStore.UNREADABLE_DIR).exists())
        assertNull(store.load())
    }

    @Test
    fun `a destroyed key makes the old files unreadable`() {
        val dir = tempDir()
        val k = InMemoryVaultCipher()
        VaultFileStore(dir, k).save(richState(), revision = 1)
        val sealed = File(dir, VaultFileStore.PRIMARY).readBytes()
        k.destroyKey()
        assertTrue(runCatching { k.open(sealed) }.isFailure)
    }

    @Test
    fun `attachments are sealed at rest, and a pre-encryption file is read and re-sealed`() {
        val dir = tempDir()
        val files = com.dashtan.nativeapp.ui.model.DirectoryAttachmentFiles(dir, cipher)
        val pdf = "%PDF-1.4 lab result".toByteArray()
        files.write("a1", pdf)
        assertTrue(VaultCipher.isSealed(File(dir, "a1").readBytes()))
        assertArrayEquals(pdf, files.read("a1"))
        File(dir, "old").writeBytes(pdf)
        assertArrayEquals(pdf, files.read("old"))
        assertTrue(VaultCipher.isSealed(File(dir, "old").readBytes()))
        assertArrayEquals(pdf, files.read("old"))
        assertNull(com.dashtan.nativeapp.ui.model.DirectoryAttachmentFiles(dir, InMemoryVaultCipher()).read("a1"))
    }

    /** Only tests may swap the Keystore cipher for a software key. */
    @Test
    fun `no production code sets the cipher override`() {
        val offenders = File("src/main/java").walkTopDown().filter { it.isFile && it.extension == "kt" }
            .filter { Regex("""testOverride\s*=""").containsMatchIn(it.readText()) }.map { it.name }.toList()
        assertEquals(emptyList<String>(), offenders)
    }
}
