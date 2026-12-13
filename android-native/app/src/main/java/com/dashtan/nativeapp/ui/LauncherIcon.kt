package com.dashtan.nativeapp.ui

import android.app.Activity
import android.app.ActivityManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager

/**
 * The disguised launcher icon (2026-11-12): a native capability the PWA does not have (a web app
 * cannot change its home-screen icon). Two `<activity-alias>` entries of MainActivity, exactly one
 * enabled. The PackageManager's component state IS the setting: no vault field, so nothing to back
 * up, and the choice survives a wipe like the theme and the language do (a home screen that changes
 * in front of whoever prompted the wipe would announce it). Absent under decoy.
 *
 * What it does NOT hide, and the setting's description says so: Android's own settings and the
 * notification header show the application label, and the launcher's widget list shows the app's
 * name (a receiver's android:label is static). A PLACED widget's title follows the choice
 * (`currentLabel`, 2026-12-02): before that, a «دشتان» widget beside a disguised icon undid the disguise.
 */
object LauncherIcon {
    const val DEFAULT_ALIAS = "com.dashtan.nativeapp.LauncherDefault"
    const val DISGUISED_ALIAS = "com.dashtan.nativeapp.LauncherDisguised"

    private fun component(ctx: Context, alias: String) = ComponentName(ctx.packageName, alias)

    /** Order of the two writes: the alias being shown is enabled BEFORE the other is disabled. */
    fun writeOrder(disguised: Boolean): List<Pair<String, Boolean>> =
        if (disguised) listOf(DISGUISED_ALIAS to true, DEFAULT_ALIAS to false)
        else listOf(DEFAULT_ALIAS to true, DISGUISED_ALIAS to false)

    fun isDisguised(ctx: Context): Boolean =
        ctx.packageManager.getComponentEnabledSetting(component(ctx, DISGUISED_ALIAS)) ==
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED

    fun setDisguised(ctx: Context, disguised: Boolean) {
        val pm = ctx.packageManager
        for ((alias, enabled) in writeOrder(disguised)) {
            val state = if (enabled) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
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
