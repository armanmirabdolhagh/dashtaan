package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings

/**
 * «تنظیم اعلان‌ها» (src/NotificationSettings.jsx): the toggles in the PWA's order with its keys, and
 * the one way each is read and written. Not here: the push relay row, the PWA-install note and the
 * stale-app warning — the native apps have no relay, the note is about installing a web app, and the
 * warning's data-loss reason is a browser's (2026-11-28). Swift twin: NotifSettingsModel.swift.
 */
object NotifSettingsModel {
    data class Toggle(val key: String, val labelKey: String, val descKey: String)

    /** NotificationSettings.jsx TOGGLES, in order. hideContent is its own row above them. */
    val TOGGLES = listOf(
        Toggle("period", "notifSettings.toggles.period.label", "notifSettings.toggles.period.desc"),
        Toggle("pms", "notifSettings.toggles.pms.label", "notifSettings.toggles.pms.desc"),
        Toggle("ovulation", "notifSettings.toggles.ovulation.label", "notifSettings.toggles.ovulation.desc"),
        Toggle("dailyLog", "notifSettings.toggles.dailyLog.label", "notifSettings.toggles.dailyLog.desc"),
        Toggle("doctorVisit", "notifSettings.toggles.doctorVisit.label", "notifSettings.toggles.doctorVisit.desc"),
        Toggle("backupNudge", "notifSettings.toggles.backupNudge.label", "notifSettings.toggles.backupNudge.desc"),
        Toggle("dailyQuote", "notifSettings.toggles.dailyQuote.label", "notifSettings.toggles.dailyQuote.desc"),
        Toggle("coOccurrence", "notifSettings.toggles.coOccurrence.label", "notifSettings.toggles.coOccurrence.desc"),
        Toggle("habitNudge", "notifSettings.toggles.habitNudge.label", "notifSettings.toggles.habitNudge.desc"),
    )

    fun isOn(s: NotificationSettings, key: String): Boolean = when (key) {
        "period" -> s.period; "pms" -> s.pms; "ovulation" -> s.ovulation; "dailyLog" -> s.dailyLog
        "doctorVisit" -> s.doctorVisit; "backupNudge" -> s.backupNudge
        "dailyQuote" -> s.dailyQuote; "coOccurrence" -> s.coOccurrence; "habitNudge" -> s.habitNudge
        "hideContent" -> s.hideContent; "breastCheck" -> s.breastCheck
        else -> throw IllegalArgumentException("unknown notification setting: $key")
    }

    fun with(s: NotificationSettings, key: String, on: Boolean): NotificationSettings = when (key) {
        "period" -> s.copy(period = on); "pms" -> s.copy(pms = on); "ovulation" -> s.copy(ovulation = on)
        "dailyLog" -> s.copy(dailyLog = on); "doctorVisit" -> s.copy(doctorVisit = on); "backupNudge" -> s.copy(backupNudge = on)
        "dailyQuote" -> s.copy(dailyQuote = on)
        "coOccurrence" -> s.copy(coOccurrence = on); "habitNudge" -> s.copy(habitNudge = on)
        "hideContent" -> s.copy(hideContent = on)
        "breastCheck" -> throw IllegalArgumentException("breastCheck goes through withBreastCheckReminder")
        else -> throw IllegalArgumentException("unknown notification setting: $key")
    }

    /** breastCheck.js withBreastCheckReminder: the one way it is switched, so breastCheckSince never disagrees. */
    fun withBreastCheckReminder(s: NotificationSettings, enabled: Boolean, today: String): NotificationSettings =
        s.copy(breastCheck = enabled, breastCheckSince = if (enabled) (s.breastCheckSince ?: today) else null)

    /**
     * Turning a reminder ON asks for the OS permission first, as the PWA does; hideContent and turning
     * anything off never ask.
     */
    fun needsPermission(key: String, turningOn: Boolean): Boolean = turningOn && key != "hideContent"

    /** Her hours (NotificationSettings.jsx HourRow): the one way each is written. */
    fun withHour(s: NotificationSettings, key: String, hour: Int): NotificationSettings = when (key) {
        "reminderFrom" -> s.copy(reminderFrom = hour.also { require(it in NotificationsAndWidgets.REMINDER_FROM_OPTIONS) })
        "reminderUntil" -> s.copy(reminderUntil = hour.also { require(it in NotificationsAndWidgets.REMINDER_UNTIL_OPTIONS) })
        "dailyLogHour" -> s.copy(dailyLogHour = hour.also { require(it in NotificationsAndWidgets.DAILY_LOG_HOUR_OPTIONS) })
        else -> throw IllegalArgumentException("unknown hour setting: $key")
    }

    /** The daily-log picker offers only hours inside her window, as the PWA's does. */
    fun dailyLogOptions(h: NotificationsAndWidgets.ReminderHours): List<Int> =
        NotificationsAndWidgets.DAILY_LOG_HOUR_OPTIONS.filter { it < h.until }

    /** An option's text: «۲۰:۰۰», or «بدون محدودیت» for 24. */
    fun hourLabel(hour: Int): String =
        if (hour == 24) com.dashtan.nativeapp.i18n.I18n.t("notifSettings.hours.until.none") else NotificationsAndWidgets.formatReminderHour(hour)

}
