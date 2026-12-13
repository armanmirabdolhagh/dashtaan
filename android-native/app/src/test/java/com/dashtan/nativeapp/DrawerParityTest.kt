package com.dashtan.nativeapp

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.performSemanticsAction
import com.dashtan.nativeapp.ui.ConfirmDrawer
import com.dashtan.nativeapp.ui.ConfirmQuestion
import com.dashtan.nativeapp.ui.model.BackupFlow
import com.dashtan.nativeapp.ui.model.BackupFlow.PassphraseForm
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/**
 * UI parity, 2026-11-12: the Data tab's and the lock panel's questions are the PWA drawer, not Material
 * AlertDialogs; the date selects and SelectField open SelectMenu, not Material's DropdownMenu.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class DrawerParityTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    /**
     * Wiring only: the buttons' click actions reach the two callbacks. Touch input through the drawer's
     * window is proved by ScreensCaptureTest.settingsLockFlowFa (-Pcapture), which taps the confirm in the
     * running app; a touch injected into a bare ComponentActivity's dialog lands on the overlay here.
     */
    @Test fun theDrawerAnswersYesAndNo() {
        var yes = 0; var no = 0
        compose.setContent {
            ConfirmDrawer(ConfirmQuestion("question?", "yes", "no", destructive = true), onConfirm = { yes++ }, onCancel = { no++ })
        }
        compose.onNodeWithText("question?").assertExists()
        compose.onNodeWithText("yes").performSemanticsAction(SemanticsActions.OnClick)
        compose.onNodeWithText("no").performSemanticsAction(SemanticsActions.OnClick)
        assertEquals(1, yes); assertEquals(1, no)
    }

    /** DataTab.jsx PassphraseDialog: empty does nothing; export checks the mismatch BEFORE the strength rule. */
    @Test fun passphraseFormChecksInThePwaOrder() {
        assertEquals(PassphraseForm.Incomplete, BackupFlow.checkPassphraseForm(true, "", "x"))
        assertEquals(PassphraseForm.Incomplete, BackupFlow.checkPassphraseForm(false, "", ""))
        assertEquals(PassphraseForm.Ready, BackupFlow.checkPassphraseForm(false, "123", ""))
        assertEquals(PassphraseForm.Invalid("dataTab.passphrase.errMismatch"), BackupFlow.checkPassphraseForm(true, "123", "124"))
        assertEquals(PassphraseForm.Invalid("dataTab.encrypted.pingShort"), BackupFlow.checkPassphraseForm(true, "123", "123"))
        assertEquals(PassphraseForm.Invalid("dataTab.encrypted.pingAllDigits"), BackupFlow.checkPassphraseForm(true, "۱۲۳۴۵۶۷۸۹۰", "۱۲۳۴۵۶۷۸۹۰"))
        assertEquals(PassphraseForm.Ready, BackupFlow.checkPassphraseForm(true, "long enough pass", "long enough pass"))
    }

    private fun src(name: String) = File("src/main/java/com/dashtan/nativeapp/ui/$name").readText()

    @Test fun noMaterialDialogLeftOnTheDataTabOrInTheLockPanel() {
        for (f in listOf("DataScreen.kt", "DataBackup.kt")) assertTrue("$f still has an AlertDialog", !src(f).contains("AlertDialog("))
        val settings = src("SettingsScreen.kt")
        for (flag in listOf("confirmEnable", "confirmRemoveDecoy")) {
            assertTrue("$flag must ask in ConfirmDrawer", Regex("""if \($flag\) ConfirmDrawer\(""").containsMatchIn(settings))
            assertTrue("$flag still opens an AlertDialog", !Regex("""if \($flag\) AlertDialog\(""").containsMatchIn(settings))
        }
    }

    @Test fun noMaterialDropdownLeftInTheSelects() {
        for (f in listOf("OnboardingScreen.kt", "FormControls.kt")) assertTrue("$f still opens a Material DropdownMenu", !src(f).contains("DropdownMenu("))
    }
}
