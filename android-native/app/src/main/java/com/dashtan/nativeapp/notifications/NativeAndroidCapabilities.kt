package com.dashtan.nativeapp.notifications

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.dashtan.nativeapp.R
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.ui.LauncherIcon
import com.dashtan.nativeapp.ui.MainActivity
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Calendar
import java.util.LinkedHashSet

/**
 * Native Android capabilities unlocked by moving from the PWA/Capacitor wrapper to pure Kotlin:
 *
 * 1. **Zero-Server Offline Background Notification Scheduling (`DashtanNotificationScheduler` & `DashtanNotificationReceiver`)**:
 *    - Eliminates the PWA's external Cloudflare Web Push wake-up relay (`src/pushRelay.js`).
 *    - Schedules 100% offline local `AlarmManager` evaluations at 09:00 (morning dated/clinical alerts)
 *      and 20:00 (evening `daily_log` check), and re-registers automatically across device reboots
 *      (`ACTION_BOOT_COMPLETED`), app updates (`ACTION_MY_PACKAGE_REPLACED`), and clock/timezone changes.
 *
 * 2. **Coercion-Safe Android Notification Channels & Lockscreen Redaction (`NativeNotificationDispatcher`)**:
 *    - Registers dedicated Android 8.0+ `NotificationChannel`s (`dashtan_discreet_reminders`,
 *      `dashtan_cycle_alerts`, `dashtan_clinical_nudges`).
 *    - Attaches a neutral `.setPublicVersion(...)` notification («دشتان — یک یادآوری تازه در برنامه داری»)
 *      with `VISIBILITY_PRIVATE` / `VISIBILITY_SECRET` so even if a user enables detailed notifications
 *      inside the app (`hideContent = false`), the **Android lockscreen** never leaks cycle or clinical text.
 *    - Provides `cancelAllOnDecoyOrWipe(context)` so entering Decoy Mode or running `wipeAll()`
 *      immediately purges any previously posted notification from the Android status bar / shade.
 *
 * 3. **Native Home-Screen AppWidgets (`QuickLogWidgetProvider`, `CycleWidgetProvider`, `MascotWidgetProvider`, `NativeWidgetStore`)**:
 *    - `QuickLogWidgetProvider` (Discreet Widget) contains no code path that reads `line1`, `line2`, or `detail`.
 *    - `CycleWidgetProvider` (Detailed Widget) renders cycle status only when `detailFreshFor(context, today)`
 *      holds, falling back to the neutral layout past midnight or under decoy mode.
 *
 * 4. **Health Connect Permission Rationale Deep-Link (`PermissionsRationaleActivity`)**:
 *    - Handles `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` and Android 14+
 *      `android.intent.action.VIEW_PERMISSION_USAGE` (`HEALTH_PERMISSIONS`), forwarding directly into
 *      `MainActivity` with `EXTRA_OPEN_PRIVACY_POLICY = true`.
 */
object NativeNotificationDispatcher {

    const val CHANNEL_DISCREET = "dashtan_discreet_reminders"
    const val CHANNEL_CYCLE = "dashtan_cycle_alerts"
    const val CHANNEL_CLINICAL = "dashtan_clinical_nudges"

    private const val PREFS_NOTIF = "dashtan_native_notif"
    private const val KEY_LEGACY_FIRED_PREFIX = "fired_"
    private const val KEY_FIRED_SEALED = "firedSealed"

    /**
     * Creates the three channels, or renames them: Android keeps a channel's importance and her own
     * changes to it, but takes a new name and description on every call. Called after the app's
     * language is set (MainActivity on start and on a language change, the receiver before it posts),
     * so Android's notification settings show the names in her language (`notif.channel.*` keys).
     */
    fun ensureChannels(context: Context) {
        val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val t = { key: String -> com.dashtan.nativeapp.i18n.I18n.t(key) }

        val discreetChannel = NotificationChannel(
            CHANNEL_DISCREET,
            t("notif.channel.daily.name"),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = t("notif.channel.daily.description")
            lockscreenVisibility = Notification.VISIBILITY_SECRET
            setShowBadge(false)
        }

        val cycleChannel = NotificationChannel(
            CHANNEL_CYCLE,
            t("notif.channel.cycle.name"),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = t("notif.channel.cycle.description")
            lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        }

        val clinicalChannel = NotificationChannel(
            CHANNEL_CLINICAL,
            t("notif.channel.health.name"),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = t("notif.channel.health.description")
            lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        }

        mgr.createNotificationChannels(listOf(discreetChannel, cycleChannel, clinicalChannel))
    }

