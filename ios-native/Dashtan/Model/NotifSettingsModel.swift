import Foundation

/// «تنظیم اعلان‌ها» (src/NotificationSettings.jsx): the toggles in the PWA's order with its keys, and
/// the one way each is read and written. Not here: the push relay row, the PWA-install note and the
/// stale-app warning — the native apps have no relay, the note is about installing a web app, and the
/// warning's data-loss reason is a browser's (2026-11-28). Twin of NotifSettingsModel.kt.
public enum NotifSettingsModel {
    public typealias Settings = NotificationsAndWidgets.NotificationSettings
    public struct Toggle: Sendable, Equatable { public let key: String; public let labelKey: String; public let descKey: String }

    /// NotificationSettings.jsx TOGGLES, in order. hideContent is its own row above them.
    public static let toggles: [Toggle] = [
        Toggle(key: "period", labelKey: "notifSettings.toggles.period.label", descKey: "notifSettings.toggles.period.desc"),
        Toggle(key: "pms", labelKey: "notifSettings.toggles.pms.label", descKey: "notifSettings.toggles.pms.desc"),
        Toggle(key: "ovulation", labelKey: "notifSettings.toggles.ovulation.label", descKey: "notifSettings.toggles.ovulation.desc"),
        Toggle(key: "dailyLog", labelKey: "notifSettings.toggles.dailyLog.label", descKey: "notifSettings.toggles.dailyLog.desc"),
        Toggle(key: "doctorVisit", labelKey: "notifSettings.toggles.doctorVisit.label", descKey: "notifSettings.toggles.doctorVisit.desc"),
        Toggle(key: "backupNudge", labelKey: "notifSettings.toggles.backupNudge.label", descKey: "notifSettings.toggles.backupNudge.desc"),
        Toggle(key: "dailyQuote", labelKey: "notifSettings.toggles.dailyQuote.label", descKey: "notifSettings.toggles.dailyQuote.desc"),
        Toggle(key: "coOccurrence", labelKey: "notifSettings.toggles.coOccurrence.label", descKey: "notifSettings.toggles.coOccurrence.desc"),
        Toggle(key: "habitNudge", labelKey: "notifSettings.toggles.habitNudge.label", descKey: "notifSettings.toggles.habitNudge.desc"),
    ]

    private static func path(_ key: String) -> WritableKeyPath<Settings, Bool>? {
        switch key {
        case "period": return \.period
        case "pms": return \.pms
        case "ovulation": return \.ovulation
        case "dailyLog": return \.dailyLog
        case "doctorVisit": return \.doctorVisit
        case "backupNudge": return \.backupNudge
        case "dailyQuote": return \.dailyQuote
        case "coOccurrence": return \.coOccurrence
        case "habitNudge": return \.habitNudge
        case "hideContent": return \.hideContent
        default: return nil
        }
    }

    public static func isOn(_ s: Settings, _ key: String) -> Bool {
        if key == "breastCheck" { return s.breastCheck }
        guard let p = path(key) else { preconditionFailure("unknown notification setting: \(key)") }
        return s[keyPath: p]
    }

    public static func with(_ s: Settings, _ key: String, _ on: Bool) -> Settings {
        guard let p = path(key) else { preconditionFailure("unknown notification setting (breastCheck goes through withBreastCheckReminder): \(key)") }
        var next = s
        next[keyPath: p] = on
        return next
    }

    /// breastCheck.js withBreastCheckReminder: the one way it is switched, so breastCheckSince never disagrees.
    public static func withBreastCheckReminder(_ s: Settings, _ enabled: Bool, today: String) -> Settings {
        var next = s
        next.breastCheck = enabled
        next.breastCheckSince = enabled ? (s.breastCheckSince ?? today) : nil
        return next
    }

    /// Turning a reminder ON asks for the OS permission first, as the PWA does; hideContent and turning off never ask.
    public static func needsPermission(_ key: String, turningOn: Bool) -> Bool { turningOn && key != "hideContent" }

    /// Her hours (NotificationSettings.jsx HourRow): the one way each is written; only offered values.
    public static func withHour(_ s: Settings, _ key: String, _ hour: Int) -> Settings {
        var next = s
        switch key {
        case "reminderFrom": precondition(NotificationsAndWidgets.REMINDER_FROM_OPTIONS.contains(hour)); next.reminderFrom = hour
        case "reminderUntil": precondition(NotificationsAndWidgets.REMINDER_UNTIL_OPTIONS.contains(hour)); next.reminderUntil = hour
        case "dailyLogHour": precondition(NotificationsAndWidgets.DAILY_LOG_HOUR_OPTIONS.contains(hour)); next.dailyLogHour = hour
        default: preconditionFailure("unknown hour setting: \(key)")
        }
        return next
    }

    /// The daily-log picker offers only hours inside her window, as the PWA's does.
    public static func dailyLogOptions(_ h: NotificationsAndWidgets.ReminderHours) -> [Int] {
        NotificationsAndWidgets.DAILY_LOG_HOUR_OPTIONS.filter { $0 < h.until }
    }

    /// An option's text: «۲۰:۰۰», or «بدون محدودیت» for 24.
    public static func hourLabel(_ hour: Int) -> String {
        hour == 24 ? I18n.t("notifSettings.hours.until.none") : NotificationsAndWidgets.formatReminderHour(hour)
    }

}
