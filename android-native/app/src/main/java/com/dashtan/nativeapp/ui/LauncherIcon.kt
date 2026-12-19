package com.dashtan.nativeapp.ui

import android.app.Activity
import android.app.ActivityManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

/**
 * The launcher icon (2026-11-12; three choices since 2026-12-18): the mascot's face, the «د», or a
 * disguised icon. The disguise is a native capability the PWA does not have (a web app cannot change
 * its home-screen icon). Three `<activity-alias>` entries of MainActivity, exactly one enabled. The PackageManager's component state IS the setting: no vault field, so nothing to back
 * up, and the choice survives a wipe like the theme and the language do (a home screen that changes
 * in front of whoever prompted the wipe would announce it). Absent under decoy.
 *
 * What it does NOT hide, and the setting's description says so: Android's own settings and the
 * notification header show the application label, and the launcher's widget list shows the app's
 * name (a receiver's android:label is static). A PLACED widget's title follows the choice
 * (`currentLabel`, 2026-12-02): before that, a «دشتان» widget beside a disguised icon undid the disguise.
 */
object LauncherIcon {
    // Three choices since 2026-12-18: the mascot's face (the default), the «د», and the
    // disguised icon. Each is one alias; the alias NAMES are what the PackageManager remembers, so
    // they never change: .LauncherDefault was the «د» until 2026-12-18 and is the mascot now (an
    // existing install moves to the mascot with the update), .LauncherLetter is the «د».
    const val MASCOT = "mascot"
    const val LETTER = "letter"
    const val DISGUISED = "disguised"
    val CHOICES = listOf(MASCOT, LETTER, DISGUISED)

    const val DEFAULT_ALIAS = "com.dashtan.nativeapp.LauncherDefault"
    const val LETTER_ALIAS = "com.dashtan.nativeapp.LauncherLetter"
    const val DISGUISED_ALIAS = "com.dashtan.nativeapp.LauncherDisguised"

    fun aliasFor(choice: String): String = when (choice) {
        LETTER -> LETTER_ALIAS
        DISGUISED -> DISGUISED_ALIAS
        else -> DEFAULT_ALIAS
    }

    private fun component(ctx: Context, alias: String) = ComponentName(ctx.packageName, alias)

    /** The writes for a choice: the alias being shown is enabled BEFORE the others are disabled,
     *  so there is never a moment with no launcher entry. */
    fun writeOrder(choice: String): List<Pair<String, Boolean>> {
        val shown = aliasFor(choice)
        return listOf(shown to true) + listOf(DEFAULT_ALIAS, LETTER_ALIAS, DISGUISED_ALIAS).filter { it != shown }.map { it to false }
    }

    private fun enabled(ctx: Context, alias: String) =
        ctx.packageManager.getComponentEnabledSetting(component(ctx, alias)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED

    /** The choice in effect. The two non-default aliases are off in the manifest, so only an explicit
     *  ENABLED state selects them; anything else is the mascot. */
    fun current(ctx: Context): String = when {
        enabled(ctx, DISGUISED_ALIAS) -> DISGUISED
        enabled(ctx, LETTER_ALIAS) -> LETTER
        else -> MASCOT
    }

    fun isDisguised(ctx: Context): Boolean = current(ctx) == DISGUISED

    fun set(ctx: Context, choice: String) {
        val pm = ctx.packageManager
        for ((alias, on) in writeOrder(choice)) {
            val state = if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            pm.setComponentEnabledSetting(component(ctx, alias), state, PackageManager.DONT_KILL_APP)
        }
    }

    /** The name the launcher shows for the current choice (also the recent-apps title). */
    fun launcherLabel(ctx: Context, disguised: Boolean): String =
        ctx.getString(if (disguised) com.dashtan.nativeapp.R.string.launcher_disguised_label else com.dashtan.nativeapp.R.string.widget_neutral_title)

    /** The name for the CURRENT choice: the launcher entry's name, and the placed widgets' title. */
    fun currentLabel(ctx: Context): String = launcherLabel(ctx, isDisguised(ctx))

    /** The recent-apps card takes the application label unless told otherwise; follow the disguise there too. */
    @Suppress("DEPRECATION")
    fun applyTaskLabel(activity: Activity) {
        activity.setTaskDescription(ActivityManager.TaskDescription(launcherLabel(activity, isDisguised(activity))))
    }
}