    fun hasNotificationPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            NotificationManagerCompat.from(context).areNotificationsEnabled()
        }
    }

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NOTIF, Context.MODE_PRIVATE)

    /**
     * Which pushes already went out today. The ids name the alert («pregnancyDangerSign», …), so the
     * set is kept SEALED with the vault key as one value, never as readable keys (2026-11-12; until
     * then every alert left a `fired_<id>=<date>` line in plain preferences). Only today's ids are
     * kept. A set that will not open (the key was destroyed by a wipe) reads as empty.
     */
    fun firedTodayIds(context: Context, todayIso: String): Set<String> =
        readFired(context).filterValues { it == todayIso }.keys

    fun markFiredToday(context: Context, id: String, todayIso: String) {
        val today = readFired(context).filterValues { it == todayIso } + (id to todayIso)
        val obj = kotlinx.serialization.json.JsonObject(today.mapValues { kotlinx.serialization.json.JsonPrimitive(it.value) })
        val sealed = NativeVaultCipher.get().seal(obj.toString().toByteArray(Charsets.UTF_8))
        val edit = prefs(context).edit()
        // Drop the pre-2026-11-12 readable `fired_<id>` lines.
        prefs(context).all.keys.filter { it.startsWith(KEY_LEGACY_FIRED_PREFIX) }.forEach { edit.remove(it) }
        edit.putString(KEY_FIRED_SEALED, java.util.Base64.getEncoder().encodeToString(sealed)).apply()
    }

    private fun readFired(context: Context): Map<String, String> = runCatching {
        val b64 = prefs(context).getString(KEY_FIRED_SEALED, null) ?: return emptyMap()
        val plain = NativeVaultCipher.get().open(java.util.Base64.getDecoder().decode(b64)).toString(Charsets.UTF_8)
        kotlinx.serialization.json.Json.parseToJsonElement(plain).let { it as kotlinx.serialization.json.JsonObject }
            .mapValues { (it.value as kotlinx.serialization.json.JsonPrimitive).content }
    }.getOrDefault(emptyMap())

    /**
     * Posts a notification using Android's `setPublicVersion` lockscreen redaction so the locked
     * screen never reveals cycle or clinical details even when `payload.isDiscreet == false`.
     * Delegates directly to `dispatchNotification` to avoid duplicate PendingIntent/Notification allocations.
     */
    fun showNotification(context: Context, payload: NotificationsAndWidgets.NotificationPayload): Boolean =
        dispatchNotification(context, payload, DateCore.todayISO()) is
            NotificationsAndWidgets.NotificationDispatchOutcome.Posted

    fun dispatchNotification(
        context: Context,
        payload: NotificationsAndWidgets.NotificationPayload,
        todayIso: String = DateCore.todayISO()
    ): NotificationsAndWidgets.NotificationDispatchOutcome {
        if (!hasNotificationPermission(context)) {
            return NotificationsAndWidgets.NotificationDispatchOutcome.PermissionDenied
        }
        ensureChannels(context)
        if (firedTodayIds(context, todayIso).contains(payload.id)) {
            return NotificationsAndWidgets.NotificationDispatchOutcome.SkippedAlreadyFired
        }

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingOpen = PendingIntent.getActivity(
            context,
            payload.nativeId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val publicNotification = NotificationCompat.Builder(context, CHANNEL_DISCREET)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(payload.publicTitle)
            .setContentText(payload.publicBody)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        val visibility = if (payload.isDiscreet) {
            NotificationCompat.VISIBILITY_SECRET
        } else {
            NotificationCompat.VISIBILITY_PRIVATE
        }

        val notification = NotificationCompat.Builder(context, payload.channelId)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(payload.title)
            .setContentText(payload.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(payload.body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(visibility)
            .setPublicVersion(publicNotification)
            .setContentIntent(pendingOpen)
            .setAutoCancel(true)
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(payload.nativeId, notification)
            markFiredToday(context, payload.id, todayIso)
            NotificationsAndWidgets.NotificationDispatchOutcome.Posted(payload.nativeId)
        } catch (secEx: SecurityException) {
            NotificationsAndWidgets.NotificationDispatchOutcome.SecurityBlocked(
                secEx.message ?: "POST_NOTIFICATIONS security exception"
            )
        }
    }

    /**
     * Immediately cancels all active notifications from the Android notification shade and wipes
     * the fired-history preferences. Must be called on Decoy PIN entry and `wipeAll()`.
     */
    @Suppress("ApplySharedPref")
    fun cancelAllOnDecoyOrWipe(context: Context) {
        NotificationManagerCompat.from(context).cancelAll()
        prefs(context).edit().clear().commit()
    }
}

/**
 * Schedules 100% offline local daily alarms via Android's `AlarmManager`, replacing the PWA's
 * Cloudflare Worker Web Push wake-up relay: five past her start hour (dated alerts) and five past her
 * daily-log hour (09:05 and 20:05 by default). Re-scheduled whenever she changes either hour.
 */
object DashtanNotificationScheduler {

    const val ACTION_EVALUATE_NOTIFICATIONS = "com.dashtan.nativeapp.action.EVALUATE_NOTIFICATIONS"
    private const val REQ_MORNING_ALARM = 4101
    private const val REQ_EVENING_ALARM = 4102
    /** Five past the hour, so the check runs inside the hour it belongs to. */
    private const val CHECK_MINUTE = 5

    /** The two alarm hours for her settings: her start hour and her daily-log hour. */
    fun alarmHours(settings: NotificationsAndWidgets.NotificationSettings): Pair<Int, Int> =
        NotificationsAndWidgets.reminderHours(settings).let { it.from to it.dailyLog }

    /**
     * Arms the NEXT morning and evening check, each a one-shot alarm. The receiver calls this again
     * every time one fires, and the app on every start, so the chain re-arms itself.
     *
     * Until 2026-11-12 these were `setInexactRepeating(INTERVAL_DAY)`. Android may deliver an inexact
     * REPEATING alarm as late as 75% of its interval (about 18 hours for a daily one), and a check that
     * lands outside her hours [from, until) sends nothing that day. A one-shot `setAndAllowWhileIdle`
     * still runs in Doze, and from Android 12 its delivery window is capped at one hour. An exact alarm
     * would need SCHEDULE_EXACT_ALARM, which Android 14 denies by default and which adds a permission
     * she would see; not taken.
     */
    fun scheduleDailyChecks(context: Context, settings: NotificationsAndWidgets.NotificationSettings) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val (morning, evening) = alarmHours(settings)
        val now = System.currentTimeMillis()
        // Same request codes, so a new hour replaces the old alarm instead of adding one.
        scheduleNext(context, alarmManager, nextTriggerMillis(now, morning, CHECK_MINUTE), REQ_MORNING_ALARM)
        scheduleNext(context, alarmManager, nextTriggerMillis(now, evening, CHECK_MINUTE), REQ_EVENING_ALARM)
    }

    /** The next local [hourOfDay]:[minute] strictly after [nowMillis] (today if still ahead, else tomorrow). */
    fun nextTriggerMillis(
        nowMillis: Long,
        hourOfDay: Int,
        minute: Int,
        zone: java.util.TimeZone = java.util.TimeZone.getDefault()
    ): Long {
        require(hourOfDay in 0..23 && minute in 0..59) { "bad alarm time $hourOfDay:$minute" }
        val cal = Calendar.getInstance(zone).apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, hourOfDay)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= nowMillis) add(Calendar.DAY_OF_YEAR, 1)
        }
        return cal.timeInMillis
    }

    fun cancelDailyChecks(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        for (req in listOf(REQ_MORNING_ALARM, REQ_EVENING_ALARM)) {
            val pi = PendingIntent.getBroadcast(
                context,
                req,
                Intent(context, DashtanNotificationReceiver::class.java).apply {
                    action = ACTION_EVALUATE_NOTIFICATIONS
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.cancel(pi)
        }
    }

    private fun scheduleNext(context: Context, alarmManager: AlarmManager, atMillis: Long, requestCode: Int) {
        val intent = Intent(context, DashtanNotificationReceiver::class.java).apply {
            action = ACTION_EVALUATE_NOTIFICATIONS
        }
        val pi = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis, pi)
    }
}

