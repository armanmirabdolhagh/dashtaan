package com.dashtan.nativeapp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.notifications.NativeVaultCipher
import com.dashtan.nativeapp.notifications.NativeVaultPersistence
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.InMemoryVaultCipher
import com.dashtan.nativeapp.security.VaultCipher
import com.dashtan.nativeapp.security.VaultFileStore
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/**
 * The real persistence path (the one MainActivity and the notification receiver call), not the
 * store alone: a unit test of VaultFileStore cannot see whether anything seals a legacy vault or
 * destroys the key on wipe. Encryption at rest, 2026-11-12.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class NativeVaultPersistenceTest {

    private class CountingCipher : VaultCipher {
        val inner = InMemoryVaultCipher()
        var destroyed = 0
        override fun seal(plain: ByteArray) = inner.seal(plain)
        override fun open(sealed: ByteArray) = inner.open(sealed)
        override fun destroyKey() { destroyed++; inner.destroyKey() }
    }

    private val ctx: Context get() = ApplicationProvider.getApplicationContext()
    private val vaultDir get() = File(ctx.filesDir, "vault")
    private lateinit var cipher: CountingCipher

    @Before fun setUp() {
        cipher = CountingCipher()
        NativeVaultCipher.testOverride = cipher
        NativeVaultPersistence.wipe(ctx)
        cipher.destroyed = 0
    }

    @After fun tearDown() {
        NativeVaultPersistence.wipe(ctx)
        NativeVaultCipher.testOverride = null
    }

    @Test fun savesAreSealedOnDisk() {
        NativeVaultPersistence.saveVaultState(ctx, VaultState(trackingGoal = "conceive"))
        for (name in listOf(VaultFileStore.PRIMARY, VaultFileStore.MIRROR)) {
            assertTrue(name, VaultCipher.isSealed(File(vaultDir, name).readBytes()))
        }
    }

    @Test fun aPlainVaultFromAnOlderBuildIsSealedOnTheFirstRead() {
        // Write the pre-2026-11-12 layout: the same document, unsealed.
        val sealing = VaultFileStore(vaultDir, cipher)
        sealing.save(VaultState(trackingGoal = "conceive", drspEnabled = true), revision = 9)
        for (name in listOf(VaultFileStore.PRIMARY, VaultFileStore.MIRROR)) {
            val f = File(vaultDir, name); f.writeBytes(cipher.open(f.readBytes()))
        }
        assertTrue(sealing.hasLegacyPlaintext())
        NativeVaultPersistence.wipe(null) // drop the in-memory cache only, as a fresh process would start

        val loaded = NativeVaultPersistence.loadVaultState(ctx)

        assertEquals("conceive", loaded.trackingGoal)
        assertFalse("legacy plain JSON left on disk", sealing.hasLegacyPlaintext())
    }

    @Test fun wipeDeletesTheFilesAndDestroysTheKey() {
        NativeVaultPersistence.saveVaultState(ctx, VaultState(trackingGoal = "conceive"))
        NativeVaultPersistence.wipe(ctx)
        assertEquals(1, cipher.destroyed)
        assertFalse(VaultFileStore(vaultDir, cipher).exists())
    }

    /** The notification de-dupe names the alert; it must not sit readable in preferences. */
    @Test fun firedPushesAreKeptSealedAndOnlyForToday() {
        val d = com.dashtan.nativeapp.notifications.NativeNotificationDispatcher
        val prefs = ctx.getSharedPreferences("dashtan_native_notif", Context.MODE_PRIVATE)
        prefs.edit().putString("fired_oldAlert", "2026-11-11").commit()
        d.markFiredToday(ctx, "pregnancyDangerSign", "2026-11-12")
        d.markFiredToday(ctx, "dailyLog", "2026-11-12")

        assertEquals(setOf("pregnancyDangerSign", "dailyLog"), d.firedTodayIds(ctx, "2026-11-12"))
        assertEquals(emptySet<String>(), d.firedTodayIds(ctx, "2026-11-13"))
        val stored = prefs.all.entries.joinToString { "${it.key}=${it.value}" }
        assertFalse(stored, stored.contains("pregnancyDangerSign") || stored.contains("fired_"))
        // Base64 is not a seal: every stored value must decode to sealed bytes with no readable id.
        for (v in prefs.all.values.filterIsInstance<String>()) {
            val raw = runCatching { java.util.Base64.getDecoder().decode(v) }.getOrNull() ?: v.toByteArray()
            assertTrue("stored value is not sealed", VaultCipher.isSealed(raw))
            assertFalse(raw.toString(Charsets.ISO_8859_1).contains("pregnancyDangerSign"))
        }

        d.markFiredToday(ctx, "dailyLog", "2026-11-13")
        assertEquals(setOf("dailyLog"), d.firedTodayIds(ctx, "2026-11-13"))
        assertEquals("yesterday's ids are not kept", emptySet<String>(), d.firedTodayIds(ctx, "2026-11-12"))
    }

    // ---- The PIN as the key (2026-11-12): the real path through NativeVaultPersistence ----

    private fun withPin(pin: String) = com.dashtan.nativeapp.security.CoercionSafeStore.withConfiguredPins(
        VaultState(days = mapOf("2026-10-01" to com.dashtan.nativeapp.engine.CycleEngine.DayEntry(flow = "medium", notes = "n", modifiedAt = 1L)),
            notifSettings = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings(dailyLog = true)),
        pin, iterations = 1_000)

    @Test fun lockingClosesTheDataAndWritesThePlanThatTheBackgroundCheckSendsFrom() {
        val p = NativeVaultPersistence
        val s = withPin("2580")
        p.saveVaultState(ctx, s)
        p.enablePin(ctx, "2580", s)
        assertEquals(com.dashtan.nativeapp.security.PinVault.Mode.REAL, p.mode(ctx))
        val shell = p.lock(ctx, s)!!
        assertTrue("locked, the screen holds no days", shell.days.isEmpty())
        assertTrue(p.realDataClosed(ctx))
        p.awaitPlanWrites()
        val plan = p.readPlan(ctx)
        assertTrue("the plan was written on lock", plan != null && plan.entries.isNotEmpty())
        // A fresh process would load only the shell.
        NativeVaultPersistence.wipe(null)
        assertTrue(p.loadVaultState(ctx).days.isEmpty())
        // The background check sends from the plan and records the cadence the due entries reached.
        val day = plan!!.entries.first().date
        val hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        val expected = com.dashtan.nativeapp.notifications.NotificationPlan.due(plan, day, hour).lastOrNull()?.cadenceAfter
        com.dashtan.nativeapp.core.DateCore.setToday(day)
        try { com.dashtan.nativeapp.notifications.BackgroundNotificationCheck.run(ctx) } finally { com.dashtan.nativeapp.core.DateCore.setToday(null) }
        assertEquals(expected, p.readPlan(ctx)!!.firedCadence)
        assertTrue("the check did not open her data", p.loadVaultState(ctx).days.isEmpty())
    }

    @Test fun theCadenceThePlanReachedComesBackAtTheRealUnlock() {
        val p = NativeVaultPersistence
        val s = withPin("2580")
        p.saveVaultState(ctx, s)
        p.enablePin(ctx, "2580", s)
        p.lock(ctx, s)
        p.awaitPlanWrites()
        val sent = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifCadence(breastCheckKey = "sent-while-locked")
        p.writePlan(ctx, p.readPlan(ctx)!!.copy(firedCadence = sent))
        // withPin used 1k rounds for the PIN HASH; enablePin wrapped the KEY with the real 600k rounds.
        val real = runCatching { p.openReal(ctx, "2580") }
        assertTrue(real.exceptionOrNull()?.toString(), real.isSuccess)
        assertEquals(sent, real.getOrNull()!!.notifCadence)
        assertEquals("n", real.getOrNull()!!.days.getValue("2026-10-01").notes)
        assertEquals(null, p.readPlan(ctx)!!.firedCadence)
    }

    @Test fun aWipeTakesThePinLayerWithIt() {
        val p = NativeVaultPersistence
        val s = withPin("2580")
        p.saveVaultState(ctx, s)
        p.enablePin(ctx, "2580", s)
        p.wipe(ctx)
        assertEquals(com.dashtan.nativeapp.security.PinVault.Mode.NO_PIN_LAYER, p.mode(ctx))
        com.dashtan.nativeapp.security.SealedDocs.ALL.forEach { assertFalse(it, File(vaultDir, it).exists()) }
    }
}

