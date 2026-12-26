import Foundation

/// What a notification card is ABOUT, by its id (src/NotifCenter.jsx SUBJECT_ICONS, 2026-12-25). feed.js marks most
/// cards `insight`, so nearly every card wore the Insights tab's bar chart. This is only a picture, so it lives in the
/// UI: the feed's own `icon` field is pinned by the golden tests and stays as it is. An id that is not listed keeps the
/// feed's icon, and an icon the bubble does not know falls back to `insight`.
public enum NotifSubjectIcon {
    public static let subjectIcons: [String: String] = [
        "phase": "cal", "missingData": "cal", "predictionPending": "cal", "unusuallyLongCycle": "cal",
        "noPeriodAsk": "cal", "noPeriodLong": "cal",
        "periodAlert": "drop", "blood_color_period": "drop", "blood_color_spotting": "drop", "bleedAfterLongGap": "drop",
        "pmsAlert": "pms", "fertileAlert": "ovulation", "fertileUnconfirmed": "ovulation",
        "contraception": "pill", "injectableLate": "pill", "missedDoseNoBleed": "pill", "emergencyPillLate": "pill",
        "bbt_action": "thermo", "lowAdherence": "thermo", "doctorVisit": "briefcase",
    ]
    private static let feedIcons: Set<String> = ["insight", "moon", "sun", "bell", "note"]

    public static func iconFor(id: String, feedIcon: String) -> String {
        subjectIcons[id] ?? (feedIcons.contains(feedIcon) ? feedIcon : "insight")
    }
}