/**
 * BroadcastReceiver that re-schedules local notification alarms on device boot, app update, or
 * clock/timezone changes, and runs widget refresh + notification checks on alarm ticks.
 */
/**
 * The vault on this phone: [com.dashtan.nativeapp.security.VaultFileStore] under
 * `filesDir/vault/` (app-private; excluded from cloud backup and device transfer by
 * res/xml/data_extraction_rules.xml), with an in-process cache.
 *
 * Builds before 2026-10-21 wrote a lossy summary into two SharedPreferences files (see
 * [readStateFromPrefs]); the first load after upgrading moves whatever they hold into the new
 * store and clears them, so an existing user keeps what the old build managed to save.
 */
/**
 * The one [VaultCipher] the app's stores use: the Android Keystore key. Robolectric has no Android
 * Keystore, so Robolectric tests set [testOverride] to an [InMemoryVaultCipher]; nothing else may.
 */
object NativeVaultCipher {
    @Volatile
    var testOverride: com.dashtan.nativeapp.security.VaultCipher? = null
    private val keystore by lazy { com.dashtan.nativeapp.security.KeystoreVaultCipher() }

    fun get(): com.dashtan.nativeapp.security.VaultCipher = testOverride ?: keystore
}

object NativeVaultPersistence {
    private const val PREFS_PRIMARY = "dashtan_vault_primary"
    private const val PREFS_MIRROR = "dashtan_vault_mirror"
    private const val VAULT_DIR = "vault"
    private const val ATTACHMENTS_DIR = "attachments"
    private val planWriter = java.util.concurrent.Executors.newSingleThreadExecutor()

    @Volatile
    private var cached: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? = null
    @Volatile
    private var lastRevision = 0L
    @Volatile
    private var vault: com.dashtan.nativeapp.security.PinVault? = null

    private fun files(context: Context) = context.applicationContext.filesDir

    /** One PinVault per process: it holds the open data key, if any (security/PinVault.kt). */
    private fun pinVault(context: Context): com.dashtan.nativeapp.security.PinVault =
        vault ?: synchronized(this) {
            vault ?: com.dashtan.nativeapp.security.PinVault(
                java.io.File(files(context), VAULT_DIR), NativeVaultCipher.get(), java.io.File(files(context), ATTACHMENTS_DIR),
            ).also { vault = it }
        }

    private fun fileStore(context: Context) =
        com.dashtan.nativeapp.security.VaultFileStore(java.io.File(files(context), VAULT_DIR), NativeVaultCipher.get())

    // Monotonic even if the clock moves backwards, so the newest write always wins on load.
    private fun nextRevision(): Long = maxOf(System.currentTimeMillis(), lastRevision + 1).also { lastRevision = it }

    fun mode(context: Context): com.dashtan.nativeapp.security.PinVault.Mode = pinVault(context).mode()

    /** True when her real data is closed (locked, or decoy): the background check then sends from the plan. */
    fun realDataClosed(context: Context): Boolean =
        mode(context).let { it == com.dashtan.nativeapp.security.PinVault.Mode.LOCKED || it == com.dashtan.nativeapp.security.PinVault.Mode.DECOY }

    fun attachmentCipher(context: Context): com.dashtan.nativeapp.security.VaultCipher = pinVault(context).attachmentCipher()

    fun saveVaultState(
        context: Context?,
        state: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
    ) {
        cached = state
        if (context == null) return
        pinVault(context).save(state, nextRevision())
    }

    /**
     * What the app may hold now: the whole vault when it is open (or has no PIN layer), the decoy copy under
     * decoy, and only the shell while locked (PinVault).
     */
    fun loadVaultState(
        context: Context?,
        defaultState: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState =
            com.dashtan.nativeapp.security.CoercionSafeStore.VaultState()
    ): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState {
        cached?.let { return it }
        if (context == null) return defaultState
        val v = pinVault(context)
        val noLayer = v.mode() == com.dashtan.nativeapp.security.PinVault.Mode.NO_PIN_LAYER
        val restored = v.load() ?: (if (noLayer) migrateLegacyPrefs(context, defaultState) else null) ?: defaultState
        // A vault written before 2026-11-12 is plain JSON: seal it on the first read.
        if (noLayer) fileStore(context).sealLegacyPlaintext()
        cached = restored
        return restored
    }

    /**
     * The real PIN was accepted: opens her data (merging what was edited under decoy, and the cadence of what
     * the plan sent) and returns it. Slow (PBKDF2): never on the main thread.
     */
    fun openReal(context: Context, pin: String): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? = prepareReal(context, pin)()

    /**
     * [openReal] in two halves, for the lock screen. Call this off the main thread: it does the slow key work and
     * changes nothing, so the vault stays locked. The function it returns opens her data; call it on the main thread,
     * and only while the screen that asked is still there. A rotation during the PIN check rebuilds the screen, and
     * a key opened behind the new one let its shell overwrite her vault (PinVault.unwrapReal, 2026-12-26).
     * Without a PIN layer the work is done here: nothing is locked, so a rebuilt screen holds her whole vault anyway.
     */
    fun prepareReal(context: Context, pin: String): () -> com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? {
        val v = pinVault(context)
        val key = v.unwrapReal(pin)
        if (key == null) {
            val legacy = finishReal(v, v.openReal(pin, System.currentTimeMillis(), nextRevision()))
            return { legacy }
        }
        return { finishReal(v, v.installReal(key, System.currentTimeMillis(), nextRevision())) }
    }

