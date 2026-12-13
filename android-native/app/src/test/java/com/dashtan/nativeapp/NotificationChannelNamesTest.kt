package com.dashtan.nativeapp

import android.app.NotificationManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.NativeNotificationDispatcher
import com.dashtan.nativeapp.ui.AppContent
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Android's own notification settings list the three channels by name. They were Persian literals
 * in every language until 2026-11-05; they now come from the `notif.channel.*` keys and follow her
 * language when it changes (ensureChannels renames existing channels).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class NotificationChannelNamesTest {
    private fun names(ctx: Context): Map<String, Pair<String, String?>> {
        val mgr = ctx.getSystemService(NotificationManager::class.java)
        return mgr.notificationChannels.associate { it.id to (it.name.toString() to it.description) }
    }

    @Test fun channelNamesFollowHerLanguage() {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        AppContent.init(ctx)
        val prev = I18n.locale
        try {
            for (locale in listOf("en", "fa", "fr")) {
                I18n.setLocale(locale)
                NativeNotificationDispatcher.ensureChannels(ctx)
                val got = names(ctx)
                for ((id, stem) in listOf(NativeNotificationDispatcher.CHANNEL_DISCREET to "daily",
                    NativeNotificationDispatcher.CHANNEL_CYCLE to "cycle", NativeNotificationDispatcher.CHANNEL_CLINICAL to "health")) {
                    assertEquals("$locale $id", I18n.t("notif.channel.$stem.name") to I18n.t("notif.channel.$stem.description"), got[id])
                }
            }
            I18n.setLocale("en")
            assertEquals("Daily reminders", names(ctx)[NativeNotificationDispatcher.CHANNEL_DISCREET]!!.first.let {
                NativeNotificationDispatcher.ensureChannels(ctx); names(ctx)[NativeNotificationDispatcher.CHANNEL_DISCREET]!!.first })
        } finally { I18n.setLocale(prev) }
    }
}
