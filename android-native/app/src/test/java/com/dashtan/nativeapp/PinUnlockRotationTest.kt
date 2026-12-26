package com.dashtan.nativeapp

import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.PinUnlockScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * 2026-12-26, reproduced on the audit emulator: rotating the phone while the PIN was being checked erased her
 * history. Android rebuilt the lock screen, which holds only the shell; the old check carried on in the background
 * and opened her data key; the rebuilt screen's next save (the open stamp when she came back) wrote the shell, with
 * no days and no profile, as her vault. The fix: the background half opens nothing, and PinUnlockScreen opens the
 * vault on the main thread only while it is still in the composition. Here the screen leaves the composition (what
 * a rotation does to it) while the check is running.
 * Negative control (run 2026-12-26, restored): calling the open step inside the background block, as before, fails
 * the first test (the step runs although the screen is gone).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PinUnlockRotationTest {
    @get:Rule val compose = createComposeRule()
    private val pin = "4826"
    private val locked = CoercionSafeStore.withConfiguredPins(CoercionSafeStore.VaultState(), pin)

    @Before fun setUp() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        AppContent.init(context)
        I18n.setLocale("fa")
        Settings.Global.putFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
    }

    private class Probe {
        val checking = CountDownLatch(1)
        val release = CountDownLatch(1)
        val opens = AtomicInteger()
        val unlocks = AtomicInteger()
    }

    private fun runUnlock(leaveDuringCheck: Boolean): Probe {
        val probe = Probe()
        var shown by mutableStateOf(true)
        compose.setContent {
            DashtanDarkRtlTheme {
                if (shown) PinUnlockScreen(
                    vaultState = locked,
                    prepareSession = { _, _ ->
                        probe.checking.countDown()
                        probe.release.await(10, TimeUnit.SECONDS) // the slow key work of a cheap phone
                        ({ probe.opens.incrementAndGet(); null })
                    },
                    onUnlockReal = { probe.unlocks.incrementAndGet() },
                    onUnlockDecoy = { probe.unlocks.incrementAndGet() },
                )
            }
        }
        compose.onNode(hasSetTextAction()).performTextInput(pin)
        compose.onNodeWithText(I18n.t("lockScreen.dialog.unlockButton")).performClick()
        assertTrue("the PIN check never reached the key work", probe.checking.await(10, TimeUnit.SECONDS))
        if (leaveDuringCheck) { shown = false; compose.waitForIdle() }
        probe.release.countDown()
        Thread.sleep(300)
        compose.waitForIdle()
        return probe
    }

    @Test fun aScreenRebuiltDuringThePinCheckOpensNothing() {
        val probe = runUnlock(leaveDuringCheck = true)
        assertEquals("the vault was opened behind a screen that is gone", 0, probe.opens.get())
        assertEquals(0, probe.unlocks.get())
    }

    @Test fun aScreenStillThereOpensTheVaultAndUnlocks() {
        val probe = runUnlock(leaveDuringCheck = false)
        assertEquals(1, probe.opens.get())
        assertEquals(1, probe.unlocks.get())
    }
}