    private fun finishReal(
        v: com.dashtan.nativeapp.security.PinVault,
        opened: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState?,
    ): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? {
        if (opened == null) return null
        val sent = v.readPlan()?.let(NotificationPlan::decode)?.firedCadence
        val state = if (sent != null) opened.copy(notifCadence = sent).also { v.save(it, nextRevision()) } else opened
        if (sent != null) v.readPlan()?.let(NotificationPlan::decode)?.let { v.writePlan(NotificationPlan.encode(it.copy(firedCadence = null))) }
        cached = state
        return state
    }

    /** The decoy PIN was accepted: the decoy copy (or, without a PIN layer, the vault as before). */
    fun openDecoy(context: Context): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? =
        pinVault(context).openDecoy().also { cached = it }

    /**
     * The app locks. The data key is closed AT ONCE; the notification plan is then written in the background
     * from [live] (the plan needs no key). Closing first matters: a plan takes seconds, and an unlock in
     * between must not be closed again behind her back, which would turn her next edits into shell-only saves.
     * Returns the shell the locked app may hold, or null without a PIN layer (nothing to close).
     */
    fun lock(context: Context, live: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? {
        val v = pinVault(context)
        val wasReal = v.mode() == com.dashtan.nativeapp.security.PinVault.Mode.REAL
        val shell = v.lock() ?: return null
        cached = shell
        if (wasReal) {
            val app = context.applicationContext
            planWriter.execute { runCatching { writePlan(app, live) } }
        }
        return shell
    }

    /** Waits for plan writes queued so far (tests, and nothing else). */
    fun awaitPlanWrites() { planWriter.submit {}.get() }

    /** She left the app with her data open: refresh the plan in the background (the process may die before she returns). */
    fun refreshPlanInBackground(context: Context, live: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState) {
        if (mode(context) != com.dashtan.nativeapp.security.PinVault.Mode.REAL) return
        val app = context.applicationContext
        planWriter.execute { runCatching { if (mode(app) == com.dashtan.nativeapp.security.PinVault.Mode.REAL) writePlan(app, live) } }
    }

    private fun writePlan(context: Context, live: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState) {
        val plan = NotificationPlan.build(NotificationPlan.BuildRequest(live, DateCore.todayISO(), BackgroundNotificationCheck.quotes(context, live)))
        pinVault(context).writePlan(NotificationPlan.encode(plan))
    }

    fun readPlan(context: Context): NotificationPlan.Plan? = pinVault(context).readPlan()?.let(NotificationPlan::decode)

    fun writePlan(context: Context, plan: NotificationPlan.Plan) = pinVault(context).writePlan(NotificationPlan.encode(plan))

    /** A PIN was just set: the PIN layer goes on (header first). Slow: never on the main thread. */
    fun enablePin(context: Context, pin: String, state: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState) {
        pinVault(context).enable(pin, state, nextRevision())
        cached = state
    }

    /** The PIN was turned off: the layer comes off (the vault first, then the header). */
    fun disablePin(context: Context, state: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState) {
        val v = pinVault(context)
        if (v.mode() == com.dashtan.nativeapp.security.PinVault.Mode.REAL) v.disable(state, nextRevision())
        cached = state
    }

    /** One-time move from the pre-2026-10-21 SharedPreferences summary; null when there is none. */
    @Suppress("ApplySharedPref")
    private fun migrateLegacyPrefs(
        context: Context,
        defaultState: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
    ): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState? {
        val pPrefs = context.applicationContext.getSharedPreferences(PREFS_PRIMARY, Context.MODE_PRIVATE)
        val mPrefs = context.applicationContext.getSharedPreferences(PREFS_MIRROR, Context.MODE_PRIVATE)
        val source = if (mPrefs.getLong("_rev", 0L) > pPrefs.getLong("_rev", 0L)) mPrefs else pPrefs
        if (source.getLong("_rev", 0L) == 0L) return null
        val migrated = readStateFromPrefs(source, defaultState)
        saveVaultState(context, migrated)
        pPrefs.edit().clear().commit()
        mPrefs.edit().clear().commit()
        return migrated
    }

    @Suppress("ApplySharedPref")
    fun wipe(context: Context?) {
        cached = null
        vault?.forget()
        vault = null
        if (context != null) {
            fileStore(context).wipe()
            // Crypto-shredding: without the key, anything of the old files left on flash is unreadable.
            // The next save makes a new key. Attachments share the key, so they are shredded too.
            NativeVaultCipher.get().destroyKey()
            context.applicationContext.getSharedPreferences(PREFS_PRIMARY, Context.MODE_PRIVATE).edit().clear().commit()
            context.applicationContext.getSharedPreferences(PREFS_MIRROR, Context.MODE_PRIVATE).edit().clear().commit()
            NativePinTries.clear(context)
        }
    }

    private fun readStateFromPrefs(
        prefs: SharedPreferences,
        defaultState: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
    ): com.dashtan.nativeapp.security.CoercionSafeStore.VaultState {
        val dayLines = prefs.getStringSet("days_summary", emptySet()) ?: emptySet()
        val days = mutableMapOf<String, com.dashtan.nativeapp.engine.CycleEngine.DayEntry>()
        for (line in dayLines) {
            val parts = line.split("|")
            if (parts.size < 7) continue
            val iso = parts[0]
            if (!DateCore.isValidIsoDate(iso)) continue
            days[iso] = com.dashtan.nativeapp.engine.CycleEngine.DayEntry(
                flow = parts[1].ifBlank { null },
                bbt = parts[2].toDoubleOrNull(),
                lh = parts[3].ifBlank { null },
                mucus = parts[4].ifBlank { null },
                energy = parts[5].toIntOrNull(),
                modifiedAt = parts[6].toLongOrNull()
            )
        }
        return defaultState.copy(
            days = days,
            trackingGoal = prefs.getString("trackingGoal", defaultState.trackingGoal) ?: defaultState.trackingGoal,
            cycleStage = prefs.getString("cycleStage", null),
            perimenopauseFlag = prefs.getBoolean("perimenopauseFlag", false),
            widgetDetail = prefs.getBoolean("widgetDetail", false),
            pinHash = prefs.getString("pinHash", null),
            pinSalt = prefs.getString("pinSalt", null),
            decoyHash = prefs.getString("decoyHash", null),
            decoySalt = prefs.getString("decoySalt", null)
        )
    }
}

/**
 * sw.js runBackgroundNotifCheck(): the background check, from the stored vault. A receiver can run in
 * a fresh process with no activity, so the words and her language are loaded here first (sw.js
 * re-applies the locale on every run for the same reason). analyze() gets every argument the open
 * app passes (MainActivity), or the background push disagrees with the screen. Like sw.js it reads
 * the raw vault, not the decoy view: decoy is a state of the open app, not of the phone.
 * Habit nudges are not sent from here, as sw.js does not send them (no twin state in the background).
 */
object BackgroundNotificationCheck {
    fun quotes(context: Context, state: com.dashtan.nativeapp.security.CoercionSafeStore.VaultState): List<String> {
        com.dashtan.nativeapp.i18n.I18n.setLocale(state.displayPrefs.locale)
        val locale = com.dashtan.nativeapp.i18n.I18n.locale
        return com.dashtan.nativeapp.ui.AppContent.readAsset(context, "content/quotes.${com.dashtan.nativeapp.i18n.I18n.baseLanguage(locale)}.json")
            ?.let { runCatching { kotlinx.serialization.json.Json.decodeFromString<List<String>>(it) }.getOrNull() }
            .orEmpty()
    }

