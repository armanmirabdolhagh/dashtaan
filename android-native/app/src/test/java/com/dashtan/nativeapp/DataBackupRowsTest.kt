package com.dashtan.nativeapp

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.DataScreen
import com.dashtan.nativeapp.ui.DataScreenActions
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * C1 (2026-12-18): DataTab.jsx's two backup rows. «پشتیبان آفلاین» always, its export asking the plaintext
 * warning first; «پشتیبان رمزنگاری‌شده» only once a PIN is set, and without a restore under decoy.
 * Negative control: the pre-C1 DataScreen (one encrypted row, always) fails all three (run 2026-12-18).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class DataBackupRowsTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Before fun setUp() {
        AppContent.init(ApplicationProvider.getApplicationContext())
        I18n.setLocale("fa")
    }

    private fun show(vault: VaultState, isDecoy: Boolean = false) {
        compose.setContent {
            DashtanDarkRtlTheme { DataScreen(vault, isDecoy, DataScreenActions(onReplaceVault = {}, onPing = {}, onWipeAll = {})) }
        }
    }

    private fun text(key: String) = compose.onNodeWithText(I18n.t(key), substring = true)

    @Test fun withoutAPinOnlyThePlainRowAndItsExportWarnsFirst() {
        show(VaultState())
        text("dataTab.backup.title").performScrollTo().assertExists()
        text("dataTab.encrypted.title").assertDoesNotExist()
        text("dataTab.backup.title").performSemanticsAction(SemanticsActions.OnClick)
        text("dataTab.backup.exportButton").performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
        text("dataTab.backup.confirmPlaintext").assertExists()
    }

    @Test fun withAPinBothRowsAndTheEncryptedRowRestores() {
        show(VaultState(pinHash = "h", pinSalt = "s"))
        text("dataTab.backup.title").performScrollTo().assertExists()
        text("dataTab.encrypted.title").performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
        text("dataTab.encrypted.restoreButton").performScrollTo().assertExists()
    }

    @Test fun underDecoyTheEncryptedRowHasNoRestore() {
        show(VaultState(pinHash = "h", pinSalt = "s"), isDecoy = true)
        text("dataTab.encrypted.title").performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
        compose.waitForIdle()
        text("dataTab.encrypted.restoreButton").assertDoesNotExist()
        text("dataTab.backup.title").performScrollTo().assertExists()
    }
}
