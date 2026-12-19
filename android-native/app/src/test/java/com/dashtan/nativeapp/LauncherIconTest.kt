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

/** The launcher icon (2026-11-12; three choices since 2026-12-18): exactly one launcher entry at any time. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class LauncherIconTest {
    private val ctx: Context get() = ApplicationProvider.getApplicationContext()
    private fun state(alias: String) = ctx.packageManager.getComponentEnabledSetting(ComponentName(ctx.packageName, alias))
    private fun launcherEntries(): List<String> = ctx.packageManager.queryIntentActivities(
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(ctx.packageName), 0,
    ).map { it.activityInfo.name }

    @Test fun aFreshInstallShowsTheMascotUnderTheAppsOwnName() {
        assertEquals(LauncherIcon.MASCOT, LauncherIcon.current(ctx))
        assertFalse(LauncherIcon.isDisguised(ctx))
        assertEquals(listOf(LauncherIcon.DEFAULT_ALIAS), launcherEntries())
    }

    @Test fun everyChoiceIsTheOnlyLauncherEntryAndRoundTrips() {
        for (choice in LauncherIcon.CHOICES + LauncherIcon.MASCOT + LauncherIcon.DISGUISED + LauncherIcon.LETTER) {
            LauncherIcon.set(ctx, choice)
            assertEquals(choice, LauncherIcon.current(ctx))
            assertEquals(choice == LauncherIcon.DISGUISED, LauncherIcon.isDisguised(ctx))
            assertEquals(listOf(LauncherIcon.aliasFor(choice)), launcherEntries())
            assertEquals(PackageManager.COMPONENT_ENABLED_STATE_ENABLED, state(LauncherIcon.aliasFor(choice)))
        }
    }

    @Test fun theNewEntryIsEnabledBeforeTheOthersAreDisabled() {
        for (choice in LauncherIcon.CHOICES) {
            val order = LauncherIcon.writeOrder(choice)
            assertEquals(3, order.size)
            assertEquals(LauncherIcon.aliasFor(choice) to true, order.first())
            assertTrue("every later write must disable", order.drop(1).none { it.second })
            assertEquals(3, order.map { it.first }.toSet().size)
        }
    }

    @Test fun eachChoiceHasItsOwnPreviewAndSpokenName() {
        val previews = LauncherIcon.CHOICES.map { com.dashtan.nativeapp.ui.launcherPreviewLayers(it) }
        assertEquals(3, previews.map { it.first }.toSet().size)
        val fa = File("src/main/assets/i18n/fa.json").readText()
        for (choice in LauncherIcon.CHOICES) {
            val key = com.dashtan.nativeapp.ui.launcherIconAriaKey(choice)
            assertTrue("$key missing from the bundle", fa.contains("\"$key\""))
        }
    }

    @Test fun theDisguisedNameIsNotTheAppName() {
        assertNotEquals(LauncherIcon.launcherLabel(ctx, false), LauncherIcon.launcherLabel(ctx, true))
        assertFalse(LauncherIcon.launcherLabel(ctx, true).contains(LauncherIcon.launcherLabel(ctx, false)))
    }

    /** Source guards: the manifest wiring and the decoy gate cannot be seen by the checks above. */
    @Test fun theManifestHasOnlyTheThreeAliasesAsLauncherEntries() {
        val m = File("src/main/AndroidManifest.xml").readText()
        val main = Regex("""<activity\s+android:name="\.ui\.MainActivity"[\s\S]*?(/>|</activity>)""").find(m)!!.value
        assertFalse("MainActivity must not be a launcher entry itself", main.contains("category.LAUNCHER"))
        assertEquals(3, Regex("android.intent.category.LAUNCHER").findAll(m).count())
        val default = Regex("""<activity-alias\s+android:name="\.LauncherDefault"[\s\S]*?</activity-alias>""").find(m)!!.value
        assertTrue(default.contains("""android:enabled="true""""))
        assertTrue(default.contains("@mipmap/ic_launcher\""))
        val letter = Regex("""<activity-alias\s+android:name="\.LauncherLetter"[\s\S]*?</activity-alias>""").find(m)!!.value
        assertTrue(letter.contains("""android:enabled="false""""))
        assertTrue(letter.contains("@mipmap/ic_launcher_letter"))
        assertTrue(letter.contains("@string/widget_neutral_title"))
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
        for (choice in listOf(LauncherIcon.DISGUISED, LauncherIcon.MASCOT, LauncherIcon.LETTER, LauncherIcon.DISGUISED)) {
            LauncherIcon.set(ctx, choice)
            val disguised = choice == LauncherIcon.DISGUISED
            for (p in providers) assertEquals(
                "${p::class.simpleName} title, disguised=$disguised",
                LauncherIcon.launcherLabel(ctx, disguised), widgetTitle(p),
            )
        }
    }

    @Test fun switchingTheIconRedrawsPlacedWidgets() {
        val s = File("src/main/java/com/dashtan/nativeapp/ui/SettingsScreen.kt").readText()
        val row = Regex("""LauncherIcon\.set\(ctx, id\)[\s\S]{0,400}?\n                            \}""").find(s)!!.value
        assertTrue("the switch must redraw placed widgets", row.contains("NativeWidgetStore.refreshAll(ctx)"))
    }

    @Test fun aWipeLeavesTheChoiceAlone() {
        val wipeCode = File("src/main/java/com/dashtan/nativeapp/ui/MainActivity.kt").readText()
        assertFalse("the wipe must not change the home screen in front of whoever prompted it", wipeCode.contains("LauncherIcon.set("))
    }
}
