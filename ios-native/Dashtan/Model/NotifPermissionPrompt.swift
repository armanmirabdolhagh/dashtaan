import Foundation

/// The ask for notification permission (web NotifPermissionCard.jsx, 2026-12-25). Reminders are on by default,
/// but iOS delivers none until she allows them, and until 2026-12-26 the iPhone asked only when she switched
/// one on in Settings, so most women were never asked. A card on Calendar now explains first, and only her
/// tap on «روشن کن» opens the system dialog (iOS shows it once; a refusal is for good).
///
/// Shown once ever, never under decoy, never while locked, never before the setup questions are done, only on
/// Calendar, and only while iOS has not decided (`.notDetermined`). Twin of Android's NotifPermissionPrompt.kt.
enum NotifPermissionPrompt {
    /// Kept with `seenTours`: device-only UI state, reset by a wipe, never in a backup. Same key as the web.
    static let asked = "notifPermission"

    struct State: Sendable {
        var isLocked: Bool
        var isDecoy: Bool
        var setupDone: Bool
        var seen: Set<String>
        var settings: NotificationsAndWidgets.NotificationSettings
        /// iOS has not decided (`.notDetermined`): its dialog can still be shown.
        var permissionUndecided: Bool
        var tab: String
    }

    /// Fails closed: anything but an undecided phone, in her own vault, on Calendar, with a reminder wanted, is «no».
    static func isDue(_ s: State) -> Bool {
        !s.isLocked && !s.isDecoy && s.setupDone && !s.seen.contains(asked) && s.settings.anyReminderOn
            && s.permissionUndecided && s.tab == "calendar"
    }

    /// What a reminder switch SHOWS in Settings: on only when she wants it AND iOS lets it through, so «فعلاً نه»
    /// (or a refusal) never leaves a switch showing on that delivers nothing. Her stored choice is kept: allowing
    /// notifications later brings back the reminders she had on. hideContent is not a reminder.
    static func shownOn(_ wanted: Bool, key: String, permitted: Bool) -> Bool { wanted && (permitted || key == "hideContent") }
}