    fun run(context: Context) {
        com.dashtan.nativeapp.ui.AppContent.init(context)
        // Her data is closed (PIN layer, locked or decoy): send what the plan says, read nothing else.
        if (NativeVaultPersistence.realDataClosed(context)) return runFromPlan(context)
        val state = NativeVaultPersistence.loadVaultState(context)
        val today = DateCore.todayISO()
        val eval = NotificationPlan.evaluate(
            state, today, Calendar.getInstance().get(Calendar.HOUR_OF_DAY), System.currentTimeMillis(),
            NativeNotificationDispatcher.firedTodayIds(context, today), quotes(context, state), state.notifCadence,
        )
        if (eval.nextCadence != state.notifCadence) {
            // Re-read so a save the open app made meanwhile is not overwritten with the older vault.
            val latest = NativeVaultPersistence.loadVaultState(context)
            NativeVaultPersistence.saveVaultState(context, latest.copy(notifCadence = eval.nextCadence))
        }
        for (payload in eval.notifications) {
            NativeNotificationDispatcher.dispatchNotification(context, payload, today)
        }
    }

    /** The plan's entries due now (NotificationPlan.due); the cadence they reached waits for the next real unlock. */
    fun runFromPlan(context: Context) {
        val plan = NativeVaultPersistence.readPlan(context) ?: return
        val today = DateCore.todayISO()
        val due = NotificationPlan.due(plan, today, Calendar.getInstance().get(Calendar.HOUR_OF_DAY))
        if (due.isEmpty()) return
        for (entry in due) for (p in entry.payloads) NativeNotificationDispatcher.dispatchNotification(context, p.toPayload(), today)
        NativeVaultPersistence.writePlan(context, plan.copy(firedCadence = due.last().cadenceAfter))
    }
}

class DashtanNotificationReceiver : BroadcastReceiver() {
    companion object {
        /**
         * One daily-check alarm went off. The alarms are one-shot, so the next ones are armed FIRST:
         * a check that throws must not end the chain.
         */
        fun onCheckAlarm(context: Context) {
            runCatching {
                DashtanNotificationScheduler.scheduleDailyChecks(context, NativeVaultPersistence.loadVaultState(context).notifSettings)
            }
            BackgroundNotificationCheck.run(context)
        }
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        when (action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_TIME_CHANGED -> {
                DashtanNotificationScheduler.scheduleDailyChecks(context, NativeVaultPersistence.loadVaultState(context).notifSettings)
                NativeWidgetStore.refreshAll(context)
            }
            DashtanNotificationScheduler.ACTION_EVALUATE_NOTIFICATIONS -> {
                NativeWidgetStore.refreshAll(context)
                val pendingResult = goAsync()
                Thread {
                    try {
                        onCheckAlarm(context)
                    } finally {
                        pendingResult.finish()
                    }
                }.start()
            }
        }
    }
}

/**
 * Native Kotlin port of `WidgetStore.java`.
 * Owns the `dashtan_widget` SharedPreferences projection and pending tap queue.
 */
/**
 * The archive attachments' bytes (AttachmentModel): one file per id in the app's private files, which
 * `allowBackup="false"` keeps out of Android's cloud and device backups. Part of the wipe.
 */
object NativeAttachmentStore {
    fun files(context: Context): com.dashtan.nativeapp.ui.model.AttachmentFiles =
        com.dashtan.nativeapp.ui.model.DirectoryAttachmentFiles(java.io.File(context.applicationContext.filesDir, "attachments"),
            NativeVaultPersistence.attachmentCipher(context))
}

object NativeWidgetStore {

