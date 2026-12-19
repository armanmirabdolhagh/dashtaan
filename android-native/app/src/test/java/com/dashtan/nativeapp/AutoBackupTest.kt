package com.dashtan.nativeapp

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.AutoBackupConfig
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.DecoyCopy
import com.dashtan.nativeapp.security.PinKeyring
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.DataScreen
import com.dashtan.nativeapp.ui.DataScreenActions
import com.dashtan.nativeapp.ui.SettingsRequest
import com.dashtan.nativeapp.ui.SettingsScreen
import com.dashtan.nativeapp.ui.model.AutoBackup
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * «پشتیبان خودکار ماهانه» (monthly backup, 2026-12-18): when it is due, every
 * gate, the write that never leaves the folder empty, and where the setting may and may not travel (sealed vault
 * only: not the decoy view, not the decoy copy, not the pre-unlock shell, not a PWA export; reset by a wipe).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class AutoBackupTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Before fun setUp() {
        AppContent.init(ApplicationProvider.getApplicationContext())
        I18n.setLocale("fa")
    }

    private val day = 86_400_000L
    private val t0 = 1_800_000_000_000L
    private val on = AutoBackupConfig(enabled = true, encrypted = true, folder = "content://tree/x", folderName = "Drive", passphrase = "long enough pass")

    @Test fun dueOnlyWhenSetUpAndTheMonthIsUp() {
        assertFalse("off", AutoBackup.isDue(AutoBackupConfig(), t0))
        assertFalse("no folder", AutoBackup.isDue(on.copy(folder = null), t0))
        assertFalse("encrypted without a passphrase", AutoBackup.isDue(on.copy(passphrase = null), t0))
        assertTrue("plain needs no passphrase", AutoBackup.isDue(on.copy(encrypted = false, passphrase = null), t0))
        assertTrue("never written", AutoBackup.isDue(on, t0))
        val written = AutoBackup.succeeded(on, t0)
        assertFalse("29 days", AutoBackup.isDue(written, t0 + 29 * day))
        assertTrue("30 days", AutoBackup.isDue(written, t0 + 30 * day))
        assertTrue("the clock moved back: re-anchor", AutoBackup.isDue(written, t0 - day))
    }

    @Test fun aFailureWaitsADayAndRunNowDoesNot() {
        val failed = AutoBackup.failed(AutoBackup.succeeded(on, t0 - 40 * day), t0)
        assertFalse("within a day of a failure", AutoBackup.isDue(failed, t0 + day - 1))
        assertTrue("a day after it", AutoBackup.isDue(failed, t0 + day))
        assertTrue("«الان پشتیبان بگیر»", AutoBackup.isDue(AutoBackup.runNow(failed), t0 + 1))
        assertNull(AutoBackup.succeeded(failed, t0 + day).lastFailedMillis)
    }

    @Test fun everyGateHolds() {
        assertTrue(AutoBackup.mayRun(on, t0, isDecoy = false, isLocked = false, needsOnboarding = false))
        assertFalse("decoy", AutoBackup.mayRun(on, t0, isDecoy = true, isLocked = false, needsOnboarding = false))
        assertFalse("locked", AutoBackup.mayRun(on, t0, isDecoy = false, isLocked = true, needsOnboarding = false))
        assertFalse("onboarding", AutoBackup.mayRun(on, t0, isDecoy = false, isLocked = false, needsOnboarding = true))
        assertFalse(AutoBackup.canOffer(isDecoy = true))
        assertTrue(AutoBackup.canOffer(isDecoy = false))
    }

    @Test fun theFileNamesAreFixed() {
        assertEquals("dashtaan-backup-auto.json", AutoBackup.fileName(encrypted = false))
        assertEquals("dashtaan-backup-auto.txt", AutoBackup.fileName(encrypted = true))
    }

    private class FakeFolder(var failWrites: Boolean = false, val canRename: Boolean = true) : AutoBackup.Folder {
        val files = linkedMapOf<String, Pair<String, String>>() // id -> (name, text)
        private var next = 0
        override fun find(name: String) = files.entries.firstOrNull { it.value.first == name }?.key
        override fun create(name: String, mime: String) = "id${next++}".also { files[it] = name to "" }
        // A failed write truncates first, as an "wt" stream does: the file it was writing is left empty.
        override fun write(id: String, text: String) {
            if (failWrites) { files[id] = files.getValue(id).first to ""; error("disk full") }
            files[id] = files.getValue(id).first to text
        }
        override fun delete(id: String) { files.remove(id) }
        override fun rename(id: String, name: String): Boolean { if (!canRename) return false; files[id] = name to files.getValue(id).second; return true }
        fun content() = files.values.associate { it }
    }

    @Test fun theWriteNeverLeavesTheFolderWithoutABackup() {
        val f = FakeFolder()
        AutoBackup.writeKeepingOld(f, "b.json", "application/json", "one")
        assertEquals(mapOf("b.json" to "one"), f.content())
        AutoBackup.writeKeepingOld(f, "b.json", "application/json", "two")
        assertEquals(mapOf("b.json" to "two"), f.content())
        f.failWrites = true
        assertTrue(runCatching { AutoBackup.writeKeepingOld(f, "b.json", "application/json", "three") }.isFailure)
        assertEquals("a failed write keeps the old file and leaves no temporary one", mapOf("b.json" to "two"), f.content())
        val noRename = FakeFolder(canRename = false)
        AutoBackup.writeKeepingOld(noRename, "b.json", "application/json", "one")
        AutoBackup.writeKeepingOld(noRename, "b.json", "application/json", "two")
        assertEquals(mapOf("b.json" to "two"), noRename.content())
    }

    @Test fun theSettingStaysInTheSealedVault() {
        val real = VaultState(autoBackup = on, pinHash = "h", pinSalt = "s", decoyHash = "d", decoySalt = "e")
        assertEquals("decoy view", AutoBackupConfig(), CoercionSafeStore.displayVaultState(real, isDecoy = true).autoBackup)
        assertEquals("decoy copy", AutoBackupConfig(), DecoyCopy.projection(real).autoBackup)
        assertEquals("pre-unlock shell", AutoBackupConfig(), PinKeyring.shellOf(real).autoBackup)
        assertEquals("wipe", AutoBackupConfig(), CoercionSafeStore.wipeAll(real).autoBackup)
        val stored = PwaBackupCodec.toDocument(real, PwaBackupCodec.DocumentOptions(includeNativeSection = true))
        assertEquals("the sealed vault keeps it", on, PwaBackupCodec.fromVaultDocument(stored).autoBackup)
        val export = PwaBackupCodec.encode(PwaBackupCodec.toDocument(real, PwaBackupCodec.DocumentOptions(exportedIso = "x")))
        assertFalse("a PWA export carries no folder", export.contains("content://tree/x"))
        assertFalse("a PWA export carries no passphrase", export.contains("long enough pass"))
        assertFalse(export.contains("autoBackup"))
    }

    @Test fun theStatusLine() {
        assertEquals(I18n.t("settings.autoBackup.statusOff"), AutoBackup.status(AutoBackupConfig(), "jalali"))
        assertEquals("Drive", AutoBackup.status(on, "jalali"))
        assertEquals(I18n.t("settings.autoBackup.statusFailed"), AutoBackup.status(AutoBackup.failed(on, t0), "jalali"))
        assertTrue(AutoBackup.status(AutoBackup.succeeded(on, t0), "jalali").startsWith(I18n.t("settings.autoBackup.statusLast", mapOf("date" to "")).trim()))
    }

    private fun settings(vault: VaultState, isDecoy: Boolean) = compose.setContent {
        DashtanDarkRtlTheme {
            SettingsScreen(SettingsRequest(vault = vault, isDecoy = isDecoy, analysis = CycleEngine.analyze(emptyMap(), "track", null),
                onReplaceVault = {}, onPing = {}))
        }
    }

    @Test fun theSettingsRowIsThereForHerAndAbsentUnderDecoy() {
        settings(VaultState(), isDecoy = false)
        compose.onNodeWithText(I18n.t("settings.autoBackup.title"), substring = true).performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
        compose.onNodeWithText(I18n.t("settings.autoBackup.chooseFolder")).performScrollTo().assertExists()
    }

    @Test fun underDecoyTheSettingsRowIsAbsent() {
        settings(VaultState(autoBackup = on), isDecoy = true)
        compose.onNodeWithText(I18n.t("settings.autoBackup.title"), substring = true).assertDoesNotExist()
    }

    @Test fun theWipeQuestionSaysACopyMayRemain() {
        compose.setContent {
            DashtanDarkRtlTheme { DataScreen(VaultState(autoBackup = on), false, DataScreenActions(onReplaceVault = {}, onPing = {}, onWipeAll = {})) }
        }
        compose.onNodeWithText(I18n.t("dataTab.wipe.title"), substring = true).performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
        compose.onNodeWithText(I18n.t("dataTab.wipe.button")).performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
        compose.onNodeWithText(I18n.t("dataTab.wipe.confirmAutoBackupNote"), substring = true).assertExists()
    }
}
