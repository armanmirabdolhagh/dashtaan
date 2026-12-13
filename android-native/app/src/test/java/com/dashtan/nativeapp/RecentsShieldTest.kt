package com.dashtan.nativeapp

import android.view.WindowManager
import com.dashtan.nativeapp.notifications.NativeVaultCipher
import com.dashtan.nativeapp.notifications.NativeVaultPersistence
import com.dashtan.nativeapp.security.InMemoryVaultCipher
import com.dashtan.nativeapp.ui.MainActivity
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Recent apps must not show a picture of her screen (2026-11-12). Android 13+ uses
 * setRecentsScreenshotEnabled(false); older phones get FLAG_SECURE only while the app is in the background,
 * so her own screenshots still work while she uses it.
 */
@RunWith(RobolectricTestRunner::class)
class RecentsShieldTest {
    @Before fun setUp() {
        NativeVaultCipher.testOverride = InMemoryVaultCipher()
        NativeVaultPersistence.wipe(null)
    }

    @After fun tearDown() {
        NativeVaultPersistence.wipe(null)
        NativeVaultCipher.testOverride = null
    }

    private fun secure(a: MainActivity) = a.window.attributes.flags and WindowManager.LayoutParams.FLAG_SECURE != 0

    @Config(sdk = [32])
    @Test fun anOlderPhoneHidesTheScreenWhileInTheBackgroundOnly() {
        val c = Robolectric.buildActivity(MainActivity::class.java).setup()
        assertEquals("in use: her screenshots work", false, secure(c.get()))
        c.pause()
        assertEquals("leaving: no picture in recent apps", true, secure(c.get()))
        c.resume()
        assertEquals(false, secure(c.get()))
    }

    @Config(sdk = [34])
    @Test fun android13AndLaterNeverNeedTheFlag() {
        val c = Robolectric.buildActivity(MainActivity::class.java).setup()
        c.pause()
        assertEquals(false, secure(c.get()))
    }
}