    private const val PREFS = "dashtan_widget"
    private const val KEY_DETAIL = "detail"
    private const val KEY_LINE1 = "line1"
    private const val KEY_LINE2 = "line2"
    private const val KEY_LOCALE = "locale"
    private const val KEY_TRACK = "track"
    private const val KEY_TODAY = "today"
    private const val KEY_UPDATED_AT = "updatedAt"
    private const val KEY_PENDING = "pending"
    // The mascot widget's tap run and last log tap (core/NarengiWidget.kt). Same prefs file, so wipe() clears them.
    private const val KEY_MASCOT_LOOK = "mascotTapLook"
    private const val KEY_MASCOT_COUNT = "mascotTapCount"
    private const val KEY_MASCOT_LAST = "mascotTapLast"
    private const val KEY_LOG_TAP_AT = "logTapAt"

    private fun prefs(ctx: Context): SharedPreferences =
        ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun writeSnapshot(
        ctx: Context,
        snapshot: NotificationsAndWidgets.WidgetSnapshot
    ) {
        prefs(ctx).edit()
            .putBoolean(KEY_DETAIL, snapshot.detail)
            .putString(KEY_LINE1, snapshot.line1)
            .putString(KEY_LINE2, snapshot.line2)
            .putString(KEY_LOCALE, snapshot.locale)
            .putString(KEY_TRACK, snapshot.track?.let(NotificationsAndWidgets::encodeTrack))
            .putString(KEY_TODAY, snapshot.today)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply()
        refreshAll(ctx)
    }

    fun detail(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_DETAIL, false)
    fun line1(ctx: Context): String = prefs(ctx).getString(KEY_LINE1, "") ?: ""
    fun line2(ctx: Context): String = prefs(ctx).getString(KEY_LINE2, "") ?: ""

    /** Her app language, as the app last wrote it; Persian before the app has ever run or after a wipe. */
    fun locale(ctx: Context): String = prefs(ctx).getString(KEY_LOCALE, null) ?: com.dashtan.nativeapp.i18n.I18n.FALLBACK

    /** The Insights bar, present only in a detailed snapshot. Read it only behind [detailFreshFor]. */
    fun track(ctx: Context) = NotificationsAndWidgets.decodeTrack(prefs(ctx).getString(KEY_TRACK, null))

    fun detailFreshFor(ctx: Context, iso: String): Boolean =
        detail(ctx) && prefs(ctx).getString(KEY_TODAY, "") == iso

    fun enqueue(ctx: Context, iso: String, action: String = "period") {
        if (iso.isBlank()) return
        val p = prefs(ctx)
        val cur = LinkedHashSet(p.getStringSet(KEY_PENDING, emptySet()) ?: emptySet())
        cur.add("$iso|$action")
        p.edit().putStringSet(KEY_PENDING, cur).apply()
    }

    fun takePending(ctx: Context): List<NotificationsAndWidgets.PendingWidgetLog> {
        val p = prefs(ctx)
        val cur = p.getStringSet(KEY_PENDING, emptySet()) ?: emptySet()
        val out = mutableListOf<NotificationsAndWidgets.PendingWidgetLog>()
        for (entry in cur) {
            val sep = entry.indexOf('|')
            if (sep <= 0) continue
            out.add(
                NotificationsAndWidgets.PendingWidgetLog(
                    iso = entry.substring(0, sep),
                    action = entry.substring(sep + 1)
                )
            )
        }
        p.edit().remove(KEY_PENDING).apply()
        return out
    }

    fun mascotRun(ctx: Context): com.dashtan.nativeapp.core.NarengiWidget.TapRun? {
        val p = prefs(ctx)
        val look = p.getString(KEY_MASCOT_LOOK, null) ?: return null
        return com.dashtan.nativeapp.core.NarengiWidget.TapRun(look, p.getInt(KEY_MASCOT_COUNT, 0), p.getLong(KEY_MASCOT_LAST, 0L))
    }

    fun writeMascotRun(ctx: Context, run: com.dashtan.nativeapp.core.NarengiWidget.TapRun) {
        prefs(ctx).edit().putString(KEY_MASCOT_LOOK, run.look).putInt(KEY_MASCOT_COUNT, run.count)
            .putLong(KEY_MASCOT_LAST, run.lastAtMs).apply()
    }

    /** The last log tap on any widget: the button's confirmation and the mascot's reaction both last from it. */
    fun logTapAt(ctx: Context): Long? = prefs(ctx).getLong(KEY_LOG_TAP_AT, 0L).takeIf { it > 0L }
    fun markLogTap(ctx: Context, atMs: Long) { prefs(ctx).edit().putLong(KEY_LOG_TAP_AT, atMs).apply() }

    @Suppress("ApplySharedPref")
    fun wipe(ctx: Context) {
        prefs(ctx).edit().clear().commit()
        NotificationsAndWidgets.wipeWidgetData()
        refreshAll(ctx)
    }

    fun refreshAll(ctx: Context) {
        val app = ctx.applicationContext
        broadcast(app, QuickLogWidgetProvider::class.java)
        broadcast(app, CycleWidgetProvider::class.java)
        broadcast(app, MascotWidgetProvider::class.java)
    }

    private fun broadcast(app: Context, provider: Class<*>) {
        val mgr = AppWidgetManager.getInstance(app)
        val cn = ComponentName(app, provider)
        val ids = mgr.getAppWidgetIds(cn)
        if (ids == null || ids.isEmpty()) return
        val intent = Intent(app, provider).apply {
            action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        }
        app.sendBroadcast(intent)
    }
}

/**
 * Shared base class for the native Kotlin home-screen widgets (`QuickLogWidgetProvider`, `CycleWidgetProvider`, `MascotWidgetProvider`).
 */
abstract class BaseDashtanWidgetProvider : AppWidgetProvider() {

    companion object {
        const val ACTION_LOG = "com.dashtan.nativeapp.widget.ACTION_LOG"

        fun todayIso(): String =
            LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)

        /**
         * How long the button says «در صف» after a log tap, and the mascot reacts: one constant, so one
         * redraw ends both. Then it is «ثبت امروز» again: a label that stayed all day would mark the
         * day on the home screen.
         */
        val LOG_CONFIRM_MS: Long get() = com.dashtan.nativeapp.core.NarengiWidget.LOG_REACTION_MS

