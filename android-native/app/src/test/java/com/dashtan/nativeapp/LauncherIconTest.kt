package com.dashtan.nativeapp

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.ui.LauncherIcon
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/** The disguised launcher icon (2026-11-12): two aliases, exactly one launcher entry at any time. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class LauncherIconTest {
    private val ctx: Context get() = ApplicationProvider.getApplicationContext()
    private fun state(alias: String) = ctx.packageManager.getComponentEnabledSetting(ComponentName(ctx.packageName, alias))
    private fun launcherEntries(): List<String> = ctx.packageManager.queryIntentActivities(
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(ctx.packageName), 0,
    ).map { it.activityInfo.name }

    @Test fun aFreshInstallShowsTheAppUnderItsOwnName() {
        assertFalse(LauncherIcon.isDisguised(ctx))
        assertEquals(listOf(LauncherIcon.DEFAULT_ALIAS), launcherEntries())
    }

    @Test fun disguisingSwapsTheLauncherEntryAndBack() {
        LauncherIcon.setDisguised(ctx, true)
        assertTrue(LauncherIcon.isDisguised(ctx))
        assertEquals(PackageManager.COMPONENT_ENABLED_STATE_ENABLED, state(LauncherIcon.DISGUISED_ALIAS))
        assertEquals(PackageManager.COMPONENT_ENABLED_STATE_DISABLED, state(LauncherIcon.DEFAULT_ALIAS))
        assertEquals(listOf(LauncherIcon.DISGUISED_ALIAS), launcherEntries())

        LauncherIcon.setDisguised(ctx, false)
        assertFalse(LauncherIcon.isDisguised(ctx))
        assertEquals(listOf(LauncherIcon.DEFAULT_ALIAS), launcherEntries())
    }

    @Test fun theNewEntryIsEnabledBeforeTheOldOneIsDisabled() {
        for (disguised in listOf(true, false)) {
            val order = LauncherIcon.writeOrder(disguised)
            assertEquals(2, order.size)
            assertTrue("first write must enable", order.first().second)
            assertFalse("second write must disable", order.last().second)
            assertEquals(if (disguised) LauncherIcon.DISGUISED_ALIAS else LauncherIcon.DEFAULT_ALIAS, order.first().first)
        }
    }

    @Test fun theDisguisedNameIsNotTheAppName() {
        assertNotEquals(LauncherIcon.launcherLabel(ctx, false), LauncherIcon.launcherLabel(ctx, true))
        assertFalse(LauncherIcon.launcherLabel(ctx, true).contains(LauncherIcon.launcherLabel(ctx, false)))
    }

    /** Source guards: the manifest wiring and the decoy gate cannot be seen by the checks above. */
    @Test fun theManifestHasOnlyTheTwoAliasesAsLauncherEntries() {
        val m = File("src/main/AndroidManifest.xml").readText()
        val main = Regex("""<activity\s+android:name="\.ui\.MainActivity"[\s\S]*?(/>|</activity>)""").find(m)!!.value
        assertFalse("MainActivity must not be a launcher entry itself", main.contains("category.LAUNCHER"))
        assertEquals(2, Regex("android.intent.category.LAUNCHER").findAll(m).count())
        val disguised = Regex("""<activity-alias\s+android:name="\.LauncherDisguised"[\s\S]*?</activity-alias>""").find(m)!!.value
        assertTrue(disguised.contains("""android:enabled="false""""))
        assertTrue(disguised.contains("@mipmap/ic_launcher_disguised"))
        assertFalse(disguised.contains("@string/widget_neutral_title"))
    }

    @Test fun theSettingIsAbsentUnderDecoy() {
        val s = File("src/main/java/com/dashtan/nativeapp/ui/SettingsScreen.kt").readText()
        val calls = Regex("""(.*)LauncherIconRow\(\)""").findAll(s).map { it.groupValues[1] }.filter { !it.contains("fun ") }.toList()
        assertEquals(1, calls.size)
        assertTrue("LauncherIconRow must be gated on !req.isDecoy", calls.single().contains("if (!req.isDecoy)"))
    }

    /** What a placed widget shows as its title, applied for real (RemoteViews.apply), not read from source. */
    private fun widgetTitle(provider: com.dashtan.nativeapp.notifications.BaseDashtanWidgetProvider): String {
        val root = provider.buildViews(ctx).apply(ctx, android.widget.FrameLayout(ctx))
        return root.findViewById<android.widget.TextView>(com.dashtan.nativeapp.R.id.widget_neutral).text.toString()
    }

    @Test fun bothWidgetsTitleFollowTheLauncherIcon() {
        val providers = listOf(
            com.dashtan.nativeapp.notifications.QuickLogWidgetProvider(),
            com.dashtan.nativeapp.notifications.CycleWidgetProvider(),
        )
        for (disguised in listOf(true, false, true)) {
            LauncherIcon.setDisguised(ctx, disguised)
            for (p in providers) assertEquals(
                "${p::class.simpleName} title, disguised=$disguised",
                LauncherIcon.launcherLabel(ctx, disguised), widgetTitle(p),
            )
        }
    }

    @Test fun switchingTheIconRedrawsPlacedWidgets() {
        val s = File("src/main/java/com/dashtan/nativeapp/ui/SettingsScreen.kt").readText()
        val row = Regex("""LauncherIcon\.setDisguised\(ctx, next\)[\s\S]{0,400}?\n            \}""").find(s)!!.value
        assertTrue("the switch must redraw placed widgets", row.contains("NativeWidgetStore.refreshAll(ctx)"))
    }

    @Test fun aWipeLeavesTheChoiceAlone() {
        val wipeCode = File("src/main/java/com/dashtan/nativeapp/ui/MainActivity.kt").readText()
        assertFalse("the wipe must not change the home screen in front of whoever prompted it", wipeCode.contains("setDisguised("))
    }
}