        fun confirmingLog(context: Context, nowMs: Long = System.currentTimeMillis()): Boolean =
            NativeWidgetStore.logTapAt(context)?.let { nowMs - it in 0 until LOG_CONFIRM_MS } == true

        /** Runs `redraw` after `delayMs`, inside the receiver's goAsync window (all callers stay under 10 s). */
        fun redrawLater(receiver: BroadcastReceiver, delayMs: Long, redraw: () -> Unit) {
            val pending = receiver.goAsync()
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                try { redraw() } finally { pending.finish() }
            }, delayMs)
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            appWidgetManager.updateAppWidget(id, buildViews(context))
        }
    }

    abstract fun buildViews(context: Context): RemoteViews

    private fun logIntent(context: Context): PendingIntent {
        val intent = Intent(context, WidgetLogReceiver::class.java).apply {
            action = ACTION_LOG
        }
        return PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun openAppIntent(context: Context): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(
            context,
            1,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    /** The title follows the launcher icon she chose: a «دشتان» widget beside the disguised icon undoes it. */
    protected fun bindTitle(context: Context, views: RemoteViews) {
        views.setTextViewText(R.id.widget_neutral, LauncherIcon.currentLabel(context))
    }

    /**
     * Her app language and its direction, before any text is set. The words come from the app's own
     * bundles (assets/i18n), readable before the app has ever run; her locale is what the app last wrote.
     */
    protected fun applyLanguage(context: Context, views: RemoteViews) {
        com.dashtan.nativeapp.ui.AppContent.ensureInit(context)
        com.dashtan.nativeapp.i18n.I18n.setLocale(NativeWidgetStore.locale(context))
        val rtl = com.dashtan.nativeapp.ui.isRtlLocale(com.dashtan.nativeapp.i18n.I18n.locale)
        views.setInt(R.id.widget_root, "setLayoutDirection", if (rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR)
    }

    /** `ctaKey` is the button's word; for [LOG_CONFIRM_MS] after a tap it says «در صف» instead, then returns. */
    protected fun bindLogButton(context: Context, views: RemoteViews, ctaKey: String) {
        val label = if (confirmingLog(context)) "widget.log.queued" else ctaKey
        views.setTextViewText(R.id.widget_button, com.dashtan.nativeapp.i18n.I18n.t(label))
        views.setOnClickPendingIntent(R.id.widget_button, logIntent(context))
        views.setOnClickPendingIntent(R.id.widget_root, openAppIntent(context))
    }
}

/**
 * The widgets' log tap. Kept apart from the providers because they must be exported (the launcher
 * sends them APPWIDGET_UPDATE) and this must not be: from an exported provider, any app could queue
 * a period day for her.
 */
class WidgetLogReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        when (intent?.action) {
            BaseDashtanWidgetProvider.ACTION_LOG -> {
                NativeWidgetStore.enqueue(context, BaseDashtanWidgetProvider.todayIso(), "period")
                NativeWidgetStore.markLogTap(context, System.currentTimeMillis())
                NativeWidgetStore.refreshAll(context)
                // Once more when the confirmation ends: «ثبت امروز» again, and the mascot back to her look.
                BaseDashtanWidgetProvider.redrawLater(this, BaseDashtanWidgetProvider.LOG_CONFIRM_MS + 50) {
                    NativeWidgetStore.refreshAll(context)
                }
            }
            MascotWidgetProvider.ACTION_MASCOT_TAP -> {
                val now = System.currentTimeMillis()
                val run = com.dashtan.nativeapp.core.NarengiWidget.tap(
                    MascotWidgetProvider.hourNow(), BaseDashtanWidgetProvider.todayIso(),
                    NativeWidgetStore.mascotRun(context), NativeWidgetStore.logTapAt(context), now,
                )
                NativeWidgetStore.writeMascotRun(context, run)
                MascotWidgetProvider.redrawWhenDue(this, context)
            }
        }
    }
}

/**
 * THE DISCREET WIDGET (`QuickLogWidgetProvider`).
 * Contains zero code path that reads `line1`, `line2`, or `detail` from `NativeWidgetStore`.
 */
class QuickLogWidgetProvider : BaseDashtanWidgetProvider() {
    override fun buildViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_quicklog)
        applyLanguage(context, views)
        bindTitle(context, views)
        bindLogButton(context, views, "widget.log.button")
        return views
    }
}

/**
 * THE DETAILED WIDGET (`CycleWidgetProvider`).
 * Draws `line1` and `line2` only when `NativeWidgetStore.detailFreshFor(context, today)` is true;
 * otherwise falls back to the neutral state, button included: «امروز پریودمه» names a period on the
 * home screen, so it shows only with the detail she switched on (2026-11-14). Until then the neutral
 * side kept the period button, so the opt-in widget said "period" with its detail off, under decoy too.
 */
class CycleWidgetProvider : BaseDashtanWidgetProvider() {
    companion object {
        /** widget_cycle.xml's horizontal padding, both sides: the bar spans what is left. */
        private const val PADDING_DP = 24
    }

    /** Each placed widget gets the bar at its own width (the launcher's reported portrait width). */
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) appWidgetManager.updateAppWidget(id, buildViews(context, barWidthDp(appWidgetManager, id)))
    }

    override fun onAppWidgetOptionsChanged(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int, newOptions: Bundle) {
        appWidgetManager.updateAppWidget(appWidgetId, buildViews(context, barWidthDp(appWidgetManager, appWidgetId)))
    }

    private fun barWidthDp(mgr: AppWidgetManager, id: Int): Float? =
        mgr.getAppWidgetOptions(id)?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)?.takeIf { it > PADDING_DP }
            ?.let { (it - PADDING_DP).toFloat() }

    override fun buildViews(context: Context): RemoteViews = buildViews(context, null)

    fun buildViews(context: Context, barWidthDp: Float?): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_cycle)
        applyLanguage(context, views)
        bindTitle(context, views)
        val today = todayIso()
        val detailOn = NativeWidgetStore.detailFreshFor(context, today)
        if (detailOn) {
            val l1 = NativeWidgetStore.line1(context)
            val l2 = NativeWidgetStore.line2(context)
            views.setTextViewText(R.id.widget_line1, l1)
            views.setTextViewText(R.id.widget_line2, l2)
            views.setViewVisibility(R.id.widget_line1, View.VISIBLE)
            views.setViewVisibility(R.id.widget_line2, if (l2.isEmpty()) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.widget_neutral, View.GONE)
            val track = NativeWidgetStore.track(context)
            if (track != null) {
                val rtl = com.dashtan.nativeapp.ui.isRtlLocale(com.dashtan.nativeapp.i18n.I18n.locale)
                views.setImageViewBitmap(R.id.widget_track,
                    WidgetTrackBitmap.draw(context, track, rtl, barWidthDp ?: WidgetTrackBitmap.DEFAULT_WIDTH_DP))
            }
            views.setViewVisibility(R.id.widget_track, if (track != null) View.VISIBLE else View.GONE)
        } else {
            views.setViewVisibility(R.id.widget_line1, View.GONE)
            views.setViewVisibility(R.id.widget_line2, View.GONE)
            views.setViewVisibility(R.id.widget_track, View.GONE)
            views.setViewVisibility(R.id.widget_neutral, View.VISIBLE)
        }
        bindLogButton(context, views, if (detailOn) "widget.log.period" else "widget.log.button")
        return views
    }
}

/**
 * THE MASCOT WIDGET (`MascotWidgetProvider`, 2026-12-02). Draws `NarengiWidget.frame()`: the clock and
 * the date, the tap run and the last log tap. The DRAWING reads none of `line1`, `line2`, `detail` or
 * `loggedOn` (`android-widgets-discreet.test.js` pins that); the log button is the shared
 * `bindLogButton`, word for word the discreet widget's.
 * Its drawings are the dark set: the widget's own background is the app's dark ink.
 */
class MascotWidgetProvider : BaseDashtanWidgetProvider() {
    companion object {
        const val ACTION_MASCOT_TAP = "com.dashtan.nativeapp.widget.ACTION_MASCOT_TAP"
        private const val THEME = "dark"
        /** A redraw a little after the frame's own end, so it never lands a moment early. */
        private const val REDRAW_SLACK_MS = 50L

        fun hourNow(): Int = java.time.LocalTime.now().hour

        private fun frameNow(context: Context) = com.dashtan.nativeapp.core.NarengiWidget.frame(
            hourNow(), todayIso(), NativeWidgetStore.mascotRun(context), NativeWidgetStore.logTapAt(context),
            System.currentTimeMillis(),
        )

        /** Redraws every placed mascot widget; false when none is placed. */
        fun redrawMascots(context: Context): Boolean {
            val app = context.applicationContext
            val mgr = AppWidgetManager.getInstance(app)
            val ids = mgr.getAppWidgetIds(ComponentName(app, MascotWidgetProvider::class.java))
            if (ids == null || ids.isEmpty()) return false
            val views = MascotWidgetProvider().buildViews(app)
            for (id in ids) mgr.updateAppWidget(id, views)
            return true
        }

        /**
         * Draw now, then once more when the frame ends (a blink, a sit, the deadpan, the log reaction):
         * every hold is under the ~10 s a receiver may keep running with goAsync().
         */
        fun redrawWhenDue(receiver: BroadcastReceiver, context: Context) {
            if (!redrawMascots(context)) return
            val due = frameNow(context).redrawInMs ?: return
            redrawLater(receiver, due + REDRAW_SLACK_MS) { redrawMascots(context) }
        }

        private fun boundaryIntent(context: Context): PendingIntent {
            val intent = Intent(context, MascotWidgetProvider::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                val ids = AppWidgetManager.getInstance(context)
                    .getAppWidgetIds(ComponentName(context, MascotWidgetProvider::class.java))
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            return PendingIntent.getBroadcast(context, 2, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        /** One INEXACT, non-waking alarm at the next clock boundary: no exact-alarm permission, no poll. */
        fun scheduleNextBoundary(context: Context) {
            val next = com.dashtan.nativeapp.core.NarengiWidget.nextBoundary(java.time.LocalDateTime.now())
            val atMs = next.atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            am.set(AlarmManager.RTC, atMs, boundaryIntent(context))
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        scheduleNextBoundary(context)
    }

    override fun onDisabled(context: Context) {
        (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(boundaryIntent(context))
    }

    override fun buildViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_mascot)
        applyLanguage(context, views)
        val look = frameNow(context).look
        com.dashtan.nativeapp.ui.NarengiAssets.drawableFor(THEME, look)?.let { views.setImageViewResource(R.id.widget_mascot, it) }
        views.setOnClickPendingIntent(R.id.widget_mascot, mascotTapIntent(context))
        bindLogButton(context, views, "widget.log.button")
        return views
    }

    private fun mascotTapIntent(context: Context): PendingIntent {
        val intent = Intent(context, WidgetLogReceiver::class.java).apply { action = ACTION_MASCOT_TAP }
        return PendingIntent.getBroadcast(context, 3, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}

/**
 * Native Kotlin port of `PermissionsRationaleActivity` for Health Connect BBT permission rationale.
 * Unlike the Capacitor WebView placeholder, this native Kotlin activity passes
 * `EXTRA_OPEN_PRIVACY_POLICY = true` so `MainActivity` can open the privacy policy sheet directly.
 */
class PermissionsRationaleActivity : Activity() {
    companion object {
        const val EXTRA_OPEN_PRIVACY_POLICY = "com.dashtan.nativeapp.extra.OPEN_PRIVACY_POLICY"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_OPEN_PRIVACY_POLICY, true)
        }
        startActivity(intent)
        finish()
    }
}
